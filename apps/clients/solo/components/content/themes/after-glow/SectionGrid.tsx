import { SectionGridLayout } from "../default/SectionGrid";
import type { SectionProps } from "../types";
import { onCard, paperShadow } from "./styles";

const tiltedCard = `overflow-hidden rounded-2xl ${onCard} ${paperShadow} transition-transform sm:odd:-rotate-1 sm:even:rotate-1 sm:hover:rotate-0 motion-reduce:transition-none`;

/** The default grid. "Show as cards" makes each item a slightly tilted card that straightens on hover. */
export default function SectionGrid(props: SectionProps<"sectionGrid">) {
  return SectionGridLayout(props, { cardClassName: tiltedCard });
}
