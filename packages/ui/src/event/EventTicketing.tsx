"use client";

import { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import { EventModelType } from "@dance-engine/schemas/events";
import { OrganisationType } from "@dance-engine/schemas/organisation";
import {
  PassSelectorProvider,
  usePassSelectorActions,
  usePassSelectorState,
} from "./contexts/PassSelectorContext";
import {
  getPriceInCents,
  getPriceName,
  getStripePriceId,
  PriceTier,
} from "./lib/eventPricing";
import EventCheckoutSection from "./EventCheckoutSection";
import type { DiscountPreview } from "./lib/discount";
import { useState } from "react";
import { buildTicketOptions } from "./buildTicketOptions";
import { defaultEventTheme } from "./themes/default";
import type { EventThemeComponents } from "./themes";

import type { CheckoutLineItem } from "./lib/orderSummary";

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

type Props = {
  event: EventModelType;
  org: OrganisationType;
  hasTicketItems: boolean;
  salesDisabled?: boolean;
  discountCode?: string;
  discount?: DiscountPreview;
  components?: EventThemeComponents;
};

function useEventTicketing(event: EventModelType, discount?: DiscountPreview) {
  const [previewBundleKsuid, setPreview] = useState<string | null>(null);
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

  const options = buildTicketOptions({
    event,
    orderedBundles,
    items,
    highlightBundleKsuid,
    selectedBundleIds,
    selectedItemIds,
    includedItemIds,
    requestedItemIds,
    pricingTier,
    previewBundleKsuid,
    onToggleBundle: (bundle) => toggleBundle(bundle, event.items || {}),
    onToggleItem: toggleItem,
    onTogglePricingTier: () =>
      setPricingTier(pricingTier === "student" ? "standard" : "student"),
    discount,
  });
  return {
    options,
    setPreview,
    order: { lineItems, checkoutTotal, savings, highlightedPassLabel },
  };
}

function EventTicketingContent({
  event,
  org,
  components = defaultEventTheme,
  salesDisabled,
  discountCode,
  discount,
}: Props) {
  const { options, setPreview, order } = useEventTicketing(event, discount);
  const {
    TicketingLayout,
    TicketCard,
    PricingTierSelector,
    OrderSummary,
    PricingDotGrid,
    PricingCardGrid,
  } = components;
  const {
    grid,
    passOnly,
    tier,
    passes,
    singles,
    hasBundleCards,
    bundleFallbackAsCards,
    highlightBundleKsuid,
  } = options;
  const Grid = passOnly ? PricingDotGrid : PricingCardGrid;
  return (
    <TicketingLayout
      {...{
        passOnly,
        hasBundleCards,
        bundleFallbackAsCards,
        highlightBundleKsuid,
      }}
      tier={tier && <PricingTierSelector {...tier} />}
      passes={passes.map(({ id, saving, ...props }) => ({
        id,
        saving,
        highlighted: props.highlighted,
        card: <TicketCard {...props} />,
        preview: (active) => setPreview(active ? id : null),
      }))}
      singles={singles.map(({ id, ...props }) => (
        <TicketCard key={id} {...props} />
      ))}
      pricingTable={grid && <Grid {...grid} />}
      checkout={
        <EventCheckoutSection
          {...order}
          {...{ OrderSummary, org, salesDisabled, discountCode, discount }}
          compact={passOnly}
        />
      }
    />
  );
}

export default function EventTicketing(props: Props) {
  if (!props.hasTicketItems) return null;
  return (
    <PassSelectorProvider event={props.event} org={props.org}>
      <EventTicketingContent {...props} />
    </PassSelectorProvider>
  );
}
