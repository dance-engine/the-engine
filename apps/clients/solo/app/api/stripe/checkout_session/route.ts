import { hostedRedirect } from "./hostedReturn";
import { NextResponse } from "next/server";
import Stripe from "stripe";
import {
  fallbackAccountUrls,
  getSoloEdgeConfig,
  getUrlOfAccount,
} from "@dance-engine/utils/solo-edge-config";
import { CHECKOUT_VERSION } from "@dance-engine/schemas/checkoutVersion";
import { legacyCheckoutSession, type LegacyCheckoutBody } from "@/lib/legacyCheckoutSession";

type CheckoutBody = {
  event_ksuid?: string;
  buyer?: unknown;
  cart?: unknown;
  tickets?: unknown[];
  couponCode?: unknown;
  // Only the legacy price-only buttons choose: an order's payment page is the organisation's checkout_ui_mode.
  embedded?: boolean;
  // A shop order: shop items (organisation items, no event), each { ksuid, price_tier }.
  items?: unknown[];
  cartValue?: number;
  // The legacy price-only purchase buttons (StripePurchaseButton).
  priceId?: string;
  accountId?: string;
  // The checkout from before checkout_version 2026-12-18 (StripeMultiPurchaseButton): see lib/legacyCheckoutSession.ts.
  lineItems?: unknown[];
  org?: unknown;
};

const mainStripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2025-06-30.basil",
});

const sanitizeDiscountCode = (value: unknown) =>
  typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value.trim())
    ? value.trim()
    : undefined;

const hasText = (value: unknown, maximumLength = 255): value is string =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.trim().length <= maximumLength;

const errorResponse = (message: string, status: number) =>
  NextResponse.json({ message }, { status });

export async function POST(req: Request) {
  let body: CheckoutBody;
  try {
    body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return errorResponse("Invalid checkout request.", 400);
    }
  } catch {
    return errorResponse("Invalid checkout request.", 400);
  }

  try {
    const discountCode = sanitizeDiscountCode(body.couponCode);
    const embedded = Boolean(body.embedded);
    const edgeConfig = await getSoloEdgeConfig();
    const accountUrls = edgeConfig?.accountUrls || fallbackAccountUrls;

    // Event orders (event_ksuid and tickets) and shop orders (items, no event) go to the API's checkout/start,
    // which checks and prices them from what's stored, reserves event places, and creates the Stripe session.
    const isEventOrder = body.event_ksuid !== undefined;
    if (isEventOrder || body.items !== undefined) {
      const organisation = req.headers.get("x-site-org");
      const apiBase = process.env.NEXT_PUBLIC_DANCE_ENGINE_API?.replace(/\/$/, "");
      if (!organisation || organisation === "default-org") {
        return errorResponse("Organisation not found.", 404);
      }
      if (!apiBase) return errorResponse("Checkout is temporarily unavailable.", 503);
      if (!body.buyer) return errorResponse("Invalid checkout order.", 400);
      if (isEventOrder) {
        if (!hasText(body.event_ksuid, 64) || !Array.isArray(body.tickets) || !body.tickets.length || body.items !== undefined) {
          return errorResponse("Invalid checkout order.", 400);
        }
      } else if (!Array.isArray(body.items) || !body.items.length) {
        return errorResponse("Invalid checkout order.", 400);
      }
      if (typeof body.cartValue !== "number" || !Number.isSafeInteger(body.cartValue) || body.cartValue < 0) {
        return errorResponse("Invalid checkout total.", 400);
      }
      const settingsResponse = await fetch(
        `${apiBase}/public/${encodeURIComponent(organisation)}/settings`,
        { next: { revalidate: 30, tags: [`org-settings-${organisation}`] } },
      );
      const settings = settingsResponse.ok
        ? await settingsResponse.json() as { organisation?: { account_id?: string; checkout_ui_mode?: string } }
        : null;
      const accountId = settings?.organisation?.account_id;
      if (!accountId) return errorResponse("Checkout is temporarily unavailable.", 503);
      // Stripe's payment form in the page (embedded, the default), or its own hosted page: a super admin's setting.
      const embeddedPayment = settings?.organisation?.checkout_ui_mode !== "hosted";

      const platformFee = accountId === "acct_1RnpiyD1ZofqWwLa" || !body.cartValue
        ? 0 : Math.round(body.cartValue * 0.015 + 15);
      const siteUrl = getUrlOfAccount(accountId, accountUrls).replace(/\/$/, "");
      // Event orders return to their event page; shop orders to the site's own success page and home page.
      const order = isEventOrder
        ? { event_ksuid: body.event_ksuid!.trim(), buyer: body.buyer, tickets: body.tickets }
        : { buyer: body.buyer, items: body.items };
      const returnUrl = isEventOrder ? `${siteUrl}/events/${encodeURIComponent(body.event_ksuid!.trim())}` : siteUrl;
      // Stay on the originating event domain, including aliases. The return cookie is host-only.
      const origin = req.headers.get("origin");
      const hostedEvent = isEventOrder && !embeddedPayment;
      let cancelUrl = returnUrl;
      let successUrl = isEventOrder ? `${returnUrl}/success` : `${siteUrl}/checkout/success`;
      if (hostedEvent) {
        if (!origin || new URL(origin).hostname !== req.headers.get("x-site-domain") || !body.cart) {
          return errorResponse("Unable to prepare the checkout return.", 400);
        }
        const eventUrl = `${new URL(origin).origin}/events/${encodeURIComponent(body.event_ksuid!.trim())}`;
        cancelUrl = `${eventUrl}/checkout`;
        successUrl = `${eventUrl}/success`;
      }
      const response = await fetch(
        `${apiBase}/public/${encodeURIComponent(organisation)}/checkout/start`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            checkout_version: CHECKOUT_VERSION,
            ...order,
            embedded: embeddedPayment,
            coupon_code: discountCode,
            application_fee_amount: platformFee,
            success_url: successUrl,
            // Keep the code on the way back from Stripe, otherwise landing on the bare URL would clear it.
            cancel_url: discountCode ? `${cancelUrl}?code=${encodeURIComponent(discountCode)}` : cancelUrl,
          }),
          cache: "no-store",
        },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        // Only the API's message is passed on (never its "error" detail). On a failed Stripe session it says
        // in plain words why, that nothing was charged, and gives Stripe's reference for the organiser.
        const message = typeof data?.message === "string"
          ? data.message
          : "Unable to create checkout session.";
        return errorResponse(message, response.status);
      }
      const sessionId = data?.checkout?.stripe_session_id;
      const clientSecret = data?.checkout?.stripe_client_secret;
      const url = data?.checkout?.stripe_checkout_url;
      if (embeddedPayment && hasText(sessionId) && typeof clientSecret === "string" && clientSecret) {
        return NextResponse.json({ clientSecret, sessionId });
      }
      if (hostedEvent && hasText(url, 8192) && hasText(sessionId) && hasText(data.checkout.hosted_cancel_secret)) {
        return hostedRedirect(url, {
          sessionId, clientSecret: data.checkout.hosted_cancel_secret, organisation,
          eventId: body.event_ksuid!.trim(), cart: body.cart, expiresAt: data.checkout.expires_at * 1000,
        });
      }
      if (!isEventOrder && !embeddedPayment && typeof url === "string" && url) return NextResponse.json({ url });
      return errorResponse("Invalid checkout response.", 502);
    }

    // Keep the existing price-ID shortcut for legacy hosted purchases.
    if (hasText(body.priceId)) {
      const accountId = body.accountId;
      const siteUrl = accountId === "acct_1RnpiyD1ZofqWwLa"
        ? "https://iamrebel.co.uk"
        : getUrlOfAccount(accountId || "", accountUrls);
      const fee = accountId === "acct_1RnpiyD1ZofqWwLa" || !body.cartValue
        ? 0 : Math.round(body.cartValue * 0.015 + 15);
      const session = await mainStripe.checkout.sessions.create({
        mode: "payment",
        payment_method_types: ["card"],
        line_items: [{ price: body.priceId, quantity: 1 }],
        payment_intent_data: { application_fee_amount: fee },
        ...(embedded
          ? { ui_mode: "embedded", return_url: `${siteUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}` }
          : { success_url: `${siteUrl}/checkout/success`, cancel_url: `${siteUrl}/` }),
        ...(discountCode
          ? { discounts: [{ coupon: discountCode }] }
          : { allow_promotion_codes: true }),
      }, { stripeAccount: accountId });
      return embedded
        ? NextResponse.json({ clientSecret: session.client_secret })
        : NextResponse.json({ url: session.url });
    }

    // An organisation not on the current checkout_version: its order goes to the API as the legacy request.
    if (Array.isArray(body.lineItems) && body.org && typeof body.org === "object") {
      return legacyCheckoutSession(body as LegacyCheckoutBody, accountUrls);
    }

    return errorResponse("Invalid checkout request.", 400);
  } catch {
    return errorResponse("Unable to create checkout session. Please try again.", 502);
  }
}
