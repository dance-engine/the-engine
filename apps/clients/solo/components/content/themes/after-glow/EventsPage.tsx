import { generateHTML } from "@tiptap/html";
import { richTextRenderExtensions } from "@dance-engine/ui/richText";
import { areaProse } from "../default/styles";
import type { EventsPageProps } from "../types";
import EventCards from "./EventCards";
import { titleSize } from "./styles";

/** The org's logo (its name if it has none) in the middle of its banner, then its description and events. */
export default function EventsPage({ org, organisation, events, preview }: EventsPageProps) {
  // The same logo as the event pages' picture.
  const logo = org.logo_secondary_url || org.logo;

  return (
    <>
      {/* The main section colour, since that's what logos are made to sit on: on its own without a banner, and as a
          tint over one, so the logo stands out from the picture. */}
      <div className="relative isolate flex min-h-72 items-center justify-center overflow-hidden bg-(--org-custom-background-dark) px-6 py-12 text-(--org-custom-background-dark-text) sm:min-h-96 sm:px-10">
        {org.banner && (
          <>
            <img src={org.banner} alt="" fetchPriority="high" className="absolute inset-0 -z-20 size-full object-cover" />
            <div className="absolute inset-0 -z-10 bg-(--org-custom-background-dark) opacity-40" />
          </>
        )}
        <h1 className="@container w-full max-w-5xl text-center">
          {logo ? (
            <img src={logo} alt={org.name} className="mx-auto max-h-56 w-auto max-w-full object-contain sm:max-w-lg" />
          ) : (
            <span
              className="block font-black leading-[0.92] tracking-[-0.055em] text-balance [overflow-wrap:anywhere]"
              style={{ fontSize: titleSize(org.name, { widest: 11 }) }}
            >
              {org.name}
            </span>
          )}
        </h1>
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
