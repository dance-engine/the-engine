"use client";

import type { EventPageLayoutProps } from "@dance-engine/ui/event/eventPage";

/** The "standard" event layout: hero, facts, last event's photos, tickets, then details beside the venue. */
export default function StandardLayout({ hero, facts, previousEvent, booking, about, venue }: EventPageLayoutProps) {
  return (
    <>
      {hero}
      {facts}
      {previousEvent}
      <main className="mx-auto mt-10 w-full max-w-[var(--event-page-width,80rem)] px-4 pb-16 sm:px-6 lg:px-8">
        {booking}
        {about || venue ? (
          <section className="mt-8 grid gap-8 lg:grid-cols-[1.05fr_0.95fr]">
            {about}
            {venue}
          </section>
        ) : null}
      </main>
    </>
  );
}
