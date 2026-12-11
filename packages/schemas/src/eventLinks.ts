// No 'use client' here: these are called by server components (e.g. solo's event page redirect)
// as well as client ones. eventSchema.ts re-exports them for existing imports.

export type BookingMode = "hosted" | "listing" | "external_tickets";

// Events created before external events existed have no booking_mode: they are hosted.
export const isHostedEvent = (event: { booking_mode?: BookingMode | null }) =>
  !event.booking_mode || event.booking_mode === "hosted";

/**
 * Where an event's card or buy button should take people.
 * - listing: straight to the organiser's site, in a new tab (no page of ours).
 * - external_tickets: our event page, whose buy button uses ticketsHref.
 * - hosted: our event page and checkout.
 */
export const getEventLink = (event: {
  ksuid?: string;
  booking_mode?: BookingMode | null;
  external_url?: string | null;
}): { href: string; external: boolean; ticketsHref?: string } => {
  const ownPage = `/events/${event.ksuid}`;
  if (event.booking_mode === "listing" && event.external_url) {
    return { href: event.external_url, external: true };
  }
  if (event.booking_mode === "external_tickets" && event.external_url) {
    return { href: ownPage, external: false, ticketsHref: event.external_url };
  }
  return { href: ownPage, external: false };
};
