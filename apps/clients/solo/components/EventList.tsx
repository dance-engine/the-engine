'use client';
import { useCallback, useEffect, useState } from 'react';
import useSWR from 'swr';
import {createEvent, getEventLink} from '@dance-engine/schemas/events';
import Link from 'next/link';
import useEmblaCarousel from 'embla-carousel-react';
import { LuCalendarClock } from 'react-icons/lu';

import { EventResponseType } from '@dance-engine/schemas/events';
import { format } from 'date-fns'

const fetcher = (url: string) => fetch(url).then(res => res.json());
const isTbcDateValue = (value?: string): boolean =>
  typeof value === 'string' && value.startsWith('1900-01-01');

/**
 * `preview` (the page was opened with ?preview, see lib/preview.ts): draft events are listed too, marked
 * "Draft", and every event links to its page with ?preview so drafts open.
 */
export default function EventList({ fallbackData, org, event_ksuid, theme, preview = false }: { fallbackData: EventResponseType[], org: string, event_ksuid?: string, theme: string, preview?: boolean }) {
  const query = preview ? '?preview' : '';
  const { data, isLoading, error} = useSWR(
    event_ksuid ? `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/public/${org}/events/${event_ksuid}${query}` : `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/public/${org}/events${query}`,
    fetcher,
    { fallbackData }
  );
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: 'start',
    dragFree: false,
    loop: false,
  });
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);

  const updateControls = useCallback(() => {
    if (!emblaApi) return;
    setCanScrollPrev(emblaApi.canScrollPrev());
    setCanScrollNext(emblaApi.canScrollNext());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    updateControls();
    emblaApi.on('select', updateControls);
    emblaApi.on('reInit', updateControls);

    return () => {
      emblaApi.off('select', updateControls);
      emblaApi.off('reInit', updateControls);
    };
  }, [emblaApi, updateControls]);

  
  if (isLoading && !fallbackData) return <p>Loading...{theme}</p>
  if (error) return <p>Error...{theme}</p>

  const eventData = data.events as EventResponseType[];
  const shown = (status?: string) => status === "live" || (preview && status === "draft");
  const events = eventData ? eventData.filter((event) => shown(event.status)).map((item) => { return createEvent(item) }) : []

  // The full-width tinted band only when there are events; the empty message has its own box.
  return <div className={events.length > 0 ? "w-full bg-black/20" : "w-full"}>
    {events && events.length > 0 ? (
      <div className="max-w-full w-auto pt-6 ">
        

        <div className="overflow-hidden px-3" ref={emblaRef}>
          <div className={`flex gap-6 ${!canScrollPrev && !canScrollNext ? 'justify-center' : ''}`}>
            {events.map((event) => {
              const isDateTbc = isTbcDateValue(event.starts_at);
              // "Redirect to Event Site" events open the organiser's site in a new tab; the card looks the same.
              // In preview, drafts (and our own pages) open with ?preview: /go only knows live events, and the
              // event page with ?preview sends a draft redirect event straight on to the organiser's site.
              const isDraft = event.status === "draft";
              const ownLink = getEventLink(event);
              const link = preview && (isDraft || !ownLink.external)
                ? { href: `/events/${event.ksuid}?preview`, external: false }
                : ownLink;
              const cardProps = {
                style: {'--image-url': `url(${event.banner})`} as React.CSSProperties,
                className: 'relative mb-12 rounded-lg bg-[image:var(--image-url)] flex items-end bg-cover bg-center aspect-square min-w-0 w-full max-h-64',
              };
              const cardContent = (<>
                {isDraft && (
                  <span className='absolute left-3 top-3 rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-black shadow'>
                    Draft
                  </span>
                )}
                <div className='p-3 w-full bg-black/50 rounded-b-lg '>
                  {event.category && <div className='flex gap-1 flex-wrap'>
                    {event.category.map((cat) => {return (<span key={cat} className='bg-[var(--org-custom-accent,var(--color-cerise-on-light))] text-[var(--org-custom-accent-text,var(--color-white))] text-xs px-2 py-0 rounded-full'>{cat}</span>)})}
                  </div>}
                  <h2 className='text-xl font-bold mt-2'>{event.name}</h2>
                  <p className=''>
                    {isDateTbc
                      ? 'TBC'
                      : `${format(event.starts_at, 'do MMM yyyy, HH:mm')} - ${format(event.ends_at, 'HH:mm')}`}
                  </p>
                </div>
              </>
              );

              return (
                <div key={event.ksuid} className="flex-[0_0_88%] sm:flex-[0_0_52%] lg:flex-[0_0_38%] max-w-64 ">
                  {link.external ? (
                    <a href={link.href} target="_blank" rel="noopener noreferrer" {...cardProps}>{cardContent}</a>
                  ) : (
                    <Link href={link.href} {...cardProps}>{cardContent}</Link>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {(canScrollPrev || canScrollNext) && (
          <div className="mb-4 px-6 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => emblaApi?.scrollPrev()}
              disabled={!canScrollPrev}
              className="px-3 py-1 rounded-md border text-[var(--highlight-text,var(--color-white))] disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ backgroundColor: 'var(--highlight-color)', borderColor: 'var(--highlight-color)' }}
              aria-label="Previous event"
            >
              Prev
            </button>
            <button
              type="button"
              onClick={() => emblaApi?.scrollNext()}
              disabled={!canScrollNext}
              className="px-3 py-1 rounded-md border text-[var(--highlight-text,var(--color-white))] disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ backgroundColor: 'var(--highlight-color)', borderColor: 'var(--highlight-color)' }}
              aria-label="Next event"
            >
              Next
            </button>
          </div>
        )}

      </div>
    ) : (
      // A centred box capped at max-w-md, rather than a full-width band.
      <div className='mx-auto flex w-fit max-w-md items-center gap-4 rounded-lg bg-sky-950/10 px-5 py-4 text-left'>
        <LuCalendarClock aria-hidden="true" className='size-8 shrink-0' />
        <p>Check back soon for our upcoming classes and events.</p>
      </div>
    )}
      
    {/* <PassPicker event={event}/> */}
    {/* <h2 className='text-2xl '>Purchase Options</h2>
    <div className='flex gap-2'>
     { bundles && bundles.map((bundle: BundleTypeExtended) => <BundleCard key={bundle.ksuid} eventData={event} bundleData={bundle} />)}
    </div>

    <div className='flex gap-2'>
     { items && items.map((itm: ItemType) => <ItemCard key={itm.ksuid} itemData={itm} eventData={event}/>)}
    </div> */}
    {/* {org}:{theme} */}
    {/* <pre>{JSON.stringify(data, null, 2)}</pre> */}
    {/* </div> */}
    {/* <pre>{JSON.stringify(fallbackData, null, 2)}</pre> */}
  </div>
}
