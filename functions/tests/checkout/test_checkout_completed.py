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

BUYER = {"customer_name": "Bea Buyer", "customer_email": "bea@example.com", "buyer_phone": "07700900000"}


def _line(ticket_id, holder_name, holder_email, ksuid="i1"):
    return {"metadata": {
        "ticket_id": ticket_id, "tier": "standard", "ksuid": ksuid, "entity_type": "ITEM", "name": "Ticket",
        "holder_name": holder_name, "holder_email": holder_email,
    }}


def _session(lines, has_more=False, metadata=None, customer_details=None):
    return {
        "id": "cs_1",
        "metadata": {"organisation": "demo", "event_ksuid": "e1", "ticket_count": "2", **(BUYER if metadata is None else metadata)},
        "customer_details": customer_details,
        "payment_intent": {"id": "pi_1"},
        "line_items": {"data": lines, "has_more": has_more},
    }


@pytest.fixture
def complete():
    with mock.patch.object(lambda_checkout, "db"), \
         mock.patch.object(lambda_checkout, "_event_capacity_mutation", return_value=SimpleNamespace(failed=False)), \
         mock.patch.object(lambda_checkout, "trigger_eventbridge_event") as publish, \
         mock.patch.object(lambda_checkout.stripe.checkout.Session, "retrieve") as retrieve, \
         mock.patch.object(lambda_checkout.stripe.checkout.Session, "list_line_items") as list_line_items:
        def run(session):
            retrieve.return_value = session
            response = lambda_checkout.completed({"detail": {"account": "acct_org", "data": {"object": {"id": "cs_1"}}}})
            assert response["statusCode"] == 200, response
            return [call.kwargs for call in publish.call_args_list]
        run.list_line_items = list_line_items
        yield run


def test_each_ticket_is_published_with_its_holder_and_the_sessions_buyer(complete):
    published = complete(_session([
        _line("t1", "Bea Buyer", "BEA@example.com"),
        _line("t2", "Fran Friend", "fran@example.com"),
    ]))
    assert [p["data"]["ticket_id"] for p in published] == ["t1", "t2"]
    assert [p["meta"]["idempotency_key"] for p in published] == ["checkout:cs_1:t1", "checkout:cs_1:t2"]
    for p in published:
        assert p["data"]["buyer_name"] == "Bea Buyer"
        assert p["data"]["buyer_email"] == "bea@example.com"
        assert p["data"]["buyer_phone"] == "07700900000"
    assert published[1]["data"]["name_on_ticket"] == "Fran Friend"
    assert published[1]["data"]["customer_email"] == "fran@example.com"


def test_buyers_phone_goes_only_on_the_ticket_the_buyer_holds(complete):
    published = complete(_session([
        _line("t1", "Bea Buyer", "BEA@example.com"),
        _line("t2", "Fran Friend", "fran@example.com"),
    ]))
    assert published[0]["data"]["customer_phone"] == "07700900000"
    assert published[1]["data"]["customer_phone"] is None


def test_no_name_from_stripe_does_not_crash(complete):
    published = complete(_session([_line("t1", "Fran Friend", "fran@example.com")], metadata={}, customer_details=None))
    assert published[0]["data"]["buyer_name"] is None


def test_an_order_over_ten_lines_is_paged_in(complete):
    all_lines = [_line(f"t{i}", f"Holder {i}", f"h{i}@example.com") for i in range(12)]
    complete.list_line_items.return_value.auto_paging_iter.return_value = iter(all_lines)
    published = complete(_session(all_lines[:10], has_more=True))
    complete.list_line_items.assert_called_once_with("cs_1", limit=100, stripe_account="acct_org")
    assert len(published) == 12


def test_each_ticket_of_a_session_gets_its_own_ticket_creation_key(complete):
    # Ticket creation drops a request whose key it has already seen: one key per session would lose the second ticket.
    from functions.tickets.shared.shared_tickets import build_ticket_creation_key

    published = complete(_session([
        _line("t1", "Bea Buyer", "bea@example.com"),
        _line("t2", "Fran Friend", "fran@example.com"),
    ]))
    keys = [build_ticket_creation_key(ticket_data=p["data"], meta=p["meta"]) for p in published]
    assert keys == ["checkout:cs_1:t1", "checkout:cs_1:t2"]
