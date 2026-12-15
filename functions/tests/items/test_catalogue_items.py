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

sys.path.append(os.path.join(os.path.dirname(__file__), "..", "..", "functions", "items"))

from _pydantic.models.models_extended import ItemModel  # noqa: E402
from _shared.stripe_catalog import create_stripe_catalog  # noqa: E402
import lambda_items  # noqa: E402


# --- Model keys ---

def test_event_item_is_keyed_to_its_event():
    item = ItemModel(ksuid="i1", name="Classes", organisation="demo", parent_event_ksuid="e1")
    assert (item.PK, item.SK) == ("ITEM#i1", "EVENT#e1")


def test_item_without_event_is_keyed_to_the_organisation():
    item = ItemModel(ksuid="i1", name="Class pass", organisation="demo")
    assert (item.PK, item.SK) == ("ITEM#i1", "ORG#demo")


def test_organisation_item_does_not_store_an_event():
    item = ItemModel(ksuid="i1", name="Class pass", organisation="demo")
    assert "parent_event_ksuid" not in item.to_dynamo()


# --- Lambda routing ---

def _api_event(method, route_key, raw_path, path_params, body=None):
    event = {
        "routeKey": f"{method} {route_key}",
        "rawPath": raw_path,
        "pathParameters": path_params,
        "requestContext": {"http": {"method": method}, "accountId": "tester"},
        "headers": {"content-type": "application/json"},
    }
    # API Gateway leaves body out entirely on requests without one.
    if body is not None:
        event["body"] = json.dumps(body)
    return event


ITEM_BODY = {"items": [{"name": "Class pass", "primary_price": 5000, "primary_price_name": "Standard"}]}


def test_catalogue_create_has_no_event():
    event = _api_event("POST", "/{organisation}/catalogue/items", "/demo/catalogue/items", {"organisation": "demo"}, ITEM_BODY)
    with mock.patch.object(lambda_items, "create", return_value={"statusCode": 201}) as create:
        lambda_items.lambda_handler(event, None)
    assert create.call_args.args[1:3] == ("demo", None)


def test_catalogue_publish_routes_to_publish():
    event = _api_event("POST", "/{organisation}/catalogue/items/publish", "/demo/catalogue/items/publish", {"organisation": "demo"}, {"items": ["i1"]})
    with mock.patch.object(lambda_items, "publish_items", return_value={"statusCode": 200}) as publish:
        lambda_items.lambda_handler(event, None)
    assert publish.call_args.args[1:3] == ("demo", None)


def test_event_create_still_uses_the_event():
    event = _api_event("POST", "/{organisation}/{event}/items", "/demo/e1/items", {"organisation": "demo", "event": "e1"}, ITEM_BODY)
    with mock.patch.object(lambda_items, "create", return_value={"statusCode": 201}) as create:
        lambda_items.lambda_handler(event, None)
    assert create.call_args.args[1:3] == ("demo", "e1")


def test_event_route_without_event_is_rejected():
    event = _api_event("GET", "/{organisation}/{event}/items", "/demo//items", {"organisation": "demo"})
    response = lambda_items.lambda_handler(event, None)
    assert response["statusCode"] == 404


def test_catalogue_list_queries_organisation_items_only():
    captured = {}

    def fake_query(self, **kwargs):
        captured.update(kwargs)
        return []

    event = _api_event("GET", "/{organisation}/catalogue/items", "/demo/catalogue/items", {"organisation": "demo"})
    with mock.patch.object(lambda_items, "db"), mock.patch.object(ItemModel, "query_gsi", fake_query):
        response = lambda_items.lambda_handler(event, None)

    assert response["statusCode"] == 200
    expression = captured["key_condition"].get_expression()
    sk, pk = expression["values"]
    assert sk.get_expression()["values"][1] == "ORG#demo"
    assert pk.get_expression()["values"][1] == "ITEM#"
    assert captured["index_name"] == "IDXinv"


# --- Stripe ---

class FakeStripe:
    def __init__(self):
        self.products, self.prices = [], []
        self.Product = SimpleNamespace(create=self._product)
        self.Price = SimpleNamespace(create=self._price)

    def _product(self, **kwargs):
        self.products.append(kwargs)
        return SimpleNamespace(id="prod_1")

    def _price(self, **kwargs):
        self.prices.append(kwargs)
        return SimpleNamespace(id=f"price_{len(self.prices)}")


def _metadata_is_all_strings(calls):
    return all(isinstance(v, str) for call in calls for v in call["metadata"].values())


def test_stripe_catalog_for_organisation_item():
    stripe = FakeStripe()
    item = ItemModel(ksuid="i1", name="Class pass", organisation="demo", primary_price=5000, primary_price_name="Standard")
    create_stripe_catalog(organisation="demo", event_id=None, item=item, account_id="acct_x", stripe=stripe)

    assert stripe.products[0]["metadata"]["scope"] == "catalogue"
    assert "event_id" not in stripe.products[0]["metadata"]
    assert stripe.prices[0]["metadata"]["scope"] == "catalogue"
    assert _metadata_is_all_strings(stripe.products + stripe.prices)
    assert stripe.products[0]["idempotency_key"].startswith("de|demo|catalogue|i1|product|")


def test_stripe_catalog_for_event_item_is_unchanged():
    stripe = FakeStripe()
    item = ItemModel(ksuid="i1", name="Classes", organisation="demo", parent_event_ksuid="e1", primary_price=4500)
    create_stripe_catalog(organisation="demo", event_id="e1", item=item, account_id="acct_x", stripe=stripe)

    assert stripe.products[0]["metadata"]["event_id"] == "e1"
    assert stripe.prices[0]["metadata"]["parent_event_id"] == "e1"
    assert stripe.products[0]["idempotency_key"].startswith("de|demo|e1|i1|product|")


# --- Listing every item ---

def _sk_of(key_condition):
    sk_condition, _ = key_condition.get_expression()["values"]
    return sk_condition.get_expression()["values"][1]


def _list_event(query=None, public=False):
    route = "/public/{organisation}/catalogue/items" if public else "/{organisation}/catalogue/items"
    raw = "/public/demo/catalogue/items" if public else "/demo/catalogue/items"
    event = _api_event("GET", route, raw, {"organisation": "demo"})
    if query:
        event["queryStringParameters"] = query
    return event


def _fake_items_by_scope():
    org_item = ItemModel(ksuid="org1", name="Class pass", organisation="demo", status="live")
    event_item = ItemModel(ksuid="ev1", name="Classes", organisation="demo", parent_event_ksuid="e1", status="live")
    by_sk = {"ORG#demo": [org_item], "EVENT#e1": [event_item], "EVENT#e2": None}  # e2 has no items

    def fake_query(self, **kwargs):
        return by_sk[_sk_of(kwargs["key_condition"])]

    return fake_query


def test_include_event_items_lists_organisation_and_event_items():
    with mock.patch.object(lambda_items, "db"), \
         mock.patch.object(lambda_items, "get_event_ksuids", return_value=["e1", "e2"]), \
         mock.patch.object(ItemModel, "query_gsi", _fake_items_by_scope()):
        response = lambda_items.lambda_handler(_list_event({"include_event_items": "true"}), None)

    assert response["statusCode"] == 200
    items = json.loads(response["body"])["items"]
    assert [(i["ksuid"], i.get("parent_event_ksuid")) for i in items] == [("org1", None), ("ev1", "e1")]


def test_without_the_flag_only_organisation_items_are_listed():
    with mock.patch.object(lambda_items, "db"), \
         mock.patch.object(lambda_items, "get_event_ksuids") as get_events, \
         mock.patch.object(ItemModel, "query_gsi", _fake_items_by_scope()):
        response = lambda_items.lambda_handler(_list_event(), None)

    assert [i["ksuid"] for i in json.loads(response["body"])["items"]] == ["org1"]
    get_events.assert_not_called()


def test_public_list_ignores_the_flag():
    with mock.patch.object(lambda_items, "db"), \
         mock.patch.object(lambda_items, "get_event_ksuids") as get_events, \
         mock.patch.object(ItemModel, "query_gsi", _fake_items_by_scope()):
        response = lambda_items.lambda_handler(_list_event({"include_event_items": "true"}, public=True), None)

    assert [i["ksuid"] for i in json.loads(response["body"])["items"]] == ["org1"]
    get_events.assert_not_called()


def test_event_with_no_items_lists_as_empty():
    event = _api_event("GET", "/{organisation}/{event}/items", "/demo/e2/items", {"organisation": "demo", "event": "e2"})
    with mock.patch.object(lambda_items, "db"), mock.patch.object(ItemModel, "query_gsi", _fake_items_by_scope()):
        response = lambda_items.lambda_handler(event, None)

    assert response["statusCode"] == 200
    assert json.loads(response["body"]).get("items", []) == []


def _publish_key(**changes):
    stripe = FakeStripe()
    fields = dict(ksuid="i1", name="Class pass", description="Unlimited classes", organisation="demo", primary_price=5000)
    fields.update(changes)
    create_stripe_catalog(organisation="demo", event_id=None, item=ItemModel(**fields), account_id="acct_x", stripe=stripe)
    return stripe.products[0]["idempotency_key"], stripe.prices[0]["idempotency_key"]


def test_retrying_the_same_publish_reuses_the_keys():
    assert _publish_key() == _publish_key()


def test_editing_an_item_changes_the_product_key():
    # Stripe refuses a key reused with different parameters, which blocked re-publishing after an edit.
    assert _publish_key()[0] != _publish_key(description="Unlimited classes in January")[0]


def test_catalogue_reaching_an_event_route_is_stored_on_the_organisation():
    # If API Gateway ever matched /{organisation}/{event}/items with event="catalogue",
    # the item must still be stored as SK=ORG#{org}, not EVENT#catalogue.
    event = _api_event("POST", "/{organisation}/{event}/items", "/demo/catalogue/items", {"organisation": "demo", "event": "catalogue"}, ITEM_BODY)
    with mock.patch.object(lambda_items, "create", return_value={"statusCode": 201}) as create:
        lambda_items.lambda_handler(event, None)
    assert create.call_args.args[1:3] == ("demo", None)


# --- Prices are whole pennies ---

from decimal import Decimal  # noqa: E402
from _pydantic.models.models_extended import BundleModel  # noqa: E402
from _shared.helpers import make_response  # noqa: E402


def test_prices_read_from_dynamodb_go_out_as_whole_pennies():
    # DynamoDB hands numbers back as Decimal; they used to leave the API as 6000.0.
    item = ItemModel(ksuid="i1", name="Classes", organisation="demo", primary_price=Decimal("6000"), secondary_price=Decimal("4500"))
    bundle = BundleModel(ksuid="b1", name="Full pass", organisation="demo", parent_event_ksuid="e1", primary_price=Decimal("12000"), includes=[])
    body = make_response(200, {"item": item.model_dump(mode="json"), "bundle": bundle.model_dump(mode="json")})["body"]
    assert '"primary_price": 6000,' in body and '"secondary_price": 4500,' in body
    assert '"primary_price": 12000,' in body
    assert ".0," not in body


@pytest.mark.parametrize("price", [59.5, -100])
def test_part_pennies_and_negative_prices_are_refused(price):
    with pytest.raises(Exception):
        ItemModel(ksuid="i1", name="Classes", organisation="demo", primary_price=price)
