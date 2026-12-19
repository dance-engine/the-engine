import type { DefaultTheme } from "../types";
import CallToActionSection from "./CallToActionSection";
import CountdownSection from "./CountdownSection";
import EmbedSection from "./EmbedSection";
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

  // Sub-themes, chosen in Edge Config as "default--<variant>". Each must also be listed in solo-themes.ts.
  variants: {
    "no-header": { Header: null },
  },
} satisfies DefaultTheme;

export default defaultTheme;
