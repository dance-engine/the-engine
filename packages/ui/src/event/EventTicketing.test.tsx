// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { EventModelType } from "@dance-engine/schemas/events";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import { CHECKOUT_VERSION } from "@dance-engine/schemas/checkoutVersion";
import EventTicketing from "./EventTicketing";

// Each checkout is stood in for by a marker: the test is which one an organisation gets.
vi.mock("./EventCartSummary", () => ({ default: () => <div data-checkout="cart" /> }));
vi.mock("./legacy/EventTicketingLegacy", () => ({ default: () => <div data-checkout="legacy" /> }));

const event = { ksuid: "e1", name: "Event", items: {}, bundles: [] } as unknown as EventModelType;
const org = (checkout_version?: string) => ({ name: "Demo", organisation: "demo", checkout_version }) as OrganisationType;

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

const checkoutFor = (organisation: OrganisationType) => {
  act(() => root.render(<EventTicketing event={event} org={organisation} hasTicketItems isFutureEvent />));
  return container.querySelector("[data-checkout]")?.getAttribute("data-checkout");
};

it("shows the cart checkout to an organisation on the current checkout version", () => {
  expect(checkoutFor(org(CHECKOUT_VERSION))).toBe("cart");
});

it.each([undefined, "", "2026-02-10", "2027-01-01"])("shows the legacy checkout for checkout_version %j", (version) => {
  expect(checkoutFor(org(version))).toBe("legacy");
});
