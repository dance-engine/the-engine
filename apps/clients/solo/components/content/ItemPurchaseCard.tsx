"use client";

import { useState } from "react";
import { StripeMultiPurchaseButton } from "@dance-engine/ui/StripePurchaseButton";
import type { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import type { OrganisationType } from "@dance-engine/schemas/organisation";

/** The fields of a public catalogue item (GET /public/{org}/catalogue/items/{ksuid}) that the card uses. */
export type PurchasableItem = {
  ksuid: string;
  name: string;
  description?: string | null;
  primary_price?: number | null;
  primary_price_name?: string | null;
  secondary_price?: number | null;
  secondary_price_name?: string | null;
  tertiary_price?: number | null;
  tertiary_price_name?: string | null;
  stripe_price_id?: string | null;
  stripe_primary_price_id?: string | null;
  stripe_secondary_price_id?: string | null;
  stripe_tertiary_price_id?: string | null;
};

export type PriceOption = { tier: "primary" | "secondary" | "tertiary"; name: string; amount: number; priceId?: string };

/** The item's prices that are set, in order. The first is the default; the rest are offered as alternatives. */
export function priceOptions(item: PurchasableItem): PriceOption[] {
  const options: PriceOption[] = [];
  const add = (tier: PriceOption["tier"], amount: number | null | undefined, name: string | null | undefined, fallback: string) => {
    const priceId = item[`stripe_${tier}_price_id`] || (tier === "primary" ? item.stripe_price_id : null) || undefined;
    if (typeof amount === "number" && amount >= 0) options.push({ tier, amount, name: name?.trim() || fallback, priceId });
  };
  add("primary", item.primary_price, item.primary_price_name, "Standard");
  // Other tiers need a name, so the buyer can tell them apart.
  if (item.secondary_price_name?.trim()) add("secondary", item.secondary_price, item.secondary_price_name, "");
  if (item.tertiary_price_name?.trim()) add("tertiary", item.tertiary_price, item.tertiary_price_name, "");
  return options;
}

const formatPrice = (pence: number) => (pence === 0 ? "Free" : `£${(pence / 100).toFixed(2)}`);

/**
 * The price and buy button of an item purchase section. When the item has more than one price
 * (e.g. standard and student) the buyer picks one with a toggle; the button then buys that price
 * through the same checkout as event tickets (StripeMultiPurchaseButton).
 */
export default function ItemPurchaseCard({
  item,
  org,
  buttonLabel,
  buttonClassName,
}: {
  item: PurchasableItem;
  /** The org's settings, as the event checkout gets them. Without them the button isn't shown. */
  org: OrganisationType | null;
  buttonLabel: string;
  buttonClassName: string;
}) {
  const options = priceOptions(item);
  const [tier, setTier] = useState<PriceOption["tier"] | undefined>(options[0]?.tier);
  const selected = options.find((option) => option.tier === tier) || options[0];

  if (!selected) return null;

  // One line item, priced like an event ticket's: checkout_price_id is the chosen price's Stripe price.
  // It has no event, so the checkout skips event reservations and returns buyers to this site.
  const lineItems = [{ ...item, entity_type: "ITEM", checkout_price_id: selected.priceId }] as unknown as (ItemType | BundleTypeExtended)[];

  return (
    <div className="flex flex-col items-center gap-5" data-item-ksuid={item.ksuid} data-price-tier={selected.tier}>
      {options.length > 1 && (
        <div role="radiogroup" aria-label="Price" className="inline-flex rounded-full border border-current/30 p-1">
          {options.map((option) => {
            const active = option.tier === selected.tier;
            return (
              <button
                key={option.tier}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setTier(option.tier)}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                  active
                    ? "bg-[var(--org-custom-primary,#ce037d)] text-[var(--org-custom-primary-text,white)]"
                    : "opacity-75 hover:opacity-100"
                }`}
              >
                {option.name}
              </button>
            );
          })}
        </div>
      )}
      <p className="text-4xl font-bold tracking-tight">
        {formatPrice(selected.amount)}
        {options.length === 1 && selected.name !== "Standard" && <span className="ml-2 text-base font-medium opacity-75">{selected.name}</span>}
      </p>
      {org && (
        <StripeMultiPurchaseButton
          accountId={org.account_id || "acct_1Ry9rvDqtDds31FK"}
          org={org}
          lineItems={lineItems}
          cartValue={selected.amount}
          // A price that isn't in Stripe yet can't be bought (the checkout route would otherwise fall back to the main price).
          disabled={!selected.priceId}
          label={selected.priceId ? buttonLabel : "Not available yet"}
          className={buttonClassName}
        />
      )}
    </div>
  );
}
