import { currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { getSoloEdgeConfig } from "@dance-engine/utils/solo-edge-config";
import { isSuperAdmin } from "../../../lib/isSuperAdmin";

export type SitesConfigResponse = {
  /** Org slug → its domains, from the solo Edge Config. */
  domains: Record<string, string[]>;
  /** Org slug → theme name (with any "--variant"). */
  themes: Record<string, string>;
  /** Slugs of the orgs with a website (a Sanity project). */
  websites: string[];
};

/**
 * GET /api/super-admin/sites
 * The solo Edge Config's domains, themes and websites for every org, for the sites status page.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!isSuperAdmin(user.publicMetadata)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const config = await getSoloEdgeConfig();
  const themes: Record<string, string> = {};
  Object.entries(config?.themes ?? {}).forEach(([theme, orgs]) => {
    orgs.forEach((org) => {
      themes[org] = theme;
    });
  });

  const body: SitesConfigResponse = {
    domains: config?.domains ?? {},
    themes,
    websites: Object.keys(config?.sanityProjects ?? {}),
  };
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}
