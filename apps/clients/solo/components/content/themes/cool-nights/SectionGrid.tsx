import { stegaClean } from "next-sanity";
import type { SectionProps } from "../types";
import { eyebrow, onCard, onSurfaceLight, radius, raisedShadow, sectionHeading, sectionPadding } from "./styles";
import { HeadingText } from "../HeadingText";
import { Eyebrow } from "../Eyebrow";

// Three looks, chosen from the grid's settings:
//
//   Fact strip   "Show as cards" off and only Text sections inside: one raised white panel with the items side by
//                side, split by fine lines. In each item the "Label above heading" is a small red label, the
//                heading is bold and the biggest, and the body is normal-sized muted text, e.g.
//                "WHEN / Every Monday / 7:30–10pm". Straight after the hero it rides up over the hero's bottom edge
//                (globals.css).
//   Cards        "Show as cards" on: Text sections become see-through feature cards numbered 01, 02, 03 in a
//                marker font; anything else (e.g. image-and-text profiles) becomes a white card with a shadow.
//   Plain        "Show as cards" off with other sections: a plain grid with rounded images.
export default function SectionGrid({ section, renderSection }: SectionProps<"sectionGrid">) {
  const items = section.items ?? [];
  if (!items.length) return null;

  const columns = stegaClean(section.maxColumns) || 3;
  const gridColumns = {
    2: "sm:grid-cols-2",
    // Three across from md up, as on the original site (one column on phones, no two-column step in between).
    3: "md:grid-cols-3",
    4: "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
    5: "sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5",
  }[columns];
  const strip = !section.cards && items.every((item) => item._type === "richTextSection");
  let textCardNumber = 0;

  // A 46rem block centred over the grid, with its text aligned left, like the original site's teachers heading.
  const intro = (section.eyebrow || section.heading || section.body) && (
    <div className="mx-auto mb-12 max-w-[46rem]">
      <Eyebrow section={section} className={eyebrow} />
      {section.heading && (
        <h2 className={sectionHeading}>
          <HeadingText section={section} />
        </h2>
      )}
      {section.body && <p className="mt-5 text-[1.05rem] text-(--section-muted)">{section.body}</p>}
    </div>
  );

  if (strip) {
    return (
      // Transparent, so where it overlaps the hero the hero shows around the panel.
      <section data-cn-strip="" className="relative z-10 px-4 py-10 sm:px-6">
        <div className="mx-auto max-w-6xl">
          {intro}
          <div
            className={`grid overflow-hidden ${radius} ${onSurfaceLight} ${raisedShadow} divide-y divide-(--section-border) md:auto-cols-fr md:grid-flow-col md:divide-x md:divide-y-0`}
          >
            {items.map((item) => (
              <div
                key={item._key}
                // Label, heading and body sized like the original site's facts (0.7rem / 1.15rem / 0.92rem). The label size
                // and both letter-spacings are marked important (!) because PageShell styles every label and heading
                // with selectors of the same weight.
                className="min-w-0 px-[1.65rem] py-[1.4rem] [&_[data-eyebrow]]:mb-0.5 [&_[data-eyebrow]]:text-[0.7rem]! [&_[data-eyebrow]]:tracking-[0.11em]! [&_h2]:text-[1.15rem] [&_h2]:leading-snug [&_h2]:tracking-normal! [&_div]:mt-0 [&_p]:mt-0 [&_p]:text-[0.92rem]"
              >
                {renderSection(item, { compact: true })}
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    // data-cn-continues: without a heading of its own, straight after a Text section, the grid reads as part of
    // that section (its top padding goes; see globals.css), like the original site's intro and feature cards.
    <section data-cn-continues={intro ? undefined : ""} className={`px-4 sm:px-6 ${sectionPadding}`}>
      <div className="mx-auto max-w-6xl">
        {intro}
        <div className={`grid grid-cols-1 gap-5 ${gridColumns}`}>
          {items.map((item) => {
            const imageRatio = item._type === "imageSection" ? stegaClean(item.aspectRatio) || "original" : null;
            const spanClass =
              item._type === "threeColumnCalloutSection" || imageRatio === "16:9" || imageRatio === "3:1"
                ? "sm:col-span-2"
                : imageRatio === "9:16"
                  ? "sm:row-span-2"
                  : "";
            const textCard = section.cards && item._type === "richTextSection";
            const number = textCard ? String(++textCardNumber).padStart(2, "0") : null;
            const cardClass = !section.cards
              ? "[&_img]:rounded-[1.25rem]"
              : textCard
                ? `min-h-72 border border-(--section-border) bg-[color-mix(in_srgb,var(--cn-surface-light)_58%,transparent)] p-8 ${onCard} ${radius}`
                : `overflow-hidden ${onSurfaceLight} ${radius} shadow-[0_20px_25px_rgb(0_0_0/0.18)]`;

            return (
              <div
                key={item._key}
                className={`flex h-full min-w-0 flex-col [&>section]:h-full [&>section]:w-full ${spanClass} ${cardClass}`}
              >
                {number && (
                  <span aria-hidden="true" className="mb-8 block font-marker text-[2rem] leading-none text-(--cn-kicker)">
                    {number}
                  </span>
                )}
                {renderSection(item, { compact: true })}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
