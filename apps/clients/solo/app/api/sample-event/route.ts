import { NextResponse, type NextRequest } from "next/server";
import { getSampleEvent } from "@/lib/sampleEvent";

// Worked out per request, as its dates are always a few weeks away.
export const dynamic = "force-dynamic";

/** GET /api/sample-event?event=<ksuid> → { event }: a made-up event, in the shape the public events API returns. */
export function GET(request: NextRequest) {
  const event = getSampleEvent(request.nextUrl.searchParams.get("event") ?? "");
  return event ? NextResponse.json({ event }) : NextResponse.json({ message: "Event not found." }, { status: 404 });
}
