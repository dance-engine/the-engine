"""
GET /{organisation}/sales: paid tickets sold per day across the org's events, for the dashboard.
"""
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from unittest import mock

os.environ.setdefault("STAGE_NAME", "test")
os.environ.setdefault("ORG_TABLE_NAME_TEMPLATE", "test-org-org_name")
os.environ.setdefault("TICKET_QR_JWT_SECRET", "secret")
os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-1")

FUNCTIONS = os.path.join(os.path.dirname(__file__), "..", "..", "functions")
sys.path.append(os.path.join(FUNCTIONS, "tickets", "api"))

import lambda_tickets  # noqa: E402

TODAY = datetime.now(timezone.utc).date()


def _at(days_ago: int) -> str:
    return f"{(TODAY - timedelta(days=days_ago)).isoformat()}T12:00:00.000Z"


class FakeTable:
    """Answers the event list and each event's ticket query; the ticket list comes back in two pages."""

    def __init__(self, tickets_by_event):
        self.tickets_by_event = tickets_by_event
        self.queries = []

    def query(self, **kwargs):
        self.queries.append(kwargs)
        pk = kwargs["KeyConditionExpression"].get_expression()["values"][0].get_expression()["values"][1]
        if pk.startswith("EVENTLIST#"):
            return {"Items": [{"ksuid": e, "name": f"Event {e}"} for e in self.tickets_by_event]}
        tickets = self.tickets_by_event[pk.removeprefix("EVENT#")]
        start = kwargs["FilterExpression"].get_expression()["values"][1]
        tickets = [t for t in tickets if t["created_at"] >= start]
        if "ExclusiveStartKey" in kwargs:
            return {"Items": tickets[1:]}
        return {"Items": tickets[:1], **({"LastEvaluatedKey": {"page": 2}} if len(tickets) > 1 else {})}


def _sales(tickets_by_event, days=7):
    table = FakeTable(tickets_by_event)
    with mock.patch.object(lambda_tickets.db, "Table", return_value=table):
        response = lambda_tickets.get_sales("demo", days)
    return json.loads(response["body"]), table


def test_counts_paid_tickets_per_day_and_per_event():
    body, _ = _sales({
        "e1": [
            {"created_at": _at(0)},  # old ticket without statuses: counts as paid
            {"created_at": _at(0), "ticket_status": "used", "financial_status": "paid"},
            {"created_at": _at(2), "ticket_status": "active", "financial_status": "partially_refunded"},
        ],
        "e2": [{"created_at": _at(2), "ticket_status": "active", "financial_status": "paid"}],
        "e3": [],
    })

    assert body["total_tickets"] == 4
    assert body["from"] == (TODAY - timedelta(days=6)).isoformat()
    assert body["to"] == TODAY.isoformat()
    assert len(body["days"]) == 7
    by_day = {d["date"]: d["tickets"] for d in body["days"]}
    assert by_day[TODAY.isoformat()] == 2
    assert by_day[(TODAY - timedelta(days=2)).isoformat()] == 2
    assert body["events"] == [
        {"ksuid": "e1", "name": "Event e1", "tickets": 3},
        {"ksuid": "e2", "name": "Event e2", "tickets": 1},
    ]


def test_void_comp_unpaid_and_refunded_tickets_are_not_sales():
    body, _ = _sales({"e1": [
        {"created_at": _at(1), "ticket_status": "void", "financial_status": "paid"},
        {"created_at": _at(1), "ticket_status": "active", "financial_status": "comp"},
        {"created_at": _at(1), "ticket_status": "active", "financial_status": "unpaid"},
        {"created_at": _at(1), "ticket_status": "active", "financial_status": "refunded"},
    ]})
    assert body["total_tickets"] == 0
    assert body["events"] == []


def test_tickets_before_the_period_are_left_out():
    body, table = _sales({"e1": [{"created_at": _at(7)}, {"created_at": _at(6)}]}, days=7)
    assert body["total_tickets"] == 1
    ticket_query = table.queries[1]
    assert ticket_query["FilterExpression"].get_expression()["values"][1] == f"{(TODAY - timedelta(days=6)).isoformat()}T00:00:00.000Z"


def _handler(query):
    request = {
        "requestContext": {"http": {"method": "GET"}, "accountId": "anon"},
        "rawPath": "/demo/sales",
        "pathParameters": {"organisation": "demo"},
        "queryStringParameters": query,
    }
    with mock.patch.object(lambda_tickets, "get_sales", return_value="sales") as get_sales:
        return lambda_tickets.lambda_handler(request, None), get_sales


def test_handler_defaults_to_30_days():
    result, get_sales = _handler(None)
    assert result == "sales"
    get_sales.assert_called_once_with("demo", 30)


def test_handler_passes_days():
    _, get_sales = _handler({"days": "90"})
    get_sales.assert_called_once_with("demo", 90)


def test_handler_refuses_bad_days():
    for days in ("abc", "0", "367"):
        result, get_sales = _handler({"days": days})
        assert result["statusCode"] == 400
        get_sales.assert_not_called()
