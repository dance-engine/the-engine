// Looks the default theme shares between sections. Other themes that keep the default's style (modern-edge,
// merseyside-latin-festival) import these too.

/** "Label above heading": small spaced capitals in the text colour, a little faded. */
export const defaultEyebrow = "mb-2 text-sm font-bold uppercase tracking-[0.15em] opacity-75";

/** A hero's "Primary" button: the org's primary colour, like the call-to-action button. */
export const defaultPrimaryButton =
  "inline-flex rounded-lg bg-[var(--org-custom-primary,#ce037d)] px-5 py-3 font-semibold text-[var(--org-custom-primary-text,white)] transition hover:brightness-90";

/** A text section's "Secondary" button: an outline in the text colour, so it works on any background. */
export const defaultOutlineButton =
  "inline-flex rounded-lg border border-current px-5 py-3 font-semibold transition hover:opacity-75";

/**
 * A hero's "Secondary" button: an outline over the hero photo in the hero's text colour (white unless the org's
 * main section colour is a light one), filling with that colour on hover.
 */
export const defaultSecondaryButton =
  "inline-flex rounded-lg border border-[color-mix(in_srgb,var(--org-custom-background-dark-text,var(--color-white))_70%,transparent)] px-5 py-3 font-semibold text-[var(--org-custom-background-dark-text,var(--color-white))] transition hover:bg-[var(--org-custom-background-dark-text,var(--color-white))] hover:text-[var(--org-custom-background-dark,var(--color-slate-950))]";

// ---- Colour areas ------------------------------------------------------------------------------------------
// Each part of the default theme takes one of the org's colours (core app → Theme), falling back to the theme's
// own: the page (white), cards and pale panels (slate-50/100), the main section (navy hero, events and
// call-to-action bands). Text follows the colour it sits on, in this order: the section's "Background colour"
// chosen in Sanity (--section-fg, --section-muted, --section-border), then the area's org colour (--area-text,
// --area-muted, --area-border, only set when the org has set that colour), then the theme's usual text colour.

/** On an element painted in the page colour: its text partners become the area's. */
export const pageArea =
  "[--area-text:var(--org-custom-background-light-text)] [--area-muted:var(--org-custom-background-light-muted)] [--area-border:var(--org-custom-background-light-border)]";

/** On an element painted in the card colour: its text partners become the area's. */
export const cardArea =
  "[--area-text:var(--org-custom-surface-light-text)] [--area-muted:var(--org-custom-surface-light-muted)] [--area-border:var(--org-custom-surface-light-border)]";

/** Text in an area: the section's colour if one was chosen, then the area's, then the theme's usual slate-950. */
export const areaText = "text-(--section-fg,var(--area-text,var(--color-slate-950)))";

/** Secondary text in an area, with the theme's usual slate-600. */
export const areaMutedText = "text-(--section-muted,var(--area-muted,var(--color-slate-600)))";

/** Lines in an area, with the theme's usual slate-200. */
export const areaBorder = "border-(--section-border,var(--area-border,var(--color-slate-200)))";

/**
 * Rich text (.prose) in an area: goes on the .prose element, in place of prose-slate's fixed greys. Without an
 * org or section colour each value is prose-slate's own, so nothing changes until a colour is set.
 */
export const areaProse = [
  "prose",
  "[--tw-prose-body:var(--section-fg,var(--area-text,var(--color-slate-700)))]",
  "[--tw-prose-headings:var(--section-fg,var(--area-text,var(--color-slate-900)))]",
  "[--tw-prose-lead:var(--section-fg,var(--area-text,var(--color-slate-600)))]",
  "[--tw-prose-links:var(--section-fg,var(--area-text,var(--color-slate-900)))]",
  "[--tw-prose-bold:var(--section-fg,var(--area-text,var(--color-slate-900)))]",
  "[--tw-prose-quotes:var(--section-fg,var(--area-text,var(--color-slate-900)))]",
  "[--tw-prose-counters:var(--section-muted,var(--area-muted,var(--color-slate-500)))]",
  "[--tw-prose-bullets:var(--section-muted,var(--area-muted,var(--color-slate-300)))]",
  "[--tw-prose-captions:var(--section-muted,var(--area-muted,var(--color-slate-500)))]",
  "[--tw-prose-quote-borders:var(--section-border,var(--area-border,var(--color-slate-200)))]",
  "[--tw-prose-hr:var(--section-border,var(--area-border,var(--color-slate-200)))]",
  "[--tw-prose-th-borders:var(--section-border,var(--area-border,var(--color-slate-300)))]",
  "[--tw-prose-td-borders:var(--section-border,var(--area-border,var(--color-slate-200)))]",
].join(" ");

/** The main section colour (hero, events, call to action), with the default theme's navy. */
export const mainSectionBackground = "bg-[var(--org-custom-background-dark,#01164d)]";

/** Text on the main section colour: white unless the org's main section colour is a light one. */
export const mainSectionText = "text-[var(--org-custom-background-dark-text,var(--color-white))]";

/** Secondary text on the main section colour, with the default theme's white at 80%. */
export const mainSectionMutedText = "text-[var(--org-custom-background-dark-muted,rgb(255_255_255/0.8))]";

/**
 * Rich text (.prose) on the main section colour, in place of prose-invert: the org colour's text partners when
 * it's set, otherwise prose-invert's own colours (the --tw-prose-invert-* values .prose defines).
 */
export const mainSectionProse = [
  "prose",
  "[--tw-prose-body:var(--org-custom-background-dark-muted,var(--tw-prose-invert-body))]",
  "[--tw-prose-headings:var(--org-custom-background-dark-text,var(--tw-prose-invert-headings))]",
  "[--tw-prose-lead:var(--org-custom-background-dark-muted,var(--tw-prose-invert-lead))]",
  "[--tw-prose-links:var(--org-custom-background-dark-text,var(--tw-prose-invert-links))]",
  "[--tw-prose-bold:var(--org-custom-background-dark-text,var(--tw-prose-invert-bold))]",
  "[--tw-prose-quotes:var(--org-custom-background-dark-text,var(--tw-prose-invert-quotes))]",
  "[--tw-prose-counters:var(--org-custom-background-dark-muted,var(--tw-prose-invert-counters))]",
  "[--tw-prose-bullets:var(--org-custom-background-dark-muted,var(--tw-prose-invert-bullets))]",
  "[--tw-prose-captions:var(--org-custom-background-dark-muted,var(--tw-prose-invert-captions))]",
  "[--tw-prose-quote-borders:var(--org-custom-background-dark-border,var(--tw-prose-invert-quote-borders))]",
  "[--tw-prose-hr:var(--org-custom-background-dark-border,var(--tw-prose-invert-hr))]",
].join(" ");

/** The header colour: the logo band above the menu. Falls back to the alternate section colour, then black. */
export const headerBackground = "bg-[var(--org-custom-header,var(--org-custom-surface-dark,var(--color-black)))]";

/** Text on the header colour. */
export const headerText = "text-[var(--org-custom-header-text,var(--org-custom-surface-dark-text,var(--color-white)))]";

/** The alternate section colour (black bands: callouts), with black as the default. */
export const altSectionBackground = "bg-[var(--org-custom-surface-dark,var(--color-black))]";

/** Text on the alternate section colour: white unless the org's alternate section colour is a light one. */
export const altSectionText = "text-[var(--org-custom-surface-dark-text,var(--color-white))]";

/** Rich text on the alternate section colour, as mainSectionProse. */
export const altSectionProse = [
  "prose",
  "[--tw-prose-body:var(--org-custom-surface-dark-muted,var(--tw-prose-invert-body))]",
  "[--tw-prose-headings:var(--org-custom-surface-dark-text,var(--tw-prose-invert-headings))]",
  "[--tw-prose-lead:var(--org-custom-surface-dark-muted,var(--tw-prose-invert-lead))]",
  "[--tw-prose-links:var(--org-custom-surface-dark-text,var(--tw-prose-invert-links))]",
  "[--tw-prose-bold:var(--org-custom-surface-dark-text,var(--tw-prose-invert-bold))]",
  "[--tw-prose-quotes:var(--org-custom-surface-dark-text,var(--tw-prose-invert-quotes))]",
  "[--tw-prose-counters:var(--org-custom-surface-dark-muted,var(--tw-prose-invert-counters))]",
  "[--tw-prose-bullets:var(--org-custom-surface-dark-muted,var(--tw-prose-invert-bullets))]",
  "[--tw-prose-captions:var(--org-custom-surface-dark-muted,var(--tw-prose-invert-captions))]",
  "[--tw-prose-quote-borders:var(--org-custom-surface-dark-border,var(--tw-prose-invert-quote-borders))]",
  "[--tw-prose-hr:var(--org-custom-surface-dark-border,var(--tw-prose-invert-hr))]",
].join(" ");
