import type { PageShellProps } from "../types";
import { coolNightsColourVariables, onLight } from "./styles";

// The page is the light background with its own text colour, in Inter. Sections without their own colour
// (the default image, social and testimonial sections) read the page colours through the --section-*
// variables that onLight sets.
//
// data-cn-page hooks the spacing rules in globals.css: a menu jump title sits right on top of the next
// section's heading, and a fact strip straight after the hero rides up over the hero's bottom edge.
const shellClasses = [
  coolNightsColourVariables,
  onLight,
  "font-cool-nights",
  "[--section-border:color-mix(in_srgb,var(--cn-dark)_14%,transparent)]",
  // Inside a section given a "Background colour", headings follow that band's text colour and kickers stay the
  // full primary red, as on the original site's dark "Meet the teachers" band. On a primary band, where red would
  // vanish, sectionAccentOverrideClasses (../shared) switches kickers to the band's text colour.
  "[&_[data-section-background]]:[--cn-heading:var(--section-fg)]",
  "[&_[data-section-background]]:[--cn-kicker:var(--cn-action)]",
  // Fallbacks for a section's "Background colour" when the org hasn't set that colour: the Cool Nights palette
  // (see sectionBackgroundClasses in ../shared).
  "[--theme-fallback-primary:var(--cn-action)] [--theme-fallback-primary-text:var(--cn-action-text)]",
  "[--theme-fallback-secondary:var(--cn-navy)] [--theme-fallback-secondary-text:var(--cn-navy-text)]",
  "[--theme-fallback-background-light:var(--cn-light)] [--theme-fallback-background-light-text:var(--cn-light-text)]",
  "[--theme-fallback-background-dark:var(--cn-dark)] [--theme-fallback-background-dark-text:var(--cn-dark-text)]",
  "[--theme-fallback-surface-light:var(--cn-surface-light)] [--theme-fallback-surface-light-text:var(--cn-surface-light-text)]",
  "[--theme-fallback-surface-dark:var(--cn-surface-dark)] [--theme-fallback-surface-dark-text:var(--cn-surface-dark-text)]",
  // Tight, bold headings everywhere.
  "[&_h1]:tracking-[-0.06em] [&_h2]:tracking-[-0.055em] [&_h3]:tracking-[-0.03em]",
  // A section heading at the top of rich text (the default image-and-text section), on its own or under its
  // "Label above heading", gets the theme's big size.
  "[&_.prose>h2:first-child]:text-[clamp(2.15rem,5vw,4.2rem)] [&_.prose>h2:first-child]:leading-[1.03] [&_.prose>h2:first-child]:mt-0",
  "[&_.prose>[data-eyebrow]+h2]:text-[clamp(2.15rem,5vw,4.2rem)] [&_.prose>[data-eyebrow]+h2]:leading-[1.03] [&_.prose>[data-eyebrow]+h2]:mt-0",
  // Every "Label above heading" is a kicker, including those drawn by default-theme sections (same as ./styles kicker).
  "[&_[data-eyebrow]]:text-[0.8rem] [&_[data-eyebrow]]:font-extrabold [&_[data-eyebrow]]:uppercase [&_[data-eyebrow]]:tracking-[0.13em] [&_[data-eyebrow]]:text-(--cn-kicker) [&_[data-eyebrow]]:opacity-100 [&_[data-eyebrow]]:[text-shadow:none]",
  // Rich text (.prose) sets its own slate colours, so point those at the area's colours (set on each .prose
  // element, so they follow the area it's in). Body text is muted, as on the original site; links are primary.
  "[&_.prose]:[--tw-prose-body:var(--section-muted)]",
  "[&_.prose]:[--tw-prose-headings:var(--cn-heading)]",
  "[&_.prose]:[--tw-prose-lead:var(--section-fg)]",
  "[&_.prose]:[--tw-prose-links:var(--cn-action)]",
  "[&_.prose]:[--tw-prose-bold:var(--cn-heading)]",
  "[&_.prose]:[--tw-prose-quotes:var(--section-fg)]",
  "[&_.prose]:[--tw-prose-counters:var(--section-muted)]",
  "[&_.prose]:[--tw-prose-bullets:var(--cn-kicker)]",
  "[&_.prose]:[--tw-prose-captions:var(--section-muted)]",
  "[&_.prose]:[--tw-prose-hr:var(--section-border)]",
  "[&_.prose]:[--tw-prose-quote-borders:var(--cn-kicker)]",
  "[&_.prose]:[--tw-prose-th-borders:var(--section-border)]",
  "[&_.prose]:[--tw-prose-td-borders:var(--section-border)]",
].join(" ");

export default function PageShell({ children }: PageShellProps) {
  return <main data-cn-page="" className={shellClasses}>{children}</main>;
}
