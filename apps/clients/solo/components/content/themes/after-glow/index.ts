import type { Theme } from "../types";
import InviteTickets from "../default/event/InviteTickets";
import TabbedTickets from "../default/event/TabbedTickets";
import CallToActionSection from "./CallToActionSection";
import AfterGlowLayout from "./event/AfterGlowLayout";
import Facts from "./event/Facts";
import Hero from "./event/Hero";
import EventListSection from "./EventListSection";
import EventsPage from "./EventsPage";
import FaqSection from "./FaqSection";
import Header from "./Header";
import HeroSection from "./HeroSection";
import ImageTextSection from "./ImageTextSection";
import PageShell from "./PageShell";
import SectionGrid from "./SectionGrid";
import ThreeColumnCalloutSection from "./ThreeColumnCalloutSection";

// after-glow: a playful party invite. Soft glows of colour behind the page, pictures as tilted prints, emoji and huge
// tight titles. From Connor's event theme spike (spike/theme-styling).
//
// Sections not listed here use the default theme's components, which pick up the glows, headings and labels from PageShell.
//
// Every event layout opens as an invite here (the title beside the picture), so they differ in their tickets.
const afterGlow = {
  name: "after-glow",
  Header,
  PageShell,
  EventsPage,
  sections: {
    heroSection: HeroSection,
    imageTextSection: ImageTextSection,
    callToActionSection: CallToActionSection,
    threeColumnCalloutSection: ThreeColumnCalloutSection,
    sectionGrid: SectionGrid,
    faqSection: FaqSection,
    eventListSection: EventListSection,
  },
  eventSections: { Hero, Facts },
  eventLayouts: {
    standard: { PageLayout: AfterGlowLayout },
    "tabbed-selector": { PageLayout: AfterGlowLayout, sections: { Tickets: TabbedTickets } },
    invite: { PageLayout: AfterGlowLayout, sections: { Tickets: InviteTickets } },
  },
  // Black header and buttons (white buttons in dark mode) on white, with pink, peach and sky blue glows.
  palette: {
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
    colour_header: "#111111",
  },
} satisfies Theme;

export default afterGlow;
