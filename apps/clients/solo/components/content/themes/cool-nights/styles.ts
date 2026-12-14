import { sectionBackground } from "../shared";

// cool-nights: a night-out-in-the-city look. Deep navy and warm cream, a confident red for anything clicked,
// tight bold Inter headings with small red capitals above them, rounded cards and soft navy shadows.
//
// Colours come from the org's theme (core app → Theme), each falling back to the Cool Nights palette in globals.css:
//   --cn-dark          background dark   header, hero, and the colour of headings on light areas
//   --cn-light         background light  the page
//   --cn-surface-light surface light     cards: the fact strip, feature cards, teacher cards, the callout card
//   --cn-surface-dark  surface dark      not painted by the theme; offered as a section "Background colour"
//   --cn-navy          secondary         not painted by the theme; offered as a section "Background colour"
//   --cn-action        primary           buttons, links, small capitals (kickers), numbers and the call-to-action band
//
// Text colour is never chosen by the theme. Each colour above has a "-text" partner: the readable text
// (white or near-black) the core app works out for that colour, so text always comes from what it sits on.
//
// Two derived roles follow the area they're in (each area helper below sets them):
//   --cn-heading  headings: the dark background colour on light areas, the area's own text colour elsewhere
//   --cn-kicker   small capitals above headings: the primary colour, except a lighter tint of it in the hero (as on
//                 the original site) and the band's own text colour on primary-coloured areas
//
// The header sits outside the page shell, so both apply these variables.
export const coolNightsColourVariables = [
  "[--cn-dark:var(--org-custom-background-dark,var(--color-cool-nights-navy-deep))]",
  "[--cn-dark-text:var(--org-custom-background-dark-text,var(--color-white))]",
  "[--cn-light:var(--org-custom-background-light,var(--color-cool-nights-cream))]",
  "[--cn-light-text:var(--org-custom-background-light-text,var(--color-cool-nights-ink))]",
  "[--cn-surface-light:var(--org-custom-surface-light,var(--color-white))]",
  "[--cn-surface-light-text:var(--org-custom-surface-light-text,var(--color-cool-nights-ink))]",
  "[--cn-surface-dark:var(--org-custom-surface-dark,var(--color-cool-nights-midnight))]",
  "[--cn-surface-dark-text:var(--org-custom-surface-dark-text,var(--color-white))]",
  "[--cn-header:var(--org-custom-header,var(--cn-dark))]",
  "[--cn-header-text:var(--org-custom-header-text,var(--cn-dark-text))]",
  "[--cn-navy:var(--org-custom-secondary,var(--color-cool-nights-navy))]",
  "[--cn-navy-text:var(--org-custom-secondary-text,var(--color-white))]",
  "[--cn-action:var(--org-custom-primary,var(--color-cool-nights-red))]",
  "[--cn-action-text:var(--org-custom-primary-text,var(--color-white))]",
].join(" ");

// Areas: a background with its own text colour. They also set the --section-* variables, so default sections,
// rich text (.prose, see PageShell) and muted text inside pick up the right colours. --section-muted and the
// derived roles are redefined in each area because a custom property built from another is worked out where
// it's declared.
export const onLight =
  "bg-(--cn-light) text-(--cn-light-text) [--section-bg:var(--cn-light)] [--section-fg:var(--cn-light-text)] [--section-muted:color-mix(in_srgb,var(--cn-light-text)_70%,transparent)] [--cn-heading:var(--cn-dark)] [--cn-kicker:var(--cn-action)]";
export const onDark =
  "bg-(--cn-dark) text-(--cn-dark-text) [--section-bg:var(--cn-dark)] [--section-fg:var(--cn-dark-text)] [--section-muted:color-mix(in_srgb,var(--cn-dark-text)_76%,transparent)] [--cn-heading:var(--cn-dark-text)] [--cn-kicker:color-mix(in_oklab,var(--cn-action)_55%,var(--cn-dark-text))]";
/** The header bar: the org's header colour, the dark area when it has none. */
export const onHeader =
  "bg-(--cn-header) text-(--cn-header-text) [--section-bg:var(--cn-header)] [--section-fg:var(--cn-header-text)] [--section-muted:color-mix(in_srgb,var(--cn-header-text)_76%,transparent)] [--cn-heading:var(--cn-header-text)] [--cn-kicker:color-mix(in_oklab,var(--cn-action)_55%,var(--cn-header-text))]";
export const onAction =
  "bg-(--cn-action) text-(--cn-action-text) [--section-bg:var(--cn-action)] [--section-fg:var(--cn-action-text)] [--section-muted:color-mix(in_srgb,var(--cn-action-text)_84%,transparent)] [--cn-heading:var(--cn-action-text)] [--cn-kicker:color-mix(in_oklab,var(--cn-action)_15%,var(--cn-action-text))]";
/** Surface light, without the background (cards that paint their own, e.g. see-through feature cards). */
export const onCard =
  "text-(--cn-surface-light-text) [--section-bg:var(--cn-surface-light)] [--section-fg:var(--cn-surface-light-text)] [--section-muted:color-mix(in_srgb,var(--cn-surface-light-text)_68%,transparent)] [--cn-heading:var(--cn-dark)] [--cn-kicker:var(--cn-action)]";
export const onSurfaceLight = `bg-(--cn-surface-light) ${onCard}`;

/** Space above and below a full-width section (the original site's .section padding). */
export const sectionPadding = "py-[clamp(4.5rem,9vw,8rem)]";

/** The tight, bold section heading. */
export const sectionHeading =
  "text-balance text-[clamp(2.15rem,5vw,4.2rem)] font-bold leading-[1.03] tracking-[-0.055em] text-(--cn-heading)";

/** Small, spaced red capitals above a heading: the "Label above heading" field and menu jump titles. */
export const kicker = "text-[0.8rem] font-extrabold uppercase tracking-[0.13em] text-(--cn-kicker)";

/** kicker for the "Label above heading" (Eyebrow), with the gap to the heading below it. */
export const eyebrow = `mb-2 ${kicker}`;

/** Rounded corners for cards and images. */
export const radius = "rounded-[1.25rem]";

/** The soft navy shadow under raised cards. */
export const raisedShadow = "shadow-[0_20px_55px_color-mix(in_srgb,var(--cn-dark)_16%,transparent)]";

/** The main button: a primary-coloured pill that lifts on hover. */
export const pillButton =
  "inline-flex min-h-12 items-center justify-center rounded-full border-2 border-(--cn-action) bg-(--cn-action) px-5 py-3 font-extrabold text-(--cn-action-text) no-underline shadow-[0_10px_30px_color-mix(in_srgb,var(--cn-action)_25%,transparent)] transition hover:-translate-y-0.5 hover:brightness-90 motion-reduce:hover:translate-y-0";

/** The quieter pill for a hero's "Secondary" button: a see-through outline in the area's text colour. */
export const ghostPillButton =
  "inline-flex min-h-12 items-center justify-center rounded-full border-2 border-[color-mix(in_srgb,var(--section-fg)_55%,transparent)] bg-[color-mix(in_srgb,var(--section-fg)_6%,transparent)] px-5 py-3 font-extrabold text-(--section-fg) no-underline backdrop-blur-sm transition hover:border-(--section-fg) hover:bg-(--section-fg) hover:text-(--section-bg)";

/** A pill in the area's text colour, for areas painted in the primary colour (or any band). */
export const invertedPillButton =
  "inline-flex min-h-12 items-center justify-center rounded-full border-2 border-(--section-fg) bg-(--section-fg) px-5 py-3 font-extrabold text-(--section-bg) no-underline transition hover:-translate-y-0.5 hover:opacity-90 motion-reduce:hover:translate-y-0";

/**
 * The "Primary" button for a section: the red pill, or the inverted pill (white on dark) when the section's
 * "Background colour" is a dark band, as on the original site's music section. On a primary-coloured band the red
 * pill already turns into the band's text colour (sectionAccentOverrideClasses in ../shared).
 */
export function primaryButtonFor(section: unknown) {
  const band = sectionBackground(section);
  return band === "backgroundDark" || band === "surfaceDark" || band === "secondary" ? invertedPillButton : pillButton;
}

/** Primary and secondary button classes for a section, for SectionButtons and the default image-and-text layout. */
export function buttonStylesFor(section: unknown) {
  return { primary: primaryButtonFor(section), secondary: ghostPillButton };
}
