from decimal import Decimal
import re
from typing import Literal

from pydantic import BaseModel, Field

from _shared.included_items import included_item_sort_keys
from _pydantic.models.checkout_models import ValidateCheckoutOrderRequest, CreateCheckoutRequest


class OrderProduct(BaseModel):
    ksuid: str
    entity_type: Literal["ITEM", "BUNDLE"]
    name: str
    price_id: str
    unit_amount: int
    includes: list[str] = Field(default_factory=list)
    # Shop items only: which of the item's prices was bought (shop items name their own prices).
    price_tier: Literal["primary", "secondary", "tertiary"] | None = None


class OrderHolder(BaseModel):
    name: str
    email: str


class OrderTicket(BaseModel):
    ticket_id: str
    tier: Literal["standard", "student"]
    holder: OrderHolder
    products: list[OrderProduct]
    total: int

    @property
    def included_item_ids(self) -> list[str]:
        """Each item is an entitlement only once, even if bundles overlap."""
        ids = (
            item_id
            for product in self.products
            for item_id in (
                [product.ksuid] if product.entity_type == "ITEM" else product.includes
            )
        )
        return list(dict.fromkeys(ids))


class CheckoutOrder(BaseModel):
    """
    An event order (event_ksuid, event and tickets) or a shop order (shop_items: organisation items, with no
    event, no tickets and nothing to reserve). Both have the buyer.
    """
    organisation: str
    event_ksuid: str | None = None
    event: dict = Field(default_factory=dict, exclude=True, repr=False)
    buyer_name: str
    buyer_email: str
    buyer_phone: str
    tickets: list[OrderTicket] = Field(default_factory=list)
    shop_items: list[OrderProduct] = Field(default_factory=list)
    subtotal: int


class OrderValidationError(ValueError):
    pass


class OrderNotFoundError(OrderValidationError):
    pass


class OrderConflictError(OrderValidationError):
    """The order is valid, but the event can't take it here (a 409)."""


class OrderCapacityError(OrderConflictError):
    pass


class OrderNotSoldHereError(OrderConflictError):
    pass


def _contact(name: str, email: str) -> OrderHolder:
    name, email = name.strip(), email.strip()
    if len(name) < 2 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise OrderValidationError("Please provide a valid name and email.")
    return OrderHolder(name=name, email=email)


def _read_product(table, event_ksuid: str, entity_type: str, ksuid: str) -> dict:
    item = table.get_item(
        Key={"PK": f"{entity_type}#{ksuid}", "SK": f"EVENT#{event_ksuid}"},
        ConsistentRead=True,
    ).get("Item")
    if not item or item.get("status") != "live":
        raise OrderValidationError("A selected product is unavailable.")
    if item.get("entity_type", entity_type) != entity_type:
        raise OrderValidationError("A selected product has the wrong type.")
    return item


def _read_included_item(table, organisation_slug: str, event_ksuid: str, ksuid: str) -> dict:
    """An item a bundle includes: the event's, or the organisation's (see _shared.included_items)."""
    for sort_key in included_item_sort_keys(organisation_slug, event_ksuid):
        item = table.get_item(Key={"PK": f"ITEM#{ksuid}", "SK": sort_key}, ConsistentRead=True).get("Item")
        if item:
            if item.get("status") != "live":
                raise OrderValidationError("A selected product is unavailable.")
            return item
    raise OrderValidationError("A selected product is unavailable.")


def _stored_price(entity: dict, field: str) -> int | Decimal | None:
    """
    A stored price in pence, or None if there isn't one. A price stored as anything but a number (test data has
    had "2500") can't be charged or compared, so the order is refused rather than failing.
    """
    value = entity.get(field)
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, (int, Decimal)):
        raise OrderValidationError(f"{entity.get('name') or 'A selected product'} has no valid published price.")
    return value


def _resolve_price(product: dict, tier: str) -> tuple[int, str]:
    secondary = product.get("secondary_price")
    student = (
        tier == "student"
        and isinstance(secondary, (int, Decimal))
        and not isinstance(secondary, bool)
        and secondary >= 0
        and (product.get("secondary_price_name") or "").strip().lower() == "student"
    )
    if student:
        amount = secondary
        price_id = product.get("stripe_secondary_price_id")
    else:
        amount = product.get("primary_price")
        price_id = product.get("stripe_primary_price_id") or product.get("stripe_price_id")

    if (
        not isinstance(amount, (int, Decimal))
        or isinstance(amount, bool)
        or amount < 0
        or amount != int(amount)
        or not isinstance(price_id, str)
        or not price_id.strip()
    ):
        raise OrderValidationError("A selected product has no valid published price.")
    return int(amount), price_id


def _buyer(request) -> tuple[OrderHolder, str]:
    if not request.buyer:
        raise OrderValidationError("Please provide the buyer's details.")
    buyer = _contact(request.buyer.name, request.buyer.email)
    phone = request.buyer.phone.strip()
    if not phone:
        raise OrderValidationError("Please provide the buyer's phone number.")
    return buyer, phone


def _require_checkout_account(table, organisation_slug: str) -> None:
    org_key = f"ORG#{organisation_slug}"
    organisation = table.get_item(
        Key={"PK": org_key, "SK": org_key}, ConsistentRead=True
    ).get("Item")
    if not organisation or not organisation.get("account_id"):
        raise OrderValidationError("The organisation is not configured for checkout.")


def build_order(
    table,
    organisation_slug: str,
    request: ValidateCheckoutOrderRequest | CreateCheckoutRequest,
) -> CheckoutOrder:
    """An event order, or a shop order when the request has shop items. The two can't be mixed."""
    shop_items = getattr(request, "items", None)
    if shop_items:
        if request.event_ksuid or request.tickets:
            raise OrderValidationError("Shop items and event tickets have to be bought separately.")
        return build_shop_order(table, organisation_slug, request)
    return build_checkout_order(table, organisation_slug, request)


def build_shop_order(table, organisation_slug: str, request: CreateCheckoutRequest) -> CheckoutOrder:
    """
    A shop order: organisation items (stored under ORG#, not tied to an event), each at the price the buyer
    picked. Prices and Stripe price ids come from the stored item, never from the request.
    """
    buyer, phone = _buyer(request)

    products: list[OrderProduct] = []
    seen: set[str] = set()
    for selection in request.items:
        ksuid = selection.ksuid.strip()
        if not ksuid or ksuid in seen:
            raise OrderValidationError("A shop item is repeated or missing.")
        seen.add(ksuid)
        tier = selection.price_tier.value

        item = table.get_item(
            Key={"PK": f"ITEM#{ksuid}", "SK": f"ORG#{organisation_slug}"},
            ConsistentRead=True,
        ).get("Item")
        if not item or item.get("status") != "live":
            raise OrderValidationError("A selected item is unavailable.")
        # As isSoldOnItsOwn in the frontend: no primary price means it's only sold in a pass.
        if item.get("not_purchaseable") is True or (_stored_price(item, "primary_price") or 0) <= 0:
            raise OrderValidationError(f"{item.get('name') or 'This item'} can only be bought as part of a pass.")
        # The other prices are only offered when they're named, so the buyer can tell them apart.
        if tier != "primary" and not (item.get(f"{tier}_price_name") or "").strip():
            raise OrderValidationError("The selected price isn't available.")

        amount = item.get(f"{tier}_price")
        price_id = item.get(f"stripe_{tier}_price_id") or (item.get("stripe_price_id") if tier == "primary" else None)
        if (
            not isinstance(amount, (int, Decimal))
            or isinstance(amount, bool)
            or amount < 0
            or amount != int(amount)
            or not isinstance(price_id, str)
            or not price_id.strip()
        ):
            raise OrderValidationError(f"{item.get('name') or 'This item'} has no valid published price.")

        products.append(OrderProduct(
            ksuid=ksuid,
            entity_type="ITEM",
            name=item["name"],
            price_id=price_id,
            unit_amount=int(amount),
            price_tier=tier,
        ))

    _require_checkout_account(table, organisation_slug)

    return CheckoutOrder(
        organisation=organisation_slug,
        buyer_name=buyer.name,
        buyer_email=buyer.email,
        buyer_phone=phone,
        shop_items=products,
        subtotal=sum(product.unit_amount for product in products),
    )


def build_checkout_order(
    table,
    organisation_slug: str,
    request: ValidateCheckoutOrderRequest | CreateCheckoutRequest,
) -> CheckoutOrder:
    buyer, phone = _buyer(request)

    event_ksuid = (request.event_ksuid or "").strip()
    if not event_ksuid or not request.tickets:
        raise OrderValidationError("An event and at least one ticket are required.")

    event_key = f"EVENT#{event_ksuid}"
    event = table.get_item(
        Key={"PK": event_key, "SK": event_key}, ConsistentRead=True
    ).get("Item")
    if not event:
        raise OrderNotFoundError("Event not found.")
    if event.get("booking_mode") not in (None, "hosted"):
        # An external or listing-only event: its tickets are sold somewhere else.
        raise OrderNotSoldHereError("Tickets for this event are not sold here.")
    if event.get("status") != "live":
        raise OrderValidationError("This event is not available for checkout.")

    # This is a snapshot only. The payment phase must reserve capacity atomically.
    remaining_capacity = event.get("remaining_capacity")
    if remaining_capacity is None or remaining_capacity < len(request.tickets):
        raise OrderCapacityError("Not enough tickets remaining.")

    product_cache: dict[tuple[str, str], dict] = {}

    def get_product(entity_type: str, ksuid: str) -> dict:
        key = (entity_type, ksuid)
        if key not in product_cache:
            product_cache[key] = _read_product(table, event_ksuid, entity_type, ksuid)
        return product_cache[key]

    tickets: list[OrderTicket] = []
    ticket_ids: set[str] = set()
    for ticket in request.tickets:
        ticket_id = ticket.ticket_id.strip()
        if not ticket_id or ticket_id in ticket_ids:
            raise OrderValidationError("Ticket IDs must be non-empty and unique.")
        ticket_ids.add(ticket_id)
        holder = _contact(ticket.holder.name, ticket.holder.email)
        tier = ticket.tier.value
        if not ticket.products:
            raise OrderValidationError("Each ticket must contain a product.")

        products: list[OrderProduct] = []
        seen: set[tuple[str, str]] = set()
        for selection in ticket.products:
            entity_type = selection.entity_type.value
            ksuid = selection.ksuid.strip()
            key = (entity_type, ksuid)
            if not ksuid or key in seen:
                raise OrderValidationError("A product is repeated or missing on a ticket.")
            seen.add(key)
            product = get_product(entity_type, ksuid)
            if entity_type == "ITEM" and (
                product.get("not_purchaseable") is True or (_stored_price(product, "primary_price") or 0) <= 0
            ):
                raise OrderValidationError("This item can only be bought in a bundle.")

            includes = list(dict.fromkeys(product.get("includes") or [])) if entity_type == "BUNDLE" else []
            for included_id in includes:
                _read_included_item(table, organisation_slug, event_ksuid, included_id)

            amount, price_id = _resolve_price(product, tier)
            products.append(OrderProduct(
                ksuid=ksuid,
                entity_type=entity_type,
                name=product["name"],
                price_id=price_id,
                unit_amount=amount,
                includes=includes,
            ))
        tickets.append(OrderTicket(
            ticket_id=ticket_id,
            tier=tier,
            holder=holder,
            products=products,
            total=sum(product.unit_amount for product in products),
        ))

    _require_checkout_account(table, organisation_slug)

    subtotal = sum(ticket.total for ticket in tickets)

    return CheckoutOrder(
        organisation=organisation_slug,
        event_ksuid=event_ksuid,
        event=event,
        buyer_name=buyer.name,
        buyer_email=buyer.email,
        buyer_phone=phone,
        tickets=tickets,
        subtotal=subtotal,
    )

def build_stripe_line_items(order: CheckoutOrder) -> list[dict]:
    if order.shop_items:
        return [
            {
                "price": product.price_id,
                "quantity": 1,
                "metadata": {
                    "ksuid": product.ksuid,
                    "entity_type": product.entity_type,
                    "name": product.name,
                    "price_tier": product.price_tier,
                },
            }
            for product in order.shop_items
        ]
    return [
        {
            "price": product.price_id,
            "quantity": 1,
            "metadata": {
                "ticket_id": ticket.ticket_id,
                "tier": ticket.tier,
                "ksuid": product.ksuid,
                "entity_type": product.entity_type,
                "name": product.name,
                "holder_name": ticket.holder.name,
                "holder_email": ticket.holder.email,
            },
        }
        for ticket in order.tickets
        for product in ticket.products
    ]
