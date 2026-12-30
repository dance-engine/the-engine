"""
Saving an organisation with a new image sends one organisation.updated event to two functions: the upload processor
moves the image and writes its final URL to the core table, and eventbridge_handler copies the organisation there.
They run in any order, so the copy must never write the image's temporary address.
"""
import os
import sys
from types import SimpleNamespace
from unittest import mock

import pytest

os.environ.setdefault("ORG_TABLE_NAME_TEMPLATE", "test-org-org_name")
os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-1")

sys.path.append(os.path.join(os.path.dirname(__file__), "..", "..", "functions", "organisation"))

import lambda_organisation  # noqa: E402

CDN_LOGO = "https://cdn.example/demo/organtisation/logo/a.png"


@pytest.fixture
def written():
    """Runs the copy and returns the values it writes to the core table."""
    table = mock.Mock()
    table.update_item.return_value = {"Attributes": {}}
    with mock.patch.object(lambda_organisation, "db", SimpleNamespace(Table=lambda name: table)):
        def run(**organisation):
            lambda_organisation.eventbridge_handler({"detail": {
                "organisation": "demo",
                "data": {"organisation": {"name": "Demo", "version": 45, "theme": None, **organisation}},
            }}, None)
            call = table.update_item.call_args.kwargs
            return {name: call["ExpressionAttributeValues"].get(f":{name}") for name in call["ExpressionAttributeNames"].values()}
        yield run


def test_a_temporary_upload_address_is_left_for_the_upload_processor(written):
    values = written(banner="uploads/demo/organtisation/banner/b.jpg", logo=CDN_LOGO)
    assert "banner" not in values
    assert values["logo"] == CDN_LOGO
    assert values["name"] == "Demo"


def test_a_removed_image_is_still_cleared(written):
    assert written(banner="")["banner"] == ""
