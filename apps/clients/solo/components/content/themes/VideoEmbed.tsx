import { stegaClean } from "next-sanity";
import { videoEmbedUrl } from "@dance-engine/utils/video-embed";

/** The section's YouTube or Vimeo player address, or undefined when it has no video (or one we can't play). */
export function sectionVideoUrl(section: { videoUrl?: string }) {
  return videoEmbedUrl(stegaClean(section.videoUrl));
}

/**
 * A YouTube or Vimeo player in a widescreen box (from an image-and-text section's "Video"). It loads lazily, so it
 * costs nothing until it's scrolled near. Pass the box's corners and shadow in className.
 */
export default function VideoEmbed({ src, title, className = "" }: { src: string; title?: string; className?: string }) {
  return (
    <div className={`aspect-video w-full overflow-hidden bg-black ${className}`}>
      <iframe
        src={src}
        title={title || "Video"}
        loading="lazy"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        referrerPolicy="strict-origin-when-cross-origin"
        allowFullScreen
        className="block size-full border-0"
      />
    </div>
  );
}
