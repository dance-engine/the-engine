import type { ReactNode, CSSProperties } from "react";
import type {
  BundleTypeExtended,
  ItemType,
} from "@dance-engine/schemas/bundle";
import { formatPounds } from "./eventPricing";
import { estimateDiscount, type DiscountPreview } from "./discount";

export type CheckoutLineItem = (ItemType | BundleTypeExtended) & {
  checkout_price?: number;
  checkout_price_id?: string;
  checkout_price_name?: string;
};

export function buildSummary(
  lineItems: CheckoutLineItem[],
  checkoutTotal: number,
  discount?: DiscountPreview,
) {
  const estimate = estimateDiscount(discount, lineItems);
  const discountApplies =
    lineItems.length > 0 && estimate.kind === "saving" && estimate.saving > 0;
  return {
    estimate,
    discountApplies,
    subtotal: formatPounds(checkoutTotal),
    total: formatPounds(
      discountApplies && estimate.kind === "saving"
        ? estimate.total
        : checkoutTotal,
    ),
    lineItems: lineItems.map((item) => ({
      ksuid: item.ksuid,
      name: item.name,
      entity_type: item.entity_type,
      checkout_price_name: item.checkout_price_name,
      count:
        item.entity_type === "BUNDLE"
          ? ((item as BundleTypeExtended).includes?.length ?? 0)
          : 0,
      price: formatPounds(item.checkout_price || 0),
    })),
  };
}

export type OrderSummaryProps = ReturnType<typeof buildSummary> & {
  pathname: string;
  savings: number;
  discountCode?: string;
  compact: boolean;
  purchaseButton: (appearance: {
    className?: string;
    style?: CSSProperties;
  }) => ReactNode;
};
