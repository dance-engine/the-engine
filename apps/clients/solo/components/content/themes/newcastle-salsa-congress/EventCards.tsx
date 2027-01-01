"use client";

import Link from "next/link";
import type { EventResponseType } from "@dance-engine/schemas/events";
import { getEventDates } from "@dance-engine/ui/event/lib/eventDates";
import { useListedEvents } from "@/components/useListedEvents";
import GlitterBall from "./GlitterBall";
import { rainbowLine, roomCard } from "./styles";

type EventCardsProps = { events: EventResponseType[]; organisation: string; preview: boolean };

/** The org's events as dark cards that light up on hover. An event without a picture gets the glitter ball. */
export default function EventCards({ events: fallbackData, organisation, preview }: EventCardsProps) {
  const { events, error } = useListedEvents({ fallbackData, org: organisation, preview });

  if (error || events.length === 0) {
    return (
      <p className={`mx-auto w-fit max-w-md px-6 py-5 text-center ${roomCard}`}>
        {error ? "We can't load the events right now. Please try again soon." : "Check back soon for our upcoming classes and events."}
      </p>
    );
  }

  return (
    <ul className="mx-auto flex max-w-6xl flex-wrap justify-center gap-8">
      {events.map(({ event, isDraft, link }) => {
        const { start, timeRange } = getEventDates(event);
        const cardClassName = `group relative block h-full overflow-hidden no-underline transition hover:ring-(--org-custom-primary,white) hover:shadow-[0_0_48px_-8px_var(--org-custom-primary,white)] ${roomCard}`;
        const content = (
          <>
            {event.banner ? (
              <img src={event.banner} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
            ) : (
              <div className="relative isolate aspect-[4/3] overflow-clip bg-(--org-custom-background-light)">
                <GlitterBall className="absolute top-1/2 left-1/2 w-3/5 -translate-x-1/2 -translate-y-1/2" />
              </div>
            )}
            <div aria-hidden="true" className={`relative h-0.5 ${rainbowLine}`} />
            {isDraft && (
              <span className="absolute top-4 left-4 rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-bold text-black">Draft</span>
            )}
            <div className="relative p-5">
              <h3 className="font-glitter-caps text-4xl leading-none uppercase [overflow-wrap:anywhere]">{event.name}</h3>
              <p className="mt-3 font-semibold text-(--org-custom-accent,#ffb52e)">{start}</p>
              {timeRange !== start && <p className="text-(--section-muted)">{timeRange}</p>}
              {event.category?.length ? (
                <p className="mt-4 flex flex-wrap gap-1.5">
                  {event.category.map((category) => (
                    <span key={category} className="rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-white/25">{category}</span>
                  ))}
                </p>
              ) : null}
            </div>
          </>
        );

        return (
          <li key={event.ksuid} className="w-full max-w-88">
            {link.external ? (
              <a href={link.href} target="_blank" rel="noopener noreferrer" className={cardClassName}>{content}</a>
            ) : (
              <Link href={link.href} className={cardClassName}>{content}</Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
