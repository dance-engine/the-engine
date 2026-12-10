import type { Theme } from "../types";
import CallToActionSection from "./CallToActionSection";
import ChristmasItemPurchaseSection from "./ChristmasItemPurchaseSection";
import Header from "./Header";
import HeroSection from "./HeroSection";
import ImageTextSection from "./ImageTextSection";
import MenuJumpSection from "./MenuJumpSection";
import PageShell from "./PageShell";
import RichTextSection from "./RichTextSection";
import SectionGrid from "./SectionGrid";
import ThreeColumnCalloutSection from "./ThreeColumnCalloutSection";

// cool-nights: a night-out-in-the-city look for class series. Deep navy and warm cream, red buttons and small red
// capitals above tight, bold Inter headings, rounded cards with soft shadows and marker-pen numbers.
// Colour roles are described in ./styles.ts.
//
// Sections' "Label above heading" (the small red capitals), hero buttons, the call to action's second link and
// image-and-text videos are all drawn by this theme.
//
// Sections not listed here (image, social media, testimonials, logos, FAQ, events, sidebar, menu) use the default
// theme's components, which pick up the cream page, Inter and the theme's colours from PageShell.
const coolNights = {
  name: "cool-nights",
  Header,
  PageShell,
  sections: {
    heroSection: HeroSection,
    richTextSection: RichTextSection,
    imageTextSection: ImageTextSection,
    sectionGrid: SectionGrid,
    threeColumnCalloutSection: ThreeColumnCalloutSection,
    callToActionSection: CallToActionSection,
    menuJumpSection: MenuJumpSection,
  },

  // Sub-themes, chosen in Edge Config as "cool-nights--<variant>". Each must also be listed in solo-themes.ts.
  variants: {
    // For the festive season: fairy lights around the Item purchase card. Switch back to "cool-nights" afterwards.
    christmas: { sections: { itemPurchaseSection: ChristmasItemPurchaseSection } },
  },
} satisfies Theme;

export default coolNights;
