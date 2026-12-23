import type { Theme } from "../types";
import Header from "./Header";
import PageShell from "./PageShell";
import SectionGrid from "./SectionGrid";
import ThreeColumnCalloutSection from "./ThreeColumnCalloutSection";

// Starting point for a new theme. As it stands it changes nothing: anything left out of the theme
// object falls back to the default theme. See "Website theme development" in the docs app for the full steps.
//
// 1. Copy this folder to themes/<name>/ and set `name` below.
// 2. For each part you want to change, copy that file from themes/default/ into this folder, edit
//    the copy, and import it here, e.g.
//
//      import Header from "./Header";
//      import HeroSection from "./HeroSection";
//
// 3. Register the theme in themes/registry.ts, and assign it to the org in Edge Config.

const merseysideLatinFestival = {
  name: "merseyside-latin-festival",

  // Site header. Props: HeaderProps ({ org, links }).
  Header,

  // Wraps every page's sections: page-wide background, text colour or fonts. Props: PageShellProps ({ children }).
  PageShell,

  // One component per Sanity section type, keyed by the type name. Props: SectionProps<"<type>">,
  // e.g. SectionProps<"heroSection">. The full list of keys is in themes/default/index.ts.
  // Keep data logic in ../shared.ts and only change layout and styling here.
  sections: {
    sectionGrid: SectionGrid,
    threeColumnCalloutSection: ThreeColumnCalloutSection,
  },

  // Sub-themes, chosen in Edge Config as "merseyside-latin-festival--<variant>". Each one changes
  // only the parts it lists (same keys as above) and must also be listed in solo-themes.ts.
  variants: {
    "no-header": { Header: null },
  },
} satisfies Theme;

export default merseysideLatinFestival;
