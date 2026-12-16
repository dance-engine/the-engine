from dataclasses import dataclass, field
from typing import List, Optional
import logging
import json
import hashlib

logger = logging.getLogger()
logger.setLevel("INFO")

@dataclass
class StripeCreated:
    product_id: Optional[str] = None
    price_ids: List[str] = field(default_factory=list)

def _stripe_idempotency_key(*parts: str) -> str:
    raw = "|".join(parts)
    return raw[:250]

def _params_digest(params: dict) -> str:
    """
    Short hash of a Stripe request's parameters, for its idempotency key.

    Stripe refuses a key reused with different parameters for 24 hours. Without
    this, editing an item (e.g. its description) after a failed publish blocked
    publishing it again. Retrying the same request still gets the same key.
    """
    encoded = json.dumps(params, sort_keys=True, default=str).encode()
    return hashlib.sha256(encoded).hexdigest()[:16]

def create_stripe_catalog(organisation: str, event_id: str | None, item, account_id, stripe):
    """
    event_id is None for organisation-level (catalogue) items.
    """
    created = StripeCreated()
    # Stripe metadata values must be strings.
    scope = event_id or "catalogue"
    event_metadata = {"event_id": event_id} if event_id else {"scope": "catalogue"}
    price_event_metadata = {"parent_event_id": event_id} if event_id else {"scope": "catalogue"}
    logger.info(f"{item}")

    logger.info(f"Creating Stripe catalog for item: {item.name} (event_id={event_id}, organisation={organisation}), type={getattr(item, 'entity_type', 'unknown')}")

    _forget_ids_missing_from_account(item, account_id, stripe)

    # 1. Create the product
    if not getattr(item, "stripe_product_id", None):
        product_params = dict(
            name=item.name,
            description=item.description or "",
            active=(getattr(item.status, "value", "draft") == "live"),
            metadata={
                "organisation": organisation,
                **event_metadata,
                "ksuid": item.ksuid,
                "entity_type": getattr(item, "entity_type", "unknown"),
            },
        )
        idem = _stripe_idempotency_key("de", organisation, scope, item.ksuid, "product", _params_digest(product_params))
        product = stripe.Product.create(
            **product_params,
            idempotency_key=idem,
            stripe_account = account_id,
        )
        
        item.stripe_product_id = product.id
        created.product_id = product.id

    # 2. Create the prices
    prices = [
        ("primary",   getattr(item, "primary_price",   None), getattr(item, "primary_price_name",   None)),
        ("secondary", getattr(item, "secondary_price", None), getattr(item, "secondary_price_name", None)),
        ("tertiary",  getattr(item, "tertiary_price",  None), getattr(item, "tertiary_price_name",  None)),
    ]

    for tier, amount_pennies, name in prices:
        if amount_pennies in (None, 0):
            continue

        if getattr(item, f"stripe_{tier}_price_id", None):
            continue

        price_params = dict(
            product=item.stripe_product_id,
            unit_amount=int(amount_pennies),
            currency="gbp",
            nickname=name or tier,
            metadata={
                "organisation": organisation,
                **price_event_metadata,
                "ksuid": item.ksuid,
                "tier": tier,
            },
        )
        idem = _stripe_idempotency_key("de", organisation, scope, item.ksuid, f"price:{tier}:{amount_pennies}", _params_digest(price_params))
        price = stripe.Price.create(
            **price_params,
            idempotency_key=idem,
            stripe_account = account_id,
        )
        setattr(item, f"stripe_{tier}_price_id", price.id)
        created.price_ids.append(price.id)

        if tier == "primary":
            # backwards compatibility
            item.stripe_price_id = price.id

    return item, created

def _forget_ids_missing_from_account(item, account_id, stripe) -> None:
    """
    Clears saved Stripe ids that the org's current Stripe account doesn't have, so they're created again
    below. That happens when the item was published under another account (it was moved, or the org changed
    account) or the product or price was deleted in Stripe. Without this the saved ids were trusted, the
    item went live with nothing in the new account, and checkout failed with "No such price".
    Any other Stripe error is raised, so publishing fails rather than going live unchecked.
    """
    product_id = getattr(item, "stripe_product_id", None)
    if product_id and not _exists_in_stripe(stripe.Product, product_id, account_id):
        logger.info(f"Stripe product {product_id} for {item.ksuid} isn't in account {account_id}: creating it again")
        # The prices belong to the missing product, so they go too.
        for field in STRIPE_CATALOG_FIELDS:
            setattr(item, field, None)
        return

    for tier in ("primary", "secondary", "tertiary"):
        price_id = getattr(item, f"stripe_{tier}_price_id", None)
        if price_id and not _exists_in_stripe(stripe.Price, price_id, account_id):
            logger.info(f"Stripe {tier} price {price_id} for {item.ksuid} isn't in account {account_id}: creating it again")
            setattr(item, f"stripe_{tier}_price_id", None)
            if tier == "primary" and getattr(item, "stripe_price_id", None) == price_id:
                item.stripe_price_id = None

def _exists_in_stripe(resource, object_id: str, account_id) -> bool:
    try:
        resource.retrieve(object_id, stripe_account=account_id)
        return True
    except Exception as e:
        if _missing_in_stripe(e):
            return False
        raise

def rollback_stripe_created(created_list: list[StripeCreated], account_id, stripe) -> None:
    for created in reversed(created_list):
        # archive prices
        for pid in created.price_ids:
            try:
                stripe.Price.modify(pid, active=False, stripe_account = account_id)
            except Exception as e:
                logger.error(f"Rollback: failed to deactivate price {pid}: {e}")

        # delete product if no prices were created; else archive it
        if created.product_id:
            try:
                if len(created.price_ids) == 0:   # only possible if no prices
                    stripe.Product.delete(created.product_id, stripe_account = account_id)
                else:
                    stripe.Product.modify(created.product_id, active=False, stripe_account = account_id)
            except Exception as e:
                logger.error(f"Rollback: failed to cleanup product {created.product_id}: {e}")
STRIPE_PRICE_FIELDS = ("stripe_price_id", "stripe_primary_price_id", "stripe_secondary_price_id", "stripe_tertiary_price_id")
STRIPE_CATALOG_FIELDS = (*STRIPE_PRICE_FIELDS, "stripe_product_id")

def stripe_catalog_ids(stored: dict) -> dict:
    """The Stripe product and price ids saved on an item, by field."""
    return {field: stored[field] for field in STRIPE_CATALOG_FIELDS if stored.get(field)}

def _missing_in_stripe(error: Exception) -> bool:
    return getattr(error, "code", None) == "resource_missing"

def archive_stripe_catalog(ids: dict, account_id, stripe) -> None:
    """
    Takes an item out of Stripe when it stops being sold on its own (not_purchaseable).
    Stripe keeps prices forever, so they're deactivated, and a product with prices can only be
    archived. Ids Stripe no longer knows are skipped; any other failure is raised, so the item
    keeps its ids and the next save tries again.
    """
    for price_id in {ids[f] for f in STRIPE_PRICE_FIELDS if ids.get(f)}:
        try:
            stripe.Price.modify(price_id, active=False, stripe_account=account_id)
        except Exception as e:
            if not _missing_in_stripe(e):
                raise
    product_id = ids.get("stripe_product_id")
    if product_id:
        try:
            stripe.Product.modify(product_id, active=False, stripe_account=account_id)
        except Exception as e:
            if not _missing_in_stripe(e):
                raise
