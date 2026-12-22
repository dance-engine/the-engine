"use client";

import { hostedKey } from "./useHostedReturn";
import { useCheckoutPayment } from "./useCheckoutPayment";
import NextLink from "next/link";
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { useMemo, type FormEvent } from "react";
import type { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import { type PriceTier } from "./lib/eventPricing";
import { estimateDiscount, type DiscountPreview } from "./lib/discount";
import { useTicketCart } from "./contexts/TicketCartContext";
import {
  cardStyle,
  money,
  primaryButton,
  primaryStyle,
  stepLink,
  textAction,
  ticketCount,
} from "./checkoutStyles";
import OrderSummary, { ticketName, ticketPrice } from "./OrderSummary";
import TicketHolderForm from "./TicketHolderForm";
import BuyerDetailsFields from "./BuyerDetailsFields";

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
  const { entries, details } = useTicketCart();
  const {
    buyer,
    setBuyer,
    differentDetails,
    setDifferentDetails,
    holders,
    setHolders,
    editingHolders,
    setEditingHolders,
  } = details;
  const { paymentStarted, setPaymentStarted, session, setSession, loading, setLoading, error, setError, backToDetails } =
    useCheckoutPayment();
  const clientSecret = session?.clientSecret;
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

    // Only the embedded form needs the key: on "hosted", buyers go to Stripe's own page. Must match route.ts's default.
    if (!publishableKey && org.checkout_ui_mode !== "hosted") {
      setError("Checkout is temporarily unavailable.");
      return;
    }

    setLoading(true);
    setPaymentStarted(true);
    document.getElementById("checkout")?.scrollIntoView();
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 15000);
    let redirecting = false;
    try {
      const response = await fetch("/api/stripe/checkout_session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          ...orderRequest,
          cart: {
            entries, buyer,
            holders: Object.fromEntries(tickets.filter(t => differentDetails[t.id]).map(t => [t.id, holders[t.id]])),
            differentDetails, editingHolders,
          },
          couponCode: discountCode,
          cartValue: checkoutTotal,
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
      // The organisation pays on Stripe's hosted page (its checkout_ui_mode): go there, staying in the loading state.
      if (typeof data?.url === "string" && data.url) {
        try {
          sessionStorage.setItem(hostedKey(eventKsuid), JSON.stringify(data.hosted));
          window.location.assign(data.url);
          redirecting = true;
        } catch {
          await fetch("/api/stripe/checkout_session/expire", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ eventId: eventKsuid, hosted: data.hosted }),
          });
          throw new Error("Enable browser storage to continue to Stripe.");
        }
        return;
      }
      if (typeof data?.clientSecret !== "string" || typeof data.sessionId !== "string") {
        throw new Error("Invalid checkout session. Please try again.");
      }
      setSession({ sessionId: data.sessionId, clientSecret: data.clientSecret });
    } catch (caught) {
      setError(
        caught instanceof Error && caught.name !== "AbortError"
          ? caught.message
          : "Unable to start checkout. Please try again.",
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (!redirecting) setLoading(false);
    }
  };

  return (
    <section id="checkout" className="mt-4 scroll-mt-6">
      <ol className="mb-6 flex items-center gap-2 text-sm sm:gap-5">
        {/* Each stage is a link to it: back to the tickets, back to the details form, or on to payment (the form's submit). */}
        <li>
          {backHref ? (
            <NextLink
              href={backHref}
              className={stepLink}
              onNavigate={(navigation) => {
                if (!paymentStarted) return;
                navigation.preventDefault();
                void backToDetails(backHref);
              }}
            >
              ✓ Tickets
            </NextLink>
          ) : (
            "✓ Tickets"
          )}
        </li>
        <li aria-hidden>—</li>
        <li aria-current={!paymentStarted ? "step" : undefined} className={paymentStarted ? "" : "font-bold"}>
          {paymentStarted ? (
            <button type="button" className={stepLink} disabled={loading} onClick={() => backToDetails()}>
              ✓ Your details
            </button>
          ) : (
            "2. Your details"
          )}
        </li>
        <li aria-hidden>—</li>
        <li aria-current={paymentStarted ? "step" : undefined} className={paymentStarted ? "font-bold" : ""}>
          {paymentStarted ? (
            "3. Payment"
          ) : (
            <button type="submit" form="checkout-details" className={stepLink}>
              3. Payment
            </button>
          )}
        </li>
      </ol>
      {/* Payment step: from xl Stripe's form is alone at full width (its two-column layout shows the order); narrower,
          Stripe goes single-column and our order summary comes back beside it (stacked below lg). */}
      <div
        className={`grid gap-5 lg:gap-8 ${
          paymentStarted
            ? "lg:grid-cols-[minmax(0,30rem)_minmax(20rem,24rem)] xl:block"
            : "lg:grid-cols-[minmax(0,1.85fr)_minmax(20rem,1fr)]"
        }`}
      >
        {/* display: contents keeps OrderSummary a grid item; from xl on the payment step it's hidden. */}
        <div className={paymentStarted ? "contents xl:hidden" : "contents"}>
          <OrderSummary
            tickets={tickets}
            total={total}
            saving={estimate.kind === "saving" ? estimate.saving : 0}
            discountCode={discountCode}
            discountResetHref={paymentStarted ? undefined : discountResetHref}
            backHref={backHref}
          />
        </div>
        {paymentStarted ? (
          <div className="min-w-0">
            {loading ? <p className="text-sm">{session ? "Closing checkout…" : "Preparing secure payment form…"}</p> : null}
            {clientSecret && stripePromise && checkoutOptions ? (
              // Stripe paints the iframe in the theme's card colour (branding_settings), so it's a card: rounded like ours,
              // its left edge in line with the heading. From xl it's 992px, the narrowest at which Stripe keeps its two-column
              // layout (found by trying), so the card fits it; below xl Stripe centres its single column inside.
              // The padding below the iframe is painted in the light card colour in dark mode too, as that is what Stripe is sent.
              <div className="overflow-hidden rounded-xl bg-(--org-color-surface-light) pb-8 xl:pt-8 xl:max-w-[992px]">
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
                onClick={() => backToDetails()}
              >
                Back to details
              </button>
            ) : null}
          </div>
        ) : (
          <form id="checkout-details" className="min-w-0 space-y-6" onSubmit={startCheckout}>
            <BuyerDetailsFields value={buyer} onChange={setBuyer} />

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
