import defaultTheme from "./default";
import modernEdge from "./modern-edge";
import classyCandela from "./classy-candela";
import coolNights from "./cool-nights";
import afterGlow from "./after-glow";
import ruedx from "./ruedx";
import merseysideLatinFestival from "./merseyside-latin-festival";
import newcastleSalsaCongress from "./newcastle-salsa-congress";
import {
  STANDARD_EVENT_LAYOUT,
  splitSoloThemeName,
  type SoloEventLayoutName,
  type SoloThemeName,
  type SoloThemeVariantName,
} from "@dance-engine/utils/solo-themes";
import type { EventPageComponents } from "@dance-engine/ui/event/eventPage";
import type { EventLayout, ResolvedTheme, Theme, ThemeVariant } from "./types";

// A theme must implement exactly the variants solo-themes.ts lists for it,
// so a variant listed there but missing from the theme is a type error.
type RegisteredVariants<N extends SoloThemeName> = [SoloThemeVariantName<N>] extends [never]
  ? { variants?: undefined }
  : { variants: Record<SoloThemeVariantName<N>, ThemeVariant> };
// The same for the event layouts solo-themes.ts lists for it.
type RegisteredEventLayouts<N extends SoloThemeName> = [SoloEventLayoutName<N>] extends [never]
  ? Pick<Theme, "eventLayouts">
  : { eventLayouts: Record<SoloEventLayoutName<N>, EventLayout> };
type RegisteredTheme<N extends SoloThemeName> = Omit<Theme, "variants" | "eventLayouts"> &
  RegisteredVariants<N> &
  RegisteredEventLayouts<N>;

// The default theme isn't in the map below, so its variants and event layouts are checked here.
const defaultThemeVariants: RegisteredVariants<"default"> & RegisteredEventLayouts<"default"> = defaultTheme;

// Themes are imported statically (never by a computed path) so a missing theme is a build
// error, not a runtime one. To add a theme:
//   1. define it (name, label, public/private access) in packages/utils/src/solo-themes.ts,
//   2. create themes/<name>/index.ts exporting a Theme with only the sections it changes,
//   3. register it here. Keys must be defined theme names, so a theme missing from
//      solo-themes.ts is a type error.
// Variants (sub-themes) need no registering here: they come with their theme.
const themes: { [N in Exclude<SoloThemeName, "default">]?: RegisteredTheme<N> } = {
  "after-glow": afterGlow,
  "modern-edge": modernEdge,
  "classy-candela": classyCandela,
  "cool-nights": coolNights,
  ruedx: ruedx,
  "merseyside-latin-festival": merseysideLatinFestival,
  "newcastle-salsa-congress": newcastleSalsaCongress,
};

const hasOwn = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);

/** The first value that isn't undefined, so an explicit null (e.g. "no header") is kept. */
const firstDefined = <T,>(...values: (T | undefined)[]): T | undefined =>
  values.find((value) => value !== undefined);

/**
 * The org's theme merged over the default theme, then its variant (if the name is
 * "<theme>--<variant>") merged over that. Unknown theme names use the default theme;
 * unknown variants use the theme without a variant.
 */
export function resolveTheme(name: string | null | undefined): ResolvedTheme {
  if (!name || name === defaultTheme.name) return defaultTheme;

  const { theme: themeName, variant: variantName } = splitSoloThemeName(name);
  // "default--<variant>": the default theme is the base, so merging it over itself changes nothing.
  const theme: Theme | undefined = themeName === defaultTheme.name
    ? { ...defaultTheme, variants: defaultThemeVariants.variants }
    : hasOwn(themes, themeName)
      ? themes[themeName as keyof typeof themes]
      : undefined;
  if (!theme) {
    if (process.env.NODE_ENV === "development") {
      console.warn(`Content theme "${name}" is not registered; using the default theme.`);
    }
    return defaultTheme;
  }

  const variant = variantName && theme.variants && hasOwn(theme.variants, variantName)
    ? theme.variants[variantName]
    : undefined;
  if (variantName && !variant && process.env.NODE_ENV === "development") {
    console.warn(`Theme variant "${name}" is not registered; using the "${themeName}" theme.`);
  }

  return {
    name: variant ? name : theme.name,
    Header: firstDefined(variant?.Header, theme.Header, defaultTheme.Header) ?? null,
    PageShell: variant?.PageShell || theme.PageShell || defaultTheme.PageShell,
    sections: { ...defaultTheme.sections, ...theme.sections, ...variant?.sections },
    eventSections: { ...defaultTheme.eventSections, ...theme.eventSections, ...variant?.eventSections },
    eventLayouts: { ...defaultTheme.eventLayouts, ...theme.eventLayouts, ...variant?.eventLayouts },
    palette: variant?.palette || theme.palette,
    EventsPage: variant?.EventsPage || theme.EventsPage,
  };
}

/**
 * What an event page is drawn with: the theme's event sections, with the layout's own over them.
 * An unknown layout (e.g. one belonging to the theme the org was on before) uses the standard one.
 */
export function resolveEventPage(theme: ResolvedTheme, layoutName?: string | null): EventPageComponents {
  const layout = layoutName && hasOwn(theme.eventLayouts, layoutName)
    ? theme.eventLayouts[layoutName]
    : theme.eventLayouts[STANDARD_EVENT_LAYOUT];
  return { ...theme.eventSections, ...layout.sections, PageLayout: layout.PageLayout };
}
