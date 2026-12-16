import { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import { arrangeItems, isPricingTableShown, type PricingTable } from "../../pricingTable/pricingTable";

export type PriceTier = "standard" | "student";

export type PricedEntity = (ItemType | BundleTypeExtended) & {
  secondary_price?: number;
  secondary_price_name?: string;
  stripe_secondary_price_id?: string;
  stripe_primary_price_id?: string;
  stripe_price_id?: string;
};

const isStudentLabel = (label?: string) =>
  label?.trim().toLowerCase() === "student";

export const hasStudentPricing = (entity?: Partial<PricedEntity> | null) =>
  Boolean(
    entity &&
      typeof entity.secondary_price === "number" &&
      entity.secondary_price >= 0 &&
      isStudentLabel(entity.secondary_price_name),
  );

export const getPriceInCents = (
  entity: Partial<PricedEntity> | null | undefined,
  tier: PriceTier,
) => {
  if (!entity) return 0;

  if (tier === "student" && hasStudentPricing(entity)) {
    return entity.secondary_price || 0;
  }

  return entity.primary_price || 0;
};

export const getPriceName = (
  entity: Partial<PricedEntity> | null | undefined,
  tier: PriceTier,
) => {
  if (!entity) return "Price";

  if (tier === "student" && hasStudentPricing(entity)) {
    return entity.secondary_price_name || "Student";
  }

  return entity.primary_price_name || "Price";
};

export const getStripePriceId = (
  entity: Partial<PricedEntity> | null | undefined,
  tier: PriceTier,
) => {
  if (!entity) return undefined;

  const valueMap = entity as Record<string, unknown>;
  const stripePriceId =
    typeof valueMap.stripe_price_id === "string"
      ? valueMap.stripe_price_id
      : undefined;
  const stripeSecondaryPriceId =
    typeof valueMap.stripe_secondary_price_id === "string"
      ? valueMap.stripe_secondary_price_id
      : undefined;
  const stripePrimaryPriceId =
    typeof valueMap.stripe_primary_price_id === "string"
      ? valueMap.stripe_primary_price_id
      : undefined;

  if (tier === "student" && hasStudentPricing(entity)) {
    return stripeSecondaryPriceId || stripePriceId;
  }

  return stripePrimaryPriceId || stripePriceId;
};

export const formatPounds = (amountInPence: number) =>
  `£${(amountInPence / 100).toFixed(2)}`;

/**
 * Whether an item can be picked and bought on its own, rather than only as part of a bundle.
 * Items are sold on their own unless they're marked not_purchaseable. A £0 item never is:
 * it has no Stripe price, so it can only come in a bundle.
 */
export const isSoldOnItsOwn = (
  item: { not_purchaseable?: boolean | null; primary_price?: number | null } | null | undefined,
) => Boolean(item && !item.not_purchaseable && (item.primary_price ?? 0) > 0);

/**
 * Whether the event has a pricing table and everything in it only comes in a pass. Its page then shows
 * the passes beside a dot grid (PricingDotGrid) rather than above a grid of item cards.
 */
export const isPassOnlyPricingTable = (
  table: PricingTable | null | undefined,
  items: ItemType[],
): table is PricingTable => {
  if (!isPricingTableShown(table)) return false;
  const placed = [...arrangeItems(table, items).cells.values()].flat();
  return placed.length > 0 && placed.every((item) => !isSoldOnItsOwn(item));
};
