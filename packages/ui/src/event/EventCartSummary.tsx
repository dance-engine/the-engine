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
  onAdd,
  onDiscard,
  salesDisabled,
  discountCode,
  discount,
  besideTickets = false,
}: {
  /** The ticket options, given the selection panel to place under the pass selector. */
  children: (selectionPanel: ReactNode) => ReactNode;
  event: EventModelType;
  eventKsuid?: string;
  draft: TicketSelection;
  onAdd: (quantity: number) => void;
  onDiscard: () => void;
  /** The cart works, but doesn't go on to checkout. */
  salesDisabled: boolean;
  discountCode?: string;
  discount?: DiscountPreview;
  /** Give the cart to the ticket options along with the selection, to place beside the tickets. */
  besideTickets?: boolean;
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
  const pending = draft.productIds.length > 0;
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
  const canAdd = draft.productIds.length > 0;
  const href = `/events/${encodeURIComponent(eventKsuid || "")}/checkout${discountCode ? `?code=${encodeURIComponent(discountCode)}` : ""}`;
  const add = () => {
    if (!canAdd) return;
    onAdd(quantity);
    setNotice({
      message: `${quantity} × ${names(draft)} added to cart`,
      selection: draft,
    });
  };

  // What was just added or removed (with Undo): at the top of the cart, or alone once the cart is empty.
  const noticeRow = notice && (
    <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
      <p role="status" className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold [overflow-wrap:anywhere]">
        ✓ {notice.message}
      </p>
      {notice.removed && (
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
    </div>
  );

  // The selection being picked, with Add to cart: the options section puts it under the pass selector. It lays
  // itself out by its own width (a container), since that can be the narrow column beside the passes.
  const selectionPanel = pending && (
    <div className="@container rounded-xl border border-(--area-card-border) p-3 sm:p-4" style={cardStyle}>
      <div className="flex flex-col gap-3 @xl:flex-row @xl:items-center @xl:gap-6">
        <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm">
              Your selection ·{" "}
              {draft.tier === "student" ? "Student" : "Standard"}
            </p>
            <p className="line-clamp-2 font-bold [overflow-wrap:anywhere]" title={names(draft)}>
              {names(draft) || "Select a pass or item"}
            </p>
          </div>
          <strong className="text-lg tabular-nums">{money(price(draft) * quantity)}</strong>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
          <Quantity
            label="Selection quantity"
            value={quantity}
            change={(delta) => setQuantity((n) => Math.max(1, n + delta))}
          />
          <button
            type="button"
            className={primaryButton + " flex-1 px-3"}
            style={primaryStyle}
            disabled={!canAdd}
            onClick={add}
          >
            Add to cart
          </button>
        </div>
      </div>
    </div>
  );

  // Laid out by its own width too, as it can be in the column beside the tickets.
  const cartSection = (
    <section
      id="checkout"
      className={`@container ${besideTickets ? "" : "mt-6"} ${process.env.NODE_ENV === "development" ? "scroll-mt-24" : "scroll-mt-6"}`}
    >
      {besideTickets && !count && !notice && !pending && (
        <div className="rounded-xl p-4" style={cardStyle}>
          <h2 className="text-xl font-bold">Your order</h2>
          <p className="mt-2 text-sm">Pick a pass or ticket to start your order.</p>
        </div>
      )}
      {!count && notice && (
        <div className="rounded-xl p-4 @xl:p-6 [&>div]:pb-0" style={cardStyle}>
          {noticeRow}
        </div>
      )}
      {!!count && (
        <div className="rounded-xl p-4 @xl:p-6" style={cardStyle}>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
            <h2 className="text-xl font-bold">Your cart · {ticketCount(count)}</h2>
            <a className={textAction} href="#ticket-options">
              + Add another ticket
            </a>
          </div>
          {noticeRow}
          {cart.entries.map((entry, index) => {
            const n = entry.ticketIds.length;
            const highlighted = notice?.selection && sameSelection(entry, notice.selection);
            return (
              <div
                key={entry.id}
                className={`grid grid-cols-[1fr_auto] items-center gap-3 border-t border-(--area-card-border) py-4 transition-colors @xl:grid-cols-[1fr_auto_8rem] ${highlighted ? "bg-(--brand-primary)/10" : ""}`}
              >
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <h3 className="font-bold">{names(entry)}</h3>
                  <p className="text-sm">
                    {entry.tier === "student" ? "Student" : "Standard"} · {money(price(entry))} each
                  </p>
                </div>
                <strong className="text-right tabular-nums @xl:col-start-3 @xl:row-start-1">
                  {money(price(entry) * n)}
                </strong>
                <div className="col-span-2 flex flex-wrap items-center justify-between gap-4 @xl:col-span-1 @xl:col-start-2 @xl:row-start-1">
                  <Quantity
                    label={names(entry)}
                    value={n}
                    change={(delta) => cart.changeQuantity(entry.id, delta)}
                  />
                  <button
                    type="button"
                    className="min-h-11 cursor-pointer text-sm hover:underline"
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
            {salesDisabled && (
              <button
                type="button"
                className={primaryButton + " w-full @xl:w-auto"}
                style={primaryStyle}
                disabled
              >
                Sales disabled for preview
              </button>
            )}
            {eventKsuid &&
              !salesDisabled &&
              !confirming &&
              (pending ? (
                <button
                  type="button"
                  className={primaryButton + " w-full @xl:w-auto"}
                  style={primaryStyle}
                  onClick={() => {
                    setConfirming(true);
                    requestAnimationFrame(() => document.getElementById("pending-selection")?.focus());
                  }}
                >
                  Next: your details
                </button>
              ) : (
                <Link href={href} className={primaryButton + " w-full @xl:w-auto"} style={primaryStyle}>
                  Next: your details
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
                Your selection isn’t in the cart yet. {quantity} ×{" "}
                {names(draft)} · {money(price(draft) * quantity)}
              </p>
              <button type="button" className={textAction} onClick={() => setConfirming(false)}>
                Cancel
              </button>
              <Link className={textAction} href={href} onClick={onDiscard}>
                Discard and continue
              </Link>
              {canAdd && (
                <Link className={primaryButton} style={primaryStyle} href={href} onClick={add}>
                  Add and continue
                </Link>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );

  return besideTickets ? (
    children(
      <div className="space-y-4">
        {selectionPanel}
        {cartSection}
      </div>,
    )
  ) : (
    <>
      <div className="space-y-4">{children(selectionPanel)}</div>
      {cartSection}
    </>
  );
}
