"use client";

import NextLink from "next/link";
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { useMemo, useState, type FormEvent } from "react";
import type { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import { type PriceTier } from "./lib/eventPricing";
import { estimateDiscount, type DiscountPreview } from "./lib/discount";
import { TicketIcon } from "./Icons";
import { useTicketCart } from "./contexts/TicketCartContext";
import {
  cardStyle,
  inputClassName,
  money,
  primaryButton,
  primaryStyle,
  textAction,
  ticketCount,
} from "./checkoutStyles";
import OrderSummary, { ticketName, ticketPrice } from "./OrderSummary";
import TicketHolderForm from "./TicketHolderForm";

type CheckoutLineItem = (ItemType | BundleTypeExtended) & {
  checkout_price?: number;
  checkout_price_id?: string;
  checkout_price_name?: string;
};

export type CheckoutTicket = {
  id: string;
  entryId: string;
  tier: PriceTier;
  lineItems: CheckoutLineItem[];
  inclusions: string[];
};

export default function EventCheckoutSection({
  org,
  eventKsuid,
  tickets,
  lineItems,
  checkoutTotal,
  discountCode,
  discount,
  backHref,
  discountResetHref,
}: {
  org: OrganisationType;
  eventKsuid: string;
  tickets: CheckoutTicket[];
  lineItems: CheckoutLineItem[];
  checkoutTotal: number;
  discountCode?: string;
  discount?: DiscountPreview;
  backHref?: string;
  discountResetHref?: string;
}) {
  const accountId = org.account_id || "acct_1Ry9rvDqtDds31FK";
  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
  const stripePromise = useMemo(
    () => (publishableKey ? loadStripe(publishableKey, { stripeAccount: accountId }) : null),
    [accountId, publishableKey],
  );
  const {
    buyer,
    setBuyer,
    differentDetails,
    setDifferentDetails,
    holders,
    setHolders,
    editingHolders,
    setEditingHolders,
  } = useTicketCart().details;
  const [paymentStarted, setPaymentStarted] = useState(false);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const checkoutOptions = useMemo(() => (clientSecret ? { clientSecret } : null), [clientSecret]);
  const estimate = estimateDiscount(discount, lineItems);
  const total = estimate.kind === "saving" ? estimate.total : checkoutTotal;

  const startCheckout = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!tickets.length) {
      setError("Please select at least one ticket.");
      return;
    }

    const orderRequest = {
      event_ksuid: eventKsuid,
      buyer,
      tickets: tickets.map((ticket) => ({
        ticket_id: ticket.id,
        tier: ticket.tier,
        products: ticket.lineItems.map((item) => ({
          ksuid: item.ksuid,
          entity_type: item.entity_type,
        })),
        holder: differentDetails[ticket.id]
          ? holders[ticket.id] || { name: "", email: "" }
          : { name: buyer.name, email: buyer.email },
      })),
    };

    if (!publishableKey) {
      setError("Checkout is temporarily unavailable.");
      return;
    }

    setLoading(true);
    setPaymentStarted(true);
    document.getElementById("checkout")?.scrollIntoView();
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch("/api/stripe/checkout_session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          ...orderRequest,
          couponCode: discountCode,
          cartValue: checkoutTotal,
          embedded: true,
        }),
      });
      if (!response.ok) {
        const errorBody = await response.json().catch(() => null);
        throw new Error(
          typeof errorBody?.message === "string"
            ? errorBody.message
            : "Unable to start checkout. Please try again.",
        );
      }
      const data = await response.json();
      if (typeof data.clientSecret !== "string") {
        throw new Error("The checkout session did not include a client secret.");
      }
      setClientSecret(data.clientSecret);
    } catch (caught) {
      setError(
        caught instanceof Error && caught.name !== "AbortError"
          ? caught.message
          : "Unable to start checkout. Please try again.",
      );
    } finally {
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  return (
    <section id="checkout" className="mt-4 scroll-mt-6">
      <ol className="mb-6 flex items-center gap-2 text-sm sm:gap-5">
        <li>✓ Tickets</li>
        <li aria-hidden>—</li>
        <li aria-current={!paymentStarted ? "step" : undefined} className={paymentStarted ? "" : "font-bold"}>
          {paymentStarted ? "✓" : "2."} Your details
        </li>
        <li aria-hidden>—</li>
        <li aria-current={paymentStarted ? "step" : undefined} className={paymentStarted ? "font-bold" : ""}>
          3. Payment
        </li>
      </ol>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.85fr)_minmax(20rem,1fr)] lg:gap-8">
        <OrderSummary
          tickets={tickets}
          total={total}
          saving={estimate.kind === "saving" ? estimate.saving : 0}
          discountCode={discountCode}
          discountResetHref={paymentStarted ? undefined : discountResetHref}
          backHref={backHref}
        />
        {paymentStarted ? (
          <div className="min-w-0 rounded-xl p-4 sm:p-6" style={cardStyle}>
            <div className="flex items-center gap-3">
              <TicketIcon className="h-5 w-5" />
              <h2 className="text-lg font-bold">Secure checkout</h2>
            </div>
            {loading ? <p className="mt-4 text-sm">Preparing secure payment form…</p> : null}
            {clientSecret && stripePromise && checkoutOptions ? (
              <div className="mt-6">
                <EmbeddedCheckoutProvider stripe={stripePromise} options={checkoutOptions}>
                  <EmbeddedCheckout />
                </EmbeddedCheckoutProvider>
              </div>
            ) : null}
            {error ? (
              <p className="mt-4 text-sm" role="alert">
                {error}
              </p>
            ) : null}
            {!loading ? (
              <button
                type="button"
                className="mt-4 text-sm font-semibold underline"
                onClick={() => {
                  setPaymentStarted(false);
                  setClientSecret(null);
                  setError(null);
                }}
              >
                Back to details
              </button>
            ) : null}
          </div>
        ) : (
          <form className="min-w-0 space-y-6" onSubmit={startCheckout}>
            <section className="space-y-4 min-w-0 rounded-xl p-4 sm:p-6" style={cardStyle}>
              <div>
                <h2 className="text-xl font-bold">Buyer details</h2>
                <p className="mt-1 text-sm">We’ll use these details to contact you about your order.</p>
              </div>
              <label className="block text-sm font-medium" htmlFor="buyer-name">
                Full name
                <input
                  id="buyer-name"
                  name="buyerName"
                  autoComplete="name"
                  required
                  minLength={2}
                  maxLength={255}
                  value={buyer.name}
                  className={inputClassName}
                  onChange={(event) => setBuyer({ ...buyer, name: event.target.value })}
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium" htmlFor="buyer-email">
                  Email address
                  <input
                    id="buyer-email"
                    name="buyerEmail"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={255}
                    value={buyer.email}
                    className={inputClassName}
                    onChange={(event) => setBuyer({ ...buyer, email: event.target.value })}
                  />
                </label>
                <label className="block text-sm font-medium" htmlFor="buyer-phone">
                  Phone number
                  <input
                    id="buyer-phone"
                    name="buyerPhone"
                    type="tel"
                    autoComplete="tel"
                    required
                    maxLength={32}
                    value={buyer.phone}
                    className={inputClassName}
                    onChange={(event) => setBuyer({ ...buyer, phone: event.target.value })}
                  />
                </label>
              </div>
            </section>

            <section className="space-y-3">
              <h2 className="text-xl font-bold">Ticket holders</h2>
              <p className="text-sm">
                Each ticket will be emailed to its holder. Use your details or enter someone else’s.
              </p>
              {tickets.map((ticket, index) => {
                const useBuyer = !differentDetails[ticket.id];
                const holder = useBuyer ? buyer : holders[ticket.id];
                const open = Boolean(editingHolders[ticket.id]);
                const setOpen = (expanded: boolean) =>
                  setEditingHolders((current) => ({ ...current, [ticket.id]: expanded }));
                const title = `${index + 1}. ${ticketName(ticket)}`;
                return (
                  <section
                    key={ticket.id}
                    aria-label={title}
                    className="min-w-0 rounded-xl p-4 sm:p-5"
                    style={cardStyle}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-bold [overflow-wrap:anywhere]">{title}</h3>
                      <strong>{money(ticketPrice(ticket))}</strong>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 text-sm">
                      <span>{ticket.tier === "student" ? "Student" : "Standard"}</span>
                      {!!ticket.inclusions.length && (
                        <details className="min-w-0">
                          <summary className="cursor-pointer underline underline-offset-4">
                            View inclusions ({ticket.inclusions.length})
                          </summary>
                          <ul className="my-2 max-h-52 list-disc overflow-auto pl-5 [overflow-wrap:anywhere]">
                            {ticket.inclusions.map((name, i) => (
                              <li key={i}>{name}</li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-3 border-t border-(--area-card-border) pt-2 text-sm">
                      <div className="min-w-0 [overflow-wrap:anywhere]">
                        <p className="font-semibold">
                          {holder?.name || (useBuyer ? "Use buyer details" : "Ticket holder")}{" "}
                          {useBuyer && holder?.name && <span className="font-normal">· Buyer</span>}
                        </p>
                        {holder?.email && <p>{holder.email}</p>}
                      </div>
                      {!open && (
                        <button
                          type="button"
                          aria-expanded={false}
                          aria-controls={`recipient-${ticket.id}`}
                          aria-label={`Change · Ticket ${index + 1}`}
                          className={textAction + " min-h-11"}
                          onClick={() => {
                            if (useBuyer) setDifferentDetails((current) => ({ ...current, [ticket.id]: true }));
                            setOpen(true);
                          }}
                        >
                          Change
                        </button>
                      )}
                    </div>
                    <fieldset id={`recipient-${ticket.id}`} hidden={!open} className="space-y-3">
                      {open && (
                        <>
                          <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm font-medium">
                            <input
                              type="checkbox"
                              checked={useBuyer}
                              className="size-5 accent-(--brand-primary)"
                              onChange={() =>
                                setDifferentDetails((current) => ({ ...current, [ticket.id]: useBuyer }))
                              }
                            />
                            Use buyer details
                          </label>
                          {!useBuyer && (
                            <TicketHolderForm
                              id={`holder-${ticket.id}`}
                              value={holders[ticket.id] || { name: "", email: "" }}
                              onChange={(value) => setHolders((current) => ({ ...current, [ticket.id]: value }))}
                            />
                          )}
                          <button
                            type="button"
                            className={textAction + " min-h-11"}
                            aria-label={`Done · Ticket ${index + 1}`}
                            onClick={(e) => {
                              const fields = e.currentTarget.closest("fieldset")?.querySelectorAll("input");
                              if (fields && Array.from(fields).every((field) => field.reportValidity()))
                                setOpen(false);
                            }}
                          >
                            Done
                          </button>
                        </>
                      )}
                    </fieldset>
                  </section>
                );
              })}
            </section>

            {error && (
              <p className="text-sm" role="alert">
                {error}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-(--area-page-border) pt-4">
              <div>
                <p className="text-sm">{ticketCount(tickets.length)}</p>
                <strong className="text-xl">Total {money(total)}</strong>
              </div>
              <button
                type="submit"
                disabled={loading}
                className={primaryButton + " w-full sm:w-auto"}
                style={primaryStyle}
              >
                Continue to payment →
              </button>
            </div>
            {backHref && (
              <NextLink href={backHref} className={textAction + " inline-block"}>
                Back to tickets
              </NextLink>
            )}
          </form>
        )}
      </div>
    </section>
  );
}
