"use client";

import type { ComponentProps } from "react";
import { format } from "date-fns";
import NextLink from "next/link";
import type { EventSections } from "@dance-engine/ui/event/eventPage";
import { getEventDates } from "@dance-engine/ui/event/lib/eventDates";

const buttonClass =
  "inline-flex min-h-12 w-full items-center justify-center rounded px-5 py-3 text-center font-semibold transition hover:opacity-85 lg:w-auto";
const buttonStyle = { backgroundColor: "var(--brand-primary)", color: "var(--brand-primary-text)" };
const muted = { color: "var(--area-page-muted)" };

/** When, where and the button to the tickets, under the title. */
export default function Facts({
  event,
  highlightedPassLabel,
  showBookingCta = true,
  bookingTargetId = "ticket-options",
  showWaitlistCta = false,
}: ComponentProps<EventSections["Facts"]>) {
  const { startDate, endDate, showEndDate, start, timeRange } = getEventDates(event);

  return (
    <div className="min-w-0 space-y-4 lg:col-start-1 lg:row-start-3 lg:self-start">
      <div className="flex items-start gap-3.5">
        <span aria-hidden="true" className="text-2xl">🗓️</span>
        <div>
          <p className="text-lg font-bold tracking-tight">{start}</p>
          <p style={muted}>
            {showEndDate && startDate && endDate
              ? `${format(startDate, "h:mm a")} – ${format(endDate, "EEE d MMM yyyy, h:mm a")}`
              : timeRange}
          </p>
        </div>
      </div>
      <div className="flex items-start gap-3.5">
        <span aria-hidden="true" className="text-2xl">📍</span>
        <div className="min-w-0">
          <p className="text-lg font-bold tracking-tight">{event.location?.name || "Venue TBC"}</p>
          {event.location?.address ? (
            <p className="whitespace-pre-line" style={muted}>
              {event.location.address}
            </p>
          ) : null}
        </div>
      </div>
      {showBookingCta ? (
        <a href={`#${bookingTargetId}`} className={buttonClass} style={buttonStyle}>
          {highlightedPassLabel === "Tickets" ? "Get tickets" : highlightedPassLabel}
          <span aria-hidden="true">&nbsp;↘</span>
        </a>
      ) : showWaitlistCta ? (
        <NextLink href="/join" className={buttonClass} style={buttonStyle}>
          Join the waitlist
          <span aria-hidden="true">&nbsp;→</span>
        </NextLink>
      ) : null}
    </div>
  );
}
