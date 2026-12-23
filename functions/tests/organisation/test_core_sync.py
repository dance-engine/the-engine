"""
Saving an organisation's settings writes its own table, then an event copies the stored record to the core table.
Core's own version is never compared: when it was, a core copy that had got ahead stopped every later save reaching it.
"""
import os
import sys
from decimal import Decimal
from unittest import mock

import pytest
from botocore.exceptions import ClientError

os.environ.setdefault("ORG_TABLE_NAME_TEMPLATE", "test-org-org_name")
os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-1")

sys.path.append(os.path.join(os.path.dirname(__file__), "..", "..", "functions", "organisation"))

import lambda_organisation  # noqa: E402

ORG_KEY = ("ORG#demo", "ORG#demo")
THEME_KEY = ("THEME#demo", "ORG#demo")


class FakeTable:
    """Just enough of a table for the copy: applies its SET expression and its updated_at condition."""

    def __init__(self, *items):
        self.items = {(item["PK"], item["SK"]): dict(item) for item in items}

    def get_item(self, Key, **_):
        item = self.items.get((Key["PK"], Key["SK"]))
        return {"Item": dict(item)} if item else {}

    def put_item(self, Item):
        self.items[(Item["PK"], Item["SK"])] = dict(Item)

    def update_item(self, Key, UpdateExpression, ConditionExpression, ExpressionAttributeNames, ExpressionAttributeValues):
        assert ConditionExpression == "attribute_not_exists(#updated_at) OR #updated_at <= :updated_at"
        stored = self.items.get((Key["PK"], Key["SK"]), dict(Key))
        if "updated_at" in stored and stored["updated_at"] > ExpressionAttributeValues[":updated_at"]:
            raise ClientError({"Error": {"Code": "ConditionalCheckFailedException"}}, "UpdateItem")
        for placeholder, name in ExpressionAttributeNames.items():
            if f"if_not_exists({placeholder}," in UpdateExpression and name in stored:
                continue
            stored[name] = ExpressionAttributeValues[f":{name}"]
        self.items[(Key["PK"], Key["SK"])] = stored


def _org(**fields):
    return {"PK": "ORG#demo", "SK": "ORG#demo", "organisation": "demo", "entity_type": "ORGANISATION", "name": "New name",
            "status": "live", "version": Decimal(6), "updated_at": "2026-12-23T10:00:00.123000Z", **fields}


def _theme(**fields):
    return {"PK": "THEME#demo", "SK": "ORG#demo", "organisation": "demo", "entity_type": "THEME", **fields}


@pytest.fixture
def sync():
    def run(org_items, core_items):
        org_table, core_table = FakeTable(*org_items), FakeTable(*core_items)
        tables = {"test-org-demo": org_table, "test-core": core_table}
        with mock.patch.object(lambda_organisation, "db") as db, \
             mock.patch.object(lambda_organisation, "CORE_TABLE_NAME", "test-core"), \
             mock.patch.object(lambda_organisation, "ORG_TABLE_NAME_TEMPLATE", "test-org-org_name"):
            db.Table.side_effect = tables.__getitem__
            # Unset fields arrive as null, which used to fail validation.
            data = {"organisation": {"name": "From the event", "created_at": None, "version": None}}
            lambda_organisation.eventbridge_handler({"detail": {"organisation": "demo", "data": data}}, None)
        return core_table.items
    return run


def _core(**fields):
    return _org(**{"name": "Old name", "version": Decimal(5), "updated_at": "2026-12-22T10:00:00.123000Z", **fields})


@pytest.mark.parametrize("core_version", [5, 6, 40])
def test_the_stored_record_is_copied_whatever_version_core_has(sync, core_version):
    core = sync([_org()], [_core(version=Decimal(core_version))])
    assert core[ORG_KEY]["name"] == "New name"
    assert core[ORG_KEY]["version"] == 6


def test_an_organisation_missing_from_core_is_added(sync):
    assert sync([_org()], [])[ORG_KEY] == _org()


def test_an_older_save_arriving_late_changes_nothing(sync):
    later = _core(name="Later name", updated_at="2026-12-23T11:00:00.123000Z")
    core = sync([_org(), _theme(primary="#111111")], [later, _theme(primary="#222222")])
    assert core[ORG_KEY]["name"] == "Later name"
    assert core[THEME_KEY]["primary"] == "#222222"


def test_the_theme_is_replaced_so_cleared_colours_go(sync):
    core = sync([_org(), _theme(primary="#111111")], [_core(), _theme(primary="#222222", accent="#333333")])
    assert core[THEME_KEY] == _theme(primary="#111111")


@pytest.mark.parametrize("status", ["offboarding", "archived"])
def test_a_deleted_organisation_stays_deleted(sync, status):
    core = sync([_org()], [_core(status=status)])
    assert core[ORG_KEY]["status"] == status
    assert core[ORG_KEY]["name"] == "New name"


def test_cores_stack_id_and_created_at_are_kept(sync):
    kept = {"cf_stack_id": "arn:core", "created_at": "2025-01-01T00:00:00Z"}
    core = sync([_org(cf_stack_id="arn:old", created_at="2025-02-02T00:00:00Z")], [_core(**kept)])
    assert {name: core[ORG_KEY][name] for name in kept} == kept


def test_a_missing_organisation_record_fails_loudly(sync):
    with pytest.raises(RuntimeError):
        sync([], [_core()])
