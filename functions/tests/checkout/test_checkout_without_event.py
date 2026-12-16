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


def _request(*line_items):
    return lambda_checkout.CreateCheckoutRequest(checkout=[{
        "collect_customer_on_stripe": True,
        "success_url": "https://demo.example/checkout/success",
        "cancel_url": "https://demo.example/",
        "application_fee_amount": 90,
        "stripe_account_id": "acct_org",
        "line_items": list(line_items),
    }])


PASS = {"ksuid": "i1", "entity_type": "ITEM", "name": "Class pass", "price_id": "price_pass"}
TICKET = {"ksuid": "t1", "entity_type": "ITEM", "name": "Ticket", "price_id": "price_t", "event_ksuid": "e1"}


@pytest.fixture
def start():
    session = {"id": "cs_1", "url": "https://checkout.stripe.test/cs_1"}
    with mock.patch.object(lambda_checkout, "db"), \
         mock.patch.object(lambda_checkout, "get_organisation_settings", return_value=SimpleNamespace(account_id="acct_org")), \
         mock.patch.object(lambda_checkout, "_resolve_discount", return_value={"allow_promotion_codes": True}), \
         mock.patch.object(lambda_checkout.stripe.checkout.Session, "create", return_value=session) as create, \
         mock.patch.object(lambda_checkout, "_event_capacity_mutation", return_value=SimpleNamespace(failed=False)) as reserve:
        yield lambda request: lambda_checkout.start(request, "demo", "tester"), create, reserve


@pytest.mark.parametrize("pass_item", [PASS, {**PASS, "event_ksuid": ""}])
def test_item_without_event_checks_out_without_reserving(start, pass_item):
    run, create, reserve = start
    response = run(_request(pass_item))
    assert response["statusCode"] == 201
    reserve.assert_not_called()
    params = create.call_args.kwargs
    assert params["line_items"][0]["price"] == "price_pass"
    assert params["metadata"] == {"organisation": "demo"}


def test_event_ticket_still_reserves(start):
    run, create, reserve = start
    response = run(_request(TICKET))
    assert response["statusCode"] == 201
    reserve.assert_called_once()
    assert create.call_args.kwargs["metadata"] == {"organisation": "demo", "event_ksuid": "e1"}


def test_mixing_event_and_organisation_items_is_refused(start):
    run, create, reserve = start
    response = run(_request(PASS, TICKET))
    assert response["statusCode"] == 400
    reserve.assert_not_called()
    create.assert_not_called()


def _stripe_event(metadata):
    return {"detail": {"account": "acct_org", "data": {"object": {"id": "cs_1", "metadata": metadata}}}}


def test_expired_checkout_without_event_unreserves_nothing():
    with mock.patch.object(lambda_checkout, "_event_capacity_mutation") as reserve:
        response = lambda_checkout.unreserve(_stripe_event({"organisation": "demo"}))
    assert response["statusCode"] == 200
    reserve.assert_not_called()


def test_completed_checkout_without_event_creates_no_ticket():
    session = {"metadata": {"organisation": "demo"}, "line_items": {"data": []}}
    with mock.patch.object(lambda_checkout.stripe.checkout.Session, "retrieve", return_value=session), \
         mock.patch.object(lambda_checkout, "db"), \
         mock.patch.object(lambda_checkout, "_event_capacity_mutation") as reserve, \
         mock.patch.object(lambda_checkout, "trigger_eventbridge_event") as emit:
        response = lambda_checkout.completed(_stripe_event({}))
    assert response["statusCode"] == 200
    reserve.assert_not_called()
    emit.assert_not_called()


# --- Bundle-only items ---

def _stored(rows):
    """The table's items by (PK, SK), as get_item returns them."""
    def get_item(Key):
        row = rows.get((Key["PK"], Key["SK"]))
        return {"Item": row} if row else {}
    return get_item


def test_bundle_only_item_cannot_be_bought_alone(start):
    run, create, reserve = start
    lambda_checkout.db.Table.return_value.get_item.side_effect = _stored({
        ("ITEM#t1", "EVENT#e1"): {"name": "Masterclass", "not_purchaseable": True},
    })
    response = run(_request(TICKET))
    assert response["statusCode"] == 400
    assert "only be bought as part of a pass" in response["body"]
    reserve.assert_not_called()
    create.assert_not_called()


def test_item_that_no_longer_exists_is_refused(start):
    run, create, _ = start
    lambda_checkout.db.Table.return_value.get_item.side_effect = _stored({})
    assert run(_request(PASS))["statusCode"] == 400
    create.assert_not_called()


def test_bundles_and_items_sold_alone_still_check_out(start):
    run, create, _ = start
    lambda_checkout.db.Table.return_value.get_item.side_effect = _stored({
        ("ITEM#t1", "EVENT#e1"): {"name": "Ticket"},  # no flag: sold on its own, as before
    })
    bundle = {"ksuid": "b1", "entity_type": "BUNDLE", "name": "Full pass", "price_id": "price_b", "event_ksuid": "e1", "includes": ["t9"]}
    assert run(_request(TICKET))["statusCode"] == 201
    assert run(_request(bundle))["statusCode"] == 201


# --- Big passes: included items aren't sent to Stripe ---

BIG_PASS = {"ksuid": "b1", "entity_type": "BUNDLE", "name": "Premium pass", "price_id": "price_b", "event_ksuid": "e1",
            "includes": [f"3NTTycyTxmSXZKYf69fRLWPDbx{i:02d}" for i in range(26)]}


def test_pass_includes_are_not_put_in_stripe_metadata(start):
    # 26 item ids came to 713 characters and Stripe refused the session (limit 500 per value).
    run, create, _ = start
    assert run(_request(BIG_PASS))["statusCode"] == 201
    metadata = create.call_args.kwargs["line_items"][0]["metadata"]
    assert metadata == {"ksuid": "b1", "entity_type": "BUNDLE", "name": "Premium pass"}
    assert all(len(str(v)) <= 500 for v in metadata.values())


def _completed_line_items(line_metadata, rows):
    session = {"id": "cs_1", "metadata": {"organisation": "demo", "event_ksuid": "e1"},
               "line_items": {"data": [{"metadata": line_metadata}]}, "payment_intent": {"id": "pi_1"}}
    with mock.patch.object(lambda_checkout.stripe.checkout.Session, "retrieve", return_value=session), \
         mock.patch.object(lambda_checkout, "db") as db, \
         mock.patch.object(lambda_checkout, "_event_capacity_mutation"), \
         mock.patch.object(lambda_checkout, "trigger_eventbridge_event") as emit:
        db.Table.return_value.get_item.side_effect = _stored(rows)
        assert lambda_checkout.completed(_stripe_event({}))["statusCode"] == 200
    return emit.call_args.kwargs["data"]["line_items"]


def test_completed_pass_reads_its_includes_from_the_stored_bundle():
    line = _completed_line_items({"ksuid": "b1", "entity_type": "BUNDLE", "name": "Premium pass"},
                                 {("BUNDLE#b1", "EVENT#e1"): {"includes": ["i1", "i2"]}})
    assert line[0]["includes"] == ["i1", "i2"]


def test_sessions_started_before_the_change_keep_their_metadata_includes():
    line = _completed_line_items({"ksuid": "b1", "entity_type": "BUNDLE", "name": "Pass", "includes": '["i9"]'}, {})
    assert line[0]["includes"] == ["i9"]


def test_completed_item_and_missing_bundle_have_no_includes():
    assert _completed_line_items({"ksuid": "t1", "entity_type": "ITEM", "name": "Ticket"}, {})[0]["includes"] == []
    assert _completed_line_items({"ksuid": "b1", "entity_type": "BUNDLE", "name": "Pass"}, {})[0]["includes"] == []


# --- What the buyer is told when Stripe refuses the session ---

def _stripe_error(code=None, param=None):
    return lambda_checkout.stripe.error.InvalidRequestError("No such price: 'price_old'", param, code=code)


@pytest.mark.parametrize("error, reason", [
    (_stripe_error("resource_missing", "line_items[0][price]"), "isn't set up for payment in the organiser's Stripe account"),
    (_stripe_error(None, "line_items[0][metadata]"), "Stripe refused to start the payment"),
])
def test_failed_session_says_why_and_releases_the_place(start, error, reason):
    run, create, reserve = start
    error.request_id = "req_123"
    create.side_effect = error
    response = run(_request(TICKET))

    assert response["statusCode"] == 500
    message = json.loads(response["body"])["message"]
    assert reason in message
    assert "haven't been charged" in message and "(Reference: req_123)" in message
    assert reserve.call_count == 2  # reserved, then released
