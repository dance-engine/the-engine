import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import EventCheckout from "@dance-engine/ui/event/EventCheckout";
import { resolveTheme } from "@/components/content/themes/registry";
import { getDiscountPreview } from "@/lib/stripeDiscount";
import { withThemePreview } from "@/lib/themePreview";
import { usesCurrentCheckout } from "@dance-engine/schemas/checkoutVersion";

export default async function EventCheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ ksuid: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { ksuid } = await params;
  const query = await searchParams;
  const requestHeaders = await headers();
  const orgSlug = requestHeaders.get("x-site-org") || "default-org";
  const [eventResponse, orgResponse] = await Promise.all([
    fetch(`${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/public/${orgSlug}/events/${ksuid}`, { cache: "no-store" }),
    fetch(`${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/public/${orgSlug}/settings`, {
      next: { revalidate: 30, tags: [`org-settings-${orgSlug}`] },
    }),
  ]);
  if (!eventResponse.ok || !orgResponse.ok) notFound();

  const eventData = await eventResponse.json();
  const { organisation } = (await orgResponse.json()) as { organisation?: OrganisationType };
  // Only organisations on the current checkout_version have this page: the others check out from the event page.
  if (!eventData.event || !organisation || !usesCurrentCheckout(organisation)) notFound();

  const org = await withThemePreview(organisation);
  const code = typeof query.code === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(query.code) ? query.code : undefined;
  const discount = code && org.account_id ? await getDiscountPreview(code, org.account_id) : undefined;

  return (
    <EventCheckout
      eventData={eventData}
      org={org}
      eventKsuid={ksuid}
      discountCode={code}
      discount={discount}
      defaultPalette={resolveTheme(requestHeaders.get("x-site-theme")).eventPalette}
    />
  );
}
