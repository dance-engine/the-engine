"use client";

import NextLink from "next/link";
import type { EventConcludedProps } from "@dance-engine/ui/event/eventPage";

/** Takes the place of the tickets once the event is over. */
export default function Concluded({ eventKsuid }: EventConcludedProps) {
  return (
    <div className="w-full max-w-4xl px-4 py-12 mx-auto">
      <div
        className="text-center rounded-xl"
        style={{
          background: "var(--area-section-main)",
          color: "var(--area-section-main-text)",
          padding: "2.5rem 2rem"
        }}
      >
        <h1 className="text-4xl font-bold mb-4">
          Event Concluded
        </h1>
        <p className="text-lg mb-8" style={{ color: "var(--area-section-main-muted)" }}>
          This event has already taken place. Check out photos from the event below.
        </p>
        <NextLink
          href={`/events/${eventKsuid}/media`}
          className="inline-block px-8 py-3 font-semibold rounded-lg transition-colors mb-12"
          style={{
            background: "var(--brand-primary)",
            color: "var(--brand-primary-text)",
          }}
        >
          View Event Photos
        </NextLink>
      </div>
    </div>
  );
}
