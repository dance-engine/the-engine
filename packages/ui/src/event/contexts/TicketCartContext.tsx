"use client";

import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import type { TicketHolderDetails } from "../TicketHolderForm";
import type { PriceTier } from "../lib/eventPricing";

export type TicketSelection = {
  productIds: string[];
  requestedIds: string[];
  tier: PriceTier;
};

export type CartEntry = TicketSelection & {
  id: string;
  ticketIds: string[];
};

// The event layout survives navigation to checkout. Keep personal details in memory only.
function useCheckoutDetails() {
  const [buyer, setBuyer] = useState({ name: "", email: "", phone: "" });
  const [differentDetails, setDifferentDetails] = useState<Record<string, boolean>>({});
  const [holders, setHolders] = useState<Record<string, TicketHolderDetails>>({});
  const [editingHolders, setEditingHolders] = useState<Record<string, boolean>>({});
  return {
    buyer,
    setBuyer,
    differentDetails,
    setDifferentDetails,
    holders,
    setHolders,
    editingHolders,
    setEditingHolders,
  };
}

type TicketCart = {
  details: ReturnType<typeof useCheckoutDetails>;
  restore: (entry: CartEntry, index: number) => void;
  entries: CartEntry[];
  add: (selection: TicketSelection, quantity: number) => void;
  update: (id: string, selection: TicketSelection) => void;
  changeQuantity: (id: string, delta: 1 | -1) => void;
  remove: (id: string) => void;
};

const Context = createContext<TicketCart | undefined>(undefined);
export const sameSelection = (a: TicketSelection, b: TicketSelection) =>
  a.tier === b.tier && [...a.productIds].sort().join(",") === [...b.productIds].sort().join(",");

export function TicketCartProvider({ children }: { children: ReactNode }) {
  const details = useCheckoutDetails();
  const [entries, setEntries] = useState<CartEntry[]>([]);
  const nextId = useRef(0);
  const newId = () => `cart-${++nextId.current}`;

  const add = (selection: TicketSelection, quantity: number) => {
    const id = newId();
    const ticketIds = Array.from({ length: quantity }, newId);
    setEntries((current) => {
      const existing = current.find((entry) => sameSelection(entry, selection));
      return existing
        ? current.map((entry) =>
            entry.id === existing.id ? { ...entry, ticketIds: [...entry.ticketIds, ...ticketIds] } : entry,
          )
        : [...current, { ...selection, id, ticketIds }];
    });
  };

  const update = (id: string, selection: TicketSelection) => {
    setEntries((current) => {
      const edited = current.find((entry) => entry.id === id);
      if (!edited) return current;
      const matching = current.find((entry) => entry.id !== id && sameSelection(entry, selection));
      if (matching) {
        return current
          .filter((entry) => entry.id !== id)
          .map((entry) =>
            entry.id === matching.id ? { ...entry, ticketIds: [...entry.ticketIds, ...edited.ticketIds] } : entry,
          );
      }
      return current.map((entry) => (entry.id === id ? { ...entry, ...selection } : entry));
    });
  };

  const changeQuantity = (id: string, delta: 1 | -1) => {
    const ticketId = delta === 1 ? newId() : undefined;
    setEntries((current) =>
      current.map((entry) => {
        if (entry.id !== id) return entry;
        if (ticketId) return { ...entry, ticketIds: [...entry.ticketIds, ticketId] };
        return entry.ticketIds.length > 1 ? { ...entry, ticketIds: entry.ticketIds.slice(0, -1) } : entry;
      }),
    );
  };

  const remove = (id: string) => setEntries((current) => current.filter((entry) => entry.id !== id));

  const restore = (entry: CartEntry, index: number) => {
    setEntries((current) => [...current.slice(0, index), entry, ...current.slice(index)]);
  };

  return (
    <Context.Provider value={{ details, restore, entries, add, update, changeQuantity, remove }}>
      {children}
    </Context.Provider>
  );
}

export function useTicketCart() {
  const cart = useContext(Context);
  if (!cart) throw new Error("useTicketCart must be used within TicketCartProvider");
  return cart;
}

// Event previews can render outside the event route layout.
export function TicketCartBoundary({ children }: { children: ReactNode }) {
  const cart = useContext(Context);
  return cart ? children : <TicketCartProvider>{children}</TicketCartProvider>;
}
