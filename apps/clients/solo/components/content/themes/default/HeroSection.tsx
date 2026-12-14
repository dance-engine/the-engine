import SanityPicture from "../SanityPicture";
import { hotspotObjectPosition } from "../shared";
import type { SectionProps } from "../types";
import PlainOrRichText from "../PlainOrRichText";
import { HeadingText } from "../HeadingText";
import { Eyebrow } from "../Eyebrow";
import SectionButtons from "../SectionButtons";
import { defaultEyebrow, defaultPrimaryButton, defaultSecondaryButton } from "./styles";

export default function HeroSection({ section, project, compact = false }: SectionProps<"heroSection">) {
  const objectPosition = hotspotObjectPosition(section.image);
  const hasFeatureImage = Boolean(section.featureImage?.asset);
  // Side by side from md up (not in a section grid, where the column is too narrow); stacked above the text otherwise.
  const sideBySide = hasFeatureImage && !compact;
  const imageOnLeft = section.featureImagePosition === "left";
  // With a feature image, the stacked layout (phones, section grids) centres the image and the text
  // under it; side by side (md up) the text goes back to left-aligned next to the image.
  const stackCentred = hasFeatureImage ? `items-center text-center ${sideBySide ? "md:text-left" : ""}` : "";
  const textCentred = hasFeatureImage ? `w-full [&>*]:mx-auto ${sideBySide ? "md:[&>*]:mx-0" : ""}` : "";

  return (
    <section className="relative isolate flex min-h-80 items-end overflow-hidden bg-[var(--org-custom-background-dark,#01164d)] px-6 py-16 text-[var(--org-custom-background-dark-text,var(--color-white))] sm:px-10">
      {/* Full-width wide image on desktop; square crop around the hotspot on mobile, where the hero is
          roughly square. object-cover + the hotspot position handle whatever shape the box ends up.
          It's the main image the page waits on, so load it straight away. */}
      <SanityPicture
        project={project}
        image={section.image}
        shape={{ widths: [1024, 1600, 2400] }}
        mobile={{ aspect: 1, widths: [480, 768, 1080] }}
        sizes="100vw"
        alt=""
        aria-hidden="true"
        fetchPriority="high"
        className="absolute inset-0 -z-20 size-full object-cover"
        style={{ objectPosition }}
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-[color-mix(in_srgb,var(--org-custom-background-dark,rgb(0_5_34))_55%,transparent)] to-[color-mix(in_srgb,var(--org-custom-background-dark,rgb(0_5_34))_80%,transparent)]" />
      <div
        className={`mx-auto flex w-full max-w-4xl flex-col gap-8 ${stackCentred} ${
          sideBySide ? `md:items-center md:gap-10 ${imageOnLeft ? "md:flex-row" : "md:flex-row-reverse"}` : ""
        }`}
      >
        {hasFeatureImage && (
          // Keeps its own shape (no crop). First in the markup so it sits above the text on phones;
          // flex-row-reverse moves it to the right on desktop.
          <SanityPicture
            project={project}
            image={section.featureImage}
            shape={{ widths: [480, 800, 1200] }}
            sizes={sideBySide ? "(min-width: 768px) 28rem, 100vw" : "100vw"}
            alt={section.featureImage?.alt || ""}
            className={`h-auto w-full max-w-md rounded-lg shadow-lg ${sideBySide ? "md:w-2/5 md:max-w-none md:shrink-0" : ""}`}
          />
        )}
        <div className={`min-w-0 flex-1 ${textCentred}`}>
          <Eyebrow section={section} className={`${defaultEyebrow} text-shadow-[2px_2px_0_color-mix(in_srgb,var(--org-custom-background-dark,black)_60%,transparent)]`} />
          {section.heading && <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-6xl text-shadow-[3px_3px_0_color-mix(in_srgb,var(--org-custom-background-dark,black)_60%,transparent)]"><HeadingText section={section} /></h1>}
          <PlainOrRichText value={section.body} className="mt-5 max-w-2xl text-lg text-[var(--org-custom-background-dark-muted,rgb(255_255_255/0.85))]" />
          <SectionButtons
            buttons={section.buttons}
            className={`mt-7 ${hasFeatureImage ? `justify-center ${sideBySide ? "md:justify-start" : ""}` : ""}`}
            primaryClassName={defaultPrimaryButton}
            secondaryClassName={defaultSecondaryButton}
          />
        </div>
      </div>
    </section>
  );
}
