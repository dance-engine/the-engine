import { readReturn } from "../hostedReturn";
import { NextResponse, type NextRequest } from "next/server";

export async function POST(request: NextRequest) {
  const organisation = request.headers.get("x-site-org");
  const apiBase = process.env.NEXT_PUBLIC_DANCE_ENGINE_API?.replace(/\/$/, "");
  if (!organisation || organisation === "default-org") {
    return NextResponse.json({ message: "Organisation not found." }, { status: 404 });
  }

  const input = await request.json().catch(() => null);
  const body = input?.hosted ? readReturn(request, input.hosted, organisation, input.eventId) : input;
  if (input?.hosted && !body) return new NextResponse(null, { status: 410 });
  if (typeof body?.sessionId !== "string" || !body.sessionId ||
      typeof body?.clientSecret !== "string" || !body.clientSecret) {
    return NextResponse.json({ message: "Invalid checkout session." }, { status: 400 });
  }

  if (apiBase) {
    const response = await fetch(
      `${apiBase}/public/${encodeURIComponent(organisation)}/checkout/expire`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stripe_session_id: body.sessionId, stripe_client_secret: body.clientSecret }),
        cache: "no-store",
        signal: request.signal,
      },
    ).catch(() => null);
    if (response?.ok && input.hosted) {
      return NextResponse.json({ cart: body.cart }, { headers: { "Cache-Control": "no-store" } });
    }
    if (response?.ok) return new NextResponse(null, { status: 204 });
    if (response?.status === 409) {
      return NextResponse.json({ message: "This checkout has already completed." }, { status: 409 });
    }
  }
  return NextResponse.json({ message: "Unable to close checkout. Please try again." }, { status: 502 });
}
