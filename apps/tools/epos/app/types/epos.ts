export type OrgPermissions = Record<string, string[]>;

export type EposEventSummary = {
  id: string;
  name: string;
  startsAt: string | null;
};

export type EventsApiEvent = {
  ksuid?: string;
  name?: string;
  starts_at?: string | null;
  status?: string | null;
  /** Missing or "hosted": we sell the tickets. "listing" / "external_tickets": sold elsewhere. */
  booking_mode?: string | null;
};

export type PublicOrganisation = {
  organisation?: string;
  name?: string;
};

export type PricingTier = "standard" | "student";

export type EposLineItem = {
  ksuid: string;
  /** ITEM and BUNDLE are the event's and make a ticket; ORG_ITEM is an organisation item, sold without one. */
  entity_type: "ITEM" | "BUNDLE" | "ORG_ITEM";
};

export type EposCustomer = {
  name: string;
  email: string;
  phone?: string;
};

export type Quote = {
  lines: Array<{ ksuid: string; entity_type: string; name: string; price_name: string; amount: number }>;
  subtotal: number;
  discount: { code: string; amount: number } | null;
  discount_error: string | null;
  total: number;
  currency: string;
};

export type Reader = {
  id: string;
  label: string | null;
  serial_number: string | null;
  device_type: string | null;
  status: "online" | "offline" | null;
  location: string | null;
  simulated: boolean;
  busy: boolean;
};

export type TerminalLocation = {
  id: string;
  display_name: string;
  address: string;
};

export type ReadersResponse = {
  readers: Reader[];
  locations: TerminalLocation[];
  test_mode: boolean;
  /** Preview only: every organisation sells through the demo org's test Stripe account. */
  shared_test_account?: boolean;
};

export type SaleStatus = "waiting" | "processing" | "succeeded" | "failed" | "canceled";

export type Sale = {
  payment_intent_id: string;
  reader_id: string;
  status: SaleStatus;
  amount?: number;
  total?: number;
  failure_message?: string | null;
  customer_name?: string | null;
  customer_email?: string | null;
  /** False for a sale of only organisation items: no ticket is sent. */
  has_ticket?: boolean;
};

/** What the customer typed on the till (GET /readers/{reader}/details). */
export type CustomerDetails = {
  reader_id: string;
  status: "waiting" | "succeeded" | "failed" | "gone" | "canceled";
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  failure_message?: string | null;
};
