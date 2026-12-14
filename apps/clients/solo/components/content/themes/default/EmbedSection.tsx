import { PortableText } from "@portabletext/react";
import { draftMode } from "next/headers";
import { stegaClean } from "next-sanity";
import EmbedCode from "../EmbedCode";
import type { SectionProps } from "../types";
import { HeadingText } from "../HeadingText";
import { Eyebrow } from "../Eyebrow";
import { defaultEyebrow, areaProse } from "./styles";

// Something from another service, e.g. a Fillout form: pasted embed code, or a web address shown in a frame.
// Optional label, heading and introduction above it, centred. "Narrow" suits forms; "Wide" uses the full content width.
export default async function EmbedSection({ section, compact = false }: SectionProps<"embedSection">) {
  // stegaClean: in Sanity's preview, text carries invisible characters that would break the code or address.
  const embedType = stegaClean(section.embedType) || "code";
  const code = stegaClean(section.code)?.trim();
  const url = stegaClean(section.url)?.trim();
  const height = section.height && section.height >= 100 ? section.height : undefined;
  const wide = stegaClean(section.width) === "wide";

  const embed = embedType === "url"
    ? url && (
      <iframe
        src={url}
        title={section.heading || "Embedded content"}
        loading="lazy"
        allow="clipboard-write; fullscreen; payment"
        className="block w-full border-0"
        style={{ height: height ?? 600 }}
      />
    )
    : code && ((await draftMode()).isEnabled ? <EmbedCodePlaceholder height={height} /> : <EmbedCode code={code} minHeight={height} />);
  if (!embed) return null;

  const hasIntro = Boolean(section.eyebrow?.trim() || section.heading?.trim() || section.body?.length);

  return (
    <section className={compact ? "h-full p-6" : "px-6 py-14 sm:px-10"}>
      <div className={`mx-auto ${wide ? "max-w-6xl" : "max-w-3xl"}`}>
        {hasIntro && (
          <div className={`${areaProse} mx-auto mb-8 max-w-3xl text-center`}>
            <Eyebrow section={section} className={defaultEyebrow} />
            {section.heading && <h2 className="!mt-0"><HeadingText section={section} /></h2>}
            {section.body && <PortableText value={section.body} />}
          </div>
        )}
        {embed}
      </div>
    </section>
  );
}

// In Sanity's preview, pasted embed code isn't run: third-party scripts there (Fillout's, for one) can stop the page
// connecting to the Studio, so edits stop appearing. It runs on the live site. A web address is still shown, as a
// page from another site in a frame can't interfere.
function EmbedCodePlaceholder({ height }: { height?: number }) {
  return (
    <div
      className="flex items-center justify-center rounded-xl border-2 border-dashed border-current/30 p-6 text-center text-sm opacity-75"
      style={{ minHeight: height ?? 200 }}
    >
      Embed code isn&apos;t run in the preview. It shows on the live site.
    </div>
  );
}
