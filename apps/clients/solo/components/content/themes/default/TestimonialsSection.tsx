import { PortableText, type PortableTextComponents } from "@portabletext/react";
import Link from "next/link";
import { stegaClean } from "next-sanity";
import SanityPicture from "../SanityPicture";
import { EXCERPT_HIGHLIGHT_MARK, highlightExcerpt, isTestimonial, sectionBackground } from "../shared";
import type { SectionProps } from "../types";
import { HeadingText } from "../HeadingText";

// The excerpt, highlighted where it appears in the full testimonial: the org's secondary colour, solid, with
// the readable text colour worked out for it (white or near-black). Dance Engine cerise if the org hasn't set one.
const quoteComponents: PortableTextComponents = {
  marks: {
    [EXCERPT_HIGHLIGHT_MARK]: ({ children }) => (
      <mark className="rounded-sm bg-[var(--org-custom-secondary,var(--color-cerise-logo))] px-1 font-semibold text-[var(--org-custom-secondary-text,var(--color-white))] [box-decoration-break:clone]">
        {children}
      </mark>
    ),
  },
};

export default function TestimonialsSection({ section, project }: SectionProps<"testimonialsSection">) {
  const testimonials = section.testimonials?.filter(isTestimonial) || [];
  if (testimonials.length === 0) return null;

  // Columns follow how many testimonials there are, and the row narrows to fit, so a few never sit
  // off to one side: one is a single centred card, two or four are pairs, three or more otherwise go three across.
  // Cards are flex items (not grid cells) so a short last row is centred too, e.g. the fifth of five.
  // Photos: larger in the card (the default), small beside the name, or not at all.
  const imageDisplay = stegaClean(section.imageDisplay) || "card";

  const count = testimonials.length;
  const columns = count === 1 ? 1 : count === 2 || count === 4 ? 2 : 3;
  const layout = {
    1: { row: "max-w-2xl", card: "w-full" },
    2: { row: "max-w-4xl", card: "w-full md:w-[calc((100%-1.5rem)/2)]" },
    3: { row: "max-w-6xl", card: "w-full md:w-[calc((100%-1.5rem)/2)] lg:w-[calc((100%-3rem)/3)]" },
  }[columns];

  // The org's dark background (Dance Engine navy if not set), or the "Background colour" chosen in Sanity, which
  // SanityPage paints around the section. --fg is the readable text colour worked out for it (white or
  // near-black); every text, card and outline colour below is made from it, so the section stays readable
  // whatever background is used.
  const band = sectionBackground(section)
    ? "[--fg:var(--section-fg)]"
    : "bg-[var(--org-custom-background-dark,#01164d)] [--fg:var(--org-custom-background-dark-text,var(--color-white))]";

  return (
    <section data-slope-fill="" className={`${band} px-6 pt-[calc(4rem+var(--slope-extend-top,0px))] pb-[calc(4rem+var(--slope-extend-bottom,0px))] text-(--fg) sm:px-10`}>
      <div className="mx-auto max-w-6xl">
        <div className="mx-auto max-w-3xl text-center">
          {section.heading && <h2 className="text-3xl font-bold tracking-tight sm:text-4xl"><HeadingText section={section} /></h2>}
          {section.body && <p className="mt-4 text-(--fg)/75">{section.body}</p>}
        </div>
        <div className={`mx-auto mt-10 flex flex-wrap justify-center gap-6 ${layout.row}`}>
          {testimonials.map((testimonial) => {
            const attribution = (
              <span className="inline-flex items-center gap-3">
                {/* Drawn at 48px (size-12); 96 and 144 cover 2x and 3x screens. */}
                {imageDisplay === "name" && (
                  <SanityPicture
                    project={project}
                    image={testimonial.image}
                    shape={{ aspect: 1, widths: [48, 96, 144] }}
                    sizes="48px"
                    loading="lazy"
                    alt={testimonial.image?.alt || ""}
                    className="size-12 rounded-full object-cover"
                  />
                )}
                <span className="font-semibold">{testimonial.name}</span>
              </span>
            );
            const cardPhoto = imageDisplay === "card" && testimonial.image?.asset ? (
              // Drawn at 80px (size-20), or 96px (size-24) beside the text; 192 and 288 cover 2x and 3x screens.
              <SanityPicture
                project={project}
                image={testimonial.image}
                shape={{ aspect: 1, widths: [96, 192, 288] }}
                sizes="96px"
                loading="lazy"
                alt={testimonial.image?.alt || ""}
                className="size-20 shrink-0 rounded-full object-cover ring-2 ring-(--fg)/20 @[26rem]:size-24"
              />
            ) : null;

            // When the excerpt is found in the full testimonial, show the testimonial in full with the excerpt
            // highlighted in place. Otherwise (no full text, or the excerpt was edited) show it separately below.
            const highlighted = highlightExcerpt(testimonial.quote, testimonial.shortQuote);

            return (
              // A container, so the photo's position follows the card's own width (cards can be 1, 2 or 3 to a row):
              // centred above the text in narrow cards; from 26rem (416px) of card width, on the left, centred against the text and name.
              <figure key={testimonial._id} className={`@container rounded-2xl bg-(--fg)/10 p-6 ring-1 ring-(--fg)/15 ${layout.card}`}>
                <div className={`flex h-full flex-col ${cardPhoto ? "items-center gap-5 @[26rem]:flex-row @[26rem]:gap-6" : ""}`}>
                  {cardPhoto}
                  <div className="flex w-full min-w-0 flex-1 flex-col">
                    <blockquote className="flex-1">
                      {highlighted.blocks.length > 0 && (
                        <div className={`[&_a]:underline [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-5 ${highlighted.found ? "text-xl leading-snug text-(--fg)/85 sm:text-2xl" : "text-sm leading-relaxed text-(--fg)/75"}`}>
                          <PortableText value={highlighted.blocks} components={quoteComponents} />
                        </div>
                      )}
                      {!highlighted.found && (
                        <p className="mt-5 border-l-4 border-[var(--org-custom-secondary,var(--color-cerise-logo))] bg-(--fg)/10 px-4 py-3 text-xl font-semibold leading-snug text-(--fg)">
                          “{testimonial.shortQuote}”
                        </p>
                      )}
                    </blockquote>
                    <figcaption className="mt-4 text-base text-(--fg)/75">
                      {testimonial.link ? (
                        <Link href={stegaClean(testimonial.link)} className="transition hover:text-(--fg) hover:underline">
                          {attribution}
                        </Link>
                      ) : attribution}
                    </figcaption>
                  </div>
                </div>
              </figure>
            );
          })}
        </div>
      </div>
    </section>
  );
}
