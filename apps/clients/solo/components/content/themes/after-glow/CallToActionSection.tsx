import Link from "next/link";
import { stegaClean } from "next-sanity";
import { mainSectionBackground, mainSectionMutedText, mainSectionText } from "../default/styles";
import { Eyebrow } from "../Eyebrow";
import { HeadingText } from "../HeadingText";
import PlainOrRichText from "../PlainOrRichText";
import type { SectionProps } from "../types";
import { outlineButton, paperShadow, primaryButton } from "./styles";

// A rounded panel in the main section colour, with the emoji bar stuck to its top edge.
export default function CallToActionSection({ section, compact = false }: SectionProps<"callToActionSection">) {
  return (
    <section className={compact ? "h-full" : "px-6 py-16 sm:px-10"}>
      <div
        className={`relative mx-auto text-center ${mainSectionBackground} ${mainSectionText} ${
          compact ? "h-full px-6 py-8" : `max-w-5xl rounded-[2rem] px-6 py-16 sm:px-12 ${paperShadow}`
        }`}
      >
        {!compact && (
          // White like the one on event pages.
          <span
            aria-hidden="true"
            className={`absolute -top-6 left-1/2 -translate-x-1/2 -rotate-3 rounded-full bg-white px-4 py-2 text-xl whitespace-nowrap ${paperShadow}`}
          >
            🔥 🪩 💖
          </span>
        )}
        <Eyebrow section={section} />
        {section.heading && (
          <h2 className={`leading-none ${compact ? "text-3xl" : "text-4xl sm:text-5xl"}`}>
            <HeadingText section={section} />
          </h2>
        )}
        <PlainOrRichText value={section.body} className={`mx-auto mt-5 max-w-2xl text-lg ${mainSectionMutedText}`} />
        {((section.label && section.href) || (section.secondaryLabel && section.secondaryHref)) && (
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {section.label && section.href && (
              <Link href={stegaClean(section.href)} className={primaryButton}>{section.label}</Link>
            )}
            {section.secondaryLabel && section.secondaryHref && (
              <Link href={stegaClean(section.secondaryHref)} className={outlineButton}>{section.secondaryLabel}</Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
