"use client";

// The checkout from before checkout_version 2026-12-18: main's EventTicketing, unchanged except for its imports and the options section's checkout slot, now named selectionPanel, and the tabbed and summaryBeside options.
// Shown to organisations whose checkout_version isn't CHECKOUT_VERSION (see EventTicketing). Delete with
// legacy_checkout.py once every organisation is on 2026-12-18.

import { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import { EventModelType } from "@dance-engine/schemas/events";
import { OrganisationType } from "@dance-engine/schemas/organisation";
import {
  PassSelectorProvider,
  usePassSelectorActions,
  usePassSelectorState,
} from "../contexts/PassSelectorContext";
import {
  getPriceInCents,
  getPriceName,
  getStripePriceId,
  isPassOnlyPricingTable,
  PriceTier,
} from "../lib/eventPricing";
import EventCheckoutSection from "./EventCheckoutSectionLegacy";
import type { DiscountPreview } from "../lib/discount";
import EventTicketOptionsSection from "../EventTicketOptionsSection";

type CheckoutLineItem = (ItemType | BundleTypeExtended) & {
  checkout_price?: number;
  checkout_price_id?: string;
  checkout_price_name?: string;
};

const getHighlightBundleKsuid = (event: EventModelType) => {
  const metaBundleKsuid = event.meta?.highlight_bundle_ksuid;
  return typeof metaBundleKsuid === "string" ? metaBundleKsuid : undefined;
};

const getAllItems = (event: EventModelType) =>
  Object.values(event.items || {}).filter((item): item is ItemType =>
    Boolean(item),
  );

const buildCheckoutItem = <T extends ItemType | BundleTypeExtended>(
  item: T,
  pricingTier: PriceTier,
): T & CheckoutLineItem => ({
  ...item,
  checkout_price: getPriceInCents(item, pricingTier),
  checkout_price_id: getStripePriceId(item, pricingTier),
  checkout_price_name: getPriceName(item, pricingTier),
});

function EventTicketingContent({
  event,
  org,
  hasTicketItems,
  isFutureEvent,
  salesDisabled = false,
  discountCode,
  discount,
  tabbed,
  summaryBeside,
}: {
  event: EventModelType;
  org: OrganisationType;
  hasTicketItems: boolean;
  isFutureEvent: boolean;
  salesDisabled?: boolean;
  discountCode?: string;
  discount?: DiscountPreview;
  tabbed?: boolean;
  summaryBeside?: boolean;
}) {
  const { selected, included, requested, pricingTier } = usePassSelectorState();
  const { toggleBundle, toggleItem, setPricingTier } = usePassSelectorActions();

  const items = getAllItems(event);
  const highlightBundleKsuid = getHighlightBundleKsuid(event);
  const highlightBundle = (event.bundles || []).find(
    (bundle) => bundle.ksuid === highlightBundleKsuid,
  );
  const orderedBundles = highlightBundle
    ? [
        highlightBundle,
        ...(event.bundles || []).filter(
          (bundle) => bundle.ksuid !== highlightBundle.ksuid,
        ),
      ]
    : event.bundles || [];

  const selectedBundleIds = new Set(
    orderedBundles
      .filter((bundle) => selected.includes(bundle.ksuid))
      .map((bundle) => bundle.ksuid),
  );
  const selectedItemIds = new Set(
    items
      .filter((item) => selected.includes(item.ksuid))
      .map((item) => item.ksuid),
  );
  const includedItemIds = new Set(included.flat());
  const requestedItemIds = new Set(requested);

  const lineItems = [
    ...orderedBundles
      .filter((bundle) => selectedBundleIds.has(bundle.ksuid))
      .map((bundle) => buildCheckoutItem(bundle, pricingTier)),
    ...items
      .filter((item) => selectedItemIds.has(item.ksuid))
      .map((item) => buildCheckoutItem(item, pricingTier)),
  ];

  const requestedItems = Array.from(
    new Map(
      [
        ...items.filter((item) => selectedItemIds.has(item.ksuid)),
        ...included.flatMap(
          (group) =>
            group
              .map((itemKsuid) => event.items?.[itemKsuid])
              .filter(Boolean) as ItemType[],
        ),
      ].map((item) => [item.ksuid, item]),
    ).values(),
  );

  const checkoutTotal = lineItems.reduce(
    (sum, item) => sum + (item.checkout_price || 0),
    0,
  );
  const directPriceTotal = requestedItems.reduce(
    (sum, item) => sum + getPriceInCents(item, pricingTier),
    0,
  );
  const savings = Math.max(0, directPriceTotal - checkoutTotal);
  const highlightedPassLabel = highlightBundle?.name || "Tickets";

  const checkout = (compact: boolean) => (
    <EventCheckoutSection
      org={org}
      lineItems={lineItems}
      checkoutTotal={checkoutTotal}
      savings={savings}
      highlightedPassLabel={highlightedPassLabel}
      salesDisabled={salesDisabled}
      discountCode={discountCode}
      discount={discount}
      compact={compact}
    />
  );
  // Pass-only events show the order summary under the dot grid, beside the passes.
  const inOptions = summaryBeside || isPassOnlyPricingTable(event.pricing_table, items);

  return hasTicketItems ? (
    <div className="space-y-8">
      <EventTicketOptionsSection
        event={event}
        orderedBundles={orderedBundles}
        items={items}
        highlightBundleKsuid={highlightBundleKsuid}
        selectedBundleIds={selectedBundleIds}
        selectedItemIds={selectedItemIds}
        includedItemIds={includedItemIds}
        requestedItemIds={requestedItemIds}
        pricingTier={pricingTier}
        onToggleBundle={(bundle: BundleTypeExtended) =>
          toggleBundle(bundle, event.items || {})
        }
        onToggleItem={toggleItem}
        onTogglePricingTier={() =>
          setPricingTier(pricingTier === "student" ? "standard" : "student")
        }
        discount={discount}
        selectionPanel={inOptions ? checkout(true) : undefined}
        tabbed={tabbed}
        summaryBeside={summaryBeside}
      />

      {inOptions ? null : checkout(false)}
    </div>
  ) : null
}

export default function EventTicketingLegacy({
  event,
  org,
  hasTicketItems,
  isFutureEvent,
  salesDisabled = false,
  discountCode,
  discount,
  tabbed,
  summaryBeside,
}: {
  event: EventModelType;
  org: OrganisationType;
  hasTicketItems: boolean;
  isFutureEvent: boolean;
  /** Tickets can be picked but not bought (the event page was opened with ?preview). */
  salesDisabled?: boolean;
  /** Promotion code from the event URL (?code=), applied in Stripe Checkout. */
  discountCode?: string;
  discount?: DiscountPreview;
  tabbed?: boolean;
  summaryBeside?: boolean;
}) {
  return (
    <PassSelectorProvider event={event} org={org}>
      <EventTicketingContent
        event={event}
        org={org}
        hasTicketItems={hasTicketItems}
        isFutureEvent={isFutureEvent}
        salesDisabled={salesDisabled}
        discountCode={discountCode}
        discount={discount}
        tabbed={tabbed}
        summaryBeside={summaryBeside}
      />
    </PassSelectorProvider>
  );
}
