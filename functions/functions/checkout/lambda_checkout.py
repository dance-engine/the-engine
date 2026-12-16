## python libraries
import os
import json
import boto3 # not a python library but is included in lambda without need to install it
import logging
import traceback
import sys
from datetime import datetime, timezone
import time

## installed packages
from pydantic import AfterValidator, ValidationError # layer: pydantic
import stripe # layer: stripe

## custom scripts
sys.path.append(os.path.dirname(__file__))
from _shared.parser import parse_event
from _shared.DecimalEncoder import DecimalEncoder
from _shared.helpers import make_response, get_organisation_settings
from _pydantic.models.checkout_models import CreateCheckoutRequest, CheckoutObjectPublic, LineItemObjectPublic
from _pydantic.models.models_extended import EventModel, OrganisationModel
from functions.checkout.capacity import event_capacity_mutation as _event_capacity_mutation, is_external_event as _is_external_event
from _pydantic.EventBridge import trigger_eventbridge_event, EventType, Action # pydantic layer

## logger setup
logger = logging.getLogger()
logger.setLevel("INFO")

## aws resources an clients
db = boto3.resource("dynamodb")
eventbridge = boto3.client('events')

## ENV variables
# will throw an error if the env variable does not exist
STAGE_NAME = os.environ.get('STAGE_NAME') or (_ for _ in ()).throw(KeyError("Environment variable 'STAGE_NAME' not found"))
ORG_TABLE_NAME_TEMPLATE = os.environ.get('ORG_TABLE_NAME_TEMPLATE') or (_ for _ in ()).throw(KeyError("Environment variable 'ORG_TABLE_NAME_TEMPLATE' not found"))
STRIPE_API_KEY = os.environ.get('STRIPE_API_KEY') or (_ for _ in ()).throw(KeyError("Environment variable 'STRIPE_API_KEY' not found"))

def _resolve_discount(code: str | None, account_id: str) -> dict:
    """
    Turn a code from the URL into Stripe Checkout discount params.

    Stripe does not allow `discounts` and `allow_promotion_codes` together, so:
    - a valid code is pre-applied (and the customer can't swap it inside Stripe),
    - otherwise the customer gets the normal promo code box.
    The code is matched as a customer-facing promotion code first (e.g. "SUMMER20"),
    then as a raw coupon ID for older callers that pass those.
    """
    code = (code or "").strip()
    if not code:
        return {"allow_promotion_codes": True}

    try:
        promos = stripe.PromotionCode.list(code=code, active=True, limit=1, stripe_account=account_id)
        if promos.data:
            return {"discounts": [{"promotion_code": promos.data[0].id}]}
    except Exception as e:
        logger.warning("Promotion code lookup failed for %s: %s", code, str(e))

    try:
        coupon = stripe.Coupon.retrieve(code, stripe_account=account_id)
        if coupon and coupon.get("valid"):
            return {"discounts": [{"coupon": coupon.id}]}
    except Exception as e:
        logger.info("No coupon matched %s: %s", code, str(e))

    logger.info("Discount code %s not found or inactive, falling back to promo code entry", code)
    return {"allow_promotion_codes": True}


def _items_not_sold_alone(table, line_items, organisation_slug: str) -> list[str]:
    """
    Names of the items in the basket that can't be bought on their own: they're only sold as part
    of a bundle (not_purchaseable), or no longer exist. Bundles are checked by Stripe's price.
    """
    refused = []
    for line in line_items:
        if str(line.entity_type).upper() != "ITEM":
            continue
        sort_key = f"EVENT#{line.event_ksuid}" if line.event_ksuid else f"ORG#{organisation_slug}"
        stored = table.get_item(Key={"PK": f"ITEM#{line.ksuid}", "SK": sort_key}).get("Item")
        if not stored or stored.get("not_purchaseable") is True:
            refused.append(line.name or line.ksuid)
    return refused

def _bundle_includes(table, event_ksuid: str, line_metadata: dict) -> list[str]:
    """
    The item ids a bought pass includes, for its ticket. Read from the stored bundle: they no longer go in
    the line item's Stripe metadata, where a big pass passed the 500-character limit. Sessions started
    before that change still carry them in metadata, so that's used when present.
    """
    if line_metadata.get("includes") is not None:
        return json.loads(line_metadata.get("includes") or "[]")
    if str(line_metadata.get("entity_type", "")).upper() != "BUNDLE":
        return []
    stored = table.get_item(Key={"PK": f"BUNDLE#{line_metadata.get('ksuid')}", "SK": f"EVENT#{event_ksuid}"}).get("Item")
    if not stored:
        logger.warning("Bundle %s from a completed checkout isn't stored: its ticket lists no included items.", line_metadata.get("ksuid"))
        return []
    return list(stored.get("includes") or [])


def _checkout_failure(error: Exception) -> str:
    """
    What the buyer is told when Stripe won't create the checkout session. Nothing has been charged and the
    place is released. Stripe's own message is technical (and logged), so known problems get a plain
    reason. Stripe's request id is added: the organiser can find it in their Stripe dashboard's logs.
    """
    code = getattr(error, "code", None)
    param = getattr(error, "param", None) or ""
    if code == "resource_missing" and "price" in param:
        reason = "One of the tickets isn't set up for payment in the organiser's Stripe account yet."
    elif code == "resource_missing":
        reason = "Something in this order isn't set up in the organiser's Stripe account."
    elif code in ("account_invalid", "platform_account_required") or "account" in param:
        reason = "The organiser's Stripe account can't take payments right now."
    elif isinstance(error, stripe.error.StripeError) and not isinstance(error, stripe.error.InvalidRequestError):
        reason = "Stripe didn't respond as expected."
    else:
        reason = "Stripe refused to start the payment."
    message = f"We couldn't start the payment: {reason} You haven't been charged. Please try again, or contact the organiser if it keeps happening."
    request_id = getattr(error, "request_id", None)
    return f"{message} (Reference: {request_id})" if request_id else message


def start(validated_request: CreateCheckoutRequest, organisation_slug: str, actor: str):
    logger.info("Starting checkout process for organisation: %s", organisation_slug)

    # Check that it is a ticket that is being bought for (only support tickets rn)
    # What event is the ticket being bought for?
    # Try to add one to reserved on the event in db with condition expression that sold+reserved < capacity
    # If that works, create the stripe checkout
    # If it doesn't work, return error that tickets are sold out

    TABLE_NAME = ORG_TABLE_NAME_TEMPLATE.replace("org_name",organisation_slug)
    table = db.Table(TABLE_NAME)

    current_time = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    logger.info(f"Current Time: {current_time}")

    if not validated_request.checkout or len(validated_request.checkout) == 0:
        return make_response(400, {"message": "No checkout request provided."})
    
    checkout: CheckoutObjectPublic = validated_request.checkout[0]
    ignored_checkouts = validated_request.checkout[1:] if len(validated_request.checkout) > 1 else []

    line_items = checkout.line_items or []
    if len(line_items) == 0:
        return make_response(400, {
            "message": "Checkout has no line_items.",
            "checkout": checkout.model_dump_json(),
            "ignored_checkouts": [c.model_dump_json() for c in ignored_checkouts]
        })
    
    event_ksuids = list(set(item.event_ksuid for item in line_items if hasattr(item, 'event_ksuid')))

    if len(event_ksuids) != 1:
        return make_response(400, {
                "message": "All line items must be for the same event (checkout is currently only supported for one event at a time).",
                "checkout": checkout.model_dump_json(), 
                "ignored_checkouts": [c.model_dump_json() for c in ignored_checkouts] })
    
    event_ksuid = event_ksuids[0]
    
    for item in line_items:
        if item.quantity and item.quantity > 1:
            return make_response(400, {
                "message": "Only quantity of 1 per line item is currently supported.",
                "checkout": checkout.model_dump_json(),
                "ignored_checkouts": [c.model_dump_json() for c in ignored_checkouts]
            })
        
    not_sold_alone = _items_not_sold_alone(table, line_items, organisation_slug)
    if not_sold_alone:
        return make_response(400, {
            "message": f"These can only be bought as part of a pass: {', '.join(not_sold_alone)}.",
            "items": not_sold_alone,
        })

    collect_customer_on_stripe = bool(checkout.collect_customer_on_stripe)

    if not collect_customer_on_stripe and not checkout.name and not checkout.email:
        return make_response(400, {
            "message": "Customer information must be provided if not collecting on Stripe. Set collect_customer_on_stripe to true or provide name and email.",
            "checkout": checkout.model_dump_json(),
            "ignored_checkouts": [c.model_dump_json() for c in ignored_checkouts]
        })

    try:
        # Organisation items (no event) have no event capacity to reserve.
        result = _event_capacity_mutation(
            table, 
            organisation_slug=organisation_slug, 
            event_ksuid=event_ksuid, 
            reserved_delta=1, 
            remaining_capacity_delta=-1, 
            current_time=current_time, 
            require_remaining_at_least=1,
            require_hosted=True
        ) if event_ksuid else None

        logger.info(f"Event capacity mutation result: {result}")

        if result and result.failed:
            f = result.failures[0]
            if _is_external_event(f.old_item):
                return make_response(409, {"message": "Tickets for this event are not sold here."})
            if f.inferred == "remaining_capacity_insufficient":
                return make_response(409, {"message": "Event is at capacity."})
            if f.inferred == "version_conflict":
                return make_response(409, {"message": "Version conflict."})
            if f.code == "throttled":
                return make_response(503, {"message": "Database throttled, retry."})
            return make_response(409, {
                "message": "Reservation failed.",
                "reason": f.code,
                "dynamodb_code": f.dynamodb_code,
                "detail": f.message,
            })

    except ValidationError as e:
        logger.error("Validation error: %s", str(e))
        logger.error(traceback.format_exc())
        return make_response(400, {
            "message": "Invalid request",
            "error": str(e)
        })
    except ValueError as e:
        return make_response(400, {
            "message": "Invalid request",
            "error": str(e)
        })
    except Exception as e:
        logger.error("Reservation transaction failed: %s", str(e))
        logger.error("Unexpected error: %s", str(e))
        logger.error(traceback.format_exc())
        return make_response(500, {
            "message": "Something went wrong.", 
            "error": str(e)})
    
    try:
        stripe.api_key = STRIPE_API_KEY

        organisation: OrganisationModel = get_organisation_settings(organisation_slug, db, OrganisationModel, ORG_TABLE_NAME_TEMPLATE)
        account_id = organisation.account_id

        stripe_customer_fields = {}
        extra_metadata = {}
        if collect_customer_on_stripe:
            stripe_customer_fields = {
                "phone_number_collection": {"enabled": True},
                "custom_fields": [
                    {
                        "key": "full_name",
                        "type": "text",
                        "label": {"type": "custom", "custom": "Full Name"}
                    }
                ]
            }
        else:
            stripe_customer_fields = { "customer_email": checkout.email }
            extra_metadata = {
                "customer_name": checkout.name,
                "customer_email": checkout.email
            }

        payment_intent_data = {
            "application_fee_amount": checkout.application_fee_amount if checkout.application_fee_amount else 0
        }
        if checkout.email:
            # Ask Stripe to send its own payment receipt to the checkout email when available.
            payment_intent_data["receipt_email"] = checkout.email

        stripe_line_items = [
            {
                "quantity": item.quantity or 1,
                "price": item.price_id,
                # No "includes": a big pass's item ids passed Stripe's 500-character limit for a metadata
                # value and the session was refused. completed() reads them from the stored bundle instead.
                "metadata": {
                    "ksuid": item.ksuid,
                    "entity_type": item.entity_type,
                    "name": item.name,
                }
            } for item in line_items
        ]

        expires_at = int(time.time()) + 30 * 60  # 30 minutes 

        session_params = dict(
            mode="payment",
            payment_method_types=["card"],
            line_items=stripe_line_items,
            payment_intent_data=payment_intent_data,
            success_url=checkout.success_url,
            cancel_url=checkout.cancel_url,
            expires_at=expires_at,
            stripe_account = account_id,
            metadata={"organisation": organisation_slug, **({"event_ksuid": event_ksuid} if event_ksuid else {}), **extra_metadata},
            **stripe_customer_fields
        )
        discount_params = _resolve_discount(checkout.coupon_code, account_id)

        try:
            session = stripe.checkout.Session.create(**session_params, **discount_params)
        except stripe.InvalidRequestError as e:
            if "discounts" not in discount_params:
                raise
            # The code exists but Stripe won't apply it to this order (e.g. below its
            # minimum spend, or limited to first-time customers). Don't fail the
            # checkout, let the customer continue with the promo code box instead.
            logger.info("Discount %s rejected by Stripe, retrying without it: %s", checkout.coupon_code, str(e))
            session = stripe.checkout.Session.create(**session_params, allow_promotion_codes=True)

        return make_response(201, {
            "message": "Checkout session created successfully.",
            "checkout": {
                "stripe_session_id": session.get("id"),
                "stripe_checkout_url": session.get("url"),
                "expires_at": expires_at,
            },
            "ignored_checkouts": ignored_checkouts if ignored_checkouts else None
        })
    
    except Exception as e:
        failure = _checkout_failure(e)
        logger.error("Stripe checkout session creation failed: %s", str(e))
        logger.error(traceback.format_exc())

        try:
            if event_ksuid:
                _event_capacity_mutation(
                    table, 
                    organisation_slug=organisation_slug, 
                    event_ksuid=event_ksuid, 
                    reserved_delta=-1, 
                    remaining_capacity_delta=1, 
                    current_time=current_time
                )
        except Exception as rb_e:
            logger.error("Rollback failed (reserved may be stranded): %s", str(rb_e))
            logger.error(traceback.format_exc())

        return make_response(500, {
            "message": failure,
            "error": str(e),
            "note": "Reservation rollback was attempted.",
            "ignored_checkouts": ignored_checkouts if ignored_checkouts else None
        })
    
def unreserve(stripe_event: dict):
    logger.info("Unreserving tickets for expired checkout session.")
    
    detail = stripe_event.get("detail", {})
    data_obj = detail.get("data", {}).get("object", {})
    
    metadata = data_obj.get("metadata", {}) or {}
    organisation_slug = metadata.get("organisation")
    event_ksuid = metadata.get("event_ksuid")

    if organisation_slug and not event_ksuid:
        logger.info("Expired checkout had no event (an organisation item), so nothing was reserved.")
        return make_response(200, {"message": "Nothing to unreserve."})

    if not organisation_slug or not event_ksuid:
        logger.warning("Missing metadata for unreserve. Can't map session to an event.")
        return make_response(400, {
            "message": "Missing metadata to unreserve reservation.",
            "required": ["metadata.organisation", "metadata.event_ksuid"],
        })
    
    TABLE_NAME = ORG_TABLE_NAME_TEMPLATE.replace("org_name",organisation_slug)
    table = db.Table(TABLE_NAME)

    current_time = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    logger.info(f"Current Time: {current_time}")

    try:
        result = _event_capacity_mutation(
            table,
            organisation_slug=organisation_slug,
            event_ksuid=event_ksuid, 
            reserved_delta=-1, 
            remaining_capacity_delta=1, 
            current_time=current_time 
        ) 
        if result.failed: 
            f = result.failures[0]
            if f.inferred == "remaining_capacity_insufficient":
                return make_response(409, {"message": "Event is at capacity."})
            if f.inferred == "version_conflict":
                return make_response(409, {"message": "Version conflict."})
            if f.code == "throttled":
                return make_response(503, {"message": "Database throttled, retry."})
            return make_response(409, {
                "message": "Reservation failed.",
                "reason": f.code,
                "dynamodb_code": f.dynamodb_code,
                "detail": f.message,
            })
        
        logger.info("Successfully unreserved tickets for event %s.", event_ksuid)
        return make_response(200, {
            "message": "Successfully unreserved tickets.",
            "event_ksuid": event_ksuid
        }) 
    except Exception as e:
        logger.error("Error during unreservation: %s", str(e))
        logger.error(traceback.format_exc())
        return make_response(500, {
            "message": "Error during unreservation.",
            "error": str(e),
            "event_ksuid": event_ksuid
        })
    
def completed(stripe_event: dict):
    logger.info("Handling completed checkout session.")

    # What event was the ticket sold for?
    # Mutate the reserve (-1) and number_sold (+1) on the event. Remaining capacity does not need to be changed.
    # Put an EventBridge event out to say a ticket has been sold including some details about it.
    # Done

    try:
        detail = stripe_event.get("detail", {})
        data_obj = detail.get("data", {}).get("object", {})

        session_id = data_obj.get("id")

        try:
            stripe.api_key = STRIPE_API_KEY
            stripe_checkout = stripe.checkout.Session.retrieve(session_id, expand=["line_items", "payment_intent"], stripe_account = detail.get("account"),)
            logger.info("Retrieved Stripe checkout session: %s", stripe_checkout)
        except (stripe.error.InvalidRequestError, stripe.error.APIConnectionError) as e:
            logger.error("Failed to retrieve Stripe checkout session: %s", str(e))
            logger.error(traceback.format_exc())
            return make_response(500, {
                "message": "Internal Server Error: Failed to retrieve Stripe checkout session.",
                "error": str(e)
            })

        metadata = stripe_checkout.get("metadata", {})
        organisation_slug = metadata.get("organisation")
        event_ksuid = metadata.get("event_ksuid")
        
        #! Catch an error where metadat is missing
        logger.info(f"Organisation: {organisation_slug}, Event KSUID: {event_ksuid}")

        # Organisation items (no event): no event to count the sale against, and the fulfilment queue only makes
        # event tickets, so the sale is only recorded in Stripe for now.
        if not event_ksuid:
            logger.info("Completed checkout %s had no event (an organisation item); no ticket to create.", session_id)
            return make_response(200, {"message": "Checkout session completed successfully."})

        TABLE_NAME = ORG_TABLE_NAME_TEMPLATE.replace("org_name",organisation_slug)
        table = db.Table(TABLE_NAME)

        current_time = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
        logger.info(f"Current Time: {current_time}")

        result = _event_capacity_mutation(
            table,
            organisation_slug=organisation_slug,
            event_ksuid=event_ksuid, 
            reserved_delta=-1, 
            remaining_capacity_delta=0, 
            current_time=current_time,
            number_sold_delta=1
        )

        line_items = [
            {
                "ksuid": it.get("metadata", {}).get("ksuid"),
                "entity_type":  it.get("metadata", {}).get("entity_type"),
                "name":  it.get("metadata", {}).get("name"),
                "includes": _bundle_includes(table, event_ksuid, it.get("metadata", {})),
            } for it in stripe_checkout.get("line_items", {}).get("data", [])
        ]

        name_on_ticket = stripe_checkout.get("custom_fields", [{}])[0].get("text", {}).get("value") if stripe_checkout.get("custom_fields") else metadata.get("customer_name")

        data = {
            "session_id": session_id,
            "payment_provider": "stripe",
            "payment_reference": stripe_checkout.get("payment_intent", {}).get("id"),
            "event_ksuid": event_ksuid,
            "line_items": line_items,
            "customer_email": stripe_checkout.get("customer_email") or stripe_checkout.get("customer_details", {}).get("email"),
            "name_on_ticket":  name_on_ticket,
            "source_sale_type": "checkout"
        }

        meta =  {
            "idempotency_key": f"checkout:{session_id}",
            "occurred_at": current_time,
        }

        # Put an EventBridge event out to say a ticket has been sold
        trigger_eventbridge_event(eventbridge, 
                            source="dance-engine.core" if not STAGE_NAME == "preview" else "dance-engine.core.preview", 
                            resource_type=EventType.checkout,
                            action=Action.completed,
                            organisation=organisation_slug,
                            resource_id=session_id,
                            data=data,
                            meta=meta)

        return make_response(200, {"message": "Checkout session completed successfully."})

    except Exception as e:
        logger.error("Error handling completed checkout session: %s", str(e))
        logger.error(traceback.format_exc())
        return make_response(500, {"message": "Internal server error.", "error": str(e)})

def lambda_handler(event, context):
    try:
        logger.info("Received event: %s", json.dumps(event, indent=2, cls=DecimalEncoder))
        parsed_event = parse_event(event)
        http_method  = event['requestContext']["http"]["method"]

        organisationSlug = event.get("pathParameters", {}).get("organisation")
        is_public        = event.get("rawPath", "").startswith("/public")
        actor            = event.get("requestContext", {}).get("accountId", "unknown")

        # POST /{organisation}/checkout/start
        if http_method == "POST":
            validated_request = CreateCheckoutRequest(**parsed_event)
            return start(validated_request, organisationSlug, actor)
        else:
            return make_response(405, {"message": "Method not implemented."})
    except ValueError as e:
        logger.error("Validation error: %s", str(e))
        logger.error(traceback.format_exc())
        return make_response(400,{"message": "Validation error.", "error": str(e)})
    except Exception as e:
        logger.error("Unexpected error: %s", str(e))
        logger.error(traceback.format_exc())
        return make_response(500, {"message": "Internal server error.", "error": str(e)})
    
def eventbridge_handler(event, context):
    logger.info("Received EventBridge event: %s", json.dumps(event, indent=2, cls=DecimalEncoder))

    type = event.get("detail-type", {})

    if type == "checkout.session.expired":
        logger.info("Handling checkout.session.expired event.")
        return unreserve(event)
    elif type == "checkout.session.completed":
        logger.info("Received checkout.session.completed event.") 
        return completed(event)
    else:
        logger.warning(f"Received event type I can not currently process: {type}")
        return make_response(400, {"message": f"Unhandled event type: {type}"})
