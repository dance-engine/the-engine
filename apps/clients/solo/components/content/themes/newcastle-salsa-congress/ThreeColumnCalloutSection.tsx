import { PortableText } from "@portabletext/react";
import Link from "next/link";
import { stegaClean } from "next-sanity";
import { areaProse } from "../default/styles";
import { Eyebrow } from "../Eyebrow";
import { HeadingText } from "../HeadingText";
import type { SectionProps } from "../types";
import { primaryButton, rainbowLine, roomCard } from "./styles";

// A card with a rainbow top edge: heading, text and button side by side, stacked on phones.
export default function ThreeColumnCalloutSection({ section, compact = false }: SectionProps<"threeColumnCalloutSection">) {
  return (
    <section className={compact ? "h-full" : "px-6 py-10 sm:px-10"}>
      <div
        className={`relative mx-auto grid items-center gap-8 overflow-clip md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] md:gap-12 ${roomCard} ${
          compact ? "h-full p-6" : "max-w-6xl p-8 sm:p-12"
        }`}
      >
        <div aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 ${rainbowLine}`} />
        <div>
          <Eyebrow section={section} />
          {section.heading && <h2><HeadingText section={section} /></h2>}
        </div>
        <div className={`${areaProse} max-w-none prose-p:my-2`}>{section.body && <PortableText value={section.body} />}</div>
        <div>
          {section.label && section.href && (
            <Link href={stegaClean(section.href)} className={primaryButton}>{section.label}</Link>
          )}
        </div>
      </div>
    </section>
  );
}
