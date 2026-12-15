## python libraries
import os
import json
import boto3 # not a python library but is included in lambda without need to install it
import logging
import traceback
import sys
from datetime import datetime, timezone

## installed packages
from pydantic import AfterValidator, ValidationError # layer: pydantic
from boto3.dynamodb.conditions import Key
from ksuid import KsuidMs # layer: utils
import stripe

## custom scripts
sys.path.append(os.path.dirname(__file__))
from _shared.parser import parse_event
from _shared.DecimalEncoder import DecimalEncoder
from _shared.helpers import make_response, get_organisation_settings, is_external_event
from _shared.stripe_catalog import create_stripe_catalog, rollback_stripe_created, archive_stripe_catalog, stripe_catalog_ids, STRIPE_CATALOG_FIELDS
from _pydantic.models.items_models import CreateItemRequest, ItemObject, ItemResponse, ItemListResponse, ItemResponsePublic, ItemListResponsePublic, UpdateItemRequest, Status, PublishItemsRequest, UpdateItemLayoutRequest
from _pydantic.models.models_extended import ItemModel, OrganisationModel, DynamoModel, EventModel
# from _pydantic.EventBridge import triggerEBEvent, trigger_eventbridge_event, EventType, Action # pydantic layer
from _pydantic.dynamodb import batch_write, transact_upsert # pydantic layer

## logger setup
logger = logging.getLogger()
logger.setLevel("INFO")

db = boto3.resource("dynamodb")
eventbridge = boto3.client('events')

## ENV variables
# will throw an error if the env variable does not exist
STAGE_NAME = os.environ.get('STAGE_NAME') or (_ for _ in ()).throw(KeyError("Environment variable 'STAGE_NAME' not found"))
ORG_TABLE_NAME_TEMPLATE = os.environ.get('ORG_TABLE_NAME_TEMPLATE') or (_ for _ in ()).throw(KeyError("Environment variable 'ORG_TABLE_NAME_TEMPLATE' not found"))
STRIPE_API_KEY = os.environ.get('STRIPE_API_KEY') or (_ for _ in ()).throw(KeyError("Environment variable 'STRIPE_API_KEY' not found"))

# setup stripe key
stripe.api_key = STRIPE_API_KEY

PUBLIC_ITEM_STATUSES = {Status.live, Status.sold_out}

## write here the code which is called from the handler
def get_one(organisationSlug: str,  eventId: str | None,  itemId: str, public: bool = False, actor: str = "unknown"):
    TABLE_NAME = ORG_TABLE_NAME_TEMPLATE.replace("org_name",organisationSlug)
    table = db.Table(TABLE_NAME)
    logger.info(f"Getting items for {eventId} of {organisationSlug} from {TABLE_NAME}")
    blank_model = ItemModel(ksuid=itemId, parent_event_ksuid=eventId, name="blank", organisation=organisationSlug)

    try:
        result = blank_model.query_gsi(
            table=table,
            key_condition=Key('PK').eq(f'{blank_model.PK}') & Key('SK').eq(f'{blank_model.SK}'),
            assemble_entites=False
        )
        logger.info(f"Found item for {eventId} of {organisationSlug}: {result}")

    except db.exceptions.ResourceNotFoundException as e:
        logger.error(f"Item ({itemId}) not found for {eventId} of {organisationSlug}: {e}")
        return None
    except Exception as e:
        logger.error(f"DynamoDB query failed to get item ({itemId}) for {eventId} of {organisationSlug}: {e}")
        raise Exception
    
    if public and getattr(result, "status", None) not in PUBLIC_ITEM_STATUSES:
        return None    

    return result.to_public() if public else result

def get_all(organisationSlug: str,  eventId: str | None, public: bool = False, actor: str = "unknown"):
    TABLE_NAME = ORG_TABLE_NAME_TEMPLATE.replace("org_name",organisationSlug)
    table = db.Table(TABLE_NAME)
    logger.info(f"Getting events for {organisationSlug} from {TABLE_NAME}")
    blank_model = ItemModel(parent_event_ksuid=eventId, ksuid="blank", name="blank", organisation=organisationSlug)

    try:
        items = blank_model.query_gsi(
            table=table,
            index_name="IDXinv", 
            key_condition=Key("SK").eq(blank_model.SK) & Key("PK").begins_with(f"{blank_model.PK.split('#')[0]}#")
        )
        logger.info(f"Found items for {eventId} of {organisationSlug}: {items}")
    except Exception as e:
        logger.error(f"DynamoDB query failed to get items for {eventId} of {organisationSlug}: {e}")
        raise Exception

    #! temporary fix this needs review
    if isinstance(items, ItemModel):
        items = [items]
    if not items:
        # query_gsi returns None when nothing matches
        items = []

    if public:
        items = [i for i in items if getattr(i, "status", None) in PUBLIC_ITEM_STATUSES]

    return [i.to_public() if public else i for i in items]

def get_event_ksuids(organisationSlug: str) -> list[str]:
    """Every event of the organisation, whatever its status."""
    TABLE_NAME = ORG_TABLE_NAME_TEMPLATE.replace("org_name",organisationSlug)
    table = db.Table(TABLE_NAME)
    blank_model = EventModel(name="blank", organisation=organisationSlug)

    events = blank_model.query_gsi(
        table=table,
        index_name="gsi1",
        key_condition=Key("gsi1PK").eq(blank_model.gsi1PK) & Key("gsi1SK").begins_with("EVENT#")
    )
    if isinstance(events, EventModel):
        events = [events]
    return [e.ksuid for e in events or []]

def get_all_including_event_items(organisationSlug: str, actor: str = "unknown"):
    """Organisation-level items followed by every event's items. Admin only."""
    items = list(get_all(organisationSlug, None, actor=actor))
    for event_ksuid in get_event_ksuids(organisationSlug):
        items.extend(get_all(organisationSlug, event_ksuid, actor=actor))
    return items

# Where an item sits in the pricing table: only PUT …/items/layout changes these.
PLACEMENT_FIELDS = ("column", "row")

def retire_stripe_products(table, items, organisationSlug: str) -> list[str]:
    """
    Archives the Stripe product and prices of items that are now only sold in bundles (not_purchaseable),
    then clears their Stripe ids. Runs after the item is saved, so the item is already unsellable here
    (checkout and the till refuse it) even if Stripe fails: its ids are then kept for the next save to retry.
    Returns the names of items whose Stripe product couldn't be archived.
    """
    account_id = None
    failed = []
    for item in items:
        if not getattr(item, "not_purchaseable", None):
            continue
        key = {"PK": item.PK, "SK": item.SK}
        ids = stripe_catalog_ids(table.get_item(Key=key).get("Item") or {})
        if not ids:
            continue
        try:
            if account_id is None:
                account_id = get_organisation_settings(organisationSlug, db, OrganisationModel, ORG_TABLE_NAME_TEMPLATE).account_id
            archive_stripe_catalog(ids, account_id, stripe)
            names = {f"#{field}": field for field in ids}
            table.update_item(
                Key=key,
                UpdateExpression="REMOVE " + ", ".join(names),
                ConditionExpression="attribute_exists(PK)",
                ExpressionAttributeNames=names,
            )
            logger.info(f"Archived Stripe product for bundle-only item {item.ksuid}: {ids}")
        except Exception as e:
            logger.error(f"Couldn't archive Stripe product for item {item.ksuid}: {e}")
            logger.error(traceback.format_exc())
            failed.append(item.name or item.ksuid)
    return failed

def _with_stripe_warning(body: dict, not_archived: list[str]) -> dict:
    if not_archived:
        body["stripe_not_archived"] = not_archived
        body["warning"] = f"Saved, but Stripe couldn't archive the product for: {', '.join(not_archived)}. Saving again will retry."
    return body

def update(request: UpdateItemRequest, organisationSlug: str, eventId: str | None, actor: str = "unknown"):
    logger.info(f"Update Items: {request}")

    TABLE_NAME = ORG_TABLE_NAME_TEMPLATE.replace("org_name",organisationSlug)
    table = db.Table(TABLE_NAME)
    logger.info(f"Updating item(s) for {eventId} of {organisationSlug} into {TABLE_NAME}")

    current_time = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    logger.info(f"Current Time: {current_time}")

    if not request.items or request.items == None:
        return make_response(400, {"message": "No items provided for update."})

    try:
        item_models = [
            ItemModel.model_validate({
                # Placement is left alone: only the pricing table editor moves items.
                **item_data.model_dump(mode="json", exclude_unset=True, exclude=set(PLACEMENT_FIELDS)),
                "organisation": organisationSlug,
                "parent_event_ksuid": eventId,
                "updated_at": current_time
            }) for item_data in request.items
        ]

        result = transact_upsert(table=table, 
                                 items=item_models,
                                 condition_expression="attribute_exists(PK) AND #status = :draft",
                                 extra_expression_attr_names={"#status": "status"},
                                 extra_expression_attr_values={":draft": "draft"},
                                 only_set_once=["organisation", "parent_event_ksuid", "created_at", "status"])
        not_archived = retire_stripe_products(table, result.successful, organisationSlug)
        
        if result.failures and result.failures[0].reason == "conditional_failed":
            return make_response(400, {
                "message": "Failed to update items. All items must exist and be in 'draft' status to be updated.",
                "failed_items": [
                    {
                        "item": item.model_dump(mode="json"),
                        "status": "failed",
                        "reason": f.inferred
                    } for item, f in zip(result.failed, result.failures)
                ]
            })

        if result.failed and not result.successful:
            return make_response(400, {
                "message": "Failed to update any items.",
                "failed_items": [
                    {
                        "item": item.model_dump(mode="json"),
                        "status": "failed",
                        "reason": f.inferred
                    } for item, f in zip(result.failed, result.failures)
                ]
            })

        if result.failed and result.successful and len(result.failed) > 0 and len(result.successful) > 0:
            return make_response(207, {
                "message": "Partial success: some items updated successfully, others failed.",
                "successful_items": [
                    {
                        "item": item.model_dump(mode="json"),
                        "status": "updated successfully"
                    } for item in result.successful
                ],
                "failed_items": [
                    {
                        "item": item.model_dump(mode="json"),
                        "status": "failed",
                        "reason": f.inferred
                    } for item, f in zip(result.failed, result.failures)
                ]
            })

        return make_response(201, _with_stripe_warning({
            "message": "Items updated successfully.",
            "items": [item.model_dump(mode="json") for item in result.successful],
        }, not_archived))
    except ValidationError as e:
        logger.error("Validation error: %s", str(e))
        logger.error(traceback.format_exc())
        return make_response(400, {
            "message": "Invalid update request",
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

MAX_LAYOUT_ITEMS = 100 # DynamoDB allows at most 100 actions in one transaction
MAX_LAYOUT_KEY_LENGTH = 64

def update_layout(request: UpdateItemLayoutRequest, organisationSlug: str, eventId: str, actor: str = "unknown"):
    """
    Places items in the event's pricing table: sets (or, for null, removes) only column and row.
    Unlike update, this works on live items, since where an item is shown doesn't change what it costs.
    The keys aren't checked against the event's pricing table: an item whose column or row has been
    removed keeps its keys, and the editor shows it as needing a new place.
    All items are placed in one transaction, so a save places all of them or none.
    """
    logger.info(f"Update item layout: {request}")

    if not request.items:
        return make_response(400, {"message": "No items provided."})
    if len(request.items) > MAX_LAYOUT_ITEMS:
        return make_response(400, {"message": f"Place at most {MAX_LAYOUT_ITEMS} items at a time."})

    TABLE_NAME = ORG_TABLE_NAME_TEMPLATE.replace("org_name", organisationSlug)
    table = db.Table(TABLE_NAME)
    current_time = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')

    actions = []
    for layout in request.items:
        placement = layout.model_dump(exclude_unset=True)
        set_parts = ["#updated_at = :updated_at"]
        remove_parts = []
        # column and row are DynamoDB reserved words, so always go through placeholders.
        names = {"#updated_at": "updated_at"}
        values = {":updated_at": current_time}
        for field in ("column", "row"):
            if field not in placement:
                continue
            names[f"#{field}"] = field
            value = placement[field].strip() if isinstance(placement[field], str) else None
            if value:
                if len(value) > MAX_LAYOUT_KEY_LENGTH:
                    return make_response(400, {"message": f"The {field} key for item {layout.ksuid} is too long."})
                set_parts.append(f"#{field} = :{field}")
                values[f":{field}"] = value
            else:
                remove_parts.append(f"#{field}")
        update_expression = "SET " + ", ".join(set_parts)
        if remove_parts:
            update_expression += " REMOVE " + ", ".join(remove_parts)
        actions.append({
            "Update": {
                "TableName": TABLE_NAME,
                "Key": {"PK": f"ITEM#{layout.ksuid}", "SK": f"EVENT#{eventId}"},
                "UpdateExpression": update_expression,
                # Only items that already belong to this event: never create a stray record.
                "ConditionExpression": "attribute_exists(PK)",
                "ExpressionAttributeNames": names,
                "ExpressionAttributeValues": values,
            }
        })

    try:
        table.meta.client.transact_write_items(TransactItems=actions)
    except table.meta.client.exceptions.TransactionCanceledException as e:
        reasons = e.response.get("CancellationReasons", [])
        missing = [
            request.items[i].ksuid
            for i, reason in enumerate(reasons)
            if reason.get("Code") == "ConditionalCheckFailed"
        ]
        logger.warning(f"Item layout cancelled: {reasons}")
        if missing:
            return make_response(400, {
                "message": "Some items aren't part of this event, so nothing was placed.",
                "missing_items": missing,
            })
        return make_response(409, {"message": "The items changed while saving. Try again."})
    except Exception as e:
        logger.error("Unexpected error: %s", str(e))
        logger.error(traceback.format_exc())
        return make_response(500, {"message": "Something went wrong."})

    return make_response(200, {
        "message": "Items placed.",
        "items": [layout.model_dump(mode="json", exclude_unset=True) for layout in request.items],
    })

def keep_stored_placements(table, item_models) -> None:
    """
    Where an item sits in the pricing table is set only by the pricing table editor (PUT …/items/layout).
    Saving an item writes the whole record, so carry over its stored column and row rather than trusting
    the form's copy, which may be stale (e.g. unsaved form values kept in the browser from before it was placed).
    """
    for model in item_models:
        stored = table.get_item(
            Key={"PK": model.PK, "SK": model.SK},
            ProjectionExpression="#column, #row",
            ExpressionAttributeNames={"#column": "column", "#row": "row"},
        ).get("Item") or {}
        for field in PLACEMENT_FIELDS:
            setattr(model, field, stored.get(field) or None)

def create(request: CreateItemRequest, organisationSlug: str, eventId: str | None, actor: str = "unknown"):
    logger.info(f"Create Items: {request}")

    TABLE_NAME = ORG_TABLE_NAME_TEMPLATE.replace("org_name",organisationSlug)
    table = db.Table(TABLE_NAME)
    if is_external_event(table, eventId):
        return make_response(409, {"message": "Tickets for this event are sold elsewhere, so it can't have items."})

    logger.info(f"Adding items for {eventId} of {organisationSlug} into {TABLE_NAME}")

    current_time = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    logger.info(f"Current Time: {current_time}")

    items_data  = request.items
    item_models = []
    for item_data in items_data:
        item_data.status = Status.draft # force new items to be created in draft mode
        item_models.append(ItemModel.model_validate({
            **item_data.model_dump(mode="json", exclude_unset=True),
            "ksuid": str(item_data.ksuid) if item_data.ksuid else str(KsuidMs()),
            "organisation": organisationSlug,
            "parent_event_ksuid": eventId,
            "created_at": current_time,
            "updated_at": current_time
        }))
    
    try:
        keep_stored_placements(table, item_models)
        successful_items, unprocessed_items = batch_write(table, item_models)
        not_archived = retire_stripe_products(table, successful_items, organisationSlug)

        if len(unprocessed_items) > 0:
            logger.warning(f"Unprocessed items: {unprocessed_items}")
            return make_response(207, {
                "message": "Items created with some unprocessed items.",
                "items": [item.model_dump_json() for item in successful_items],
                "unprocessed": [item.model_dump_json() for item in unprocessed_items]
            })
        else:
            return make_response(201, _with_stripe_warning({
                "message": "Items created successfully.",
                "items": [item.model_dump_json() for item in successful_items],
            }, not_archived))
    except Exception as e:
        logger.error("Unexpected error: %s", str(e))
        logger.error(traceback.format_exc())
        return make_response(500, {"message": "Something went wrong."})
    
PUBLISH_CONDITION = (
    "attribute_exists(PK) AND attribute_exists(#name) AND #status = :draft"
    " AND (attribute_exists(primary_price) OR #not_purchaseable = :true)"
)

def _why_not_publishable(table, item) -> str:
    """Why an item failed the publish condition, in words an organiser can act on."""
    stored = table.get_item(Key={"PK": item.PK, "SK": item.SK}).get("Item")
    if not stored:
        return "This item doesn't exist (it may have been deleted)."
    if stored.get("status") != "draft":
        return f"Only draft items can be made live; this one is {stored.get('status')}."
    if not stored.get("name"):
        return "Give the item a name before making it live."
    if stored.get("primary_price") is None and stored.get("not_purchaseable") is not True:
        return "Give the item a price before making it live, or tick Not purchaseable if it only comes in a bundle."
    return "This item can't be made live right now."

def publish_items(request: PublishItemsRequest, organisationSlug: str, eventId: str | None, actor: str = "unknown"):
    logger.info(f"Publish Items: {request}")

    TABLE_NAME = ORG_TABLE_NAME_TEMPLATE.replace("org_name",organisationSlug)
    table = db.Table(TABLE_NAME)
    if is_external_event(table, eventId):
        return make_response(409, {"message": "Tickets for this event are sold elsewhere, so it can't have items."})

    logger.info(f"Publishing items for {eventId} of {organisationSlug}")

    current_time = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    logger.info(f"Current Time: {current_time}")

    if not request.items or request.items == None or request.items == []:
        return make_response(400, {"message": "No items provided for publishing."})

    organisation: OrganisationModel = get_organisation_settings(organisationSlug, db, OrganisationModel, ORG_TABLE_NAME_TEMPLATE)
    account_id = organisation.account_id    

    # Update Item with ReturnValues ALL_NEW to get updated item back
    #    Condition: attribute_exists(PK) AND attribute_exists(primary_price) AND attribute_exists(name) AND #status = :draft
    # If not failed, create stripe catalog for the item; else append to failed list with reason
    # If stripe fails, rollback item updated to live; else append to successful list
    # Update successful items with product and price ids from stripe

    try:
        item_models = [
            ItemModel.model_validate({
                "status": Status.live,
                "ksuid": item_ksuid,
                "name": "placeholder",
                "organisation": organisationSlug,
                "parent_event_ksuid": eventId,
                "updated_at": current_time
            }) for item_ksuid in request.items
        ]

        successful_items, failed_items = [], []
        for it in item_models:
            try:
                result = it.upsert(
                    table=table,
                    only_set_once=["organisation", "parent_event_ksuid", "created_at", "name"],
                    # Items sold on their own need a price for Stripe; bundle-only items don't.
                    condition_expression=PUBLISH_CONDITION,
                    extra_expression_attr_names={"#status": "status", "#name": "name", "#not_purchaseable": "not_purchaseable"},
                    extra_expression_attr_values={":draft": "draft", ":true": True},
                )
            except table.meta.client.exceptions.ConditionalCheckFailedException:
                # Items aren't versioned, so upsert raises rather than returning the failure.
                failed_items.append((it, _why_not_publishable(table, it)))
                continue
            if result.success:
                item = ItemModel(**result.item)
                if item.not_purchaseable:
                    # Only sold in bundles, so never checked out on its own: no Stripe product or price
                    # (and any left from before it was bundle-only is archived).
                    if not retire_stripe_products(table, [item], organisationSlug):
                        for field in STRIPE_CATALOG_FIELDS:
                            setattr(item, field, None)
                    successful_items.append(item)
                    continue
                try:
                    item, created = create_stripe_catalog(item=item, organisation=organisationSlug, event_id=eventId, account_id=account_id, stripe=stripe)
                    successful_items.append(item)
                except Exception as e:
                    logger.error(f"Stripe catalog creation failed for item {item.ksuid}: {e}")
                    logger.error(traceback.format_exc())
                    # rollback item status to draft
                    try:
                        item.status = Status.draft
                        item.upsert(
                            table=table,
                            only_set_once=["organisation", "parent_event_ksuid", "created_at", "name"],
                            condition_expression="attribute_exists(PK)",
                        )
                        logger.info(f"Rolled back item {item.ksuid} to draft status after Stripe failure.")
                    except Exception as rollback_e:
                        logger.error(f"Failed to rollback item {item.ksuid} after Stripe failure: {rollback_e}")
                        logger.error(traceback.format_exc())
                    failed_items.append((item, f"Stripe catalog creation failed: {str(e)}"))
                try:
                    logger.info(f"Updating item {item.ksuid} with Stripe IDs: {item.stripe_product_id}, {item.stripe_price_id}, {item.stripe_primary_price_id}, {item.stripe_secondary_price_id}, {item.stripe_tertiary_price_id}")
                    item.upsert(table=table, only_set_once=["organisation", "parent_event_ksuid", "created_at", "name", "status"])
                except Exception as e:
                    logger.error(f"Failed to update item {item.ksuid} with Stripe IDs: {e}")
                    logger.error(traceback.format_exc())

                    rollback_stripe_created(created_list=created, account_id=account_id, stripe=stripe)

                    failed_items.append((item, f"Failed to update item with Stripe IDs: {str(e)}"))
            elif not result.success:
                failed_items.append((it, result.error if result.error else "Unknown failure"))
    except ValidationError as e:
        logger.error("Validation error: %s", str(e))
        logger.error(traceback.format_exc())
        return make_response(400, {
            "message": "Invalid publish request",
            "error": str(e)
        })
    except Exception as e:
        logger.error("Unexpected error: %s", str(e))
        logger.error(traceback.format_exc())
        return make_response(500, {"message": "Something went wrong."})
    
    response = {
        "successful_items": [item.model_dump(mode="json", exclude_none=True) for item in successful_items],
        "failed_items": [
            {
                "item": item.model_dump(mode="json", exclude_none=True),
                "reason": reason
            } for item, reason in failed_items
        ]
    }

    if failed_items:
        if successful_items:
            return make_response(207, {
                "message": "Partial success: some items published successfully, others failed.",
                **response
            })
        return make_response(400, {
            "message": "Failed to publish any items.",
            **response
        })

    return make_response(200, {
        "message": "Items published successfully.",
        **response
    })

def lambda_handler(event, context):
    try:
        logger.info("Received event: %s", json.dumps(event, indent=2, cls=DecimalEncoder))
        parsed_event = parse_event(event)
        http_method  = event['requestContext']["http"]["method"]

        organisationSlug = event.get("pathParameters", {}).get("organisation")
        itemId           = event.get("pathParameters", {}).get("ksuid")
        eventId          = event.get("pathParameters", {}).get("event")
        is_public        = event.get("rawPath", "").startswith("/public")
        is_publish       = event.get("rawPath", "").endswith("/items/publish") and not is_public
        is_layout        = event.get("rawPath", "").endswith("/items/layout") and not is_public
        # /{organisation}/catalogue/items: organisation-level items, not tied to an event (stored as SK=ORG#{org}).
        # "catalogue" is never an event ksuid, so treat it as the catalogue even if it reached an event route.
        is_catalogue     = "/{organisation}/catalogue/items" in event.get("routeKey", "") or eventId == "catalogue"
        actor            = event.get("requestContext", {}).get("accountId", "unknown")

        if is_catalogue:
            eventId = None
        elif not eventId: 
            return make_response(404, {"message": "Missing event ID in request path."})

        # POST /{organisation}/events
        if http_method == "POST":
            if is_publish:
                validated_request = PublishItemsRequest(**parsed_event)
                return publish_items(validated_request, organisationSlug, eventId, actor)
            else:
                validated_request = CreateItemRequest(**parsed_event)
                return create(validated_request, organisationSlug, eventId, actor)

        # GET 
        elif http_method == "GET":
            logger.info(f"{organisationSlug}:{eventId}")
            response_cls = ItemResponsePublic if is_public else ItemResponse
            list_response_cls = ItemListResponsePublic if is_public else ItemListResponse

            if itemId:
                result = get_one(organisationSlug, eventId, itemId, public=is_public)
                if result is None:
                    return make_response(404, {"message": "Item not found."})
                response = response_cls(item=result)
            else:
                query = event.get("queryStringParameters") or {}
                include_event_items = is_catalogue and not is_public and str(query.get("include_event_items", "")).lower() == "true"
                if include_event_items:
                    result = get_all_including_event_items(organisationSlug, actor=actor)
                else:
                    result = get_all(organisationSlug, eventId, public=is_public)
                response = list_response_cls(items=result)
            
            return make_response(200, response.model_dump(mode="json", exclude_none=True))

        elif http_method == "PUT":
            if is_layout:
                # Catalogue items have no event, so no pricing table to sit in.
                if not eventId:
                    return make_response(400, {"message": "Only an event's items can be placed in a pricing table."})
                validated_request = UpdateItemLayoutRequest(**parsed_event)
                return update_layout(validated_request, organisationSlug, eventId, actor)
            validated_request = UpdateItemRequest(**parsed_event)
            return update(validated_request, organisationSlug, eventId, actor)
            
        else:
            return make_response(405, {"message": "Method not allowed."})

    except ValueError as e:
        logger.error("Validation error: %s", str(e))
        logger.error(traceback.format_exc())
        return make_response(400,{"message": "Validation error.", "error": str(e)})
    except Exception as e:
        logger.error("Unexpected error: %s", str(e))
        logger.error(traceback.format_exc())
        return make_response(500, {"message": "Internal server error.", "error": str(e)})
    