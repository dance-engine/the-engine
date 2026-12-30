import { headers } from "next/headers";
import { notFound } from "next/navigation";
import ShopCheckout from "@dance-engine/ui/ShopCheckout";
import Header from "@/components/header/Header";
import DanceEngineFooter from "@/components/footer/DanceEngine";
import { getOrganisationSettings } from "@/components/content/SanityContentRoute";
import { getPublicCatalogueItem } from "@/components/content/themes/default/ItemPurchaseSection";
import OrgColourStyle from "@/components/OrgColourStyle";
import { resolveTheme } from "@/components/content/themes/registry";
import { ORG_COLOURS_CLASS } from "@/lib/orgColourCss";
import { priceOptions } from "@/lib/itemPrices";
import { withThemePreview } from "@/lib/themePreview";
import { usesCurrentCheckout } from "@dance-engine/schemas/checkoutVersion";

// Checkout for one shop item (an organisation item, not tied to an event), from an item purchase section's
// button: /checkout?item={ksuid}&price={primary|secondary|tertiary}. Items that can't be bought on their own,
// and prices that aren't offered or published to Stripe, aren't found. The API checks all of this again.
// Only organisations on the current checkout_version have this page: the others buy from the item's own button.
export default async function ShopCheckoutPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const ksuid = typeof query.item === "string" ? query.item : undefined;
  const tier = typeof query.price === "string" ? query.price : "primary";
  const requestHeaders = await headers();
  const organisation = requestHeaders.get("x-site-org") || "default-org";
  const { palette } = resolveTheme(requestHeaders.get("x-site-theme"));

  const [item, savedOrg] = await Promise.all([getPublicCatalogueItem(organisation, ksuid), getOrganisationSettings(organisation)]);
  const price = item ? priceOptions(item).find((option) => option.tier === tier) : undefined;
  if (!item || !savedOrg || !usesCurrentCheckout(savedOrg) || !price?.priceId) notFound();
  const org = await withThemePreview(savedOrg);

  return (
    <div className={`${ORG_COLOURS_CLASS} flex min-h-screen flex-col`}>
      <OrgColourStyle org={org} defaults={palette} />
      <Header org={org} />
      <div className="flex-1">
        <ShopCheckout
          org={org}
          defaultPalette={palette}
          item={{
            ksuid: item.ksuid,
            name: item.name,
            description: item.description,
            priceTier: price.tier,
            priceName: price.name,
            amount: price.amount,
          }}
        />
      </div>
      <DanceEngineFooter org={organisation} mode="dark" />
    </div>
  );
}
