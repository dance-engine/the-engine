import { PortableText, type PortableTextComponents } from "@portabletext/react";
import Link from "next/link";
import { stegaClean } from "next-sanity";
import SanityPicture from "../SanityPicture";
import { isTestimonial, sectionBackground } from "../shared";
import type { SectionProps } from "../types";
import { HeadingText } from "../HeadingText";

// Bold text in the testimonial is its highlight: the org's accent colour (else its secondary), solid, with the readable text
// colour worked out for it (white or near-black). Dance Engine cerise if the org hasn't set one. A theme can
// use another colour by setting --highlight-bg and --highlight-fg in its PageShell (e.g. MLF: its primary).
const quoteComponents: PortableTextComponents = {
  marks: {
    strong: ({ children }) => (
      <mark className="rounded-sm bg-[var(--highlight-bg,var(--org-custom-accent,var(--org-custom-secondary,var(--color-cerise-logo))))] px-1 font-semibold text-[var(--highlight-fg,var(--org-custom-accent-text,var(--org-custom-secondary-text,var(--color-white))))] [box-decoration-break:clone]">
        {children}
      </mark>
    ),
  },
};

export default function TestimonialsSection({ section, project }: SectionProps<"testimonialsSection">) {
  const testimonials = section.testimonials?.filter(isTestimonial) || [];
  if (testimonials.length === 0) return null;

  // Photos: larger in the card (the default), small beside the name, or not at all.
  const imageDisplay = stegaClean(section.imageDisplay) || "card";

  // Bento-style stacking: cards are as tall as their own text and fill columns top to bottom (CSS columns),
  // so short and long testimonials pack together with no gaps under the shorter ones. The number of columns
  // follows how many testimonials there are, and the block narrows to fit, so a few never sit off to one
  // side: one is a single centred card, two are two columns, three or more are three.
  const count = testimonials.length;
  const columns = Math.min(count, 3) as 1 | 2 | 3;
  const layout = {
    1: "max-w-2xl",
    2: "max-w-4xl md:columns-2",
    3: "max-w-6xl md:columns-2 lg:columns-3",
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
        <div className={`mx-auto mt-10 gap-6 ${layout}`}>
          {testimonials.map((testimonial) => {
            // The name, unless "Show name" is unticked on the testimonial (ones saved before it existed show it).
            const showName = testimonial.showName !== false;
            const namePhoto = imageDisplay === "name" && testimonial.image?.asset;
            // The name sits just under the quote, led by a short dash in the highlight colour (like the "—" before
            // a quote's author), so it reads as part of the quote rather than a separate line of the card.
            const attribution = (
              <span className="inline-flex items-center gap-3">
                <span aria-hidden="true" className="h-0.5 w-6 shrink-0 rounded-full bg-[var(--highlight-bg,var(--org-custom-accent,var(--org-custom-secondary,var(--color-cerise-logo))))]" />
                {/* Drawn at 48px (size-12); 96 and 144 cover 2x and 3x screens. */}
                {namePhoto && (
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
                {showName && <span className="font-semibold">{testimonial.name}</span>}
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

            return (
              // A container, so the photo's position follows the card's own width (cards can be 1, 2 or 3 to a row):
              // centred above the text in narrow cards; from 26rem (416px) of card width, on the left, centred against the text and name.
              <figure key={testimonial._id} className="@container mb-6 break-inside-avoid rounded-2xl bg-(--fg)/10 p-6 ring-1 ring-(--fg)/15 last:mb-0">
                <div className={`flex h-full flex-col ${cardPhoto ? "items-center gap-5 @[26rem]:flex-row @[26rem]:gap-6" : ""}`}>
                  {cardPhoto}
                  <div className="flex w-full min-w-0 flex-1 flex-col">
                    <blockquote className="flex-1">
                      <div className="text-xl font-light italic leading-snug text-(--fg)/85 sm:text-2xl [&_a]:underline [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-2 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_ul]:list-disc [&_ul]:pl-5">
                        <PortableText value={testimonial.quote ?? []} components={quoteComponents} />
                      </div>
                    </blockquote>
                    {(showName || namePhoto) && (
                      <figcaption className="mt-3 text-right text-base text-(--fg)">
                        {testimonial.link ? (
                          <Link href={stegaClean(testimonial.link)} className="underline-offset-4 transition hover:underline">
                            {attribution}
                          </Link>
                        ) : attribution}
                      </figcaption>
                    )}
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
