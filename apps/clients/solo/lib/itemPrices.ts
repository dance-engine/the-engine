// Shop item prices, shared by the item purchase card (client) and the shop checkout page (server).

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
