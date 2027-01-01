import { SectionGridLayout } from "../default/SectionGrid";
import type { SectionProps } from "../types";
import { roomCard } from "./styles";

/** The default grid, with dark cards. */
export default function SectionGrid(props: SectionProps<"sectionGrid">) {
  return SectionGridLayout(props, { cardClassName: `overflow-hidden ${roomCard} [&_h2]:text-4xl!` });
}
