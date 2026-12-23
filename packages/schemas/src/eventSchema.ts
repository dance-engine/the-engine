'use client'
import { z } from "zod";
import { locationSchema } from "./locationSchema.js";
import { ItemType, BundleTypeExtended } from "./bundleSchema.js";

export const eventThemeSchema = z.object({
  inherit_organisation_theme: z.boolean().optional(),
  css_vars: z.string().optional(),
  colour_primary: z.string().optional(),
  colour_secondary: z.string().optional(),
  colour_background_dark: z.string().optional(),
  colour_background_light: z.string().optional(),
  colour_surface_light: z.string().optional(),
  colour_surface_dark: z.string().optional(),
  // The palette (core → Theme). palette_version 2 means these are used and the colour_* fields above
  // (from before the palette) are ignored; see packages/ui/src/theme/palette.ts.
  palette_version: z.number().optional(),
  colour_accent: z.string().optional(),
  colour_page: z.string().optional(),
  colour_card: z.string().optional(),
  colour_section_main: z.string().optional(),
  colour_section_alt: z.string().optional(),
  colour_header: z.string().optional(),
  colour_primary_dark: z.string().optional(),
  colour_secondary_dark: z.string().optional(),
  colour_accent_dark: z.string().optional(),
  colour_page_dark: z.string().optional(),
  colour_card_dark: z.string().optional(),
  colour_section_main_dark: z.string().optional(),
  colour_section_alt_dark: z.string().optional(),
  colour_header_dark: z.string().optional(),
});

export type EventThemeType = z.infer<typeof eventThemeSchema>;

// Pricing table: an optional grid that lays out the event's items, e.g. days across the top and
// types (classes, workshops, party) down the side. Items sit in it by column and row key.
// Keys are readable slugs made from the title when a column or row is created, and never change,
// so renaming a title doesn't move items. Events without a pricing table show their items as a list.
export const PRICING_TABLE_KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const PRICING_TABLE_KEY_MAX = 64;

export const pricingTableHeadingSchema = z.object({
  key: z.string().max(PRICING_TABLE_KEY_MAX).regex(PRICING_TABLE_KEY_PATTERN, "Use lowercase letters, numbers and dashes"),
  title: z.string().trim().min(1, "Give it a title"),
});

export const pricingTableSchema = z.object({
  enabled: z.boolean().optional(),
  column_title: z.string().optional(),
  row_title: z.string().optional(),
  columns: z.array(pricingTableHeadingSchema).optional(),
  rows: z.array(pricingTableHeadingSchema).optional(),
});

export type PricingTableHeadingType = z.infer<typeof pricingTableHeadingSchema>;
export type PricingTableType = z.infer<typeof pricingTableSchema>;

const isHttpsUrl = (val: string) => {
  try {
    const url = new URL(val);
    return url.protocol === "https:" && Boolean(url.hostname);
  } catch {
    return false;
  }
};

// Define the event schema
export const eventSchema = z.object({
  entity_type: z.literal("EVENT").describe("Entity type").optional(),
  ksuid: z.string().describe("ID of the event").optional(),
  previous_event_ksuid: z.string().optional().describe("KSUID of the previous related event"),
  name: z.string().min(2, "Name must be at least 2 characters").describe("The name of the event."),
  banner: z.string().optional().describe('Appears at the top of your page'),
  logo: z.string().optional().describe('Event-specific logo displayed over the event banner'),
  booking_mode: z.enum(["hosted", "listing", "external_tickets"]).optional().describe("How people book. Missing means hosted."),
  // Kept a plain (refined) string rather than a union with "", because DynamicForm can only draw unwrapped types.
  // Empty is allowed here; refineEventBooking requires it for external events.
  external_url: z.string().trim().refine(
    (val) => val === "" || isHttpsUrl(val),
    { message: "Enter a full link starting with https://" },
  ).optional().describe("Link to the organiser's booking page or event site."),
  external_cta_label: z.string().max(40, "Keep the button text under 40 characters").optional().describe("Button text, e.g. 'Book on Fatsoma'."),
  theme: eventThemeSchema.optional().describe('Optional event-specific theme'),
  pricing_table: pricingTableSchema.optional().describe('Optional grid laying out the event\'s items'),
  starts_at: z.string().refine((val) => { return val !== undefined || !isNaN(Date.parse(val))}, {
    message: "Invalid date or time",
  }).describe("Select the event start."),
  ends_at: z.string().refine((val) => { return val !== undefined || !isNaN(Date.parse(val))}, {
    message: "Invalid date or time",
  }).describe("Select the event end."),
  // Required for hosted and external_tickets events, not for listings: see refineEventBooking.
  description: z.string().optional().describe("A brief description of the event."), //TODO This should deal with the fact it's a JSON  
  category: z.enum(["congress", "workshop", "party", "class", "lecture"]).array().min(1,"Must have at least one category").describe("Category"),
  // venue: z.enum(["Indoor", "Outdoor", "Virtual"]).describe("Select the type of venue."),
  // Required unless the event redirects to the organiser's site: see refineEventBooking.
  location: locationSchema.optional().describe("The event location"),
  // Required for hosted events only: see refineEventBooking.
  capacity: z.coerce.number().min(1,"Capacity must be at least 1 if set").optional().describe("Maximum number of attendees."),
  status: z.enum(["draft","live","archived", "outdated"]).default("draft").describe("Status of the organisation"),
  meta: z.record(z.union([z.string(), z.number(), z.boolean()])).optional(),
  created_at: z.string().refine((val) => { return val !== undefined || !isNaN(Date.parse(val))}, {
    message: "Invalid date or time",
  }).optional().describe("Updated timstamp"),
  updated_at: z.string().refine((val) => { return val !== undefined || !isNaN(Date.parse(val))}, {
    message: "Invalid date or time",
  }).optional().describe("Updated timstamp"),
  version: z.coerce.number().optional().describe("Version Number")
});

// Plain helpers live in eventLinks.ts, which has no 'use client', so server components can call them too.
export { isHostedEvent, getEventLink, getExternalDestination, type BookingMode } from "./eventLinks.js";
import { isHostedEvent, type BookingMode } from "./eventLinks.js";

// A listing ("Redirect to Event Site") sends people to the organiser's site, so it has no page of its own here.
const hasOwnPage = (event: { booking_mode?: BookingMode }) => event.booking_mode !== "listing";

// Cross-field rules, kept outside eventSchema because DynamicForm needs a plain z.object (it reads .shape).
// They mirror EventModel.validate_live on the API.
export const refineEventBooking = (
  event: { booking_mode?: BookingMode; external_url?: string; description?: string; capacity?: number; location?: unknown },
  ctx: z.RefinementCtx,
) => {
  const hosted = isHostedEvent(event);
  if (!hosted && !event.external_url) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["external_url"], message: "Add the link to their booking page" });
  }
  // Without a page of its own, a listing needs no description or location.
  if (hasOwnPage(event) && (event.description ?? "").length < 10) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["description"], message: "Description must be at least 10 characters" });
  }
  if (hasOwnPage(event) && !event.location) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["location"], message: "Choose a location" });
  }
  // Capacity only matters when we sell the tickets.
  if (hosted && !(typeof event.capacity === "number" && event.capacity >= 1)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["capacity"], message: "Capacity must be at least 1" });
  }
};

export const eventSchemaWithBooking = eventSchema.superRefine(refineEventBooking);

// The main event details form leaves the nested theme and pricing table to their dedicated editor pages.
export const eventEditSchema = eventSchema.omit({ theme: true, pricing_table: true });
export const eventEditSchemaWithBooking = eventEditSchema.superRefine(refineEventBooking);

// Generate TypeScript type from the schema
export type EventType = z.infer<typeof eventSchema>;
// organisation_items: the organisation's own items (not the event's) that its passes include, such as a t-shirt or a
// membership. They're only for showing what a pass includes: they aren't the event's items to pick.
export type EventResponseType = EventType & { status: string, items?: ItemType[], bundles?: BundleTypeExtended[], organisation_items?: ItemType[] }
export type EventModelType = EventType & { items?: Record<string, ItemType>, bundles?: BundleTypeExtended[], organisation_items?: Record<string, ItemType> }

const displayableStatuses = ["live", "sold_out"] as const;

export const createEvent =(eventData: EventResponseType) => {
  const byKsuid = (items?: ItemType[] | Record<string, ItemType>) => Object.fromEntries(
    Object.entries(items || {})
      .filter(([_key, item]) => displayableStatuses.includes(item.status as typeof displayableStatuses[number]))
      .map(([_key, item]) => [item.ksuid, { ...item }])
  );
  return { ...eventData, items: byKsuid(eventData?.items), organisation_items: byKsuid(eventData?.organisation_items) } as EventModelType
}

// Additional no validation metadata relating to how we display data in forms
export const eventMetadata = {
  ksuid: { hidden: true },
  previous_event_ksuid: { selectField: true },
  banner: { fileUploadField: 'single' },
  // description: { multiLine: true },
  starts_at: { dateField: true },
  ends_at: { dateField: true },
  category: { checkboxesField: true },
  // booking_mode is drawn by the edit page (BookingModePicker); these only show when they apply.
  // A listing ("Redirect to Event Site") has no page on our site, so it skips the page-only fields.
  // The logo stays for every event: cards and other listings may show it.
  logo: { fileUploadField: 'single' },
  description: { richText: true, showWhen: hasOwnPage },
  capacity: { showWhen: (values: { booking_mode?: BookingMode }) => isHostedEvent(values) },
  external_url: { showWhen: (values: { booking_mode?: BookingMode }) => !isHostedEvent(values) },
  external_cta_label: { showWhen: (values: { booking_mode?: BookingMode }) => values.booking_mode === "external_tickets" },
  location: {
    showWhen: hasOwnPage,
    lat: { hidden: true},
    lng: { hidden: true }
  },
  created_at: { info: true },
  updated_at: { info: true },
  version: { info: true }
}
