"""
Checkout versions: a request with checkout_version 2026-12-18 goes to lambda_checkout.start(), one without it to
main's checkout (legacy_checkout.py). A paid session is fulfilled by the code that started it, told apart by the
checkout_version start() puts in the session's metadata.
"""
import json
import os
import sys
from types import SimpleNamespace
from unittest import mock

import pytest

os.environ.setdefault("STAGE_NAME", "test")
os.environ.setdefault("ORG_TABLE_NAME_TEMPLATE", "test-org-org_name")
os.environ.setdefault("STRIPE_API_KEY", "sk_test_x")
os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-1")

sys.path.append(os.path.join(os.path.dirname(__file__), "..", "..", "functions", "checkout"))

import lambda_checkout  # noqa: E402

legacy = lambda_checkout.legacy_checkout

URLS = {"success_url": "https://demo.example/checkout/success", "cancel_url": "https://demo.example/"}

# What the current (main) Solo site sends.
LEGACY_BODY = {"checkout": [{
    "name": "Bea Buyer",
    "email": "bea@example.com",
    "stripe_account_id": "acct_org",
    "line_items": [{"ksuid": "t1", "entity_type": "ITEM", "name": "Ticket", "price_id": "price_t", "event_ksuid": "e1"}],
    **URLS,
}]}

# What the new checkout sends.
BODY = {
    "checkout_version": "2026-12-18",
    "event_ksuid": "e1",
    "buyer": {"name": "Bea Buyer", "email": "bea@example.com", "phone": "07700900000"},
    "tickets": [{"ticket_id": "tk1", "tier": "standard", "holder": {"name": "Bea Buyer", "email": "bea@example.com"},
                 "products": [{"ksuid": "t1", "entity_type": "ITEM"}]}],
    **URLS,
}


def _post_start(body):
    return lambda_checkout.lambda_handler({
        "rawPath": "/public/demo/checkout/start",
        "pathParameters": {"organisation": "demo"},
        "requestContext": {"http": {"method": "POST"}},
        "body": json.dumps(body),
    }, None)


def _completed_event(metadata):
    return {
        "detail-type": "checkout.session.completed",
        "detail": {"account": "acct_org", "data": {"object": {"id": "cs_1", "metadata": metadata}}},
    }


@pytest.fixture
def starts():
    created = {"statusCode": 201, "body": "{}"}
    with mock.patch.object(lambda_checkout, "start", return_value=created) as new, \
         mock.patch.object(legacy, "start", return_value=created) as old:
        yield new, old


def test_this_version_is_dated():
    assert lambda_checkout.CHECKOUT_VERSION == "2026-12-18"


def test_a_request_with_this_version_starts_the_new_checkout(starts):
    new, old = starts
    assert _post_start(BODY)["statusCode"] == 201
    request = new.call_args.args[0]
    assert isinstance(request, lambda_checkout.CreateCheckoutRequest)
    assert request.tickets[0].holder.name == "Bea Buyer"
    old.assert_not_called()


def test_a_request_without_a_version_starts_the_legacy_checkout(starts):
    new, old = starts
    assert _post_start(LEGACY_BODY)["statusCode"] == 201
    request = old.call_args.args[0]
    assert isinstance(request, lambda_checkout.LegacyCreateCheckoutRequest)
    assert request.checkout[0].line_items[0].price_id == "price_t"
    new.assert_not_called()


def test_an_unknown_version_is_refused(starts):
    new, old = starts
    response = _post_start({**BODY, "checkout_version": "2027-01-01"})
    assert response["statusCode"] == 400
    assert "2027-01-01" in json.loads(response["body"])["message"]
    new.assert_not_called()
    old.assert_not_called()


def test_a_new_order_without_its_version_is_refused_not_misread(starts):
    new, old = starts
    body = {key: value for key, value in BODY.items() if key != "checkout_version"}
    assert _post_start(body)["statusCode"] == 400
    new.assert_not_called()
    old.assert_not_called()


@pytest.mark.parametrize("metadata, fulfilled_by", [
    ({"organisation": "demo", "event_ksuid": "e1", "checkout_version": "2026-12-18"}, "new"),
    ({"organisation": "demo", "event_ksuid": "e1"}, "legacy"),
    ({}, "legacy"),
])
def test_a_paid_session_is_fulfilled_by_the_checkout_that_started_it(metadata, fulfilled_by):
    done = {"statusCode": 200, "body": "{}"}
    with mock.patch.object(lambda_checkout, "completed", return_value=done) as new, \
         mock.patch.object(legacy, "completed", return_value=done) as old:
        assert lambda_checkout.eventbridge_handler(_completed_event(metadata), None)["statusCode"] == 200
    assert (new if fulfilled_by == "new" else old).call_count == 1
    assert (old if fulfilled_by == "new" else new).call_count == 0


# --- The legacy checkout itself, end to end with today's models ---

@pytest.fixture
def legacy_stripe():
    with mock.patch.object(legacy, "db") as db, \
         mock.patch.object(legacy, "get_organisation_settings", return_value=SimpleNamespace(account_id="acct_org")), \
         mock.patch.object(legacy, "_resolve_discount", return_value={"allow_promotion_codes": True}), \
         mock.patch.object(legacy, "_event_capacity_mutation", return_value=SimpleNamespace(failed=False)) as capacity, \
         mock.patch.object(legacy, "trigger_eventbridge_event") as publish, \
         mock.patch.object(legacy.stripe.checkout.Session, "create", return_value={"id": "cs_1", "url": "https://checkout.stripe.test/cs_1"}) as create, \
         mock.patch.object(legacy.stripe.checkout.Session, "retrieve") as retrieve:
        db.Table.return_value.get_item.return_value = {"Item": {"status": "live", "name": "Ticket"}}
        yield SimpleNamespace(capacity=capacity, publish=publish, create=create, retrieve=retrieve)


def test_legacy_start_reserves_one_place_and_leaves_the_session_unversioned(legacy_stripe):
    response = _post_start(LEGACY_BODY)
    assert response["statusCode"] == 201, response
    assert legacy_stripe.capacity.call_args.kwargs["reserved_delta"] == 1
    metadata = legacy_stripe.create.call_args.kwargs["metadata"]
    assert metadata == {"organisation": "demo", "event_ksuid": "e1", "customer_name": "Bea Buyer", "customer_email": "bea@example.com"}
    assert "checkout_version" not in metadata


def test_legacy_session_paid_after_the_deploy_gets_its_name_and_email(legacy_stripe):
    metadata = {"organisation": "demo", "event_ksuid": "e1", "customer_name": "Bea Buyer", "customer_email": "bea@example.com"}
    legacy_stripe.retrieve.return_value = {
        "id": "cs_1",
        "metadata": metadata,
        "customer_email": "bea@example.com",
        "payment_intent": {"id": "pi_1"},
        "line_items": {"data": [{"metadata": {"ksuid": "t1", "entity_type": "ITEM", "name": "Ticket"}}]},
    }
    response = lambda_checkout.eventbridge_handler(_completed_event(metadata), None)
    assert response["statusCode"] == 200, response
    data = legacy_stripe.publish.call_args.kwargs["data"]
    assert data["name_on_ticket"] == "Bea Buyer"
    assert data["customer_email"] == "bea@example.com"
    assert legacy_stripe.capacity.call_args.kwargs["number_sold_delta"] == 1
