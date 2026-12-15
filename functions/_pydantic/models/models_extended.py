from _pydantic.models.tickets_models import TicketObject as TicketBase, TicketStatus, FinancialStatus as TicketFinancialStatus, AdmissionStatus as TicketAdmissionStatus
from _pydantic.models.customers_models import CustomerObject as CustomerBase
from _pydantic.models.bundles_models import BundleObject as BundleBase, BundleObjectPublic
from _pydantic.models.items_models import ItemObject as ItemBase, ItemObjectPublic
from _pydantic.models.organisation_models import OrganisationObject as OrganisationBase, OrganisationThemeObject as OrganisationThemeBase, Status as OrganisationStatus, OrganisationObjectPublic
from _pydantic.models.events_models import EventObject as EventBase, LocationObject as LocationBase, Status as EventStatus, EventObjectPublic, BookingMode
from _pydantic.dynamodb import DynamoModel, HistoryModel
from datetime import datetime, timezone
from pydantic import model_validator, field_validator, Field
from typing import Optional, Literal
from urllib.parse import urlparse
import re

PRICING_TABLE_KEY = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
PRICING_TABLE_KEY_MAX = 64

class BundleModel(BundleBase, DynamoModel):
    organisation: str
    parent_event_ksuid: str
    created_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    updated_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    entity_type: Literal["BUNDLE"] = "BUNDLE"

    @property
    def PK(self): return f"BUNDLE#{self.ksuid}"

    @property
    def SK(self): return f"EVENT#{self.parent_event_ksuid}"

    @property
    def org_slug(self): return self._slugify(self.organisation)

    def to_public(self) -> 'BundleObjectPublic':
        return BundleObjectPublic.model_validate(self.model_dump(include=BundleObjectPublic.model_fields.keys()))

class ItemModel(ItemBase, DynamoModel):
    """
    An item belongs to an event, or to the organisation when it has no
    parent_event_ksuid (a catalogue item, such as a class pass or a t-shirt).
    """
    ksuid: str
    organisation: str
    parent_event_ksuid: Optional[str] = None
    created_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    updated_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    entity_type: Literal["ITEM"] = "ITEM"

    @property
    def PK(self): return f"ITEM#{self.ksuid}"

    @property
    def SK(self): return f"EVENT#{self.parent_event_ksuid}" if self.parent_event_ksuid else f"ORG#{self.org_slug}"

    @property
    def org_slug(self): return self._slugify(self.organisation)

    def to_public(self) -> 'ItemObjectPublic':
        return ItemObjectPublic.model_validate(self.model_dump(include=ItemObjectPublic.model_fields.keys()))

class OrganisationModel(OrganisationBase, DynamoModel):
    organisation: str
    created_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    updated_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    version: int = 0
    entity_type: Literal["ORGANISATION"] = "ORGANISATION"

    @property
    def related_entities(self):
        return {
            "THEME": ("theme", "single", OrganisationThemeModel)
        }

    @property
    def PK(self): return f"ORG#{self.org_slug}"

    @property
    def SK(self): return f"ORG#{self.org_slug}"

    @property
    def org_slug(self): return self._slugify(self.organisation)
    
    def to_public(self) -> 'OrganisationObjectPublic':
        return OrganisationObjectPublic.model_validate(self.model_dump(include=OrganisationObjectPublic.model_fields.keys()))    

class OrganisationThemeModel(OrganisationThemeBase, DynamoModel):
    organisation: str
    created_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    updated_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    entity_type: Literal["THEME"] = "THEME"

    @property
    def PK(self): return f"THEME#{self.org_slug}"

    @property
    def SK(self): return f"ORG#{self.org_slug}"

    @property
    def gsi1PK(self): return f"ORG#{self.org_slug}"

    @property
    def gsi1SK(self): return f"THEME#{self.org_slug}"

    @property
    def org_slug(self): return self._slugify(self.organisation)

class EventModel(EventBase, DynamoModel):
    organisation: str
    number_sold: int = 0
    created_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    updated_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    remaining_capacity: int = 0
    reserved: int = 0
    entity_type: Literal["EVENT"] = "EVENT"    

    @property
    def related_entities(self):
        return {
            "LOCATION": ("location", "single", LocationModel),
            "HISTORY": ("history", "list", HistoryModel),
            "ITEM": ("items", "list", ItemModel),
            "BUNDLE": ("bundles", "list", BundleModel),
            }
    
    @property
    def PK(self): return f"EVENT#{self.ksuid}"

    @property
    def SK(self): return f"EVENT#{self.ksuid}"

    @property
    def gsi1PK(self): return f"EVENTLIST#{self.org_slug}"

    @property
    def gsi1SK(self): return f"EVENT#{self.ksuid}"

    @property
    def event_slug(self): return self._slugify(self.name)

    @property
    def org_slug(self): return self._slugify(self.organisation)

    @field_validator('category', mode='before')
    @classmethod
    def ensure_list_of_enums(cls, v):
        if isinstance(v, str):
            return [v]
        if isinstance(v, list):
            return v
        raise ValueError('Invalid category format')

    @field_validator('pricing_table')
    @classmethod
    def validate_pricing_table(cls, v):
        # Items point at columns and rows by key, so keys must be unique, short slugs ('saturday', 'classes-2').
        if v is None:
            return v
        for axis in ("columns", "rows"):
            seen = set()
            for heading in getattr(v, axis) or []:
                heading.key = heading.key.strip()
                heading.title = heading.title.strip()
                if len(heading.key) > PRICING_TABLE_KEY_MAX or not PRICING_TABLE_KEY.fullmatch(heading.key):
                    raise ValueError(f"pricing_table {axis} key '{heading.key}' must be lowercase letters, numbers and dashes (at most 64)")
                if not heading.title:
                    raise ValueError(f"pricing_table {axis} '{heading.key}' needs a title")
                if heading.key in seen:
                    raise ValueError(f"pricing_table {axis} key '{heading.key}' is used twice")
                seen.add(heading.key)
        return v

    @field_validator('external_url', mode='before')
    @classmethod
    def validate_external_url(cls, v):
        # The URL ends up in an href on client sites, so only allow real https links (no javascript: etc).
        if v is None:
            return None
        if not isinstance(v, str):
            raise ValueError('external_url must be a string')
        v = v.strip()
        if v == "":
            return None
        parsed = urlparse(v)
        if parsed.scheme != "https" or not parsed.netloc:
            raise ValueError('external_url must be a full https:// link')
        return v

    @property
    def is_hosted(self) -> bool:
        """Events without a booking_mode were created before external events existed, so they are hosted."""
        return self.booking_mode in (None, BookingMode.hosted)

    @model_validator(mode="after")
    def validate_live(self) -> 'EventModel':
        if self.status == EventStatus.live:
            if self.booking_mode == BookingMode.listing:
                # A listing is a card that links away, so there's no page to describe and no capacity to sell.
                REQUIRED_FIELDS_FOR_LIVE = ["name", "starts_at", "ends_at", "external_url"]
            elif self.booking_mode == BookingMode.external_tickets:
                REQUIRED_FIELDS_FOR_LIVE = ["name", "description", "starts_at", "ends_at", "external_url"]
            else:
                REQUIRED_FIELDS_FOR_LIVE = ["name", "description", "starts_at", "ends_at", "capacity"]
            missing = []

            for field in REQUIRED_FIELDS_FOR_LIVE:
                value = self.__getattribute__(field) if field in self.model_fields.keys() else None
                if not value:
                    missing.append(field)

            if missing:
                raise ValueError(f"Cannot publish event: missing required field(s): {', '.join(missing)}")
        return self

    def to_public(self) -> 'EventObjectPublic':
        return EventObjectPublic.model_validate(self.model_dump(include=EventObjectPublic.model_fields.keys()))

class LocationModel(LocationBase, DynamoModel):
    organisation: str
    parent_event_ksuid: str
    created_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    updated_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    entity_type: Literal["LOCATION"] = "LOCATION"    

    @property
    def PK(self): return f"LOCATION#{self.ksuid}"

    @property
    def SK(self): return f"EVENT#{self.parent_event_ksuid}"
    
    @property
    def gsi1PK(self): return f"EVENTLIST#{self.org_slug}"
    
    @property
    def gsi1SK(self): return f"LOCATION#{self.ksuid}"
    
    @property
    def org_slug(self): return self._slugify(self.organisation)

class TicketCreationIdempotencyModel(DynamoModel):
    idempotency_key: str
    organisation: str
    parent_event_ksuid: str
    ticket_ksuid: str
    source_resource_type: Optional[str] = None
    source_resource_id: Optional[str] = None
    created_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    updated_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    entity_type: Literal["TICKETCREATIONIDEMPOTENCY"] = "TICKETCREATIONIDEMPOTENCY"

    @property
    def PK(self): return f"TICKETCREATIONIDEMPOTENCY#{self.idempotency_key}"

    @property
    def SK(self): return f"TICKETCREATIONIDEMPOTENCY#{self.idempotency_key}"

    @property
    def gsi1PK(self): return None

    @property
    def gsi1SK(self): return None

    @property
    def gsi2PK(self): return f"TICKET#{self.ticket_ksuid}"

    @property
    def gsi2SK(self): return f"TICKETCREATIONIDEMPOTENCY#{self.idempotency_key}"

class TicketModel(TicketBase, DynamoModel):
    """

    """
    ksuid: str
    organisation: str
    parent_event_ksuid: str
    created_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    updated_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    customer_email: str
    name_on_ticket: str
    name: str
    includes: list[str] = []
    qr_token: Optional[str] = None
    entity_type: Literal["TICKET"] = "TICKET"
    creation_idempotency: Optional[TicketCreationIdempotencyModel] = None
    # Set some explicit defaults for compatibility with older tickets
    check_in_count: Optional[int] = Field(0)
    ticket_status: TicketStatus = Field(TicketStatus.active)
    financial_status: TicketFinancialStatus = Field(TicketFinancialStatus.paid)
    admission_status: TicketAdmissionStatus = Field(TicketAdmissionStatus.not_checked_in)

    @property
    def related_entities(self):
        return {
            "TICKETCHILD": ("expanded_includes", "list", TicketChildModel),
            "TICKETCREATIONIDEMPOTENCY": ("creation_idempotency", "single", TicketCreationIdempotencyModel),
            }

    @property
    def PK(self): return f"TICKET#{self.ksuid}"

    @property
    def SK(self): return f"CUSTOMER#{self.customer_email}"
    
    @property
    def gsi1PK(self): return f"EVENT#{self.parent_event_ksuid}"
    
    @property
    def gsi1SK(self): return f"TICKET#{self.ksuid}"

    @property
    def gsi2PK(self): return f"TICKET#{self.ksuid}"
    
    @property
    def gsi2SK(self): return f"TICKET#{self.ksuid}"
    
    @property
    def org_slug(self): return self._slugify(self.organisation)

    @property
    def name_slug(self): return self._slugify(self.name)

class TicketChildModel(DynamoModel):
    child_ksuid: str
    child_type: str
    parent_ticket_ksuid: str
    organisation: str
    created_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    updated_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    name: str
    includes: Optional[list[str]] = Field(None)
    entity_type: Literal["TICKETCHILD"] = "TICKETCHILD"

    @property
    def PK(self): return f"{self.child_type}#{self.child_ksuid}"

    @property
    def SK(self): return f"TICKET#{self.parent_ticket_ksuid}"

    @property
    def gsi2PK(self): return f"TICKET#{self.parent_ticket_ksuid}"

    @property
    def gsi2SK(self): return f"{self.child_type.upper()}#{self.child_ksuid}"

    @property
    def org_slug(self): return self._slugify(self.organisation)

    @property
    def name_slug(self): return self._slugify(self.name)

class CustomerModel(CustomerBase, DynamoModel):
    organisation: str
    created_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    updated_at: datetime = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    version: int = 0
    entity_type: Literal["CUSTOMER"] = "CUSTOMER"

    @property
    def related_entities(self):
        return {
            "TICKET": ("tickets", "list", TicketModel)
            }    

    @property
    def PK(self): return f"CUSTOMER#{self.email}"

    @property
    def SK(self): return f"CUSTOMER#{self.email}"

    @property
    def gsi1PK(self): return f"CUSTOMERLIST#{self.org_slug}"
    
    @property
    def gsi1SK(self): return f"CUSTOMER#{self.email}"    

    @property
    def name_slug(self): return self._slugify(self.name)

    @property
    def org_slug(self): return self._slugify(self.organisation)
    
    def to_public(self) -> 'OrganisationObjectPublic':
        return OrganisationObjectPublic.model_validate(self.model_dump(include=OrganisationObjectPublic.model_fields.keys()))    
