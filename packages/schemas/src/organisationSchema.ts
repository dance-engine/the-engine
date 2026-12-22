'use client'
import { z } from "zod";

// Define the event schema
export const organisationSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  account_id: z.string().optional().describe("The account ID of the organisation"),
  banner: z.string().optional().describe('Appears at the top of your page'),
  banner_overlay: z.string().optional().describe('Optional overlay image for the banner to improve text visibility'),
  logo: z.string().optional().describe('Appears in the top left of your page'),
  logo_secondary_url: z.string().optional().describe('Optional secondary logo variant URL'),
  logo_icon_url: z.string().optional().describe('Optional icon logo URL'),
  whatsapp_join_url: z.string().url().optional().describe('Public WhatsApp join URL for approved members'),
  css_vars: z.string().optional().describe('CSS variables for the organisation used to customise SOLO templates'),
  single_page_site: z.boolean().optional().describe('Show the website "home" page at the root address instead of the events listing'),
  checkout_version: z.string().optional().describe('Which checkout the sites show, by the date its request format was fixed (see checkoutVersion.ts). Left out, "legacy" or any other value: the checkout from before 2026-12-18. Only a super admin can change it'),
  checkout_ui_mode: z.string().optional().describe('Where buyers pay in the 2026-12-18 checkout: "embedded" (Stripe\'s form in the checkout page, the default) or "hosted" (Stripe\'s own page). Only a super admin can change it'),
  description: z.string().min(2, "Name must be at least 2 characters"),
  organisation: z.string().min(2, "Slug must be at least 2 characters").max(50, "Slug must be less than 50 characters").regex(/^[a-z0-9-]+$/, "Slug must be lowercase alphanumeric with dashes"),
  status: z.enum(["draft","active","setup","offboarding","suspended","archived"]).default("active").describe("Status of the organisation"),
  created_at: z.string().refine((val) => { return val !== undefined || !isNaN(Date.parse(val))}, {
    message: "Invalid date or time",
  }).optional().describe("Updated timstamp"),
  updated_at: z.string().refine((val) => { return val !== undefined || !isNaN(Date.parse(val))}, {
    message: "Invalid date or time",
  }).optional().describe("Updated timstamp"),
  version: z.coerce.number().optional().describe("Version Number")
});

// Generate TypeScript type from the schema
export type OrganisationType = z.infer<typeof organisationSchema>;

// Additional no validation metadata relating to how we display data in forms
export const organisationMetadata = {
  // account_id: { info: true },
  banner: { fileUploadField: 'single' },
  banner_overlay: { fileUploadField: 'single' },
  logo: { fileUploadField: 'single' },
  logo_secondary_url: { fileUploadField: 'single' },
  logo_icon_url: { fileUploadField: 'single' },
  whatsapp_join_url: {},
  single_page_site: {},
  css_vars: { info: true },
  description: { richText: true },
  organisation: { info: true }, 
  account_id: { onceOnly: true }, 
  created_at: { info: true },
  updated_at: { info: true },
  version: { info: true }
}