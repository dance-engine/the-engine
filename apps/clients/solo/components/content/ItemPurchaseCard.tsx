"use client";

import { useState } from "react";
import Link from "next/link";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import { priceOptions, type PriceOption, type PurchasableItem } from "@/lib/itemPrices";

export type { PurchasableItem };

const formatPrice = (pence: number) => (pence === 0 ? "Free" : `£${(pence / 100).toFixed(2)}`);

/**
 * The price and buy button of an item purchase section. When the item has more than one price
 * (e.g. standard and student) the buyer picks one with a toggle; the button then takes them to the shop
 * checkout (/checkout) for that price, which asks for their details before payment like the event checkout.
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
