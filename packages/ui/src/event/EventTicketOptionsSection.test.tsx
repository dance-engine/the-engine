// @vitest-environment happy-dom
import { act, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import type { EventModelType } from "@dance-engine/schemas/events";
import EventTicketOptionsSection from "./EventTicketOptionsSection";

const item = { ksuid: "i1", name: "Saturday Party", primary_price: 1000, status: "live", column: "sat", row: "party" } as ItemType;
const passOnlyItem = { ...item, primary_price: undefined, status: "bundle_only" } as unknown as ItemType;
const pass = { ksuid: "b1", name: "Full Pass", includes: ["i1"], primary_price: 900, status: "live" } as BundleTypeExtended;
const table = {
  enabled: true,
  columns: [{ key: "sat", title: "Saturday" }],
  rows: [{ key: "party", title: "Party" }],
} as EventModelType["pricing_table"];

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  container = document.createElement("div");
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

const render = (props: Partial<ComponentProps<typeof EventTicketOptionsSection>> = {}, pricing_table: EventModelType["pricing_table"] | null = table) => {
  const items = props.items ?? [item];
  const event = { ksuid: "e1", name: "Event", items: { i1: items[0] }, pricing_table } as unknown as EventModelType;
  act(() =>
    root.render(
      <EventTicketOptionsSection
        event={event}
        orderedBundles={[pass]}
        items={items}
        selectedBundleIds={new Set()}
        selectedItemIds={new Set()}
        includedItemIds={new Set()}
        pricingTier="standard"
        onToggleBundle={() => {}}
        onToggleItem={() => {}}
        onTogglePricingTier={() => {}}
        selectionPanel={<div data-panel />}
        tabbed
        {...props}
      />,
    ),
  );
};

const headings = () => [...container.querySelectorAll("h3")].map((heading) => heading.textContent);
const tabs = () => [...container.querySelectorAll<HTMLButtonElement>('[role="group"][aria-label="Ways to choose tickets"] button')];
const panels = () => container.querySelectorAll("[data-panel]").length;

it.each([
  ["a pricing table", [item], table, "Build by session", "Pass Selector"],
  ["a table of pass-only items", [passOnlyItem], table, "Build by session", "Pass Selector"],
  ["single items and no table", [item], null, "Individual tickets", "Single items"],
])("switches between passes and %s", (_name, items, pricingTable, label, heading) => {
  render({ items }, pricingTable);
  expect(tabs().map((tab) => tab.textContent)).toEqual(["Choose a pass", label]);
  expect(headings()).toContain("Bundles");
  expect(headings()).not.toContain(heading);
  expect(panels()).toBe(1);

  act(() => tabs()[1]!.click());
  expect(tabs().map((tab) => tab.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
  expect(headings()).toContain(heading);
  expect(headings()).not.toContain("Bundles");
  expect(panels()).toBe(1);
});

it("names and prices pass-only items on cards in a tab, and uses dots beside the passes", () => {
  const items = [{ ...item, primary_price: 4500, not_purchaseable: true } as ItemType];
  render({ items });
  act(() => tabs()[1]!.click());
  const table = () => container.querySelector('[role="table"]')?.textContent;
  expect(table()).toContain("Saturday Party");
  expect(table()).toContain("Pass from £9.00");
  expect(table()).not.toContain("value");

  render({ items, tabbed: false });
  expect(container.querySelector('[role="table"] button')?.getAttribute("aria-label")).toBe("Saturday Party: Pass from £9.00");
});

it("has no switch when there are no passes", () => {
  render({ orderedBundles: [] });
  expect(tabs()).toEqual([]);
  expect(headings()).toEqual(["Tickets"]);
});

it("shows both at once when it isn't tabbed", () => {
  render({ tabbed: false });
  expect(tabs()).toEqual([]);
  expect(headings()).toEqual(expect.arrayContaining(["Bundles", "Pass Selector"]));
});

it("fills unpicked dots with the accent colour, and ticks picked and included ones", () => {
  const items = [{ ...item, not_purchaseable: true } as ItemType];
  const dot = () => container.querySelector<HTMLButtonElement>('[role="table"] button')!;
  render({ items, tabbed: false });
  expect(dot().style.backgroundColor).toBe("var(--brand-accent)");
  expect(dot().textContent).toBe("");
  render({ items, tabbed: false, includedItemIds: new Set(["i1"]) });
  expect(dot().getAttribute("aria-label")).toBe("Saturday Party: Comes with your pass");
  expect(dot().textContent).toBe("✓");
  render({ items, tabbed: false, requestedItemIds: new Set(["i1"]) });
  expect(dot().style.backgroundColor).toBe("var(--brand-primary)");
  expect(dot().textContent).toBe("✓");
});

it("tags and outlines the highlighted pass until it's picked", () => {
  const card = () => [...container.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.includes("Full Pass"))!;
  render({ tabbed: false });
  expect(card().textContent).not.toContain("Highlighted pass");
  render({ tabbed: false, highlightBundleKsuid: "b1" });
  expect(card().textContent).toContain("Highlighted pass");
  expect(card().style.outline).toContain("var(--brand-accent)");
  render({ tabbed: false, highlightBundleKsuid: "b1", selectedBundleIds: new Set(["b1"]) });
  expect(card().textContent).not.toContain("Highlighted pass");
  expect(card().style.outline).toContain("var(--brand-primary)");
});
