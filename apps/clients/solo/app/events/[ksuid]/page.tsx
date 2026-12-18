import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { EventResponseType } from "@dance-engine/schemas/events";
import { getEventLink, getExternalDestination } from "@dance-engine/schemas/eventLinks";
import Event from "@dance-engine/ui/Event";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import Header from "@/components/header/Header";
import DanceEngineFooter from "@/components/footer/DanceEngine";
import { getDiscountPreview } from "@/lib/stripeDiscount";
import { withThemePreview } from "@/lib/themePreview";

export default async function EventPage({
  params,
  searchParams,
}: {
  params: Promise<{ ksuid: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { ksuid } = await params;
  // /events/<ksuid>?preview also shows the event while it is still a draft.
  const query = await searchParams;
  const preview = "preview" in query;
  // /events/<ksuid>?code=SUMMER20 pre-applies a Stripe promotion code at checkout.
  const rawCode = Array.isArray(query.code) ? query.code[0] : query.code;
  const discountCode =
    rawCode && /^[A-Za-z0-9_-]{1,64}$/.test(rawCode.trim()) ? rawCode.trim() : undefined;
  const requestHeaders = await headers();
  const orgSlug = requestHeaders.get("x-site-org") || "default-org";
  const orgResponse = await fetch(
    `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/public/${orgSlug}/settings`,
    {
      next: {
        revalidate: 30,
        tags: [`org-settings-${orgSlug}`],
      },
    },
  );
  const orgData = (await orgResponse.json()) as {
    organisation?: OrganisationType;
  };
  // In the core theme editor's preview, the colours being edited stand in for the saved ones.
  const org = await withThemePreview(orgData.organisation || ({
    name: "Unknown Organisation",
    organisation: "unknown-org",
    description:
      '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"No organisation found for this domain"}]}]}',
  } as OrganisationType));

  // "Redirect to Event Site" events have no page here: send people straight to the organiser's site.
  if (orgSlug !== "default-org") {
    const eventResponse = await fetch(
      `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/public/${orgSlug}/events/${ksuid}${preview ? "?preview" : ""}`,
      { next: { revalidate: 30 } },
    );
    if (eventResponse.ok) {
      const { event } = (await eventResponse.json()) as { event?: EventResponseType };
      const link = event ? getEventLink(event) : undefined;
      if (event && link?.external) {
        // Normally via /go, which counts the click. /go only knows live events, so previews of a draft
        // go straight to the organiser (uncounted) rather than ending up on a "not found" page.
        const destination = preview ? getExternalDestination(event) : undefined;
        redirect(destination ?? link.href);
      }
    }
  }

  const discount =
    discountCode && org.account_id
      ? await getDiscountPreview(discountCode, org.account_id)
      : undefined;

  return (
    <div className="flex min-h-screen flex-col bg-de-background-dark text-white">
      <Header org={org} />
      <main className="flex w-full flex-1 flex-col items-center">
        {orgSlug === "default-org" ? (
          <div>Loading Event</div>
        ) : (
          <Event
            previewLayout={preview && typeof query.layout === "string" ? query.layout : undefined}
            siteTheme={requestHeaders.get("x-site-theme") ?? undefined} org={org} eventKsuid={ksuid} preview={preview} discountCode={discountCode} discount={discount} />
        )}
      </main>
      <DanceEngineFooter />
    </div>
  );
}
