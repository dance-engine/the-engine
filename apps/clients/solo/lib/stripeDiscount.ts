import "server-only";
import Stripe from "stripe";
import type { DiscountPreview } from "@dance-engine/ui/event/lib/discount";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2025-06-30.basil",
});

const toPreview = (code: string, coupon: Stripe.Coupon, minimumAmount?: number | null): DiscountPreview => ({
  code,
  valid: coupon.valid,
  percentOff: coupon.percent_off,
  amountOff: coupon.amount_off,
  minimumAmount: minimumAmount ?? null,
  restricted: Boolean(coupon.applies_to?.products?.length),
  productIds: coupon.applies_to?.products?.length ? coupon.applies_to.products : undefined,
});

const logStripeError = (step: string, code: string, accountId: string, err: unknown) => {
  const e = err as Partial<Stripe.errors.StripeError>;
  console.error(`[discount] ${step} failed`, {
    code,
    accountId,
    keyMode: process.env.STRIPE_SECRET_KEY?.startsWith("sk_live") ? "live" : "test/other",
    type: e?.type,
    stripeCode: e?.code,
    message: e?.message,
  });
};

/**
 * Look up a ?code= value on the organiser's connected account, matching it the
 * same way the checkout Lambda does: promotion code first, then raw coupon ID.
 *
 * Returns undefined when Stripe couldn't be asked properly (bad key, network...),
 * so the page says "applied at checkout" rather than wrongly calling it invalid.
 * Only a genuine "doesn't exist" from Stripe returns valid: false.
 */
export async function getDiscountPreview(code: string, accountId: string): Promise<DiscountPreview | undefined> {
  try {
    const promos = await stripe.promotionCodes.list(
      { code, active: true, limit: 1, expand: ["data.coupon.applies_to"] },
      { stripeAccount: accountId },
    );
    const promo = promos.data[0];
    if (promo) return toPreview(code, promo.coupon, promo.restrictions.minimum_amount);
  } catch (err) {
    logStripeError("promotion code lookup", code, accountId, err);
    return undefined;
  }

  try {
    const coupon = await stripe.coupons.retrieve(code, { expand: ["applies_to"] }, { stripeAccount: accountId });
    return toPreview(code, coupon);
  } catch (err) {
    if ((err as Partial<Stripe.errors.StripeError>)?.code !== "resource_missing") {
      logStripeError("coupon lookup", code, accountId, err);
      return undefined;
    }
  }

  return { code, valid: false };
}
