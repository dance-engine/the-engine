import afterglow from "./afterglow";
import fieldnote from "./fieldnote";
import atelier from "./atelier";
import bold from "./bold";
import type { ComponentProps, ComponentType } from "react";
import { splitSoloThemeName } from "@dance-engine/utils/solo-themes";
import { defaultEventTheme } from "./default";
import type { EventThemeName } from "./names";

export { defaultEventTheme };
export { resolveEventThemeName } from "./names";
export type EventThemeComponents = {
  [K in keyof typeof defaultEventTheme]: ComponentType<
    ComponentProps<(typeof defaultEventTheme)[K]>
  >;
};
export type EventTheme = Partial<EventThemeComponents>;

const overrides: Record<Exclude<EventThemeName, "default">, EventTheme> = {
  bold,
  atelier,
  fieldnote,
  afterglow,
};

export function resolveEventTheme(name: EventThemeName): EventThemeComponents {
  const registry: Partial<Record<string, EventTheme>> = overrides;
  const { theme, variant } = splitSoloThemeName(name);
  return {
    ...defaultEventTheme,
    ...registry[theme],
    ...(variant ? registry[name] : {}),
  };
}
