import SanityPicture from "../SanityPicture";
import PlainOrRichText from "../PlainOrRichText";
import { hotspotObjectPosition } from "../shared";
import type { SectionProps } from "../types";
import { eyebrow, ghostPillButton, onDark, pillButton } from "./styles";
import { HeadingText } from "../HeadingText";
import { Eyebrow } from "../Eyebrow";
import SectionButtons from "../SectionButtons";

// Centred and tall: the photo under a dark wash that is heavier at the top (where it meets the header) and the
// bottom, with the label above a huge tight heading, the introduction, then the buttons: a red pill for "Primary"
// and a see-through outline pill for "Secondary".
//
// The "Feature image" is always shown centred above the heading, never beside it, typically as a logo (so "Feature
// image position" has no effect in this theme). Upload a logo with a transparent background there.
//
// data-cn-hero: a fact strip (see ./SectionGrid.tsx) placed straight after the hero rides up over its bottom edge,
// so the hero leaves extra room at the bottom for it.
export default function HeroSection({ section, project, compact = false }: SectionProps<"heroSection">) {
  // The background image's hotspot (set in the Studio's image editor) decides which part stays in view as the hero
  // crops the photo to its shape. With no hotspot the photo is centred, like the original site.
  const objectPosition = hotspotObjectPosition(section.image);
  const hasLogo = Boolean(section.featureImage?.asset);

  return (
    <section
      data-cn-hero=""
      className={`relative isolate flex overflow-hidden px-4 sm:px-6 ${onDark} ${
        compact ? "h-full min-h-72 items-end py-10" : "min-h-[clamp(33rem,73vh,47rem)] items-center pt-16 pb-28"
      }`}
    >
      <SanityPicture
        project={project}
        image={section.image}
        shape={{ widths: [1024, 1600, 2400] }}
        mobile={{ aspect: 3 / 4, widths: [480, 768, 1080] }}
        sizes="100vw"
        alt=""
        aria-hidden="true"
        fetchPriority="high"
        className="absolute inset-0 -z-20 size-full object-cover"
        style={{ objectPosition }}
      />
      <div className="absolute inset-0 -z-10 bg-linear-to-b from-(--cn-dark)/80 via-(--cn-dark)/35 to-(--cn-dark)/85" />

      <div className="mx-auto flex w-full max-w-6xl flex-col items-center text-center">
        {hasLogo && (
          <SanityPicture
            project={project}
            image={section.featureImage}
            shape={{ widths: [320, 640, 960] }}
            sizes="20rem"
            alt={section.featureImage?.alt || ""}
            className="mb-6 h-auto max-h-48 w-auto max-w-[min(20rem,62vw)] object-contain"
          />
        )}
        <Eyebrow section={section} className={eyebrow} />
        {section.heading && (
          <h1
            className={`max-w-[14ch] text-balance font-bold leading-[0.95] ${
              compact ? "text-4xl" : "text-[clamp(2.6rem,7vw,5.8rem)]"
            }`}
          >
            <HeadingText section={section} />
          </h1>
        )}
        <PlainOrRichText
          value={section.body}
          className="mx-auto mt-6 max-w-2xl text-[clamp(1.05rem,2vw,1.3rem)] text-(--section-muted)"
        />
        <SectionButtons
          buttons={section.buttons}
          className="mt-8 justify-center"
          primaryClassName={pillButton}
          secondaryClassName={ghostPillButton}
        />
      </div>
    </section>
  );
}
