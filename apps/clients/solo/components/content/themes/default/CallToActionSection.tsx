import Link from "next/link";
import { stegaClean } from "next-sanity";
import type { SectionProps } from "../types";
import PlainOrRichText from "../PlainOrRichText";
import { HeadingText } from "../HeadingText";
import { Eyebrow } from "../Eyebrow";
import { defaultEyebrow, mainSectionBackground, mainSectionText, mainSectionMutedText } from "./styles";

export default function CallToActionSection({ section, compact = false }: SectionProps<"callToActionSection">) {
  return (
    <section className={`${mainSectionBackground} ${mainSectionText} px-6 text-center ${compact ? "h-full py-8" : "py-14 sm:px-10"}`}>
      <div className="mx-auto max-w-3xl">
        <Eyebrow section={section} className={defaultEyebrow} />
        {section.heading && <h2 className="text-3xl font-bold"><HeadingText section={section} /></h2>}
        <PlainOrRichText value={section.body} className={`mt-4 ${mainSectionMutedText}`} />
        {((section.label && section.href) || (section.secondaryLabel && section.secondaryHref)) && (
          <div className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
            {section.label && section.href && <Link href={stegaClean(section.href)} className="inline-flex rounded-lg bg-[var(--org-custom-primary,#ce037d)] px-5 py-3 font-semibold text-[var(--org-custom-primary-text,white)] transition hover:brightness-90">{section.label}</Link>}
            {section.secondaryLabel && section.secondaryHref && (
              <Link href={stegaClean(section.secondaryHref)} className="font-semibold underline underline-offset-4 hover:no-underline">
                {section.secondaryLabel}
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
