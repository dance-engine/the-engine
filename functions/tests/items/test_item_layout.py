import json
import os
import sys
from unittest import mock

import pytest

os.environ.setdefault("STAGE_NAME", "test")
os.environ.setdefault("ORG_TABLE_NAME_TEMPLATE", "test-org-org_name")
os.environ.setdefault("STRIPE_API_KEY", "sk_test_x")
os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-1")

sys.path.append(os.path.join(os.path.dirname(__file__), "..", "..", "functions", "items"))

from _pydantic.models.items_models import UpdateItemLayoutRequest  # noqa: E402
import lambda_items  # noqa: E402


def _api_event(method, route_key, raw_path, path_params, body=None):
    event = {
        "routeKey": f"{method} {route_key}",
        "rawPath": raw_path,
        "pathParameters": path_params,
        "requestContext": {"http": {"method": method}, "accountId": "tester"},
        "headers": {"content-type": "application/json"},
    }
    if body is not None:
        event["body"] = json.dumps(body)
    return event


LAYOUT_BODY = {"items": [{"ksuid": "i1", "column": "saturday", "row": "classes"}]}


class CancelledTransaction(Exception):
    def __init__(self, reasons):
        super().__init__("cancelled")
        self.response = {"CancellationReasons": reasons}


def _fake_table():
    table = mock.MagicMock()
    table.meta.client.exceptions.TransactionCanceledException = CancelledTransaction
    return table


def _place(items):
    table = _fake_table()
    with mock.patch.object(lambda_items.db, "Table", return_value=table):
        response = lambda_items.update_layout(UpdateItemLayoutRequest(items=items), "demo", "e1")
    return response, table


# --- Routing ---

def test_layout_put_routes_to_update_layout():
    event = _api_event("PUT", "/{organisation}/{event}/items/layout", "/demo/e1/items/layout", {"organisation": "demo", "event": "e1"}, LAYOUT_BODY)
    with mock.patch.object(lambda_items, "update_layout", return_value={"statusCode": 200}) as layout, \
         mock.patch.object(lambda_items, "update") as update:
        lambda_items.lambda_handler(event, None)
    assert layout.call_args.args[1:3] == ("demo", "e1")
    update.assert_not_called()


def test_plain_put_still_updates_items():
    body = {"items": [{"ksuid": "i1", "name": "Classes"}]}
    event = _api_event("PUT", "/{organisation}/{event}/items", "/demo/e1/items", {"organisation": "demo", "event": "e1"}, body)
    with mock.patch.object(lambda_items, "update", return_value={"statusCode": 201}) as update, \
         mock.patch.object(lambda_items, "update_layout") as layout:
        lambda_items.lambda_handler(event, None)
    update.assert_called_once()
    layout.assert_not_called()


def test_catalogue_items_cannot_be_placed():
    event = _api_event("PUT", "/{organisation}/{event}/items/layout", "/demo/catalogue/items/layout", {"organisation": "demo", "event": "catalogue"}, LAYOUT_BODY)
    response = lambda_items.lambda_handler(event, None)
    assert response["statusCode"] == 400


# --- Writes ---

def test_places_items_in_one_transaction_touching_only_column_and_row():
    response, table = _place([
        {"ksuid": "i1", "column": "saturday", "row": "classes"},
        {"ksuid": "i2", "column": "sunday", "row": "party"},
    ])
    assert response["statusCode"] == 200
    actions = table.meta.client.transact_write_items.call_args.kwargs["TransactItems"]
    assert len(actions) == 2
    first = actions[0]["Update"]
    assert first["Key"] == {"PK": "ITEM#i1", "SK": "EVENT#e1"}
    assert first["ConditionExpression"] == "attribute_exists(PK)"
    # Status isn't checked, so live items can be placed.
    assert "status" not in json.dumps(first)
    assert set(first["ExpressionAttributeNames"].values()) == {"updated_at", "column", "row"}
    assert first["ExpressionAttributeValues"][":column"] == "saturday"
    assert first["ExpressionAttributeValues"][":row"] == "classes"
    assert "REMOVE" not in first["UpdateExpression"]


def test_null_takes_an_item_out_of_the_table():
    response, table = _place([{"ksuid": "i1", "column": None, "row": None}])
    assert response["statusCode"] == 200
    update = table.meta.client.transact_write_items.call_args.kwargs["TransactItems"][0]["Update"]
    assert update["UpdateExpression"].endswith("REMOVE #column, #row")
    assert ":column" not in update["ExpressionAttributeValues"]


def test_leaves_out_fields_that_were_not_sent():
    response, table = _place([{"ksuid": "i1", "row": "classes"}])
    assert response["statusCode"] == 200
    update = table.meta.client.transact_write_items.call_args.kwargs["TransactItems"][0]["Update"]
    assert "column" not in update["ExpressionAttributeNames"].values()
    assert update["ExpressionAttributeValues"][":row"] == "classes"


def test_item_from_another_event_cancels_the_whole_save():
    table = _fake_table()
    table.meta.client.transact_write_items.side_effect = CancelledTransaction([
        {"Code": "None"},
        {"Code": "ConditionalCheckFailed"},
    ])
    request = UpdateItemLayoutRequest(items=[
        {"ksuid": "i1", "column": "saturday", "row": "classes"},
        {"ksuid": "other", "column": "saturday", "row": "classes"},
    ])
    with mock.patch.object(lambda_items.db, "Table", return_value=table):
        response = lambda_items.update_layout(request, "demo", "e1")
    assert response["statusCode"] == 400
    assert json.loads(response["body"])["missing_items"] == ["other"]


@pytest.mark.parametrize("items", [
    [],
    [{"ksuid": f"i{n}", "column": "a", "row": "b"} for n in range(lambda_items.MAX_LAYOUT_ITEMS + 1)],
    [{"ksuid": "i1", "column": "x" * (lambda_items.MAX_LAYOUT_KEY_LENGTH + 1), "row": "b"}],
])
def test_rejects_bad_requests_without_writing(items):
    response, table = _place(items)
    assert response["statusCode"] == 400
    table.meta.client.transact_write_items.assert_not_called()


# --- Publishing bundle-only items ---

from types import SimpleNamespace  # noqa: E402
from _pydantic.models.items_models import PublishItemsRequest  # noqa: E402


def _publish(stored_item):
    """Publishes one item whose upsert returns stored_item; returns the response and the Stripe mock."""
    upsert_result = SimpleNamespace(success=True, item=stored_item, error=None)
    with mock.patch.object(lambda_items.db, "Table", return_value=_fake_table()), \
         mock.patch.object(lambda_items, "is_external_event", return_value=False), \
         mock.patch.object(lambda_items, "get_organisation_settings", return_value=SimpleNamespace(account_id="acct_x")), \
         mock.patch.object(lambda_items.ItemModel, "upsert", return_value=upsert_result), \
         mock.patch.object(lambda_items, "create_stripe_catalog", side_effect=lambda item, **_: (item, mock.Mock())) as stripe_catalog:
        response = lambda_items.publish_items(PublishItemsRequest(items=["i1"]), "demo", "e1")
    return response, stripe_catalog


STORED = {"ksuid": "i1", "name": "Masterclass", "status": "live", "organisation": "demo", "parent_event_ksuid": "e1", "primary_price": 0}


def test_publishing_a_bundle_only_item_skips_stripe():
    response, stripe_catalog = _publish({**STORED, "not_purchaseable": True})
    stripe_catalog.assert_not_called()
    body = json.loads(response["body"])
    assert [item["ksuid"] for item in body["successful_items"]] == ["i1"]
    assert not body["failed_items"]


def test_publishing_an_item_sold_on_its_own_still_creates_it_in_stripe():
    _, stripe_catalog = _publish({**STORED, "primary_price": 2000})
    stripe_catalog.assert_called_once()


# --- Archiving the Stripe product of an item that becomes bundle-only ---

from _pydantic.models.models_extended import ItemModel  # noqa: E402

WITH_STRIPE = {"stripe_product_id": "prod_1", "stripe_price_id": "price_1", "stripe_primary_price_id": "price_1", "stripe_secondary_price_id": "price_2"}


class StripeError(Exception):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


def _retire(stored, not_purchaseable=True, stripe_error=None):
    table = _fake_table()
    table.get_item.return_value = {"Item": stored}
    item = ItemModel(ksuid="i1", name="Masterclass", organisation="demo", parent_event_ksuid="e1", not_purchaseable=not_purchaseable)
    with mock.patch.object(lambda_items, "get_organisation_settings", return_value=SimpleNamespace(account_id="acct_x")), \
         mock.patch.object(lambda_items, "stripe") as stripe:
        if stripe_error:
            stripe.Product.modify.side_effect = stripe_error
        failed = lambda_items.retire_stripe_products(table, [item], "demo")
    return failed, table, stripe


def test_bundle_only_item_has_its_stripe_product_archived_and_ids_cleared():
    failed, table, stripe = _retire(WITH_STRIPE)
    assert failed == []
    archived_prices = {c.args[0] for c in stripe.Price.modify.call_args_list}
    assert archived_prices == {"price_1", "price_2"}
    assert all(c.kwargs == {"active": False, "stripe_account": "acct_x"} for c in stripe.Price.modify.call_args_list)
    stripe.Product.modify.assert_called_once_with("prod_1", active=False, stripe_account="acct_x")
    update = table.update_item.call_args.kwargs
    assert update["Key"] == {"PK": "ITEM#i1", "SK": "EVENT#e1"}
    assert set(update["ExpressionAttributeNames"].values()) == set(WITH_STRIPE)
    assert update["UpdateExpression"].startswith("REMOVE ")


def test_items_sold_on_their_own_keep_their_stripe_product():
    failed, table, stripe = _retire(WITH_STRIPE, not_purchaseable=False)
    assert failed == []
    table.get_item.assert_not_called()
    stripe.Product.modify.assert_not_called()


def test_items_with_nothing_in_stripe_are_left_alone():
    failed, table, stripe = _retire({"name": "Masterclass"})
    assert failed == []
    stripe.Price.modify.assert_not_called()
    table.update_item.assert_not_called()


def test_a_product_stripe_no_longer_has_still_clears_the_ids():
    failed, table, _ = _retire(WITH_STRIPE, stripe_error=StripeError("resource_missing"))
    assert failed == []
    table.update_item.assert_called_once()


def test_a_stripe_failure_keeps_the_ids_to_retry():
    failed, table, _ = _retire(WITH_STRIPE, stripe_error=StripeError("api_error"))
    assert failed == ["Masterclass"]
    table.update_item.assert_not_called()


class ConditionFailed(Exception):
    pass


def _publish_failing(stored):
    """Publishes one item whose publish condition fails; the table then holds `stored`."""
    table = _fake_table()
    table.meta.client.exceptions.ConditionalCheckFailedException = ConditionFailed
    table.get_item.return_value = {"Item": stored} if stored else {}
    with mock.patch.object(lambda_items.db, "Table", return_value=table), \
         mock.patch.object(lambda_items, "is_external_event", return_value=False), \
         mock.patch.object(lambda_items, "get_organisation_settings", return_value=SimpleNamespace(account_id="acct_x")), \
         mock.patch.object(lambda_items.ItemModel, "upsert", side_effect=ConditionFailed()):
        return lambda_items.publish_items(PublishItemsRequest(items=["i1"]), "demo", "e1")


def test_bundle_only_items_can_go_live_without_a_price():
    condition = lambda_items.PUBLISH_CONDITION
    assert "attribute_exists(primary_price) OR #not_purchaseable = :true" in condition
    upsert_result = SimpleNamespace(success=True, item={**STORED, "not_purchaseable": True}, error=None)
    with mock.patch.object(lambda_items.db, "Table", return_value=_fake_table()), \
         mock.patch.object(lambda_items, "is_external_event", return_value=False), \
         mock.patch.object(lambda_items, "get_organisation_settings", return_value=SimpleNamespace(account_id="acct_x")), \
         mock.patch.object(lambda_items.ItemModel, "upsert", return_value=upsert_result) as upsert:
        lambda_items.publish_items(PublishItemsRequest(items=["i1"]), "demo", "e1")
    kwargs = upsert.call_args.kwargs
    assert kwargs["condition_expression"] == condition
    assert kwargs["extra_expression_attr_values"][":true"] is True


@pytest.mark.parametrize("stored,reason", [
    ({"name": "Workshop", "status": "draft"}, "Give the item a price"),
    ({"name": "Workshop", "status": "live", "primary_price": 100}, "Only draft items"),
    (None, "doesn't exist"),
])
def test_an_item_that_cant_go_live_says_why_instead_of_crashing(stored, reason):
    response = _publish_failing(stored)
    assert response["statusCode"] == 400
    body = json.loads(response["body"])
    assert reason in body["failed_items"][0]["reason"]


# --- Saving an item keeps its place in the pricing table ---

def _create(body_item, stored_placement):
    table = _fake_table()
    table.get_item.return_value = {"Item": stored_placement} if stored_placement else {}
    with mock.patch.object(lambda_items.db, "Table", return_value=table), \
         mock.patch.object(lambda_items, "is_external_event", return_value=False), \
         mock.patch.object(lambda_items, "batch_write", side_effect=lambda table, items: (items, [])) as write, \
         mock.patch.object(lambda_items, "retire_stripe_products", return_value=[]):
        lambda_items.create(lambda_items.CreateItemRequest(items=[body_item]), "demo", "e1")
    return write.call_args.args[1][0].to_dynamo()


def test_saving_an_item_keeps_its_stored_place_even_if_the_form_has_none():
    saved = _create({"ksuid": "i1", "name": "Workshop"}, {"column": "workshops", "row": "friday"})
    assert (saved["column"], saved["row"]) == ("workshops", "friday")


def test_saving_an_item_ignores_a_stale_place_from_the_form():
    saved = _create({"ksuid": "i1", "name": "Workshop", "column": "old", "row": "old"}, {"column": "workshops", "row": "sunday"})
    assert (saved["column"], saved["row"]) == ("workshops", "sunday")


def test_a_new_item_starts_outside_the_table():
    saved = _create({"name": "Workshop", "column": "workshops", "row": "friday"}, None)
    assert "column" not in saved and "row" not in saved


def test_updating_an_item_never_touches_its_place():
    request = lambda_items.UpdateItemRequest(items=[{"ksuid": "i1", "name": "Workshop", "column": None, "row": ""}])
    with mock.patch.object(lambda_items.db, "Table", return_value=_fake_table()), \
         mock.patch.object(lambda_items, "transact_upsert") as upsert, \
         mock.patch.object(lambda_items, "retire_stripe_products", return_value=[]):
        upsert.return_value = SimpleNamespace(failures=[], failed=[], successful=[])
        lambda_items.update(request, "demo", "e1")
    model = upsert.call_args.kwargs["items"][0]
    assert not {"column", "row"} & model.model_fields_set
