import { currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { getSoloEdgeConfig } from "@dance-engine/utils/solo-edge-config";
import { isSuperAdmin } from "../../../../lib/isSuperAdmin";

export type SiteCheckResult = {
  domain: string;
  ok: boolean;
  /** HTTP status of the final response, after redirects. */
  status: number | null;
  /** Time to the response headers, in ms. */
  ms: number | null;
  /** Where the request ended up, when it was redirected. */
  finalUrl: string | null;
  error: string | null;
};

const TIMEOUT_MS = 10_000;

/**
 * GET /api/super-admin/sites/check?domain=example.com
 * Requests https://{domain}/ from the server and reports how it responded.
 * Only domains in the solo Edge Config can be checked, so this can't be used to fetch arbitrary URLs.
 */
export async function GET(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!isSuperAdmin(user.publicMetadata)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const domain = new URL(request.url).searchParams.get("domain")?.trim().toLowerCase() ?? "";
  const config = await getSoloEdgeConfig();
  const knownDomains = new Set(
    Object.values(config?.domains ?? {}).flatMap((domains) => domains.map((d) => d.toLowerCase())),
  );
  if (!domain || !knownDomains.has(domain)) {
    return NextResponse.json({ error: "Unknown domain" }, { status: 400 });
  }

  const started = Date.now();
  const result: SiteCheckResult = { domain, ok: false, status: null, ms: null, finalUrl: null, error: null };

  try {
    const response = await fetch(`https://${domain}/`, {
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "User-Agent": "DanceEngine-SiteCheck/1.0" },
    });
    result.ms = Date.now() - started;
    result.status = response.status;
    result.ok = response.ok;
    if (response.redirected) result.finalUrl = response.url;
    // Don't download the page body.
    await response.body?.cancel();
  } catch (error) {
    result.ms = Date.now() - started;
    const err = error as Error & { cause?: { code?: string; message?: string } };
    result.error =
      err.name === "TimeoutError"
        ? `No response after ${TIMEOUT_MS / 1000}s`
        : err.cause?.code ?? err.cause?.message ?? err.message;
  }

  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
