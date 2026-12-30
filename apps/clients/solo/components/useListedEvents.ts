"use client";

import useSWR from "swr";
import { createEvent, getEventLink, type EventResponseType } from "@dance-engine/schemas/events";

const fetcher = (url: string) => fetch(url).then((res) => res.json());

/**
 * The org's events to list, each with where it links to. `fallbackData` is the API's response from the server, so
 * they're in the first render; they're then refreshed in the browser.
 *
 * `preview` (the page was opened with ?preview, see lib/preview.ts): draft events are listed too, and every event
 * links to its page with ?preview so drafts open.
 */
export function useListedEvents({ fallbackData, org, event_ksuid, preview = false }: {
  fallbackData: EventResponseType[];
  org: string;
  event_ksuid?: string;
  preview?: boolean;
}) {
  const query = preview ? "?preview" : "";
  const { data, isLoading, error } = useSWR(
    event_ksuid
      ? `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/public/${org}/events/${event_ksuid}${query}`
      : `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/public/${org}/events${query}`,
    fetcher,
    { fallbackData },
  );

  const listed = (data?.events ?? []) as EventResponseType[];
  const events = listed
    .filter((event) => event.status === "live" || (preview && event.status === "draft"))
    .map((item) => {
      const event = createEvent(item);
      const isDraft = event.status === "draft";
      // "Redirect to Event Site" events open the organiser's site in a new tab. In preview, drafts (and our own
      // pages) open with ?preview: /go only knows live events, and the event page with ?preview sends a draft
      // redirect event straight on to the organiser's site.
      const ownLink = getEventLink(event);
      const link = preview && (isDraft || !ownLink.external)
        ? { href: `/events/${event.ksuid}?preview`, external: false }
        : ownLink;
      return { event, isDraft, link };
    });

  return { events, isLoading, error };
}
