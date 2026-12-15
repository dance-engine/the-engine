import json
import os
import sys
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

import pytest

os.environ.setdefault("STAGE_NAME", "test")
os.environ.setdefault("ORG_TABLE_NAME_TEMPLATE", "test-org-org_name")
os.environ.setdefault("STRIPE_API_KEY", "sk_test_x")
os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-1")

sys.path.append(os.path.join(os.path.dirname(__file__), "..", "..", "functions", "epos"))

import lambda_epos  # noqa: E402
from lambda_epos import EposError  # noqa: E402

EVENT = "evt1"
PASS = {"PK": "BUNDLE#b1", "SK": f"EVENT#{EVENT}", "entity_type": "BUNDLE", "name": "Full pass",
        "primary_price": Decimal(10000), "secondary_price": Decimal(8000), "secondary_price_name": "Student",
        "includes": ["i1", "i2"]}
PARTY = {"PK": "ITEM#i3", "SK": f"EVENT#{EVENT}", "entity_type": "ITEM", "name": "Saturday party",
         "primary_price": Decimal(2000), "secondary_price": Decimal(1800), "secondary_price_name": "Early bird"}
TSHIRT = {"PK": "ITEM#t1", "SK": "ORG#demo", "entity_type": "ITEM", "name": "T-shirt", "status": "live",
          "primary_price": Decimal(1500), "secondary_price": Decimal(1200), "secondary_price_name": "Student"}
DRAFT_PASS = {"PK": "ITEM#t2", "SK": "ORG#demo", "entity_type": "ITEM", "name": "Class pass", "status": "draft",
              "primary_price": Decimal(5000)}


class FakeTable:
    def __init__(self, *rows):
        self.rows = {(r["PK"], r["SK"]): dict(r) for r in rows}

    def get_item(self, Key):
        row = self.rows.get((Key["PK"], Key["SK"]))
        return {"Item": dict(row)} if row else {}


def line(ksuid, entity_type):
    return SimpleNamespace(ksuid=ksuid, entity_type=entity_type)


def http_event(organisations, method="GET", path="/demo/epos/readers", body=None, path_parameters=None):
    return {
        "requestContext": {"http": {"method": method}, "authorizer": {"lambda": {"organisations": organisations, "user_id": "user_1"}}},
        "rawPath": path,
        "pathParameters": {"organisation": "demo", **(path_parameters or {})},
        **({"body": json.dumps(body)} if body is not None else {}),
    }


# ---------- permissions

@pytest.mark.parametrize("organisations,allowed", [
    ({"demo": ["epos"]}, True),
    ({"demo": ["scanning"]}, False),
    ({"other": ["epos"]}, False),
    ({"*": []}, True),                       # super admin, as apps/core treats it
    ({"*": ["superadmin"]}, True),
    ({"*": ["scanning"]}, False),
    ({"*": ["epos"]}, True),
    (json.dumps({"demo": ["epos"]}), True),  # context may arrive as a JSON string
    ({}, False),
])
def test_epos_role_is_needed(organisations, allowed):
    assert lambda_epos.can_use_epos(http_event(organisations), "demo") is allowed


def test_handler_refuses_without_role():
    response = lambda_epos.lambda_handler(http_event({"demo": ["scanning"]}), None)
    assert response["statusCode"] == 403


# ---------- pricing

def test_prices_come_from_the_database():
    lines = lambda_epos.price_basket(FakeTable(PASS, PARTY), EVENT, [line("b1", "BUNDLE"), line("i3", "item")], "standard")
    assert [l["amount"] for l in lines] == [10000, 2000]
    assert lines[0]["includes"] == ["i1", "i2"]
    assert lines[1]["includes"] == []


def test_student_tier_only_uses_prices_named_student():
    lines = lambda_epos.price_basket(FakeTable(PASS, PARTY), EVENT, [line("b1", "BUNDLE"), line("i3", "ITEM")], "student")
    # The pass has a Student price; the party's secondary price is an early bird, so it stays standard.
    assert [l["amount"] for l in lines] == [8000, 2000]
    assert lines[0]["price_name"] == "Student"


def test_unknown_or_duplicate_lines_are_refused():
    with pytest.raises(EposError) as missing:
        lambda_epos.price_basket(FakeTable(PASS), EVENT, [line("nope", "ITEM")], "standard")
    assert missing.value.status == 404
    with pytest.raises(EposError):
        lambda_epos.price_basket(FakeTable(PASS), EVENT, [line("b1", "BUNDLE"), line("b1", "BUNDLE")], "standard")
    with pytest.raises(EposError):
        lambda_epos.price_basket(FakeTable(PASS), EVENT, [], "standard")


WORKSHOP = {"PK": "ITEM#i1", "SK": f"EVENT#{EVENT}", "entity_type": "ITEM", "name": "Masterclass",
            "primary_price": Decimal(0), "not_purchaseable": True}


def test_bundle_only_items_cannot_be_rung_up_alone():
    with pytest.raises(EposError) as refused:
        lambda_epos.price_basket(FakeTable(PASS, WORKSHOP), EVENT, [line("i1", "ITEM")], "standard")
    assert refused.value.status == 409
    # The pass that includes it still sells.
    lines = lambda_epos.price_basket(FakeTable(PASS, WORKSHOP), EVENT, [line("b1", "BUNDLE")], "standard")
    assert [l["amount"] for l in lines] == [10000]


def test_quote_applies_discount_and_fee():
    lines = [{"ksuid": "b1", "entity_type": "BUNDLE", "name": "Full pass", "price_name": "Standard", "amount": 10000}]
    quote = lambda_epos.build_quote(lines, {"code": "TEN", "percent_off": 10}, "acct_x")
    assert quote["subtotal"] == 10000
    assert quote["discount"] == {"code": "TEN", "amount": 1000}
    assert quote["total"] == 9000
    assert quote["application_fee_amount"] == 150  # 1.5% + 15p of what is charged

    capped = lambda_epos.build_quote(lines, {"code": "BIG", "amount_off": 50000}, "acct_x")
    assert capped["total"] == 0 and capped["discount"]["amount"] == 10000


def test_fee_exempt_account():
    assert lambda_epos.application_fee("acct_1RnpiyD1ZofqWwLa", 10000) == 0


# ---------- discount codes

def _coupon(**overrides):
    coupon = {"id": "co_1", "valid": True, "percent_off": 10, "amount_off": None, "currency": None,
              "max_redemptions": None, "applies_to": None}
    coupon.update(overrides)
    return coupon


def _promo(**overrides):
    promo = {"id": "promo_1", "promotion": {"type": "coupon", "coupon": "co_1"}, "max_redemptions": None,
             "customer": None, "restrictions": {"first_time_transaction": False, "minimum_amount": None}}
    promo.update(overrides)
    return promo


def _resolve(promos, coupon):
    with mock.patch.object(lambda_epos.stripe.PromotionCode, "list", return_value=SimpleNamespace(data=promos)), \
         mock.patch.object(lambda_epos.stripe.Coupon, "retrieve", return_value=coupon) as retrieve:
        return lambda_epos.resolve_discount("SUMMER", "acct_x"), retrieve


def test_plain_promotion_code_works():
    discount, retrieve = _resolve([_promo()], _coupon())
    assert discount["percent_off"] == 10 and discount["promotion_code_id"] == "promo_1"
    assert retrieve.call_args.args[0] == "co_1"


def test_older_promotion_code_shape_works():
    discount, _ = _resolve([_promo(promotion=None, coupon={"id": "co_1"})], _coupon())
    assert discount["coupon_id"] == "co_1"


@pytest.mark.parametrize("promo,coupon", [
    (_promo(max_redemptions=100), _coupon()),
    (_promo(restrictions={"first_time_transaction": True}), _coupon()),
    (_promo(restrictions={"minimum_amount": 5000}), _coupon()),
    (_promo(), _coupon(max_redemptions=5)),
    (_promo(), _coupon(applies_to={"products": ["prod_1"]})),
    (_promo(), _coupon(percent_off=None, amount_off=500, currency="eur")),
    (_promo(), _coupon(valid=False)),
])
def test_codes_with_limits_are_refused(promo, coupon):
    with pytest.raises(EposError) as e:
        _resolve([promo], coupon)
    assert e.value.status == 400


def test_no_code_means_no_discount():
    assert lambda_epos.resolve_discount("  ", "acct_x") is None


# ---------- sales

def _sale_request(**overrides):
    body = {"event_ksuid": EVENT, "line_items": [{"ksuid": "b1", "entity_type": "BUNDLE"}], "reader_id": "tmr_1",
            "customer": {"name": "Sam", "email": "sam@example.com", "phone": "07700900000"}}
    body.update(overrides)
    return lambda_epos.StartEposSaleRequest(**body)


@pytest.fixture
def sale_mocks():
    with mock.patch.object(lambda_epos, "_account_id", return_value="acct_x"), \
         mock.patch.object(lambda_epos, "_table", return_value=FakeTable(PASS, PARTY, TSHIRT, DRAFT_PASS)), \
         mock.patch.object(lambda_epos, "event_capacity_mutation", return_value=SimpleNamespace(failed=False)) as capacity, \
         mock.patch.object(lambda_epos.stripe.PaymentIntent, "create", return_value=SimpleNamespace(id="pi_1")) as create, \
         mock.patch.object(lambda_epos.stripe.PaymentIntent, "cancel") as cancel, \
         mock.patch.object(lambda_epos.stripe.terminal.Reader, "process_payment_intent") as process:
        yield SimpleNamespace(capacity=capacity, create=create, cancel=cancel, process=process)


def test_sale_reserves_charges_and_sends_to_till(sale_mocks):
    response = lambda_epos.start_sale(_sale_request(pricing_tier="student"), "demo", "user_1")
    assert response["statusCode"] == 201

    reserve = sale_mocks.capacity.call_args.kwargs
    assert reserve["reserved_delta"] == 1 and reserve["require_hosted"] is True

    params = sale_mocks.create.call_args.kwargs
    assert params["amount"] == 8000
    assert params["payment_method_types"] == ["card_present"]
    assert params["stripe_account"] == "acct_x"
    assert params["receipt_email"] == "sam@example.com"
    assert params["metadata"]["source"] == "dance-engine-epos"
    assert params["metadata"]["items"] == "BUNDLE:b1"
    assert params["metadata"]["customer_phone"] == "07700900000"
    assert params["metadata"]["sold_by"] == "user_1"

    assert sale_mocks.process.call_args.args[0] == "tmr_1"
    assert sale_mocks.process.call_args.kwargs["payment_intent"] == "pi_1"


def test_busy_till_cancels_the_payment(sale_mocks):
    sale_mocks.process.side_effect = lambda_epos.stripe.InvalidRequestError("Reader is busy", None)
    with pytest.raises(EposError) as e:
        lambda_epos.start_sale(_sale_request(), "demo", "user_1")
    assert e.value.status == 409
    # Cancelling fires payment_intent.canceled, which gives the place back; no direct release here.
    sale_mocks.cancel.assert_called_once()
    assert sale_mocks.capacity.call_count == 1


def test_failed_payment_intent_releases_place(sale_mocks):
    sale_mocks.create.side_effect = lambda_epos.stripe.APIConnectionError("down")
    with pytest.raises(EposError):
        lambda_epos.start_sale(_sale_request(), "demo", "user_1")
    assert [c.kwargs["reserved_delta"] for c in sale_mocks.capacity.call_args_list] == [1, -1]


def test_sale_needs_customer_email(sale_mocks):
    with pytest.raises(EposError):
        lambda_epos.start_sale(_sale_request(customer={"name": "Sam", "email": "nope"}), "demo", "user_1")
    sale_mocks.capacity.assert_not_called()


def test_sold_out_event_is_refused(sale_mocks):
    sale_mocks.capacity.return_value = SimpleNamespace(
        failed=True, failures=[SimpleNamespace(old_item=None, inferred="remaining_capacity_insufficient", code="x")])
    with pytest.raises(EposError) as e:
        lambda_epos.start_sale(_sale_request(), "demo", "user_1")
    assert e.value.message == "Event is at capacity."
    sale_mocks.create.assert_not_called()


# ---------- organisation items

def test_organisation_items_are_priced_from_the_organisation():
    lines = lambda_epos.price_basket(FakeTable(TSHIRT), None, [line("t1", "ORG_ITEM")], "student", "demo")
    assert lines[0]["amount"] == 1200 and lines[0]["entity_type"] == "ORG_ITEM"


def test_organisation_items_must_be_live():
    with pytest.raises(EposError) as e:
        lambda_epos.price_basket(FakeTable(DRAFT_PASS), None, [line("t2", "ORG_ITEM")], "standard", "demo")
    assert e.value.status == 409


def test_event_lines_need_an_event():
    with pytest.raises(EposError):
        lambda_epos.price_basket(FakeTable(PASS), None, [line("b1", "BUNDLE")], "standard", "demo")


def test_shop_sale_needs_no_customer_or_place(sale_mocks):
    request = _sale_request(event_ksuid=None, line_items=[{"ksuid": "t1", "entity_type": "ORG_ITEM"}], customer=None)
    response = lambda_epos.start_sale(request, "demo", "user_1")
    assert response["statusCode"] == 201
    assert json.loads(response["body"])["sale"]["has_ticket"] is False
    sale_mocks.capacity.assert_not_called()
    params = sale_mocks.create.call_args.kwargs
    assert params["amount"] == 1500 and params["receipt_email"] is None
    assert params["metadata"]["items"] == "ORG_ITEM:t1"
    assert "event_ksuid" not in params["metadata"] and "customer_email" not in params["metadata"]


def test_shop_sale_at_an_event_keeps_the_event_for_reporting(sale_mocks):
    request = _sale_request(line_items=[{"ksuid": "t1", "entity_type": "ORG_ITEM"}], customer={"email": "sam@example.com"})
    lambda_epos.start_sale(request, "demo", "user_1")
    metadata = sale_mocks.create.call_args.kwargs["metadata"]
    assert metadata["sold_at_event"] == EVENT and "event_ksuid" not in metadata
    assert sale_mocks.create.call_args.kwargs["receipt_email"] == "sam@example.com"
    sale_mocks.capacity.assert_not_called()


def test_shop_sale_email_must_be_valid_if_given(sale_mocks):
    request = _sale_request(event_ksuid=None, line_items=[{"ksuid": "t1", "entity_type": "ORG_ITEM"}], customer={"email": "nope"})
    with pytest.raises(EposError):
        lambda_epos.start_sale(request, "demo", "user_1")


def test_mixed_sale_makes_a_ticket_and_needs_the_customer(sale_mocks):
    items = [{"ksuid": "b1", "entity_type": "BUNDLE"}, {"ksuid": "t1", "entity_type": "ORG_ITEM"}]
    with pytest.raises(EposError):
        lambda_epos.start_sale(_sale_request(line_items=items, customer={"email": "sam@example.com"}), "demo", "user_1")
    lambda_epos.start_sale(_sale_request(line_items=items), "demo", "user_1")
    params = sale_mocks.create.call_args.kwargs
    assert params["amount"] == 11500
    assert params["metadata"]["event_ksuid"] == EVENT
    assert sale_mocks.capacity.call_args.kwargs["reserved_delta"] == 1


def test_paid_shop_sale_has_nothing_to_fulfil():
    metadata = {"source": "dance-engine-epos", "organisation": "demo", "items": "ORG_ITEM:t1"}
    payment_intent = SimpleNamespace(get=lambda k, d=None: {"metadata": metadata}.get(k, d))
    with mock.patch.object(lambda_epos.stripe.PaymentIntent, "retrieve", return_value=payment_intent), \
         mock.patch.object(lambda_epos, "event_capacity_mutation") as capacity, \
         mock.patch.object(lambda_epos, "trigger_eventbridge_event") as trigger:
        lambda_epos.eventbridge_handler(_payment_intent_event("payment_intent.succeeded", metadata), None)
        lambda_epos.eventbridge_handler(_payment_intent_event("payment_intent.canceled", metadata), None)
    capacity.assert_not_called()
    trigger.assert_not_called()


def test_ticket_leaves_out_organisation_items():
    lines = lambda_epos._line_items_from_metadata(FakeTable(PASS, TSHIRT), EVENT, "BUNDLE:b1,ORG_ITEM:t1")
    assert [l["ksuid"] for l in lines] == ["b1"]


# ---------- Stripe events

def _payment_intent_event(detail_type, metadata):
    return {"detail-type": detail_type,
            "detail": {"account": "acct_x", "data": {"object": {"id": "pi_1", "metadata": metadata}}}}


SALE_METADATA = {"source": "dance-engine-epos", "organisation": "demo", "event_ksuid": EVENT,
                 "items": "BUNDLE:b1,ITEM:i3", "customer_name": "Sam", "customer_email": "sam@example.com",
                 "customer_phone": "07700900000", "pricing_tier": "standard"}


def test_paid_sale_asks_for_a_ticket():
    payment_intent = SimpleNamespace(get=lambda k, d=None: {"metadata": SALE_METADATA}.get(k, d))
    with mock.patch.object(lambda_epos.stripe.PaymentIntent, "retrieve", return_value=payment_intent), \
         mock.patch.object(lambda_epos, "_table", return_value=FakeTable(PASS, PARTY)), \
         mock.patch.object(lambda_epos, "event_capacity_mutation") as capacity, \
         mock.patch.object(lambda_epos, "trigger_eventbridge_event") as trigger:
        response = lambda_epos.eventbridge_handler(_payment_intent_event("payment_intent.succeeded", SALE_METADATA), None)

    assert response["statusCode"] == 200
    assert capacity.call_args.kwargs["number_sold_delta"] == 1
    kwargs = trigger.call_args.kwargs
    assert kwargs["action"] == lambda_epos.Action.completed
    assert kwargs["meta"]["idempotency_key"] == "epos:pi_1"
    data = kwargs["data"]
    assert data["source_sale_type"] == "epos"
    assert data["customer_phone"] == "07700900000"
    assert [li["name"] for li in data["line_items"]] == ["Full pass", "Saturday party"]
    assert data["line_items"][0]["includes"] == ["i1", "i2"]


def test_cancelled_sale_releases_place():
    with mock.patch.object(lambda_epos, "event_capacity_mutation") as capacity:
        lambda_epos.eventbridge_handler(_payment_intent_event("payment_intent.canceled", SALE_METADATA), None)
    assert capacity.call_args.kwargs["reserved_delta"] == -1
    assert capacity.call_args.kwargs["remaining_capacity_delta"] == 1


def test_other_payment_intents_are_ignored():
    with mock.patch.object(lambda_epos, "event_capacity_mutation") as capacity:
        lambda_epos.eventbridge_handler(_payment_intent_event("payment_intent.canceled", {"organisation": "demo"}), None)
    capacity.assert_not_called()


# ---------- till screen

import base64  # noqa: E402

PNG = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"0" * 100).decode()


class StripeObject(dict):
    """Dict with attribute access, like Stripe's objects."""
    __getattr__ = dict.get


@pytest.fixture
def terminal():
    stripe = lambda_epos.stripe
    with mock.patch.object(stripe.terminal.Location, "retrieve", return_value=StripeObject(configuration_overrides=None)) as loc_get, \
         mock.patch.object(stripe.terminal.Location, "modify") as loc_modify, \
         mock.patch.object(stripe.terminal.Configuration, "retrieve") as config_get, \
         mock.patch.object(stripe.terminal.Configuration, "list", return_value=SimpleNamespace(data=[])) as config_list, \
         mock.patch.object(stripe.terminal.Configuration, "create", return_value=StripeObject(id="tmc_new")) as config_create, \
         mock.patch.object(stripe.terminal.Configuration, "modify") as config_modify, \
         mock.patch.object(stripe.File, "create", return_value=StripeObject(id="file_1")) as file_create:
        yield SimpleNamespace(loc_get=loc_get, loc_modify=loc_modify, config_get=config_get, config_list=config_list,
                              config_create=config_create, config_modify=config_modify, file_create=file_create)


def test_new_venue_gets_the_branded_screen(terminal):
    assert lambda_epos.apply_splashscreen("acct_x", "tml_1", PNG) == "applied"
    upload = terminal.file_create.call_args.kwargs
    assert upload["purpose"] == "terminal_reader_splashscreen" and upload["stripe_account"] == "acct_x"
    assert upload["file"].name == "till-screen.png"
    assert terminal.config_create.call_args.kwargs["bbpos_wisepos_e"] == {"splashscreen": "file_1"}
    assert terminal.loc_modify.call_args.kwargs["configuration_overrides"] == "tmc_new"


def test_account_default_screen_is_kept(terminal):
    terminal.config_list.return_value = SimpleNamespace(data=[StripeObject(bbpos_wisepos_e={"splashscreen": "file_custom"})])
    assert lambda_epos.apply_splashscreen("acct_x", "tml_1", PNG) == "kept"
    terminal.file_create.assert_not_called()


def test_venue_screen_someone_made_is_kept(terminal):
    terminal.loc_get.return_value = StripeObject(configuration_overrides="tmc_theirs")
    terminal.config_get.return_value = StripeObject(id="tmc_theirs", name="MLF", bbpos_wisepos_e={"splashscreen": "file_custom"})
    assert lambda_epos.apply_splashscreen("acct_x", "tml_1", PNG) == "kept"
    terminal.file_create.assert_not_called()


def test_our_own_screen_is_replaced_without_a_new_configuration(terminal):
    terminal.loc_get.return_value = StripeObject(configuration_overrides="tmc_ours")
    terminal.config_get.return_value = StripeObject(id="tmc_ours", name="Dance Engine EPOS", bbpos_wisepos_e={"splashscreen": "file_old"})
    assert lambda_epos.apply_splashscreen("acct_x", "tml_1", PNG) == "applied"
    assert terminal.config_modify.call_args.args[0] == "tmc_ours"
    terminal.config_create.assert_not_called()


def test_screen_must_be_a_png():
    with pytest.raises(EposError):
        lambda_epos.apply_splashscreen("acct_x", "tml_1", base64.b64encode(b"GIF89a").decode())


def test_pairing_survives_a_screen_failure():
    request = lambda_epos.RegisterReaderRequest(registration_code="simulated-wpe", location_id="tml_1", splashscreen=PNG)
    reader = StripeObject(id="tmr_1", serial_number="SN1", device_type="simulated_wisepos_e", status="online")
    with mock.patch.object(lambda_epos, "_account_id", return_value="acct_x"), \
         mock.patch.object(lambda_epos.stripe.terminal.Reader, "create", return_value=reader), \
         mock.patch.object(lambda_epos, "apply_splashscreen", side_effect=lambda_epos.stripe.APIConnectionError("down")):
        response = lambda_epos.register_reader(request, "demo", "user_1")
    assert response["statusCode"] == 201
    assert json.loads(response["body"])["screen"] == "failed"


def test_set_branding_replaces_a_screen_someone_made(terminal):
    terminal.loc_get.return_value = StripeObject(configuration_overrides="tmc_theirs")
    terminal.config_get.return_value = StripeObject(id="tmc_theirs", name="MLF", bbpos_wisepos_e={"splashscreen": "file_custom"})
    assert lambda_epos.apply_splashscreen("acct_x", "tml_1", PNG, replace_existing=True) == "applied"
    assert terminal.config_modify.call_args.args[0] == "tmc_theirs"


def test_set_branding_replaces_the_account_default(terminal):
    terminal.config_list.return_value = SimpleNamespace(data=[StripeObject(bbpos_wisepos_e={"splashscreen": "file_custom"})])
    assert lambda_epos.apply_splashscreen("acct_x", "tml_1", PNG, replace_existing=True) == "applied"
    assert terminal.loc_modify.call_args.kwargs["configuration_overrides"] == "tmc_new"


def _screen_request(reader_location):
    reader = StripeObject(id="tmr_1", location=reader_location)
    return mock.patch.object(lambda_epos.stripe.terminal.Reader, "retrieve", return_value=reader)


def test_set_reader_screen_uses_the_tills_venue():
    with mock.patch.object(lambda_epos, "_account_id", return_value="acct_x"), _screen_request("tml_1"), \
         mock.patch.object(lambda_epos, "apply_splashscreen", return_value="applied") as apply:
        response = lambda_epos.set_reader_screen("tmr_1", lambda_epos.SetReaderScreenRequest(splashscreen=PNG), "demo")
    assert response["statusCode"] == 200
    apply.assert_called_once_with("acct_x", "tml_1", PNG, replace_existing=True)


def test_set_reader_screen_needs_a_venue():
    with mock.patch.object(lambda_epos, "_account_id", return_value="acct_x"), _screen_request(None), \
         pytest.raises(EposError) as error:
        lambda_epos.set_reader_screen("tmr_1", lambda_epos.SetReaderScreenRequest(splashscreen=PNG), "demo")
    assert error.value.status == 409


# ---------- customer details typed on the till

def _reader_with_action(action):
    return StripeObject(id="tmr_1", action=action)


@pytest.fixture
def form_mocks():
    with mock.patch.object(lambda_epos, "_account_id", return_value="acct_x"), \
         mock.patch.object(lambda_epos.time, "sleep"), \
         mock.patch.object(lambda_epos.stripe.terminal.Reader, "retrieve", return_value=_reader_with_action(None)) as retrieve, \
         mock.patch.object(lambda_epos.stripe.terminal.Reader, "cancel_action") as cancel, \
         mock.patch.object(lambda_epos.stripe.terminal.Reader, "collect_inputs") as collect:
        yield SimpleNamespace(retrieve=retrieve, cancel=cancel, collect=collect)


def test_asking_for_details_puts_a_form_on_the_till(form_mocks):
    response = lambda_epos.ask_customer_details("tmr_1", lambda_epos.CollectCustomerDetailsRequest(ticket=True), "demo")
    assert response["statusCode"] == 201
    inputs = form_mocks.collect.call_args.kwargs["inputs"]
    assert [(i["type"], i["required"]) for i in inputs] == [("text", True), ("email", True), ("phone", False)]
    assert form_mocks.collect.call_args.kwargs["stripe_account"] == "acct_x"
    form_mocks.cancel.assert_not_called()


@pytest.mark.parametrize("old_action", ["collect_inputs", "set_reader_display"])
def test_old_form_or_display_is_cleared_first(form_mocks, old_action):
    form_mocks.retrieve.return_value = _reader_with_action({"type": old_action, "status": "in_progress"})
    lambda_epos.ask_customer_details("tmr_1", lambda_epos.CollectCustomerDetailsRequest(), "demo")
    form_mocks.cancel.assert_called_once()
    form_mocks.collect.assert_called_once()


def test_form_is_refused_during_a_payment(form_mocks):
    form_mocks.retrieve.return_value = _reader_with_action({"type": "process_payment_intent", "status": "in_progress"})
    with pytest.raises(EposError) as e:
        lambda_epos.ask_customer_details("tmr_1", lambda_epos.CollectCustomerDetailsRequest(), "demo")
    assert "payment" in e.value.message
    form_mocks.cancel.assert_not_called()
    form_mocks.collect.assert_not_called()


def test_busy_till_is_tried_once_more(form_mocks):
    busy = lambda_epos.stripe.InvalidRequestError("Reader is currently busy processing another request.", None, code="terminal_reader_busy")
    form_mocks.collect.side_effect = [busy, None]
    response = lambda_epos.ask_customer_details("tmr_1", lambda_epos.CollectCustomerDetailsRequest(), "demo")
    assert response["statusCode"] == 201 and form_mocks.collect.call_count == 2

    form_mocks.collect.side_effect = [busy, busy]
    with pytest.raises(EposError) as e:
        lambda_epos.ask_customer_details("tmr_1", lambda_epos.CollectCustomerDetailsRequest(), "demo")
    assert e.value.message == "The till is busy. Wait a moment and try again."


def test_shop_sale_details_are_all_skippable():
    inputs = lambda_epos._details_inputs(ticket=False)
    assert not any(i["required"] for i in inputs)
    assert all("skip_button" in i["custom_text"] for i in inputs)


def test_details_answers_come_back():
    action = {"type": "collect_inputs", "status": "succeeded", "collect_inputs": {"inputs": [
        {"type": "text", "text": {"value": " Sam Smith "}},
        {"type": "email", "email": {"value": "sam@example.com"}},
        {"type": "phone", "skipped": True, "phone": None},
    ]}}
    with mock.patch.object(lambda_epos, "_account_id", return_value="acct_x"), \
         mock.patch.object(lambda_epos.stripe.terminal.Reader, "retrieve", return_value=_reader_with_action(action)):
        details = json.loads(lambda_epos.customer_details_status("tmr_1", "demo")["body"])["details"]
    assert details == {"reader_id": "tmr_1", "status": "succeeded", "name": "Sam Smith", "email": "sam@example.com", "phone": None}


@pytest.mark.parametrize("action,status", [
    ({"type": "collect_inputs", "status": "in_progress"}, "waiting"),
    ({"type": "collect_inputs", "status": "failed", "failure_message": "Timed out"}, "failed"),
    ({"type": "process_payment_intent", "status": "in_progress"}, "gone"),
    (None, "gone"),
])
def test_details_status(action, status):
    with mock.patch.object(lambda_epos, "_account_id", return_value="acct_x"), \
         mock.patch.object(lambda_epos.stripe.terminal.Reader, "retrieve", return_value=_reader_with_action(action)):
        details = json.loads(lambda_epos.customer_details_status("tmr_1", "demo")["body"])["details"]
    assert details["status"] == status


def test_cancelling_details_never_cancels_a_payment():
    busy = _reader_with_action({"type": "process_payment_intent", "status": "in_progress"})
    with mock.patch.object(lambda_epos, "_account_id", return_value="acct_x"), \
         mock.patch.object(lambda_epos.stripe.terminal.Reader, "retrieve", return_value=busy), \
         mock.patch.object(lambda_epos.stripe.terminal.Reader, "cancel_action") as cancel:
        lambda_epos.cancel_customer_details("tmr_1", "demo")
    cancel.assert_not_called()


def test_details_delete_route_does_not_release_the_till():
    event = http_event({"demo": ["epos"]}, method="DELETE", path="/demo/epos/readers/tmr_1/details", path_parameters={"reader": "tmr_1"})
    with mock.patch.object(lambda_epos, "cancel_customer_details", return_value={"statusCode": 200}) as cancel, \
         mock.patch.object(lambda_epos, "release_reader") as release:
        lambda_epos.lambda_handler(event, None)
    cancel.assert_called_once()
    release.assert_not_called()


# ---------- preview account override

def test_override_account_is_used_outside_prod():
    with mock.patch.object(lambda_epos, "STRIPE_ACCOUNT_OVERRIDE", "acct_demo"), \
         mock.patch.object(lambda_epos, "get_organisation_settings") as settings:
        assert lambda_epos._account_id("merseyside-latin-festival") == "acct_demo"
    settings.assert_not_called()


def test_override_is_never_read_in_prod():
    import importlib
    with mock.patch.dict(os.environ, {"STAGE_NAME": "prod", "EPOS_STRIPE_ACCOUNT_OVERRIDE": "acct_demo"}):
        prod_module = importlib.reload(lambda_epos)
        assert prod_module.STRIPE_ACCOUNT_OVERRIDE == ""
    importlib.reload(lambda_epos)
