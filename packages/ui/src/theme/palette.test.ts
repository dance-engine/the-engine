import { describe, expect, it } from "vitest";
import {
  PALETTE_VERSION,
  decodePalette,
  encodePalette,
  mergePalettes,
  readableOn,
  contrastRatio,
  resolvePalette,
  upgradeTheme,
  withDefaultPalette,
} from "./palette";
import { buildOrganisationTheme } from "../event/lib/organisationTheme";

const legacyTheme = {
  colour_primary: "#E76F51",
  colour_secondary: "#2d5b87",
  colour_background_light: "#fafafa",
  colour_background_dark: "#101010",
  colour_surface_light: "#eee",
  colour_surface_dark: "#202020",
  css_vars: "header { display: none; }",
};

describe("resolvePalette", () => {
  it("reads a theme saved before the palette through the old names", () => {
    expect(resolvePalette(legacyTheme)).toEqual({
      colour_primary: "#e76f51",
      colour_secondary: "#2d5b87",
      colour_page: "#fafafa",
      colour_card: "#eeeeee",
      colour_section_main: "#101010",
      colour_section_alt: "#202020",
    });
  });

  it("prefers colour_background_light over the older colour_background_alt", () => {
    expect(resolvePalette({ colour_background_alt: "#111111", colour_background_light: "#222222" }).colour_page).toBe("#222222");
    expect(resolvePalette({ colour_background_alt: "#111111" }).colour_page).toBe("#111111");
  });

  it("ignores the old names once palette_version is 2", () => {
    expect(
      resolvePalette({ ...legacyTheme, palette_version: PALETTE_VERSION, colour_page: "#123456", colour_page_dark: "#000000" }),
    ).toEqual({ colour_primary: "#e76f51", colour_secondary: "#2d5b87", colour_page: "#123456", colour_page_dark: "#000000" });
  });

  it("drops values that aren't colours", () => {
    expect(resolvePalette({ palette_version: 2, colour_primary: "red", colour_accent: "#12" })).toEqual({});
  });
});

describe("upgradeTheme", () => {
  it("keeps the custom CSS and marks the theme as palette format", () => {
    const upgraded = upgradeTheme(legacyTheme);
    expect(upgraded.palette_version).toBe(PALETTE_VERSION);
    expect(upgraded.css_vars).toBe(legacyTheme.css_vars);
    expect(upgraded.colour_section_main).toBe("#101010");
    expect(upgraded.colour_background_dark).toBeUndefined();
  });
});

describe("mergePalettes", () => {
  const org = { palette_version: 2, colour_primary: "#ff0000", colour_primary_dark: "#880000", colour_page: "#ffffff" };

  it("puts the event's colours over the organisation's", () => {
    expect(mergePalettes(org, { palette_version: 2, colour_page: "#eeeeee" })).toEqual({
      colour_primary: "#ff0000",
      colour_primary_dark: "#880000",
      colour_page: "#eeeeee",
    });
  });

  it("drops the organisation's dark value for a colour the event replaces", () => {
    expect(mergePalettes(org, { palette_version: 2, colour_primary: "#00ff00" })).toEqual({
      colour_primary: "#00ff00",
      colour_page: "#ffffff",
    });
  });

  it("uses only the event's colours when it doesn't inherit", () => {
    expect(mergePalettes(org, { inherit_organisation_theme: false, palette_version: 2, colour_card: "#cccccc" })).toEqual({
      colour_card: "#cccccc",
    });
  });

  it("mixes formats: a legacy event over a palette org", () => {
    expect(mergePalettes(org, { colour_background_dark: "#010101" }).colour_section_main).toBe("#010101");
  });
});

describe("event page theme", () => {
  it("keeps the page and card colours in dark mode when they have no dark value", () => {
    const theme = buildOrganisationTheme(resolvePalette(legacyTheme));
    expect(theme.light.page).toBe("#fafafa");
    expect(theme.light.card).toBe("#eeeeee");
    expect(theme.dark.page).toBe("#fafafa");
    expect(theme.dark.card).toBe("#eeeeee");
    expect(theme.dark.primary).toBe("#e76f51");
  });

  it("uses dark values where set", () => {
    const theme = buildOrganisationTheme({ colour_primary: "#ff0000", colour_primary_dark: "#ff8888", colour_page_dark: "#050505" });
    expect(theme.light.primary).toBe("#ff0000");
    expect(theme.dark.primary).toBe("#ff8888");
    expect(theme.dark.page).toBe("#050505");
    expect(theme.cssText).toContain("--brand-primary: #ff8888;");
  });

  it("does not take the page or card from the sections in dark mode", () => {
    const theme = buildOrganisationTheme({ colour_page: "#ffffff", colour_section_main: "#123456", colour_section_main_dark: "#654321" });
    expect(theme.dark.page).toBe("#ffffff");
    expect(theme.dark.section_main).toBe("#654321");
  });

  it("defaults the accent to the primary", () => {
    expect(buildOrganisationTheme({ colour_primary: "#ff0000" }).accent).toBe("#ff0000");
  });
});

describe("readableOn", () => {
  it("leaves a colour that already shows up alone and fixes one that doesn't", () => {
    expect(readableOn("#1d4ed8", "#ffffff")).toBe("#1d4ed8");
    const yellow = readableOn("#ffff00", "#ffffff");
    expect(contrastRatio(yellow, "#ffffff")).toBeGreaterThanOrEqual(3);
  });
});

describe("preview encoding", () => {
  it("round-trips palette colours and nothing else", () => {
    const encoded = encodePalette({ colour_primary: "#ff0000", colour_card_dark: "#111111" });
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodePalette(encoded)).toEqual({ colour_primary: "#ff0000", colour_card_dark: "#111111" });
    const sneaky = btoa(JSON.stringify({ colour_primary: "#ff0000", css_vars: "body{}" }));
    expect(decodePalette(sneaky)).toEqual({ colour_primary: "#ff0000" });
    expect(decodePalette("not base64!")).toBeNull();
  });
});

describe("withDefaultPalette", () => {
  const defaults = {
    colour_primary: "#111111",
    colour_primary_dark: "#ffffff",
    colour_secondary: "#f3a6e4",
    colour_secondary_dark: "#a34693",
    colour_page: "#ffffff",
    colour_card: "#fefefe",
  };

  it("uses the theme's colours when nothing is chosen, and none when it has none", () => {
    expect(withDefaultPalette({}, defaults)).toEqual(defaults);
    expect(withDefaultPalette({ colour_page: "#eeeeee" }, undefined)).toEqual({ colour_page: "#eeeeee" });
  });

  it("keeps a chosen colour, without the theme's dark value for it", () => {
    const palette = withDefaultPalette({ colour_secondary: "#00ff00" }, defaults);
    expect(palette.colour_secondary).toBe("#00ff00");
    expect(palette.colour_secondary_dark).toBeUndefined();
    expect(palette.colour_primary_dark).toBe("#ffffff");
  });

  it("leaves out colours made for the theme's page when another page colour is chosen", () => {
    const palette = withDefaultPalette({ colour_page: "#000000" }, defaults);
    expect(palette.colour_card).toBeUndefined();
    expect(palette.colour_primary).toBeUndefined();
    expect(palette.colour_secondary).toBe("#f3a6e4");
  });

  it("leaves out the default header when an alternate section colour is chosen, as the header takes that", () => {
    const withHeader = { ...defaults, colour_header: "#111111" };
    expect(withDefaultPalette({ colour_page: "#000000" }, withHeader).colour_header).toBe("#111111");
    expect(withDefaultPalette({ colour_section_alt: "#222222" }, withHeader).colour_header).toBeUndefined();
  });
});
