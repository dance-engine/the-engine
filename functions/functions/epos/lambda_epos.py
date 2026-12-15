## python libraries
import os
import io
import json
import time
import math
import base64
import boto3 # not a python library but is included in lambda without need to install it
import logging
import traceback
import sys
from datetime import datetime, timezone

## installed packages
from pydantic import ValidationError # layer: pydantic
import stripe # layer: stripe

## custom scripts
sys.path.append(os.path.dirname(__file__))
from _shared.parser import parse_event
from _shared.DecimalEncoder import DecimalEncoder
from _shared.helpers import make_response, get_organisation_settings
from _pydantic.models.epos_models import EposQuoteRequest, StartEposSaleRequest, RegisterReaderRequest, EposSimulateRequest, SetReaderScreenRequest, CollectCustomerDetailsRequest
from _pydantic.models.models_extended import OrganisationModel
from _pydantic.EventBridge import trigger_eventbridge_event, EventType, Action # pydantic layer
from functions.checkout.capacity import event_capacity_mutation, is_external_event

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

# Outside prod, sell every organisation's tickets through one test Stripe account (the demo org's):
# organisations' own accounts are live and the test key can't use them. Never honoured in prod.
STRIPE_ACCOUNT_OVERRIDE = "" if STAGE_NAME == "prod" else (os.environ.get('EPOS_STRIPE_ACCOUNT_OVERRIDE') or "").strip()

## EPOS constants
# Marks the PaymentIntents (and tills/locations) this lambda made, so the Stripe EventBridge rule only sends us ours.
EPOS_SOURCE = "dance-engine-epos"
CURRENCY = "gbp"
# Stripe's smallest GBP card payment.
MINIMUM_CHARGE = 30
# Same platform fee as online checkout (see apps/clients/solo/app/api/stripe/checkout_session/route.ts).
FEE_PERCENT = 0.015
FEE_FIXED = 15
FEE_EXEMPT_ACCOUNTS = {"acct_1RnpiyD1ZofqWwLa"}
# Roles on an organisation that may sell on, pair and release tills.
EPOS_ROLES = {"epos", "superadmin", "*"}
# Stripe metadata values are capped at 500 characters.
METADATA_VALUE_LIMIT = 500
# Idle screen on the tills (WisePOS E: 720x1280 PNG, at most 2 MB).
SPLASHSCREEN_CONFIGURATION_NAME = "Dance Engine EPOS"
SPLASHSCREEN_MAX_BYTES = 2 * 1024 * 1024
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
# Test card numbers for simulated tills.
# Line types: an event's items and bundles (they make a ticket), or an organisation item that is
# sold on its own, such as a class pass or a t-shirt (recorded in Stripe only, like online sales).
EVENT_LINE_TYPES = {"ITEM", "BUNDLE"}
ORG_ITEM = "ORG_ITEM"
SELLABLE_ITEM_STATUSES = {"live"}

SIMULATED_CARDS = {"approve": "4242424242424242", "decline": "4000000000000002"}


class EposError(Exception):
    """A problem to report to the till as is."""
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')


def _table(organisation_slug: str):
    return db.Table(ORG_TABLE_NAME_TEMPLATE.replace("org_name", organisation_slug))


#######################
# Permissions
#######################

def _organisations_from_authorizer(event) -> dict:
    organisations = (event.get("requestContext", {}).get("authorizer", {}).get("lambda", {}) or {}).get("organisations") or {}
    if isinstance(organisations, str):
        try:
            organisations = json.loads(organisations)
        except ValueError:
            return {}
    return organisations if isinstance(organisations, dict) else {}


def can_use_epos(event, organisation_slug: str) -> bool:
    """
    The authoriser lets in anyone with any role on the organisation. Taking money needs more,
    so check for the epos role (or superadmin) here.
    """
    organisations = _organisations_from_authorizer(event)
    wildcard = organisations.get("*")
    # Matches isSuperAdmin in apps/core: a "*" organisation with no roles listed is a super admin.
    if "*" in organisations and not wildcard:
        return True
    roles = set(organisations.get(organisation_slug) or []) | set(wildcard or [])
    return bool(roles & EPOS_ROLES)


def _actor(event) -> str:
    authorizer = event.get("requestContext", {}).get("authorizer", {}) or {}
    return (authorizer.get("lambda") or {}).get("user_id") or authorizer.get("principalId") or "unknown"


#######################
# Stripe account
#######################

def _account_id(organisation_slug: str) -> str:
    stripe.api_key = STRIPE_API_KEY
    if STRIPE_ACCOUNT_OVERRIDE:
        return STRIPE_ACCOUNT_OVERRIDE
    organisation: OrganisationModel = get_organisation_settings(organisation_slug, db, OrganisationModel, ORG_TABLE_NAME_TEMPLATE)
    if not organisation.account_id:
        raise EposError(409, "This organisation is not connected to Stripe yet.")
    return organisation.account_id


def _stripe_message(e: Exception, fallback: str) -> str:
    return getattr(e, "user_message", None) or str(getattr(e, "_message", "") or "") or fallback


#######################
# Pricing
#######################

def _has_student_price(entity: dict) -> bool:
    """Same rule as hasStudentPricing in packages/ui/src/event/lib/eventPricing.ts."""
    price = entity.get("secondary_price")
    name = (entity.get("secondary_price_name") or "").strip().lower()
    return price is not None and price >= 0 and name == "student"


def _line_type(entity_type: str) -> str:
    kind = (entity_type or "").strip().upper()
    if kind not in EVENT_LINE_TYPES and kind != ORG_ITEM:
        raise EposError(400, f"Unknown line item type {entity_type}.")
    return kind


def _load_entity(table, entity_type: str, ksuid: str, event_ksuid: str | None, organisation_slug: str | None = None) -> dict | None:
    kind = _line_type(entity_type)
    if kind == ORG_ITEM:
        # Organisation items live under the organisation, not an event (see ItemModel.SK).
        key = {"PK": f"ITEM#{ksuid}", "SK": f"ORG#{organisation_slug}"}
    else:
        if not event_ksuid:
            raise EposError(400, "Choose the event these tickets are for.")
        key = {"PK": f"{kind}#{ksuid}", "SK": f"EVENT#{event_ksuid}"}
    item = table.get_item(Key=key).get("Item")
    if item is not None:
        item["entity_type"] = kind
    return item


def has_ticket(lines) -> bool:
    """A sale with any of an event's items or bundles makes a ticket; one of only organisation items doesn't."""
    return any(_line_type(line["entity_type"] if isinstance(line, dict) else line.entity_type) in EVENT_LINE_TYPES for line in lines)


def price_basket(table, event_ksuid: str | None, line_items: list, pricing_tier: str, organisation_slug: str | None = None) -> list[dict]:
    """
    Price each line from the database, never from the till. Student pricing falls back to the
    standard price for lines without a Student price, the same as the website.
    """
    if not line_items:
        raise EposError(400, "The basket is empty.")

    seen = set()
    lines = []
    for line in line_items:
        if line.ksuid in seen:
            raise EposError(400, "Each item or bundle can only be in the basket once.")
        seen.add(line.ksuid)

        entity = _load_entity(table, line.entity_type, line.ksuid, event_ksuid, organisation_slug)
        if entity is None:
            raise EposError(404, "Something in the basket isn't on sale any more. Reload the till.")
        if entity["entity_type"] == ORG_ITEM and str(getattr(entity.get("status"), "value", entity.get("status"))) not in SELLABLE_ITEM_STATUSES:
            raise EposError(409, f"{entity.get('name', 'An item')} isn't on sale.")

        # Bundle-only items come with a pass; they can't be rung up on their own.
        if entity.get("entity_type") != "BUNDLE" and entity.get("not_purchaseable") is True:
            raise EposError(409, f"{entity.get('name', 'An item')} is only sold as part of a pass.")

        use_student = pricing_tier == "student" and _has_student_price(entity)
        price = entity.get("secondary_price") if use_student else entity.get("primary_price")
        if price is None:
            raise EposError(400, f"{entity.get('name', 'An item')} has no price.")

        is_bundle = entity.get("entity_type") == "BUNDLE"
        lines.append({
            "ksuid": line.ksuid,
            "entity_type": entity.get("entity_type"),
            "name": entity.get("name"),
            "includes": list(entity.get("includes") or []) if is_bundle else [],
            "price_name": (entity.get("secondary_price_name") if use_student else entity.get("primary_price_name")) or ("Student" if use_student else "Standard"),
            "amount": int(price),
        })
    return lines


def _coupon_from_promotion_code(promo) -> str | None:
    # API 2025-09-30.clover moved the coupon to promotion.coupon.
    coupon = promo.get("coupon") or (promo.get("promotion") or {}).get("coupon")
    if isinstance(coupon, str):
        return coupon
    return coupon.get("id") if coupon else None


def resolve_discount(code: str | None, account_id: str) -> dict | None:
    """
    Turn a code into an amount off. Terminal payments have no promotion code support, so only
    plain codes work: a percent or GBP amount off the whole basket, with no limits Stripe would
    normally enforce at checkout (redemption caps, minimum spend, first order only, some products only).
    Returns None for no code and raises EposError for a code the till can't use.
    """
    code = (code or "").strip()
    if not code:
        return None

    stripe.api_key = STRIPE_API_KEY
    promotion_code = None
    coupon_id = None
    try:
        promos = stripe.PromotionCode.list(code=code, active=True, limit=1, stripe_account=account_id)
        if promos.data:
            promotion_code = promos.data[0]
            coupon_id = _coupon_from_promotion_code(promotion_code)
    except stripe.StripeError as e:
        logger.warning("Promotion code lookup failed for %s: %s", code, str(e))
        raise EposError(502, "Couldn't check that code with Stripe. Try again.")

    try:
        coupon = stripe.Coupon.retrieve(coupon_id or code, expand=["applies_to"], stripe_account=account_id)
    except stripe.InvalidRequestError:
        raise EposError(400, f"{code} isn't a valid code.")
    except stripe.StripeError as e:
        logger.warning("Coupon lookup failed for %s: %s", code, str(e))
        raise EposError(502, "Couldn't check that code with Stripe. Try again.")

    if not coupon.get("valid"):
        raise EposError(400, f"{code} has expired.")

    limited = bool(coupon.get("max_redemptions")) or bool((coupon.get("applies_to") or {}).get("products"))
    if promotion_code is not None:
        restrictions = promotion_code.get("restrictions") or {}
        limited = limited or bool(promotion_code.get("max_redemptions")) \
            or bool(promotion_code.get("customer")) \
            or bool(restrictions.get("first_time_transaction")) \
            or bool(restrictions.get("minimum_amount"))
    if limited:
        raise EposError(400, f"{code} has limits that only work online, so it can't be used on the till.")

    if coupon.get("amount_off") and (coupon.get("currency") or "").lower() != CURRENCY:
        raise EposError(400, f"{code} isn't a GBP discount.")
    if not coupon.get("percent_off") and not coupon.get("amount_off"):
        raise EposError(400, f"{code} isn't a valid code.")

    return {
        "code": code,
        "coupon_id": coupon.get("id"),
        "promotion_code_id": promotion_code.get("id") if promotion_code is not None else None,
        "percent_off": coupon.get("percent_off"),
        "amount_off": coupon.get("amount_off"),
    }


def _round_half_up(value: float) -> int:
    # Math.round in the website, rather than Python's round-half-to-even.
    return int(math.floor(value + 0.5))


def application_fee(account_id: str, total: int) -> int:
    if account_id in FEE_EXEMPT_ACCOUNTS or total <= 0:
        return 0
    return min(_round_half_up(total * FEE_PERCENT + FEE_FIXED), total)


def build_quote(lines: list[dict], discount: dict | None, account_id: str) -> dict:
    subtotal = sum(line["amount"] for line in lines)
    discount_amount = 0
    if discount:
        if discount.get("percent_off"):
            discount_amount = _round_half_up(subtotal * float(discount["percent_off"]) / 100)
        else:
            discount_amount = int(discount.get("amount_off") or 0)
        discount_amount = min(discount_amount, subtotal)

    total = subtotal - discount_amount
    return {
        "lines": [{k: line[k] for k in ("ksuid", "entity_type", "name", "price_name", "amount")} for line in lines],
        "subtotal": subtotal,
        "discount": {"code": discount["code"], "amount": discount_amount} if discount else None,
        "total": total,
        "application_fee_amount": application_fee(account_id, total),
        "currency": CURRENCY,
    }


def _pricing_tier(request) -> str:
    # Pydantic doesn't validate defaults, so a missing tier is the plain string "standard", not the enum.
    tier = request.pricing_tier
    return getattr(tier, "value", tier) or "standard"


def _quote_for(request, organisation_slug: str, account_id: str, discount_errors_are_fatal: bool):
    table = _table(organisation_slug)
    tier = _pricing_tier(request)
    lines = price_basket(table, request.event_ksuid, request.line_items, tier, organisation_slug)

    discount_error = None
    try:
        discount = resolve_discount(request.coupon_code, account_id)
    except EposError as e:
        if discount_errors_are_fatal:
            raise
        discount, discount_error = None, e.message

    quote = build_quote(lines, discount, account_id)
    quote["discount_error"] = discount_error
    return lines, discount, quote


#######################
# Quotes and sales
#######################

def quote(request: EposQuoteRequest, organisation_slug: str):
    account_id = _account_id(organisation_slug)
    _, _, result = _quote_for(request, organisation_slug, account_id, discount_errors_are_fatal=False)
    return make_response(200, {"quote": result})


def _sale_metadata(request: StartEposSaleRequest, organisation_slug: str, lines: list[dict], discount: dict | None, actor: str) -> dict:
    items = ",".join(f"{line['entity_type']}:{line['ksuid']}" for line in lines)
    if len(items) > METADATA_VALUE_LIMIT:
        raise EposError(400, "Too many things in one sale. Split it into two.")

    name, email, phone = _customer_fields(request)
    metadata = {
        "source": EPOS_SOURCE,
        "organisation": organisation_slug,
        "pricing_tier": _pricing_tier(request),
        "items": items,
        "reader_id": request.reader_id,
        "sold_by": actor[:METADATA_VALUE_LIMIT],
    }
    # event_ksuid marks a sale that reserved a place and makes a ticket. A sale of only organisation
    # items at an event keeps the event as sold_at_event, for reporting, without touching its places.
    if has_ticket(lines):
        metadata["event_ksuid"] = request.event_ksuid
    elif request.event_ksuid:
        metadata["sold_at_event"] = request.event_ksuid
    for key, value in (("customer_name", name), ("customer_email", email), ("customer_phone", phone)):
        if value:
            metadata[key] = value[:METADATA_VALUE_LIMIT]
    if discount:
        metadata["coupon_code"] = discount["code"][:METADATA_VALUE_LIMIT]
        metadata["coupon_id"] = discount["coupon_id"]
    return metadata


def _customer_fields(request: StartEposSaleRequest) -> tuple[str, str, str]:
    customer = request.customer
    if customer is None:
        return "", "", ""
    return (customer.name or "").strip(), (customer.email or "").strip(), (customer.phone or "").strip()


def _valid_email(email: str) -> bool:
    return "@" in email and "." in email.split("@")[-1]


def _validate_customer(request: StartEposSaleRequest, ticket: bool):
    """A ticket needs a name and email to send it to. Organisation items alone need neither, but an email given must work."""
    name, email, _ = _customer_fields(request)
    if ticket and not name:
        raise EposError(400, "Add the customer's name.")
    if (ticket or email) and not _valid_email(email):
        raise EposError(400, "Add a valid email address for the customer.")


def start_sale(request: StartEposSaleRequest, organisation_slug: str, actor: str):
    """
    Reserve a place, create a card_present PaymentIntent on the organisation's Stripe account and
    send it to the till. From then on the Stripe events finish the sale:
    payment_intent.succeeded makes the ticket and payment_intent.canceled releases the place.
    """
    ticket = has_ticket(request.line_items)
    _validate_customer(request, ticket)
    account_id = _account_id(organisation_slug)
    lines, discount, sale_quote = _quote_for(request, organisation_slug, account_id, discount_errors_are_fatal=True)

    if sale_quote["total"] < MINIMUM_CHARGE:
        raise EposError(400, "Card payments must be at least £0.30.")

    metadata = _sale_metadata(request, organisation_slug, lines, discount, actor)

    # Only a ticket takes one of the event's places; organisation items have no capacity to reserve.
    result = event_capacity_mutation(
        _table(organisation_slug),
        organisation_slug=organisation_slug,
        event_ksuid=request.event_ksuid,
        reserved_delta=1,
        remaining_capacity_delta=-1,
        current_time=_now(),
        require_remaining_at_least=1,
        require_hosted=True,
    ) if ticket else None
    if result and result.failed:
        f = result.failures[0]
        if is_external_event(f.old_item):
            raise EposError(409, "Tickets for this event are not sold here.")
        if f.inferred == "remaining_capacity_insufficient":
            raise EposError(409, "Event is at capacity.")
        if f.code == "throttled":
            raise EposError(503, "Database busy, try again.")
        raise EposError(409, "Couldn't reserve a place. Try again.")

    stripe.api_key = STRIPE_API_KEY
    try:
        payment_intent = stripe.PaymentIntent.create(
            amount=sale_quote["total"],
            currency=CURRENCY,
            payment_method_types=["card_present"],
            capture_method="automatic",
            application_fee_amount=sale_quote["application_fee_amount"],
            # Stripe emails its receipt here; a sale without an email gets none.
            receipt_email=_customer_fields(request)[1] or None,
            description=f"EPOS: {', '.join(line['name'] or line['ksuid'] for line in lines)}"[:1000],
            metadata=metadata,
            stripe_account=account_id,
        )
    except Exception as e:
        # No PaymentIntent, so no Stripe event will release the place: release it here.
        logger.error("PaymentIntent create failed: %s\n%s", str(e), traceback.format_exc())
        if ticket:
            _release_place(organisation_slug, request.event_ksuid)
        raise EposError(502, _stripe_message(e, "Stripe couldn't start the payment."))

    try:
        stripe.terminal.Reader.process_payment_intent(
            request.reader_id,
            payment_intent=payment_intent.id,
            stripe_account=account_id,
        )
    except Exception as e:
        # Cancelling the PaymentIntent fires payment_intent.canceled, which releases the place.
        logger.warning("Till %s refused the payment: %s", request.reader_id, str(e))
        _cancel_payment_intent(payment_intent.id, account_id)
        raise EposError(409, _stripe_message(e, "The till couldn't take the payment. Check it is on and not busy."))

    return make_response(201, {
        "message": "Payment sent to the till.",
        "sale": {
            "payment_intent_id": payment_intent.id,
            "reader_id": request.reader_id,
            "status": "waiting",
            "has_ticket": ticket,
            **sale_quote,
        },
    })


def _release_place(organisation_slug: str, event_ksuid: str):
    try:
        event_capacity_mutation(
            _table(organisation_slug),
            organisation_slug=organisation_slug,
            event_ksuid=event_ksuid,
            reserved_delta=-1,
            remaining_capacity_delta=1,
            current_time=_now(),
        )
    except Exception as e:
        logger.error("Releasing a place failed (reserved may be stranded): %s\n%s", str(e), traceback.format_exc())


def _cancel_payment_intent(payment_intent_id: str, account_id: str):
    try:
        stripe.PaymentIntent.cancel(payment_intent_id, stripe_account=account_id)
    except Exception as e:
        logger.error("Cancelling PaymentIntent %s failed: %s", payment_intent_id, str(e))


def _get_sale(payment_intent_id: str, organisation_slug: str, account_id: str):
    stripe.api_key = STRIPE_API_KEY
    try:
        payment_intent = stripe.PaymentIntent.retrieve(payment_intent_id, stripe_account=account_id)
    except stripe.InvalidRequestError:
        raise EposError(404, "Sale not found.")
    metadata = payment_intent.get("metadata") or {}
    if metadata.get("source") != EPOS_SOURCE or metadata.get("organisation") != organisation_slug:
        raise EposError(404, "Sale not found.")
    return payment_intent


def _reader_action_for(reader, payment_intent_id: str):
    action = (reader or {}).get("action") or {}
    process = action.get("process_payment_intent") or {}
    return action if process.get("payment_intent") == payment_intent_id else None


def sale_status(payment_intent_id: str, organisation_slug: str):
    """
    What the till screen should show: waiting (card not presented yet), processing,
    succeeded, failed (can be retried) or canceled.
    """
    account_id = _account_id(organisation_slug)
    payment_intent = _get_sale(payment_intent_id, organisation_slug, account_id)
    metadata = payment_intent.get("metadata") or {}
    status = payment_intent.get("status")

    failure_message = None
    if status == "succeeded":
        state = "succeeded"
    elif status == "canceled":
        state = "canceled"
    elif status in ("processing", "requires_capture"):
        state = "processing"
    else:
        reader = None
        try:
            reader = stripe.terminal.Reader.retrieve(metadata.get("reader_id"), stripe_account=account_id)
        except Exception as e:
            logger.warning("Couldn't read till %s: %s", metadata.get("reader_id"), str(e))

        action = _reader_action_for(reader, payment_intent_id)
        last_error = payment_intent.get("last_payment_error") or {}
        if action and action.get("status") == "in_progress":
            state = "waiting"
        elif action and action.get("status") == "failed":
            state = "failed"
            failure_message = action.get("failure_message")
        elif last_error:
            state = "failed"
            failure_message = last_error.get("message")
        elif action and action.get("status") == "succeeded":
            state = "processing"
        else:
            state = "failed"
            failure_message = "The till isn't showing this payment any more."

    return make_response(200, {"sale": {
        "payment_intent_id": payment_intent.id,
        "status": state,
        "failure_message": failure_message,
        "amount": payment_intent.get("amount"),
        "reader_id": metadata.get("reader_id"),
        "customer_name": metadata.get("customer_name"),
        "customer_email": metadata.get("customer_email"),
        "has_ticket": bool(metadata.get("event_ksuid")),
    }})


def retry_sale(payment_intent_id: str, organisation_slug: str):
    account_id = _account_id(organisation_slug)
    payment_intent = _get_sale(payment_intent_id, organisation_slug, account_id)
    if payment_intent.get("status") != "requires_payment_method":
        raise EposError(409, "This sale can't be retried.")
    reader_id = (payment_intent.get("metadata") or {}).get("reader_id")
    try:
        stripe.terminal.Reader.process_payment_intent(reader_id, payment_intent=payment_intent_id, stripe_account=account_id)
    except Exception as e:
        raise EposError(409, _stripe_message(e, "The till couldn't take the payment. Check it is on and not busy."))
    return make_response(200, {"sale": {"payment_intent_id": payment_intent_id, "status": "waiting"}})


def cancel_sale(payment_intent_id: str, organisation_slug: str):
    account_id = _account_id(organisation_slug)
    payment_intent = _get_sale(payment_intent_id, organisation_slug, account_id)
    if payment_intent.get("status") == "succeeded":
        raise EposError(409, "This sale has already been paid. Refund it in Stripe instead.")
    if payment_intent.get("status") == "canceled":
        return make_response(200, {"sale": {"payment_intent_id": payment_intent_id, "status": "canceled"}})

    reader_id = (payment_intent.get("metadata") or {}).get("reader_id")
    try:
        reader = stripe.terminal.Reader.retrieve(reader_id, stripe_account=account_id)
        if _reader_action_for(reader, payment_intent_id):
            stripe.terminal.Reader.cancel_action(reader_id, stripe_account=account_id)
    except Exception as e:
        logger.warning("Couldn't clear till %s: %s", reader_id, str(e))

    try:
        stripe.PaymentIntent.cancel(payment_intent_id, stripe_account=account_id)
    except Exception as e:
        raise EposError(409, _stripe_message(e, "Couldn't cancel the payment. It may have just gone through."))
    return make_response(200, {"sale": {"payment_intent_id": payment_intent_id, "status": "canceled"}})


def simulate_card(payment_intent_id: str, request: EposSimulateRequest, organisation_slug: str):
    """Test mode only: tap a test card on a simulated till."""
    if STAGE_NAME == "prod":
        raise EposError(404, "Not available.")
    account_id = _account_id(organisation_slug)
    payment_intent = _get_sale(payment_intent_id, organisation_slug, account_id)
    reader_id = (payment_intent.get("metadata") or {}).get("reader_id")
    outcome = getattr(request.outcome, "value", request.outcome) or "approve"
    try:
        stripe.terminal.Reader.TestHelpers.present_payment_method(
            reader_id,
            type="card_present",
            card_present={"number": SIMULATED_CARDS[outcome]},
            stripe_account=account_id,
        )
    except Exception as e:
        raise EposError(400, _stripe_message(e, "Only simulated tills can do this."))
    return make_response(200, {"message": f"Presented a {outcome} test card."})


#######################
# Customer details typed on the till
#######################

def _details_inputs(ticket: bool) -> list[dict]:
    """The form the customer fills in on the till. A ticket needs a name and email; phone is always optional."""
    purpose = "We'll email your ticket here." if ticket else "Optional, for your receipt."
    return [
        {"type": "text", "required": ticket,
         "custom_text": {"title": "Your name", "description": "As it should appear on the ticket." if ticket else "Optional.",
                         "submit_button": "Next", **({} if ticket else {"skip_button": "Skip"})}},
        {"type": "email", "required": ticket,
         "custom_text": {"title": "Your email", "description": purpose,
                         "submit_button": "Next", **({} if ticket else {"skip_button": "Skip"})}},
        {"type": "phone", "required": False,
         "custom_text": {"title": "Your phone number", "description": "Optional.", "submit_button": "Done", "skip_button": "Skip"}},
    ]


# Things on the till the details form may replace: an earlier form, or a basket display. Never a payment.
REPLACEABLE_ACTIONS = {"collect_inputs", "set_reader_display"}
BUSY_RETRY_SECONDS = 1.5


def _clear_for_form(reader_id: str, account_id: str):
    """Make room for the details form: refuse during a payment, clear an old form or display."""
    reader = stripe.terminal.Reader.retrieve(reader_id, stripe_account=account_id)
    action = reader.get("action") or {}
    if action.get("status") != "in_progress":
        return
    if action.get("type") not in REPLACEABLE_ACTIONS:
        raise EposError(409, "The till is taking a payment. Finish or cancel it first.")
    try:
        stripe.terminal.Reader.cancel_action(reader_id, stripe_account=account_id)
    except stripe.StripeError as e:
        logger.warning("Couldn't clear %s on %s: %s", action.get("type"), reader_id, str(e))


def _is_busy_error(e: Exception) -> bool:
    return getattr(e, "code", None) == "terminal_reader_busy" or "busy" in str(e).lower()


def ask_customer_details(reader_id: str, request: CollectCustomerDetailsRequest, organisation_slug: str):
    """Show a form on the till for the customer to type their own name, email and phone, before payment."""
    account_id = _account_id(organisation_slug)
    _clear_for_form(reader_id, account_id)

    def collect():
        stripe.terminal.Reader.collect_inputs(
            reader_id,
            inputs=_details_inputs(bool(request.ticket)),
            metadata={"source": EPOS_SOURCE},
            stripe_account=account_id,
        )

    try:
        try:
            collect()
        except stripe.StripeError as e:
            # A till that has just been cleared can still report busy for a moment: try once more.
            if not _is_busy_error(e):
                raise
            time.sleep(BUSY_RETRY_SECONDS)
            collect()
    except stripe.StripeError as e:
        raise EposError(409, "The till is busy. Wait a moment and try again." if _is_busy_error(e)
                        else _stripe_message(e, "The till couldn't show the form. Check it is on."))
    return make_response(201, {"details": {"reader_id": reader_id, "status": "waiting"}})


def _input_value(entry) -> str | None:
    kind = entry.get("type")
    answer = entry.get(kind) or {}
    value = answer.get("value") if hasattr(answer, "get") else None
    return value.strip() if isinstance(value, str) and value.strip() else None


def customer_details_status(reader_id: str, organisation_slug: str):
    """
    What the customer has typed: waiting (still on the till), succeeded with name/email/phone,
    failed (with a reason), or gone (the till is doing something else now).
    """
    account_id = _account_id(organisation_slug)
    try:
        reader = stripe.terminal.Reader.retrieve(reader_id, stripe_account=account_id)
    except stripe.InvalidRequestError:
        raise EposError(404, "Till not found.")

    action = reader.get("action") or {}
    if action.get("type") != "collect_inputs":
        return make_response(200, {"details": {"reader_id": reader_id, "status": "gone"}})

    status = action.get("status")
    if status == "in_progress":
        return make_response(200, {"details": {"reader_id": reader_id, "status": "waiting"}})
    if status == "failed":
        return make_response(200, {"details": {"reader_id": reader_id, "status": "failed",
                                               "failure_message": action.get("failure_message") or "The customer didn't finish the form."}})

    answers = {entry.get("type"): _input_value(entry) for entry in ((action.get("collect_inputs") or {}).get("inputs") or [])}
    return make_response(200, {"details": {
        "reader_id": reader_id,
        "status": "succeeded",
        "name": answers.get("text"),
        "email": answers.get("email"),
        "phone": answers.get("phone"),
    }})


def cancel_customer_details(reader_id: str, organisation_slug: str):
    """Take the form off the till, if it is still showing. Never cancels a payment."""
    account_id = _account_id(organisation_slug)
    try:
        reader = stripe.terminal.Reader.retrieve(reader_id, stripe_account=account_id)
        action = reader.get("action") or {}
        if action.get("type") == "collect_inputs" and action.get("status") == "in_progress":
            stripe.terminal.Reader.cancel_action(reader_id, stripe_account=account_id)
    except stripe.StripeError as e:
        logger.warning("Couldn't cancel the details form on %s: %s", reader_id, str(e))
    return make_response(200, {"details": {"reader_id": reader_id, "status": "canceled"}})


def simulate_customer_details(reader_id: str, organisation_slug: str):
    """Test mode only: fill in the form on a simulated till."""
    if STAGE_NAME == "prod":
        raise EposError(404, "Not available.")
    account_id = _account_id(organisation_slug)
    try:
        stripe.terminal.Reader.TestHelpers.succeed_input_collection(reader_id, stripe_account=account_id)
    except Exception as e:
        raise EposError(400, _stripe_message(e, "Only simulated tills can do this."))
    return make_response(200, {"message": "Filled in the form with test answers."})


#######################
# Tills (Stripe Terminal readers)
#######################

def _reader_public(reader) -> dict:
    return {
        "id": reader.get("id"),
        "label": reader.get("label"),
        "serial_number": reader.get("serial_number"),
        "device_type": reader.get("device_type"),
        "status": reader.get("status"),
        "location": reader.get("location"),
        "simulated": (reader.get("device_type") or "").startswith("simulated"),
        "busy": bool(reader.get("action")) and (reader.get("action") or {}).get("status") == "in_progress",
    }


def _location_public(location) -> dict:
    address = location.get("address") or {}
    return {
        "id": location.get("id"),
        "display_name": location.get("display_name"),
        "address": ", ".join(filter(None, [address.get("line1"), address.get("city"), address.get("postal_code")])),
    }


def list_readers(organisation_slug: str):
    account_id = _account_id(organisation_slug)
    readers = stripe.terminal.Reader.list(limit=100, stripe_account=account_id)
    locations = stripe.terminal.Location.list(limit=100, stripe_account=account_id)
    return make_response(200, {
        "readers": [_reader_public(r) for r in readers.auto_paging_iter()],
        "locations": [_location_public(l) for l in locations.auto_paging_iter()],
        "test_mode": STRIPE_API_KEY.startswith("sk_test"),
        "shared_test_account": bool(STRIPE_ACCOUNT_OVERRIDE),
    })


def _has_splashscreen(configuration) -> bool:
    return bool(((configuration or {}).get("bbpos_wisepos_e") or {}).get("splashscreen"))


def apply_splashscreen(account_id: str, location_id: str, image_base64: str, replace_existing: bool = False) -> str:
    """
    Show the organisation's (or event's) branding on the venue's tills while they wait for a payment.
    When pairing, a screen someone set up themselves (in the Stripe Dashboard, for this venue or the
    whole account) is kept, since a designed screen beats a generated one. replace_existing is for
    when staff ask for the branding on purpose: it replaces whatever is there. Our own screen is always
    replaced. Stripe takes up to 10 minutes to send it to the till.

    Returns "applied" or "kept".
    """
    try:
        image = base64.b64decode(image_base64, validate=True)
    except ValueError:
        raise EposError(400, "The till screen image isn't valid.")
    if not image.startswith(PNG_SIGNATURE) or len(image) > SPLASHSCREEN_MAX_BYTES:
        raise EposError(400, "The till screen must be a PNG of 2 MB or less.")

    location = stripe.terminal.Location.retrieve(location_id, stripe_account=account_id)
    override_id = location.get("configuration_overrides")
    override = stripe.terminal.Configuration.retrieve(override_id, stripe_account=account_id) if override_id else None

    if replace_existing:
        pass
    elif override is not None:
        if _has_splashscreen(override) and override.get("name") != SPLASHSCREEN_CONFIGURATION_NAME:
            return "kept"
    else:
        defaults = stripe.terminal.Configuration.list(is_account_default=True, limit=1, stripe_account=account_id)
        if defaults.data and _has_splashscreen(defaults.data[0]):
            return "kept"

    upload = io.BytesIO(image)
    upload.name = "till-screen.png"
    file = stripe.File.create(purpose="terminal_reader_splashscreen", file=upload, stripe_account=account_id)

    if override is not None:
        # Only the screen changes; any other settings on the venue's configuration stay.
        stripe.terminal.Configuration.modify(override.id, bbpos_wisepos_e={"splashscreen": file.id}, stripe_account=account_id)
    else:
        configuration = stripe.terminal.Configuration.create(
            name=SPLASHSCREEN_CONFIGURATION_NAME,
            bbpos_wisepos_e={"splashscreen": file.id},
            stripe_account=account_id,
        )
        stripe.terminal.Location.modify(location_id, configuration_overrides=configuration.id, stripe_account=account_id)
    return "applied"


def register_reader(request: RegisterReaderRequest, organisation_slug: str, actor: str):
    """
    Pair a till to this organisation. A till can only be on one Stripe account at a time,
    so release it from the last organisation first; the till then shows a fresh pairing code.
    """
    account_id = _account_id(organisation_slug)

    location_id = request.location_id
    if not location_id and request.location:
        loc = request.location
        try:
            location = stripe.terminal.Location.create(
                display_name=loc.display_name.strip(),
                address={
                    "line1": loc.line1.strip(),
                    **({"line2": loc.line2.strip()} if loc.line2 and loc.line2.strip() else {}),
                    "city": loc.city.strip(),
                    "postal_code": loc.postal_code.strip(),
                    "country": (loc.country or "GB").strip().upper(),
                },
                metadata={"source": EPOS_SOURCE},
                stripe_account=account_id,
            )
        except stripe.StripeError as e:
            raise EposError(400, _stripe_message(e, "Stripe didn't accept that address."))
        location_id = location.id

    if not location_id:
        locations = list(stripe.terminal.Location.list(limit=2, stripe_account=account_id).data)
        if len(locations) != 1:
            raise EposError(400, "Choose a venue for the till, or add one.")
        location_id = locations[0].id

    try:
        reader = stripe.terminal.Reader.create(
            registration_code=request.registration_code.strip(),
            label=(request.label or "").strip() or None,
            location=location_id,
            metadata={"source": EPOS_SOURCE, "paired_by": actor[:METADATA_VALUE_LIMIT]},
            stripe_account=account_id,
        )
    except stripe.StripeError as e:
        raise EposError(400, _stripe_message(e, "Stripe didn't accept that pairing code. Generate a new one on the till."))

    logger.info("Paired till %s (%s) to %s", reader.id, reader.get("serial_number"), organisation_slug)

    # The till is paired; a problem with its screen mustn't undo that.
    screen = None
    if request.splashscreen:
        try:
            screen = apply_splashscreen(account_id, location_id, request.splashscreen)
        except Exception as e:
            logger.error("Setting the till screen failed for %s: %s\n%s", location_id, str(e), traceback.format_exc())
            screen = "failed"

    return make_response(201, {"reader": _reader_public(reader), "screen": screen})


def set_reader_screen(reader_id: str, request: SetReaderScreenRequest, organisation_slug: str):
    """Put the branded screen on the till's venue, replacing what is there (all tills at the venue change)."""
    account_id = _account_id(organisation_slug)
    try:
        reader = stripe.terminal.Reader.retrieve(reader_id, stripe_account=account_id)
    except stripe.InvalidRequestError:
        raise EposError(404, "Till not found.")
    location = reader.get("location")
    location_id = location if isinstance(location, str) else (location or {}).get("id")
    if not location_id:
        raise EposError(409, "This till isn't at a venue. Release it and pair it again.")
    try:
        apply_splashscreen(account_id, location_id, request.splashscreen, replace_existing=True)
    except EposError:
        raise
    except stripe.StripeError as e:
        raise EposError(502, _stripe_message(e, "Stripe couldn't set the till screen."))
    return make_response(200, {"message": "Till screen set. It can take up to 10 minutes to show.", "screen": "applied"})


def release_reader(reader_id: str, organisation_slug: str):
    """Unpair a till from this organisation so it can be paired somewhere else."""
    account_id = _account_id(organisation_slug)
    try:
        reader = stripe.terminal.Reader.retrieve(reader_id, stripe_account=account_id)
    except stripe.InvalidRequestError:
        raise EposError(404, "Till not found.")
    if (reader.get("action") or {}).get("status") == "in_progress":
        raise EposError(409, "The till is in the middle of a payment. Finish or cancel it first.")
    try:
        stripe.terminal.Reader.delete(reader_id, stripe_account=account_id)
    except stripe.StripeError as e:
        raise EposError(400, _stripe_message(e, "Stripe couldn't release the till."))
    logger.info("Released till %s (%s) from %s", reader_id, reader.get("serial_number"), organisation_slug)
    return make_response(200, {"message": "Till released.", "reader_id": reader_id})


#######################
# Stripe events
#######################

def _line_items_from_metadata(table, event_ksuid: str, items: str) -> list[dict]:
    """The ticket's lines: the event's items and bundles. Organisation items in the same sale aren't on the ticket."""
    line_items = []
    for entry in filter(None, (items or "").split(",")):
        entity_type, _, ksuid = entry.partition(":")
        if entity_type not in EVENT_LINE_TYPES:
            continue
        entity = None
        try:
            entity = _load_entity(table, entity_type, ksuid, event_ksuid)
        except Exception as e:
            logger.error("Couldn't load %s for a paid EPOS sale: %s", entry, str(e))
        entity = entity or {}
        line_items.append({
            "ksuid": ksuid,
            "entity_type": entity_type,
            "name": entity.get("name") or ksuid,
            "includes": list(entity.get("includes") or []) if entity_type == "BUNDLE" else [],
        })
    return line_items


def completed(stripe_event: dict):
    """payment_intent.succeeded: count the sale and ask for the ticket, like a completed online checkout."""
    detail = stripe_event.get("detail", {})
    payment_intent_id = detail.get("data", {}).get("object", {}).get("id")

    stripe.api_key = STRIPE_API_KEY
    payment_intent = stripe.PaymentIntent.retrieve(payment_intent_id, stripe_account=detail.get("account"))
    metadata = payment_intent.get("metadata") or {}
    if metadata.get("source") != EPOS_SOURCE:
        return make_response(200, {"message": "Not an EPOS payment."})

    organisation_slug = metadata.get("organisation")
    event_ksuid = metadata.get("event_ksuid")
    if not event_ksuid:
        # Only organisation items: no place was reserved and there's no ticket. The sale is recorded in Stripe.
        logger.info("EPOS sale %s was organisation items only; nothing to fulfil.", payment_intent_id)
        return make_response(200, {"message": "EPOS sale of organisation items completed."})
    table = _table(organisation_slug)
    current_time = _now()

    result = event_capacity_mutation(
        table,
        organisation_slug=organisation_slug,
        event_ksuid=event_ksuid,
        reserved_delta=-1,
        remaining_capacity_delta=0,
        current_time=current_time,
        number_sold_delta=1,
    )
    logger.info("Event capacity mutation result: %s", result)

    data = {
        "session_id": payment_intent_id,
        "payment_provider": "stripe",
        "payment_reference": payment_intent_id,
        "event_ksuid": event_ksuid,
        "line_items": _line_items_from_metadata(table, event_ksuid, metadata.get("items")),
        "customer_email": metadata.get("customer_email"),
        "customer_phone": metadata.get("customer_phone"),
        "name_on_ticket": metadata.get("customer_name"),
        "pricing_tier": metadata.get("pricing_tier"),
        "coupon_code": metadata.get("coupon_code"),
        "sold_by": metadata.get("sold_by"),
        "source_sale_type": "epos",
    }

    trigger_eventbridge_event(eventbridge,
                              source="dance-engine.core" if not STAGE_NAME == "preview" else "dance-engine.core.preview",
                              resource_type=EventType.checkout,
                              action=Action.completed,
                              organisation=organisation_slug,
                              resource_id=payment_intent_id,
                              data=data,
                              meta={
                                  "idempotency_key": f"epos:{payment_intent_id}",
                                  "occurred_at": current_time,
                              })
    return make_response(200, {"message": "EPOS sale completed."})


def canceled(stripe_event: dict):
    """payment_intent.canceled: give the reserved place back."""
    payment_intent = stripe_event.get("detail", {}).get("data", {}).get("object", {})
    metadata = payment_intent.get("metadata") or {}
    if metadata.get("source") != EPOS_SOURCE:
        return make_response(200, {"message": "Not an EPOS payment."})
    if not metadata.get("event_ksuid"):
        return make_response(200, {"message": "Organisation items only; no place to release."})
    _release_place(metadata.get("organisation"), metadata.get("event_ksuid"))
    return make_response(200, {"message": "Released the reserved place."})


#######################
# Handlers
#######################

def lambda_handler(event, context):
    try:
        logger.info("Received event: %s", json.dumps(event, indent=2, cls=DecimalEncoder))
        http_method = event['requestContext']["http"]["method"]
        path_parameters = event.get("pathParameters", {}) or {}
        organisation_slug = path_parameters.get("organisation")
        raw_path = event.get("rawPath", "")
        actor = _actor(event)

        if not can_use_epos(event, organisation_slug):
            return make_response(403, {"message": "You need the EPOS role for this organisation."})

        parsed_event = parse_event(event) if http_method in ("POST", "PUT") else {}
        payment_intent_id = path_parameters.get("payment_intent")
        reader_id = path_parameters.get("reader")

        if raw_path.endswith("/epos/readers"):
            if http_method == "GET":
                return list_readers(organisation_slug)
            if http_method == "POST":
                return register_reader(RegisterReaderRequest(**parsed_event), organisation_slug, actor)
        # Customer details form: checked before releasing, which is also a DELETE on the till.
        elif reader_id and "/details" in raw_path:
            if raw_path.endswith("/details/simulate") and http_method == "POST":
                return simulate_customer_details(reader_id, organisation_slug)
            if raw_path.endswith("/details"):
                if http_method == "POST":
                    return ask_customer_details(reader_id, CollectCustomerDetailsRequest(**(parsed_event or {})), organisation_slug)
                if http_method == "GET":
                    return customer_details_status(reader_id, organisation_slug)
                if http_method == "DELETE":
                    return cancel_customer_details(reader_id, organisation_slug)
        elif reader_id and http_method == "DELETE":
            return release_reader(reader_id, organisation_slug)
        elif reader_id and raw_path.endswith("/screen") and http_method == "POST":
            return set_reader_screen(reader_id, SetReaderScreenRequest(**parsed_event), organisation_slug)
        elif raw_path.endswith("/epos/quote") and http_method == "POST":
            return quote(EposQuoteRequest(**parsed_event), organisation_slug)
        elif raw_path.endswith("/epos/sales") and http_method == "POST":
            return start_sale(StartEposSaleRequest(**parsed_event), organisation_slug, actor)
        elif payment_intent_id:
            if http_method == "GET":
                return sale_status(payment_intent_id, organisation_slug)
            if raw_path.endswith("/retry"):
                return retry_sale(payment_intent_id, organisation_slug)
            if raw_path.endswith("/cancel"):
                return cancel_sale(payment_intent_id, organisation_slug)
            if raw_path.endswith("/simulate"):
                return simulate_card(payment_intent_id, EposSimulateRequest(**(parsed_event or {})), organisation_slug)

        return make_response(405, {"message": "Method not implemented."})
    except EposError as e:
        return make_response(e.status, {"message": e.message})
    except (ValidationError, ValueError) as e:
        logger.error("Validation error: %s", str(e))
        return make_response(400, {"message": "Validation error.", "error": str(e)})
    except stripe.StripeError as e:
        logger.error("Stripe error: %s\n%s", str(e), traceback.format_exc())
        return make_response(502, {"message": _stripe_message(e, "Stripe returned an error.")})
    except Exception as e:
        logger.error("Unexpected error: %s\n%s", str(e), traceback.format_exc())
        return make_response(500, {"message": "Internal server error.", "error": str(e)})


def eventbridge_handler(event, context):
    logger.info("Received EventBridge event: %s", json.dumps(event, indent=2, cls=DecimalEncoder))
    detail_type = event.get("detail-type")
    try:
        if detail_type == "payment_intent.succeeded":
            return completed(event)
        if detail_type == "payment_intent.canceled":
            return canceled(event)
        logger.warning("Received event type I can not currently process: %s", detail_type)
        return make_response(400, {"message": f"Unhandled event type: {detail_type}"})
    except Exception as e:
        logger.error("Error handling %s: %s\n%s", detail_type, str(e), traceback.format_exc())
        # Raise so EventBridge retries: a lost payment_intent.succeeded means a paid customer with no ticket.
        raise
