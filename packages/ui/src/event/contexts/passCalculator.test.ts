import { describe, expect, it } from "vitest";
import type { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import { findCheapestCombination } from "./passCalculator";
import { isSoldOnItsOwn } from "../lib/eventPricing";

const item = (ksuid: string, primary_price: number, not_purchaseable?: boolean) =>
  ({ ksuid, name: ksuid, primary_price, not_purchaseable }) as ItemType;
const bundle = (ksuid: string, primary_price: number, includes: string[]) =>
  ({ ksuid, name: ksuid, primary_price, includes }) as BundleTypeExtended;

// A full pass with a free masterclass that only comes in the pass.
const party = item("party", 2000);
const masterclass = item("masterclass", 0, true);
const fullPass = bundle("full-pass", 5000, ["party", "masterclass"]);
const canBuyAlone = isSoldOnItsOwn;

describe("findCheapestCombination with bundle-only items", () => {
  it("covers a bundle-only item with its bundle, never on its own at £0", () => {
    const result = findCheapestCombination([party, masterclass], [fullPass], { canBuyAlone });
    expect(result.chosenBundles.map((b) => b.ksuid)).toEqual(["full-pass"]);
    expect(result.chosenItems).toEqual([]);
    expect(result.uncovered).toBeUndefined();
  });

  it("without the rule (an organiser issuing tickets) any item can be bought alone", () => {
    const result = findCheapestCombination([party, masterclass], [fullPass]);
    expect(result.chosenItems.map((i) => i.ksuid).sort()).toEqual(["masterclass", "party"]);
  });

  it("still sells items that are sold on their own singly", () => {
    const result = findCheapestCombination([party], [fullPass], { canBuyAlone });
    expect(result.chosenItems.map((i) => i.ksuid)).toEqual(["party"]);
  });

  it("reports a bundle-only item that no bundle includes", () => {
    const result = findCheapestCombination([party, masterclass], [], { canBuyAlone });
    expect(result.chosenItems.map((i) => i.ksuid)).toEqual(["party"]);
    expect(result.uncovered).toEqual(["masterclass"]);
  });
});

describe("isSoldOnItsOwn", () => {
  it("sells priced items unless they're not purchaseable", () => {
    expect(isSoldOnItsOwn(item("a", 1000))).toBe(true);
    expect(isSoldOnItsOwn(item("a", 1000, true))).toBe(false);
    expect(isSoldOnItsOwn(item("a", 0))).toBe(false);
  });
});

describe("big passes", () => {
  it("handles passes with dozens of items, like a full festival pass", () => {
    const items = Array.from({ length: 40 }, (_, i) => ({ ksuid: `i${i}`, name: `Item ${i}`, not_purchaseable: true }) as ItemType);
    const ids = items.map((item) => item.ksuid);
    const bundles = [
      { ksuid: "full", name: "Full", primary_price: 60500, includes: ids },
      { ksuid: "party", name: "Party", primary_price: 30500, includes: ids.slice(20) },
      { ksuid: "classes", name: "Classes", primary_price: 11500, includes: ids.slice(0, 20) },
    ] as unknown as BundleTypeExtended[];
    const result = findCheapestCombination(items, bundles, { canBuyAlone: () => false });
    expect(result.chosenBundles.map((b) => b.ksuid).sort()).toEqual(["classes", "party"]);
    expect(result.totalCost).toBe(42000);
    expect(result.uncovered).toBeUndefined();
  });
});
