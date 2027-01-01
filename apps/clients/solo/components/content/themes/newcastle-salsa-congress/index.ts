import type { Theme } from "../types";
import InviteTickets from "../default/event/InviteTickets";
import TabbedTickets from "../default/event/TabbedTickets";
import CallToActionSection from "./CallToActionSection";
import Facts from "./event/Facts";
import GlitterLayout from "./event/GlitterLayout";
import Hero from "./event/Hero";
import EventListSection from "./EventListSection";
import EventsPage from "./EventsPage";
import FaqSection from "./FaqSection";
import Header from "./Header";
import HeroSection from "./HeroSection";
import ImageTextSection from "./ImageTextSection";
import PageShell from "./PageShell";
import SectionGrid from "./SectionGrid";
import { room } from "./styles";
import ThreeColumnCalloutSection from "./ThreeColumnCalloutSection";

// newcastle-salsa-congress: the congress logo as a website. A glitter ball with rainbow light rays in a black room,
// titles in white brush lettering and headings in tall hand-drawn capitals.
//
// The dark page, cards, bands and header, and the congress logo, are part of the theme and don't follow the org's (see
// ./styles). Only its brand colours do.
//
// Sections not listed here use the default theme's components, which pick up the room and lettering from PageShell.
//
// Every event layout opens with the glitter ball, so they differ in their tickets.
const newcastleSalsaCongress = {
  name: "newcastle-salsa-congress",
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
    standard: { PageLayout: GlitterLayout },
    "tabbed-selector": { PageLayout: GlitterLayout, sections: { Tickets: TabbedTickets } },
    invite: { PageLayout: GlitterLayout, sections: { Tickets: InviteTickets } },
  },
  // The light rays' magenta, teal and amber. The areas are here too for pages outside the theme, such as the checkout.
  palette: {
    colour_primary: "#e6127a",
    colour_secondary: "#17d9c5",
    colour_accent: "#ffb52e",
    colour_page: room.page,
    colour_card: room.card,
    colour_section_main: room.sectionMain,
    colour_section_alt: room.sectionAlt,
    colour_header: "#000000",
  },
} satisfies Theme;

export default newcastleSalsaCongress;
