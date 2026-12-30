import { isPreview } from "@/lib/preview";
import { getPublicEvents } from "../default/EventListSection";
import { HeadingText } from "../HeadingText";
import PlainOrRichText from "../PlainOrRichText";
import type { SectionProps } from "../types";
import EventCards from "./EventCards";

/** The org's events as tilted prints, on the page's own background. */
export default async function EventListSection({ section, organisation }: SectionProps<"eventListSection">) {
  const preview = await isPreview();
  const events = await getPublicEvents(organisation, preview);

  return (
    <section className="px-6 py-14 sm:px-10">
      {(section.heading || section.body) && (
        <div className="mx-auto mb-12 max-w-4xl text-center">
          {section.heading && <h2 className="text-4xl leading-none sm:text-5xl"><HeadingText section={section} /></h2>}
          <PlainOrRichText value={section.body} className="mx-auto mt-4 max-w-2xl text-(--section-muted)" />
        </div>
      )}
      <EventCards events={events} organisation={organisation} preview={preview} />
    </section>
  );
}
