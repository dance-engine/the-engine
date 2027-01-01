import { FaqLayout } from "../default/FaqSection";
import type { SectionProps } from "../types";
import { roomCard } from "./styles";

/** The default questions, each on its own card. */
export default function FaqSection(props: SectionProps<"faqSection">) {
  return FaqLayout(props, { listClassName: "space-y-3", itemClassName: `px-5 py-4 ${roomCard}` });
}
