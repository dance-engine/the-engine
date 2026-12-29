import { NextResponse } from "next/server";
import { getSampleEvent } from "@/lib/sampleEvent";

// Worked out per request, as its dates are always a few weeks away.
export const dynamic = "force-dynamic";

/** GET /api/sample-event → { event }: a made-up event, in the shape the public events API returns. */
export function GET() {
  return NextResponse.json({ event: getSampleEvent() });
}
