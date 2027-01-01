"use client";

import type { EventPageLayoutProps } from "@dance-engine/ui/event/eventPage";
import LightSpots from "../LightSpots";
import { eventRoom, headingsInCapitals } from "../styles";

const width = "mx-auto w-full max-w-[var(--event-page-width,80rem)] px-4 sm:px-6 lg:px-8";
const card = "rounded-2xl bg-(--area-card) ring-1 ring-white/12";

/** Every event layout here: the glitter ball, facts, tickets, then the details beside the venue, in the dark room. */
export default function GlitterLayout({ hero, facts, previousEvent, booking, about, venue }: EventPageLayoutProps) {
  return (
    <main className="relative isolate min-h-screen overflow-x-clip pb-16" style={eventRoom}>
      <LightSpots />
      {hero}
      {facts}
      <div className={`${width} mt-12`}>{booking}</div>
      {previousEvent}
      {about || venue ? (
        <section className={`${width} mt-12 grid items-start gap-8 lg:grid-cols-[1.05fr_0.95fr]`}>
          {about ? <div className={`min-w-0 ${card} ${headingsInCapitals} [&_h2]:text-5xl`}>{about}</div> : null}
          {venue ? <div className={`min-w-0 pt-3 ${card}`}>{venue}</div> : null}
        </section>
      ) : null}
    </main>
  );
}
