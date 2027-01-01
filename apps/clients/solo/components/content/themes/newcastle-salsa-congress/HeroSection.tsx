import { stegaClean } from "next-sanity";
import { Eyebrow } from "../Eyebrow";
import PlainOrRichText from "../PlainOrRichText";
import SanityPicture from "../SanityPicture";
import SectionButtons from "../SectionButtons";
import { headingSize, hotspotObjectPosition } from "../shared";
import type { SectionProps } from "../types";
import GlitterBall from "./GlitterBall";
import { brushTitle, outlineButton, primaryButton } from "./styles";

const titleSizes = {
  normal: "text-5xl sm:text-7xl lg:text-8xl",
  big: "text-6xl sm:text-8xl lg:text-9xl",
  massive: "text-6xl sm:text-8xl lg:text-[9.5rem]",
};

// The congress logo as a hero: the title in white brush lettering across the glitter ball. With a "Feature image" the
// text moves beside it, and the ball hangs behind the image. "Image" is a faint photo behind it all.
export default function HeroSection({ section, project, compact = false }: SectionProps<"heroSection">) {
  const hasFeatureImage = Boolean(section.featureImage?.asset);
  const sideBySide = hasFeatureImage && !compact;
  const imageOnLeft = stegaClean(section.featureImagePosition) === "left";

  const text = (
    <div className={`relative min-w-0 ${sideBySide ? "text-center lg:text-left" : "text-center"}`}>
      <Eyebrow section={section} />
      {section.heading && (
        <h1 className={`${brushTitle} ${compact ? "text-4xl" : sideBySide ? "text-5xl sm:text-7xl" : titleSizes[headingSize(section) ?? "normal"]}`}>
          {section.heading}
        </h1>
      )}
      <PlainOrRichText
        value={section.body}
        className={`mx-auto mt-6 max-w-2xl text-lg text-white/90 [text-shadow:0_1px_6px_#000] ${sideBySide ? "lg:mx-0" : ""}`}
      />
      <SectionButtons
        buttons={section.buttons}
        className={`mt-8 justify-center ${sideBySide ? "lg:justify-start" : ""}`}
        primaryClassName={primaryButton}
        secondaryClassName={`${outlineButton} bg-black/50`}
      />
    </div>
  );

  return (
    <section
      className={`relative isolate overflow-clip bg-(--org-custom-background-light) text-white ${
        compact ? "h-full p-6" : "flex min-h-[36rem] items-center px-6 py-20 sm:px-10 lg:min-h-[46rem]"
      }`}
    >
      {section.image?.asset && (
        // The main image the page waits on, so load it straight away.
        <SanityPicture
          project={project}
          image={section.image}
          shape={{ widths: [1024, 1600, 2400] }}
          mobile={{ aspect: 1, widths: [480, 768, 1080] }}
          sizes="100vw"
          alt=""
          aria-hidden="true"
          fetchPriority="high"
          className="absolute inset-0 -z-20 size-full object-cover opacity-30"
          style={{ objectPosition: hotspotObjectPosition(section.image) }}
        />
      )}
      {!compact && !sideBySide && (
        <GlitterBall dimmed className="absolute top-1/2 left-1/2 -z-10 w-[min(92vw,38rem)] -translate-x-1/2 -translate-y-1/2" />
      )}
      {sideBySide ? (
        <div className="mx-auto grid w-full max-w-7xl items-center gap-12 lg:grid-cols-2 lg:gap-16">
          {text}
          <div className={`relative mx-auto w-full max-w-lg pt-[22%] ${imageOnLeft ? "lg:order-first" : ""}`}>
            <GlitterBall className="absolute top-0 left-1/2 -z-10 w-[78%] -translate-x-1/2" />
            <SanityPicture
              project={project}
              image={section.featureImage}
              shape={{ widths: [480, 800, 1200] }}
              sizes="(min-width: 1024px) 32rem, 90vw"
              alt={section.featureImage?.alt || ""}
              className="h-auto w-full rounded-2xl shadow-[0_30px_80px_-10px_#000]"
            />
          </div>
        </div>
      ) : (
        <div className="mx-auto w-full max-w-5xl">{text}</div>
      )}
      {/* The beams fade into the page. */}
      {!compact && <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-48 bg-linear-to-t from-(--org-custom-background-light) to-transparent" />}
    </section>
  );
}
