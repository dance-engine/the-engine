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
from _shared.helpers import make_response, is_super_admin
from _pydantic.EventBridge import trigger_eventbridge_event, EventType, Action # pydantic layer
from _pydantic.dynamodb import VersionConflictError # pydantic layer
from _pydantic.models.organisation_models import OrganisationObject, OrganisationResponse, OrganisationResponsePublic, UpdateOrganisationRequest, Status
from _pydantic.models.models_extended import OrganisationModel, OrganisationThemeModel

logger = logging.getLogger()
logger.setLevel("INFO")

db = boto3.resource("dynamodb")
eventbridge = boto3.client('events')

CORE_TABLE_NAME = os.environ.get("CORE_TABLE_NAME")
ORG_TABLE_NAME_TEMPLATE = os.environ.get('ORG_TABLE_NAME_TEMPLATE') or (_ for _ in ()).throw(KeyError("Environment variable 'ORG_TABLE_NAME_TEMPLATE' not found"))

# Only a super admin may change these: where the organisation's payments go, which checkout its sites show and
# where buyers pay in it. Anyone who can edit the organisation may send them back unchanged (the settings page sends
# every field it shows).
SUPER_ADMIN_FIELDS = ("account_id", "checkout_version", "checkout_ui_mode")

def j(obj) -> str:
    return json.dumps(obj, separators=(",", ":"), default=str)

def _preprocess_organisation_item(item: dict) -> dict:
    if 'status' in item and isinstance(item["status"], str):
        try:
            item["status"] = Status(item['status'])
        except ValueError:
            pass
    return item

def _super_admin_fields_changed(table, org_model: OrganisationModel, org_data: OrganisationObject) -> list[str]:
    """The SUPER_ADMIN_FIELDS this update would change from what's stored."""
    sent = {
        field: getattr(org_data, field)
        for field in SUPER_ADMIN_FIELDS
        if field in org_data.model_fields_set and getattr(org_data, field) is not None
    }
    if not sent:
        return []
    stored = table.get_item(Key={"PK": org_model.PK, "SK": org_model.SK}).get("Item") or {}
    return [field for field, value in sent.items() if value != stored.get(field)]

def update_organisation(request_data: UpdateOrganisationRequest, organisation_slug: str, actor: str = "unknown", super_admin: bool = False):
    logger.info(f"Updating Organisation: {request_data.model_dump}")

    TABLE_NAME = ORG_TABLE_NAME_TEMPLATE.replace("org_name",organisation_slug)
    table = db.Table(TABLE_NAME)
    logger.info(f"Updating organisation: {organisation_slug} in {TABLE_NAME}")

    current_time = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    logger.info(f"Current Time: {current_time}")

    org_data: OrganisationObject = request_data.organisation

    try:
        org_model = OrganisationModel.model_validate({
            **org_data.model_dump(mode="json", exclude_unset=True),
            "updated_at":current_time,
            "organisation": organisation_slug,
        })

        if not super_admin:
            changed = _super_admin_fields_changed(table, org_model, org_data)
            if changed:
                return make_response(403, {
                    "message": "Only a super admin can change the Stripe account or how the checkout works.",
                    "fields": changed,
                })

        theme_response = None
        if org_data.theme:
            theme_model = OrganisationThemeModel.model_validate({
                **org_data.theme.model_dump(mode="json", exclude_unset=True),
                "organisation": organisation_slug,
                "created_at": current_time,
                "updated_at": current_time
            })
            # Only the fields sent are written, and a field sent as null is removed, so the theme editor can
            # clear a colour. Fields not sent (e.g. the pre-palette colours) are left as they are.
            theme_response = theme_model.upsert(table, ["created_at"], explicit_fields_only=True)

        org_response = org_model.upsert(table, ["organisation", "created_at"])

        if (
            (not org_response.success and org_response.error == "Version conflict")
            or (theme_response is not None and not theme_response.success and theme_response.error == "Version conflict")
        ):
            return make_response(409, {
                "message": "Version conflict",
                "resource": org_model.PK,
                "your_version": getattr(org_data, "version", None)
            })

        if not org_response.success:
            raise RuntimeError(org_response.error or "Failed to upsert organisation")
        if theme_response is not None and not theme_response.success:
            raise RuntimeError(theme_response.error or "Failed to upsert organisation theme")

        trigger_eventbridge_event(eventbridge, 
                                  source="dance-engine.core", 
                                  resource_type=EventType.organisation,
                                  action=Action.updated,
                                  organisation=organisation_slug,
                                  resource_id=org_model.PK,
                                  data=request_data.model_dump(mode="json"),
                                  meta={"accountId":actor})
        return make_response(201, {
            "message": "Organisation updated successfully.",
            "organisation": org_model.model_dump(mode="json"),
        })
    except VersionConflictError as e:
        logger.error(f"Version Conflict")
        return make_response(409, {
            "message": "Version conflict",
            "resource": e.model.PK,
            "your_version": e.incoming_version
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

def get_organisation_settings(organisationSlug: str, public: bool = False, actor: str = "unknown"):
    TABLE_NAME = ORG_TABLE_NAME_TEMPLATE.replace("org_name",organisationSlug)
    table = db.Table(TABLE_NAME)
    logger.info(f"Getting settings of {organisationSlug} from {TABLE_NAME} / ")
    blank_model = OrganisationModel(name="blank", organisation=organisationSlug)

    try:
        result = blank_model.query_gsi(
            table=table,
            index_name="IDXinv", 
            key_condition=Key('SK').eq(f'{blank_model.PK}'),
            assemble_entites=True
            )
        logger.info(f"Found settings for {organisationSlug}: {result}")
    except Exception as e:
        logger.error(f"DynamoDB query failed to get settings for {organisationSlug}: {e}")
        raise Exception

    if public:
        return result.to_public()

    return OrganisationObject.model_validate(result)

def lambda_handler(event, context):
    try:
        logger.info("Received event: %s", json.dumps(event, indent=2, cls=DecimalEncoder))
        parsed_event = parse_event(event)
        http_method  = event['requestContext']["http"]["method"]

        organisationSlug = event.get("pathParameters", {}).get("organisation")
        is_public        = event.get("rawPath", "").startswith("/public")
        actor            = event.get("requestContext", {}).get("accountId", "unknown")

        # POST /{organisation}/settings
        if http_method == "POST":
            return make_response(405, {"message": "Method not allowed."})
        # GET 
        elif http_method == "GET":
            response_cls = OrganisationResponsePublic if is_public else OrganisationResponse

            if not organisationSlug:
                return make_response(404, {"message": "Missing organisation in request"})
            
            result = get_organisation_settings(organisationSlug, actor=actor, public=is_public)
            response = response_cls(organisation=result)
            return make_response(200, response.model_dump(mode="json", exclude_none=True))
        
        # PUT /{organisation}/settings
        elif http_method == "PUT":
            if not organisationSlug:
                return make_response(404, {"message": "Missing organisation in request"})
            validated_request = UpdateOrganisationRequest(**parsed_event)
            return update_organisation(validated_request, organisationSlug, actor, super_admin=is_super_admin(event))
            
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

def _copy_organisation_to_core(core_table, item: dict) -> bool:
    """
    Copy an organisation's stored record to the core table, version included. The org table has already checked the
    version, so core's own isn't compared. False when core already has a later save (events can arrive out of order).
    """
    key = {"PK": item["PK"], "SK": item["SK"]}
    fields = {name: value for name, value in item.items() if name not in key}

    # Deleting an organisation is only recorded in core, so a late settings save mustn't undo it.
    core_status = (core_table.get_item(Key=key, ConsistentRead=True).get("Item") or {}).get("status")
    if core_status in ("offboarding", "archived"):
        fields.pop("status", None)

    set_once = ("created_at", "cf_stack_id")
    updates = [
        f"#{name} = if_not_exists(#{name}, :{name})" if name in set_once else f"#{name} = :{name}"
        for name in fields
    ]
    try:
        core_table.update_item(
            Key=key,
            UpdateExpression="SET " + ", ".join(updates),
            ConditionExpression="attribute_not_exists(#updated_at) OR #updated_at <= :updated_at",
            ExpressionAttributeNames={f"#{name}": name for name in fields},
            ExpressionAttributeValues={f":{name}": value for name, value in fields.items()},
        )
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return False
        raise
    return True

def eventbridge_handler(event, context):
    """
    Keeps the core table's copy of an organisation and its theme the same as the organisation's own table.
    The event only says which organisation changed: what's copied is what's stored, not what the event holds.
    """
    logger.info(j({"msg":"Core handler invoked with event","event": event}))

    organisation_slug = event["detail"]["organisation"]
    org_table = db.Table(ORG_TABLE_NAME_TEMPLATE.replace("org_name", organisation_slug))
    core_table = db.Table(CORE_TABLE_NAME)

    org_model = OrganisationModel(name="blank", organisation=organisation_slug)
    theme_model = OrganisationThemeModel(organisation=organisation_slug)
    org_item = org_table.get_item(Key={"PK": org_model.PK, "SK": org_model.SK}, ConsistentRead=True).get("Item")
    theme_item = org_table.get_item(Key={"PK": theme_model.PK, "SK": theme_model.SK}, ConsistentRead=True).get("Item")

    if not org_item:
        raise RuntimeError(f"No organisation record for {organisation_slug} in its own table")

    if not _copy_organisation_to_core(core_table, org_item):
        logger.warning(j({"msg": "Core already has a later save, nothing copied", "organisation": organisation_slug}))
        return True

    # Replaced whole, so colours cleared in the theme editor go from the copy too.
    if theme_item:
        core_table.put_item(Item=theme_item)

    logger.info(j({"msg": "Copied organisation to core", "organisation": organisation_slug, "version": org_item.get("version")}))
    return True
