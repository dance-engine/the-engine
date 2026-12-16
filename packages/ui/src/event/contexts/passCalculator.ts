import { ItemType, BundleTypeExtended } from "@dance-engine/schemas/bundle";
export type CheapestResult = {
  totalCost: number;
  chosenBundles: BundleTypeExtended[];
  chosenItems: { ksuid: string; primary_price: number }[];
  /** Requested items no bundle covers and that can't be bought alone. */
  uncovered?: string[];
  debug?:
    | string
    | number
    | Record<string, string | number | number[] | string[]>;
};
export type CombinationOptions = {
  /**
   * Whether an item may be bought on its own. Items it refuses (bundle-only items) are only
   * covered by bundles. Defaults to allowing every item, as for an organiser issuing tickets.
   */
  canBuyAlone?: (item: ItemType) => boolean;
};

const anyItem = () => true;

/**
 * Above this many bundles that touch the request, trying every combination of them gets slow
 * (2^n), so a greedy choice is used instead. Events have a handful of passes.
 */
const MAX_EXACT_BUNDLES = 16;

/**
 * Find the cheapest combination of bundles and single items to cover the requested items.
 * items: the *requested* items (each must include primary_price)
 * bundles: available bundles (includes can overlap; items not requested are ignored)
 *
 * Tries every combination of the bundles that include a requested item, buying whatever they leave
 * uncovered singly (where that's allowed). That's exact, and its cost grows with the number of
 * bundles rather than items, so passes with dozens of items are fine. Requested items that no bundle
 * includes and that can't be bought alone are reported as uncovered.
 */
export function findCheapestCombination(
  items: ItemType[],
  bundles: BundleTypeExtended[],
  { canBuyAlone = anyItem }: CombinationOptions = {},
): CheapestResult {
  const requested = [...new Map(items.map((item) => [item.ksuid, item])).values()];
  if (requested.length === 0) {
    return { totalCost: 0, chosenBundles: [], chosenItems: [], debug: "items empty" };
  }

  const indexByItem = new Map(requested.map((item, i) => [item.ksuid, i]));
  // The requested items each bundle covers; bundles that cover none of them are no use.
  const candidates = bundles
    .map((bundle) => ({
      bundle,
      covers: (bundle.includes || [])
        .map((ksuid) => indexByItem.get(ksuid))
        .filter((i): i is number => i !== undefined),
    }))
    .filter((candidate) => candidate.covers.length > 0);

  // Items nothing can provide: no bundle includes them and they can't be bought alone.
  const inSomeBundle = new Set(candidates.flatMap((candidate) => candidate.covers));
  const uncovered = requested.filter((item, i) => !inSomeBundle.has(i) && !canBuyAlone(item));
  const uncoveredIds = uncovered.length ? { uncovered: uncovered.map((item) => item.ksuid) } : {};
  const isUncovered = new Set(uncovered.map((item) => indexByItem.get(item.ksuid)));

  if (candidates.length > MAX_EXACT_BUNDLES) {
    return { ...greedy(requested, candidates, canBuyAlone, isUncovered), ...uncoveredIds };
  }

  const price = (item: ItemType) => item.primary_price ?? 0;
  const buyableAlone = requested.map((item) => canBuyAlone(item));

  let best: { cost: number; mask: number; singles: number[]; purchases: number } | null = null;
  const combinations = 1 << candidates.length;
  for (let mask = 0; mask < combinations; mask++) {
    const covered = new Array<boolean>(requested.length).fill(false);
    let cost = 0;
    let bundleCount = 0;
    candidates.forEach((candidate, b) => {
      if (!(mask & (1 << b))) return;
      cost += candidate.bundle.primary_price ?? 0;
      bundleCount += 1;
      candidate.covers.forEach((i) => (covered[i] = true));
    });
    if (best && cost > best.cost) continue;

    const singles: number[] = [];
    let feasible = true;
    for (let i = 0; i < requested.length; i++) {
      if (covered[i] || isUncovered.has(i)) continue;
      if (!buyableAlone[i]) {
        feasible = false;
        break;
      }
      singles.push(i);
      cost += price(requested[i]!);
    }
    if (!feasible) continue;

    // Cheapest wins; at the same price, fewer things to buy.
    const purchases = bundleCount + singles.length;
    if (!best || cost < best.cost || (cost === best.cost && purchases < best.purchases)) {
      best = { cost, mask, singles, purchases };
    }
  }

  // Every item is either coverable by some bundle, buyable alone or set aside as uncovered,
  // so taking every candidate bundle is always feasible: best is always found.
  const chosen = best ?? { cost: 0, mask: 0, singles: [], purchases: 0 };
  return {
    totalCost: chosen.cost,
    chosenBundles: candidates.filter((_, b) => chosen.mask & (1 << b)).map((candidate) => candidate.bundle),
    chosenItems: chosen.singles.map((i) => ({ ksuid: requested[i]!.ksuid, primary_price: price(requested[i]!) })),
    ...uncoveredIds,
  };
}

/** For very many bundles: repeatedly take whatever covers the remaining items most cheaply per item. */
function greedy(
  requested: ItemType[],
  candidates: { bundle: BundleTypeExtended; covers: number[] }[],
  canBuyAlone: (item: ItemType) => boolean,
  isUncovered: Set<number | undefined>,
): CheapestResult {
  const remaining = new Set(requested.map((_, i) => i).filter((i) => !isUncovered.has(i)));
  const chosenBundles: BundleTypeExtended[] = [];
  const chosenItems: { ksuid: string; primary_price: number }[] = [];
  let totalCost = 0;

  while (remaining.size > 0) {
    let bestBundle: { candidate: (typeof candidates)[number]; newly: number[]; perItem: number } | null = null;
    for (const candidate of candidates) {
      const newly = candidate.covers.filter((i) => remaining.has(i));
      if (!newly.length) continue;
      const perItem = (candidate.bundle.primary_price ?? 0) / newly.length;
      if (!bestBundle || perItem < bestBundle.perItem) bestBundle = { candidate, newly, perItem };
    }
    let bestItem: number | null = null;
    for (const i of remaining) {
      const item = requested[i]!;
      if (canBuyAlone(item) && (bestItem === null || (item.primary_price ?? 0) < (requested[bestItem]!.primary_price ?? 0))) {
        bestItem = i;
      }
    }

    if (bestBundle && (bestItem === null || bestBundle.perItem <= (requested[bestItem]!.primary_price ?? 0))) {
      chosenBundles.push(bestBundle.candidate.bundle);
      totalCost += bestBundle.candidate.bundle.primary_price ?? 0;
      bestBundle.newly.forEach((i) => remaining.delete(i));
    } else if (bestItem !== null) {
      const item = requested[bestItem]!;
      chosenItems.push({ ksuid: item.ksuid, primary_price: item.primary_price ?? 0 });
      totalCost += item.primary_price ?? 0;
      remaining.delete(bestItem);
    } else {
      break;
    }
  }

  return { totalCost, chosenBundles, chosenItems };
}
