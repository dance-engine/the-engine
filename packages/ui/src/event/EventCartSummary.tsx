"use client";

import Link from "next/link";
import { useState } from "react";
import type { EventModelType } from "@dance-engine/schemas/events";
import { useTicketCart, type TicketSelection } from "./contexts/TicketCartContext";
import { formatPounds, getPriceInCents } from "./lib/eventPricing";
import { estimateDiscount, type DiscountPreview } from "./lib/discount";

const primaryButton = "inline-flex w-full cursor-pointer items-center justify-center rounded-lg px-5 py-3 text-base font-semibold shadow-[0_16px_30px_rgba(0,0,0,0.22)] transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-50";
const primaryStyle = { backgroundColor: "var(--brand-primary)", color: "var(--brand-primary-text)" };
const secondaryButton = "rounded-lg border border-(--area-card-border) px-4 py-3 text-sm font-semibold";

export default function EventCartSummary({
  event, eventKsuid, draft, editingId, onSave, onEdit, onCancelEdit, salesDisabled, discountCode, discount,
}: {
  event: EventModelType;
  eventKsuid?: string;
  draft: TicketSelection;
  editingId: string | null;
  onSave: () => void;
  onEdit: (id: string) => void;
  onCancelEdit: () => void;
  salesDisabled: boolean;
  discountCode?: string;
  discount?: DiscountPreview;
}) {
  const cart = useTicketCart();
  const [notice, setNotice] = useState("");
  const editingCount = cart.entries.find((entry) => entry.id === editingId)?.ticketIds.length || 1;
  const products = [...(event.bundles || []), ...Object.values(event.items || {})];
  const findProduct = (id: string) => products.find((product) => product.ksuid === id);
  const price = (selection: TicketSelection) =>
    selection.productIds.reduce((sum, id) => sum + getPriceInCents(findProduct(id), selection.tier), 0);
  const cartLines = cart.entries.flatMap((entry) => entry.ticketIds.flatMap(() =>
    entry.productIds.map((id) => ({
      checkout_price: getPriceInCents(findProduct(id), entry.tier),
      stripe_product_id: (findProduct(id) as { stripe_product_id?: string } | undefined)?.stripe_product_id,
    })),
  ));
  const subtotal = cartLines.reduce((sum, line) => sum + line.checkout_price, 0);
  const estimate = estimateDiscount(discount, cartLines);
  const total = estimate.kind === "saving" ? estimate.total : subtotal;
  const names = (selection: TicketSelection) =>
    selection.productIds.map((id) => findProduct(id)?.name || "Ticket option").join(" + ");

  return (
    <section id="checkout" className="space-y-6">
      <div className="p-4" style={{ backgroundColor: "var(--area-card)", color: "var(--area-card-text)" }}>
        <h2 className="text-xl font-black">{editingId ? `Edit ${editingCount === 1 ? "ticket" : `${editingCount} tickets`}` : "Current ticket"}</h2>
        {draft.productIds.length ? (
          <>
            <p className="mt-2 text-sm">{names(draft)} · {draft.tier === "student" ? "Student" : "Standard"}</p>
            <p className="mt-2 text-2xl font-black">{formatPounds(price(draft))}</p>
          </>
        ) : (
          <p className="mt-2 text-sm text-(--area-card-muted)">Select a pass or items to build a ticket.</p>
        )}
        <button type="button" className={`mt-4 ${primaryButton}`} style={primaryStyle}
          disabled={salesDisabled || !draft.productIds.length} onClick={() => {
            onSave();
            setNotice(editingId ? "Cart updated." : "Ticket added to cart.");
          }}>
          {editingId ? "Save changes" : "Add to cart"}
        </button>
        <p className="mt-2 text-sm" role="status">{draft.productIds.length ? "" : notice}</p>
        {editingId ? (
          <button type="button" className={`mt-3 ${secondaryButton}`} onClick={onCancelEdit}>Cancel edit</button>
        ) : null}
      </div>

      <div>
        <h2 className="text-2xl font-black">Your cart</h2>
        {cart.entries.length ? (
          <div className="mt-4 space-y-3">
            {cart.entries.map((entry) => (
              <div key={entry.id} className="p-4" style={{ backgroundColor: "var(--area-card)", color: "var(--area-card-text)" }}>
                <p className="font-semibold">{names(entry)}</p>
                <p className="mt-1 text-sm text-(--area-card-muted)">
                  {entry.tier === "student" ? "Student" : "Standard"} · {formatPounds(price(entry))} per ticket
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button type="button" className={secondaryButton} aria-label="Remove one ticket"
                    onClick={() => {
                      if (entry.ticketIds.length === 1) {
                        if (editingId === entry.id) onCancelEdit();
                        cart.remove(entry.id);
                      } else cart.changeQuantity(entry.id, -1);
                    }}>−</button>
                  <span className="px-2" aria-label="Quantity">{entry.ticketIds.length}</span>
                  <button type="button" className={secondaryButton} aria-label="Add one ticket"
                    onClick={() => cart.changeQuantity(entry.id, 1)}>+</button>
                  <button type="button" className={secondaryButton} onClick={() => {
                    setNotice("");
                    onEdit(entry.id);
                  }}>Edit</button>
                  <button type="button" className={secondaryButton} onClick={() => {
                    if (editingId === entry.id) onCancelEdit();
                    cart.remove(entry.id);
                  }}>Remove</button>
                </div>
              </div>
            ))}
            <p className="text-2xl font-black">Total {formatPounds(total)}</p>
            {discountCode ? <p className="text-sm">Code {discountCode}</p> : null}
            {eventKsuid ? (
              <Link href={`/events/${encodeURIComponent(eventKsuid)}/checkout${discountCode ? `?code=${encodeURIComponent(discountCode)}` : ""}`}
                className={primaryButton} style={primaryStyle}>Continue to checkout</Link>
            ) : null}
          </div>
        ) : <p className="mt-2 text-sm text-(--area-page-muted)">Your cart is empty.</p>}
      </div>
    </section>
  );
}
