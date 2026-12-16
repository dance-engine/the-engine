import type { CSSProperties } from "react";
import EventList from "@/components/EventList";
import type { EventResponseType } from "@dance-engine/schemas/events";
import type { SectionProps } from "../types";
import PlainOrRichText from "../PlainOrRichText";
import { HeadingText } from "../HeadingText";
import { mainSectionText, mainSectionMutedText } from "./styles";
import { isPreview, previewQuery } from "@/lib/preview";

// The org's live events from Dance Engine: the same carousel as the legacy events page.
// Loaded on the server so the events are in the first render; EventList then refreshes them in the browser.
export default async function EventListSection({ section, organisation }: SectionProps<"eventListSection">) {
  const preview = await isPreview();
  const events = await getPublicEvents(organisation, preview);

  return (
    <section
      className={`bg-[var(--org-custom-background-dark,var(--color-de-background-dark))] ${mainSectionText} px-6 py-14 sm:px-10`}
      // EventList's Prev/Next buttons use --highlight-color and --highlight-text; point them at the org's primary colour.
      style={{ "--highlight-color": "var(--org-color-primary)", "--highlight-text": "var(--org-color-primary-text)" } as CSSProperties}
    >
      {(section.heading || section.body) && (
        <div className="mx-auto mb-8 max-w-4xl text-center">
          {section.heading && <h2 className="text-3xl font-bold tracking-tight sm:text-4xl"><HeadingText section={section} /></h2>}
          <PlainOrRichText value={section.body} className={`mx-auto mt-4 max-w-2xl ${mainSectionMutedText}`} />
        </div>
      )}
      <EventList fallbackData={events} org={organisation} theme="content" preview={preview} />
    </section>
  );
}

// Same request as the legacy events page. EventList reads `.events` from this response, despite its prop type.
// `preview` (?preview on the page) includes draft events.
export async function getPublicEvents(organisation: string, preview = false): Promise<EventResponseType[]> {
  const fallback = { events: [] } as unknown as EventResponseType[];
  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/public/${organisation}/events${previewQuery(preview)}`, {
      next: { revalidate: 60 },
    });
    if (!response.ok) return fallback;
    return (await response.json()) as EventResponseType[];
  } catch {
    return fallback;
  }
}
