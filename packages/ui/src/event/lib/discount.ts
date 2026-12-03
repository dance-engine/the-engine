/** What the event page knows about the ?code= discount, looked up from Stripe on the server. */
export type DiscountPreview = {
  code: string;
  valid: boolean;
  percentOff?: number | null;
  /** Fixed amount off, in pence. */
  amountOff?: number | null;
  /** Minimum order total for the code to work, in pence. */
  minimumAmount?: number | null;
  /** The coupon only applies to some products, so we can't work out the saving here. */
  restricted?: boolean;
};

export type DiscountEstimate =
  | { kind: "none" }
  | { kind: "invalid" }
  | { kind: "minimum"; minimumAmount: number }
  | { kind: "restricted"; percentOff?: number | null }
  | { kind: "saving"; saving: number; total: number };

/**
 * Best guess at what Stripe will take off `total` (pence). Stripe does the real
 * calculation at checkout, this is only for showing the customer.
 */
export const estimateDiscount = (
  discount: DiscountPreview | undefined,
  total: number,
): DiscountEstimate => {
  if (!discount) return { kind: "none" };
  if (!discount.valid) return { kind: "invalid" };
  if (discount.restricted) return { kind: "restricted", percentOff: discount.percentOff };
  if (discount.minimumAmount && total < discount.minimumAmount) {
    return { kind: "minimum", minimumAmount: discount.minimumAmount };
  }

  const saving = discount.percentOff
    ? Math.round((total * discount.percentOff) / 100)
    : Math.min(discount.amountOff || 0, total);

  return { kind: "saving", saving, total: total - saving };
};
