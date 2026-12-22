"use client";

import { useState } from "react";
import Link from "next/link";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import type { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import { usesCurrentCheckout } from "@dance-engine/schemas/checkoutVersion";
import { StripeMultiPurchaseButton } from "@dance-engine/ui/StripePurchaseButton";
import { priceOptions, type PriceOption, type PurchasableItem } from "@/lib/itemPrices";

export type { PurchasableItem };

const formatPrice = (pence: number) => (pence === 0 ? "Free" : `£${(pence / 100).toFixed(2)}`);

/**
 * The price and buy button of an item purchase section. When the item has more than one price
 * (e.g. standard and student) the buyer picks one with a toggle; the button then takes them to the shop
 * checkout (/checkout) for that price, which asks for their details before payment like the event checkout.
 * Organisations not on the current checkout_version keep the checkout from before: the button buys the price
 * straight away through the same checkout as event tickets (StripeMultiPurchaseButton).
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

  const checkoutHref = `/checkout?item=${encodeURIComponent(item.ksuid)}&price=${selected.tier}`;
  // Legacy checkout: one line item, priced like an event ticket's (checkout_price_id is the chosen price's Stripe
  // price). It has no event, so the checkout skips event reservations and returns buyers to this site.
  const legacyLineItems = [{ ...item, entity_type: "ITEM", checkout_price_id: selected.priceId }] as unknown as (ItemType | BundleTypeExtended)[];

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
      {org && !usesCurrentCheckout(org) && (
        <StripeMultiPurchaseButton
          accountId={org.account_id || "acct_1Ry9rvDqtDds31FK"}
          org={org}
          lineItems={legacyLineItems}
          cartValue={selected.amount}
          // A price that isn't in Stripe yet can't be bought (the checkout route would otherwise fall back to the main price).
          disabled={!selected.priceId}
          label={selected.priceId ? buttonLabel : "Not available yet"}
          className={buttonClassName}
        />
      )}
      {org && usesCurrentCheckout(org) && (
        // A price that isn't in Stripe yet can't be bought.
        selected.priceId ? (
          <Link href={checkoutHref} className={buttonClassName}>
            {buttonLabel}
          </Link>
        ) : (
          <button type="button" disabled className={`${buttonClassName} disabled:cursor-not-allowed disabled:opacity-50`}>
            Not available yet
          </button>
        )
      )}
    </div>
  );
}
