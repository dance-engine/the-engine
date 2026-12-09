import { PortableText } from "@portabletext/react";
import Link from "next/link";
import { stegaClean } from "next-sanity";
import type { SectionProps } from "../types";
import { eyebrow, onSurfaceLight, pillButton, raisedShadow, sectionHeading, sectionPadding } from "./styles";
import { HeadingText } from "../HeadingText";
import { Eyebrow } from "../Eyebrow";

// A raised white card on the page: the label and heading on the left, the text and button on the right (stacked on phones).
// Good for a "Who is this for?" or "What to expect" panel that should stand out from the plain text sections.
export default function ThreeColumnCalloutSection({ section }: SectionProps<"threeColumnCalloutSection">) {
  return (
    <section className={`px-4 sm:px-6 ${sectionPadding}`}>
      <div
        className={`mx-auto grid max-w-6xl gap-8 rounded-[1.6rem] p-[clamp(2rem,5vw,4rem)] md:grid-cols-[0.85fr_1.15fr] md:gap-[clamp(2rem,7vw,7rem)] ${onSurfaceLight} ${raisedShadow}`}
      >
        <div>
          <Eyebrow section={section} className={eyebrow} />
          {section.heading && (
            <h2 className={sectionHeading}>
              <HeadingText section={section} />
            </h2>
          )}
        </div>
        <div>
          {section.body && (
            <div className="prose max-w-none text-[1.05rem] prose-p:first:mt-0 prose-p:last:mb-0">
              <PortableText value={section.body} />
            </div>
          )}
          {section.label && section.href && (
            <Link href={stegaClean(section.href)} className={`mt-7 ${pillButton}`}>
              {section.label}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
