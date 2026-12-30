// The org's theme colours as CSS for the solo themes. Shared by the server (which renders it into the page)
// and the theme preview bridge (which rebuilds it in the browser as colours are picked in the core editor).
import { getOrganisationTheme } from "@dance-engine/ui/event/lib/organisationTheme";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import { mutedText, paletteField, readableText, resolvePalette, withAlpha, withDefaultPalette, type Palette, type PaletteRole, type ThemeFields } from "@dance-engine/ui/theme/palette";

/** The class of the element the colour variables go on; header and page content inherit them from it. */
export const ORG_COLOURS_CLASS = "org-colours";

/**
 * Each org colour as the themes name it, and the palette role it comes from (core app → Settings → Theme;
 * see packages/ui/src/theme/palette.ts). The names are the older ones, kept because themes and the stored
 * section "Background colour" values use them: background light is the page, background dark the main
 * section, surface light the card and surface dark the alternate section. header is the site header band.
 */
export const orgColourRoles = {
  primary: "primary",
  secondary: "secondary",
  accent: "accent",
  backgroundLight: "page",
  backgroundDark: "section_main",
  surfaceLight: "card",
  surfaceDark: "section_alt",
  header: "header",
} as const satisfies Record<string, PaletteRole>;

export type OrgColourName = keyof typeof orgColourRoles;
export type OrgColours = Record<OrgColourName, string | undefined>;

/**
 * The CSS variable each org colour is published as. Each has partners for things on that colour: "-text" (white
 * or near-black, whichever reads), "-muted" (secondary text) and "-border" (the text colour at 20%).
 */
const orgColourVariableNames: Record<OrgColourName, string> = {
  primary: "--org-custom-primary",
  secondary: "--org-custom-secondary",
  accent: "--org-custom-accent",
  backgroundLight: "--org-custom-background-light",
  backgroundDark: "--org-custom-background-dark",
  surfaceLight: "--org-custom-surface-light",
  surfaceDark: "--org-custom-surface-dark",
  header: "--org-custom-header",
};

const orgColourNames = Object.keys(orgColourRoles) as OrgColourName[];

/**
 * The colours a theme sets for one scheme. Unlike getOrganisationTheme, only `defaults` (the site theme's own
 * colours, if it has any) fill the gaps.
 */
export function themeColours(
  theme: ThemeFields | null | undefined,
  scheme: "light" | "dark" = "light",
  defaults?: Palette,
): OrgColours {
  const palette = withDefaultPalette(resolvePalette(theme), defaults);
  return Object.fromEntries(
    orgColourNames.map((name) => [name, palette[paletteField(orgColourRoles[name], scheme === "dark")]]),
  ) as OrgColours;
}

const orgTheme = (org: OrganisationType | null | undefined) => (org as { theme?: ThemeFields } | null | undefined)?.theme;

/** The org's chosen colours for one scheme. */
export const orgCustomColours = (org: OrganisationType | null | undefined, scheme: "light" | "dark" = "light") =>
  themeColours(orgTheme(org), scheme);

/**
 * Declarations for the --org-custom-* variables, each with a readable "-text" partner, plus --org-color-primary
 * and -secondary when given. A colour that's undefined is left out, or with `unset` declared "initial", which
 * makes var(--x, fallback) use its fallback again (the preview needs that to undo a colour that was set).
 */
const declarations = (
  colours: OrgColours,
  brand: { primary?: string; secondary?: string },
  unset: boolean,
) => {
  const lines: string[] = [];
  orgColourNames.forEach((name) => {
    const variable = orgColourVariableNames[name];
    const colour = colours[name];
    if (colour) {
      const text = readableText(colour);
      lines.push(
        `${variable}: ${colour};`,
        `${variable}-text: ${text};`,
        `${variable}-muted: ${mutedText(colour, text)};`,
        `${variable}-border: ${withAlpha(text, 0.2)};`,
      );
    } else if (unset) {
      lines.push(`${variable}: initial;`, `${variable}-text: initial;`, `${variable}-muted: initial;`, `${variable}-border: initial;`);
    }
  });
  (["primary", "secondary"] as const).forEach((name) => {
    const colour = brand[name];
    if (colour) lines.push(`--org-color-${name}: ${colour};`, `--org-color-${name}-text: ${readableText(colour)};`);
  });
  return lines.join(" ");
};

/**
 * CSS for a theme's colours on `scope`:
 * - --org-custom-* for the colours it sets (left out otherwise, so each theme's own fallback shows:
 *   bg-[var(--org-custom-primary,#ce037d)]), each with a readable "-text" partner
 * - --org-color-primary/-secondary, always set (the org's colour or the shared default)
 * Dark-mode values apply only where the theme sets one: the themes are designed light, so a colour without its
 * own dark value stays the same when the visitor's device is in dark mode. <html data-dev-color-scheme> forces
 * a scheme, as on the event pages (the core preview uses it).
 *
 * `defaults`: the site theme's own colours, used where the org hasn't chosen any.
 *
 * `complete` (for the live preview, laid over the server's CSS) declares every variable in both schemes,
 * unset ones as "initial", so a colour that has just been cleared stops showing.
 */
export function themeColourCss(
  theme: ThemeFields | null | undefined,
  scope = `.${ORG_COLOURS_CLASS}`,
  { complete = false, defaults: siteDefaults }: { complete?: boolean; defaults?: Palette } = {},
): string {
  const light = themeColours(theme, "light", siteDefaults);
  const darkOnly = themeColours(theme, "dark", siteDefaults);
  const defaults = getOrganisationTheme({ theme } as unknown as OrganisationType, siteDefaults);

  const lightCss = declarations(light, { primary: defaults.primary, secondary: defaults.secondary }, complete);
  const dark = complete
    ? declarations(
        Object.fromEntries(orgColourNames.map((name) => [name, darkOnly[name] ?? light[name]])) as OrgColours,
        {
          primary: darkOnly.primary ?? defaults.primary,
          secondary: darkOnly.secondary ?? defaults.secondary,
        },
        true,
      )
    : declarations(darkOnly, { primary: darkOnly.primary, secondary: darkOnly.secondary }, false);

  return [
    `${scope} { ${lightCss} }`,
    dark && `@media (prefers-color-scheme: dark) { :root:not([data-dev-color-scheme]) ${scope} { ${dark} } }`,
    dark && `:root[data-dev-color-scheme="dark"] ${scope} { ${dark} }`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** themeColourCss for an org. */
export const orgColourCss = (org: OrganisationType | null | undefined, defaults?: Palette) =>
  themeColourCss(orgTheme(org), undefined, { defaults });
