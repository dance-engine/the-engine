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
});

export type EventThemeType = z.infer<typeof eventThemeSchema>;

// Define the event schema
export const eventSchema = z.object({
  entity_type: z.literal("EVENT").describe("Entity type").optional(),
  ksuid: z.string().describe("ID of the event").optional(),
  previous_event_ksuid: z.string().optional().describe("KSUID of the previous related event"),
  name: z.string().min(2, "Name must be at least 2 characters").describe("The name of the event."),
  banner: z.string().optional().describe('Appears at the top of your page'),
  logo: z.string().optional().describe('Event-specific logo displayed over the event banner'),
  theme: eventThemeSchema.optional().describe('Optional event-specific theme'),
  starts_at: z.string().refine((val) => { return val !== undefined || !isNaN(Date.parse(val))}, {
    message: "Invalid date or time",
  }).describe("Select the event start."),
  ends_at: z.string().refine((val) => { return val !== undefined || !isNaN(Date.parse(val))}, {
    message: "Invalid date or time",
  }).describe("Select the event end."),
  description: z.string().min(10, "Description must be at least 10 characters").describe("A brief description of the event."), //TODO This should deal with the fact it's a JSON  
  category: z.enum(["congress", "workshop", "party", "class", "lecture"]).array().min(1,"Must have at least one category").describe("Category"),
  // venue: z.enum(["Indoor", "Outdoor", "Virtual"]).describe("Select the type of venue."),
  location: locationSchema.describe("The event location"),
  capacity: z.coerce.number().min(1,"Capacity must be at least 1 if set").describe("Maximum number of attendees."),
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

// The main event details form leaves the nested theme to its dedicated editor page.
export const eventEditSchema = eventSchema.omit({ theme: true });

// Generate TypeScript type from the schema
export type EventType = z.infer<typeof eventSchema>;
export type EventResponseType = EventType & { status: string, items?: ItemType[], bundles?: BundleTypeExtended[] }
export type EventModelType = EventType & { items?: Record<string, ItemType>, bundles?: BundleTypeExtended[] }

const displayableStatuses = ["live", "sold_out"] as const;

export const createEvent =(eventData: EventResponseType) => {
  const event: EventModelType = {...eventData, items: {}};
  event.items = Object.fromEntries(
    Object.entries(eventData?.items || {})
      .filter(([_key, item]) => displayableStatuses.includes(item.status as typeof displayableStatuses[number]))
      .map(([_key, item]) => [item.ksuid, { ...item }])
  );
  return event
}

// Additional no validation metadata relating to how we display data in forms
export const eventMetadata = {
  ksuid: { hidden: true },
  previous_event_ksuid: { selectField: true },
  banner: { fileUploadField: 'single' },
  logo: { fileUploadField: 'single' },
  description: { richText: true },
  // description: { multiLine: true },
  starts_at: { dateField: true },
  ends_at: { dateField: true },
  category: { checkboxesField: true },
  location: {
    lat: { hidden: true},
    lng: { hidden: true }
  },
  created_at: { info: true },
  updated_at: { info: true },
  version: { info: true }
}
