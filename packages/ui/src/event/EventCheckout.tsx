"use client";

import { useHostedReturn } from "./useHostedReturn";
import Link from "next/link";
import { createEvent, type EventResponseType } from "@dance-engine/schemas/events";
import type { BundleTypeExtended } from "@dance-engine/schemas/bundle";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import { getEventTheme } from "./lib/organisationTheme";
import { getPriceInCents, getPriceName, getStripePriceId, includedItem } from "./lib/eventPricing";
import type { DiscountPreview } from "./lib/discount";
import type { Palette } from "../theme/palette";
import { useTicketCart } from "./contexts/TicketCartContext";
import EventHeroBanner from "./EventHeroBanner";
import EventFooter from "./EventFooter";
import EventCheckoutSection from "./EventCheckoutSection";

export default function EventCheckout({
  eventData,
  org,
  eventKsuid,
  discountCode,
  discount,
  defaultPalette,
}: {
  eventData: { event: EventResponseType };
  org: OrganisationType;
  eventKsuid: string;
  discountCode?: string;
  discount?: DiscountPreview;
  /** The site theme's own colours, used where neither the event nor the organisation has chosen any. */
  defaultPalette?: Palette;
}) {
  const cart = useTicketCart();
  const { status, retry } = useHostedReturn(eventKsuid, cart.restoreCheckout);
  const event = createEvent(eventData.event);
  const theme = getEventTheme(org, event.theme, defaultPalette);
  const products = [...(event.bundles || []), ...Object.values(event.items || {})];
  const tickets = cart.entries.flatMap((entry) => {
    const selected = entry.productIds.map((id) =>
      products.find((product) => product.ksuid === id && product.status === "live"),
    );
    if (!selected.length || selected.some((product) => !product)) return [];
    const lineItems = selected
      .filter((product) => product !== undefined)
      .map((product) => ({
        ...product,
        parent_event_ksuid: eventKsuid,
        checkout_price: getPriceInCents(product, entry.tier),
        checkout_price_id: getStripePriceId(product, entry.tier),
        checkout_price_name: getPriceName(product, entry.tier),
      }));
    const inclusions = Array.from(
      new Set(
        lineItems.flatMap((item) =>
          item.entity_type === "BUNDLE" ? (item as BundleTypeExtended).includes || [] : [],
        ),
      ),
    )
      .map((id) => includedItem(event, id)?.name)
      .filter((name): name is string => Boolean(name));
    return entry.ticketIds.map((id) => ({
      id,
      tier: entry.tier,
      lineItems,
      inclusions,
      entryId: entry.id,
    }));
  });
  const lineItems = tickets.flatMap((ticket) => ticket.lineItems);
  const total = lineItems.reduce((sum, item) => sum + item.checkout_price, 0);
  const validCart =
    tickets.length > 0 && tickets.length === cart.entries.reduce((sum, entry) => sum + entry.ticketIds.length, 0);
  const eventHref = `/events/${encodeURIComponent(eventKsuid)}${discountCode ? `?code=${encodeURIComponent(discountCode)}` : ""}`;

  return (
    <div className="w-full">
      <style
        data-theme-preview-event={theme.previewEventTheme}
        data-theme-preview-defaults={theme.previewDefaults}
        dangerouslySetInnerHTML={{ __html: theme.cssText }}
      />
      <div
        className="min-h-screen"
        style={{ backgroundColor: "var(--area-page)", color: "var(--area-page-text)" }}
      >
        <EventHeroBanner event={event} org={org} theme={theme} />
        <main className="mx-auto mt-6 w-full max-w-6xl px-4 pb-16 sm:px-6 lg:px-8">
          <h1 className="text-3xl font-black tracking-tight">Secure checkout</h1>
          {status === "checking" ? (
            <p role="status">Loading checkout…</p>
          ) : status === "failed" ? (
            <p role="alert">
              Unable to close checkout. <button className="underline" onClick={retry}>Try again</button>
            </p>
          ) : status === "complete" ? (
            <p role="status">This checkout has already completed. Please check your email.</p>
          ) : status === "ready" && validCart ? (
            <EventCheckoutSection
              org={org}
              eventKsuid={eventKsuid}
              tickets={tickets}
              lineItems={lineItems}
              checkoutTotal={total}
              discountCode={discountCode}
              discount={discount}
              backHref={eventHref + "#checkout"}
              discountResetHref={`/events/${encodeURIComponent(eventKsuid)}/checkout`}
            />
          ) : (
            <p className="mt-6">
              Please{" "}
              <Link className="font-semibold underline" href={eventHref}>
                select your tickets again
              </Link>
              .
            </p>
          )}
        </main>
        <EventFooter org={org} theme={theme} />
      </div>
    </div>
  );
}
