import sys
import os

import json
import logging
import boto3
import traceback
from datetime import datetime, timezone
from botocore.exceptions import ClientError
from boto3.dynamodb.conditions import Key


from ksuid import KsuidMs # utils layer

sys.path.append(os.path.dirname(__file__))
from _shared.parser import parse_event, validate_event
from _shared.DecimalEncoder import DecimalEncoder
from _shared.naming import getOrganisationTableName, generateSlug
from _shared.helpers import make_response
from _shared.included_items import read_included_items
from _pydantic.EventBridge import trigger_eventbridge_event, EventType, Action # pydantic layer
from _pydantic.dynamodb import VersionConflictError # pydantic layer
from _pydantic.models.events_models import CreateEventRequest, UpdateEventRequest, DeleteEventRequest, EventListResponse, EventResponse, EventListResponsePublic, EventResponsePublic, EventObjectPublic, EventObject, LocationObject, Status, CategoryEnum, BookingMode
from _pydantic.models.models_extended import EventModel, ItemModel, LocationModel
from _pydantic.models.items_models import Status as ItemStatus
from _pydantic.models.bundles_models import Status as BundleStatus

logger = logging.getLogger()
logger.setLevel("INFO")

PUBLIC_ITEM_STATUSES = {ItemStatus.live, ItemStatus.sold_out}
# Counted by the API (record_external_click), or filled in when the event is read (organisation_items): ignored if
# a request sends them.
SERVER_ONLY_FIELDS = {"external_clicks", "organisation_items"}
EXTERNAL_BOOKING_MODES = (BookingMode.listing.value, BookingMode.external_tickets.value)

db = boto3.resource("dynamodb")
eventbridge = boto3.client('events')

STAGE_NAME = os.environ.get('STAGE_NAME') or (_ for _ in ()).throw(KeyError("Environment variable 'STAGE_NAME' not found"))
ORG_TABLE_NAME_TEMPLATE = os.environ.get('ORG_TABLE_NAME_TEMPLATE') or (_ for _ in ()).throw(KeyError("Environment variable 'ORG_TABLE_NAME_TEMPLATE' not found"))

def _preprocess_event_item(item: dict) -> dict:
    if 'status' in item and isinstance(item["status"], str):
        try:
            item["status"] = Status(item['status'])
        except ValueError:
            pass
    if 'category' in item and isinstance(item["category"], str):
        try:
            item["category"] = [CategoryEnum(item["category"])]    
        except ValueError:
            pass
    if 'category' in item and isinstance(item["category"], list):
        try:
            item["category"] = [CategoryEnum(c) for c in item["category"]]    
        except ValueError:
            pass
    return item

def _booking_mode_change_conflict(table, event_model: EventModel) -> str | None:
    """
    An event that has sold or reserved tickets through us can't become an external event:
    those customers would lose their event page and checkout.
    Returns a message when the change must be refused, otherwise None.
    """
    if event_model.is_hosted:
        return None

    stored = table.get_item(Key={"PK": event_model.PK, "SK": event_model.SK}).get("Item")
    if not stored:
        return None

    stored_mode = stored.get("booking_mode")
    if stored_mode not in (None, BookingMode.hosted.value):
        return None

    if int(stored.get("number_sold") or 0) > 0 or int(stored.get("reserved") or 0) > 0:
        return "This event has ticket sales, so it can't be changed to an external event."
    return None

def record_external_click(organisation_slug: str, event_id: str):
    """
    Count one click on a live external event's link (POST /public/{organisation}/events/{ksuid}/click).
    The client site's /events/{ksuid}/go route calls this before redirecting. It's public, so the
    number is a rough guide rather than an audited figure. Drafts aren't counted, so previews don't add up.
    """
    table = db.Table(ORG_TABLE_NAME_TEMPLATE.replace("org_name", organisation_slug))
    key = f"EVENT#{event_id}"
    try:
        table.update_item(
            Key={"PK": key, "SK": key},
            UpdateExpression="ADD #clicks :one",
            ConditionExpression="attribute_exists(PK) AND #status = :live AND #booking_mode IN (:mode_a, :mode_b)",
            ExpressionAttributeNames={"#clicks": "external_clicks", "#status": "status", "#booking_mode": "booking_mode"},
            ExpressionAttributeValues={
                ":one": 1,
                ":live": Status.live.value,
                ":mode_a": EXTERNAL_BOOKING_MODES[0],
                ":mode_b": EXTERNAL_BOOKING_MODES[1],
            },
        )
    except ClientError as e:
        if e.response["Error"]["Code"] in ("ConditionalCheckFailedException", "ResourceNotFoundException"):
            return make_response(404, {"message": "No live external event to count."})
        raise
    return make_response(200, {"message": "Click recorded."})

def update_event(request_data: UpdateEventRequest, organisation_slug: str, actor: str = "unknown"):
    logger.info(f"Updating Event: {request_data.model_dump}")

    TABLE_NAME = ORG_TABLE_NAME_TEMPLATE.replace("org_name",organisation_slug)
    table = db.Table(TABLE_NAME)
    logger.info(f"Updating event for {organisation_slug} into {TABLE_NAME}")

    current_time = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    logger.info(f"Current Time: {current_time}")

    event_data = request_data.event

    try:
        event_model = EventModel.model_validate({
            **event_data.model_dump(mode="json", exclude_unset=True, exclude=SERVER_ONLY_FIELDS),
            "updated_at":current_time,
            "organisation": organisation_slug,
        })

        conflict = _booking_mode_change_conflict(table, event_model)
        if conflict:
            return make_response(409, {"message": conflict, "resource": event_model.PK})

        location_response = None
        if event_data.location:
            location_model = LocationModel.model_validate({
                **event_data.location.model_dump(mode="json", exclude_unset=True),
                "organisation": organisation_slug,
                "parent_event_ksuid": event_model.ksuid,
                "updated_at": current_time
            })

        event_response = event_model.upsert(table, ["event_slug", "created_at"], explicit_fields_only=True)
        if event_data.location:
            location_response = location_model.upsert(table, ["created_at"], explicit_fields_only=True)

        if (
            (not event_response.success and event_response.error == "Version conflict")
            or (
                location_response is not None
                and not location_response.success
                and location_response.error == "Version conflict"
            )
        ):
            return make_response(409, {
                "message": "Version conflict",
                "resource": event_model.PK,
                "your_version": getattr(event_data, "version", None)
            })

        if not event_response.success:
            raise RuntimeError(event_response.error or "Failed to upsert event")
        if location_response is not None and not location_response.success:
            raise RuntimeError(location_response.error or "Failed to upsert location")

        trigger_eventbridge_event(eventbridge, 
                                  source="dance-engine.core", 
                                  resource_type=EventType.event,
                                  action=Action.updated,
                                  organisation=organisation_slug,
                                  resource_id=event_model.PK,
                                  data=request_data.model_dump(mode="json"),
                                  meta={"accountId":actor})
        return make_response(201, {
            "message": "Event updated successfully.",
            "event": event_model.model_dump(mode="json"),
        })
    except VersionConflictError as e:
        logger.error(f"Version Conflict")
        return make_response(409, {
            "message": "Version conflict",
            "resource": e.model.PK,
            "your_version": e.incoming_version,
            "error": str(e)
        })
    except ValueError as e:
        return make_response(400, {
            "message": "Invalid update request",
            "error": str(e)
        })    
    except Exception as e:
        logger.error("Unexpected error: %s", str(e))
        logger.error(traceback.format_exc())
        return make_response(500, {"message": "Something went wrong."})            

def delete_event(organisation_slug: str, event_id: str, actor: str = "unknown"):
    """
    This function isn't perfect. It may fail in unexpected ways.
    """
    logger.info(f"Deleting Event: {event_id} for org {organisation_slug}")
    if STAGE_NAME.lower() == "prod":
        logger.info("!! Deleting an event in Production!")

    table_name = ORG_TABLE_NAME_TEMPLATE.replace("org_name", organisation_slug)
    table = db.Table(table_name)

    #! Temporary fix doesnt use actual event models
    try:
        response = table.query(
            IndexName="IDXinv",
            KeyConditionExpression=Key("SK").eq(f"EVENT#{event_id}")
        )
        event_items = response.get("Items", [])
    except Exception as e:
        logger.error(f"Failed to fetch items for deletion: {e}", exc_info=True)
        return make_response(500, {"message": "Failed to fetch event items for deletion.",
                                   "warning": "This is experimental and may not work as expected."})

    try:
        with table.batch_writer() as batch:
            for item in event_items:
                batch.delete_item(Key={"PK": item["PK"], "SK": item["SK"]})
        return make_response(200, {"message": "Event and related entities deleted successfully.",
                                   "warning": "This is experimental and may not work as expected."})
    except Exception as e:
        logger.error(f"Deletion failed: {e}", exc_info=True)
        return make_response(500, {"message": "Failed to delete event.",
                                   "warning": "This is experimental and may not work as expected."})

def get_events(organisationSlug: str, public: bool = False, preview: bool = False):
    TABLE_NAME = ORG_TABLE_NAME_TEMPLATE.replace("org_name",organisationSlug)
    table = db.Table(TABLE_NAME)
    logger.info(f"Getting events for {organisationSlug} from {TABLE_NAME}")
    blank_model = EventModel(name="blank", organisation=organisationSlug)

    try:
        events = blank_model.query_gsi(
            table=table,
            index_name="gsi1", 
            key_condition=Key("gsi1PK").eq(blank_model.gsi1PK) & Key("gsi1SK").begins_with(f"{blank_model.gsi1SK.split('#')[0]}#")
        )
        logger.info(f"Found events for {organisationSlug}: {events}")
    except Exception as e:
        logger.error(f"DynamoDB query failed to get events for {organisationSlug}: {e}")
        raise Exception
    
    #! temporary fix this needs review
    if isinstance(events, EventModel):
        events = [events]

    if public:
        # ?preview also lists drafts, so the website's event listings can be checked before they go live.
        allowed_statuses = {Status.live, Status.draft} if preview else {Status.live}
        events = [i for i in events if getattr(i, "status", None) in allowed_statuses]

    return [e.to_public() if public else e for e in events]

def get_single_event(organisationSlug: str, eventId: str, public: bool = False, preview: bool = False):
    TABLE_NAME = ORG_TABLE_NAME_TEMPLATE.replace("org_name",organisationSlug)
    table = db.Table(TABLE_NAME)
    logger.info(f"Getting events for {organisationSlug} from {TABLE_NAME}")
    blank_model = EventModel(ksuid=eventId, name="blank", organisation=organisationSlug)

    try:
        result = blank_model.query_gsi(
            table=table,
            index_name="IDXinv", 
            key_condition=Key('SK').eq(f'{blank_model.PK}'),
            assemble_entites=True
        )
        logger.info(f"Found event for {organisationSlug}: {result}")

    except ClientError as e:
        if e.response['Error']['Code'] == 'ResourceNotFoundException':
            logger.error(f"Event not found for {organisationSlug}: {e}")
            return None
        else:
            raise
        
    except ValueError as e:
        logger.error(f"Event not found for {organisationSlug}: {e}")
        return None
    
    except Exception as e:
        logger.error(f"DynamoDB query failed to get event for {organisationSlug}: {e}")
        raise Exception
    
    if public:
        # ?preview on the public URL also lets draft events, items and bundles through, so the event can be
        # checked on the website before it goes live. The website disables buying in preview.
        allowed_statuses = {Status.live, Status.draft} if preview else {Status.live}
        item_statuses = PUBLIC_ITEM_STATUSES | {ItemStatus.draft} if preview else PUBLIC_ITEM_STATUSES
        bundle_statuses = {BundleStatus.live, BundleStatus.draft} if preview else {BundleStatus.live}
        if getattr(result, "status", None) not in allowed_statuses:
            return None
        result.items = [i for i in result.items if getattr(i, "status", None) in item_statuses] if result.items else []
        result.bundles = [b for b in result.bundles if getattr(b, "status", None) in bundle_statuses] if result.bundles else []

    if not result:
        return None
    item_statuses = (PUBLIC_ITEM_STATUSES | ({ItemStatus.draft} if preview else set())) if public else None
    result.organisation_items = _organisation_items(table, organisationSlug, result, item_statuses, public)
    return result.to_public() if public else result


def _organisation_items(table, organisation_slug: str, event: EventModel, statuses, public: bool) -> list[dict]:
    """
    The organisation's items (a t-shirt, a membership) that the event's bundles include, so the website and the
    dashboard can show their names and prices. The event's own items are already in event.items.
    """
    own = {item.ksuid for item in event.items or []}
    wanted = [item_id for bundle in event.bundles or [] for item_id in (bundle.includes or []) if item_id not in own]
    if not wanted:
        return []
    found = read_included_items(table, organisation_slug, event.ksuid, wanted)
    items = []
    for item in found.values():
        # An event item not in event.items was left out for its status; only the organisation's are added here.
        if not str(item.get("SK", "")).startswith("ORG#"):
            continue
        try:
            items.append(ItemModel.model_validate(item))
        except Exception as e:  # one bad item shouldn't take the event page down
            logger.error(f"Couldn't read included organisation item {item.get('PK')}: {e}")
    if statuses is not None:
        items = [item for item in items if getattr(item, "status", None) in statuses]
    return [
        (item.to_public() if public else item).model_dump(mode="json", exclude_none=True)
        for item in items
    ]

def create_event(request_data: CreateEventRequest, organisation_slug: str, actor: str = "unknown"):
    """
    [X] Checke for KSUID and create if needed
    [X] Validate Input 
    [ ] Store objects in a tranactionalized dynamoDB call
    [?] Return if it worked or not
    """
    logger.info(f"Create Event: {request_data}")

    TABLE_NAME = ORG_TABLE_NAME_TEMPLATE.replace("org_name",organisation_slug)
    table = db.Table(TABLE_NAME)
    logger.info(f"Adding event for {organisation_slug} into {TABLE_NAME}")

    current_time = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    logger.info(f"Current Time: {current_time}")


    event_data  = request_data.event
    event_model = EventModel.model_validate({
        **event_data.model_dump(mode="json", exclude_unset=True, exclude=SERVER_ONLY_FIELDS),
        "ksuid": str(event_data.ksuid) if event_data.ksuid else str(KsuidMs()),
        "organisation": organisation_slug,
        "booking_mode": event_data.booking_mode or BookingMode.hosted,
        "number_sold": 0,
        "created_at": current_time,
        "updated_at": current_time,
        "version": event_data.version or 0
        })

    # Events that redirect to the organiser's site (listings) have no location.
    location_data  = event_data.location
    location_model = LocationModel.model_validate({
        **location_data.model_dump(mode="json", exclude_unset=True),
        "ksuid": str(location_data.ksuid) if location_data.ksuid else str(KsuidMs()),
        "organisation": organisation_slug,
        "parent_event_ksuid": event_model.ksuid,
        "created_at": current_time,
        "updated_at": current_time
        }) if location_data else None

    try:
        event_response = event_model.upsert(table,["event_slug", "created_at"])
        location_response = location_model.upsert(table, ["created_at"]) if location_model else None

        if (
            (not event_response.success and event_response.error == "Version conflict")
            or (
                location_response is not None
                and not location_response.success
                and location_response.error == "Version conflict"
            )
        ):
            return make_response(409, {
                "message": "Version conflict",
                "resource": event_model.PK,
                "your_version": getattr(event_data, "version", None)
            })

        if not event_response.success:
            raise RuntimeError(event_response.error or "Failed to upsert event")
        if location_response is not None and not location_response.success:
            raise RuntimeError(location_response.error or "Failed to upsert location")

        trigger_eventbridge_event(eventbridge,
                      source="dance-engine.core",
                      resource_type=EventType.event,
                      action=Action.created,
                      organisation=organisation_slug,
                      resource_id=event_model.PK,
                      data=request_data.model_dump(mode="json"),
                      meta={"accountId": actor})
        return make_response(201, {
            "message": "Event created successfully.",
            "event": event_model.model_dump_json(),
        })
    except VersionConflictError as e:
        logger.error(f"Version Conflict")
        return make_response(409, {
            "message": "Version conflict",
            "resource": e.model.PK,
            "your_version": e.incoming_version
        })
    except Exception as e:
        logger.error("Unexpected error: %s", str(e))
        logger.error(traceback.format_exc())
        return make_response(500, {"message": "Something went wrong."})

def lambda_handler(event, context):
    try:
        logger.info("Received event: %s", json.dumps(event, indent=2, cls=DecimalEncoder))
        parsed_event = parse_event(event)
        http_method  = event['requestContext']["http"]["method"]

        organisationSlug = event.get("pathParameters", {}).get("organisation")
        eventId          = event.get("pathParameters", {}).get("ksuid",None)
        is_public        = event.get("rawPath", "").startswith("/public")
        # ?preview (any value, or none) on GET /public/{organisation}/events[/{ksuid}]: include draft events.
        is_preview       = "preview" in (event.get("queryStringParameters") or {})
        actor            = event.get("requestContext", {}).get("accountId", "unknown")

        # POST /public/{organisation}/events/{ksuid}/click
        if http_method == "POST" and is_public:
            if eventId and event.get("rawPath", "").endswith("/click"):
                return record_external_click(organisationSlug, eventId)
            return make_response(405, {"message": "Method not allowed."})

        # POST /{organisation}/events
        if http_method == "POST":
            validated_request = CreateEventRequest(**parsed_event)
            return create_event(validated_request, organisationSlug, actor)

        # GET 
        elif http_method == "GET":
            logger.info(f"{organisationSlug}:{eventId}")
            response_cls = EventResponsePublic if is_public else EventResponse
            list_response_cls = EventListResponsePublic if is_public else EventListResponse

            if eventId:
                result = get_single_event(organisationSlug, eventId, public=is_public, preview=is_preview)
                if result is None:
                    return make_response(404, {"message": "Event not found."})
                response = response_cls(event=result)
            else:
                result = get_events(organisationSlug, public=is_public, preview=is_preview)
                response = list_response_cls(events=result)
            
            return make_response(200, response.model_dump(mode="json", exclude_none=True))                

        elif http_method == "PUT":
            if not eventId:
                return make_response(404, {"message": "Missing event ID in request"})
            validated_request = UpdateEventRequest(**parsed_event)
            return update_event(validated_request, organisationSlug, actor)
            
        elif http_method == "DELETE":
            if not eventId:
                return make_response(404, {"message": "Missing event ID in request",
                                           "warning": "This is experimental and may not work as expected."})
            if "*" not in event.get("requestContext", {}).get("authorizer", {}).get("lambda", {}).get("organisations", {}):
                return make_response(403, {"message": "Forbidden. You do not have permission to delete this event."})
            validated_request = DeleteEventRequest(**parsed_event)
            return delete_event(organisationSlug, eventId, actor)

        else:
            return make_response(405, {"message": "Method not allowed."})

    except ValueError as e:
        logger.error("Validation error: %s", str(e))
        logger.error(traceback.format_exc())
        error_summary = ""
        for error in e.errors():
            error_summary += f"Field: { error['loc']} Message: {error['msg']}, Type: {error['type']}"
        return make_response(400,{"message": "Validation error.", "error": str(e)})
    except Exception as e:
        logger.error("Unexpected error: %s", str(e))
        logger.error(traceback.format_exc())
        return make_response(500, {"message": "Internal server error.", "error": str(e)})