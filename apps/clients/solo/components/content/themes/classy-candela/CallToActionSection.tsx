import Link from "next/link";
import { stegaClean } from "next-sanity";
import PlainOrRichText from "../PlainOrRichText";
import type { SectionProps } from "../types";
import { candelaEyebrow, onWine } from "./styles";
import { HeadingText } from "../HeadingText";
import { Eyebrow } from "../Eyebrow";

// A wine band (secondary) with a serif italic line and one button. The button is the org's primary colour
// with a gold edge, so it still stands out if primary and secondary are close shades of the same red.
export default function CallToActionSection({ section, compact = false }: SectionProps<"callToActionSection">) {
  return (
    <section className={`px-6 text-center ${onWine} ${compact ? "h-full py-10" : "py-16 sm:px-10"}`}>
      <div className="mx-auto max-w-3xl">
        <Eyebrow section={section} className={candelaEyebrow} />
        {section.heading && <h2 className="text-4xl italic sm:text-5xl"><HeadingText section={section} /></h2>}
        <PlainOrRichText value={section.body} className="mx-auto mt-4 max-w-xl text-(--section-muted)" />
        {((section.label && section.href) || (section.secondaryLabel && section.secondaryHref)) && (
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
            {section.label && section.href && (
              <Link
                href={stegaClean(section.href)}
                className="inline-flex items-center border border-(--cc-gold) bg-(--cc-action) px-8 py-3 text-sm font-medium uppercase tracking-[0.2em] text-(--cc-action-text) transition hover:brightness-110"
              >
                {section.label}
              </Link>
            )}
            {section.secondaryLabel && section.secondaryHref && (
              <Link
                href={stegaClean(section.secondaryHref)}
                className="text-sm font-medium uppercase tracking-[0.2em] underline decoration-(--cc-gold) underline-offset-8 hover:text-(--cc-gold)"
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
