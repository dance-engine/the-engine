"use client";

import type { ComponentProps } from "react";
import { format } from "date-fns";
import NextLink from "next/link";
import { CalendarIcon, MapPinIcon, TicketIcon } from "@dance-engine/ui/event/Icons";
import type { EventSections } from "@dance-engine/ui/event/eventPage";
import { getEventDates } from "@dance-engine/ui/event/lib/eventDates";

const iconClass = "shrink-0 rounded-full bg-(--brand-accent) p-3 text-(--brand-accent-text)";
const buttonClass =
  "inline-flex w-full items-center justify-center gap-3 px-6 py-4 text-base font-semibold transition hover:opacity-90 sm:w-auto";
const buttonStyle = { backgroundColor: "var(--brand-primary)", color: "var(--brand-primary-text)" };

/** The "invite" event layout's facts: when, where and the button to the tickets, under the title. */
export default function InviteFacts({
  event,
  highlightedPassLabel,
  showBookingCta = true,
  bookingTargetId = "ticket-options",
  showWaitlistCta = false,
}: ComponentProps<EventSections["Facts"]>) {
  const { startDate, endDate, showEndDate, start, timeRange } = getEventDates(event);

  return (
    <div className="min-w-0 space-y-5 lg:col-start-1 lg:row-start-2 lg:self-start">
      <div className="flex items-start gap-4">
        <div className={iconClass}>
          <CalendarIcon className="h-6 w-6" />
        </div>
        <div>
          <p className="text-xl font-semibold">{start}</p>
          <p style={{ color: "var(--area-page-muted)" }}>
            {showEndDate && startDate && endDate
              ? `${format(startDate, "h:mm a")} – ${format(endDate, "EEE d MMM yyyy, h:mm a")}`
              : timeRange}
          </p>
        </div>
      </div>
      <div className="flex items-start gap-4">
        <div className={iconClass}>
          <MapPinIcon className="h-6 w-6" />
        </div>
        <div className="min-w-0">
          <p className="text-xl font-semibold">{event.location?.name || "Venue TBC"}</p>
          {event.location?.address ? (
            <p className="whitespace-pre-line" style={{ color: "var(--area-page-muted)" }}>
              {event.location.address}
            </p>
          ) : null}
        </div>
      </div>
      {showBookingCta ? (
        <a href={`#${bookingTargetId}`} className={buttonClass} style={buttonStyle}>
          <TicketIcon className="h-5 w-5" />
          {highlightedPassLabel}
        </a>
      ) : showWaitlistCta ? (
        <div>
          <p className="mb-3" style={{ color: "var(--area-page-muted)" }}>
            Tickets open soon. Join the list and we will contact you as soon as they are live.
          </p>
          <NextLink href="/join" className={buttonClass} style={buttonStyle}>
            Let me know when tickets are available
          </NextLink>
        </div>
      ) : null}
    </div>
  );
}
