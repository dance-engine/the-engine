"""
External events: an event whose tickets are sold somewhere else.
booking_mode "listing" links straight out, "external_tickets" has our page but someone else's checkout.
Events with no booking_mode are hosted, as they were before.
"""
import os
import sys
from types import SimpleNamespace
from unittest import mock

import pytest

os.environ.setdefault("STAGE_NAME", "test")
os.environ.setdefault("ORG_TABLE_NAME_TEMPLATE", "test-org-org_name")
os.environ.setdefault("STRIPE_API_KEY", "sk_test_x")
os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-1")

FUNCTIONS = os.path.join(os.path.dirname(__file__), "..", "..", "functions")
for folder in ("events", "items", "bundles", "checkout"):
    sys.path.append(os.path.join(FUNCTIONS, folder))

from _pydantic.models.models_extended import EventModel  # noqa: E402
from _pydantic.models.events_models import BookingMode, Status  # noqa: E402
from _shared.helpers import is_external_event  # noqa: E402
import lambda_events  # noqa: E402
import lambda_items  # noqa: E402
import lambda_bundles  # noqa: E402
import lambda_checkout  # noqa: E402

DATES = {"starts_at": "2027-01-01T20:00:00Z", "ends_at": "2027-01-01T23:00:00Z"}


def _event(**fields):
    return EventModel(ksuid="e1", name="Salsa Night", organisation="demo", **DATES, **fields)


def _table(stored_item=None):
    table = mock.MagicMock()
    table.get_item.return_value = {"Item": stored_item} if stored_item is not None else {}
    return table


# --- Model ---

def test_event_without_booking_mode_is_hosted_and_does_not_store_one():
    event = _event()
    assert event.is_hosted
    assert "booking_mode" not in event.to_dynamo()


@pytest.mark.parametrize("mode", [BookingMode.listing, BookingMode.external_tickets])
def test_external_modes_are_not_hosted(mode):
    assert not _event(booking_mode=mode, external_url="https://tickets.example/e").is_hosted


@pytest.mark.parametrize("url", [
    "javascript:alert(1)",
    "http://tickets.example/e",
    "https://",
    "tickets.example/e",
])
def test_external_url_must_be_a_full_https_link(url):
    with pytest.raises(ValueError, match="external_url"):
        _event(booking_mode="listing", external_url=url)


def test_blank_external_url_is_treated_as_unset():
    event = _event(external_url="  ")
    assert event.external_url is None


def test_live_listing_needs_a_link():
    with pytest.raises(ValueError, match="external_url"):
        _event(status=Status.live, booking_mode="listing")


def test_live_listing_does_not_need_description_or_capacity():
    event = _event(status=Status.live, booking_mode="listing", external_url="https://tickets.example/e")
    assert event.status == Status.live


def test_live_external_tickets_needs_description_but_not_capacity():
    with pytest.raises(ValueError, match="description"):
        _event(status=Status.live, booking_mode="external_tickets", external_url="https://tickets.example/e")
    event = _event(status=Status.live, booking_mode="external_tickets",
                   external_url="https://tickets.example/e", description="A great night")
    assert event.status == Status.live


def test_live_hosted_event_still_needs_capacity():
    with pytest.raises(ValueError, match="capacity"):
        _event(status=Status.live, description="A great night")


def test_public_event_includes_booking_fields():
    public = _event(booking_mode="external_tickets", external_url="https://tickets.example/e",
                    external_cta_label="Book on Fatsoma").to_public()
    assert public.booking_mode == BookingMode.external_tickets
    assert public.external_url == "https://tickets.example/e"
    assert public.external_cta_label == "Book on Fatsoma"


# --- Shared helper ---

@pytest.mark.parametrize("stored, expected", [
    (None, False),                                         # no such event: leave 404s to the caller
    ({"PK": "EVENT#e1"}, False),                           # older event, no booking_mode
    ({"PK": "EVENT#e1", "booking_mode": "hosted"}, False),
    ({"PK": "EVENT#e1", "booking_mode": "listing"}, True),
    ({"PK": "EVENT#e1", "booking_mode": "external_tickets"}, True),
])
def test_is_external_event(stored, expected):
    assert is_external_event(_table(stored), "e1") is expected


def test_is_external_event_skips_the_read_without_an_event():
    table = _table()
    assert is_external_event(table, None) is False
    table.get_item.assert_not_called()


# --- Events lambda: changing booking_mode ---

@pytest.mark.parametrize("stored", [
    {"number_sold": 3},
    {"number_sold": 0, "reserved": 1},
    {"booking_mode": "hosted", "number_sold": 1},
])
def test_event_with_sales_cannot_become_external(stored):
    event = _event(booking_mode="listing", external_url="https://tickets.example/e")
    assert lambda_events._booking_mode_change_conflict(_table(stored), event)


@pytest.mark.parametrize("stored", [
    {"number_sold": 0, "reserved": 0},                     # hosted, nothing sold
    {"booking_mode": "listing", "number_sold": 0},         # already external
    None,                                                  # not saved yet
])
def test_event_without_sales_can_become_external(stored):
    event = _event(booking_mode="listing", external_url="https://tickets.example/e")
    assert lambda_events._booking_mode_change_conflict(_table(stored), event) is None


def test_staying_hosted_skips_the_read():
    table = _table({"number_sold": 3})
    assert lambda_events._booking_mode_change_conflict(table, _event()) is None
    table.get_item.assert_not_called()


# --- Items and bundles: nothing to sell on an external event ---

@pytest.mark.parametrize("call", [
    lambda: lambda_items.create(lambda_items.CreateItemRequest(items=[{"name": "Ticket"}]), "demo", "e1"),
    lambda: lambda_items.publish_items(lambda_items.PublishItemsRequest(items=["i1"]), "demo", "e1"),
    lambda: lambda_bundles.create(lambda_bundles.CreateBundleRequest(bundles=[{"name": "Pass"}]), "demo", "e1"),
    lambda: lambda_bundles.publish(lambda_bundles.PublishBundlesRequest(bundles=["b1"]), "demo", "e1"),
], ids=["create item", "publish items", "create bundle", "publish bundles"])
def test_external_event_refuses_items_and_bundles(call):
    table = _table({"PK": "EVENT#e1", "booking_mode": "listing"})
    with mock.patch.object(lambda_items, "db") as items_db, mock.patch.object(lambda_bundles, "db") as bundles_db:
        items_db.Table.return_value = table
        bundles_db.Table.return_value = table
        response = call()
    assert response["statusCode"] == 409
    table.put_item.assert_not_called()
    table.update_item.assert_not_called()


# --- Checkout ---

def _checkout_request():
    return lambda_checkout.CreateCheckoutRequest(
        checkout_version=lambda_checkout.CHECKOUT_VERSION,
        event_ksuid="e1",
        buyer={"name": "Bea Buyer", "email": "bea@example.com", "phone": "07700900000"},
        tickets=[{"ticket_id": "tk1", "tier": "standard", "holder": {"name": "Bea Buyer", "email": "bea@example.com"},
                  "products": [{"ksuid": "t1", "entity_type": "ITEM"}]}],
        success_url="https://demo.example/checkout/success",
        cancel_url="https://demo.example/",
        application_fee_amount=90,
    )


def _checkout_table(booking_mode):
    """The org's table with a live event in the given booking mode, its ticket and the org's Stripe account."""
    rows = {
        ("EVENT#e1", "EVENT#e1"): {"status": "live", "remaining_capacity": 10, **({"booking_mode": booking_mode} if booking_mode else {})},
        ("ITEM#t1", "EVENT#e1"): {"status": "live", "name": "Ticket", "primary_price": 1000, "stripe_primary_price_id": "price_t"},
        ("ORG#demo", "ORG#demo"): {"account_id": "acct_org"},
    }
    return lambda Key, **_: {"Item": rows[(Key["PK"], Key["SK"])]} if (Key["PK"], Key["SK"]) in rows else {}


def test_reservation_only_applies_to_hosted_events():
    with mock.patch("functions.checkout.capacity.transact_upsert") as upsert:
        lambda_checkout._event_capacity_mutation(
            mock.MagicMock(), organisation_slug="demo", event_ksuid="e1",
            reserved_delta=1, remaining_capacity_delta=-1, current_time="2027-01-01T00:00:00Z",
            require_remaining_at_least=1, require_hosted=True,
        )
    kwargs = upsert.call_args.kwargs
    assert "#remaining_capacity >= :min" in kwargs["condition_expression"]
    assert "attribute_not_exists(#booking_mode) OR #booking_mode = :hosted" in kwargs["condition_expression"]
    assert kwargs["extra_expression_attr_values"][":hosted"] == "hosted"


def test_unreserving_does_not_check_booking_mode():
    with mock.patch("functions.checkout.capacity.transact_upsert") as upsert:
        lambda_checkout._event_capacity_mutation(
            mock.MagicMock(), organisation_slug="demo", event_ksuid="e1",
            reserved_delta=-1, remaining_capacity_delta=1, current_time="2027-01-01T00:00:00Z",
        )
    assert upsert.call_args.kwargs["condition_expression"] is None


@pytest.mark.parametrize("booking_mode", ["listing", "external_tickets"])
def test_checkout_for_external_event_is_refused_before_stripe(booking_mode):
    with mock.patch.object(lambda_checkout, "db") as db, \
         mock.patch.object(lambda_checkout, "_event_capacity_mutation") as reserve, \
         mock.patch.object(lambda_checkout.stripe.checkout.Session, "create") as create:
        db.Table.return_value.get_item.side_effect = _checkout_table(booking_mode)
        response = lambda_checkout.start(_checkout_request(), "demo", "tester")
    assert response["statusCode"] == 409
    assert "not sold here" in response["body"]
    reserve.assert_not_called()
    create.assert_not_called()


def test_hosted_event_reserves_only_while_still_hosted():
    # The order is checked first, but the event could change before the reservation, so that's conditional too.
    with mock.patch.object(lambda_checkout, "db") as db, \
         mock.patch.object(lambda_checkout, "get_organisation_settings", return_value=SimpleNamespace(account_id="acct_org", theme=None)), \
         mock.patch.object(lambda_checkout, "_resolve_discount", return_value={}), \
         mock.patch.object(lambda_checkout, "_event_capacity_mutation", return_value=SimpleNamespace(failed=False)) as reserve, \
         mock.patch.object(lambda_checkout.stripe.checkout.Session, "create", return_value={"id": "cs_1"}):
        db.Table.return_value.get_item.side_effect = _checkout_table(None)
        response = lambda_checkout.start(_checkout_request(), "demo", "tester")
    assert response["statusCode"] == 201
    assert reserve.call_args.kwargs["require_hosted"] is True


@pytest.mark.parametrize("old_item, expected", [
    (None, False),
    ({}, False),
    ({"booking_mode": {"S": "hosted"}}, False),
    ({"booking_mode": {"S": "external_tickets"}}, True),
])
def test_is_external_event_from_failed_reservation(old_item, expected):
    assert lambda_checkout._is_external_event(old_item) is expected


# --- Events lambda: creating events ---

@pytest.fixture
def create():
    ok = SimpleNamespace(success=True, error=None)
    with mock.patch.object(lambda_events, "db"), \
         mock.patch.object(lambda_events, "trigger_eventbridge_event"), \
         mock.patch.object(lambda_events.EventModel, "upsert", autospec=True, return_value=ok) as event_upsert, \
         mock.patch.object(lambda_events.LocationModel, "upsert", return_value=ok) as location_upsert:
        def run(**fields):
            request = lambda_events.CreateEventRequest(event={"name": "Salsa Night", **DATES, **fields})
            return lambda_events.create_event(request, "demo", "tester")
        yield run, event_upsert, location_upsert


def test_redirect_event_can_be_created_without_a_location(create):
    run, event_upsert, location_upsert = create
    response = run(booking_mode="listing", external_url="https://organiser.example/e")
    assert response["statusCode"] == 201
    saved = event_upsert.call_args.args[0]
    assert saved.booking_mode == BookingMode.listing
    location_upsert.assert_not_called()


def test_new_event_is_hosted_by_default(create):
    run, event_upsert, location_upsert = create
    response = run(location={"name": "Hall"})
    assert response["statusCode"] == 201
    assert event_upsert.call_args.args[0].booking_mode == BookingMode.hosted
    location_upsert.assert_called_once()


# --- Click counting ---

from botocore.exceptions import ClientError  # noqa: E402


def _click_api_event(raw_path="/public/demo/events/e1/click", method="POST"):
    return {
        "rawPath": raw_path,
        "pathParameters": {"organisation": "demo", "ksuid": "e1"},
        "requestContext": {"http": {"method": method}, "accountId": "anonymous"},
        "headers": {},
    }


def test_click_adds_one_to_a_live_external_event():
    table = mock.MagicMock()
    with mock.patch.object(lambda_events, "db") as db:
        db.Table.return_value = table
        response = lambda_events.lambda_handler(_click_api_event(), None)
    assert response["statusCode"] == 200
    db.Table.assert_called_once_with("test-org-demo")
    kwargs = table.update_item.call_args.kwargs
    assert kwargs["Key"] == {"PK": "EVENT#e1", "SK": "EVENT#e1"}
    assert kwargs["UpdateExpression"] == "ADD #clicks :one"
    assert "#status = :live" in kwargs["ConditionExpression"]
    assert {kwargs["ExpressionAttributeValues"][k] for k in (":mode_a", ":mode_b")} == {"listing", "external_tickets"}


@pytest.mark.parametrize("code", ["ConditionalCheckFailedException", "ResourceNotFoundException"])
def test_click_on_hosted_draft_or_missing_event_is_not_counted(code):
    table = mock.MagicMock()
    table.update_item.side_effect = ClientError({"Error": {"Code": code, "Message": ""}}, "UpdateItem")
    with mock.patch.object(lambda_events, "db") as db:
        db.Table.return_value = table
        response = lambda_events.lambda_handler(_click_api_event(), None)
    assert response["statusCode"] == 404


def test_other_public_posts_are_refused():
    with mock.patch.object(lambda_events, "db") as db:
        response = lambda_events.lambda_handler(_click_api_event(raw_path="/public/demo/events/e1"), None)
    assert response["statusCode"] == 405
    db.Table.return_value.update_item.assert_not_called()


def test_clients_cannot_set_the_click_count(create):
    run, event_upsert, _ = create
    run(location={"name": "Hall"}, external_clicks=9999)
    saved = event_upsert.call_args.args[0]
    assert saved.external_clicks is None


def test_click_count_is_not_public():
    event = _event(booking_mode="listing", external_url="https://organiser.example/e", external_clicks=5)
    assert "external_clicks" not in event.to_public().model_dump()
