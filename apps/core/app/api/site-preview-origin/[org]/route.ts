import { NextResponse } from "next/server";
import { requireOrgAccess } from "@dance-engine/utils/solo-edge-config-write";
import { getSanityPreviewOrigin } from "../../../lib/sanity/projects";

type RouteContext = { params: Promise<{ org: string }> };

/**
 * GET /api/site-preview-origin/{org} → { origin }: where the org's solo site is, for the theme editor's preview
 * frame. The same origin Sanity's presentation tool frames (SANITY_PREVIEW_ORIGIN_TEMPLATE, the local dev
 * server, or the org's first domain); null when the org has no site.
 */
export async function GET(_request: Request, { params }: RouteContext) {
  const { org } = await params;
  try {
    await requireOrgAccess(org);
  } catch (error) {
    const status =
      error && typeof error === "object" && "status" in error && typeof error.status === "number" ? error.status : 403;
    return NextResponse.json({ error: (error as Error).message }, { status });
  }
  return NextResponse.json({ origin: await getSanityPreviewOrigin(org) });
}
