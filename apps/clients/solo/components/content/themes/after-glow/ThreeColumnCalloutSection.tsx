import { PortableText } from "@portabletext/react";
import Link from "next/link";
import { stegaClean } from "next-sanity";
import { altSectionBackground, altSectionProse, altSectionText } from "../default/styles";
import { Eyebrow } from "../Eyebrow";
import { HeadingText } from "../HeadingText";
import type { SectionProps } from "../types";
import { paperShadow, primaryButton } from "./styles";

// A rounded panel in the alternate section colour: heading, text and button side by side, stacked on phones.
export default function ThreeColumnCalloutSection({ section, compact = false }: SectionProps<"threeColumnCalloutSection">) {
  return (
    <section className={compact ? "h-full" : "px-6 py-10 sm:px-10"}>
      <div
        className={`mx-auto grid items-center gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] md:gap-12 ${altSectionBackground} ${altSectionText} ${
          compact ? "h-full p-6" : `max-w-6xl rounded-[2rem] p-8 sm:p-12 ${paperShadow}`
        }`}
      >
        <div>
          <Eyebrow section={section} />
          {section.heading && (
            <h2 className="text-3xl leading-none sm:text-4xl">
              <HeadingText section={section} />
            </h2>
          )}
        </div>
        <div className={`${altSectionProse} max-w-none prose-p:my-2`}>
          {section.body && <PortableText value={section.body} />}
        </div>
        <div>
          {section.label && section.href && (
            <Link href={stegaClean(section.href)} className={primaryButton}>{section.label}</Link>
          )}
        </div>
      </div>
    </section>
  );
}
