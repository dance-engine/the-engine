import { describe, expect, it, vi } from "vitest";
import type { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import type { EventModelType } from "@dance-engine/schemas/events";
import { initialSelection, passSelectorReducer } from "./PassSelectorContext";

vi.spyOn(console, "log").mockImplementation(() => {});

const item = (ksuid: string, primary_price: number, extra: Partial<ItemType> = {}) =>
  ({ ksuid, name: ksuid, status: "live", primary_price, ...extra }) as ItemType;

const party = item("party", 2000, { column: "saturday", row: "party" });
const masterclass = item("masterclass", 0, { not_purchaseable: true, column: "saturday", row: "workshops" });
const fullPass = { ksuid: "full-pass", name: "Full pass", primary_price: 5000, includes: ["party", "masterclass"] } as BundleTypeExtended;
const items = { party, masterclass };
const event = { name: "Weekender", items, bundles: [fullPass] } as unknown as EventModelType;
const start = { ...initialSelection, event };

describe("ticking a pass", () => {
  it("includes its bundle-only items along with the rest", () => {
    const state = passSelectorReducer(start, { type: "toggleBundle", bundle: fullPass, items });
    expect(state.selected).toEqual(["full-pass"]);
    expect(state.included.flat().sort()).toEqual(["masterclass", "party"]);
  });

  it("unticking it clears them again", () => {
    const ticked = passSelectorReducer(start, { type: "toggleBundle", bundle: fullPass, items });
    const unticked = passSelectorReducer(ticked, { type: "toggleBundle", bundle: fullPass, items });
    expect(unticked.selected).toEqual([]);
    expect(unticked.included.flat()).toEqual([]);
  });

});


describe("ticking a pass with a cheaper way to get its items", () => {
  const ids = ["w1", "w2", "p1", "p2", "island"];
  const items = Object.fromEntries(ids.map((k) => [k, item(k, 0, { not_purchaseable: true })]));
  const full = { ksuid: "full", name: "Full", primary_price: 60500, includes: ["w1", "w2", "p1", "p2"] } as BundleTypeExtended;
  const premium = { ksuid: "premium", name: "Premium", primary_price: 47500, includes: ["w2", "p1", "p2", "island"] } as BundleTypeExtended;
  const addOn = { ksuid: "add-on", name: "Add-on", primary_price: 11500, includes: ["w1"] } as BundleTypeExtended;
  const event = { name: "Festival", items, bundles: [full, premium, addOn] } as unknown as EventModelType;

  it("adds its items to the selection, then chooses the cheapest passes that cover them", () => {
    const state = passSelectorReducer({ ...initialSelection, event }, { type: "toggleBundle", bundle: full, items });
    expect([...state.selected].sort()).toEqual(["add-on", "premium"]);
    // Everything the full pass has is covered, so its card shows as contained in the passes chosen.
    const covered = new Set(state.included.flat());
    expect(full.includes.every((k) => covered.has(k))).toBe(true);
  });
});

describe("picking an item only sold in a pass", () => {
  const island = item("island", 0, { not_purchaseable: true });
  const party = item("party", 0, { not_purchaseable: true });
  const big = { ksuid: "big", name: "Big", primary_price: 47500, includes: ["island", "party"] } as BundleTypeExtended;
  const small = { ksuid: "small", name: "Small", primary_price: 30500, includes: ["island"] } as BundleTypeExtended;
  const items = { island, party };
  const event = { name: "Festival", items, bundles: [big, small] } as unknown as EventModelType;

  it("chooses the cheapest pass that has it", () => {
    const state = passSelectorReducer({ ...initialSelection, event }, { type: "toggleItem", item: island });
    expect(state.selected).toEqual(["small"]);
    expect(state.included.flat()).toContain("island");
  });

  it("moves up to a pass that covers everything picked", () => {
    let state = passSelectorReducer({ ...initialSelection, event }, { type: "toggleItem", item: island });
    state = passSelectorReducer(state, { type: "toggleItem", item: party });
    expect(state.selected).toEqual(["big"]);
  });
});

describe("unticking an item a pass covers", () => {
  const sat = item("sat", 0, { not_purchaseable: true });
  const sun = item("sun", 0, { not_purchaseable: true });
  const solo = item("solo", 2500);
  const weekend = { ksuid: "weekend", name: "Weekend", primary_price: 9000, includes: ["sat", "sun", "solo"] } as BundleTypeExtended;
  const saturday = { ksuid: "saturday", name: "Saturday", primary_price: 5000, includes: ["sat"] } as BundleTypeExtended;
  const items = { sat, sun, solo };
  const event = { name: "Weekender", items, bundles: [weekend, saturday] } as unknown as EventModelType;
  const ticked = () => passSelectorReducer({ ...initialSelection, event }, { type: "toggleBundle", bundle: weekend, items });

  it("chooses the best passes for what's left", () => {
    let state = ticked();
    state = passSelectorReducer(state, { type: "removeItem", id: "sun" });
    // Saturday pass (£50) and the solo item (£25) beat the weekend pass (£90).
    expect([...state.selected].sort()).toEqual(["saturday", "solo"]);
    expect(state.included.flat()).not.toContain("sun");
  });

  it("clears everything when the last item goes", () => {
    let state = ticked();
    for (const id of ["sun", "sat", "solo"]) state = passSelectorReducer(state, { type: "removeItem", id });
    expect(state.selected).toEqual([]);
    expect(state.included.flat()).toEqual([]);
  });

  it("ignores items that aren't selected", () => {
    const state = ticked();
    expect(passSelectorReducer(state, { type: "removeItem", id: "nope" })).toBe(state);
  });
});

describe("requested and included items", () => {
  const ids = ["w1", "w2", "p1", "island"];
  const items = Object.fromEntries(ids.map((k) => [k, item(k, 0, { not_purchaseable: true })]));
  const full = { ksuid: "full", name: "Full", primary_price: 44000, includes: ["w1", "w2", "p1"] } as BundleTypeExtended;
  const premium = { ksuid: "premium", name: "Premium", primary_price: 40000, includes: ["w1", "w2", "p1", "island"] } as BundleTypeExtended;
  const party = { ksuid: "party", name: "Party", primary_price: 20000, includes: ["p1"] } as BundleTypeExtended;
  const event = { name: "Festival", items, bundles: [full, premium, party] } as unknown as EventModelType;
  const tickFull = () => passSelectorReducer({ ...initialSelection, event }, { type: "toggleBundle", bundle: full, items });

  it("asks for a pass's items; extras the cheapest pass brings are only included", () => {
    const state = tickFull();
    expect(state.selected).toEqual(["premium"]);
    expect([...state.requested].sort()).toEqual(["p1", "w1", "w2"]);
    expect(state.included.flat()).toContain("island");
  });

  it("works out the best option again from what's still requested when one is unticked", () => {
    let state = tickFull();
    for (const id of ["w1", "w2"]) state = passSelectorReducer(state, { type: "toggleItem", item: items[id]! });
    // Only the party is still wanted: the island isn't, so the party pass is enough.
    expect(state.selected).toEqual(["party"]);
    expect(state.requested).toEqual(["p1"]);
  });

  it("ticking an included item asks for it without changing the price", () => {
    const before = tickFull();
    const after = passSelectorReducer(before, { type: "toggleItem", item: items.island! });
    expect(after.requested).toContain("island");
    expect(after.selected).toEqual(before.selected);
  });
});

describe("a pass that includes one of the organisation's own items", () => {
  // A t-shirt from Items, priced at £15 when bought in the shop: it's in organisation_items, not the event's items.
  const tshirt = item("tshirt", 1500);
  const withShirt = { ksuid: "with-shirt", name: "Pass + t-shirt", primary_price: 6000, includes: ["party", "tshirt"] } as BundleTypeExtended;
  const event = {
    name: "Weekender", items: { party }, organisation_items: { tshirt }, bundles: [withShirt],
  } as unknown as EventModelType;

  it("keeps it in the pass, priced at the item's own price", () => {
    const state = passSelectorReducer({ ...initialSelection, event }, { type: "toggleBundle", bundle: withShirt, items: { party } });
    expect(state.selected).toEqual(["with-shirt"]);
    expect(state.included).toEqual([["party", "tshirt"]]);
    expect(state.includedPrices).toEqual([[2000, 1500]]);
  });

  it("isn't sold on its own at the event, even though it has a price", () => {
    // Only the pass can provide it: the event's checkout can't sell an organisation item alone yet.
    const state = passSelectorReducer({ ...initialSelection, event }, { type: "addItem", id: "tshirt" });
    expect(state.selected).toEqual(["with-shirt"]);
  });
});
