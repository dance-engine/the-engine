"""
?preview on the public events list: drafts are listed too, so the website's listings can be checked before
events go live. Without it, only live events are listed.
"""
import os
import sys
from unittest import mock

os.environ.setdefault("STAGE_NAME", "test")
os.environ.setdefault("ORG_TABLE_NAME_TEMPLATE", "test-org-org_name")
os.environ.setdefault("STRIPE_API_KEY", "sk_test_x")
os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-1")

FUNCTIONS = os.path.join(os.path.dirname(__file__), "..", "..", "functions")
sys.path.append(os.path.join(FUNCTIONS, "events"))

from _pydantic.models.models_extended import EventModel  # noqa: E402
import lambda_events  # noqa: E402

DATES = {"starts_at": "2027-01-01T20:00:00Z", "ends_at": "2027-01-01T23:00:00Z", "capacity": 100,
         "description": "A night of salsa"}


def _events():
    return [
        EventModel(ksuid=ksuid, name=ksuid, organisation="demo", status=status, **DATES)
        for ksuid, status in (("live1", "live"), ("draft1", "draft"), ("archived1", "archived"))
    ]


def _listed(**kwargs):
    with mock.patch.object(EventModel, "query_gsi", return_value=_events()):
        return sorted(event.ksuid for event in lambda_events.get_events("demo", **kwargs))


def test_public_list_has_only_live_events():
    assert _listed(public=True) == ["live1"]


def test_public_list_with_preview_adds_drafts_but_not_archived():
    assert _listed(public=True, preview=True) == ["draft1", "live1"]


def test_admin_list_is_unchanged():
    assert _listed() == ["archived1", "draft1", "live1"]


def test_handler_passes_preview_from_the_query_string():
    request = {
        "requestContext": {"http": {"method": "GET"}, "accountId": "anon"},
        "pathParameters": {"organisation": "demo"},
        "rawPath": "/public/demo/events",
        "queryStringParameters": {"preview": ""},
    }
    with mock.patch.object(lambda_events, "get_events", return_value=[]) as get_events:
        lambda_events.lambda_handler(request, None)
    get_events.assert_called_once_with("demo", public=True, preview=True)
