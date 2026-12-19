"""
The Stripe account and checkout version of an organisation can only be changed by a super admin (the same people
apps/core lets into /admin). Anyone who can edit the organisation may send them back unchanged, as the settings
page does with every save.
"""
import json
import os
import sys
from types import SimpleNamespace
from unittest import mock

import pytest

os.environ.setdefault("ORG_TABLE_NAME_TEMPLATE", "test-org-org_name")
os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-1")

sys.path.append(os.path.join(os.path.dirname(__file__), "..", "..", "functions", "organisation"))

import lambda_organisation  # noqa: E402
from _shared.helpers import is_super_admin  # noqa: E402

STORED = {"PK": "ORG#demo", "SK": "ORG#demo", "name": "Demo", "account_id": "acct_old", "checkout_version": "2026-12-18",
          "checkout_ui_mode": "embedded"}

ORG_ADMIN = {"admin": ["admin"], "organisations": {"demo": ["admin"]}}
SUPER_ADMIN = {"admin": ["superadmin"], "organisations": {"demo": ["admin"]}}


def _event(metadata=None, method="PUT", body=None):
    return {
        "rawPath": "/demo/settings",
        "pathParameters": {"organisation": "demo"},
        "requestContext": {"http": {"method": method}, **({"authorizer": {"lambda": metadata}} if metadata is not None else {})},
        **({"body": json.dumps(body)} if body is not None else {}),
    }


@pytest.fixture
def save():
    with mock.patch.object(lambda_organisation, "db") as db, \
         mock.patch.object(lambda_organisation, "trigger_eventbridge_event"), \
         mock.patch.object(lambda_organisation.OrganisationModel, "upsert", return_value=SimpleNamespace(success=True, error=None)) as upsert:
        db.Table.return_value.get_item.return_value = {"Item": dict(STORED)}

        def run(metadata, **organisation):
            response = lambda_organisation.lambda_handler(_event(metadata, body={"organisation": {"name": "Demo", **organisation}}), None)
            return response["statusCode"], json.loads(response["body"])
        run.upsert = upsert
        run.stored = db.Table.return_value.get_item
        yield run


def test_an_organisation_admin_can_save_with_the_stored_account_and_version(save):
    status, _ = save(ORG_ADMIN, account_id="acct_old", checkout_version="2026-12-18", checkout_ui_mode="embedded",
                     whatsapp_join_url="https://chat.example/x")
    assert status == 201
    save.upsert.assert_called_once()


def test_an_organisation_admin_can_save_without_them(save):
    status, _ = save(ORG_ADMIN, whatsapp_join_url="https://chat.example/x")
    assert status == 201
    save.stored.assert_not_called()


@pytest.mark.parametrize("change, fields", [
    ({"account_id": "acct_new"}, ["account_id"]),
    ({"checkout_version": ""}, ["checkout_version"]),
    ({"checkout_ui_mode": "hosted"}, ["checkout_ui_mode"]),
    ({"account_id": "acct_new", "checkout_version": "2027-01-01"}, ["account_id", "checkout_version"]),
])
def test_an_organisation_admin_cannot_change_them(save, change, fields):
    status, body = save(ORG_ADMIN, **change)
    assert status == 403
    assert body["fields"] == fields
    save.upsert.assert_not_called()


def test_an_organisation_admin_cannot_set_an_account_that_is_not_set_yet(save):
    save.stored.return_value = {"Item": {"PK": "ORG#demo", "SK": "ORG#demo", "name": "Demo"}}
    status, _ = save(ORG_ADMIN, account_id="acct_new")
    assert status == 403
    save.upsert.assert_not_called()


@pytest.mark.parametrize("metadata", [SUPER_ADMIN, {"admin": ["*"]}, {"admin": [], "organisations": {"*": []}}])
def test_a_super_admin_can_change_them(save, metadata):
    status, body = save(metadata, account_id="acct_new", checkout_version="", checkout_ui_mode="hosted")
    assert status == 201
    assert body["organisation"]["account_id"] == "acct_new"
    assert body["organisation"]["checkout_version"] == ""
    assert body["organisation"]["checkout_ui_mode"] == "hosted"


@pytest.mark.parametrize("metadata, expected", [
    ({"admin": ["superadmin"]}, True),
    ({"admin": ["*"]}, True),
    ({"organisations": {"*": []}}, True),
    ({"organisations": {"*": ["epos"]}}, True),
    ({"admin": json.dumps(["superadmin"]), "organisations": json.dumps({"demo": ["admin"]})}, True),
    ({"organisations": json.dumps({"*": []})}, True),
    ({"admin": ["admin"], "organisations": {"demo": ["admin", "superadmin"]}}, False),
    ({"admin": "superadmin"}, False),
    ({"internal": "true", "service": "join-api"}, False),
    ({}, False),
    (None, False),
])
def test_who_is_a_super_admin(metadata, expected):
    assert is_super_admin(_event(metadata, method="GET")) is expected
