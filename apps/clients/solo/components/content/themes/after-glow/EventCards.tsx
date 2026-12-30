"use client";

import Link from "next/link";
import type { EventResponseType } from "@dance-engine/schemas/events";
import { getEventDates } from "@dance-engine/ui/event/lib/eventDates";
import { useListedEvents } from "@/components/useListedEvents";
import { onCard, paperShadow, print } from "./styles";

type EventCardsProps = { events: EventResponseType[]; organisation: string; preview: boolean };

/** The org's events as a scatter of tilted prints, each straightening on hover. */
export default function EventCards({ events: fallbackData, organisation, preview }: EventCardsProps) {
  const { events, error } = useListedEvents({ fallbackData, org: organisation, preview });

  if (error || events.length === 0) {
    return (
      <p className={`mx-auto w-fit max-w-md rounded-2xl px-6 py-5 text-center ${onCard} ${paperShadow}`}>
        <span aria-hidden="true">🗓️ </span>
        {error ? "We can't load the events right now. Please try again soon." : "Check back soon for our upcoming classes and events."}
      </p>
    );
  }

  return (
    <ul className="mx-auto flex max-w-6xl flex-wrap justify-center gap-x-8 gap-y-10">
      {events.map(({ event, isDraft, link }) => {
        const { start, timeRange } = getEventDates(event);
        // The print is always white, so its text is always dark.
        const cardClassName = `block h-full pb-5 text-neutral-950 no-underline ${print}`;
        const content = (
          <>
            {event.banner ? (
              <img src={event.banner} alt="" loading="lazy" className="aspect-[1.15] w-full rounded-lg object-cover" />
            ) : (
              <div
                aria-hidden="true"
                className="flex aspect-[1.15] items-center justify-center rounded-lg bg-linear-45 from-(--org-custom-background-dark) to-(--org-custom-secondary) text-7xl"
              >
                🪩
              </div>
            )}
            {isDraft && (
              <span className="absolute top-5 left-5 rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-bold text-black">Draft</span>
            )}
            <h3 className="mt-4 px-2 text-2xl leading-none [overflow-wrap:anywhere]">{event.name}</h3>
            <p className="mt-3 px-2 font-semibold">{start}</p>
            {timeRange !== start && <p className="px-2 text-neutral-600">{timeRange}</p>}
            {event.category?.length ? (
              <p className="mt-3 flex flex-wrap gap-1 px-2">
                {event.category.map((category) => (
                  <span key={category} className="rounded-full bg-(--org-custom-accent) px-2.5 py-0.5 text-xs font-medium text-(--org-custom-accent-text)">
                    {category}
                  </span>
                ))}
              </p>
            ) : null}
          </>
        );

        return (
          <li
            key={event.ksuid}
            className="relative w-full max-w-80 transition-transform odd:-rotate-2 even:rotate-2 focus-within:rotate-0 hover:rotate-0 motion-reduce:transition-none"
          >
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
