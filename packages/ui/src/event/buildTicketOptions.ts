import { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import { EventModelType } from "@dance-engine/schemas/events";
import {
  formatPounds,
  getPriceInCents,
  getPriceName,
  hasStudentPricing,
  isPassOnlyPricingTable,
  isSoldOnItsOwn,
  PriceTier,
} from "./lib/eventPricing";
import { itemCellState } from "./lib/itemCellState";
import { isPricingTableShown } from "../pricingTable/pricingTable";
import { getCardDiscount, type DiscountPreview } from "./lib/discount";

export function buildTicketOptions({
  event,
  orderedBundles,
  items,
  highlightBundleKsuid,
  selectedBundleIds,
  selectedItemIds,
  includedItemIds,
  pricingTier,
  onToggleBundle,
  onToggleItem,
  requestedItemIds,
  onTogglePricingTier,
  discount,
  previewBundleKsuid,
}: {
  event: EventModelType;
  orderedBundles: BundleTypeExtended[];
  items: ItemType[];
  highlightBundleKsuid?: string;
  selectedBundleIds: Set<string>;
  selectedItemIds: Set<string>;
  includedItemIds: Set<string>;
  pricingTier: PriceTier;
  onToggleBundle: (bundle: BundleTypeExtended) => void;
  onToggleItem: (item: ItemType) => void;
  /** Items the customer asked for (picked, or in a pass they ticked), as opposed to ones a pass brings along. */
  requestedItemIds?: Set<string>;
  onTogglePricingTier: () => void;
  /** ?code= discount, shown on the cards it applies to. */
  discount?: DiscountPreview;
  previewBundleKsuid: string | null;
}) {
  /**
   * `fullValue` is what the card would cost without any saving: for a bundle,
   * its items bought separately. It's shown struck through whenever the bundle
   * saving and/or the code bring the price below it.
   */
  const priceProps = (
    entity: ItemType | BundleTypeExtended,
    fullValue?: number,
  ) => {
    const basePrice = getPriceInCents(entity, pricingTier);
    const cardDiscount = getCardDiscount(discount, entity, basePrice);
    const finalPrice = cardDiscount?.discountedPrice ?? basePrice;
    const crossedOut = Math.max(fullValue || 0, basePrice);
    return {
      price: formatPounds(finalPrice),
      originalPrice:
        crossedOut > finalPrice ? formatPounds(crossedOut) : undefined,
      discountLabel: cardDiscount?.label,
    };
  };
  // Bundle-only items are named on their bundles' cards, but can't be picked on their own.
  const singleItems = items.filter((item) => isSoldOnItsOwn(item));
  // With a pricing table switched on, items are laid out in it rather than listed.
  const pricingTable = isPricingTableShown(event.pricing_table)
    ? event.pricing_table
    : null;
  // When nothing in the table can be bought on its own, the passes go on the left (on wide screens) and a
  // dot grid of what they cover on the right, kept in view so pointing at a pass outlines its dots.
  const passOnly = isPassOnlyPricingTable(pricingTable, items);
  // Beside the dot grid, passes run from the dearest down (by the price shown); a highlighted pass stays first.
  const bundleCards = passOnly
    ? [...orderedBundles].sort(
        (a, b) =>
          Number(b.ksuid === highlightBundleKsuid) -
            Number(a.ksuid === highlightBundleKsuid) ||
          getPriceInCents(b, pricingTier) - getPriceInCents(a, pricingTier),
      )
    : orderedBundles;
  const hasBundleCards = orderedBundles.length > 0;
  const bundleFallbackAsCards =
    !hasBundleCards && singleItems.length > 0 && !pricingTable;
  // The cheapest pass price for each item: items only sold in a pass can be picked in the table, and
  // the cheapest pass that has them is chosen.
  const cheapestPassFor = new Map<string, number>();
  for (const bundle of orderedBundles) {
    const price = getPriceInCents(bundle, pricingTier);
    for (const itemKsuid of bundle.includes || []) {
      const current = cheapestPassFor.get(itemKsuid);
      if (current === undefined || price < current)
        cheapestPassFor.set(itemKsuid, price);
    }
  }
  const previewItemIds = new Set(
    orderedBundles.find((bundle) => bundle.ksuid === previewBundleKsuid)
      ?.includes ?? [],
  );

  const showStudentToggle = [...orderedBundles, ...items].some(
    hasStudentPricing,
  );
  const singles = singleItems.map((item) => {
    const selected = selectedItemIds.has(item.ksuid);
    const included = !bundleFallbackAsCards && includedItemIds.has(item.ksuid);
    const disabled = bundleFallbackAsCards
      ? item.status !== "live"
      : included && !selected;
    return {
      id: item.ksuid,
      title: item.name,
      description: item.description,
      ...priceProps(item),
      priceName: getPriceName(item, pricingTier),
      selected,
      included,
      disabled,
      actionLabel: selected
        ? "Selected"
        : bundleFallbackAsCards
          ? "Select"
          : "Add item",
      onClick: () => {
        if (!disabled) onToggleItem(item);
      },
    };
  });
  const passes = bundleCards.map((bundle) => {
    const includedNames = bundle.includes
      .map((itemKsuid) => event.items?.[itemKsuid]?.name)
      .filter((name): name is string => Boolean(name));
    const isSelected = selectedBundleIds.has(bundle.ksuid);
    // Everything in it is already in the passes chosen, so it adds nothing.
    const isContained =
      !isSelected &&
      bundle.includes.length > 0 &&
      bundle.includes.every((itemKsuid) => includedItemIds.has(itemKsuid));
    const individualValue = bundle.includes.reduce(
      (sum, itemKsuid) =>
        sum + getPriceInCents(event.items?.[itemKsuid], pricingTier),
      0,
    );
    const bundleSavings = Math.max(
      0,
      individualValue - getPriceInCents(bundle, pricingTier),
    );

    return {
      id: bundle.ksuid,
      title: bundle.name,
      description: bundle.description,
      includes: includedNames,
      ...priceProps(bundle, individualValue),
      priceName: getPriceName(bundle, pricingTier),
      saving: bundleSavings > 0 ? formatPounds(bundleSavings) : undefined,
      savingsLabel:
        bundleSavings > 0
          ? `Bundle saves\n${formatPounds(bundleSavings)}`
          : undefined,
      selected: isSelected,
      included: isContained,
      includedLabel: "Contained in your pass",
      highlighted: bundle.ksuid === highlightBundleKsuid,
      actionLabel: isSelected ? "Selected" : "Add bundle",
      onClick: () => {
        if (!isContained) onToggleBundle(bundle);
      },
    };
  });
  const grid = pricingTable
    ? {
        table: pricingTable,
        items: items.map((item) => {
          const state = itemCellState(
            item,
            {
              selectedItemIds,
              includedItemIds,
              previewItemIds,
              cheapestPassFor,
              pricingTier,
              requestedItemIds: requestedItemIds ?? selectedItemIds,
            },
            { showValue: !passOnly },
          );
          const { ksuid, name, description, row, column } = item;
          return {
            ksuid,
            name,
            description,
            row,
            column,
            ...state,
            onClick: () => {
              if (state.canToggle) onToggleItem(item);
            },
          };
        }),
      }
    : null;
  return {
    passes,
    singles,
    grid,
    passOnly,
    bundleFallbackAsCards,
    hasBundleCards,
    highlightBundleKsuid,
    tier: showStudentToggle ? { pricingTier, onTogglePricingTier } : null,
  };
}

export type TicketOptions = ReturnType<typeof buildTicketOptions>;
export type PricingGridProps = NonNullable<TicketOptions["grid"]>;
export type GridItem = PricingGridProps["items"][number];
