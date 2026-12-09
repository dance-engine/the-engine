import { PortableText } from "@portabletext/react";
import type { SectionProps } from "../types";
import SectionButtons from "../SectionButtons";
import { buttonStylesFor, eyebrow, sectionHeading, sectionPadding } from "./styles";
import { HeadingText } from "../HeadingText";
import { Eyebrow } from "../Eyebrow";

// Full width: the heading on the left and the text on the right (stacked on phones), like the original site's
// intro sections. Without a heading, the text sits in a single readable column.
//
// In a section grid: a small card body (heading and text), with no background of its own so the grid's card
// shows through. The grid restyles it as a feature card or a fact (see ./SectionGrid.tsx).
export default function RichTextSection({ section, compact = false }: SectionProps<"richTextSection">) {
  const buttonStyles = buttonStylesFor(section);
  const buttons = (className: string) => (
    <SectionButtons
      buttons={section.buttons}
      className={className}
      primaryClassName={buttonStyles.primary}
      secondaryClassName={buttonStyles.secondary}
    />
  );

  if (compact) {
    return (
      <section className="h-full">
        <Eyebrow section={section} className={eyebrow} />
        {section.heading && (
          <h2 className="text-[1.4rem] font-bold leading-tight text-(--cn-heading)">
            <HeadingText section={section} />
          </h2>
        )}
        {section.body && (
          <div className="mt-2 text-(--section-muted) [&>*+*]:mt-2 [&_a]:text-(--cn-action) [&_a]:underline [&_strong]:text-(--cn-heading)">
            <PortableText value={section.body} />
          </div>
        )}
        {buttons("mt-5")}
      </section>
    );
  }

  return (
    // data-cn-text: a grid without a heading straight after this one carries on from it (see globals.css).
    <section data-cn-text="" className={`px-4 sm:px-6 ${sectionPadding}`}>
      <div
        className={`mx-auto ${
          section.heading || section.eyebrow
            ? "grid max-w-6xl items-start gap-8 md:grid-cols-[0.9fr_1.1fr] md:gap-[clamp(2rem,7vw,7rem)]"
            : "max-w-3xl"
        }`}
      >
        {(section.eyebrow || section.heading) && (
          <div>
            <Eyebrow section={section} className={eyebrow} />
            {section.heading && (
              <h2 className={sectionHeading}>
                <HeadingText section={section} />
              </h2>
            )}
          </div>
        )}
        {/* The text column: the body, then the buttons under it (like the original site's playlist button). */}
        {(section.body || section.buttons?.length) && (
          <div>
            {section.body && (
              <div className="prose max-w-none text-[1.05rem] prose-p:first:mt-0 prose-p:last:mb-0">
                <PortableText value={section.body} />
              </div>
            )}
            {buttons("mt-6")}
          </div>
        )}
      </div>
    </section>
  );
}
