"use client";

import NextLink from "next/link";
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { useMemo, useState, type FormEvent } from "react";
import type { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import { formatPounds, type PriceTier } from "./lib/eventPricing";
import { estimateDiscount, type DiscountPreview } from "./lib/discount";
import { TicketIcon } from "./Icons";
import TicketHolderForm, { type TicketHolderDetails } from "./TicketHolderForm";

type CheckoutLineItem = (ItemType | BundleTypeExtended) & {
  checkout_price?: number;
  checkout_price_id?: string;
  checkout_price_name?: string;
};

export type CheckoutTicket = {
  id: string;
  label: string;
  tier: PriceTier;
  lineItems: CheckoutLineItem[];
  includedCount: number;
};

type BuyerDetails = TicketHolderDetails & { phone: string };

const inputClassName =
  "mt-1 block w-full rounded-md border border-(--area-card-border) bg-(--area-card) px-3 py-2 text-base text-(--area-card-text) shadow-sm focus:border-(--brand-primary) focus:outline-none focus:ring-2 focus:ring-(--brand-primary)";
const cardStyle = { backgroundColor: "var(--area-card)", color: "var(--area-card-text)" };
const primaryButton =
  "inline-flex cursor-pointer items-center justify-center rounded-lg px-5 py-3 text-base font-semibold shadow-[0_16px_30px_rgba(0,0,0,0.22)] transition hover:scale-[1.01] disabled:cursor-wait disabled:opacity-60";
const primaryStyle = { backgroundColor: "var(--brand-primary)", color: "var(--brand-primary-text)" };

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
    () => publishableKey ? loadStripe(publishableKey, { stripeAccount: accountId }) : null,
    [accountId, publishableKey],
  );
  const [buyer, setBuyer] = useState<BuyerDetails>({ name: "", email: "", phone: "" });
  const [differentDetails, setDifferentDetails] = useState<Record<string, boolean>>({});
  const [holders, setHolders] = useState<Record<string, TicketHolderDetails>>({});
  const [paymentStarted, setPaymentStarted] = useState(false);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const checkoutOptions = useMemo(() => clientSecret ? { clientSecret } : null, [clientSecret]);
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

    setLoading(true);
    const controller = new AbortController();
    let timeoutId = window.setTimeout(() => controller.abort(), 15000);
    try {
      const validation = await fetch("/api/checkout/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify(orderRequest),
      });
      if (!validation.ok) {
        const data = await validation.json().catch(() => null);
        throw new Error(typeof data?.message === "string"
          ? data.message : "Unable to validate your order. Please try again.");
      }

      // The existing payment endpoint fulfils one ticket. Keep it guarded until Phase 4.
      if (tickets.length > 1) {
        setError("Order validated. Multi-ticket payment will be connected in a later phase.");
        return;
      }
      if (!publishableKey) {
        setError("Checkout is temporarily unavailable.");
        return;
      }

      const attendee = orderRequest.tickets[0]?.holder;
      if (!attendee) throw new Error("Please select at least one ticket.");
      window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => controller.abort(), 15000);
      setPaymentStarted(true);
      const response = await fetch("/api/stripe/checkout_session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          accountId,
          org,
          couponCode: discountCode,
          lineItems,
          cartValue: checkoutTotal,
          embedded: true,
          buyerDetails: buyer,
          ticketDetails: attendee,
        }),
      });
      if (!response.ok) {
        const errorBody = await response.json().catch(() => null);
        throw new Error(typeof errorBody?.message === "string"
          ? errorBody.message : "Unable to start checkout. Please try again.");
      }
      const data = await response.json();
      if (typeof data.clientSecret !== "string") {
        throw new Error("The checkout session did not include a client secret.");
      }
      setClientSecret(data.clientSecret);
    } catch (caught) {
      setError(caught instanceof Error && caught.name !== "AbortError"
        ? caught.message : "Unable to start checkout. Please try again.");
    } finally {
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  return (
    <section id="checkout" className="mt-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--area-page-border) px-4 py-3">
        <div>
          <p className="text-sm text-(--area-page-muted)">
            {tickets.length} {tickets.length === 1 ? "ticket" : "tickets"}
            {discountCode ? ` · Code ${discountCode}` : ""}
          </p>
          {discountCode && discountResetHref ? (
            <NextLink href={discountResetHref} className="text-sm underline">Remove code</NextLink>
          ) : null}
        </div>
        <p className="text-lg font-bold">Total {formatPounds(total)}</p>
      </div>

      {paymentStarted ? (
        <div className="rounded-lg p-5 sm:p-6" style={cardStyle}>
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
          {error ? <p className="mt-4 text-sm" role="alert">{error}</p> : null}
          {!loading ? (
            <button type="button" className="mt-4 text-sm font-semibold underline" onClick={() => {
              setPaymentStarted(false);
              setClientSecret(null);
              setError(null);
            }}>Back to details</button>
          ) : null}
        </div>
      ) : (
        <form className="space-y-6" onSubmit={startCheckout}>
          <section className="space-y-4 rounded-lg p-5 sm:p-6" style={cardStyle}>
            <h2 className="text-xl font-bold">Buyer details</h2>
            <label className="block text-sm font-medium" htmlFor="buyer-name">
              Full name
              <input id="buyer-name" name="buyerName" autoComplete="name" required minLength={2}
                maxLength={255} value={buyer.name} className={inputClassName}
                onChange={(event) => setBuyer({ ...buyer, name: event.target.value })} />
            </label>
            <label className="block text-sm font-medium" htmlFor="buyer-email">
              Email address
              <input id="buyer-email" name="buyerEmail" type="email" autoComplete="email" required
                maxLength={255} value={buyer.email} className={inputClassName}
                onChange={(event) => setBuyer({ ...buyer, email: event.target.value })} />
            </label>
            <label className="block text-sm font-medium" htmlFor="buyer-phone">
              Phone number
              <input id="buyer-phone" name="buyerPhone" type="tel" autoComplete="tel" required
                maxLength={32} value={buyer.phone} className={inputClassName}
                onChange={(event) => setBuyer({ ...buyer, phone: event.target.value })} />
            </label>
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="text-xl font-bold">Ticket details</h2>
              <p className="mt-1 text-sm text-(--area-page-muted)">
                Check each ticket and choose who it is for.
              </p>
            </div>
            {tickets.map((ticket) => {
              const useBuyer = !differentDetails[ticket.id];
              const ticketTotal = ticket.lineItems.reduce((sum, item) => sum + (item.checkout_price || 0), 0);
              return (
                <div key={ticket.id} className="space-y-4 rounded-lg p-5 sm:p-6" style={cardStyle}>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-lg font-bold">{ticket.label}</h3>
                    <p className="shrink-0 font-semibold">{formatPounds(ticketTotal)}</p>
                  </div>
                  <div>
                    <p className="font-semibold">{ticket.lineItems.map((item) => item.name).join(" + ")}</p>
                    {ticket.includedCount > 0 ? (
                      <p className="mt-1 text-sm text-(--area-card-muted)">
                        Includes {ticket.includedCount} ticket {ticket.includedCount === 1 ? "option" : "options"}
                      </p>
                    ) : null}
                  </div>
                  <label className="flex w-fit cursor-pointer items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={useBuyer}
                      aria-expanded={!useBuyer}
                      aria-controls={`holder-details-${ticket.id}`}
                      className="h-5 w-5 cursor-pointer appearance-none rounded-full border border-(--area-card-border) checked:border-(--brand-primary) checked:bg-(--brand-primary) checked:shadow-[inset_0_0_0_3px_var(--area-card)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-primary)"
                      onChange={() => setDifferentDetails((current) => ({ ...current, [ticket.id]: useBuyer }))}
                    />
                    Same as buyer
                  </label>
                  <div id={`holder-details-${ticket.id}`} hidden={useBuyer}>
                    {!useBuyer ? (
                      <TicketHolderForm
                        id={`holder-${ticket.id}`}
                        value={holders[ticket.id] || { name: "", email: "" }}
                        onChange={(value) => setHolders((current) => ({ ...current, [ticket.id]: value }))}
                      />
                    ) : null}
                  </div>
                </div>
              );
            })}
          </section>

          {error ? <p className="text-sm" role="alert">{error}</p> : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {backHref ? (
              <NextLink href={backHref} className="rounded-lg border border-(--area-page-border) px-4 py-3 text-sm font-semibold">
                Back to event
              </NextLink>
            ) : null}
            <button type="submit" disabled={loading} className={primaryButton} style={primaryStyle}>
              Continue to payment
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
