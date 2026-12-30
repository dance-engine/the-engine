"use client";

import { useCheckoutPayment } from "./event/useCheckoutPayment";
import NextLink from "next/link";
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { useMemo, useState, type FormEvent } from "react";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import { getOrganisationTheme } from "./event/lib/organisationTheme";
import type { Palette } from "./theme/palette";
import BuyerDetailsFields, { type BuyerDetails } from "./event/BuyerDetailsFields";
import { cardStyle, money, primaryButton, primaryStyle, stepLink, textAction } from "./event/checkoutStyles";

export type ShopCheckoutItem = {
  ksuid: string;
  name: string;
  description?: string | null;
  /** Which of the item's prices is being bought, its name and amount in pence. */
  priceTier: "primary" | "secondary" | "tertiary";
  priceName: string;
  amount: number;
};

/**
 * Checkout for a shop item (an organisation item, not tied to an event): the buyer's details, then Stripe's
 * embedded payment form. Like the event checkout, the order goes to the API's checkout/start, which prices it
 * from the stored item; shop items are recorded in Stripe only, so these details are the organiser's record of
 * who bought.
 */
export default function ShopCheckout({
  org,
  item,
  backHref = "/",
  defaultPalette,
}: {
  org: OrganisationType;
  item: ShopCheckoutItem;
  backHref?: string;
  /** The site theme's own colours, used where the organisation hasn't chosen any. */
  defaultPalette?: Palette;
}) {
  const theme = getOrganisationTheme(org, defaultPalette);
  const accountId = org.account_id || "acct_1Ry9rvDqtDds31FK";
  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
  const stripePromise = useMemo(
    () => (publishableKey ? loadStripe(publishableKey, { stripeAccount: accountId }) : null),
    [accountId, publishableKey],
  );
  const [buyer, setBuyer] = useState<BuyerDetails>({ name: "", email: "", phone: "" });
  const { paymentStarted, setPaymentStarted, session, setSession, loading, setLoading, error, setError, backToDetails } =
    useCheckoutPayment();
  const clientSecret = session?.clientSecret;
  const checkoutOptions = useMemo(() => (clientSecret ? { clientSecret } : null), [clientSecret]);

  const startCheckout = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    // Only the embedded form needs the key: on "hosted", buyers go to Stripe's own page. Must match route.ts's default.
    if (!publishableKey && org.checkout_ui_mode !== "hosted") {
      setError("Checkout is temporarily unavailable.");
      return;
    }

    setLoading(true);
    setPaymentStarted(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 15000);
    let redirecting = false;
    try {
      const response = await fetch("/api/stripe/checkout_session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          items: [{ ksuid: item.ksuid, price_tier: item.priceTier }],
          buyer,
          cartValue: item.amount,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof data?.message === "string" ? data.message : "Unable to start checkout. Please try again.");
      }
      // The organisation pays on Stripe's hosted page (its checkout_ui_mode): go there, staying in the loading state.
      if (typeof data?.url === "string" && data.url) {
        redirecting = true;
        window.location.assign(data.url);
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
    <div className="w-full">
      <style dangerouslySetInnerHTML={{ __html: theme.cssText }} />
      <div style={{ backgroundColor: "var(--area-page)", color: "var(--area-page-text)" }}>
        <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
          <h1 className="text-3xl font-black tracking-tight">Secure checkout</h1>
          <ol className="mb-6 flex items-center gap-2 text-sm sm:gap-5">
            {/* Each stage is a link to it: back (backHref: the home page unless given), back to the details form, or on to payment (the form's submit). */}
            <li>
              <NextLink
                href={backHref}
                className={stepLink}
                onNavigate={(navigation) => {
                  if (!paymentStarted) return;
                  navigation.preventDefault();
                  void backToDetails(backHref);
                }}
              >
                ✓ {item.name}
              </NextLink>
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
            <aside
              className={`h-fit min-w-0 rounded-xl p-4 sm:p-6 lg:order-2 ${paymentStarted ? "xl:hidden" : ""}`}
              style={cardStyle}
            >
              <h2 className="text-lg font-bold">Your order</h2>
              <div className="mt-4 flex items-start justify-between gap-3">
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <p className="font-semibold">{item.name}</p>
                  {item.priceName !== "Standard" && <p className="text-sm">{item.priceName}</p>}
                </div>
                <strong>{money(item.amount)}</strong>
              </div>
              {item.description && <p className="mt-3 whitespace-pre-line text-sm opacity-80">{item.description}</p>}
              <div className="mt-4 flex items-center justify-between border-t border-(--area-card-border) pt-3">
                <span>Total</span>
                <strong className="text-xl">{money(item.amount)}</strong>
              </div>
            </aside>
            {paymentStarted ? (
              <div className="min-w-0 lg:order-1">
                {loading ? <p className="text-sm">{session ? "Closing checkout…" : "Preparing secure payment form…"}</p> : null}
                {clientSecret && stripePromise && checkoutOptions ? (
                  // Stripe paints the iframe in the theme's card colour (branding_settings), so it's a card: rounded like ours,
                  // its left edge in line with the heading. From xl it's 992px, the narrowest at which Stripe keeps its two-column
                  // layout (found by trying), so the card fits it; below xl Stripe centres its single column inside.
                  // The padding below the iframe is painted in the light card colour in dark mode too, as that is what Stripe is sent.
                  <div className="overflow-hidden rounded-xl bg-(--org-color-surface-light) pb-12 xl:max-w-[992px]">
                    <EmbeddedCheckoutProvider stripe={stripePromise} options={checkoutOptions}>
                      <EmbeddedCheckout />
                    </EmbeddedCheckoutProvider>
                  </div>
                ) : null}
                {error ? <p className="mt-4 text-sm" role="alert">{error}</p> : null}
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
              <form id="checkout-details" className="min-w-0 space-y-6 lg:order-1" onSubmit={startCheckout}>
                <BuyerDetailsFields value={buyer} onChange={setBuyer} />
                {error && <p className="text-sm" role="alert">{error}</p>}
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-(--area-page-border) pt-4">
                  <strong className="text-xl">Total {money(item.amount)}</strong>
                  <button type="submit" disabled={loading} className={primaryButton + " w-full sm:w-auto"} style={primaryStyle}>
                    Continue to payment →
                  </button>
                </div>
                <NextLink href={backHref} className={textAction + " inline-block"}>
                  Back
                </NextLink>
              </form>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
