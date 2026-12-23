import json
from _shared.DecimalEncoder import DecimalEncoder
import logging
from boto3.dynamodb.conditions import Key

## logger setup
logger = logging.getLogger()
logger.setLevel("INFO")

def make_response(status_code, body):
    """
    Creates a standardised HTTP response.

    Parameters
    ----------
    status_code : int
        The HTTP status code for the response.
    body : dict
        The body of the response, which will be serialised to JSON.

    Returns
    -------
    dict
        A dictionary representing the HTTP response, including status code,
        headers, and a JSON-encoded body.
    """
    return {
        "statusCode": status_code,
        "headers": {"Content-Type": "application/json", "Allow-Origin": "*"},
        "body": json.dumps(body, cls=DecimalEncoder)
    }

def _authorizer_value(event, key: str):
    """A value the API authoriser passed on from the user's Clerk metadata. It can arrive as a JSON string."""
    value = ((event or {}).get("requestContext", {}).get("authorizer", {}) or {}).get("lambda", {}) or {}
    value = value.get(key)
    if isinstance(value, str):
        try:
            return json.loads(value)
        except ValueError:
            return value
    return value


def is_super_admin(event) -> bool:
    """
    Whether the signed-in user is a Dance Engine super admin, by the same rule as isSuperAdmin in apps/core (which
    guards /admin, e.g. onboarding): their admin metadata lists "superadmin" or "*", or they have the "*" organisation.
    """
    admin = _authorizer_value(event, "admin")
    admin_flags = [flag for flag in admin if isinstance(flag, str)] if isinstance(admin, list) else []
    organisations = _authorizer_value(event, "organisations")
    organisations = organisations if isinstance(organisations, dict) else {}
    return "superadmin" in admin_flags or "*" in admin_flags or "*" in organisations


import functools
import warnings

def deprecated(reason="This function is deprecated."):
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            warnings.warn(
                f"Function {func.__name__} is deprecated: {reason}",
                category=DeprecationWarning,
                stacklevel=2
            )
            return func(*args, **kwargs)
        return wrapper
    return decorator

def get_organisation_settings(organisationSlug: str, db, OrganisationModel, ORG_TABLE_NAME_TEMPLATE):
    TABLE_NAME = ORG_TABLE_NAME_TEMPLATE.replace("org_name",organisationSlug)
    table = db.Table(TABLE_NAME)
    logger.info(f"Getting settings of {organisationSlug} from {TABLE_NAME} / ")
    blank_model = OrganisationModel(name="blank", organisation=organisationSlug)
    logger.info(f"Querying DynamoDB for settings of {blank_model.model_dump(mode='json')}")

    try:
        result = blank_model.query_gsi(
            table=table,
            index_name="IDXinv", 
            key_condition=Key('PK').eq(f'{blank_model.PK}') & Key('SK').eq(f'{blank_model.SK}'),
            assemble_entites=True
            )
        logger.info(f"Found settings for {organisationSlug}: {result}")
    except Exception as e:
        logger.error(f"DynamoDB query failed to get settings for {organisationSlug}: {e}")
        raise Exception

    return OrganisationModel.model_validate(result)

def is_external_event(table, event_ksuid: str | None) -> bool:
    """
    True when the event's tickets are sold somewhere else (booking_mode "listing" or "external_tickets"),
    so it must not get items, bundles or checkouts. Events without a booking_mode are hosted.
    A missing event returns False, leaving "not found" handling to the caller as before.
    """
    if not event_ksuid:
        return False
    key = f"EVENT#{event_ksuid}"
    stored = table.get_item(
        Key={"PK": key, "SK": key},
        ProjectionExpression="#pk, #booking_mode",
        ExpressionAttributeNames={"#pk": "PK", "#booking_mode": "booking_mode"},
    ).get("Item")
    if not stored:
        return False
    return stored.get("booking_mode") not in (None, "hosted")
