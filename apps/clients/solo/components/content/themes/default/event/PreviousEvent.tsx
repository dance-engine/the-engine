"use client";

import NextLink from "next/link";
import MediaFilmStrip from "@dance-engine/ui/event/MediaFilmStrip";
import type { EventPreviousEventProps } from "@dance-engine/ui/event/eventPage";

export default function PreviousEvent({ orgSlug, previousEventKsuid }: EventPreviousEventProps) {
  return (
    <div className="mt-10 w-full p-0 ">
      <div className=" inset-0 z-10 opacity-50 mx-auto max-w-[var(--event-page-width,80rem)]">
        <h2 className=" inline text-lg font-bold z-40 bg-(--area-section-alt) text-(--area-section-alt-text) rounded px-4 pt-2 pb-4">Our last event</h2>
      </div>

      <MediaFilmStrip
        orgSlug={orgSlug}
        previousEventKsuid={previousEventKsuid}
      />
      <div className="py-0 -z-10 opacity-50 mx-auto max-w-[var(--event-page-width,80rem)]">
        <NextLink
          href={`/events/${previousEventKsuid}/media`}
          className="inline-block text-lg font-bold z-40 bg-(--area-section-alt) text-(--area-section-alt-text) rounded-b px-4 py-2 m-0"
        >
          View all previous event photos
        </NextLink>
      </div>
    </div>
  );
}
