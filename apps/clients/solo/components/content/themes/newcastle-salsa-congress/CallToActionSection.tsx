import Link from "next/link";
import { stegaClean } from "next-sanity";
import { Eyebrow } from "../Eyebrow";
import { HeadingText } from "../HeadingText";
import PlainOrRichText from "../PlainOrRichText";
import type { SectionProps } from "../types";
import GlitterBall from "./GlitterBall";
import { outlineButton, primaryButton, roomCard } from "./styles";

// A panel with the glitter ball coming down from its top edge.
export default function CallToActionSection({ section, compact = false }: SectionProps<"callToActionSection">) {
  return (
    <section className={compact ? "h-full" : "px-6 py-16 sm:px-10"}>
      <div
        className={`relative isolate mx-auto overflow-clip text-center ${roomCard} ${
          compact ? "h-full px-6 py-8" : "max-w-5xl px-6 pt-44 pb-16 sm:px-12 sm:pt-52"
        }`}
      >
        {!compact && <GlitterBall className="absolute -top-24 left-1/2 -z-10 w-60 -translate-x-1/2 sm:-top-28 sm:w-72" />}
        <Eyebrow section={section} />
        {section.heading && (
          <h2 className="[text-shadow:0_2px_12px_#000]">
            <HeadingText section={section} />
          </h2>
        )}
        <PlainOrRichText value={section.body} className="mx-auto mt-5 max-w-2xl text-lg text-(--section-fg)/90 [text-shadow:0_1px_6px_#000]" />
        {((section.label && section.href) || (section.secondaryLabel && section.secondaryHref)) && (
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {section.label && section.href && (
              <Link href={stegaClean(section.href)} className={primaryButton}>{section.label}</Link>
            )}
            {section.secondaryLabel && section.secondaryHref && (
              <Link href={stegaClean(section.secondaryHref)} className={`${outlineButton} bg-black/50`}>{section.secondaryLabel}</Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
