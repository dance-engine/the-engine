import { stegaClean } from "next-sanity";
import type { SectionProps } from "../types";
import { HeadingText } from "../HeadingText";
import { Eyebrow } from "../Eyebrow";
import { defaultEyebrow } from "./styles";

export default function SectionGrid(props: SectionProps<"sectionGrid">) {
  return SectionGridLayout(props);
}

const defaultCard = "overflow-hidden rounded-2xl shadow-sm ring-1 ring-(--section-border,var(--area-border,var(--color-slate-200)))";

/** The default grid. A theme that keeps the layout but has its own cards (e.g. after-glow) calls this with their classes. */
export function SectionGridLayout(
  { section, renderSection }: SectionProps<"sectionGrid">,
  { cardClassName = defaultCard }: { cardClassName?: string } = {},
) {
  const columns = stegaClean(section.maxColumns) || 3;
  const gridColumns = {
    2: "sm:grid-cols-2",
    3: "sm:grid-cols-2 lg:grid-cols-3",
    4: "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
    5: "sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5",
  }[columns];

  // "Show as cards" in Sanity: each item gets the card classes.
  const cardClass = section.cards ? cardClassName : "";

  if (!section.items?.length) return null;

  return (
    <section className="bg-(--section-bg,var(--org-custom-background-light,var(--color-white))) px-6 py-14 sm:px-10">
      <div className="mx-auto max-w-7xl">
        {(section.eyebrow || section.heading || section.body) && (
          <div className="mx-auto mb-10 max-w-3xl text-center">
            <Eyebrow section={section} className={defaultEyebrow} />
            {section.heading && <h2 className="text-3xl font-bold tracking-tight sm:text-4xl"><HeadingText section={section} /></h2>}
            {section.body && <p className="mt-4 text-(--section-muted,var(--area-muted,var(--color-slate-600)))">{section.body}</p>}
          </div>
        )}
        <div className={`grid grid-cols-1 gap-6 ${gridColumns}`}>
          {section.items.map((item) => {
            const imageRatio = item._type === "imageSection"
              ? stegaClean(item.aspectRatio) || "original"
              : null;
            const spanClass = item._type === "threeColumnCalloutSection" || imageRatio === "16:9" || imageRatio === "3:1"
              ? "sm:col-span-2"
              : imageRatio === "9:16"
                ? "sm:row-span-2"
                : "";

            return (
              <div
                key={item._key}
                className={`h-full min-w-0 [&>section]:flex [&>section]:h-full [&>section]:w-full [&>section]:items-start [&>section>div]:w-full ${spanClass} ${cardClass}`}
              >
                {renderSection(item, { compact: true })}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
