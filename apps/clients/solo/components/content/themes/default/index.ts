import type { DefaultTheme } from "../types";
import CallToActionSection from "./CallToActionSection";
import CountdownSection from "./CountdownSection";
import EmbedSection from "./EmbedSection";
import About from "./event/About";
import Concluded from "./event/Concluded";
import ExternalTickets from "./event/ExternalTickets";
import Facts from "./event/Facts";
import EventHero from "./event/Hero";
import InviteFacts from "./event/InviteFacts";
import InviteHero from "./event/InviteHero";
import InviteLayout from "./event/InviteLayout";
import InviteTickets from "./event/InviteTickets";
import PreviousEvent from "./event/PreviousEvent";
import StandardLayout from "./event/StandardLayout";
import TabbedTickets from "./event/TabbedTickets";
import Tickets from "./event/Tickets";
import Venue from "./event/Venue";
import EventListSection from "./EventListSection";
import FaqSection from "./FaqSection";
import Header from "./Header";
import HeroSection from "./HeroSection";
import ImageSection from "./ImageSection";
import ImageTextSection from "./ImageTextSection";
import ItemPurchaseSection from "./ItemPurchaseSection";
import LogoCarouselSection from "./LogoCarouselSection";
import MenuJumpSection from "./MenuJumpSection";
import MenuSection from "./MenuSection";
import PageShell from "./PageShell";
import RichTextSection from "./RichTextSection";
import SectionGrid from "./SectionGrid";
import SidebarSection from "./SidebarSection";
import SocialMediaSection from "./SocialMediaSection";
import TestimonialsSection from "./TestimonialsSection";
import ThreeColumnCalloutSection from "./ThreeColumnCalloutSection";

// The default theme must render every section type: ResolvedTheme makes a missing one a type error.
const defaultTheme = {
  name: "default",
  Header,
  PageShell,
  sections: {
    heroSection: HeroSection,
    richTextSection: RichTextSection,
    imageTextSection: ImageTextSection,
    imageSection: ImageSection,
    callToActionSection: CallToActionSection,
    threeColumnCalloutSection: ThreeColumnCalloutSection,
    socialMediaSection: SocialMediaSection,
    testimonialsSection: TestimonialsSection,
    logoCarouselSection: LogoCarouselSection,
    sectionGrid: SectionGrid,
    sidebarSection: SidebarSection,
    menuSection: MenuSection,
    menuJumpSection: MenuJumpSection,
    faqSection: FaqSection,
    eventListSection: EventListSection,
    itemPurchaseSection: ItemPurchaseSection,
    embedSection: EmbedSection,
    countdownSection: CountdownSection,
  },

  // The event page (/events/<ksuid>): its parts, and the ways of laying them out that every theme can use.
  // Each layout must also be listed in solo-themes.ts.
  eventSections: {
    Hero: EventHero,
    Facts,
    Tickets,
    ExternalTickets,
    Concluded,
    PreviousEvent,
    About,
    Venue,
  },
  eventLayouts: {
    standard: { PageLayout: StandardLayout },
    // The standard page, with passes and individual tickets behind a switch instead of one after the other.
    "tabbed-selector": { PageLayout: StandardLayout, sections: { Tickets: TabbedTickets } },
    // Title and facts beside the picture, and the order beside the tickets.
    invite: { PageLayout: InviteLayout, sections: { Hero: InviteHero, Facts: InviteFacts, Tickets: InviteTickets } },
  },

  // Sub-themes, chosen in Edge Config as "default--<variant>". Each must also be listed in solo-themes.ts.
  variants: {
    "no-header": { Header: null },
  },
} satisfies DefaultTheme;

export default defaultTheme;
