import { NextResponse, type NextRequest } from "next/server";
import type { EventResponseType } from "@dance-engine/schemas/events";
import { getExternalDestination } from "@dance-engine/schemas/eventLinks";

// Every visit is a click to count, so never cache this route.
export const dynamic = "force-dynamic";

const API = process.env.NEXT_PUBLIC_DANCE_ENGINE_API;

/**
 * /events/{ksuid}/go: counts a click on an external event's link, then sends the visitor to the organiser.
 * The destination always comes from the event in our API, never from the request, so this
 * can't be used to redirect people to arbitrary sites.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ ksuid: string }> }) {
  const { ksuid } = await params;
  const org = request.headers.get("x-site-org");
  const ownPage = new URL(`/events/${encodeURIComponent(ksuid)}`, request.url);

  if (!API || !org || org === "default-org") return NextResponse.redirect(ownPage);

  const eventPath = `${API}/public/${encodeURIComponent(org)}/events/${encodeURIComponent(ksuid)}`;
  const eventResponse = await fetch(eventPath, { next: { revalidate: 30 } }).catch(() => undefined);
  const event = eventResponse?.ok
    ? ((await eventResponse.json()) as { event?: EventResponseType }).event
    : undefined;
  const destination = event ? getExternalDestination(event) : undefined;

  // Hosted, missing or not live: there's nothing external to go to, so show our own page.
  if (!destination) return NextResponse.redirect(ownPage);

  // Counting must never hold anyone up or stop the redirect.
  await fetch(`${eventPath}/click`, { method: "POST", signal: AbortSignal.timeout(1500) }).catch(() => undefined);

  return NextResponse.redirect(destination);
}
