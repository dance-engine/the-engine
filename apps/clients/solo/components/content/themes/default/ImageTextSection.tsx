import { PortableText } from "@portabletext/react";
import Link from "next/link";
import { stegaClean } from "next-sanity";
import SanityPicture from "../SanityPicture";
import { fullSizeImageUrl } from "../shared";
import type { SectionProps } from "../types";
import { HeadingText } from "../HeadingText";
import { Eyebrow } from "../Eyebrow";
import VideoEmbed, { sectionVideoUrl } from "../VideoEmbed";
import SectionButtons from "../SectionButtons";
import { defaultEyebrow, defaultOutlineButton, defaultPrimaryButton, cardArea, areaText, areaProse } from "./styles";

/** The classes for a section's "Primary" and "Secondary" buttons. */
export type ButtonStyles = { primary: string; secondary: string };

const defaultButtonStyles: ButtonStyles = { primary: defaultPrimaryButton, secondary: defaultOutlineButton };

export default function ImageTextSection(props: SectionProps<"imageTextSection">) {
  return ImageTextLayout(props, defaultButtonStyles);
}

/**
 * The default image-and-text layout. A theme that keeps the layout but has its own buttons (e.g. cool-nights) calls
 * this with its button classes.
 */
export function ImageTextLayout(
  { section, project, compact = false }: SectionProps<"imageTextSection">,
  buttonStyles: ButtonStyles,
  /** Classes for a frame around the image, e.g. a white border and shadow. Videos don't get it. */
  imageFrameClassName = "",
) {
  const imagePosition = stegaClean(section.imagePosition);
  const imageAspectRatio = stegaClean(section.imageAspectRatio) || "original";
  // Above or below: the image is full width and stacked with the text at every screen size.
  const stacked = imagePosition === "above" || imagePosition === "below";
  const imageFirst = stacked ? imagePosition === "above" : imagePosition !== "right";
  // Screen order of image and text: at every width when stacked, from md up when side by side
  // (phones always stack with the image first).
  const imageOrder = stacked ? (imageFirst ? "order-1" : "order-2") : imageFirst ? "md:order-1" : "md:order-2";
  const textOrder = stacked ? (imageFirst ? "order-2" : "order-1") : imageFirst ? "md:order-2" : "md:order-1";
  // "Break out of box" (offered on a background colour): a full-width image above or below the text
  // sticks out of the coloured band on its own edge: 5rem at the top, 3rem at the bottom. Its margin on that side is pulled in by the section's
  // padding plus that amount (py-14 is 3.5rem: -mt-34 is 8.5rem, -mb-26 is 6.5rem), and relative z-10 draws it on top. A matching margin outside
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
      ? imageFirst ? "relative z-10 -mt-34" : "relative z-10 -mb-26"
      : `relative z-10 -mt-34 ${centred ? "md:-mb-34" : ""}`;
  const overhangSpace = !breaksOut
    ? ""
    : stacked
      ? imageFirst ? "mt-20" : "mb-12"
      : `mt-20 ${centred ? "md:mb-20" : ""}`;
  // Sanity "Text alignment": the text level with the top of the image (the default) or centred on it.
  // Only matters side by side (md up); stacked, the text is under the image either way.
  const alignText = stegaClean(section.verticalAlignment) === "center" ? "md:items-center" : "md:items-start";
  // Share of the row the image takes from md up (Sanity "Image width"); the text gets the rest.
  // Columns are listed in screen order, so the image column comes first or last with the image.
  const imageWidth = stegaClean(section.imageWidth) || "1/2";
  const columns = {
    "1/3": imageFirst ? "md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]" : "md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]",
    "1/2": "md:grid-cols-2",
    "2/3": imageFirst ? "md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : "md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]",
  }[imageWidth];
  // Image width in the max-w-6xl (1152px) container from md up, for picking the image file size.
  const imageSizes = stacked ? "(min-width: 1152px) 1152px, 100vw" : {
    "1/3": "(min-width: 1152px) 360px, (min-width: 768px) 33vw, 100vw",
    "1/2": "(min-width: 1152px) 560px, (min-width: 768px) 50vw, 100vw",
    "2/3": "(min-width: 1152px) 750px, (min-width: 768px) 67vw, 100vw",
  }[imageWidth];
  // Stacked images are full width, so offer larger files.
  const imageWidths = stacked ? [640, 1152, 1600, 2304] : [480, 800, 1200, 1600];
  // Width / height to crop to; undefined keeps the original shape.
  const aspect = {
    original: undefined,
    "1:1": 1,
    "9:16": 9 / 16,
    "16:9": 16 / 9,
    "3:1": 3,
    "4:3": 4 / 3,
  }[imageAspectRatio];
  const imageRatioClass = {
    original: "",
    "1:1": "aspect-square",
    "9:16": "aspect-[9/16]",
    "16:9": "aspect-video",
    "3:1": "aspect-[3/1]",
    "4:3": "aspect-[4/3]",
  }[imageAspectRatio];
  const imageClassName = `w-full rounded-2xl object-cover ${imageRatioClass}`;
  const hasImage = Boolean(section.image?.asset?._ref || section.image?.asset?.url);
  // Sanity "Video": a YouTube or Vimeo player in place of the image (widescreen, whatever the aspect ratio setting).
  const videoSrc = sectionVideoUrl(section);
  const pictureProps = {
    project,
    image: section.image,
    shape: { aspect, widths: imageWidths },
    sizes: imageSizes,
    loading: "lazy",
    alt: section.image?.alt || "",
  } as const;

  return (
    <section className={compact ? `h-full bg-(--section-bg,var(--org-custom-surface-light,var(--color-slate-50))) ${cardArea} ${areaText} p-6` : `bg-(--section-bg,var(--org-custom-surface-light,var(--color-slate-50))) ${cardArea} ${areaText} px-6 py-14 sm:px-10 ${overhangSpace}`}>
      <div className={`mx-auto grid max-w-6xl items-start ${compact ? "gap-6" : stacked ? "gap-10" : `gap-10 ${columns} ${alignText}`}`}>
        {videoSrc ? (
          <VideoEmbed src={videoSrc} title={section.heading} className={`rounded-2xl ${imageOrder} ${overhang}`} />
        ) : hasImage && (
          section.imageHref ? (
            <Link href={stegaClean(section.imageHref)} className={`block rounded-2xl focus:outline-none focus-visible:ring-4 focus-visible:ring-[var(--org-custom-primary,var(--color-keppel-on-light))] ${imageOrder} ${overhang} ${imageFrameClassName}`}>
              <SanityPicture {...pictureProps} className={`${imageClassName} transition hover:opacity-90`} />
            </Link>
          ) : (
            // No link set in Sanity: clicking opens the full-size image in a new tab.
            <a
              href={fullSizeImageUrl(project, section.image)}
              target="_blank"
              rel="noreferrer"
              className={`block cursor-zoom-in rounded-2xl focus:outline-none focus-visible:ring-4 focus-visible:ring-[var(--org-custom-primary,var(--color-keppel-on-light))] ${imageOrder} ${overhang} ${imageFrameClassName}`}
            >
              <SanityPicture {...pictureProps} className={imageClassName} />
            </a>
          )
        )}
        <div className={`${areaProse} ${stacked ? "max-w-none" : ""} ${textOrder}`}>
          <Eyebrow section={section} className={defaultEyebrow} />
          {section.heading && <h2 className="!mt-0"><HeadingText section={section} /></h2>}
          {section.body && <PortableText value={section.body} />}
          <SectionButtons
            buttons={section.buttons}
            className="mt-6"
            primaryClassName={buttonStyles.primary}
            secondaryClassName={buttonStyles.secondary}
          />
        </div>
      </div>
    </section>
  );
}
