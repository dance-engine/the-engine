// The theme palette an organisation (or an event) chooses in core → Theme.
//
// Eight roles, each with an optional dark-mode value:
//   Brand colours   primary (anything clicked or selected), secondary (big blocks of brand colour),
//                   accent (thin lines and small marks)
//   Area colours    page, card, section_main (the prominent bands: hero, events, call to action),
//                   section_alt (the other bands: callouts, labels), header (the band at the top of the
//                   site, behind the logo; the alternate section colour when not set)
//
// Stored as colour_<role> and colour_<role>_dark, with palette_version: 2. Themes saved before the palette
// (palette_version missing) used colour_background_light/dark and colour_surface_light/dark; resolvePalette
// reads those as page/section_main/card/section_alt, so nothing changes until the theme is saved again.
// The Python side (functions/functions/email/lambda_email.py, functions/.scripts/migrate_theme_palette.py)
// repeats the same mapping: keep them in step.

export const PALETTE_VERSION = 2;

export const paletteRoles = [
  "primary",
  "secondary",
  "accent",
  "page",
  "card",
  "section_main",
  "section_alt",
  "header",
] as const;

export type PaletteRole = (typeof paletteRoles)[number];

export type PaletteColourField = `colour_${PaletteRole}` | `colour_${PaletteRole}_dark`;

export const paletteField = (role: PaletteRole, dark = false) =>
  (dark ? `colour_${role}_dark` : `colour_${role}`) as PaletteColourField;

export const paletteColourFields: PaletteColourField[] = paletteRoles.flatMap((role) => [
  paletteField(role),
  paletteField(role, true),
]);

export const paletteRoleInfo: Record<
  PaletteRole,
  { label: string; description: string; group: "brand" | "area" }
> = {
  primary: {
    label: "Primary",
    description: "Anything clicked or selected: buttons, links, the chosen ticket, prices.",
    group: "brand",
  },
  secondary: {
    label: "Secondary",
    description: "Big blocks of brand colour: feature bands, heading highlights, icon circles.",
    group: "brand",
  },
  accent: {
    label: "Accent",
    description: "Thin lines and small marks: rules, bullets, highlighted text, small capitals.",
    group: "brand",
  },
  page: {
    label: "Page",
    description: "The page background.",
    group: "area",
  },
  card: {
    label: "Card",
    description: "Cards and panels that sit on the page.",
    group: "area",
  },
  section_main: {
    label: "Main section",
    description: "The prominent bands: hero, events list, call to action, footer.",
    group: "area",
  },
  section_alt: {
    label: "Alternate section",
    description: "The other bands: callouts and labels.",
    group: "area",
  },
  header: {
    label: "Header",
    description: "The band at the top of the site, behind the logo. Uses the alternate section colour if not set.",
    group: "area",
  },
};

/** A palette as the org chose it: only the colours actually set, each #rrggbb. */
export type Palette = Partial<Record<PaletteColourField, string>>;

/** Old field names, read only for themes saved before palette_version 2. */
export const legacyPaletteMapping: Record<string, PaletteRole> = {
  colour_primary: "primary",
  colour_secondary: "secondary",
  colour_background_light: "page",
  colour_background_alt: "page",
  colour_surface_light: "card",
  colour_background_dark: "section_main",
  colour_background: "section_main",
  colour_surface_dark: "section_alt",
};

export const legacyColourFields = Object.keys(legacyPaletteMapping);

export type ThemeFields = Partial<Record<PaletteColourField, string | null>> & {
  palette_version?: number | null;
  css_vars?: string | null;
  inherit_organisation_theme?: boolean | null;
  [legacyField: string]: unknown;
};

/** #rgb or #rrggbb (with or without the #) as lower-case #rrggbb; anything else is undefined. */
export const normalizeHex = (value?: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  const prefixed = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  if (/^#[0-9a-f]{3}$/i.test(prefixed)) {
    return `#${prefixed[1]}${prefixed[1]}${prefixed[2]}${prefixed[2]}${prefixed[3]}${prefixed[3]}`.toLowerCase();
  }
  return /^#[0-9a-f]{6}$/i.test(prefixed) ? prefixed.toLowerCase() : undefined;
};

const isPaletteVersion = (theme: ThemeFields | null | undefined) =>
  Number(theme?.palette_version ?? 0) >= PALETTE_VERSION;

/**
 * The colours a stored theme sets, in palette roles. A theme saved before the palette is read through
 * legacyPaletteMapping (the first old name found for a role wins: colour_background_light before
 * colour_background_alt). Legacy themes have no dark values: dark mode is worked out where it's used.
 */
export const resolvePalette = (theme: ThemeFields | null | undefined): Palette => {
  if (!theme) return {};
  const palette: Palette = {};

  if (isPaletteVersion(theme)) {
    paletteColourFields.forEach((field) => {
      const value = normalizeHex(theme[field]);
      if (value) palette[field] = value;
    });
    return palette;
  }

  Object.entries(legacyPaletteMapping).forEach(([legacyField, role]) => {
    const field = paletteField(role);
    const value = normalizeHex(theme[legacyField]);
    if (value && !palette[field]) palette[field] = value;
  });
  return palette;
};

/**
 * A stored theme in the palette format, for the editor to load and the migration to write.
 * Colours come from resolvePalette; css_vars and inherit_organisation_theme are kept.
 */
export const upgradeTheme = (theme: ThemeFields | null | undefined): ThemeFields => {
  const upgraded: ThemeFields = { ...resolvePalette(theme), palette_version: PALETTE_VERSION };
  if (typeof theme?.css_vars === "string" && theme.css_vars.trim()) upgraded.css_vars = theme.css_vars;
  if (typeof theme?.inherit_organisation_theme === "boolean") {
    upgraded.inherit_organisation_theme = theme.inherit_organisation_theme;
  }
  return upgraded;
};

/**
 * An event's palette over its organisation's: the event's colours win, and the organisation fills the rest
 * unless the event turns inherit_organisation_theme off. Each side may be stored in either format.
 */
export const mergePalettes = (
  organisationTheme: ThemeFields | null | undefined,
  eventTheme: ThemeFields | null | undefined,
): Palette => {
  const inherit = eventTheme?.inherit_organisation_theme !== false;
  const organisation = inherit ? resolvePalette(organisationTheme) : {};
  const event = resolvePalette(eventTheme);
  // A colour the event sets replaces the organisation's in dark mode too, unless the event sets a dark value:
  // the organisation's dark value was chosen to go with its own colour, not the event's.
  paletteRoles.forEach((role) => {
    if (event[paletteField(role)]) delete organisation[paletteField(role, true)];
  });
  return { ...organisation, ...event };
};

/** Colours that only go with another one: a theme's default isn't used for them if that one has been chosen. */
const goesWith: Partial<Record<PaletteRole, PaletteRole>> = {
  primary: "page",
  card: "page",
  section_alt: "section_main",
  // A header nobody chose takes the alternate section colour.
  header: "section_alt",
};

/**
 * A site theme's own colours under the chosen ones, for roles nobody chose. Each role is taken whole, so a
 * chosen colour never gets the theme's dark value.
 */
export const withDefaultPalette = (chosen: Palette, defaults: Palette | null | undefined): Palette => {
  if (!defaults) return chosen;
  const isChosen = (role: PaletteRole) => Boolean(chosen[paletteField(role)] || chosen[paletteField(role, true)]);
  const palette = { ...chosen };
  paletteRoles.forEach((role) => {
    const partner = goesWith[role];
    if (isChosen(role) || (partner && isChosen(partner))) return;
    for (const field of [paletteField(role), paletteField(role, true)]) {
      if (defaults[field]) palette[field] = defaults[field];
    }
  });
  return palette;
};

// ---- Colour maths ----------------------------------------------------------------------------------------

type RGB = { r: number; g: number; b: number };

const clamp = (value: number, min = 0, max = 255) => Math.min(max, Math.max(min, Math.round(value)));

export const toRgb = (value: string): RGB => {
  const hex = normalizeHex(value) || "#000000";
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  };
};

const toHex = ({ r, g, b }: RGB) =>
  `#${clamp(r).toString(16).padStart(2, "0")}${clamp(g).toString(16).padStart(2, "0")}${clamp(b).toString(16).padStart(2, "0")}`;

/** from mixed towards to by weight (0 = from, 1 = to). */
export const mix = (from: string, to: string, weight: number) => {
  const a = toRgb(from);
  const b = toRgb(to);
  return toHex({
    r: a.r + (b.r - a.r) * weight,
    g: a.g + (b.g - a.g) * weight,
    b: a.b + (b.b - a.b) * weight,
  });
};

export const withAlpha = (value: string, alpha: number) => {
  const { r, g, b } = toRgb(value);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

export const luminance = (value: string) => {
  const { r, g, b } = toRgb(value);
  const channel = (channelValue: number) => {
    const normalized = channelValue / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

export const contrastRatio = (a: string, b: string) => {
  const lighter = Math.max(luminance(a), luminance(b));
  const darker = Math.min(luminance(a), luminance(b));
  return (lighter + 0.05) / (darker + 0.05);
};

export const isDark = (value: string) => luminance(value) < 0.42;

export const INK = "#0f172a";

/** White or near-black, whichever contrasts more with the given background. */
export const readableText = (background: string) =>
  contrastRatio("#ffffff", background) >= contrastRatio(INK, background) ? "#ffffff" : INK;

/** Secondary text on a background: its readable text pulled towards the background. */
export const mutedText = (background: string, text = readableText(background)) =>
  mix(text, background, isDark(background) ? 0.3 : 0.42);

/**
 * A brand colour adjusted to stay visible as text or thin lines on a background (3:1, the bar for large text
 * and UI parts): unchanged when it already is, otherwise moved towards that background's readable text
 * until it is.
 */
export const readableOn = (colour: string, background: string) => {
  if (contrastRatio(colour, background) >= 3) return colour;
  const target = readableText(background);
  for (let weight = 0.1; weight < 1; weight += 0.1) {
    const candidate = mix(colour, target, weight);
    if (contrastRatio(candidate, background) >= 3) return candidate;
  }
  return target;
};

// ---- Live preview ----------------------------------------------------------------------------------------
// The core theme editor shows the org's site in an iframe with the colours being edited. They travel as a
// query parameter (THEME_PREVIEW_PARAM), so every page the visitor opens in the frame is rendered with them,
// and by postMessage when they change. Only palette colours are carried: nothing else of the theme (no CSS).

export const THEME_PREVIEW_PARAM = "theme-preview";
/** An event's colours, when its theme is what's being edited: THEME_PREVIEW_PARAM is then the org's saved ones. */
export const THEME_PREVIEW_EVENT_PARAM = "theme-preview-event";
/** The site theme being tried out, by its full name (see solo-themes.ts), in place of the org's saved one. */
export const THEME_PREVIEW_NAME_PARAM = "theme-preview-name";
export const THEME_PREVIEW_MESSAGE = "dance-engine:theme-preview";
export const THEME_PREVIEW_READY_MESSAGE = "dance-engine:theme-preview-ready";
export type ThemePreviewScheme = "system" | "light" | "dark";

/** Keeps only valid palette colours. */
export const sanitizePalette = (value: unknown): Palette => {
  if (!value || typeof value !== "object") return {};
  const palette: Palette = {};
  paletteColourFields.forEach((field) => {
    const colour = normalizeHex((value as Record<string, unknown>)[field]);
    if (colour) palette[field] = colour;
  });
  return palette;
};

/** A palette as a URL-safe string (base64url of its JSON). */
export const encodePalette = (palette: Palette) =>
  btoa(JSON.stringify(sanitizePalette(palette))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** The palette in a string from encodePalette, or null if it isn't one. */
export const decodePalette = (encoded: string | null | undefined): Palette | null => {
  if (!encoded || encoded.length > 2000) return null;
  try {
    const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    return sanitizePalette(JSON.parse(atob(base64)));
  } catch {
    return null;
  }
};
