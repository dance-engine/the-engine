"use client";

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { useMemo, useState } from "react";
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

export default function EventCheckoutSection({
  org,
  lineItems,
  checkoutTotal,
  savings,
  highlightedPassLabel,
  salesDisabled = false,
  discountCode,
  discount,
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
}) {
  const pathname = usePathname();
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
  const selectionKey = JSON.stringify({
    items: lineItems.map((item) => [item.ksuid, item.checkout_price_id]),
    couponCode: discountCode,
    checkoutTotal,
  });
  const clientSecret =
    checkoutSession?.selectionKey === selectionKey
      ? checkoutSession.clientSecret
      : null;
  const checkoutOptions = useMemo(
    () => (clientSecret ? { clientSecret } : null),
    [clientSecret],
  );
  const estimate = estimateDiscount(discount, lineItems);
  const discountApplies =
    lineItems.length > 0 && estimate.kind === "saving" && estimate.saving > 0;
  return (
    <section id="checkout" className="p-6">
      <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        <div>
          <p
            className="text-xs font-semibold uppercase tracking-[0.28em]"
            style={{ color: "var(--scheme-surface-muted)" }}
          >
            Checkout
          </p>
          <h2
            className="mt-2 text-3xl font-black tracking-tight"
            style={{ color: "var(--scheme-surface-text)" }}
          >
            Your order summary
          </h2>

          {lineItems.length > 0 ? (
            <div className="mt-6 space-y-3">
              {lineItems.map((item) => (
                <div
                  key={item.ksuid}
                  className="flex items-start justify-between gap-4 px-4 py-4"
                  style={{ backgroundColor: "var(--scheme-surface-bg-soft)" }}
                >
                  <div>
                    <p
                      className="text-base font-semibold"
                      style={{ color: "var(--scheme-surface-text)" }}
                    >
                      {item.name}
                    </p>
                    <p
                      className="mt-1 text-xs font-semibold uppercase tracking-[0.24em]"
                      style={{ color: "var(--scheme-surface-muted)" }}
                    >
                      {item.entity_type === "BUNDLE" ? "Bundle" : "Item"}
                      {item.checkout_price_name !== "Default" &&
                        ` · ${item.checkout_price_name}`}
                    </p>
                    {item.entity_type === "BUNDLE" &&
                    (item as BundleTypeExtended).includes?.length ? (
                      <p
                        className="mt-2 text-sm"
                        style={{ color: "var(--scheme-surface-muted)" }}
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
                    style={{ color: "var(--scheme-surface-text)" }}
                  >
                    {formatPounds(item.checkout_price || 0)}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div
              className="mt-6 p-6 text-sm"
              style={{
                backgroundColor: "var(--scheme-surface-bg-soft)",
                color: "var(--scheme-surface-muted)",
              }}
            >
              Select a pass or item above to start your order.
            </div>
          )}
        </div>

        <div
          className="p-6"
          style={{ backgroundColor: "white", color: "black" }}
        >
          {clientSecret && stripePromise && checkoutOptions ? (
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
              <button
                type="button"
                className="mt-4 text-sm font-semibold underline underline-offset-4"
                style={{ color: "var(--highlight-color)" }}
                onClick={() => setCheckoutSession(null)}
              >
                Back to order summary
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <TicketIcon className="h-5 w-5" />
                <p className="text-xs font-semibold uppercase tracking-[0.28em]">
                  Ready to buy
                </p>
              </div>

              <div className="mt-8 space-y-4">
                <div className="p-4">
                  {discountApplies && estimate.kind === "saving" ? (
                    <dl className="mb-4 space-y-1 border-b border-black/10 pb-4 text-sm">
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
                  <p className="mt-1 text-4xl font-black">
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
                        href={`${pathname}#checkout`}
                        className="mt-1 block w-fit cursor-pointer font-semibold underline underline-offset-4"
                        style={{ color: "var(--highlight-color)" }}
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
                className="mt-8 inline-flex w-full cursor-pointer items-center justify-center rounded-lg px-5 py-4 text-base font-semibold shadow-[0_16px_30px_rgba(0,0,0,0.22)] transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-50"
                style={{
                  backgroundColor: "var(--highlight-color)",
                  color: "var(--scheme-action-text)",
                }}
                onClick={async () => {
                  if (!publishableKey) {
                    setCheckoutError("Checkout is temporarily unavailable.");
                    return;
                  }

                  setCheckoutLoading(true);
                  setCheckoutError(null);
                  const controller = new AbortController();
                  const timeoutId = window.setTimeout(() => controller.abort(), 15000);

                  try {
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
