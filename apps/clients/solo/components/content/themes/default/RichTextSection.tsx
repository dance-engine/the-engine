import { PortableText } from "@portabletext/react";
import type { SectionProps } from "../types";
import { HeadingText } from "../HeadingText";
import { Eyebrow } from "../Eyebrow";
import SectionButtons from "../SectionButtons";
import { defaultEyebrow, defaultOutlineButton, defaultPrimaryButton, cardArea, areaText, areaProse } from "./styles";

export default function RichTextSection({ section, compact = false }: SectionProps<"richTextSection">) {
  return (
    <section className={compact ? `h-full bg-(--section-bg,var(--org-custom-surface-light,var(--color-slate-50))) ${cardArea} ${areaText} p-6` : "px-6 py-14 sm:px-10"}>
      <div className={`${areaProse} mx-auto max-w-4xl`}>
        <Eyebrow section={section} className={defaultEyebrow} />
        {section.heading && <h2 className="!mt-0"><HeadingText section={section} /></h2>}
        {section.body && <PortableText value={section.body} />}
        <SectionButtons
          buttons={section.buttons}
          className="mt-6"
          primaryClassName={defaultPrimaryButton}
          secondaryClassName={defaultOutlineButton}
        />
      </div>
    </section>
  );
}
