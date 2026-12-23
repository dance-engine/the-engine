// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TicketCartProvider, useTicketCart } from "./contexts/TicketCartContext";
import { hostedKey, useHostedReturn } from "./useHostedReturn";

let cart: ReturnType<typeof useTicketCart>;
let result: ReturnType<typeof useHostedReturn>;
let root: ReturnType<typeof createRoot>;
const key = hostedKey("event");
const buyer = { name: "Bea", phone: "123", email: "buyer@example.com" };
const entry = { id: "cart-1", ticketIds: ["cart-2"], tier: "student", productIds: ["pass"], requestedIds: ["pass"] };
const snapshot = {
  buyer, entries: [entry], differentDetails: { "cart-2": true }, editingHolders: {},
  holders: { "cart-2": { name: "Jo", email: "jo@example.com" } },
};

function Consumer() {
  cart = useTicketCart();
  result = useHostedReturn("event", cart.restoreCheckout);
  return null;
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", vi.fn());
  sessionStorage.setItem(key, JSON.stringify({ id: "id", payload: "encrypted" }));
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

async function mount() {
  await act(async () => root.render(<TicketCartProvider><Consumer /></TicketCartProvider>));
}

it("holds the cart until expiry succeeds, then restores recipients and unique ticket IDs", async () => {
  vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 502 }))
    .mockResolvedValueOnce(Response.json({ cart: snapshot }));
  await mount();
  expect(result.status).toBe("failed");
  expect(cart.entries).toEqual([]);
  expect(sessionStorage.getItem(key)).toBeTruthy();
  await act(async () => result.retry());
  expect(result.status).toBe("ready");
  expect(cart.details.buyer).toEqual(buyer);
  expect(cart.details.holders).toEqual(snapshot.holders);
  expect(cart.details.differentDetails).toEqual(snapshot.differentDetails);
  expect(cart.entries).toEqual([entry]);
  expect(sessionStorage.getItem(key)).toBeNull();
  act(() => cart.changeQuantity(entry.id, 1));
  expect(new Set(cart.entries[0]?.ticketIds).size).toBe(2);
});

it.each([409, 410])("does not restore a completed or stale session (%i)", async status => {
  vi.mocked(fetch).mockResolvedValue(new Response(null, { status }));
  await mount();
  expect(result.status).toBe(status === 409 ? "complete" : "expired");
  expect(cart.entries).toEqual([]);
  expect(sessionStorage.getItem(key)).toBeNull();
});
