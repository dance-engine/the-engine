import type { ItemType } from "@dance-engine/schemas/bundle";
import {
  formatPounds,
  getPriceInCents,
  isSoldOnItsOwn,
  type PriceTier,
} from "./eventPricing";

/** What a pricing grid (PricingCardGrid or PricingDotGrid) needs to draw and pick its items. */
export type CellState = {
  selectedItemIds: Set<string>;
  includedItemIds: Set<string>;
  /** Items in the pass being looked at (hovered or focused), outlined so people can see what it covers. */
  previewItemIds: Set<string>;
  /** The cheapest pass price (pennies) for each item that's in a pass. */
  cheapestPassFor: Map<string, number>;
  pricingTier: PriceTier;
  /** Items the customer asked for: picked, or in a pass they ticked. */
  requestedItemIds: Set<string>;
};

/**
 * Where an item stands. Requested: asked for (picked, or in a pass they ticked); clicking unticks it.
 * Included: only here because a chosen pass has it; clicking asks for it, which costs nothing more.
 */
export function itemCellState(
  item: ItemType,
  state: CellState,
  {
    showValue = false,
  }: {
    /**
     * Label a priced item that's only sold in a pass with what it's worth ("£45 value") rather than its
     * cheapest pass. PricingCardGrid does, as it's only used when some items in the table are sold on their
     * own, so the value sits beside real prices; PricingDotGrid (everything in a pass) doesn't.
     */
    showValue?: boolean;
  } = {},
) {
  const isRequested =
    state.requestedItemIds.has(item.ksuid) ||
    state.selectedItemIds.has(item.ksuid);
  const isIncluded = !isRequested && state.includedItemIds.has(item.ksuid);
  const isPreviewed = state.previewItemIds.has(item.ksuid);
  const soldOut = item.status !== "live";
  const passOnly = !isSoldOnItsOwn(item);
  const passPrice = state.cheapestPassFor.get(item.ksuid);
  // Not sold on its own, but given a price (e.g. a party only in passes, priced to show what it's worth).
  const value =
    passOnly && item.not_purchaseable
      ? getPriceInCents(item, state.pricingTier)
      : 0;
  const showsValue = showValue && value > 0;
  // Anything requested or included can be clicked; otherwise only what's on sale, alone or in a pass.
  const canToggle =
    isRequested ||
    isIncluded ||
    (!soldOut && (!passOnly || passPrice !== undefined));

  const status = isRequested
    ? "✓ Selected"
    : isIncluded
      ? "Comes with your pass"
      : soldOut
        ? "Sold out"
        : passOnly
          ? passPrice !== undefined
            ? showsValue
              ? `${formatPounds(value)} value`
              : `Pass from ${formatPounds(passPrice)}`
            : "Not on sale"
          : formatPounds(getPriceInCents(item, state.pricingTier));

  // What clicking does, shown under the description.
  const hint = isRequested
    ? "Untick to leave it out; the best option for the rest is chosen."
    : isIncluded
      ? "Your pass already has this. Tick it to keep it if you change passes."
      : passOnly && canToggle
        ? showsValue
          ? "Picking it adds the cheapest pass that has it."
          : "Only sold in a pass: picking it adds the cheapest pass that has it."
        : undefined;
  // At the foot of the hover info whenever the item is labelled with its value, so a price isn't taken
  // for something you can buy.
  const note = showsValue
    ? "Can't be bought on its own: it comes in a pass."
    : undefined;

  return {
    isRequested,
    isIncluded,
    isPreviewed,
    soldOut,
    passOnly,
    canToggle,
    status,
    hint,
    note,
  };
}
