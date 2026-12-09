import Link from "next/link";
import { stegaClean } from "next-sanity";
import PlainOrRichText from "../PlainOrRichText";
import type { SectionProps } from "../types";
import { eyebrow, invertedPillButton, onAction, sectionHeading } from "./styles";
import { HeadingText } from "../HeadingText";
import { Eyebrow } from "../Eyebrow";

// A band in the primary colour: the label, heading and text on the left; on the right a pill button in the band's
// text colour, with the second link as a bold underlined text link under it (all stacked on phones, and in a
// section grid).
export default function CallToActionSection({ section, compact = false }: SectionProps<"callToActionSection">) {
  return (
    <section className={`px-4 sm:px-6 ${onAction} ${compact ? "h-full py-10" : "py-[clamp(3rem,7vw,5.5rem)]"}`}>
      <div
        className={`mx-auto flex max-w-6xl flex-col items-start gap-8 ${
          compact ? "" : "md:flex-row md:items-center md:justify-between md:gap-12"
        }`}
      >
        <div className="max-w-2xl">
          <Eyebrow section={section} className={eyebrow} />
          {section.heading && (
            <h2 className={compact ? "text-3xl font-bold leading-tight" : sectionHeading}>
              <HeadingText section={section} />
            </h2>
          )}
          <PlainOrRichText value={section.body} className="mt-4 text-[1.05rem] text-(--section-muted)" />
        </div>
        {((section.label && section.href) || (section.secondaryLabel && section.secondaryHref)) && (
          <div className="flex shrink-0 flex-col items-start gap-4">
            {section.label && section.href && (
              <Link href={stegaClean(section.href)} className={invertedPillButton}>
                {section.label}
              </Link>
            )}
            {section.secondaryLabel && section.secondaryHref && (
              <Link
                href={stegaClean(section.secondaryHref)}
                className="font-bold underline decoration-2 underline-offset-[0.18em] hover:no-underline"
              >
                {section.secondaryLabel}
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
