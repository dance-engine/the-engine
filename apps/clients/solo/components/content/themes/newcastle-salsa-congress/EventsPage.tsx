import { generateHTML } from "@tiptap/html";
import { richTextRenderExtensions } from "@dance-engine/ui/richText";
import { areaProse } from "../default/styles";
import type { EventsPageProps } from "../types";
import Beams from "./Beams";
import CongressLogo from "./CongressLogo";
import EventCards from "./EventCards";

/** The congress logo with its beams filling the width of the page, then the org's description and events. */
export default function EventsPage({ org, organisation, events, preview }: EventsPageProps) {
  return (
    <>
      <div className="relative isolate overflow-clip px-2">
        <h1 className="relative mx-auto max-w-3xl">
          <Beams />
          <CongressLogo className="aspect-square w-full" />
        </h1>
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-48 bg-linear-to-t from-(--org-custom-background-light) to-transparent" />
      </div>
      <div className="px-6 py-14 sm:px-10">
        {org.description && (
          <div
            className={`${areaProse} mx-auto mb-14 max-w-3xl text-lg`}
            dangerouslySetInnerHTML={{ __html: generateHTML(JSON.parse(org.description), richTextRenderExtensions) }}
          />
        )}
        <h2 className="sr-only">Events</h2>
        <EventCards events={events} organisation={organisation} preview={preview} />
      </div>
    </>
  );
}
