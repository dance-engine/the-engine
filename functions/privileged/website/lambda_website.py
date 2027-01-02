## python libraries
import os
import json
import boto3
import logging
import traceback
import uuid

## installed packages
from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError

## custom scripts
from _shared.DecimalEncoder import DecimalEncoder
from _shared.helpers import is_super_admin, make_response
from _shared.naming import generateSlug
from _shared.parser import parse_event
from _pydantic.EventBridge import trigger_eventbridge_event, EventType, Action # pydantic layer
from _pydantic.models.website_models import CreateWebsiteRequest
from privileged.website.website_record import is_running, now_iso, to_response, website_key

## logger setup
logger = logging.getLogger()
logger.setLevel("INFO")

## ENV variables
# will throw an error if the env variable does not exist
STAGE_NAME = os.environ.get('STAGE_NAME') or (_ for _ in ()).throw(KeyError("Environment variable 'STAGE_NAME' not found"))
CORE_TABLE_NAME = os.environ.get('CORE_TABLE_NAME') or (_ for _ in ()).throw(KeyError("Environment variable 'CORE_TABLE_NAME' not found"))

## aws resources an clients
db = boto3.resource("dynamodb")
eventbridge = boto3.client('events')

table = db.Table(CORE_TABLE_NAME)


def get_record(organisation: str) -> dict | None:
    return table.get_item(Key=website_key(organisation), ConsistentRead=True).get("Item")


def get_all():
    records, kwargs = [], {}
    while True:
        page = table.query(IndexName="typeIDX", KeyConditionExpression=Key("entity_type").eq("WEBSITE"), **kwargs)
        records.extend(page.get("Items", []))
        if not page.get("LastEvaluatedKey"):
            break
        kwargs = {"ExclusiveStartKey": page["LastEvaluatedKey"]}
    return make_response(200, {"websites": [to_response(record) for record in records]})


def get_one(organisation: str):
    record = get_record(organisation)
    if not record:
        return make_response(404, {"message": "This organisation's website hasn't been set up."})
    return make_response(200, to_response(record))


def start_setup(organisation: str, request: CreateWebsiteRequest, actor: str):
    """Starts a setup, or carries on a failed one: finished steps are kept and skipped."""
    organisation_key = {"PK": f"ORG#{organisation}", "SK": f"ORG#{organisation}"}
    stored_organisation = table.get_item(Key=organisation_key).get("Item")
    if not stored_organisation or stored_organisation.get("status") in ("archived", "offboarding"):
        return make_response(404, {"message": f"Organisation '{organisation}' not found."})

    previous = get_record(organisation)
    if previous and previous["status"] == "complete":
        return make_response(409, {"message": "This organisation's website is already set up."})
    if previous and is_running(previous):
        return make_response(409, {"message": "This organisation's website is already being set up."})

    project_id = (request.project_id or "").strip()
    site_name = (request.site_name or "").strip()
    editor_email = (request.editor_email or "").strip().lower()
    if not project_id and not (site_name and editor_email):
        return make_response(400, {"message": "A new website needs a site name and an editor's email."})

    # Carry on with the same project, but start afresh if they've switched to or from an existing one.
    was_existing = bool(previous and previous.get("existing_project"))
    same_project = previous and (previous.get("project_id") == project_id if project_id else not was_existing)
    carried_on = previous if same_project else {}

    timestamp = now_iso()
    record = {
        "created_at": timestamp,
        "steps": {},
        **carried_on,
        **website_key(organisation),
        "entity_type": "WEBSITE",
        "organisation": organisation,
        "site_name": site_name,
        "editor_email": editor_email,
        "status": "requested",
        "run_id": uuid.uuid4().hex,
        "started_at": timestamp,
        "updated_at": timestamp,
    }
    record.pop("error", None)
    if project_id and not same_project:
        record.update(project_id=project_id, existing_project=True)

    # Only if nobody else started one since the read above.
    condition = (
        {"ConditionExpression": "run_id = :previous", "ExpressionAttributeValues": {":previous": previous["run_id"]}}
        if previous else {"ConditionExpression": "attribute_not_exists(PK)"}
    )
    try:
        table.put_item(Item=record, **condition)
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return make_response(409, {"message": "This organisation's website is already being set up."})
        raise

    sent = trigger_eventbridge_event(
        eventbridge,
        source="dance-engine.core",
        resource_type=EventType.website,
        action=Action.requested,
        organisation=organisation,
        resource_id=record["PK"],
        data={"run_id": record["run_id"]}, # the rest, e.g. the editor's email, is read from the record
        meta={"accountId": actor},
    )
    if not sent:
        record.update(status="failed", error="The setup couldn't be started.")
        table.put_item(Item=record)
        return make_response(500, {"message": "The setup couldn't be started."})

    return make_response(202, to_response(record))


def lambda_handler(event, context):
    try:
        # The authoriser only knows the caller is an admin somewhere: these routes are for Dance Engine's own.
        if not is_super_admin(event):
            return make_response(403, {"message": "Only super admins can manage websites."})

        http_method = event["requestContext"]["http"]["method"]
        organisation_id = (event.get("pathParameters") or {}).get("organisationId")
        actor = event.get("requestContext", {}).get("accountId", "unknown")

        # GET /organisations/websites
        if http_method == "GET" and not organisation_id:
            return get_all()

        organisation = generateSlug(organisation_id or "")
        # GET /organisations/{organisationId}/website
        if http_method == "GET":
            return get_one(organisation)
        # POST /organisations/{organisationId}/website
        if http_method == "POST" and organisation:
            return start_setup(organisation, CreateWebsiteRequest(**parse_event(event)), actor)

        return make_response(405, {"message": "Method not allowed."})

    except ValueError as e:
        logger.error("Validation error: %s", str(e))
        return make_response(400, {"message": "Validation error.", "error": str(e)})
    except Exception as e:
        logger.error("Unexpected error: %s", str(e))
        logger.error(traceback.format_exc())
        return make_response(500, {"message": "Internal server error."})
