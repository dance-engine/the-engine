"""Event presentation is independent of palette inheritance."""
import os

os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-1")

from _pydantic.models.events_models import UpdateEventRequest
from _pydantic.models.models_extended import EventModel


def round_trip(theme):
    update = UpdateEventRequest(event={"ksuid": "e1", "name": "Demo", "theme": theme})
    fields = update.event.model_dump(exclude_unset=True)
    event = EventModel(organisation="demo", starts_at="2027-04-01T18:00:00Z", ends_at="2027-04-01T23:00:00Z", **fields)
    stored = event.to_dynamo()["theme"]
    assert stored == theme
    return event.to_public().model_dump(exclude_none=True)["theme"]


def test_fixed_layout_can_inherit_colours():
    theme = {"presentation_theme": "default", "inherit_organisation_theme": True}
    assert round_trip(theme) == theme


def test_layout_can_follow_site_with_independent_colours():
    theme = {"inherit_organisation_theme": False, "colour_primary": "#123456"}
    assert round_trip(theme) == theme
