import { NextResponse } from "next/server";
import Stripe from "stripe";
import {
  fallbackAccountUrls,
  getSoloEdgeConfig,
  getUrlOfAccount,
} from "@dance-engine/utils/solo-edge-config";

type CatalogueSelection = {
  ksuid?: string;
  entity_type?: string;
  parent_event_ksuid?: string;
  event_ksuid?: string;
  checkout_price_id?: string;
  stripe_price_id?: string;
  stripe_primary_price_id?: string;
};

type CheckoutBody = {
  event_ksuid?: string;
  buyer?: unknown;
  tickets?: unknown[];
  couponCode?: unknown;
  embedded?: boolean;
  // Existing catalogue and price-only purchase buttons.
  lineItems?: CatalogueSelection[];
  priceId?: string;
  accountId?: string;
  cartValue?: number;
  buyerDetails?: { name?: string; email?: string; phone?: string };
  ticketDetails?: { name?: string; email?: string };
};

type CatalogueItem = {
  ksuid?: string;
  status?: string;
  not_purchaseable?: boolean;
  primary_price?: number;
  secondary_price?: number;
  tertiary_price?: number;
  stripe_price_id?: string;
  stripe_primary_price_id?: string;
  stripe_secondary_price_id?: string;
  stripe_tertiary_price_id?: string;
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

const isEmail = (value: unknown) =>
  hasText(value) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

const errorResponse = (message: string, status: number) =>
  NextResponse.json({ message }, { status });

async function resolveCatalogueDiscount(code: string | undefined, accountId: string) {
  if (code) {
    try {
      const promos = await mainStripe.promotionCodes.list(
        { code, active: true, limit: 1 },
        { stripeAccount: accountId },
      );
      if (promos.data[0]) return { discounts: [{ promotion_code: promos.data[0].id }] };
      const coupon = await mainStripe.coupons.retrieve(code, { stripeAccount: accountId });
      if (coupon.valid) return { discounts: [{ coupon: coupon.id }] };
    } catch {
      // Match the existing checkout's fallback to promotion-code entry.
    }
  }
  return { allow_promotion_codes: true };
}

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

    // Event checkout sends the complete order to the existing start endpoint.
    if (body.event_ksuid !== undefined) {
      const organisation = req.headers.get("x-site-org");
      const apiBase = process.env.NEXT_PUBLIC_DANCE_ENGINE_API?.replace(/\/$/, "");
      if (!organisation || organisation === "default-org") {
        return errorResponse("Organisation not found.", 404);
      }
      if (!apiBase) return errorResponse("Checkout is temporarily unavailable.", 503);
      if (!hasText(body.event_ksuid, 64) || !body.buyer || !Array.isArray(body.tickets) || !body.tickets.length) {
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
        ? await settingsResponse.json() as { organisation?: { account_id?: string } }
        : null;
      const accountId = settings?.organisation?.account_id;
      if (!accountId) return errorResponse("Checkout is temporarily unavailable.", 503);

      const platformFee = accountId === "acct_1RnpiyD1ZofqWwLa" || !body.cartValue
        ? 0 : Math.round(body.cartValue * 0.015 + 15);
      const siteUrl = getUrlOfAccount(accountId, accountUrls).replace(/\/$/, "");
      const eventUrl = `${siteUrl}/events/${encodeURIComponent(body.event_ksuid.trim())}`;
      const response = await fetch(
        `${apiBase}/public/${encodeURIComponent(organisation)}/checkout/start`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event_ksuid: body.event_ksuid.trim(),
            buyer: body.buyer,
            tickets: body.tickets,
            embedded,
            coupon_code: discountCode,
            application_fee_amount: platformFee,
            success_url: `${eventUrl}/success`,
            cancel_url: discountCode ? `${eventUrl}?code=${encodeURIComponent(discountCode)}` : eventUrl,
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
      const clientSecret = data?.checkout?.stripe_client_secret;
      const url = data?.checkout?.stripe_checkout_url;
      if (embedded && typeof clientSecret === "string" && clientSecret) {
        return NextResponse.json({ clientSecret });
      }
      if (!embedded && typeof url === "string" && url) return NextResponse.json({ url });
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

    // Standalone catalogue items have no event or ticket capacity. Resolve their
    // prices from the public catalogue before using the existing Stripe shortcut.
    const organisation = req.headers.get("x-site-org");
    const apiBase = process.env.NEXT_PUBLIC_DANCE_ENGINE_API?.replace(/\/$/, "");
    if (!organisation || organisation === "default-org") return errorResponse("Organisation not found.", 404);
    if (!apiBase) return errorResponse("Checkout is temporarily unavailable.", 503);
    if (!Array.isArray(body.lineItems) || !body.lineItems.length || body.lineItems.some(
      (item) => !item || item.entity_type !== "ITEM" || !hasText(item.ksuid, 64) ||
        item.parent_event_ksuid || item.event_ksuid,
    )) {
      return errorResponse("Please use the event checkout for event tickets.", 400);
    }

    const [settingsResponse, ...itemResponses] = await Promise.all([
      fetch(`${apiBase}/public/${encodeURIComponent(organisation)}/settings`, {
        next: { revalidate: 30, tags: [`org-settings-${organisation}`] },
      }),
      ...body.lineItems.map((item) => fetch(
        `${apiBase}/public/${encodeURIComponent(organisation)}/catalogue/items/${encodeURIComponent(item.ksuid!)}`,
        { cache: "no-store" },
      )),
    ]);
    if (!settingsResponse.ok) return errorResponse("Checkout is temporarily unavailable.", 503);
    if (itemResponses.some((response) => !response.ok)) return errorResponse("Catalogue item not found.", 404);
    const settings = await settingsResponse.json() as { organisation?: { account_id?: string } };
    const accountId = settings.organisation?.account_id;
    if (!accountId) return errorResponse("Checkout is temporarily unavailable.", 503);

    const items = await Promise.all(itemResponses.map(async (response) =>
      (await response.json() as { item?: CatalogueItem }).item,
    ));
    let subtotal = 0;
    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];
    for (const [index, item] of items.entries()) {
      const selection = body.lineItems[index];
      const priceId = selection.checkout_price_id || selection.stripe_price_id || selection.stripe_primary_price_id;
      const prices = item ? [
        { id: item.stripe_primary_price_id || item.stripe_price_id, amount: item.primary_price },
        { id: item.stripe_secondary_price_id, amount: item.secondary_price },
        { id: item.stripe_tertiary_price_id, amount: item.tertiary_price },
      ] : [];
      const price = prices.find((option) => option.id && option.id === priceId);
      if (!item || item.ksuid !== selection.ksuid || item.status !== "live" ||
        item.not_purchaseable || !item.primary_price || !price?.id ||
        !Number.isInteger(price.amount) || (price.amount ?? -1) < 0) {
        return errorResponse("A selected catalogue item is unavailable.", 400);
      }
      subtotal += price.amount!;
      lineItems.push({ price: price.id, quantity: 1 });
    }

    const siteUrl = getUrlOfAccount(accountId, accountUrls).replace(/\/$/, "");
    const fee = accountId === "acct_1RnpiyD1ZofqWwLa" || !subtotal ? 0 : Math.round(subtotal * 0.015 + 15);
    const session = await mainStripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: lineItems,
      payment_intent_data: fee ? { application_fee_amount: fee } : {},
      metadata: { organisation },
      ...(embedded
        ? { ui_mode: "embedded", return_url: `${siteUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}` }
        : { success_url: `${siteUrl}/checkout/success`, cancel_url: `${siteUrl}/` }),
      ...(embedded && isEmail(body.buyerDetails?.email) ? { customer_email: body.buyerDetails?.email } : {}),
      ...await resolveCatalogueDiscount(discountCode, accountId),
    }, { stripeAccount: accountId });
    return embedded
      ? NextResponse.json({ clientSecret: session.client_secret })
      : NextResponse.json({ url: session.url });
  } catch {
    return errorResponse("Unable to create checkout session. Please try again.", 502);
  }
}
