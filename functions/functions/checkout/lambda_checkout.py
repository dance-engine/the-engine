## python libraries
import hashlib
import secrets
import os
import json
import re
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
from _pydantic.models.checkout_models import CreateCheckoutRequest, ExpireCheckoutRequest, CheckoutObjectPublic, LineItemObjectPublic, LegacyCreateCheckoutRequest
from _pydantic.models.models_extended import EventModel, OrganisationModel
from functions.checkout.capacity import event_capacity_mutation as _event_capacity_mutation, is_external_event as _is_external_event
from functions.checkout.order import build_order, build_stripe_line_items, OrderValidationError, OrderNotFoundError, OrderConflictError
from _pydantic.EventBridge import trigger_eventbridge_event, EventType, Action # pydantic layer
from functions.checkout import legacy_checkout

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

# The checkout this file handles, by the date its request format was fixed. Requests sent without it, and Stripe
# sessions whose metadata has none, are the older checkout: legacy_checkout.py.
CHECKOUT_VERSION = "2026-12-18"

def _theme_colour(theme: dict, field: str) -> str | None:
    colour = theme.get(field)
    if field == "colour_card" and not colour and (theme.get("palette_version") or 0) < 2:
        colour = theme.get("colour_surface_light")
    if not isinstance(colour, str):
        return None
    colour = colour.strip().removeprefix("#")
    if re.fullmatch(r"[0-9a-fA-F]{3}", colour):
        colour = "".join(c * 2 for c in colour)
    return f"#{colour}" if re.fullmatch(r"[0-9a-fA-F]{6}", colour) else None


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

    TABLE_NAME = ORG_TABLE_NAME_TEMPLATE.replace("org_name",organisation_slug)
    table = db.Table(TABLE_NAME)

    current_time = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    logger.info(f"Current Time: {current_time}")

    try:
        order = build_order(table, organisation_slug, validated_request)
    except OrderNotFoundError as e:
        return make_response(404, {"message": str(e)})
    except OrderConflictError as e:
        return make_response(409, {"message": str(e)})
    except OrderValidationError as e:
        return make_response(400, {"message": str(e)})

    ticket_count = len(order.tickets)

    try:
        # A shop order (organisation items, no event) has no event capacity to reserve.
        result = _event_capacity_mutation(
            table, 
            organisation_slug=organisation_slug, 
            event_ksuid=order.event_ksuid, 
            reserved_delta=ticket_count, 
            remaining_capacity_delta=-ticket_count, 
            current_time=current_time, 
            require_remaining_at_least=ticket_count,
            require_hosted=True
        ) if order.event_ksuid else None

        logger.info(f"Event capacity mutation result: {result}")

        if result and result.failed:
            f = result.failures[0]
            if _is_external_event(f.old_item):
                return make_response(409, {"message": "Tickets for this event are not sold here."})
            if f.inferred == "remaining_capacity_insufficient":
                return make_response(409, {"message": f"There is not enough capacity to reserve {ticket_count} ticket(s) or the event is at capacity."})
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

        stripe_customer_fields = { "customer_email": order.buyer_email }
        extra_metadata = {
            "customer_name":  order.buyer_name,
            "customer_email": order.buyer_email
        }
        if order.buyer_phone:
            extra_metadata["buyer_phone"] = order.buyer_phone
        if ticket_count == 1:
            extra_metadata["ticket_name"] = order.tickets[0].holder.name
            extra_metadata["ticket_email"] = order.tickets[0].holder.email

        payment_intent_data = {
            "application_fee_amount": validated_request.application_fee_amount if validated_request.application_fee_amount else 0,
            # Stripe emails the buyer a payment receipt whatever the organiser's Stripe settings: for a shop order,
            # or tickets bought only for other people, it's the buyer's only confirmation.
            "receipt_email": order.buyer_email,
        }

        stripe_line_items = build_stripe_line_items(order)

        expires_at = int(time.time()) + 35 * 60

        session_params = dict(
            mode="payment",
            payment_method_types=["card"],
            line_items=stripe_line_items,
            payment_intent_data=payment_intent_data,
            expires_at=expires_at,
            stripe_account = account_id,
            metadata={"organisation": organisation_slug, "checkout_version": CHECKOUT_VERSION, **({"event_ksuid": order.event_ksuid, "ticket_count": str(ticket_count)} if order.event_ksuid else {}), **extra_metadata},
            **stripe_customer_fields
        )
        event_theme = order.event.get("theme") or {}
        org_theme = {}
        if event_theme.get("inherit_organisation_theme", True) and organisation.theme:
            org_theme = organisation.theme.model_dump()

        branding = {}
        for setting, field in (("background_color", "colour_card"), ("button_color", "colour_primary")):
            colour = _theme_colour(event_theme, field) or _theme_colour(org_theme, field)
            if colour:
                branding[setting] = colour
        if branding:
            session_params["branding_settings"] = branding

        hosted_secret = None
        if validated_request.embedded:
            session_params["ui_mode"] = "embedded"
            session_params["return_url"] = (
                f"{validated_request.success_url}"
                f"{'&' if '?' in validated_request.success_url else '?'}session_id={{CHECKOUT_SESSION_ID}}"
            )
        else:
            session_params["success_url"] = validated_request.success_url
            session_params["cancel_url"] = validated_request.cancel_url
            if order.event_ksuid:
                # Hosted sessions have no Stripe client secret. Keep only a digest in Stripe.
                hosted_secret = secrets.token_urlsafe(32)
                session_params["metadata"]["cancel_digest"] = hashlib.sha256(hosted_secret.encode()).hexdigest()
        discount_params = _resolve_discount(validated_request.coupon_code, account_id)

        try:
            session = stripe.checkout.Session.create(**session_params, **discount_params)
        except stripe.InvalidRequestError as e:
            if "discounts" not in discount_params:
                raise
            # The code exists but Stripe won't apply it to this order (e.g. below its
            # minimum spend, or limited to first-time customers). Don't fail the
            # checkout, let the customer continue with the promo code box instead.
            logger.info("Discount %s rejected by Stripe, retrying without it: %s", validated_request.coupon_code, str(e))
            session = stripe.checkout.Session.create(**session_params, allow_promotion_codes=True)

        return make_response(201, {
            "message": "Checkout session created successfully.",
            "checkout": {
                "stripe_session_id": session.get("id"),
                "stripe_checkout_url": session.get("url"),
                "stripe_client_secret": session.get("client_secret"),
                **({"hosted_cancel_secret": hosted_secret} if hosted_secret else {}),
                "expires_at": expires_at,
            },
        })
    
    except Exception as e:
        failure = _checkout_failure(e)
        logger.error("Stripe checkout session creation failed: %s", str(e))
        logger.error(traceback.format_exc())

        try:
            if order.event_ksuid:
                _event_capacity_mutation(
                    table, 
                    organisation_slug=organisation_slug, 
                    event_ksuid=order.event_ksuid, 
                    reserved_delta=-ticket_count, 
                    remaining_capacity_delta=ticket_count, 
                    current_time=current_time
                )
        except Exception as rb_e:
            logger.error("Rollback failed (reserved may be stranded): %s", str(rb_e))
            logger.error(traceback.format_exc())

        return make_response(500, {
            "message": failure,
            "error": str(e),
            "note": "Reservation rollback was attempted.",
        })
    
def unreserve(stripe_event: dict):
    logger.info("Unreserving tickets for expired checkout session.")
    
    detail = stripe_event.get("detail", {})
    data_obj = detail.get("data", {}).get("object", {})
    
    metadata = data_obj.get("metadata", {}) or {}
    organisation_slug = metadata.get("organisation")
    event_ksuid = metadata.get("event_ksuid")

    ticket_count = int(metadata.get("ticket_count", "1"))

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
            reserved_delta=-ticket_count, 
            remaining_capacity_delta=ticket_count, 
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

        ticket_count = int(metadata.get("ticket_count", "1"))
        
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
            reserved_delta=-ticket_count, 
            remaining_capacity_delta=0, 
            current_time=current_time,
            number_sold_delta=ticket_count
        )

        # The buyer is per session: the checkout form's details, put in the session metadata by start().
        customer_details = stripe_checkout.get("customer_details", {}) or {}
        buyer_name = metadata.get("customer_name") or customer_details.get("name")
        buyer_email = (
            metadata.get("customer_email")
            or stripe_checkout.get("customer_email")
            or customer_details.get("email")
        )
        buyer_phone = metadata.get("buyer_phone") or customer_details.get("phone")

        # The expanded line_items hold the first 10 lines only; a bigger order is paged in.
        stripe_line_items = stripe_checkout.get("line_items") or {}
        if stripe_line_items.get("has_more"):
            line_items = list(
                stripe.checkout.Session.list_line_items(
                    session_id,
                    limit=100,
                    stripe_account=detail.get("account")
                ).auto_paging_iter()
            )
        else:
            line_items = stripe_line_items.get("data", [])

        # Each line carries its ticket's id and holder (build_stripe_line_items): group them into tickets.
        tickets = {}
        for item in line_items:
            item_metadata = item.get("metadata", {}) or {}
            tickets.setdefault(item_metadata.get("ticket_id"), []).append(item_metadata)

        for ticket_id, products in tickets.items():
            holder_name = products[0].get("holder_name")
            holder_email = products[0].get("holder_email")

            ticket_line_items = [
                {
                    "ksuid": product.get("ksuid"),
                    "entity_type": product.get("entity_type"),
                    "name": product.get("name"),
                    "includes": _bundle_includes(table, event_ksuid, product),
                } for product in products
            ]

            data = {
                "session_id": session_id,
                "ticket_id": ticket_id,
                "payment_provider": "stripe",
                "payment_reference": stripe_checkout.get("payment_intent", {}).get("id"),
                "event_ksuid": event_ksuid,
                "line_items": ticket_line_items,
                "customer_email": holder_email,
                "name_on_ticket":  holder_name,
                "buyer_name": buyer_name,
                "buyer_email": buyer_email,
                "buyer_phone": buyer_phone,
                # The name the ePOS uses and ticket creation reads. The customer record it goes on is the ticket
                # holder's, so only on the tickets the buyer holds themselves.
                "customer_phone": buyer_phone if (holder_email or "").strip().lower() == (buyer_email or "").strip().lower() else None,
                "source_sale_type": "checkout"
            }

            meta =  {
                "idempotency_key": f"checkout:{session_id}:{ticket_id}",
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
                                meta=meta,
                                log_payload=False)

        return make_response(200, {"message": "Checkout session completed successfully."})

    except Exception as e:
        logger.error("Error handling completed checkout session: %s", str(e))
        logger.error(traceback.format_exc())
        return make_response(500, {"message": "Internal server error.", "error": str(e)})

def expire(validated_request: ExpireCheckoutRequest, organisation_slug: str, actor: str):
    stripe.api_key = STRIPE_API_KEY

    organisation: OrganisationModel = get_organisation_settings(organisation_slug, db, OrganisationModel, ORG_TABLE_NAME_TEMPLATE)
    account_id = organisation.account_id

    session_id = validated_request.stripe_session_id

    if not account_id or not session_id or not validated_request.stripe_client_secret:
        return make_response(400, {"message": "Invalid checkout session."})

    session = stripe.checkout.Session.retrieve(session_id, stripe_account=account_id)
    if (session.get("metadata") or {}).get("organisation") != organisation_slug:
        return make_response(404, {"message": "Checkout session not found."})
    if session.get("status") == "complete":
        return make_response(409, {"message": "Checkout already completed."})
    if session.get("status") != "expired":
        secret = validated_request.stripe_client_secret
        if session.get("client_secret"):
            authorised = session["client_secret"] == secret
        else:
            digest = session["metadata"].get("cancel_digest", "")
            authorised = secrets.compare_digest(digest, hashlib.sha256(secret.encode()).hexdigest())
        if not authorised:
            return make_response(403, {"message": "Invalid checkout session."})
        stripe.checkout.Session.expire(session_id, stripe_account=account_id)

    # Stripe's checkout.session.expired event handles the reservation.
    return make_response(200, {"message": "Checkout expired."})


def lambda_handler(event, context):
    try:
        logger.info("Received checkout request.")
        parsed_event = parse_event(event)
        http_method  = event['requestContext']["http"]["method"]

        organisationSlug = event.get("pathParameters", {}).get("organisation")
        is_public        = event.get("rawPath", "").startswith("/public")
        actor            = event.get("requestContext", {}).get("accountId", "unknown")

        # POST /{organisation}/checkout/start
        if http_method == "POST":
            if event.get("rawPath", "").endswith("start"):
                checkout_version = parsed_event.get("checkout_version")
                if checkout_version == CHECKOUT_VERSION:
                    validated_request = CreateCheckoutRequest(**parsed_event)
                    return start(validated_request, organisationSlug, actor)
                if checkout_version is not None:
                    return make_response(400, {"message": f"Unsupported checkout_version: {checkout_version}."})
                validated_request = LegacyCreateCheckoutRequest(**parsed_event)
                return legacy_checkout.start(validated_request, organisationSlug, actor)
            elif event.get("rawPath", "").endswith("expire"):
                validated_request = ExpireCheckoutRequest(**parsed_event)
                return expire(validated_request, organisationSlug, actor)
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
        # The session's metadata is in the event: the version start() put there picks the code that fulfils it.
        metadata = event.get("detail", {}).get("data", {}).get("object", {}).get("metadata") or {}
        if metadata.get("checkout_version") == CHECKOUT_VERSION:
            return completed(event)
        logger.info("Completed session has no checkout_version %s: fulfilling it as a legacy checkout.", CHECKOUT_VERSION)
        return legacy_checkout.completed(event)
    else:
        logger.warning(f"Received event type I can not currently process: {type}")
        return make_response(400, {"message": f"Unhandled event type: {type}"})
