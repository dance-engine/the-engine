"""
Event capacity changes shared by every way of selling a ticket (online checkout and EPOS).

A sale reserves a place first (reserved +1, remaining_capacity -1), then either
completes it (reserved -1, number_sold +1) or releases it (reserved -1, remaining_capacity +1).
"""
from _pydantic.models.models_extended import EventModel
from _pydantic.dynamodb import transact_upsert


def event_capacity_mutation(table, *,
                            organisation_slug: str,
                            event_ksuid: str,
                            reserved_delta: int,
                            remaining_capacity_delta: int,
                            current_time: str,
                            require_remaining_at_least: int | None = None,
                            number_sold_delta: int | None = None,
                            require_hosted: bool = False):
    """
    require_hosted: only change the event if we sell its tickets (booking_mode missing or "hosted").
    It is part of the same condition as the capacity check, so it can't race with an edit to the event.
    """
    extra_names = {"#remaining_capacity": "remaining_capacity"}
    extra_values = {}
    add_fields = {"reserved", "remaining_capacity"}

    conditions = []
    if require_remaining_at_least is not None:
        conditions.append("attribute_exists(#remaining_capacity) AND #remaining_capacity >= :min")
        extra_values[":min"] = int(require_remaining_at_least)
    if require_hosted:
        conditions.append("(attribute_not_exists(#booking_mode) OR #booking_mode = :hosted)")
        extra_names["#booking_mode"] = "booking_mode"
        extra_values[":hosted"] = "hosted"
    condition_expr = " AND ".join(conditions) if conditions else None

    model_data = {
            "name": "placeholder",
            "organisation": organisation_slug,
            "ksuid": event_ksuid,
            "reserved": int(reserved_delta),
            "remaining_capacity": int(remaining_capacity_delta),
            "updated_at": current_time
        }

    if number_sold_delta is not None:
        model_data["number_sold"] = int(number_sold_delta)
        add_fields.add("number_sold")

    event_models = [EventModel.model_validate(model_data)]

    result = transact_upsert(
        table,
        event_models,
        condition_expression=condition_expr,
        add_fields=add_fields,
        extra_expression_attr_names=extra_names,
        extra_expression_attr_values=extra_values,
        version_override=True,
        only_set_once={"created_at", "organisation", "ksuid", "name", "event_slug", "status"}
    )
    return result


def is_external_event(old_item) -> bool:
    """old_item is the raw DynamoDB item returned when the reservation condition fails."""
    if not isinstance(old_item, dict):
        return False
    mode = (old_item.get("booking_mode") or {}).get("S")
    return mode is not None and mode != "hosted"
