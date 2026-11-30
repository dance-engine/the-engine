import { PortableText, type PortableTextComponents } from "@portabletext/react";
import Link from "next/link";
import { stegaClean } from "next-sanity";
import SanityPicture from "../SanityPicture";
import { EXCERPT_HIGHLIGHT_MARK, highlightExcerpt, isTestimonial, sectionBackground } from "../shared";
import type { SectionProps } from "../types";
import { onWine, smallCaps } from "./styles";
import { HeadingText } from "../HeadingText";

// The excerpt, highlighted where it appears in the full testimonial: full-strength text on a faint gold wash.
const quoteComponents: PortableTextComponents = {
  marks: {
    [EXCERPT_HIGHLIGHT_MARK]: ({ children }) => (
      <mark className="rounded-sm bg-(--cc-gold)/25 px-1 text-(--section-fg) [box-decoration-break:clone]">{children}</mark>
    ),
  },
};

// A wine band (the org's secondary colour, or the "Background colour" chosen in Sanity, which SanityPage paints
// around the section; colours below use --section-bg and --section-fg, which both set) with the name beneath each testimonial in spaced capitals.
// When the short quote is found in the full testimonial, the testimonial is shown in full in serif italics with
// the short quote highlighted in place; otherwise the short quote is shown large, with the full text smaller below.
// Several testimonials stack, divided by faint gold lines.
export default function TestimonialsSection({ section, project }: SectionProps<"testimonialsSection">) {
  const testimonials = section.testimonials?.filter(isTestimonial) || [];
  if (testimonials.length === 0) return null;
  // Photos: larger alongside the quote (the default), small beside the name, or not at all.
  const imageDisplay = stegaClean(section.imageDisplay) || "card";

  return (
    <section className={`px-6 py-14 text-center sm:px-10 ${sectionBackground(section) ? "" : onWine}`}>
      <div className="mx-auto max-w-4xl">
        {(section.heading || section.body) && (
          <div className="mb-10">
            {section.heading && <h2 className="text-3xl sm:text-4xl"><HeadingText section={section} /></h2>}
            {section.body && <p className="mx-auto mt-3 max-w-2xl text-(--section-muted)">{section.body}</p>}
          </div>
        )}
        <div className="divide-y divide-(--cc-gold)/30">
          {testimonials.map((testimonial) => {
            const attribution = (
              <span className="inline-flex items-center gap-3">
                {imageDisplay === "name" && testimonial.image?.asset && (
                  <SanityPicture
                    project={project}
                    image={testimonial.image}
                    shape={{ aspect: 1, widths: [40, 80, 120] }}
                    sizes="40px"
                    loading="lazy"
                    alt={testimonial.image?.alt || ""}
                    className="size-10 rounded-full object-cover ring-1 ring-(--cc-gold)/60"
                  />
                )}
                <span className={smallCaps}>{testimonial.name}</span>
              </span>
            );

            const cardPhoto = imageDisplay === "card" && testimonial.image?.asset ? (
              // Drawn at 80px (size-20), or 112px (size-28) beside the text; 224 and 336 cover 2x and 3x screens.
              <SanityPicture
                project={project}
                image={testimonial.image}
                shape={{ aspect: 1, widths: [112, 224, 336] }}
                sizes="112px"
                loading="lazy"
                alt={testimonial.image?.alt || ""}
                className="size-20 shrink-0 rounded-full object-cover ring-1 ring-(--cc-gold)/60 ring-offset-4 ring-offset-(--section-bg) @[36rem]:size-28"
              />
            ) : null;

            const highlighted = highlightExcerpt(testimonial.quote, testimonial.shortQuote);

            const content = (
              <>
                {highlighted.found ? (
                  <blockquote className="mx-auto max-w-3xl font-classy text-2xl italic leading-snug text-(--section-muted) text-balance sm:text-3xl [&_p]:my-3">
                    <PortableText value={highlighted.blocks} components={quoteComponents} />
                  </blockquote>
                ) : (
                  <blockquote>
                    <p className="font-classy text-3xl italic leading-tight text-balance sm:text-4xl">
                      “{testimonial.shortQuote}”
                    </p>
                    {testimonial.quote && (
                      <div className="mx-auto mt-5 max-w-2xl text-base text-(--section-muted) [&_p]:my-2">
                        <PortableText value={testimonial.quote} />
                      </div>
                    )}
                  </blockquote>
                )}
                <figcaption className="mt-5">
                  {testimonial.link ? (
                    <Link href={stegaClean(testimonial.link)} className="underline-offset-4 transition hover:underline">
                      {attribution}
                    </Link>
                  ) : attribution}
                </figcaption>
              </>
            );

            return (
              // A container, so the photo's position follows the testimonial's own width: centred above the
              // text when narrow; from 36rem (576px), on the left, centred against the text and name (left-aligned).
              <figure key={testimonial._id} className="@container py-8 first:pt-0 last:pb-0">
                {cardPhoto ? (
                  <div className="flex flex-col items-center gap-6 @[36rem]:flex-row @[36rem]:gap-8 @[36rem]:text-left">
                    {cardPhoto}
                    <div className="min-w-0 flex-1">{content}</div>
                  </div>
                ) : content}
              </figure>
            );
          })}
        </div>
      </div>
    </section>
  );
}
