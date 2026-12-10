import { stegaClean } from "next-sanity";
import type { SectionProps } from "../types";
import { kicker } from "./styles";

// A jump target. With "Show title" on, the title is the small red capitals that sit above the next section's
// heading ("MEET THE TEACHERS" above "Three teachers. One shared class."): globals.css removes the next section's
// top padding so the two read as one. When the next section has a "Background colour", give this one the same
// colour so the band starts above the title. The top padding matches sectionPadding in ./styles.ts.
//
// The section's own "Label above heading" gives the same look with less setup (no matching colours), so prefer
// that and leave "Show title" off; titled jumps are kept for pages built before that field existed.
export default function MenuJumpSection({ section }: SectionProps<"menuJumpSection">) {
  // stegaClean: in preview the anchor carries invisible edit markers that would break the id.
  const anchor = stegaClean(section.anchor?.current);
  if (!anchor) return null;
  return section.showTitle && section.title ? (
    <section id={anchor} data-cn-kicker="" className="scroll-mt-4 px-4 pt-[clamp(4.5rem,9vw,8rem)] pb-3 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <p className={kicker}>{section.title}</p>
      </div>
    </section>
  ) : (
    <div id={anchor} data-jump-anchor="" aria-hidden="true" className="scroll-mt-4" />
  );
}
