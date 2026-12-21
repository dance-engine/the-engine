import { expect, it, vi } from "vitest";
import type { BundleTypeExtended } from "@dance-engine/schemas/bundle";
import type { EventModelType } from "@dance-engine/schemas/events";
import { buildTicketOptions } from "../buildTicketOptions";
import { buildSummary } from "../lib/orderSummary";
import { eventThemesForOrg, resolveEventThemeName } from "./names";

const item = {
  ksuid: "class",
  name: "Class",
  status: "live",
  primary_price: 1000,
  primary_price_name: "Standard",
  parent_event_ksuid: "e1",
  entity_type: "ITEM",
  description: "Class",
  secondary_price_name: "Student",
  secondary_price: 800,
  column: "sat",
  row: "classes",
};
const demo: EventModelType = {
  items: { class: item },
  name: "Demo",
  status: "live",
  category: ["class"],
  starts_at: "2027-04-01T18:00:00Z",
  ends_at: "2027-04-01T23:00:00Z",
};
const pass = {
  ksuid: "pass",
  name: "Full pass",
  primary_price: 900,
  includes: ["class"],
} as BundleTypeExtended;
const discount = { valid: true, percentOff: 25, code: "SAVE" };

function options(
  overrides: Partial<Parameters<typeof buildTicketOptions>[0]> = {},
) {
  return buildTicketOptions({
    event: demo,
    orderedBundles: [],
    items: [item],
    selectedBundleIds: new Set(),
    selectedItemIds: new Set(),
    includedItemIds: new Set(),
    pricingTier: "standard",
    onToggleBundle: vi.fn(),
    onToggleItem: vi.fn(),
    onTogglePricingTier: vi.fn(),
    previewBundleKsuid: null,
    ...overrides,
  });
}

it("offers only registered event layouts and falls back from CMS-only or stale names", () => {
  expect(eventThemesForOrg("demo")).toContainEqual({
    name: "default",
    label: "Default",
  });
  expect(resolveEventThemeName("demo", "removed", "default--no-header")).toBe(
    "default",
  );
  expect(resolveEventThemeName("demo", "ruedx", "modern-edge")).toBe("default");
});

it("prepares student prices and discounts consistently for cards and checkout", () => {
  const model = options({ pricingTier: "student", discount });
  expect(model.tier?.pricingTier).toBe("student");
  expect(model.singles[0]).toMatchObject({
    price: "£6.00",
    originalPrice: "£8.00",
  });
  const summary = buildSummary(
    [{ ...item, checkout_price: 800, checkout_price_id: "internal" }],
    800,
    discount,
  );
  expect(summary.total).toBe("£6.00");
  expect(summary.lineItems[0]).not.toHaveProperty("checkout_price_id");
});

it("ignores actions for covered passes and included items even when called directly", () => {
  const onToggleItem = vi.fn(),
    onToggleBundle = vi.fn();
  const model = options({
    orderedBundles: [pass],
    includedItemIds: new Set(["class"]),
    onToggleItem,
    onToggleBundle,
  });
  model.singles[0]!.onClick();
  model.passes[0]!.onClick();
  expect(onToggleItem).not.toHaveBeenCalled();
  expect(onToggleBundle).not.toHaveBeenCalled();
});

it("does not toggle an unavailable standalone card", () => {
  const onToggleItem = vi.fn();
  const model = options({
    items: [{ ...item, status: "sold_out" }],
    onToggleItem,
  });
  model.singles[0]!.onClick();
  expect(onToggleItem).not.toHaveBeenCalled();
});

it("prepares pass-only grid cells and keeps preview separate from selection", () => {
  const onToggleItem = vi.fn();
  const event: EventModelType = {
    ...demo,
    pricing_table: {
      enabled: true,
      columns: [{ key: "sat", title: "Saturday" }],
      rows: [{ key: "classes", title: "Classes" }],
    },
  };
  const session = { ...item, not_purchaseable: true };
  const model = options({
    event,
    items: [session],
    orderedBundles: [pass],
    previewBundleKsuid: "pass",
    onToggleItem,
  });
  expect(model.passOnly).toBe(true);
  const cell = model.grid!.items[0]!;
  expect(cell).toMatchObject({
    isPreviewed: true,
    isRequested: false,
    status: "Pass from £9.00",
  });
  cell.onClick();
  expect(onToggleItem).toHaveBeenCalledWith(session);
});

it.each([
  { name: "bold", label: "Bold" },
  { name: "atelier", label: "Atelier" },
  { name: "fieldnote", label: "Fieldnote" },
  { name: "afterglow", label: "Afterglow" },
])(
  "makes $label available independently of the site theme",
  ({ name, label }) => {
    expect(eventThemesForOrg("demo")).toContainEqual({
      name,
      label,
    });
    expect(resolveEventThemeName("demo", name, "modern-edge")).toBe(name);
    expect(resolveEventThemeName("demo", undefined, "modern-edge")).toBe(
      "default",
    );
  },
);
