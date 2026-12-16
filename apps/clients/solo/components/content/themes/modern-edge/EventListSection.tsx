import type { CSSProperties } from "react";
import EventList from "@/components/EventList";
import { getPublicEvents } from "../default/EventListSection";
import { isPreview } from "@/lib/preview";
import type { SectionProps } from "../types";
import PlainOrRichText from "../PlainOrRichText";
import { HeadingText } from "../HeadingText";

// Same as the default events section, on the org's secondary colour instead of the dark navy.
// Only the Prev/Next buttons use the primary colour, as they're clickable.
export default async function EventListSection({ section, organisation }: SectionProps<"eventListSection">) {
  const preview = await isPreview();
  const events = await getPublicEvents(organisation, preview);

  return (
    <section
      data-slope-fill=""
      className="bg-(--org-color-secondary) px-6 pt-[calc(3.5rem+var(--slope-extend-top,0px))] pb-[calc(3.5rem+var(--slope-extend-bottom,0px))] text-(--org-color-secondary-text) sm:px-10"
      style={{ "--highlight-color": "var(--org-color-primary)", "--highlight-text": "var(--org-color-primary-text)" } as CSSProperties}
    >
      {(section.heading || section.body) && (
        <div className="mx-auto mb-8 max-w-4xl text-center">
          {section.heading && (
            <h2 className="text-3xl font-black uppercase tracking-tight sm:text-4xl">
              <HeadingText section={section} />
            </h2>
          )}
          <PlainOrRichText value={section.body} className="mx-auto mt-4 max-w-2xl opacity-80" />
        </div>
      )}
      <EventList fallbackData={events} org={organisation} theme="content" preview={preview} />
    </section>
  );
}
