"use client";

import type { EventPageLayoutProps } from "@dance-engine/ui/event/eventPage";

const width = "mx-auto w-full max-w-[var(--event-page-width,80rem)] px-4 sm:px-6 lg:px-8";

/**
 * The "invite" event layout: the title and facts beside the picture, tickets, then last event's photos and the
 * details beside the venue. InviteHero's two parts and InviteFacts place themselves in the opening grid. On
 * phones they stack: title, picture, facts.
 */
export default function InviteLayout({ hero, facts, previousEvent, booking, about, venue }: EventPageLayoutProps) {
  return (
    <main className="pb-16">
      <div className={`${width} grid gap-x-16 gap-y-8 py-8 lg:grid-cols-2 lg:py-16`}>
        {hero}
        {facts}
      </div>
      <div className={width}>{booking}</div>
      {previousEvent}
      {about || venue ? (
        <section className={`${width} mt-8 grid gap-8 lg:grid-cols-2`}>
          {about}
          {venue}
        </section>
      ) : null}
    </main>
  );
}
