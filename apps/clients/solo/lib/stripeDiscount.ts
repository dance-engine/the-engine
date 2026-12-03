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
});

/**
 * Look up a ?code= value on the organiser's connected account, matching it the
 * same way the checkout Lambda does: promotion code first, then raw coupon ID.
 */
export async function getDiscountPreview(code: string, accountId: string): Promise<DiscountPreview> {
  try {
    const promos = await stripe.promotionCodes.list(
      { code, active: true, limit: 1, expand: ["data.coupon.applies_to"] },
      { stripeAccount: accountId },
    );
    const promo = promos.data[0];
    if (promo) return toPreview(code, promo.coupon, promo.restrictions.minimum_amount);
  } catch (err) {
    console.warn("Promotion code lookup failed", code, err);
  }

  try {
    const coupon = await stripe.coupons.retrieve(code, { expand: ["applies_to"] }, { stripeAccount: accountId });
    return toPreview(code, coupon);
  } catch {
    // Not a coupon ID either.
  }

  return { code, valid: false };
}
