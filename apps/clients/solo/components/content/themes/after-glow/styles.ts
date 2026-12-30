// Looks After Glow shares between its event pages, content pages and events listing.
//
// Content sections use the org's colours (core app → Theme) through the --org-custom-* variables. Where the org hasn't
// chosen any, those already hold the theme's own colours (the palette in ./index.ts).

/** The soft shadow under anything that sits on the page like paper. */
export const paperShadow = "shadow-[0_20px_60px_-3px_#0000001a,0_4px_14px_#00000014]";

/** A photo print. Always white: part of the theme, not one of the org's colours. */
export const print = `rounded-2xl bg-white p-2.5 ${paperShadow}`;

/**
 * One of the page's colours as a glow: evened out to a mid lightness and see-through, so a very dark or very bright
 * colour is as soft as the others, on light and dark pages alike.
 */
export const glow = (colour: string, opacity: number) =>
  `oklch(from var(${colour}) 0.75 min(c, 0.15) h / ${opacity})`;

const button =
  "inline-flex min-h-12 items-center justify-center rounded px-5 py-3 text-center font-semibold no-underline transition hover:opacity-85";

// --org-color-primary is always set, for an org that has chosen a page colour but no primary one.
export const primaryButton = `${button} bg-(--org-custom-primary,var(--org-color-primary)) text-(--org-custom-primary-text,var(--org-color-primary-text))`;

export const outlineButton = `${button} border border-current`;

/** On an element painted in the card colour: everything inside takes the card's text colours. */
export const onCard = [
  "bg-(--section-bg) text-(--section-fg)",
  "[--section-bg:var(--org-custom-surface-light,var(--color-white))]",
  "[--section-fg:var(--org-custom-surface-light-text,var(--color-slate-950))]",
  "[--section-muted:var(--org-custom-surface-light-muted,var(--color-slate-600))]",
  "[--section-border:var(--org-custom-surface-light-border,var(--color-slate-200))]",
].join(" ");

/**
 * A title's size, for a title inside an @container. It follows the container's width (cqi), so the longest word fits on
 * a line, and is smaller for a long title. `scale` is how much bigger the text is drawn than this size.
 */
export const titleSize = (title: string, { widest = 23, scale = 1 }: { widest?: number; scale?: number } = {}) => {
  const longestWord = Math.max(7, ...title.split(/\s+/).map((word) => word.length));
  const size = Math.min(title.length > 32 ? Math.min(12, widest) : widest, 157 / longestWord / scale);
  return `clamp(${(2.5 / scale).toFixed(2)}rem, ${size.toFixed(1)}cqi, 7rem)`;
};
