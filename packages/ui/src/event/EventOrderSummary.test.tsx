// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { EventModelType } from "@dance-engine/schemas/events";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import { CHECKOUT_VERSION } from "@dance-engine/schemas/checkoutVersion";
import EventTicketing from "./EventTicketing";

vi.mock("next/navigation", () => ({ usePathname: () => "/events/e1" }));
vi.mock("../StripePurchaseButton", () => ({ StripeMultiPurchaseButton: () => <button type="button">Buy now</button> }));

const item = { ksuid: "i1", entity_type: "ITEM", name: "Saturday Party", primary_price: 1000, status: "live" };
const event = { ksuid: "e1", name: "Event", items: { i1: item }, bundles: [] } as unknown as EventModelType;
const org = (checkout_version?: string) => ({ name: "Demo", organisation: "demo", checkout_version }) as OrganisationType;

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  localStorage.clear();
  sessionStorage.clear();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const render = async (organisation: OrganisationType, summaryBeside: boolean, salesDisabled = false) =>
  act(async () =>
    root.render(
      <EventTicketing
        event={event}
        org={organisation}
        hasTicketItems
        isFutureEvent
        summaryBeside={summaryBeside}
        salesDisabled={salesDisabled}
      />,
    ),
  );
const click = async (text: string) =>
  act(async () => [...container.querySelectorAll("button")].find((button) => button.textContent?.includes(text))!.click());
const checkouts = () => [...container.querySelectorAll("#checkout")];
const isBeside = () => Boolean(container.querySelector("#ticket-options #checkout"));

it.each([
  ["cart", CHECKOUT_VERSION],
  ["legacy", undefined],
])("puts the %s checkout beside the tickets only when asked", async (_name, version) => {
  await render(org(version), true);
  expect(checkouts()).toHaveLength(1);
  expect(isBeside()).toBe(true);
  await render(org(version), false);
  expect(checkouts()).toHaveLength(1);
  expect(isBeside()).toBe(false);
});

it("goes from the empty order to the selection to the cart, all beside the tickets", async () => {
  await render(org(CHECKOUT_VERSION), true);
  expect(checkouts()[0]!.textContent).toContain("Pick a pass or ticket to start your order.");

  await click("Saturday Party");
  expect(container.querySelector("#ticket-options")!.textContent).toContain("Your selection");
  expect(checkouts()[0]!.textContent).toBe("");

  await click("Add to cart");
  expect(checkouts()[0]!.textContent).toContain("Your cart · 1 ticket");
  expect(isBeside()).toBe(true);
});

it.each([true, false])("fills the cart in a preview but doesn't go on to checkout (beside: %s)", async (beside) => {
  await render(org(CHECKOUT_VERSION), beside, true);
  await click("Saturday Party");
  await click("Add to cart");
  expect(checkouts()[0]!.textContent).toContain("Your cart · 1 ticket");
  const next = () => [...checkouts()[0]!.querySelectorAll("button")].find((button) => button.textContent === "Sales disabled for preview");
  expect(next()?.disabled).toBe(true);
  expect(checkouts()[0]!.querySelector('a[href*="/checkout"]')).toBeNull();

  // Nor with another selection waiting, which normally offers to add it on the way.
  await click("Saturday Party");
  expect(next()?.disabled).toBe(true);
  expect(checkouts()[0]!.textContent).not.toContain("Next: your details");
});

it("goes on to checkout when it isn't a preview", async () => {
  await render(org(CHECKOUT_VERSION), true);
  await click("Saturday Party");
  await click("Add to cart");
  expect(checkouts()[0]!.querySelector('a[href*="/checkout"]')?.textContent).toBe("Next: your details");
  expect(checkouts()[0]!.textContent).not.toContain("Sales disabled");
});
