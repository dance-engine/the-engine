import { OrganisationType } from "@dance-engine/schemas/organisation";
import type { EventThemeType } from "@dance-engine/schemas/events";
import {
  type Palette,
  type PaletteRole,
  type ThemeFields,
  isDark,
  mergePalettes,
  mix,
  mutedText,
  paletteField,
  readableOn,
  readableText,
  resolvePalette,
  upgradeTheme,
  withAlpha,
  withDefaultPalette,
} from "../../theme/palette";

export { readableText } from "../../theme/palette";

/** Every palette role filled in, for one colour scheme. */
export type SchemeColours = Record<PaletteRole, string>;

export type OrganisationTheme = {
  /** The colours actually chosen (org and/or event), before defaults. */
  palette: Palette;
  light: SchemeColours;
  dark: SchemeColours;
  /** Light-scheme brand colours, for components that only need one value. */
  primary: string;
  secondary: string;
  accent: string;
  logoUrl?: string;
  logoSecondaryUrl?: string;
  logoIconUrl?: string;
  inheritOrganisationTheme: boolean;
  cssText: string;
  /**
   * The event's own theme colours (palette format, no custom CSS) as JSON, for the style element's
   * data-theme-preview-event attribute: the core theme editor's live preview lays the colours being edited
   * under them. "{}" for an organisation theme.
   */
  previewEventTheme: string;
  /** The site theme's own colours as JSON, for data-theme-preview-defaults, so the live preview falls back to them too. */
  previewDefaults: string;
};

type LogoFields = {
  logo?: string;
  logo_secondary_url?: string;
  logo_icon_url?: string;
};

const defaults = {
  primary: "#e76f51",
  secondary: "#2d5b87",
  page: "#f8fafc",
  sectionMain: "#0f172a",
};

/** A surface a touch off its background: lighter on dark, darker on light. */
const deriveSurface = (background: string) =>
  mix(background, isDark(background) ? "#ffffff" : "#000000", isDark(background) ? 0.08 : 0.04);

/**
 * Fills in every role for light and dark. Light: the chosen colour or a default. Dark: the colour's dark value
 * if one is set, otherwise the same as light (as on the Sanity pages), except the accent, which follows a dark
 * primary when it has none of its own and defaults to the primary.
 */
export const resolveSchemes = (palette: Palette): { light: SchemeColours; dark: SchemeColours } => {
  const primary = palette.colour_primary || defaults.primary;
  const secondary = palette.colour_secondary || defaults.secondary;
  const page = palette.colour_page || defaults.page;
  const sectionMain = palette.colour_section_main || defaults.sectionMain;

  const light: SchemeColours = {
    primary,
    secondary,
    accent: palette.colour_accent || primary,
    page,
    card: palette.colour_card || deriveSurface(page),
    section_main: sectionMain,
    section_alt: palette.colour_section_alt || deriveSurface(sectionMain),
    header: palette.colour_header || palette.colour_section_alt || deriveSurface(sectionMain),
  };

  const darkOf = (role: PaletteRole) => palette[paletteField(role, true)];

  const dark: SchemeColours = {
    primary: darkOf("primary") || light.primary,
    secondary: darkOf("secondary") || light.secondary,
    accent: darkOf("accent") || (palette.colour_accent ? light.accent : darkOf("primary") || light.accent),
    page: darkOf("page") || light.page,
    card: darkOf("card") || light.card,
    section_main: darkOf("section_main") || light.section_main,
    section_alt: darkOf("section_alt") || light.section_alt,
    header: darkOf("header") || (palette.colour_header ? light.header : darkOf("section_alt") || light.header),
  };

  return { light, dark };
};

const cssName = (role: PaletteRole) => role.replace("_", "-");

/**
 * One scheme's variables: each palette colour with readable partners, the same set the Sanity pages get.
 * Brand colours: --brand-<role>, -text (on the colour), -on-page and -on-card (the colour, adjusted to read as
 * text on those). Areas: --area-<role>, -text, -muted and -border, for things that sit on that area.
 */
const buildSchemeCss = (colours: SchemeColours) => {
  const { primary, secondary, accent, page, card } = colours;

  const lines = (Object.keys(colours) as PaletteRole[]).flatMap((role) => {
    const value = colours[role];
    const brand = ["primary", "secondary", "accent"].includes(role);
    const name = `--${brand ? "brand" : "area"}-${cssName(role)}`;
    const text = readableText(value);
    return brand
      ? [
          `${name}: ${value};`,
          `${name}-text: ${text};`,
          `${name}-on-page: ${readableOn(value, page)};`,
          `${name}-on-card: ${readableOn(value, card)};`,
        ]
      : [
          `${name}: ${value};`,
          `${name}-text: ${text};`,
          `${name}-muted: ${mutedText(value, text)};`,
          `${name}-border: ${withAlpha(text, 0.15)};`,
        ];
  });

  // Older names, still read by solo's own pages (events index, artists, legacy payment pages) and by
  // organisations' custom CSS.
  lines.push(
    `--highlight-color: ${primary};`,
    `--highlight-text: ${readableText(primary)};`,
    `--accent-color: ${secondary};`,
    `--org-color-accent: ${accent};`,
  );

  return lines.map((line) => `      ${line}`).join("\n");
};

/**
 * The event-page theme for a palette: every colour filled in for light and dark, and the CSS for them.
 * Light is the default; dark applies under prefers-color-scheme: dark, or when <html data-dev-color-scheme>
 * forces one (the dev theme panel and the core theme preview).
 */
export const buildOrganisationTheme = (
  palette: Palette,
  extras: LogoFields & { inheritOrganisationTheme?: boolean } = {},
): OrganisationTheme => {
  const { light, dark } = resolveSchemes(palette);

  const cssText = `
    :root {
      --org-color-primary: ${light.primary};
      --org-color-secondary: ${light.secondary};
      --org-color-background-light: ${light.page};
      --org-color-background-dark: ${light.section_main};
      --org-color-surface-light: ${light.card};
      --org-color-surface-dark: ${light.section_alt};
    }

    :root,
    :root[data-dev-color-scheme="light"] {
${buildSchemeCss(light).trimEnd()}
    }

    @media (prefers-color-scheme: dark) {
      :root:not([data-dev-color-scheme]) {
${buildSchemeCss(dark).trimEnd()}
      }
    }

    :root[data-dev-color-scheme="dark"] {
${buildSchemeCss(dark).trimEnd()}
    }
  `;

  return {
    palette,
    light,
    dark,
    primary: light.primary,
    secondary: light.secondary,
    accent: light.accent,
    logoUrl: extras.logo || extras.logo_secondary_url,
    logoSecondaryUrl: extras.logo_secondary_url || extras.logo,
    logoIconUrl: extras.logo_icon_url || extras.logo || extras.logo_secondary_url,
    inheritOrganisationTheme: extras.inheritOrganisationTheme !== false,
    cssText,
    previewEventTheme: "{}",
    previewDefaults: "{}",
  };
};

type OrgWithTheme = OrganisationType & LogoFields & { theme?: ThemeFields };

/** `defaults`: the site theme's own colours, used where the organisation hasn't chosen any. */
export const getOrganisationTheme = (org: OrganisationType, defaults?: Palette): OrganisationTheme => {
  const source = org as OrgWithTheme;
  return {
    ...buildOrganisationTheme(withDefaultPalette(resolvePalette(source.theme), defaults), source),
    previewDefaults: JSON.stringify(defaults ?? {}),
  };
};

export const getEventTheme = (
  org: OrganisationType,
  eventTheme?: EventThemeType,
  defaults?: Palette,
): OrganisationTheme => {
  if (!eventTheme) return getOrganisationTheme(org, defaults);

  const source = org as OrgWithTheme;
  const inherit = eventTheme.inherit_organisation_theme !== false;
  const resolved = buildOrganisationTheme(
    withDefaultPalette(mergePalettes(source.theme, eventTheme as ThemeFields), defaults),
    { ...(inherit ? source : {}), inheritOrganisationTheme: inherit },
  );

  const cssVars =
    (eventTheme.css_vars?.trim() ? eventTheme.css_vars : undefined) ||
    (inherit ? source.theme?.css_vars || undefined : undefined);

  const eventColours = upgradeTheme(eventTheme as ThemeFields);
  delete eventColours.css_vars;
  const withEvent = { ...resolved, previewEventTheme: JSON.stringify(eventColours), previewDefaults: JSON.stringify(defaults ?? {}) };

  return cssVars ? { ...withEvent, cssText: `${resolved.cssText}\n${cssVars}` } : withEvent;
};
