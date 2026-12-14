import "server-only";

import { headers } from "next/headers";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import { PALETTE_VERSION, decodePalette, type ThemeFields } from "@dance-engine/ui/theme/palette";

/** Set by middleware from the ?theme-preview= parameter (THEME_PREVIEW_PARAM) the core theme editor's preview uses. */
export const THEME_PREVIEW_HEADER = "x-theme-preview";

/** The palette being previewed in the core theme editor for this request, if any. */
export async function getThemePreviewPalette() {
  return decodePalette((await headers()).get(THEME_PREVIEW_HEADER));
}

/**
 * The org with the previewed colours in place of its saved ones, when this request comes from the core theme
 * editor's preview; otherwise the org as it is. Only the colours are swapped: the custom CSS stays the saved one.
 */
export async function withThemePreview<T extends OrganisationType | null>(org: T): Promise<T> {
  if (!org) return org;
  const palette = await getThemePreviewPalette();
  if (!palette) return org;
  const savedTheme = (org as { theme?: ThemeFields }).theme;
  return {
    ...org,
    theme: {
      ...(savedTheme?.css_vars ? { css_vars: savedTheme.css_vars } : {}),
      ...palette,
      palette_version: PALETTE_VERSION,
    },
  } as T;
}
