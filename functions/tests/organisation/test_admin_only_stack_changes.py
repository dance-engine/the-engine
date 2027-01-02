"""
Only super admins (the same people apps/core lets into /admin) can create an organisation, delete its stack or read
its stack's status.
"""
import json
import os
from unittest import mock

import pytest

os.environ.setdefault("STAGE_NAME", "test")
os.environ.setdefault("CORE_TABLE_NAME", "test-core")
os.environ.setdefault("TEMPLATE_URL", "https://test.s3.amazonaws.com/cloudformation/organisation.yaml")
os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-1")

from privileged.organisations import lambda_organisations as organisations

CONFIRMED = {"confirm_delete_data": True, "confirm_stripe_managed_separately": True, "confirm_irreversible": True}
ROUTES = [
    ("POST", "/organisations", None, {"organisation": {"name": "New"}}, "create_organisation"),
    ("POST", "/organisations/demo/delete-stack", "demo", CONFIRMED, "initiate_organisation_delete"),
    ("GET", "/organisations/demo/stack-status", "demo", None, "get_stack_status"),
]
REFUSED = [
    None,
    {},
    {"admin": ["admin"], "organisations": {"demo": ["admin"]}},
    {"admin": "true", "organisations": '{"demo": ["admin"]}'},
]
ALLOWED = [
    {"admin": ["superadmin"], "organisations": {"demo": ["admin"]}},
    {"admin": '["*"]', "organisations": "{}"},
    {"admin": "true", "organisations": '{"*": ["superadmin"]}'},
]


def call(method, path, organisation, body, metadata):
    return organisations.lambda_handler({
        "rawPath": path,
        "pathParameters": {"organisationId": organisation} if organisation else None,
        "requestContext": {"http": {"method": method}, **({"authorizer": {"lambda": metadata}} if metadata is not None else {})},
        **({"body": json.dumps(body)} if body else {}),
    }, None)


@pytest.mark.parametrize("method,path,organisation,body,action", ROUTES)
@pytest.mark.parametrize("metadata", REFUSED)
def test_others_are_refused(method, path, organisation, body, action, metadata):
    with mock.patch.object(organisations, action) as run:
        assert call(method, path, organisation, body, metadata)["statusCode"] == 403
    assert not run.called


@pytest.mark.parametrize("method,path,organisation,body,action", ROUTES)
@pytest.mark.parametrize("metadata", ALLOWED)
def test_super_admins_are_allowed(method, path, organisation, body, action, metadata):
    with mock.patch.object(organisations, action, return_value={"statusCode": 200}) as run:
        assert call(method, path, organisation, body, metadata)["statusCode"] == 200
    assert run.called


@pytest.mark.parametrize("path", ["/public/organisations", "/organisations"])
def test_lists_are_unchanged(path):
    with mock.patch.object(organisations, "get", return_value=[]):
        assert call("GET", path, None, None, None)["statusCode"] == 200
