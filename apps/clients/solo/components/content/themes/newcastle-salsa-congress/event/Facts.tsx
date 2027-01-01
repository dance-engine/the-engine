"use client";

import type { ComponentProps } from "react";
import { format } from "date-fns";
import NextLink from "next/link";
import { CalendarIcon, MapPinIcon, TicketIcon } from "@dance-engine/ui/event/Icons";
import type { EventSections } from "@dance-engine/ui/event/eventPage";
import { getEventDates } from "@dance-engine/ui/event/lib/eventDates";
import { rainbowLine } from "../styles";

const iconStyle = { color: "var(--brand-accent-on-card)" };
const muted = { color: "var(--area-card-muted)" };
const buttonClass =
  "inline-flex min-h-14 w-full items-center justify-center gap-3 rounded-full px-7 py-3 text-center font-bold transition hover:brightness-110 lg:w-auto";
const buttonStyle = {
  backgroundColor: "var(--brand-primary)",
  color: "var(--brand-primary-text)",
  boxShadow: "0 0 32px -4px var(--brand-primary)",
};

/** When, where and the button to the tickets, on a card that overlaps the bottom of the hero. */
export default function Facts({
  event,
  highlightedPassLabel,
  showBookingCta = true,
  bookingTargetId = "ticket-options",
  showWaitlistCta = false,
}: ComponentProps<EventSections["Facts"]>) {
  const { startDate, endDate, showEndDate, start, timeRange } = getEventDates(event);

  return (
    <section className="relative z-10 mx-auto -mt-16 w-full max-w-[var(--event-page-width,80rem)] px-4 sm:px-6 lg:px-8">
      <div
        className="overflow-clip rounded-2xl shadow-[0_24px_60px_-20px_#000] ring-1 ring-white/12"
        style={{ backgroundColor: "var(--area-card)", color: "var(--area-card-text)" }}
      >
        <div aria-hidden="true" className={`h-1 ${rainbowLine}`} />
        <div className="grid items-center gap-6 p-6 md:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] lg:gap-10 lg:p-8">
          <div className="flex items-start gap-4">
            <CalendarIcon className="mt-1 size-7 shrink-0" style={iconStyle} />
            <div>
              <p className="text-xl font-bold">{start}</p>
              <p style={muted}>
                {showEndDate && startDate && endDate
                  ? `${format(startDate, "h:mm a")} – ${format(endDate, "EEE d MMM yyyy, h:mm a")}`
                  : timeRange}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-4">
            <MapPinIcon className="mt-1 size-7 shrink-0" style={iconStyle} />
            <div className="min-w-0">
              <p className="text-xl font-bold">{event.location?.name || "Venue TBC"}</p>
              {event.location?.address ? (
                <p className="whitespace-pre-line" style={muted}>{event.location.address}</p>
              ) : null}
            </div>
          </div>
          {showBookingCta ? (
            <a href={`#${bookingTargetId}`} className={`${buttonClass} md:col-span-2 lg:col-span-1`} style={buttonStyle}>
              <TicketIcon className="size-5" />
              {highlightedPassLabel === "Tickets" ? "Get tickets" : highlightedPassLabel}
            </a>
          ) : showWaitlistCta ? (
            <NextLink href="/join" className={`${buttonClass} md:col-span-2 lg:col-span-1`} style={buttonStyle}>
              Join the waitlist
            </NextLink>
          ) : null}
        </div>
      </div>
    </section>
  );
}
