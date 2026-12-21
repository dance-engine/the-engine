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
// Event-only layouts don't belong in the website theme picker.
const eventOnly = {
  afterglow: { label: "Afterglow" },
  fieldnote: { label: "Fieldnote" },
  atelier: { label: "Atelier" },
  bold: { label: "Bold" },
};
export const eventThemeNames = [
  "default",
  "bold",
  "atelier",
  "fieldnote",
  "afterglow",
] as const satisfies readonly (Name | keyof typeof eventOnly)[];

function eventOnlyTheme(name: string) {
  return Object.hasOwn(eventOnly, name)
    ? eventOnly[name as keyof typeof eventOnly]
    : undefined;
}

function available(org: string, name: string) {
  return Boolean(eventOnlyTheme(name)) || canOrgUseTheme(org, name);
}
export type EventThemeName = (typeof eventThemeNames)[number];

export function eventThemesForOrg(org: string) {
  return eventThemeNames
    .filter((name) => available(org, name))
    .map((name) => ({
      name,
      label: (eventOnlyTheme(name) ?? getSoloTheme(name))!.label,
    }));
}

export function resolveEventThemeName(
  org: string,
  override?: string,
  site?: string,
): EventThemeName {
  // Site assignments already passed Solo's access checks (including super admin assignments).
  if (override && available(org, override)) {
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
