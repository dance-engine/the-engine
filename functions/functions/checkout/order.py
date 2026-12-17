from decimal import Decimal
import re
from typing import Literal

from pydantic import BaseModel, Field

from _pydantic.models.checkout_models import ValidateCheckoutOrderRequest, CreateCheckoutRequest


class OrderProduct(BaseModel):
    ksuid: str
    entity_type: Literal["ITEM", "BUNDLE"]
    name: str
    price_id: str
    unit_amount: int
    includes: list[str] = Field(default_factory=list)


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
    organisation: str
    event_ksuid: str
    event: dict = Field(exclude=True, repr=False)
    buyer_name: str
    buyer_email: str
    buyer_phone: str
    tickets: list[OrderTicket]
    subtotal: int


class OrderValidationError(ValueError):
    pass


class OrderNotFoundError(OrderValidationError):
    pass


class OrderCapacityError(OrderValidationError):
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


def build_checkout_order(
    table,
    organisation_slug: str,
    request: ValidateCheckoutOrderRequest | CreateCheckoutRequest,
) -> CheckoutOrder:
    buyer = _contact(request.buyer.name, request.buyer.email)
    phone = request.buyer.phone.strip()
    if not phone:
        raise OrderValidationError("Please provide the buyer's phone number.")

    event_ksuid = request.event_ksuid.strip()
    if not event_ksuid or not request.tickets:
        raise OrderValidationError("An event and at least one ticket are required.")

    event_key = f"EVENT#{event_ksuid}"
    event = table.get_item(
        Key={"PK": event_key, "SK": event_key}, ConsistentRead=True
    ).get("Item")
    if not event:
        raise OrderNotFoundError("Event not found.")
    if event.get("status") != "live" or event.get("booking_mode") not in (None, "hosted"):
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
                product.get("not_purchaseable") is True or (product.get("primary_price") or 0) <= 0
            ):
                raise OrderValidationError("This item can only be bought in a bundle.")

            includes = list(dict.fromkeys(product.get("includes") or [])) if entity_type == "BUNDLE" else []
            for included_id in includes:
                get_product("ITEM", included_id)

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

    org_key = f"ORG#{organisation_slug}"
    organisation = table.get_item(
        Key={"PK": org_key, "SK": org_key}, ConsistentRead=True
    ).get("Item")
    if not organisation or not organisation.get("account_id"):
        raise OrderValidationError("The organisation is not configured for checkout.")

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
