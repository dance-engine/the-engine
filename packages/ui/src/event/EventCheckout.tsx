"use client";

import Link from "next/link";
import { createEvent, type EventResponseType } from "@dance-engine/schemas/events";
import type { BundleTypeExtended } from "@dance-engine/schemas/bundle";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import { getEventTheme } from "./lib/organisationTheme";
import { getPriceInCents, getPriceName, getStripePriceId, type PriceTier } from "./lib/eventPricing";
import type { DiscountPreview } from "./lib/discount";
import EventHeroBanner from "./EventHeroBanner";
import EventFooter from "./EventFooter";
import EventCheckoutSection from "./EventCheckoutSection";

export default function EventCheckout({
  eventData,
  org,
  eventKsuid,
  items,
  tier,
  discountCode,
  discount,
}: {
  eventData: { event: EventResponseType };
  org: OrganisationType;
  eventKsuid: string;
  items: string[];
  tier: PriceTier;
  discountCode?: string;
  discount?: DiscountPreview;
}) {
  const event = createEvent(eventData.event);
  const theme = getEventTheme(org, event.theme);
  const products = [...(event.bundles || []), ...Object.values(event.items || {})];
  const selected = items.map((id) => products.find((product) => product.ksuid === id && product.status === "live"));
  const validSelection = items.length > 0 && new Set(items).size === items.length && selected.every(Boolean);
  const lineItems = selected.filter((product) => product !== undefined).map((product) => ({
    ...product,
    // Public event products may omit their parent event ID.
    parent_event_ksuid: eventKsuid,
    checkout_price: getPriceInCents(product, tier),
    checkout_price_id: getStripePriceId(product, tier),
    checkout_price_name: getPriceName(product, tier),
  }));
  const total = lineItems.reduce((sum, item) => sum + item.checkout_price, 0);
  const included = new Set(lineItems.flatMap((item) =>
    item.entity_type === "BUNDLE" ? (item as BundleTypeExtended).includes || [] : [item.ksuid],
  ));
  const directTotal = Array.from(included).reduce((sum, id) => sum + getPriceInCents(event.items?.[id], tier), 0);
  const eventHref = `/events/${encodeURIComponent(eventKsuid)}${discountCode ? `?code=${encodeURIComponent(discountCode)}` : ""}`;
  const resetQuery = new URLSearchParams({ items: items.join(","), tier });

  return (
    <div className="w-full">
      <style data-theme-preview-event={theme.previewEventTheme} dangerouslySetInnerHTML={{ __html: theme.cssText }} />
      <div className="min-h-screen" style={{ backgroundColor: "var(--area-page)", color: "var(--area-page-text)" }}>
        <EventHeroBanner event={event} org={org} theme={theme} />
        <main className="mx-auto mt-10 w-full max-w-4xl px-4 pb-16 sm:px-6 lg:px-8">
          <h1 className="text-4xl font-black tracking-tight">Checkout</h1>
          {validSelection ? (
            <EventCheckoutSection
              org={org}
              lineItems={lineItems}
              checkoutTotal={total}
              savings={Math.max(0, directTotal - total)}
              highlightedPassLabel="Tickets"
              discountCode={discountCode}
              discount={discount}
              backHref={eventHref}
              discountResetHref={`/events/${encodeURIComponent(eventKsuid)}/checkout?${resetQuery}`}
            />
          ) : (
            <p className="mt-6">
              Please <Link className="font-semibold underline" href={eventHref}>select your tickets again</Link>.
            </p>
          )}
        </main>
        <EventFooter org={org} theme={theme} />
      </div>
    </div>
  );
}
