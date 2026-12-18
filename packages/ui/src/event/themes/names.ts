import {
  canOrgUseTheme,
  getSoloTheme,
  splitSoloThemeName,
  type SoloThemeName,
  type SoloThemeVariantName,
} from "@dance-engine/utils/solo-themes";

type Name = {
  [N in SoloThemeName]: N | `${N}--${SoloThemeVariantName<N>}`;
}[SoloThemeName];

// Only list Solo themes with event components. CMS-only themes use the default layout.
export const eventThemeNames = ["default"] as const satisfies readonly Name[];
export type EventThemeName = (typeof eventThemeNames)[number];

export function eventThemesForOrg(org: string) {
  return eventThemeNames
    .filter((name) => canOrgUseTheme(org, name))
    .map((name) => ({ name, label: getSoloTheme(name)!.label }));
}

export function resolveEventThemeName(
  org: string,
  override?: string,
  site?: string,
): EventThemeName {
  // Site assignments already passed Solo's access checks (including super admin assignments).
  if (override && canOrgUseTheme(org, override)) {
    const allowed = eventThemeNames.find((name) => name === override);
    if (allowed) return allowed;
  }
  const base = splitSoloThemeName(site || "default").theme;
  return (
    eventThemeNames.find((name) => name === site) ??
    eventThemeNames.find((name) => name === base) ??
    "default"
  );
}
