"use client";

import { useEffect } from "react";
import { hostedKey } from "./useHostedReturn";
import Link from "next/link";
import { format } from "date-fns";
import { createEvent, EventType } from "@dance-engine/schemas/events";
import { OrganisationType } from "@dance-engine/schemas/organisation";
import { getEventTheme } from "./lib/organisationTheme";
import EventHeroBanner from "./EventHeroBanner";
import EventFooter from "./EventFooter";
import DevThemeDebug from "./DevThemeDebug";
import type { Palette } from "../theme/palette";

const getEventFromResponse = (eventData: unknown) => {
  if (!eventData || typeof eventData !== "object") {
    return undefined;
  }

  const source = eventData as { event?: EventType; events?: EventType[] };
  const rawEvent = source.event || source.events?.[0];

  return rawEvent ? createEvent(rawEvent) : undefined;
};

export default function EventSuccessExperience({
  eventData,
  org,
  eventKsuid,
  defaultPalette,
}: {
  eventData: unknown;
  org: OrganisationType;
  eventKsuid: string;
  /** The site theme's own colours, used where neither the event nor the organisation has chosen any. */
  defaultPalette?: Palette;
}) {
  useEffect(() => {
    try {
      sessionStorage.removeItem(hostedKey(eventKsuid));
    } catch {
      // Storage may be disabled.
    }
  }, [eventKsuid]);
  const event = getEventFromResponse(eventData);
  const theme = getEventTheme(org, event?.theme, defaultPalette);
  const startDate = event?.starts_at ? new Date(event.starts_at) : undefined;
  const endDate = event?.ends_at ? new Date(event.ends_at) : undefined;

  return (
    <div className="w-full">
      <style data-theme-preview-event={theme.previewEventTheme} data-theme-preview-defaults={theme.previewDefaults} dangerouslySetInnerHTML={{ __html: theme.cssText }} />
      <div
        className="min-h-screen"
        style={{
          backgroundColor: "var(--area-page)",
          color: "var(--area-page-text)",
        }}
      >
        {process.env.NODE_ENV === "development" ? (
          <DevThemeDebug theme={theme} />
        ) : null}
        {event ? (
          <EventHeroBanner event={event} org={org} theme={theme} />
        ) : null}

        <main className="mx-auto mt-10 w-full max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
          <section className="grid gap-10 lg:grid-cols-[1.15fr_0.85fr]">
            <div
              className="p-6"
              style={{ color: "var(--area-page-text)" }}
            >
              <p
                className="text-xs font-semibold uppercase tracking-[0.28em]"
                style={{ color: "var(--brand-accent-on-page)" }}
              >
                Purchase complete
              </p>
              <h1 className="mt-2 text-4xl font-black tracking-tight sm:text-5xl">
                Your order has been confirmed
              </h1>
              <p
                className="mt-6 max-w-2xl text-lg leading-8"
                style={{ color: "var(--area-page-text)" }}
              >
                Thanks for booking with {org.name}. Your transaction was
                successful and your ticket details will be sent to the email
                address you entered at checkout.
              </p>
              <p
                className="mt-4 max-w-2xl text-base leading-7"
                style={{ color: "var(--area-page-muted)" }}
              >
                If the email does not arrive shortly, check your spam folder
                first. You can also keep this page handy as a reminder of the
                event details below.
              </p>

              <div className="mt-8 flex flex-wrap gap-4">
                <Link
                  href={`/events/${eventKsuid}?layout=v2`}
                  className="inline-flex items-center justify-center rounded-2xl px-5 py-3 text-sm font-semibold transition"
                  style={{
                    backgroundColor: "var(--brand-primary)",
                    color: "var(--brand-primary-text)",
                  }}
                >
                  Back to event
                </Link>
                <Link
                  href="/"
                  className="inline-flex items-center justify-center rounded-2xl px-5 py-3 text-sm font-semibold transition"
                  style={{
                    color: "var(--area-page-text)",
                    outline:
                      "1px solid var(--area-page-border)",
                  }}
                >
                  Continue browsing
                </Link>
              </div>
            </div>

            <aside
              className="p-6"
              style={{ color: "var(--area-page-text)" }}
            >
              <p
                className="text-xs font-semibold uppercase tracking-[0.28em]"
                style={{ color: "var(--area-page-muted)" }}
              >
                Event details
              </p>
              <div className="mt-6 space-y-6">
                <div>
                  <p
                    className="text-xs font-semibold uppercase tracking-[0.22em]"
                    style={{ color: "var(--area-page-muted)" }}
                  >
                    Event
                  </p>
                  <p className="mt-2 text-2xl font-black tracking-tight">
                    {event?.name || "Your booked event"}
                  </p>
                </div>

                <div>
                  <p
                    className="text-xs font-semibold uppercase tracking-[0.22em]"
                    style={{ color: "var(--area-page-muted)" }}
                  >
                    Date and time
                  </p>
                  <p className="mt-2 text-base font-semibold">
                    {startDate
                      ? format(startDate, "EEEE d MMMM yyyy")
                      : "Date TBC"}
                  </p>
                  <p
                    className="mt-1 text-sm"
                    style={{ color: "var(--area-page-muted)" }}
                  >
                    {startDate && endDate
                      ? `${format(startDate, "h:mmaaa")} to ${format(endDate, "h:mmaaa")}`
                      : startDate
                        ? format(startDate, "h:mmaaa")
                        : "Time TBC"}
                  </p>
                </div>

                <div>
                  <p
                    className="text-xs font-semibold uppercase tracking-[0.22em]"
                    style={{ color: "var(--area-page-muted)" }}
                  >
                    Venue
                  </p>
                  <p className="mt-2 text-base font-semibold">
                    {event?.location?.name || "Venue TBC"}
                  </p>
                  {event?.location?.address ? (
                    <p
                      className="mt-1 whitespace-pre-line text-sm"
                      style={{ color: "var(--area-page-muted)" }}
                    >
                      {event.location.address}
                    </p>
                  ) : null}
                </div>
              </div>
            </aside>
          </section>
        </main>

        <EventFooter org={org} theme={theme} />
      </div>
    </div>
  );
}
