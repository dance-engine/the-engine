"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import type { EventModelType } from "@dance-engine/schemas/events";
import { sameSelection, useTicketCart, type CartEntry, type TicketSelection } from "./contexts/TicketCartContext";
import { getPriceInCents } from "./lib/eventPricing";
import { estimateDiscount, type DiscountPreview } from "./lib/discount";

import { cardStyle, money, primaryButton, primaryStyle, textAction, ticketCount } from "./checkoutStyles";

function Quantity({ value, label, change }: { value: number; label: string; change: (delta: 1 | -1) => void }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex w-fit items-center divide-x divide-(--area-card-border) rounded-lg border border-(--area-card-border) text-center font-semibold tabular-nums"
    >
      <button
        type="button"
        className="size-11 cursor-pointer disabled:cursor-default disabled:opacity-35"
        disabled={value === 1}
        aria-label="Remove one ticket"
        onClick={() => change(-1)}
      >
        −
      </button>
      <span className="min-w-9 px-2">{value}</span>
      <button
        type="button"
        className="size-11 cursor-pointer"
        aria-label="Add one ticket"
        onClick={() => change(1)}
      >
        +
      </button>
    </div>
  );
}

export default function EventCartSummary({
  children,
  event,
  eventKsuid,
  draft,
  editingId,
  onSave,
  onEdit,
  onCancelEdit,
  salesDisabled,
  discountCode,
  discount,
}: {
  children: ReactNode;
  event: EventModelType;
  eventKsuid?: string;
  draft: TicketSelection;
  editingId: string | null;
  onSave: (quantity: number) => void;
  onEdit: (id: string) => void;
  onCancelEdit: () => void;
  salesDisabled: boolean;
  discountCode?: string;
  discount?: DiscountPreview;
}) {
  const cart = useTicketCart();
  const [quantity, setQuantity] = useState(1);
  const [notice, setNotice] = useState<{
    message: string;
    selection?: TicketSelection;
    removed?: CartEntry;
    index?: number;
  } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const pending = Boolean(draft.productIds.length || editingId);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), notice.removed ? 10000 : 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (!pending) {
      setQuantity(1);
      setConfirming(false);
    }
  }, [pending]);
  const editingCount = cart.entries.find((entry) => entry.id === editingId)?.ticketIds.length || 1;
  const products = [...(event.bundles || []), ...Object.values(event.items || {})];
  const findProduct = (id: string) => products.find((product) => product.ksuid === id);
  const price = (selection: TicketSelection) =>
    selection.productIds.reduce((sum, id) => sum + getPriceInCents(findProduct(id), selection.tier), 0);
  const cartLines = cart.entries.flatMap((entry) =>
    entry.ticketIds.flatMap(() =>
      entry.productIds.map((id) => ({
        checkout_price: getPriceInCents(findProduct(id), entry.tier),
        stripe_product_id: (findProduct(id) as { stripe_product_id?: string } | undefined)?.stripe_product_id,
      })),
    ),
  );
  const subtotal = cartLines.reduce((sum, line) => sum + line.checkout_price, 0);
  const estimate = estimateDiscount(discount, cartLines);
  const total = estimate.kind === "saving" ? estimate.total : subtotal;
  const names = (selection: TicketSelection) =>
    selection.productIds.map((id) => findProduct(id)?.name || "Ticket option").join(" + ");

  const count = cart.entries.reduce((n, entry) => n + entry.ticketIds.length, 0);
  const units = editingId ? editingCount : quantity;
  const canSave = !salesDisabled && draft.productIds.length > 0;
  const href = `/events/${encodeURIComponent(eventKsuid || "")}/checkout${discountCode ? `?code=${encodeURIComponent(discountCode)}` : ""}`;
  const save = () => {
    if (!canSave) return;
    onSave(units);
    setNotice({
      message: `${units} × ${names(draft)} ${editingId ? "updated" : "added to cart"}`,
      selection: draft,
    });
  };

  return (
    <>
      <div className="space-y-4">
        {children}
        {(pending || count > 0 || notice) && (
          <div
            className="sticky z-30 rounded-xl border border-(--area-card-border) p-3 shadow-lg sm:p-4"
            style={{ ...cardStyle, bottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
          >
            {pending ? (
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-6">
                <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm">
                      {editingId ? `Editing ${ticketCount(units)}` : "Your selection"} ·{" "}
                      {draft.tier === "student" ? "Student" : "Standard"}
                    </p>
                    <p className="line-clamp-2 font-bold [overflow-wrap:anywhere]" title={names(draft)}>
                      {names(draft) || "Select a pass or item"}
                    </p>
                  </div>
                  <strong className="text-lg tabular-nums">{money(price(draft) * units)}</strong>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
                  {editingId ? (
                    <button type="button" className={textAction} onClick={onCancelEdit}>
                      Cancel edit
                    </button>
                  ) : (
                    <Quantity
                      label="Selection quantity"
                      value={quantity}
                      change={(delta) => setQuantity((n) => Math.max(1, n + delta))}
                    />
                  )}
                  <button
                    type="button"
                    className={primaryButton + " flex-1 px-3"}
                    style={primaryStyle}
                    disabled={!canSave}
                    onClick={save}
                  >
                    {editingId ? "Save changes" : "Add to cart"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  {notice && (
                    <p role="status" className="line-clamp-2 text-sm font-semibold [overflow-wrap:anywhere]">
                      ✓ {notice.message}
                    </p>
                  )}
                  {!!count && (
                    <p className="font-bold">
                      {ticketCount(count)} · {money(total)}
                    </p>
                  )}
                </div>
                {notice?.removed && (
                  <button
                    id="undo-remove"
                    type="button"
                    className={textAction}
                    onClick={() => {
                      if (notice.removed) cart.restore(notice.removed, notice.index ?? 0);
                      setNotice(null);
                    }}
                  >
                    Undo
                  </button>
                )}
                {!!count && (
                  <a className={primaryButton} style={primaryStyle} href="#checkout">
                    View cart
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      <section
        id="checkout"
        className={process.env.NODE_ENV === "development" ? "mt-6 scroll-mt-24" : "mt-6 scroll-mt-6"}
      >
        {!!count && (
          <div className="rounded-xl p-4 sm:p-6" style={cardStyle}>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
              <h2 className="text-xl font-bold">Your cart · {ticketCount(count)}</h2>
              <a className={textAction} href="#ticket-options">
                + Add another ticket
              </a>
            </div>
            {cart.entries.map((entry, index) => {
              const n = entry.ticketIds.length;
              const highlighted = notice?.selection && sameSelection(entry, notice.selection);
              return (
                <div
                  key={entry.id}
                  className={`grid grid-cols-[1fr_auto] items-center gap-3 border-t border-(--area-card-border) py-4 transition-colors sm:grid-cols-[1fr_auto_8rem] ${highlighted ? "bg-(--brand-primary)/10" : ""}`}
                >
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <h3 className="font-bold">{names(entry)}</h3>
                    <p className="text-sm">
                      {entry.tier === "student" ? "Student" : "Standard"} · {money(price(entry))} each
                    </p>
                  </div>
                  <strong className="text-right tabular-nums sm:col-start-3 sm:row-start-1">
                    {money(price(entry) * n)}
                  </strong>
                  <div className="col-span-2 flex flex-wrap items-center justify-between gap-4 sm:col-span-1 sm:col-start-2 sm:row-start-1">
                    <Quantity
                      label={names(entry)}
                      value={n}
                      change={(delta) => cart.changeQuantity(entry.id, delta)}
                    />
                    <div className="flex gap-4">
                      <button
                        type="button"
                        className={textAction + " min-h-11 disabled:opacity-50"}
                        disabled={pending}
                        onClick={() => {
                          setNotice(null);
                          onEdit(entry.id);
                        }}
                      >
                        {n === 1 ? "Edit" : `Edit all ${n}`}
                      </button>
                      <button
                        type="button"
                        className="min-h-11 cursor-pointer text-sm hover:underline disabled:opacity-50"
                        disabled={pending}
                        onClick={() => {
                          setNotice({ message: `${ticketCount(n)} removed`, removed: entry, index });
                          requestAnimationFrame(() => document.getElementById("undo-remove")?.focus());
                          cart.remove(entry.id);
                        }}
                      >
                        {n > 1 ? "Remove all" : "Remove"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="flex flex-wrap items-center justify-end gap-4 border-t border-(--area-card-border) pt-4">
              {discountCode && (
                <p className="mr-auto text-sm">
                  Code {discountCode} {estimate.kind === "saving" && "−" + money(estimate.saving)}
                </p>
              )}
              <p aria-live="polite" className="text-xl font-bold">
                Total {money(total)}
              </p>
              {eventKsuid &&
                !salesDisabled &&
                !confirming &&
                (pending ? (
                  <button
                    type="button"
                    className={primaryButton + " w-full sm:w-auto"}
                    style={primaryStyle}
                    onClick={() => {
                      setConfirming(true);
                      requestAnimationFrame(() => document.getElementById("pending-selection")?.focus());
                    }}
                  >
                    Continue to checkout
                  </button>
                ) : (
                  <Link href={href} className={primaryButton + " w-full sm:w-auto"} style={primaryStyle}>
                    Continue to checkout
                  </Link>
                ))}
            </div>
            {confirming && pending && (
              <div
                id="pending-selection"
                tabIndex={-1}
                className="mt-4 flex flex-wrap items-center justify-end gap-4 rounded-lg p-2"
              >
                <p role="alert" className="w-full text-right font-semibold">
                  {editingId ? "You have unsaved changes." : "Your selection isn’t in the cart yet."} {units} ×{" "}
                  {names(draft)} · {money(price(draft) * units)}
                </p>
                <button type="button" className={textAction} onClick={() => setConfirming(false)}>
                  Cancel
                </button>
                <Link className={textAction} href={href} onClick={onCancelEdit}>
                  Discard and continue
                </Link>
                {canSave && (
                  <Link className={primaryButton} style={primaryStyle} href={href} onClick={save}>
                    {editingId ? "Save" : "Add"} and continue
                  </Link>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );
}
