"use client";

import NextLink from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { useMemo, useState, type FormEvent } from "react";
import { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import { OrganisationType } from "@dance-engine/schemas/organisation";
import { formatPounds } from "./lib/eventPricing";
import { estimateDiscount, type DiscountPreview } from "./lib/discount";
import { TicketIcon } from "./Icons";

type CheckoutLineItem = (ItemType | BundleTypeExtended) & {
  checkout_price?: number;
  checkout_price_id?: string;
  checkout_price_name?: string;
};

type BuyerDetails = {
  name: string;
  email: string;
  phone: string;
};

type TicketDetails = {
  name: string;
  email: string;
};

type CheckoutStep = 
  | "summary"
  | "buyer"
  | "ticket"
  | "payment";

// Theme colours, so the fields suit light and dark cards alike.
const inputClassName =
  "mt-1 block w-full rounded-md border border-(--area-card-border) bg-(--area-card) px-3 py-2 text-base text-(--area-card-text) shadow-sm focus:border-(--brand-primary) focus:outline-none focus:ring-2 focus:ring-(--brand-primary)";

export default function EventCheckoutSection({
  org,
  lineItems,
  checkoutTotal,
  savings,
  highlightedPassLabel,
  salesDisabled = false,
  discountCode,
  discount,
  compact = false,
  checkoutHref,
  backHref,
  discountResetHref,
}: {
  /** Promotion code from the event URL (?code=), applied in Stripe Checkout. */
  discountCode?: string;
  /** Stripe's details for discountCode, used to show the saving. */
  discount?: DiscountPreview;
  org: OrganisationType;
  lineItems: CheckoutLineItem[];
  checkoutTotal: number;
  savings: number;
  highlightedPassLabel: string;
  /** Show the order summary but keep the buy button disabled (preview of a draft event). */
  salesDisabled?: boolean;
  /** One narrow column (e.g. under the pass selector, beside the passes) rather than the full-width layout. */
  compact?: boolean;
  /** Navigate to the event checkout page when supplied. */
  checkoutHref?: string;
  /** Return to the event from the dedicated checkout page. */
  backHref?: string;
  discountResetHref?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const accountId = org.account_id || "acct_1Ry9rvDqtDds31FK";
  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
  const stripePromise = useMemo(
    () =>
      publishableKey
        ? loadStripe(publishableKey, { stripeAccount: accountId })
        : null,
    [accountId, publishableKey],
  );
  const [checkoutSession, setCheckoutSession] = useState<{
    clientSecret: string;
    selectionKey: string;
  } | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutStep, setCheckoutStep] = useState<CheckoutStep>(backHref ? "buyer" : "summary")
  const [buyerDetails, setBuyerDetails] = useState<BuyerDetails>({
    name: "",
    email: "",
    phone: "",
  });
  const [ticketDetails, setTicketDetails] = useState<TicketDetails>({
    name: "",
    email: "",
  });
  const [ticketMatchesBuyer, setTicketMatchesBuyer] = useState(true);
  const selectionKey = JSON.stringify({
    items: lineItems.map((item) => [item.ksuid, item.checkout_price_id]),
    couponCode: discountCode,
    checkoutTotal,
  });
  const checkoutMatchesSelection = checkoutSession?.selectionKey === selectionKey;
  const clientSecret =
    checkoutMatchesSelection
      ? checkoutSession.clientSecret
      : null;
  const visibleCheckoutStep =
    checkoutStep === "payment" && checkoutSession && !checkoutMatchesSelection
      ? "summary"
      : checkoutStep;
  const checkoutOptions = useMemo(
    () => (clientSecret ? { clientSecret } : null),
    [clientSecret],
  );
  const estimate = estimateDiscount(discount, lineItems);
  const discountApplies =
    lineItems.length > 0 && estimate.kind === "saving" && estimate.saving > 0;

  const startCheckout = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!publishableKey) {
      setCheckoutError("Checkout is temporarily unavailable.");
      setCheckoutStep("payment");
      return;
    }

    setCheckoutLoading(true);
    setCheckoutError(null);
    setCheckoutStep("payment");
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 15000);

    try {
      const attendee = ticketMatchesBuyer
        ? { name: buyerDetails.name, email: buyerDetails.email }
        : ticketDetails;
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
          buyerDetails,
          ticketDetails: attendee,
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
      setCheckoutSession({ clientSecret: data.clientSecret, selectionKey });
    } catch (error) {
      setCheckoutError(
        error instanceof Error && error.name !== "AbortError"
          ? error.message
          : "Unable to start checkout. Please try again.",
      );
    } finally {
      window.clearTimeout(timeoutId);
      setCheckoutLoading(false);
    }
  };
  return (
    <section id="checkout" className={compact ? undefined : "p-6"}>
      <div className={compact ? "grid gap-4" : backHref ? "grid gap-8" : "grid gap-8 lg:grid-cols-[1.2fr_0.8fr]"}>
        <div>
          {compact ? null : (
            <p
              className="text-xs font-semibold uppercase tracking-[0.28em]"
              style={{ color: "var(--area-page-muted)" }}
            >
              Checkout
            </p>
          )}
          <h2
            className={compact ? "text-xl font-black tracking-tight" : "mt-2 text-3xl font-black tracking-tight"}
            style={{ color: "var(--area-page-text)" }}
          >
            Your order summary
          </h2>

          {lineItems.length > 0 ? (
            <div className={compact ? "mt-3 space-y-2" : "mt-6 space-y-3"}>
              {lineItems.map((item) => (
                <div
                  key={item.ksuid}
                  className={`flex items-start justify-between gap-4 ${compact ? "px-3 py-2" : "px-4 py-4"}`}
                  style={{ backgroundColor: "var(--area-card)", color: "var(--area-card-text)" }}
                >
                  <div>
                    <p
                      className="text-base font-semibold"
                      style={{ color: "var(--area-card-text)" }}
                    >
                      {item.name}
                    </p>
                    <p
                      className="mt-1 text-xs font-semibold uppercase tracking-[0.24em]"
                      style={{ color: "var(--area-card-muted)" }}
                    >
                      {item.entity_type === "BUNDLE" ? "Bundle" : "Item"}
                      {item.checkout_price_name !== "Default" &&
                        ` · ${item.checkout_price_name}`}
                    </p>
                    {!compact &&
                    item.entity_type === "BUNDLE" &&
                    (item as BundleTypeExtended).includes?.length ? (
                      <p
                        className="mt-2 text-sm"
                        style={{ color: "var(--area-card-muted)" }}
                      >
                        Includes {(item as BundleTypeExtended).includes.length}{" "}
                        ticket option
                        {(item as BundleTypeExtended).includes.length > 1
                          ? "s"
                          : ""}
                      </p>
                    ) : null}
                  </div>
                  <p
                    className="text-lg font-black"
                    style={{ color: "var(--area-card-text)" }}
                  >
                    {formatPounds(item.checkout_price || 0)}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div
              className={compact ? "mt-3 p-3 text-sm" : "mt-6 p-6 text-sm"}
              style={{
                backgroundColor: "var(--area-card)",
                color: "var(--area-card-muted)",
              }}
            >
              {compact
                ? "Select a pass or item to start your order."
                : "Select a pass or item above to start your order."}
            </div>
          )}
          {backHref ? (
            <div className="mt-6" style={{ color: "var(--area-page-text)" }}>
              <p className="text-sm">Total price</p>
              <p className="text-3xl font-black">
                {formatPounds(discountApplies && estimate.kind === "saving" ? estimate.total : checkoutTotal)}
              </p>
              {discountCode ? (
                <p className="mt-2 text-sm">
                  Code {discountCode}{" · "}
                  <NextLink href={discountResetHref || pathname} className="underline">
                    Remove code
                  </NextLink>
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div
          className={compact ? "p-4" : "p-6"}
          style={{ backgroundColor: "var(--area-card)", color: "var(--area-card-text)" }}
        >
          {visibleCheckoutStep === "buyer" ? (
            <>
              <p className="text-xs font-semibold uppercase tracking-[0.28em]">
                Buyer details
              </p>
              <p className="mt-2 text-sm text-(--area-card-muted)">
                Enter the contact details for the person purchasing these tickets.
              </p>
              <form
                className={compact ? "mt-4 space-y-3" : "mt-6 space-y-4"}
                onSubmit={(event) => {
                  event.preventDefault();
                  setCheckoutError(null);
                  setCheckoutStep("ticket");
                }}
              >
                <label className="block text-sm font-medium" htmlFor="buyer-name">
                  Full name
                  <input
                    id="buyer-name"
                    name="buyerName"
                    autoComplete="name"
                    required
                    minLength={2}
                    maxLength={255}
                    value={buyerDetails.name}
                    onChange={(event) =>
                      setBuyerDetails({ ...buyerDetails, name: event.target.value })
                    }
                    className={inputClassName}
                  />
                </label>
                <label className="block text-sm font-medium" htmlFor="buyer-email">
                  Email address
                  <input
                    id="buyer-email"
                    name="buyerEmail"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={255}
                    value={buyerDetails.email}
                    onChange={(event) =>
                      setBuyerDetails({ ...buyerDetails, email: event.target.value })
                    }
                    className={inputClassName}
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
                    value={buyerDetails.phone}
                    onChange={(event) =>
                      setBuyerDetails({ ...buyerDetails, phone: event.target.value })
                    }
                    className={inputClassName}
                  />
                </label>
                <div className="flex justify-between gap-3 pt-2">
                  {backHref ? (
                    <NextLink
                      href={backHref}
                      className="rounded-lg border border-(--area-card-border) px-4 py-3 text-sm font-semibold"
                    >
                      Back to event
                    </NextLink>
                  ) : (
                    <button
                      type="button"
                      className="rounded-lg border border-(--area-card-border) px-4 py-3 text-sm font-semibold"
                      onClick={() => setCheckoutStep("summary")}
                    >
                      Back to order
                    </button>
                  )}
                  <button
                    type="submit"
                    className="rounded-lg px-5 py-3 text-sm font-semibold"
                    style={{
                      backgroundColor: "var(--brand-primary)",
                      color: "var(--brand-primary-text)",
                    }}
                  >
                    Continue
                  </button>
                </div>
              </form>
            </>
          ) : visibleCheckoutStep === "ticket" ? (
            <>
              <p className="text-xs font-semibold uppercase tracking-[0.28em]">
                Ticket details
              </p>
              <p className="mt-2 text-sm text-(--area-card-muted)">
                These details will appear on the ticket and receive its email.
              </p>
              <form className={compact ? "mt-4 space-y-3" : "mt-6 space-y-4"} onSubmit={startCheckout}>
                <label className="flex items-start gap-3 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={ticketMatchesBuyer}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setTicketMatchesBuyer(checked);
                      setTicketDetails(
                        checked
                          ? { name: buyerDetails.name, email: buyerDetails.email }
                          : { name: "", email: "" },
                      );
                    }}
                    className="mt-1 h-4 w-4"
                  />
                  Use buyer details for this ticket
                </label>
                {!ticketMatchesBuyer ? (
                  <>
                    <label className="block text-sm font-medium" htmlFor="ticket-name">
                      Ticket holder name
                      <input
                        id="ticket-name"
                        name="ticketName"
                        autoComplete="name"
                        required
                        minLength={2}
                        maxLength={255}
                        value={ticketDetails.name}
                        onChange={(event) =>
                          setTicketDetails({ ...ticketDetails, name: event.target.value })
                        }
                        className={inputClassName}
                      />
                    </label>
                    <label className="block text-sm font-medium" htmlFor="ticket-email">
                      Ticket holder email
                      <input
                        id="ticket-email"
                        name="ticketEmail"
                        type="email"
                        autoComplete="email"
                        required
                        maxLength={255}
                        value={ticketDetails.email}
                        onChange={(event) =>
                          setTicketDetails({ ...ticketDetails, email: event.target.value })
                        }
                        className={inputClassName}
                      />
                    </label>
                  </>
                ) : (
                  <p className="rounded-md border border-(--area-card-border) p-3 text-sm text-(--area-card-text)">
                    Ticket for {buyerDetails.name} · {buyerDetails.email}
                  </p>
                )}
                <div className="flex justify-between gap-3 pt-2">
                  <button
                    type="button"
                    className="rounded-lg border border-(--area-card-border) px-4 py-3 text-sm font-semibold"
                    onClick={() => setCheckoutStep("buyer")}
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={checkoutLoading}
                    className="rounded-lg px-5 py-3 text-sm font-semibold disabled:cursor-wait disabled:opacity-60"
                    style={{
                      backgroundColor: "var(--brand-primary)",
                      color: "var(--brand-primary-text)",
                    }}
                  >
                    {checkoutLoading ? "Preparing checkout…" : "Continue to payment"}
                  </button>
                </div>
              </form>
              {checkoutError ? (
                <p className="mt-3 text-sm text-red-700" role="alert">
                  {checkoutError}
                </p>
              ) : null}
            </>
          ) : visibleCheckoutStep === "payment" && clientSecret && stripePromise && checkoutOptions ? (

            <>
              <div className="flex items-center gap-3">
                <TicketIcon className="h-5 w-5" />
                <p className="text-xs font-semibold uppercase tracking-[0.28em]">
                  Secure checkout
                </p>
              </div>
              <div className="mt-6">
                <EmbeddedCheckoutProvider
                  stripe={stripePromise}
                  options={checkoutOptions}
                >
                  <EmbeddedCheckout />
                </EmbeddedCheckoutProvider>
              </div>
            </>
          ) : visibleCheckoutStep === "payment" ? (
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.28em]">
                Secure checkout
              </p>
              {checkoutLoading ? (
                <p className="mt-4 text-sm text-(--area-card-muted)">Preparing secure payment form…</p>
              ) : (
                <>
                  <p className="mt-4 text-sm text-red-700" role="alert">
                    {checkoutError || "Unable to start checkout. Please try again."}
                  </p>
                  <button
                    type="button"
                    className="mt-5 rounded-lg border border-(--area-card-border) px-4 py-3 text-sm font-semibold"
                    onClick={() => {
                      setCheckoutError(null);
                      setCheckoutStep("ticket");
                    }}
                  >
                    Back to ticket details
                  </button>
                </>
              )}
            </div>
          ) : (
            <>
              {compact ? null : (
                <div className="flex items-center gap-3">
                  <TicketIcon className="h-5 w-5" />
                  <p className="text-xs font-semibold uppercase tracking-[0.28em]">
                    Ready to buy
                  </p>
                </div>
              )}

              <div className={compact ? "space-y-4" : "mt-8 space-y-4"}>
                <div className={compact ? undefined : "p-4"}>
                  {discountApplies && estimate.kind === "saving" ? (
                    <dl className="mb-4 space-y-1 border-b border-(--area-card-border) pb-4 text-sm">
                      <div className="flex justify-between">
                        <dt>Subtotal</dt>
                        <dd>{formatPounds(checkoutTotal)}</dd>
                      </div>
                      <div className="flex justify-between font-semibold text-emerald-600">
                        <dt>
                          Code {discountCode}
                          {estimate.partial ? (
                            <span className="font-normal"> (eligible items)</span>
                          ) : null}
                        </dt>
                        <dd>−{formatPounds(estimate.saving)}</dd>
                      </div>
                    </dl>
                  ) : null}
                  <p className="text-sm">Total price</p>
                  <p className={`mt-1 font-black ${compact ? "text-3xl" : "text-4xl"}`}>
                    {formatPounds(
                      discountApplies && estimate.kind === "saving"
                        ? estimate.total
                        : checkoutTotal,
                    )}
                  </p>
                  {savings > 0 ? (
                    <p className="mt-2 text-sm font-semibold text-emerald-600">
                      This bundle saves {formatPounds(savings)}
                      {discountApplies ? " before discount" : ""}
                    </p>
                  ) : null}
                  {discountCode ? (
                    <p className="mt-2 text-sm">
                      {discountApplies ? null : estimate.kind === "restricted" ? (
                        <span className="font-semibold text-emerald-600">
                          Code {discountCode}
                          {estimate.percentOff ? ` gives ${estimate.percentOff}% off` : " applies to"} eligible
                          items at checkout.
                        </span>
                      ) : estimate.kind === "notEligible" ? (
                        <>
                          Code <span className="font-semibold">{discountCode}</span> doesn&apos;t
                          apply to the selected items.
                        </>
                      ) : estimate.kind === "minimum" ? (
                        <>
                          Code <span className="font-semibold">{discountCode}</span> needs
                          an order value of {formatPounds(estimate.minimumAmount)} or more.
                        </>
                      ) : estimate.kind === "invalid" ? (
                        <>
                          Code <span className="font-semibold">{discountCode}</span> isn&apos;t
                          valid. You can enter a code at checkout.
                        </>
                      ) : (
                        <>
                          Code <span className="font-semibold">{discountCode}</span> will
                          be applied at checkout.
                        </>
                      )}
                      {/* Dropping ?code= clears it, so Stripe shows its own promo code box instead. */}
                      <NextLink
                        href={discountResetHref || `${pathname}#checkout`}
                        className="mt-1 block w-fit cursor-pointer font-semibold underline underline-offset-4"
                        style={{ color: "var(--brand-primary-on-card)" }}
                      >
                        Use a different code
                      </NextLink>
                    </p>
                  ) : null}
                </div>
              </div>

              <button
                type="button"
                disabled={salesDisabled || lineItems.length === 0 || checkoutLoading}
                className={`${compact ? "mt-4 py-3" : "mt-8 py-4"} inline-flex w-full cursor-pointer items-center justify-center rounded-lg px-5 text-base font-semibold shadow-[0_16px_30px_rgba(0,0,0,0.22)] transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-50`}
                style={{
                  backgroundColor: "var(--brand-primary)",
                  color: "var(--brand-primary-text)",
                }}
                onClick={() => {
                  setCheckoutError(null);
                  if (checkoutHref) {
                    router.push(checkoutHref);
                  } else {
                    setCheckoutStep("buyer");
                  }
                }}
              >
                {checkoutLoading
                  ? "Starting checkout…"
                  : salesDisabled
                    ? "Sales disabled for preview"
                    : lineItems.length > 0
                      ? `Buy now · ${highlightedPassLabel}`
                      : "Buy now"}
              </button>
              {checkoutError ? (
                <p className="mt-3 text-sm text-red-700" role="alert">
                  {checkoutError}
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
