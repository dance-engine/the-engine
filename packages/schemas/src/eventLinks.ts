// No 'use client' here: these are called by server components (e.g. solo's event page redirect)
// as well as client ones. eventSchema.ts re-exports them for existing imports.

export type BookingMode = "hosted" | "listing" | "external_tickets";

// Events created before external events existed have no booking_mode: they are hosted.
export const isHostedEvent = (event: { booking_mode?: BookingMode | null }) =>
  !event.booking_mode || event.booking_mode === "hosted";

/**
 * The organiser's link for an external event (listing or external_tickets), or undefined for hosted
 * events and external ones without a usable https link. Only the client site's /events/{ksuid}/go
 * route should send people here directly, so that clicks are counted.
 */
export const getExternalDestination = (event: {
  booking_mode?: BookingMode | null;
  external_url?: string | null;
}): string | undefined => {
  if (isHostedEvent(event) || !event.external_url) return undefined;
  try {
    return new URL(event.external_url).protocol === "https:" ? event.external_url : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Where an event's card or buy button should take people. External links go through
 * /events/{ksuid}/go, which counts the click and then redirects to the organiser.
 * - listing: the card goes straight out (new tab); there's no page of ours.
 * - external_tickets: the card opens our event page, whose buy button uses ticketsHref.
 * - hosted: our event page and checkout.
 */
export const getEventLink = (event: {
  ksuid?: string;
  booking_mode?: BookingMode | null;
  external_url?: string | null;
}): { href: string; external: boolean; ticketsHref?: string } => {
  const ownPage = `/events/${event.ksuid}`;
  const goOut = `${ownPage}/go`;
  if (!getExternalDestination(event)) return { href: ownPage, external: false };
  if (event.booking_mode === "listing") return { href: goOut, external: true };
  return { href: ownPage, external: false, ticketsHref: goOut };
};
