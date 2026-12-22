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

BUYER = {"name": "Bea Buyer", "email": "bea@example.com", "phone": "07700900000"}
VERSION = {"checkout_version": lambda_checkout.CHECKOUT_VERSION}
URLS = {"success_url": "https://demo.example/checkout/success", "cancel_url": "https://demo.example/", "application_fee_amount": 90}


def _live(name, price_id, primary_price=1000, **extra):
    return {"status": "live", "name": name, "primary_price": primary_price, "stripe_primary_price_id": price_id, **extra}


# The org's table, by (PK, SK). Tests change rows with _rows(...) before running.
ROWS = {
    ("ORG#demo", "ORG#demo"): {"account_id": "acct_org"},
    ("EVENT#e1", "EVENT#e1"): {"status": "live", "remaining_capacity": 10},
    ("ITEM#t1", "EVENT#e1"): _live("Ticket", "price_t"),
    ("ITEM#t9", "EVENT#e1"): _live("Workshop", "price_t9"),
    ("BUNDLE#b1", "EVENT#e1"): _live("Full pass", "price_b", 3000, includes=["t9"]),
    # A shop item (organisation item, no event), with a named second price.
    ("ITEM#i1", "ORG#demo"): _live("Class pass", "price_pass", 5000,
                                   secondary_price=3000, secondary_price_name="Student", stripe_secondary_price_id="price_pass_student",
                                   tertiary_price=1000, stripe_tertiary_price_id="price_pass_unnamed"),
}


def _stored(rows):
    """get_item over rows keyed by (PK, SK)."""
    def get_item(Key, **_):
        row = rows.get((Key["PK"], Key["SK"]))
        return {"Item": dict(row)} if row else {}
    return get_item


def _shop_request(*items, **overrides):
    return lambda_checkout.CreateCheckoutRequest(buyer=BUYER, items=list(items), **VERSION, **URLS, **overrides)


def _event_request(*products, **overrides):
    tickets = [{"ticket_id": "tk1", "tier": "standard", "holder": {"name": "Bea Buyer", "email": "bea@example.com"},
                "products": [{"ksuid": ksuid, "entity_type": entity_type} for ksuid, entity_type in products]}]
    return lambda_checkout.CreateCheckoutRequest(event_ksuid="e1", buyer=BUYER, tickets=tickets, **VERSION, **URLS, **overrides)


SHOP_ITEM = {"ksuid": "i1", "price_tier": "primary"}
TICKET = ("t1", "ITEM")
PASS = ("b1", "BUNDLE")


@pytest.fixture
def start():
    session = {"id": "cs_1", "url": "https://checkout.stripe.test/cs_1"}
    rows = dict(ROWS)
    with mock.patch.object(lambda_checkout, "db") as db, \
         mock.patch.object(lambda_checkout, "get_organisation_settings", return_value=SimpleNamespace(account_id="acct_org", theme=None)), \
         mock.patch.object(lambda_checkout, "_resolve_discount", return_value={"allow_promotion_codes": True}), \
         mock.patch.object(lambda_checkout.stripe.checkout.Session, "create", return_value=session) as create, \
         mock.patch.object(lambda_checkout, "_event_capacity_mutation", return_value=SimpleNamespace(failed=False)) as reserve:
        db.Table.return_value.get_item.side_effect = _stored(rows)
        run = lambda request: lambda_checkout.start(request, "demo", "tester")
        run.rows = rows
        yield run, create, reserve


def _message(response):
    return json.loads(response["body"])["message"]


# --- Shop orders: organisation items, no event ---

def test_shop_item_checks_out_without_reserving(start):
    run, create, reserve = start
    response = run(_shop_request(SHOP_ITEM))
    assert response["statusCode"] == 201
    reserve.assert_not_called()
    params = create.call_args.kwargs
    assert params["line_items"] == [{"price": "price_pass", "quantity": 1, "metadata": {
        "ksuid": "i1", "entity_type": "ITEM", "name": "Class pass", "price_tier": "primary"}}]
    # No event, so no event_ksuid: completed() and unreserve() then know there's nothing to count or release.
    assert params["metadata"] == {"organisation": "demo", "checkout_version": "2026-12-18", "customer_name": "Bea Buyer",
                                  "customer_email": "bea@example.com", "buyer_phone": "07700900000"}
    assert params["customer_email"] == "bea@example.com"
    assert params["payment_intent_data"]["receipt_email"] == "bea@example.com"


def test_shop_item_is_charged_the_stored_price_for_the_chosen_tier(start):
    run, create, _ = start
    assert run(_shop_request({"ksuid": "i1", "price_tier": "secondary"}))["statusCode"] == 201
    assert create.call_args.kwargs["line_items"][0]["price"] == "price_pass_student"


def test_shop_item_price_without_a_name_is_refused(start):
    # The purchase card only offers a second or third price when it's named, so the buyer can tell them apart.
    run, create, _ = start
    response = run(_shop_request({"ksuid": "i1", "price_tier": "tertiary"}))
    assert response["statusCode"] == 400
    create.assert_not_called()


@pytest.mark.parametrize("row", [
    None,                                                    # no longer exists
    _live("Class pass", "price_pass", status="draft"),       # not live
    _live("Class pass", "price_pass", not_purchaseable=True),  # only sold in a pass
    _live("Class pass", "price_pass", primary_price=0),       # no price of its own: only sold in a pass
    _live("Class pass", None),                               # not published to Stripe
])
def test_shop_item_that_cannot_be_bought_is_refused(start, row):
    run, create, reserve = start
    run.rows.pop(("ITEM#i1", "ORG#demo"))
    if row:
        run.rows[("ITEM#i1", "ORG#demo")] = row
    assert run(_shop_request(SHOP_ITEM))["statusCode"] == 400
    reserve.assert_not_called()
    create.assert_not_called()


def test_bundle_only_shop_item_says_so(start):
    run, _, _ = start
    run.rows[("ITEM#i1", "ORG#demo")] = _live("Class pass", "price_pass", not_purchaseable=True)
    assert "only be bought as part of a pass" in _message(run(_shop_request(SHOP_ITEM)))


def test_sessions_carry_the_checkout_version(start):
    # eventbridge_handler reads it to fulfil the session with this code, not the legacy checkout's.
    run, create, _ = start
    for request in (_event_request(TICKET), _shop_request(SHOP_ITEM)):
        assert run(request)["statusCode"] == 201
        assert create.call_args.kwargs["metadata"]["checkout_version"] == "2026-12-18"


def test_shop_items_and_event_tickets_cannot_be_mixed(start):
    run, create, reserve = start
    request = _event_request(TICKET)
    request.items = [lambda_checkout.CreateCheckoutRequest(items=[SHOP_ITEM], **VERSION).items[0]]
    response = run(request)
    assert response["statusCode"] == 400
    reserve.assert_not_called()
    create.assert_not_called()


def test_shop_order_needs_the_buyer(start):
    run, create, _ = start
    response = run(lambda_checkout.CreateCheckoutRequest(items=[SHOP_ITEM], **VERSION, **URLS))
    assert response["statusCode"] == 400
    create.assert_not_called()


# --- Event orders ---

def test_event_ticket_still_reserves(start):
    run, create, reserve = start
    response = run(_event_request(TICKET))
    assert response["statusCode"] == 201
    reserve.assert_called_once()
    metadata = create.call_args.kwargs["metadata"]
    assert metadata["event_ksuid"] == "e1" and metadata["ticket_count"] == "1"
    assert create.call_args.kwargs["payment_intent_data"]["receipt_email"] == "bea@example.com"


def test_several_tickets_check_out_with_a_live_stripe_key(start):
    # Each ticket is fulfilled on its own (completed() publishes one per ticket), so live mode takes them too.
    run, create, reserve = start
    holders = [("tk1", "Bea Buyer", "bea@example.com"), ("tk2", "Fran Friend", "fran@example.com")]
    request = lambda_checkout.CreateCheckoutRequest(
        event_ksuid="e1", buyer=BUYER, **VERSION, **URLS,
        tickets=[{"ticket_id": ticket_id, "tier": "standard", "holder": {"name": name, "email": email},
                  "products": [{"ksuid": "t1", "entity_type": "ITEM"}]} for ticket_id, name, email in holders],
    )
    with mock.patch.object(lambda_checkout, "STRIPE_API_KEY", "sk_live_x"):
        response = run(request)
    assert response["statusCode"] == 201, response
    assert reserve.call_args.kwargs["reserved_delta"] == 2
    assert create.call_args.kwargs["metadata"]["ticket_count"] == "2"
    assert [line["metadata"]["ticket_id"] for line in create.call_args.kwargs["line_items"]] == ["tk1", "tk2"]


def test_bundle_only_event_item_cannot_be_bought_alone(start):
    run, create, reserve = start
    run.rows[("ITEM#t1", "EVENT#e1")] = _live("Masterclass", "price_t", not_purchaseable=True)
    response = run(_event_request(TICKET))
    assert response["statusCode"] == 400
    assert "only be bought" in _message(response)
    reserve.assert_not_called()
    create.assert_not_called()


def test_event_item_that_no_longer_exists_is_refused(start):
    run, create, _ = start
    run.rows.pop(("ITEM#t1", "EVENT#e1"))
    assert run(_event_request(TICKET))["statusCode"] == 400
    create.assert_not_called()


def test_bundles_and_items_sold_alone_still_check_out(start):
    run, _, _ = start
    assert run(_event_request(TICKET))["statusCode"] == 201
    assert run(_event_request(PASS))["statusCode"] == 201


# --- After Stripe: no event means nothing to release or count ---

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


# --- Big passes: included items aren't sent to Stripe ---

def test_pass_includes_are_not_put_in_stripe_metadata(start):
    # 26 item ids came to 713 characters and Stripe refused the session (limit 500 per value).
    run, create, _ = start
    included = [f"3NTTycyTxmSXZKYf69fRLWPDbx{i:02d}" for i in range(26)]
    run.rows[("BUNDLE#b1", "EVENT#e1")] = _live("Premium pass", "price_b", 3000, includes=included)
    for ksuid in included:
        run.rows[(f"ITEM#{ksuid}", "EVENT#e1")] = _live("Class", f"price_{ksuid}")
    assert run(_event_request(PASS))["statusCode"] == 201
    metadata = create.call_args.kwargs["line_items"][0]["metadata"]
    assert "includes" not in metadata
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
    response = run(_event_request(TICKET))

    assert response["statusCode"] == 500
    message = _message(response)
    assert reason in message
    assert "haven't been charged" in message and "(Reference: req_123)" in message
    assert reserve.call_count == 2  # reserved, then released


def test_failed_shop_session_says_why_and_releases_nothing(start):
    run, create, reserve = start
    create.side_effect = _stripe_error("resource_missing", "line_items[0][price]")
    response = run(_shop_request(SHOP_ITEM))
    assert response["statusCode"] == 500
    assert "haven't been charged" in _message(response)
    reserve.assert_not_called()


# --- Stripe branding: Stripe's iframe is painted as a card, like the order summary beside it ---

@pytest.mark.parametrize("theme, expected", [
    ({"palette_version": 2, "colour_page": "#000000", "colour_card": "#3B0F14", "colour_primary": "c03"},
     {"background_color": "#3B0F14", "button_color": "#cc0033"}),
    # Themes saved before palette_version 2 named the card colour colour_surface_light.
    ({"colour_surface_light": "#eeeeee"}, {"background_color": "#eeeeee"}),
    ({"palette_version": 2, "colour_page": "#000000"}, None),  # no card colour set: Stripe's default
])
def test_stripe_background_is_the_card_colour(start, theme, expected):
    run, create, _ = start
    run.rows[("EVENT#e1", "EVENT#e1")] = {"status": "live", "remaining_capacity": 10, "theme": theme}
    assert run(_event_request(TICKET))["statusCode"] == 201
    assert create.call_args.kwargs.get("branding_settings") == expected


# --- A pass can include the organisation's items (a t-shirt, a membership), not only the event's ---

@pytest.mark.parametrize("org_item, status", [
    ({"status": "live", "name": "T-shirt", "primary_price": 0}, 201),  # pass-only: no price of its own
    ({"status": "draft", "name": "T-shirt"}, 400),
    (None, 400),  # not the event's or the organisation's
])
def test_a_pass_can_include_an_organisation_item(start, org_item, status):
    run, create, _ = start
    run.rows[("BUNDLE#b1", "EVENT#e1")] = _live("Full pass", "price_b", 3000, includes=["t9", "shirt"])
    if org_item:
        run.rows[("ITEM#shirt", "ORG#demo")] = org_item
    assert run(_event_request(PASS))["statusCode"] == status
    assert create.called == (status == 201)


# --- A price stored as text (preview test data had "2500") is refused, not a 500 ---

@pytest.mark.parametrize("key, request_for", [
    (("ITEM#t1", "EVENT#e1"), lambda: _event_request(TICKET)),
    (("ITEM#i1", "ORG#demo"), lambda: _shop_request(SHOP_ITEM)),
])
def test_a_price_stored_as_text_is_refused(start, key, request_for):
    run, create, _ = start
    run.rows[key] = {**run.rows[key], "primary_price": "2500"}
    response = run(request_for())
    assert response["statusCode"] == 400
    assert "no valid published price" in _message(response)
    create.assert_not_called()


# --- Going back from payment expires the open Stripe session ---

@pytest.mark.parametrize("status, org, secret, expected", [
    ("open", "demo", "secret", 200),
    ("expired", "demo", "secret", 200),
    ("complete", "demo", "secret", 409),
    ("open", "other", "secret", 404),
    ("open", "demo", "wrong", 403),
])
def test_expire_checkout(status, org, secret, expected):
    session = {"status": status, "metadata": {"organisation": org}, "client_secret": "secret"}
    event = {
        "rawPath": "/public/demo/checkout/expire",
        "pathParameters": {"organisation": "demo"},
        "requestContext": {"http": {"method": "POST"}},
        "body": json.dumps({"stripe_session_id": "cs_1", "stripe_client_secret": secret}),
    }
    with mock.patch.object(lambda_checkout, "get_organisation_settings", return_value=SimpleNamespace(account_id="acct_org")), \
         mock.patch.object(lambda_checkout.stripe.checkout.Session, "retrieve", return_value=session), \
         mock.patch.object(lambda_checkout.stripe.checkout.Session, "expire") as expire, \
         mock.patch.object(lambda_checkout, "_event_capacity_mutation") as capacity:
        assert lambda_checkout.lambda_handler(event, None)["statusCode"] == expected
        if status == "open" and expected == 200:
            expire.assert_called_once_with("cs_1", stripe_account="acct_org")
        else:
            expire.assert_not_called()
        capacity.assert_not_called()


def test_hosted_event_cancel_requires_the_issued_secret(start):
    run, create, _ = start
    response = run(_event_request(TICKET, embedded=False))
    secret = json.loads(response["body"])["checkout"]["hosted_cancel_secret"]
    metadata = create.call_args.kwargs["metadata"]
    assert secret not in metadata.values()
    session = {"status": "open", "metadata": metadata, "client_secret": None}
    with mock.patch.object(lambda_checkout, "get_organisation_settings", return_value=SimpleNamespace(account_id="acct_org")), \
         mock.patch.object(lambda_checkout.stripe.checkout.Session, "retrieve", return_value=session), \
         mock.patch.object(lambda_checkout.stripe.checkout.Session, "expire") as expire:
        for credential, expected in [("wrong", 403), (secret, 200)]:
            request = lambda_checkout.ExpireCheckoutRequest(stripe_session_id="cs_1", stripe_client_secret=credential)
            assert lambda_checkout.expire(request, "demo", "buyer")["statusCode"] == expected
        expire.assert_called_once_with("cs_1", stripe_account="acct_org")
