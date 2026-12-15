"""
Pricing table: an optional grid on an event (e.g. days across the top, types down the side) that items sit in
by column and row key. Events without one show their items as before.
"""
import os

import pytest
from pydantic import ValidationError

os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-1")

from _pydantic.models.models_extended import EventModel  # noqa: E402

DATES = {"starts_at": "2027-01-01T20:00:00Z", "ends_at": "2027-01-03T23:00:00Z"}


def _event(**fields):
    return EventModel(ksuid="e1", name="Salsa Weekender", organisation="demo", **DATES, **fields)


def _table(columns=None, rows=None, **fields):
    return {
        "column_title": "Day",
        "row_title": "Type",
        "columns": columns if columns is not None else [{"key": "saturday", "title": "Saturday"}],
        "rows": rows if rows is not None else [{"key": "classes", "title": "Classes"}],
        **fields,
    }


def test_event_without_a_pricing_table_is_unchanged():
    event = _event()
    assert event.pricing_table is None
    assert "pricing_table" not in event.to_dynamo()


def test_pricing_table_is_stored_on_the_event():
    event = _event(pricing_table=_table())
    stored = event.to_dynamo()["pricing_table"]
    assert stored["columns"] == [{"key": "saturday", "title": "Saturday"}]
    assert stored["enabled"] is True


def test_turning_the_table_off_keeps_its_columns_and_rows():
    event = _event(pricing_table=_table(enabled=False))
    assert event.pricing_table.enabled is False
    assert event.pricing_table.columns[0].key == "saturday"


def test_keys_and_titles_are_trimmed():
    event = _event(pricing_table=_table(columns=[{"key": " saturday ", "title": " Saturday 13th "}]))
    assert event.pricing_table.columns[0].key == "saturday"
    assert event.pricing_table.columns[0].title == "Saturday 13th"


@pytest.mark.parametrize("key", ["classes-2", "day1", "a"])
def test_slug_keys_are_accepted(key):
    _event(pricing_table=_table(rows=[{"key": key, "title": "Classes"}]))


@pytest.mark.parametrize("key", ["", "Saturday", "sat day", "-sat", "sat-", "sat--day", "x" * 65])
def test_keys_that_are_not_slugs_are_refused(key):
    with pytest.raises(ValidationError):
        _event(pricing_table=_table(columns=[{"key": key, "title": "Saturday"}]))


def test_a_key_used_twice_is_refused():
    with pytest.raises(ValidationError, match="used twice"):
        _event(pricing_table=_table(rows=[
            {"key": "classes", "title": "Classes"},
            {"key": "classes", "title": "More classes"},
        ]))


def test_the_same_key_may_be_a_column_and_a_row():
    _event(pricing_table=_table(
        columns=[{"key": "party", "title": "Party night"}],
        rows=[{"key": "party", "title": "Party"}],
    ))


def test_a_blank_title_is_refused():
    with pytest.raises(ValidationError, match="needs a title"):
        _event(pricing_table=_table(columns=[{"key": "saturday", "title": "  "}]))
