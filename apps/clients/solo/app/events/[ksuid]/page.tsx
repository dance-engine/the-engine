import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { EventResponseType } from "@dance-engine/schemas/events";
import { getEventLink, getExternalDestination } from "@dance-engine/schemas/eventLinks";
import Event from "@dance-engine/ui/Event";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import { resolveEventPage, resolveTheme } from "@/components/content/themes/registry";
import Header from "@/components/header/Header";
import DanceEngineFooter from "@/components/footer/DanceEngine";
import { getDiscountPreview } from "@/lib/stripeDiscount";
import { isSampleEvent, sampleEventUrl } from "@/lib/sampleEvent";
import { THEME_PREVIEW_HEADER, withThemePreview } from "@/lib/themePreview";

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
  // Sample events are never for sale either.
  const sample = isSampleEvent(ksuid);
  const preview = sample || "preview" in query;
  // /events/<ksuid>?code=SUMMER20 pre-applies a Stripe promotion code at checkout.
  const rawCode = Array.isArray(query.code) ? query.code[0] : query.code;
  const discountCode =
    rawCode && /^[A-Za-z0-9_-]{1,64}$/.test(rawCode.trim()) ? rawCode.trim() : undefined;
  const requestHeaders = await headers();
  // Sample events are only for the core theme editor's preview, not part of the live site.
  if (sample && !requestHeaders.get(THEME_PREVIEW_HEADER)) notFound();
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
  if (orgSlug !== "default-org" && !sample) {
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

  const theme = resolveTheme(requestHeaders.get("x-site-theme"));

  return (
    <div className="flex min-h-screen flex-col bg-de-background-dark text-white">
      <Header org={org} />
      <main className="flex w-full flex-1 flex-col items-center">
        {orgSlug === "default-org" ? (
          <div>Loading Event</div>
        ) : (
          <Event
            org={org}
            eventKsuid={ksuid}
            components={resolveEventPage(theme, requestHeaders.get("x-site-event-layout"))}
            defaultPalette={theme.eventPalette}
            eventUrl={sample ? sampleEventUrl(ksuid) : undefined}
            preview={preview}
            discountCode={discountCode}
            discount={discount}
          />
        )}
      </main>
      <DanceEngineFooter />
    </div>
  );
}
