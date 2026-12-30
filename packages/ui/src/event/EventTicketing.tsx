"use client";

import { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import { EventModelType } from "@dance-engine/schemas/events";
import { OrganisationType } from "@dance-engine/schemas/organisation";
import {
  PassSelectorProvider,
  usePassSelectorActions,
  usePassSelectorState,
} from "./contexts/PassSelectorContext";
import EventCartSummary from "./EventCartSummary";
import { TicketCartBoundary, useTicketCart, type TicketSelection } from "./contexts/TicketCartContext";
import type { DiscountPreview } from "./lib/discount";
import EventTicketOptionsSection from "./EventTicketOptionsSection";
import EventTicketingLegacy from "./legacy/EventTicketingLegacy";
import { usesCurrentCheckout } from "@dance-engine/schemas/checkoutVersion";

const getHighlightBundleKsuid = (event: EventModelType) => {
  const metaBundleKsuid = event.meta?.highlight_bundle_ksuid;
  return typeof metaBundleKsuid === "string" ? metaBundleKsuid : undefined;
};

const getAllItems = (event: EventModelType) =>
  Object.values(event.items || {}).filter((item): item is ItemType => Boolean(item));

function EventTicketingContent({
  event,
  eventKsuid,
  hasTicketItems,
  salesDisabled = false,
  discountCode,
  discount,
  tabbed,
  summaryBeside,
}: {
  event: EventModelType;
  eventKsuid?: string;
  hasTicketItems: boolean;
  salesDisabled?: boolean;
  discountCode?: string;
  discount?: DiscountPreview;
  tabbed?: boolean;
  summaryBeside?: boolean;
}) {
  const { selected, included, requested, pricingTier } = usePassSelectorState();
  const { toggleBundle, toggleItem, setPricingTier, setSelection } = usePassSelectorActions();
  const cart = useTicketCart();

  const items = getAllItems(event);
  const highlightBundleKsuid = getHighlightBundleKsuid(event);
  const highlightBundle = (event.bundles || []).find((bundle) => bundle.ksuid === highlightBundleKsuid);
  const orderedBundles = highlightBundle
    ? [highlightBundle, ...(event.bundles || []).filter((bundle) => bundle.ksuid !== highlightBundle.ksuid)]
    : event.bundles || [];

  const selectedBundleIds = new Set(
    orderedBundles.filter((bundle) => selected.includes(bundle.ksuid)).map((bundle) => bundle.ksuid),
  );
  const selectedItemIds = new Set(items.filter((item) => selected.includes(item.ksuid)).map((item) => item.ksuid));
  const includedItemIds = new Set(included.flat());
  const requestedItemIds = new Set(requested);

  const draft: TicketSelection = {
    productIds: [
      ...orderedBundles.filter((bundle) => selectedBundleIds.has(bundle.ksuid)).map((bundle) => bundle.ksuid),
      ...items.filter((item) => selectedItemIds.has(item.ksuid)).map((item) => item.ksuid),
    ],
    requestedIds: requested,
    tier: pricingTier,
  };
  const add = (quantity: number) => {
    if (!draft.productIds.length) return;
    cart.add(draft, quantity);
    setSelection([], pricingTier);
  };
  return hasTicketItems ? (
    <EventCartSummary
      event={event}
      eventKsuid={eventKsuid}
      draft={draft}
      onAdd={add}
      onDiscard={() => setSelection([], pricingTier)}
      salesDisabled={salesDisabled}
      discountCode={discountCode}
      discount={discount}
      besideTickets={summaryBeside}
    >
      {(selectionPanel) => (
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
        onToggleBundle={(bundle: BundleTypeExtended) => toggleBundle(bundle, event.items || {})}
        onToggleItem={toggleItem}
        onTogglePricingTier={() => setPricingTier(pricingTier === "student" ? "standard" : "student")}
        discount={discount}
        selectionPanel={selectionPanel}
        tabbed={tabbed}
        summaryBeside={summaryBeside}
      />
      )}
    </EventCartSummary>
  ) : null;
}

type EventTicketingProps = {
  event: EventModelType;
  eventKsuid?: string;
  org: OrganisationType;
  hasTicketItems: boolean;
  isFutureEvent: boolean;
  /** Tickets can be picked, and added to the cart, but not bought (the event page was opened with ?preview). */
  salesDisabled?: boolean;
  /** Promotion code from the event URL (?code=), applied in Stripe Checkout. */
  discountCode?: string;
  discount?: DiscountPreview;
  /** Show passes and individual tickets one at a time, with buttons to switch, when the event sells both. */
  tabbed?: boolean;
  /** On wide screens, keep the order (selection and cart) in view beside the tickets rather than under them. */
  summaryBeside?: boolean;
};

/** The organisation's checkout: the cart and checkout pages if its checkout_version is current, otherwise the one before. */
export default function EventTicketing(props: EventTicketingProps) {
  return usesCurrentCheckout(props.org) ? <EventTicketingCart {...props} /> : <EventTicketingLegacy {...props} />;
}

function EventTicketingCart({
  event,
  eventKsuid,
  org,
  hasTicketItems,
  salesDisabled = false,
  discountCode,
  discount,
  tabbed,
  summaryBeside,
}: EventTicketingProps) {
  return (
    <TicketCartBoundary>
      <PassSelectorProvider event={event} org={org}>
        <EventTicketingContent
          event={event}
          eventKsuid={eventKsuid || event.ksuid}
          hasTicketItems={hasTicketItems}
          salesDisabled={salesDisabled}
          discountCode={discountCode}
          discount={discount}
          tabbed={tabbed}
          summaryBeside={summaryBeside}
        />
      </PassSelectorProvider>
    </TicketCartBoundary>
  );
}
