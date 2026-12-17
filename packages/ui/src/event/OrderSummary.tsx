"use client";

import NextLink from "next/link";
import { useState } from "react";
import type { CheckoutTicket } from "./EventCheckoutSection";
import { cardStyle, money, textAction, ticketCount } from "./checkoutStyles";

export function ticketName(ticket: CheckoutTicket) {
  return ticket.lineItems.map((item) => item.name).join(" + ");
}

export function ticketPrice(ticket: CheckoutTicket) {
  return ticket.lineItems.reduce((sum, item) => sum + (item.checkout_price || 0), 0);
}

export default function OrderSummary({
  tickets,
  total,
  discountCode,
  discountResetHref,
  backHref,
  saving,
}: {
  tickets: CheckoutTicket[];
  total: number;
  discountCode?: string;
  discountResetHref?: string;
  backHref?: string;
  saving: number;
}) {
  const groups = new Map<string, { ticket: CheckoutTicket; quantity: number }>();
  for (const ticket of tickets) {
    const row = groups.get(ticket.entryId);
    if (row) row.quantity++;
    else groups.set(ticket.entryId, { ticket, quantity: 1 });
  }
  const [expanded, setExpanded] = useState(false);
  return (
    <aside
      className="min-w-0 self-start rounded-xl p-4 lg:sticky lg:top-6 lg:col-start-2 lg:row-start-1 lg:max-h-[calc(100dvh-3rem)] lg:overflow-auto lg:p-6"
      style={cardStyle}
    >
      <h2 className="hidden text-xl font-bold lg:block">Order summary</h2>
      <button
        type="button"
        className="flex w-full cursor-pointer items-center justify-between gap-2 text-left lg:hidden"
        aria-expanded={expanded}
        aria-controls="order-lines"
        onClick={() => setExpanded(!expanded)}
      >
        <span>
          <strong>Order summary</strong>
          <span className="block text-sm">{ticketCount(tickets.length)}</span>
        </span>
        <strong>
          {money(total)} <span aria-hidden>{expanded ? "−" : "+"}</span>
        </strong>
      </button>
      <div id="order-lines" className={expanded ? "block" : "hidden lg:block"}>
        <ul className="my-4 space-y-3">
          {Array.from(groups.values(), ({ ticket, quantity }) => (
            <li key={ticket.id} className="flex items-start justify-between gap-3 text-sm">
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <strong>
                  {quantity} × {ticketName(ticket)}
                </strong>
                <span className="block">
                  {ticket.tier === "student" ? "Student" : "Standard"} · {money(ticketPrice(ticket))} each
                </span>
              </span>
              <span className="font-semibold tabular-nums">{money(quantity * ticketPrice(ticket))}</span>
            </li>
          ))}
        </ul>
        {discountCode && (
          <div className="mb-4 flex flex-wrap justify-between gap-2 text-sm">
            <span className="[overflow-wrap:anywhere]">
              Code {discountCode} {saving > 0 && "−" + money(saving)}
            </span>
            {discountResetHref && (
              <NextLink href={discountResetHref} className={textAction}>
                Remove code
              </NextLink>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-(--area-card-border) pt-4">
          <span>{ticketCount(tickets.length)}</span>
          <strong className="text-lg">Total {money(total)}</strong>
        </div>
        {backHref && (
          <NextLink href={backHref} className={textAction + " mt-4 inline-block"}>
            Edit cart
          </NextLink>
        )}
      </div>
    </aside>
  );
}
