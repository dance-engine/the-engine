"use client";

import {
  buildSummary,
  type OrderSummaryProps,
  type CheckoutLineItem,
} from "./lib/orderSummary";
import { usePathname } from "next/navigation";
import { OrganisationType } from "@dance-engine/schemas/organisation";
import { StripeMultiPurchaseButton } from "../StripePurchaseButton";
import type { DiscountPreview } from "./lib/discount";
import type { EventThemeComponents } from "./themes";

export default function EventCheckoutSection({
  OrderSummary,
  org,
  lineItems,
  checkoutTotal,
  savings,
  highlightedPassLabel,
  salesDisabled = false,
  discountCode,
  discount,
  compact = false,
}: {
  /** Promotion code from the event URL (?code=), applied in Stripe Checkout. */
  discountCode?: string;
  /** Stripe's details for discountCode, used to show the saving. */
  discount?: DiscountPreview;
  OrderSummary: EventThemeComponents["OrderSummary"];
  org: OrganisationType;
  lineItems: CheckoutLineItem[];
  checkoutTotal: number;
  savings: number;
  highlightedPassLabel: string;
  /** Show the order summary but keep the buy button disabled (preview of a draft event). */
  salesDisabled?: boolean;
  /** One narrow column (e.g. under the pass selector, beside the passes) rather than the full-width layout. */
  compact?: boolean;
}) {
  const pathname = usePathname();
  const summary = buildSummary(lineItems, checkoutTotal, discount);
  const purchaseButton: OrderSummaryProps["purchaseButton"] = ({
    className,
    style,
  }) => (
    <StripeMultiPurchaseButton
      accountId={org.account_id || "acct_1Ry9rvDqtDds31FK"}
      org={org}
      couponCode={discountCode}
      lineItems={lineItems}
      cartValue={checkoutTotal}
      disabled={salesDisabled || lineItems.length === 0}
      label={
        salesDisabled
          ? "Sales disabled for preview"
          : lineItems.length > 0
            ? `Buy now · ${highlightedPassLabel}`
            : "Buy now"
      }
      className={className}
      style={style}
    />
  );
  return (
    <OrderSummary
      {...summary}
      {...{ pathname, savings, discountCode, compact, purchaseButton }}
    />
  );
}
