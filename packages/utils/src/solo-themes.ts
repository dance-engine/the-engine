/**
 * Solo site theme definitions: the single source of truth for which themes exist
 * and who may use them. Data only (no React), so both the solo client and core can import it.
 *
 * Which theme an org is *currently* on lives in Edge Config (`solo.themes`). This file decides
 * which themes an org is *allowed* to pick.
 *
 * To add a theme: add an entry here, then (for content themes) build it in
 * apps/clients/solo/components/content/themes/<name> and register it in registry.ts.
 * To add a variant (sub-theme), list it under the theme's `variants` here and add its changes
 * to the theme's `variants` in its index.ts.
 * To add an event layout, list it under the theme's `eventLayouts` here and add it to the theme's
 * `eventLayouts` in its index.ts. Every theme can use the default theme's layouts as well as its own.
 *
 * Access:
 *   public  — any organisation can choose it.
 *   private — only the organisations listed in `orgs` can choose it.
 * Super admins can assign any theme to any organisation regardless of access.
 */

export type SoloThemeAccess =
  | { visibility: "public" }
  | { visibility: "private"; orgs: readonly string[] };

export type SoloThemeVariantDefinition = { label: string };

export type SoloEventLayoutDefinition = { label: string };

export type SoloThemeDefinition = {
  name: string;
  label: string;
  access: SoloThemeAccess;
  /**
   * Sub-themes: the theme with some parts changed (e.g. no header), keyed by variant name.
   * Each one can be chosen as "<theme>--<variant>" and has the same access as its theme.
   * The changes themselves live with the theme, in its `variants` (solo client themes/<name>/index.ts).
   */
  variants?: Record<string, SoloThemeVariantDefinition>;
  /**
   * Ways of laying out event pages that this theme adds, keyed by layout name. The default theme's are
   * available in every theme. The layouts themselves live with the theme, in its `eventLayouts`.
   */
  eventLayouts?: Record<string, SoloEventLayoutDefinition>;
};

/** Joins a theme and one of its variants into one theme name: "<theme>--<variant>". */
export const SOLO_THEME_VARIANT_SEPARATOR = "--";

/** The event layout used when none is chosen, or the chosen one isn't in the org's theme. */
export const STANDARD_EVENT_LAYOUT = "standard";

/**
 * Marks the event layout in a stored theme name: "modern-edge--event-guide". Variant names can't start with it.
 */
export const EVENT_LAYOUT_PREFIX = "event-";

const PUBLIC = { visibility: "public" } as const satisfies SoloThemeAccess;
const privateTo = (...orgs: string[]): SoloThemeAccess => ({ visibility: "private", orgs });

export const soloThemes = {
  default: {
    name: "default",
    label: "Default",
    access: PUBLIC,
    variants: {
      "no-header": { label: "No header" },
    },
    eventLayouts: {
      [STANDARD_EVENT_LAYOUT]: { label: "Standard" },
      "tabbed-selector": { label: "Tabbed selector" },
      invite: { label: "Invite" },
    },
  },
  "modern-edge": { name: "modern-edge", label: "Modern Edge", access: PUBLIC },
  "classy-candela": { name: "classy-candela", label: "Classy Candela", access: PUBLIC },
  "cool-nights": {
    name: "cool-nights",
    label: "Cool Nights",
    access: PUBLIC,
    variants: {
      christmas: { label: "Christmas" },
    },
  },
  "after-glow": { name: "after-glow", label: "After Glow", access: PUBLIC },
  ruedx: { name: "ruedx", label: "RuedX", access: privateTo("ruedx") },
  "merseyside-latin-festival": {
    name: "merseyside-latin-festival",
    label: "Merseyside Latin Festival",
    access: privateTo("merseyside-latin-festival"),
    variants: {
      "no-header": { label: "No header" },
    },
  },
  // demo has it to show to the congress.
  "newcastle-salsa-congress": {
    name: "newcastle-salsa-congress",
    label: "Newcastle Salsa Congress",
    access: privateTo("newcastle-salsa-congress", "demo"),
  },
} as const satisfies Record<string, SoloThemeDefinition>;

/** A theme's own name, without any variant. */
export type SoloThemeName = keyof typeof soloThemes;

/** The variant names a theme defines (never when it has none). */
export type SoloThemeVariantName<N extends SoloThemeName> = (typeof soloThemes)[N] extends {
  variants: infer V;
}
  ? Extract<keyof V, string>
  : never;

/** The event layout names a theme adds (never when it has none). */
export type SoloEventLayoutName<N extends SoloThemeName> = (typeof soloThemes)[N] extends {
  eventLayouts: infer L;
}
  ? Extract<keyof L, string>
  : never;

/**
 * Splits a theme name as stored in Edge Config, "<theme>--<variant>--event-<layout>", into its parts.
 * The variant and the event layout are both optional.
 */
export const splitSoloThemeName = (
  name: string,
): { theme: string; variant: string | null; eventLayout: string | null } => {
  const [theme = "", ...rest] = name.split(SOLO_THEME_VARIANT_SEPARATOR);
  const eventLayout = rest.at(-1)?.startsWith(EVENT_LAYOUT_PREFIX)
    ? rest.pop()!.slice(EVENT_LAYOUT_PREFIX.length)
    : null;
  return { theme, variant: rest.join(SOLO_THEME_VARIANT_SEPARATOR) || null, eventLayout };
};

/** The opposite of splitSoloThemeName. The standard event layout is left out of the name. */
export const joinSoloThemeName = ({
  theme,
  variant,
  eventLayout,
}: {
  theme: string;
  variant?: string | null;
  eventLayout?: string | null;
}): string =>
  [
    theme,
    variant,
    eventLayout && eventLayout !== STANDARD_EVENT_LAYOUT && `${EVENT_LAYOUT_PREFIX}${eventLayout}`,
  ]
    .filter(Boolean)
    .join(SOLO_THEME_VARIANT_SEPARATOR);

/**
 * Every theme an org can be put on, in display order: each theme followed by its variants.
 * A variant is listed under its full name ("<theme>--<variant>") with its theme's access.
 */
export const soloThemeList: readonly SoloThemeDefinition[] = (
  Object.values(soloThemes) as SoloThemeDefinition[]
).flatMap((theme) => [
  { name: theme.name, label: theme.label, access: theme.access },
  ...Object.entries(theme.variants ?? {}).map(([variant, definition]) => ({
    name: `${theme.name}${SOLO_THEME_VARIANT_SEPARATOR}${variant}`,
    label: `${theme.label} – ${definition.label}`,
    access: theme.access,
  })),
]);

/** Looks up a theme or variant by its full name. */
export const getSoloTheme = (name: string): SoloThemeDefinition | undefined =>
  soloThemeList.find((theme) => theme.name === name);

/** True when the theme exists and is public, or is private and lists this org. */
export const canOrgUseTheme = (org: string, name: string): boolean => {
  const theme = getSoloTheme(name);
  if (!theme) return false;
  return theme.access.visibility === "public" || theme.access.orgs.includes(org);
};

/** Themes an organisation may choose from, in display order (variants listed after their theme). */
export const getThemesForOrg = (org: string): SoloThemeDefinition[] =>
  soloThemeList.filter((theme) => canOrgUseTheme(org, theme.name));

/** Like getThemesForOrg, but one entry per theme with its variants kept on it (for a theme → variant picker). */
export const getThemeGroupsForOrg = (org: string): SoloThemeDefinition[] =>
  (Object.values(soloThemes) as SoloThemeDefinition[]).filter((theme) => canOrgUseTheme(org, theme.name));

/**
 * The event layouts that can be chosen with a theme: the default theme's, then the theme's own.
 * Takes a full theme name; a variant has the same layouts as its theme.
 */
export const getEventLayoutsForTheme = (name: string): { name: string; label: string }[] => {
  const { theme } = splitSoloThemeName(name);
  const own = (Object.values(soloThemes) as SoloThemeDefinition[]).find((entry) => entry.name === theme);
  const layouts: Record<string, SoloEventLayoutDefinition> = {
    ...soloThemes.default.eventLayouts,
    ...own?.eventLayouts,
  };
  return Object.entries(layouts).map(([layout, { label }]) => ({ name: layout, label }));
};
