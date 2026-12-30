import { stegaClean } from "next-sanity";
import { Eyebrow } from "../Eyebrow";
import { HeadingText } from "../HeadingText";
import PlainOrRichText from "../PlainOrRichText";
import SanityPicture from "../SanityPicture";
import SectionButtons from "../SectionButtons";
import { headingSize } from "../shared";
import type { SectionProps } from "../types";
import { outlineButton, paperShadow, primaryButton, print, titleSize } from "./styles";

// How much HeadingText scales each "Heading size" up.
const headingScales = { normal: 1, big: 1.35, massive: 1.8 };

// The opening of an event page, for content: a big title beside the picture as a tilted print. The "Feature image" (often
// a logo) goes in the print too, under the picture, on the main section colour. "Feature image position" sets the
// print's side. Without either image it's just the text, centred.
export default function HeroSection({ section, project, compact = false }: SectionProps<"heroSection">) {
  const hasImage = Boolean(section.image?.asset);
  const hasFeatureImage = Boolean(section.featureImage?.asset);
  const hasPrint = hasImage || hasFeatureImage;
  const sideBySide = hasPrint && !compact;
  const printOnLeft = stegaClean(section.featureImagePosition) === "left";
  const heading = stegaClean(section.heading) ?? "";
  const pictureSizes = sideBySide ? "(min-width: 1152px) 500px, (min-width: 1024px) 45vw, 80vw" : "80vw";

  return (
    <section className={compact ? "h-full p-6" : "px-6 py-14 sm:px-10 lg:py-20"}>
      <div className={`mx-auto grid max-w-6xl items-center gap-12 ${sideBySide ? "lg:grid-cols-2 lg:gap-16" : ""}`}>
        <div className={`@container min-w-0 text-center ${sideBySide ? `lg:text-left ${printOnLeft ? "lg:order-2" : ""}` : ""}`}>
          <Eyebrow section={section} />
          {section.heading && (
            <h1
              className="font-black leading-[0.92] tracking-[-0.055em] text-balance [overflow-wrap:anywhere]"
              style={{ fontSize: titleSize(heading, { widest: sideBySide ? 15 : 10, scale: headingScales[headingSize(section) ?? "normal"] }) }}
            >
              <HeadingText section={section} />
            </h1>
          )}
          <PlainOrRichText value={section.body} className={`mt-6 max-w-2xl text-lg text-(--section-muted) mx-auto ${sideBySide ? "lg:mx-0" : ""}`} />
          <SectionButtons
            buttons={section.buttons}
            className={`mt-7 justify-center ${sideBySide ? "lg:justify-start" : ""}`}
            primaryClassName={primaryButton}
            secondaryClassName={outlineButton}
          />
        </div>
        {hasPrint && (
          <div className="relative isolate mx-auto my-4 w-4/5 max-w-md">
            <div
              aria-hidden="true"
              className={`absolute inset-0 -z-10 -rotate-[8deg] rounded-2xl bg-linear-145 from-(--org-custom-accent) to-(--org-custom-secondary) ${paperShadow}`}
            />
            <div className={`rotate-[5deg] ${print}`}>
              {hasImage && (
                // The main image the page waits on, so load it straight away.
                <SanityPicture
                  project={project}
                  image={section.image}
                  shape={{ aspect: 1.15, widths: [480, 800, 1200] }}
                  sizes={pictureSizes}
                  alt={section.image?.alt || ""}
                  fetchPriority="high"
                  className="aspect-[1.15] w-full rounded-lg object-cover"
                />
              )}
              {hasFeatureImage && (
                <div className={`flex items-center justify-center rounded-lg bg-(--org-custom-background-dark) ${hasImage ? "mt-2.5 p-3" : "p-6"}`}>
                  <SanityPicture
                    project={project}
                    image={section.featureImage}
                    shape={{ widths: [480, 800, 1200] }}
                    sizes={pictureSizes}
                    alt={section.featureImage?.alt || ""}
                    className={`max-w-full rounded object-contain ${hasImage ? "max-h-28" : "max-h-96"}`}
                  />
                </div>
              )}
            </div>
            <span aria-hidden="true" className="absolute -top-[14%] -right-[6%] rotate-12 text-6xl leading-none">
              ✦<sup className="text-[0.45em]">✦</sup>
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
