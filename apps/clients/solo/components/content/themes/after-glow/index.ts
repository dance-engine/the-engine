import type { Theme } from "../types";
import InviteTickets from "../default/event/InviteTickets";
import TabbedTickets from "../default/event/TabbedTickets";
import AfterGlowLayout from "./event/AfterGlowLayout";
import Facts from "./event/Facts";
import Hero from "./event/Hero";

// after-glow: event pages as a playful party invite. Soft glows of colour behind the page, a tilted print of the
// event's picture, emoji and a huge tight title. From Connor's event theme spike (spike/theme-styling).
//
// Only event pages are styled so far: everything else on the site uses the default theme.
//
// Every event layout opens as an invite here (the title beside the picture), so they differ in their tickets.
const afterGlow = {
  name: "after-glow",
  eventSections: { Hero, Facts },
  eventLayouts: {
    standard: { PageLayout: AfterGlowLayout },
    "tabbed-selector": { PageLayout: AfterGlowLayout, sections: { Tickets: TabbedTickets } },
    invite: { PageLayout: AfterGlowLayout, sections: { Tickets: InviteTickets } },
  },
  // Black buttons (white in dark mode) on white, with pink, peach and sky blue glows.
  eventPalette: {
    colour_primary: "#111111",
    colour_primary_dark: "#ffffff",
    colour_secondary: "#f3a6e4",
    colour_accent: "#ffba85",
    colour_page: "#ffffff",
    colour_page_dark: "#16111d",
    colour_card: "#ffffff",
    colour_card_dark: "#251c30",
    colour_section_main: "#cfe3fb",
    colour_section_main_dark: "#22304a",
    colour_section_alt: "#f7c6f0",
    colour_section_alt_dark: "#3d2440",
  },
} satisfies Theme;

export default afterGlow;
