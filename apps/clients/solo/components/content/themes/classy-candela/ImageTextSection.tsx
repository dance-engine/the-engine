import { PortableText } from "@portabletext/react";
import Link from "next/link";
import { stegaClean } from "next-sanity";
import SanityPicture from "../SanityPicture";
import { fullSizeImageUrl } from "../shared";
import type { SectionProps } from "../types";
import { candelaEyebrow, candelaPrimaryButton, goldRule, outlineButtonOnDark } from "./styles";
import { HeadingText } from "../HeadingText";
import { Eyebrow } from "../Eyebrow";
import VideoEmbed, { sectionVideoUrl } from "../VideoEmbed";
import SectionButtons from "../SectionButtons";

// The default image-and-text layout with square-cornered photos and a gold rule under the heading.
// In a section grid (compact) it becomes a card: the photo edge to edge on top, the text beneath with a
// gold line between them, so a grid of these reads like the "Plan your visit" tiles.
export default function ImageTextSection({ section, project, compact = false }: SectionProps<"imageTextSection">) {
  const imagePosition = stegaClean(section.imagePosition);
  const imageAspectRatio = stegaClean(section.imageAspectRatio) || "original";
  // Above or below: the image is full width and stacked with the text at every screen size.
  const stacked = imagePosition === "above" || imagePosition === "below";
  const imageFirst = stacked ? imagePosition === "above" : imagePosition !== "right";
  // Screen order of image and text: at every width when stacked, from md up when side by side
  // (phones always stack with the image first). Cards (compact) only honour "below".
  const imageOrder = stacked ? (imageFirst ? "order-1" : "order-2") : imageFirst ? "md:order-1" : "md:order-2";
  const textOrder = stacked ? (imageFirst ? "order-2" : "order-1") : imageFirst ? "md:order-2" : "md:order-1";
  // "Break out of box" (offered for a full-width image above or below the text on a background colour): the image
  // sticks out of the coloured band on its own edge: 5rem at the top, 3rem at the bottom. Its margin on that side is pulled in by the section's
  // padding plus that amount (py-16 is 4rem: -mt-36 is 9rem, -mb-28 is 7rem), and relative z-10 draws it on top. A matching margin outside
  // the section keeps it off the neighbouring section; with a background colour this margin passes through the
  // colour wrapper (which has no padding), so the gap is page background, outside the band.
  const breaksOut = !compact && Boolean(section.imageBreakOut) && Boolean(stegaClean(section.background));
  // Side by side (left or right), the image breaks out where it's aligned. Level with the top: it always sticks out
  // of the top of the band, like an image above. Centred: it gets the same pull at the bottom from md up, so the row
  // is only as tall as the image minus both pulls. An image taller than the text by more than that sticks out of the
  // top and bottom equally (by up to 5rem); a shorter one stays inside the band, centred on the text as usual.
  // On phones the image is stacked first, so it only breaks out of the top.
  const centred = stegaClean(section.verticalAlignment) === "center";
  const overhang = !breaksOut
    ? ""
    : stacked
      ? imageFirst ? "relative z-10 -mt-36" : "relative z-10 -mb-28"
      : `relative z-10 -mt-36 ${centred ? "md:-mb-36" : ""}`;
  const overhangSpace = !breaksOut
    ? ""
    : stacked
      ? imageFirst ? "mt-20" : "mb-12"
      : `mt-20 ${centred ? "md:mb-20" : ""}`;
  // Sanity "Text alignment": level with the top of the image or centred on it. Side by side (md up) only.
  const alignText = stegaClean(section.verticalAlignment) === "center" ? "md:items-center" : "md:items-start";
  const imageWidth = stegaClean(section.imageWidth) || "1/2";
  const columns = {
    "1/3": imageFirst ? "md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]" : "md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]",
    "1/2": "md:grid-cols-2",
    "2/3": imageFirst ? "md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : "md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]",
  }[imageWidth];
  const imageSizes = compact
    ? "(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw"
    : stacked
      ? "(min-width: 1152px) 1152px, 100vw"
      : {
        "1/3": "(min-width: 1152px) 360px, (min-width: 768px) 33vw, 100vw",
        "1/2": "(min-width: 1152px) 560px, (min-width: 768px) 50vw, 100vw",
        "2/3": "(min-width: 1152px) 750px, (min-width: 768px) 67vw, 100vw",
      }[imageWidth];
  // Cards default to a landscape crop so a row of them lines up; elsewhere "original" keeps the image's shape.
  const ratio = compact && imageAspectRatio === "original" ? "16:9" : imageAspectRatio;
  const aspect = { original: undefined, "1:1": 1, "9:16": 9 / 16, "16:9": 16 / 9, "3:1": 3, "4:3": 4 / 3 }[ratio];
  const imageRatioClass = {
    original: "",
    "1:1": "aspect-square",
    "9:16": "aspect-[9/16]",
    "16:9": "aspect-video",
    "3:1": "aspect-[3/1]",
    "4:3": "aspect-[4/3]",
  }[ratio];
  const imageClassName = `w-full object-cover ${imageRatioClass}`;
  const hasImage = Boolean(section.image?.asset?._ref || section.image?.asset?.url);
  const pictureProps = {
    project,
    image: section.image,
    // Stacked images are full width, so offer larger files.
    shape: { aspect, widths: stacked && !compact ? [640, 1152, 1600, 2304] : [480, 800, 1200, 1600] },
    sizes: imageSizes,
    loading: "lazy",
    alt: section.image?.alt || "",
  } as const;
  const linkFocus = "block focus:outline-none focus-visible:ring-2 focus-visible:ring-(--cc-action) focus-visible:ring-offset-2";

  // Sanity "Video": a YouTube or Vimeo player in place of the photo, square-cornered like the photos.
  const videoSrc = sectionVideoUrl(section);
  const image = videoSrc ? (
    <VideoEmbed src={videoSrc} title={section.heading} className={compact ? "" : `${imageOrder} ${overhang}`} />
  ) : hasImage && (
    section.imageHref ? (
      <Link href={stegaClean(section.imageHref)} className={`${linkFocus} ${compact ? "" : `${imageOrder} ${overhang}`}`}>
        <SanityPicture {...pictureProps} className={`${imageClassName} transition hover:opacity-90`} />
      </Link>
    ) : (
      // No link set in Sanity: clicking opens the full-size image in a new tab.
      <a
        href={fullSizeImageUrl(project, section.image)}
        target="_blank"
        rel="noreferrer"
        className={`${linkFocus} cursor-zoom-in ${compact ? "" : `${imageOrder} ${overhang}`}`}
      >
        <SanityPicture {...pictureProps} className={imageClassName} />
      </a>
    )
  );

  if (compact) {
    return (
      <section className="h-full bg-(--section-bg)">
        <div className="flex h-full flex-col">
          {imagePosition !== "below" && image}
          <div className={`prose flex-1 px-5 py-4 prose-p:my-2 ${hasImage || videoSrc ? (imagePosition === "below" ? "border-b border-(--cc-gold)/60" : "border-t border-(--cc-gold)/60") : ""}`}>
            <Eyebrow section={section} className={candelaEyebrow} />
            {section.heading && <h2 className="!my-0 text-2xl sm:text-3xl"><HeadingText section={section} /></h2>}
            {section.body && <PortableText value={section.body} />}
            <SectionButtons
              buttons={section.buttons}
              className="mt-4 mb-2"
              primaryClassName={candelaPrimaryButton}
              secondaryClassName={outlineButtonOnDark}
            />
          </div>
          {imagePosition === "below" && image}
        </div>
      </section>
    );
  }

  return (
    <section className={`bg-(--section-bg) px-6 py-16 sm:px-10 ${overhangSpace}`}>
      <div className={`mx-auto grid max-w-6xl items-start gap-10 md:gap-14 ${stacked ? "" : `${columns} ${alignText}`}`}>
        {image}
        <div className={`prose prose-lg ${stacked ? "max-w-none" : ""} ${textOrder}`}>
          <Eyebrow section={section} className={candelaEyebrow} />
          {section.heading && (
            <>
              <h2 className="!mt-0 !mb-0 text-4xl sm:text-5xl"><HeadingText section={section} /></h2>
              <span aria-hidden="true" className={`my-6 ${goldRule}`} />
            </>
          )}
          {section.body && <PortableText value={section.body} />}
          <SectionButtons
            buttons={section.buttons}
            className="mt-6"
            primaryClassName={candelaPrimaryButton}
            secondaryClassName={outlineButtonOnDark}
          />
        </div>
      </div>
    </section>
  );
}
