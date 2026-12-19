"use client";

import { useState } from "react";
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
}: {
  event: EventModelType;
  eventKsuid?: string;
  hasTicketItems: boolean;
  salesDisabled?: boolean;
  discountCode?: string;
  discount?: DiscountPreview;
}) {
  const { selected, included, requested, pricingTier } = usePassSelectorState();
  const { toggleBundle, toggleItem, setPricingTier, setSelection } = usePassSelectorActions();
  const cart = useTicketCart();
  const [editingId, setEditingId] = useState<string | null>(null);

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
  const save = (quantity: number) => {
    if (!draft.productIds.length || salesDisabled) return;
    if (editingId && cart.entries.some((entry) => entry.id === editingId)) cart.update(editingId, draft);
    else cart.add(draft, quantity);
    setEditingId(null);
    setSelection([], pricingTier);
  };
  const edit = (id: string) => {
    const entry = cart.entries.find((item) => item.id === id);
    if (!entry) return;
    setEditingId(id);
    setSelection(entry.requestedIds, entry.tier);
    document.getElementById("ticket-options")?.scrollIntoView({ behavior: "smooth" });
  };
  const cancelEdit = () => {
    setEditingId(null);
    setSelection([], pricingTier);
  };
  return hasTicketItems ? (
    <EventCartSummary
      event={event}
      eventKsuid={eventKsuid}
      draft={draft}
      editingId={editingId}
      onSave={save}
      onEdit={edit}
      onCancelEdit={cancelEdit}
      salesDisabled={salesDisabled}
      discountCode={discountCode}
      discount={discount}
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
  /** Tickets can be picked but not bought (the event page was opened with ?preview). */
  salesDisabled?: boolean;
  /** Promotion code from the event URL (?code=), applied in Stripe Checkout. */
  discountCode?: string;
  discount?: DiscountPreview;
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
        />
      </PassSelectorProvider>
    </TicketCartBoundary>
  );
}
