import type { CSSProperties } from "react";
import { mutedText, readableText, withAlpha } from "@dance-engine/ui/theme/palette";

// Looks the glitter ball theme shares between its content pages, event pages and events listing.
//
// The dark room belongs to the theme: page, cards and bands are always these colours, whatever the org has chosen, as
// the glitter ball and its light rays only work on black. So are the header and the logo. The brand colours (primary,
// secondary, accent) are the org's.

/** The room. Also the area colours of the theme's palette (./index.ts). */
export const room = {
  page: "#07060d",
  card: "#16121f",
  sectionMain: "#100a1c",
  sectionAlt: "#1d1030",
};

const area = (variable: string, colour: string) => {
  const text = readableText(colour);
  return {
    [variable]: colour,
    [`${variable}-text`]: text,
    [`${variable}-muted`]: mutedText(colour, text),
    [`${variable}-border`]: withAlpha(text, 0.18),
  };
};

/** A brand colour light enough to read on the room's dark colours. */
const readableInRoom = (variable: string) => `oklch(from var(${variable}) max(l, 0.7) c h)`;

/** For content pages: the room's colours in place of the org's (see lib/orgColourCss.ts for the names). */
export const contentRoom = {
  ...area("--org-custom-background-light", room.page),
  ...area("--org-custom-surface-light", room.card),
  ...area("--org-custom-background-dark", room.sectionMain),
  ...area("--org-custom-surface-dark", room.sectionAlt),
} as CSSProperties;

/** The same for event pages, which have their own names for the colours (packages/ui organisationTheme.ts). */
export const eventRoom = {
  ...area("--area-page", room.page),
  ...area("--area-card", room.card),
  ...area("--area-section-main", room.sectionMain),
  ...area("--area-section-alt", room.sectionAlt),
  "--brand-primary-on-page": readableInRoom("--brand-primary"),
  "--brand-primary-on-card": readableInRoom("--brand-primary"),
  "--brand-secondary-on-page": readableInRoom("--brand-secondary"),
  "--brand-secondary-on-card": readableInRoom("--brand-secondary"),
  "--brand-accent-on-page": readableInRoom("--brand-accent"),
  "--brand-accent-on-card": readableInRoom("--brand-accent"),
  backgroundColor: "var(--area-page)",
  color: "var(--area-page-text)",
} as CSSProperties;

/** White brush lettering with a pink glow, as in the congress logo. */
export const brushTitle =
  "font-glitter-brush font-normal leading-[1.05] text-balance text-white [overflow-wrap:anywhere] [text-shadow:0_0_3px_rgb(40_0_30/0.8),0_0_14px_rgb(255_20_150/0.85),0_0_42px_rgb(235_0_130/0.7)]";

/** Tall, narrow hand-drawn capitals, as under the logo's lettering. */
export const headingsInCapitals =
  "[&_h2]:font-glitter-caps [&_h2]:font-bold [&_h2]:uppercase [&_h2]:tracking-[0.02em] [&_h2]:leading-none [&_h2]:text-balance";

/** The light rays' colours as a thin line. */
export const rainbowLine =
  "bg-[linear-gradient(90deg,#17d9c5,#7b2ff7,#ff1f8f,#ff2d3d,#ffa62b,#ffd23f,#17d9c5)]";

/** A dark card with a faint light edge. Everything inside takes the card's text colours. */
export const roomCard = [
  "rounded-2xl ring-1 ring-white/12 shadow-[0_24px_60px_-20px_#000]",
  "bg-(--org-custom-surface-light) text-(--section-fg)",
  "[--section-bg:var(--org-custom-surface-light)] [--section-fg:var(--org-custom-surface-light-text)]",
  "[--section-muted:var(--org-custom-surface-light-muted)] [--section-border:var(--org-custom-surface-light-border)]",
].join(" ");

const button =
  "inline-flex min-h-12 items-center justify-center rounded-full px-7 py-3 text-center font-bold no-underline transition";

export const primaryButton = `${button} bg-(--org-custom-primary,var(--org-color-primary)) text-(--org-custom-primary-text,var(--org-color-primary-text)) shadow-[0_0_32px_-4px_var(--org-custom-primary,var(--org-color-primary))] hover:brightness-110`;

export const outlineButton = `${button} border border-current hover:bg-white/10`;
