import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import EventCheckout from "@dance-engine/ui/event/EventCheckout";
import { getDiscountPreview } from "@/lib/stripeDiscount";
import { withThemePreview } from "@/lib/themePreview";

export default async function EventCheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ ksuid: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { ksuid } = await params;
  const query = await searchParams;
  const orgSlug = (await headers()).get("x-site-org") || "default-org";
  const [eventResponse, orgResponse] = await Promise.all([
    fetch(`${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/public/${orgSlug}/events/${ksuid}`, { cache: "no-store" }),
    fetch(`${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/public/${orgSlug}/settings`, {
      next: { revalidate: 30, tags: [`org-settings-${orgSlug}`] },
    }),
  ]);
  if (!eventResponse.ok || !orgResponse.ok) notFound();

  const eventData = await eventResponse.json();
  const { organisation } = (await orgResponse.json()) as { organisation?: OrganisationType };
  if (!eventData.event || !organisation) notFound();

  const org = await withThemePreview(organisation);
  const items = typeof query.items === "string" ? query.items.split(",").filter(Boolean) : [];
  const tier = query.tier === "student" ? "student" : "standard";
  const code = typeof query.code === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(query.code) ? query.code : undefined;
  const discount = code && org.account_id ? await getDiscountPreview(code, org.account_id) : undefined;

  return (
    <EventCheckout
      eventData={eventData}
      org={org}
      eventKsuid={ksuid}
      items={items}
      tier={tier}
      discountCode={code}
      discount={discount}
    />
  );
}
