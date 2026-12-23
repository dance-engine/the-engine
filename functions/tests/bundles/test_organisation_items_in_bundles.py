"""
A bundle (pass) can include the organisation's items (a t-shirt, a membership, a course: ITEM#…/ORG#…) as well as
the event's own (ITEM#…/EVENT#…). `includes` stays a list of bare ksuids; the event's item is looked for first.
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

FUNCTIONS = os.path.join(os.path.dirname(__file__), "..", "..", "functions")
sys.path.append(os.path.join(FUNCTIONS, "bundles"))
sys.path.append(os.path.join(FUNCTIONS, "events"))

from _shared.included_items import read_included_items  # noqa: E402
from _pydantic.models.models_extended import BundleModel, EventModel, ItemModel  # noqa: E402
import lambda_bundles  # noqa: E402
import lambda_events  # noqa: E402


def _item(pk, sk, status="live", **extra):
    ksuid = pk.split("#")[1]
    return {"PK": pk, "SK": sk, "ksuid": ksuid, "organisation": "demo", "status": status, "name": ksuid,
            "primary_price": 1000, **extra}


ROWS = {
    ("ITEM#workshop", "EVENT#e1"): _item("ITEM#workshop", "EVENT#e1"),
    ("ITEM#tshirt", "ORG#demo"): _item("ITEM#tshirt", "ORG#demo", primary_price=0),
    ("ITEM#course", "ORG#demo"): _item("ITEM#course", "ORG#demo", status="draft"),
    ("ITEM#other", "EVENT#e2"): _item("ITEM#other", "EVENT#e2"),  # another event's item
}


class FakeTable:
    """batch_get_item over rows keyed by (PK, SK), as the boto3 resource's client returns them."""
    name = "test-org-demo"

    def __init__(self, rows, unprocessed_once=False):
        self.rows = rows
        self.unprocessed_once = unprocessed_once
        self.meta = SimpleNamespace(client=SimpleNamespace(batch_get_item=self.batch_get_item))

    def batch_get_item(self, RequestItems):
        keys = RequestItems[self.name]["Keys"]
        if self.unprocessed_once and len(keys) > 1:
            # DynamoDB can hand some keys back unprocessed: they must be asked for again.
            self.unprocessed_once = False
            done, keys_left = keys[:1], keys[1:]
            return {"Responses": {self.name: self._found(done)},
                    "UnprocessedKeys": {self.name: {**RequestItems[self.name], "Keys": keys_left}}}
        return {"Responses": {self.name: self._found(keys)}}

    def _found(self, keys):
        return [dict(self.rows[(k["PK"], k["SK"])]) for k in keys if (k["PK"], k["SK"]) in self.rows]


# --- The lookup ---

def test_reads_the_events_items_and_the_organisations():
    found = read_included_items(FakeTable(ROWS), "demo", "e1", ["workshop", "tshirt", "other", "missing"])
    assert {k: v["SK"] for k, v in found.items()} == {"workshop": "EVENT#e1", "tshirt": "ORG#demo"}


def test_the_events_item_wins_over_an_organisation_item_with_the_same_ksuid():
    rows = {**ROWS, ("ITEM#workshop", "ORG#demo"): _item("ITEM#workshop", "ORG#demo")}
    assert read_included_items(FakeTable(rows), "demo", "e1", ["workshop"])["workshop"]["SK"] == "EVENT#e1"


def test_unprocessed_keys_are_asked_for_again():
    found = read_included_items(FakeTable(ROWS, unprocessed_once=True), "demo", "e1", ["workshop", "tshirt"])
    assert set(found) == {"workshop", "tshirt"}


# --- Saving and publishing a bundle ---

def _bundle(*includes, status="live"):
    return BundleModel(ksuid="b1", name="Full pass", organisation="demo", parent_event_ksuid="e1",
                       primary_price=3000, includes=list(includes), status=status)


def test_a_bundle_can_include_an_organisation_item():
    assert lambda_bundles._validate_includes(FakeTable(ROWS), [_bundle("workshop", "tshirt")], "demo", "e1") is None


def test_another_events_item_is_still_refused():
    response = lambda_bundles._validate_includes(FakeTable(ROWS), [_bundle("workshop", "other")], "demo", "e1")
    assert response["statusCode"] == 400
    assert json.loads(response["body"])["missing_items"] == ["other"]


def test_publishing_refuses_a_draft_organisation_item():
    response = lambda_bundles._validate_includes(FakeTable(ROWS), [_bundle("tshirt", "course")], "demo", "e1",
                                                 check_live_items=True)
    assert response["statusCode"] == 400
    assert json.loads(response["body"])["non_live_items"] == ["course"]


# --- Reading the event: organisation_items carries what its bundles include ---

DATES = {"starts_at": "2027-01-01T20:00:00Z", "ends_at": "2027-01-01T23:00:00Z", "capacity": 100,
         "description": "A night of salsa"}


def _event(*includes):
    # As query_gsi assembles it: the related items and bundles are set as models after the event is validated.
    event = EventModel(ksuid="e1", name="Salsa night", organisation="demo", status="live", **DATES)
    event.items = [ItemModel(ksuid="workshop", name="workshop", organisation="demo", parent_event_ksuid="e1", status="live")]
    event.bundles = [_bundle(*(includes or ("workshop", "tshirt", "course")))]
    return event


@pytest.fixture
def read_event():
    with mock.patch.object(EventModel, "query_gsi", side_effect=lambda **_: _event()), \
         mock.patch.object(lambda_events, "db") as db:
        db.Table.return_value = FakeTable(ROWS)
        yield lambda **kwargs: lambda_events.get_single_event("demo", "e1", **kwargs)


def _ids(items):
    return sorted(item["ksuid"] for item in items)


def test_public_event_has_the_live_organisation_items_its_passes_include(read_event):
    event = read_event(public=True)
    assert _ids(event.organisation_items) == ["tshirt"]  # the draft course isn't shown
    assert _ids(event.items) == ["workshop"]  # and they aren't the event's own items


def test_preview_and_the_dashboard_also_have_drafts(read_event):
    assert _ids(read_event(public=True, preview=True).organisation_items) == ["course", "tshirt"]
    assert _ids(read_event().organisation_items) == ["course", "tshirt"]


def test_an_event_whose_passes_include_only_its_own_items_reads_nothing_more(read_event):
    with mock.patch.object(lambda_events, "read_included_items") as lookup, \
         mock.patch.object(EventModel, "query_gsi", side_effect=lambda **_: _event("workshop")):
        assert read_event(public=True).organisation_items == []
    lookup.assert_not_called()


def test_a_draft_pass_doesnt_bring_its_organisation_items_to_the_website(read_event):
    draft = _event()
    draft.bundles = [_bundle("tshirt", status="draft")]
    with mock.patch.object(EventModel, "query_gsi", side_effect=lambda **_: draft):
        assert read_event(public=True).organisation_items == []


def test_an_organisation_item_that_wont_parse_is_left_out_not_the_whole_event(read_event):
    with mock.patch.object(lambda_events, "db") as db:
        db.Table.return_value = FakeTable({**ROWS, ("ITEM#course", "ORG#demo"): {"PK": "ITEM#course", "SK": "ORG#demo"}})
        assert _ids(read_event(public=True, preview=True).organisation_items) == ["tshirt"]


def test_organisation_items_sent_with_an_event_update_are_not_stored():
    assert "organisation_items" in lambda_events.SERVER_ONLY_FIELDS
