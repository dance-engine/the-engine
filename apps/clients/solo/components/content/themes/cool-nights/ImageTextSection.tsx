import { PortableText } from "@portabletext/react";
import Link from "next/link";
import { stegaClean } from "next-sanity";
import { ImageTextLayout } from "../default/ImageTextSection";
import SectionButtons from "../SectionButtons";
import SanityPicture from "../SanityPicture";
import type { SectionProps } from "../types";
import { HeadingText } from "../HeadingText";
import { Eyebrow } from "../Eyebrow";
import VideoEmbed, { sectionVideoUrl } from "../VideoEmbed";
import { buttonStylesFor, eyebrow } from "./styles";

const aspects = { original: undefined, "1:1": 1, "9:16": 9 / 16, "16:9": 16 / 9, "3:1": 3, "4:3": 4 / 3 } as const;
const aspectClasses = {
  original: "",
  "1:1": "aspect-square",
  "9:16": "aspect-[9/16]",
  "16:9": "aspect-video",
  "3:1": "aspect-[3/1]",
  "4:3": "aspect-[4/3]",
} as const;

// Full width: the default layout (every image setting works as usual) with this theme's pill buttons, which picks
// up the theme's big heading and colours from PageShell.
//
// In a section grid: a profile card, e.g. a teacher. The image runs edge to edge across the top of the card,
// with the label, heading and text below. Inside a grid with "Show as cards" on, the card is white with rounded
// corners (see ./SectionGrid.tsx). The image links to "Image link" when one is set; a "Video" replaces the image.
export default function ImageTextSection(props: SectionProps<"imageTextSection">) {
  if (!props.compact) return ImageTextLayout(props, buttonStylesFor(props.section));

  const { section, project } = props;
  const ratio = stegaClean(section.imageAspectRatio) || "original";
  const hasImage = Boolean(section.image?.asset?._ref || section.image?.asset?.url);
  const videoSrc = sectionVideoUrl(section);
  const picture = (
    <SanityPicture
      project={project}
      image={section.image}
      shape={{ aspect: aspects[ratio], widths: [480, 800, 1200] }}
      sizes="(min-width: 1152px) 380px, (min-width: 768px) 50vw, 100vw"
      loading="lazy"
      alt={section.image?.alt || ""}
      className={`block w-full object-cover ${aspectClasses[ratio]}`}
    />
  );

  return (
    <section className="flex h-full flex-col">
      {videoSrc ? (
        <VideoEmbed src={videoSrc} title={section.heading} />
      ) : hasImage &&
        (section.imageHref ? (
          <Link href={stegaClean(section.imageHref)} className="block transition hover:opacity-90">
            {picture}
          </Link>
        ) : (
          picture
        ))}
      {(section.eyebrow || section.heading || section.body || section.buttons?.length) && (
        <div className="flex-1 p-[1.4rem]">
          <Eyebrow section={section} className={eyebrow} />
          {section.heading && (
            <h3 className="text-[1.6rem] font-bold leading-tight text-(--cn-heading)">
              <HeadingText section={section} />
            </h3>
          )}
          {section.body && (
            <div className="mt-2 text-(--section-muted) [&>*+*]:mt-2 [&_a]:text-(--cn-action) [&_a]:underline">
              <PortableText value={section.body} />
            </div>
          )}
          <SectionButtons
            buttons={section.buttons}
            className="mt-5"
            primaryClassName={buttonStylesFor(section).primary}
            secondaryClassName={buttonStylesFor(section).secondary}
          />
        </div>
      )}
    </section>
  );
}
