// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TicketCartProvider, useTicketCart, type TicketSelection } from "./TicketCartContext";

const full: TicketSelection = { tier: "standard", productIds: ["full"], requestedIds: ["full"] };
const premium: TicketSelection = { ...full, productIds: ["premium"], requestedIds: ["premium"] };

let cart: ReturnType<typeof useTicketCart>;
let root: ReturnType<typeof createRoot>;
function Consumer() {
  cart = useTicketCart();
  return null;
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  root = createRoot(document.createElement("div"));
  act(() =>
    root.render(
      <TicketCartProvider>
        <Consumer />
      </TicketCartProvider>,
    ),
  );
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

it("groups identical passes while retaining a unique ID per recipient and separate tiers", () => {
  act(() => {
    cart.add(full, 2);
    cart.add(full, 1);
    cart.add({ ...full, tier: "student" }, 1);
  });
  expect(cart.entries.map((row) => row.ticketIds.length)).toEqual([3, 1]);
  expect(new Set(cart.entries.flatMap((row) => row.ticketIds)).size).toBe(4);
});

it("keeps assigned recipients through quantity changes, adding matching tickets and undo", () => {
  act(() => {
    cart.add(full, 2);
    cart.add(full, 1);
  });
  const group = cart.entries[0]!;
  const second = group.ticketIds[1]!;
  const recipient = { name: "Jamie Example", email: "jamie@example.com" };
  act(() => {
    cart.details.setHolders({ [second]: recipient });
    cart.details.setDifferentDetails({ [second]: true });
    cart.changeQuantity(group.id, 1);
  });
  expect(cart.entries).toHaveLength(1);
  const merged = cart.entries[0]!;
  expect(merged.ticketIds).toHaveLength(4);
  act(() => cart.remove(merged.id));
  expect(cart.entries).toHaveLength(0);
  act(() => cart.restore(merged, 0));
  expect(cart.entries[0]?.ticketIds).toContain(second);
  expect(cart.details.holders[second]).toEqual(recipient);
  expect(cart.details.differentDetails[second]).toBe(true);
});

it("lets a buyer remove a ticket and add a different pass", () => {
  act(() => cart.add(full, 1));
  const original = cart.entries[0]!;
  act(() => cart.remove(original.id));
  act(() => cart.add(premium, 1));
  expect(cart.entries).toHaveLength(1);
  expect(cart.entries[0]).toMatchObject(premium);
  expect(cart.entries[0]?.ticketIds).not.toEqual(original.ticketIds);
});
