import { formatPounds } from "./eventPricing";

/** What the event page knows about the ?code= discount, looked up from Stripe on the server. */
export type DiscountPreview = {
  code: string;
  valid: boolean;
  percentOff?: number | null;
  /** Fixed amount off, in pence. */
  amountOff?: number | null;
  /** Minimum order total for the code to work, in pence. */
  minimumAmount?: number | null;
  /** The coupon only applies to some Stripe products (listed in productIds). */
  restricted?: boolean;
  productIds?: string[];
};

/** The bits of a basket line we need: its price (pence) and its Stripe product. */
export type DiscountLine = {
  checkout_price?: number;
  stripe_product_id?: string;
};

export type DiscountEstimate =
  | { kind: "none" }
  | { kind: "invalid" }
  | { kind: "minimum"; minimumAmount: number }
  /** Restricted to some products, but we can't tell which basket lines qualify. */
  | { kind: "restricted"; percentOff?: number | null }
  /** Restricted to some products, and none of the selected ones qualify. */
  | { kind: "notEligible" }
  | { kind: "saving"; saving: number; total: number; partial: boolean };

/** How a single ticket/bundle card should show the code, or undefined if it doesn't apply. */
export type CardDiscount = {
  label: string;
  /** Only set when the per-card price is certain: a percentage code with no minimum spend. */
  discountedPrice?: number;
};

export const getCardDiscount = (
  discount: DiscountPreview | undefined,
  entity: { stripe_product_id?: string },
  price: number,
): CardDiscount | undefined => {
  if (!discount?.valid || price <= 0) return undefined;
  if (discount.restricted) {
    if (!entity.stripe_product_id || !discount.productIds?.includes(entity.stripe_product_id)) {
      return undefined;
    }
  }

  const saving = discount.percentOff
    ? Math.round((price * discount.percentOff) / 100)
    : Math.min(discount.amountOff || 0, price);
  if (saving <= 0) return undefined;

  // This card alone doesn't reach the minimum spend, so don't promise a saving.
  // The checkout box shows whether the whole basket qualifies.
  if (discount.minimumAmount && price < discount.minimumAmount) {
    return { label: `${discount.code}: orders of ${formatPounds(discount.minimumAmount)}+` };
  }

  return {
    label: `${discount.code}: ${formatPounds(saving)}`,
    // Buying this card on its own gets the code. A fixed amount comes off the
    // order once, so this is the price for this card alone.
    discountedPrice: price - saving,
  };
};

/**
 * Best guess at what Stripe will take off the basket. Stripe does the real
 * calculation at checkout, this is only for showing the customer.
 */
export const estimateDiscount = (
  discount: DiscountPreview | undefined,
  lines: DiscountLine[],
): DiscountEstimate => {
  if (!discount) return { kind: "none" };
  if (!discount.valid) return { kind: "invalid" };

  const total = lines.reduce((sum, line) => sum + (line.checkout_price || 0), 0);

  // Stripe checks the minimum against the whole order, not just eligible lines.
  if (discount.minimumAmount && total < discount.minimumAmount) {
    return { kind: "minimum", minimumAmount: discount.minimumAmount };
  }

  let eligibleTotal = total;
  if (discount.restricted) {
    const productIds = new Set(discount.productIds || []);
    // Without a product ID on every line we can't say what qualifies.
    if (!productIds.size || lines.some((line) => !line.stripe_product_id)) {
      return { kind: "restricted", percentOff: discount.percentOff };
    }
    eligibleTotal = lines
      .filter((line) => productIds.has(line.stripe_product_id!))
      .reduce((sum, line) => sum + (line.checkout_price || 0), 0);
    if (lines.length > 0 && eligibleTotal === 0) return { kind: "notEligible" };
  }

  const saving = discount.percentOff
    ? Math.round((eligibleTotal * discount.percentOff) / 100)
    : Math.min(discount.amountOff || 0, eligibleTotal);

  return {
    kind: "saving",
    saving,
    total: total - saving,
    partial: eligibleTotal < total,
  };
};
