import type { SectionProps } from "../types";
import { ItemPurchaseLayout } from "../default/ItemPurchaseSection";
import CandyCane from "./CandyCane";
import { LightString } from "./ChristmasLights";
import Santa from "./Santa";

// The "christmas" variant's Item purchase section: the default layout with a Santa to the left of the section's
// label and heading, a
// cluster of candy canes in the card's bottom-right corner, and a string of fairy lights hung along the top of the
// section. In a grid cell the section is too small for the lights, so they're left out. The canes stay in the card's
// corner, clear of its price and button.
export default function ChristmasItemPurchaseSection(props: SectionProps<"itemPurchaseSection">) {
  return ItemPurchaseLayout(props, {
    // To the left of the label and heading.
    headingDecoration: <Santa className="block h-24 w-20" />,
    cardDecoration: (
      <>
        {/* In the bottom-right corner, back to front: a shorter cane leaning right behind (hook curling out past
            the card's edge), the main cane leaning in, and a small one leaning left in front with its hook curling
            the other way. Their feet sit just below the card. */}
        <CandyCane className="absolute -right-5 -bottom-3 h-24 w-10" tilt={8} flip />
        <CandyCane className="absolute -right-3 -bottom-4 h-28 w-12" tilt={-15} flip />
        <CandyCane className="absolute right-3 -bottom-5 h-20 w-9" tilt={-20} />
      </>
    ),
    // The cable runs along the section's top edge and the bulbs hang down into its top padding.
    sectionDecoration: props.compact ? undefined : <LightString className="top-0" />,
  });
}
