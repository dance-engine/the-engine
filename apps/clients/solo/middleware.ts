// import next from 'next';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getSoloEdgeConfig, toDomainLookupMap, normalizePath, redirectLookupKeys } from '@dance-engine/utils/solo-edge-config';




export async function middleware(request: NextRequest) {
  const nextHost = request.nextUrl.hostname;
  const headerHost = request.headers.get("Host")?.split(':')?.[0] || 'localhost';
  const hostname = nextHost === 'localhost' ? headerHost : nextHost;
  const soloEdgeConfig = await getSoloEdgeConfig();
  const edgeDomainToOrgMap = soloEdgeConfig?.domains ? toDomainLookupMap(soloEdgeConfig.domains) : null;
  const edgeOrgToThemeMap = soloEdgeConfig?.themes ? toDomainLookupMap(soloEdgeConfig.themes) : null;

  const localOrganisation = process.env.NODE_ENV === 'development'
    ? hostname.match(/^(?:www\.)?([a-z0-9]+(?:-[a-z0-9]+)*)\.localhost$/)?.[1]
    : null;
  const org = localOrganisation || edgeDomainToOrgMap?.[hostname] || 'default-org';
  const theme = edgeOrgToThemeMap?.[org] || 'default';

  // Redirect at the edge before route rendering to avoid first-paint flashes.
  // /events is a public bypass route that always renders the index page, skipping any configured redirects.
  const isEventsPage = normalizePath(request.nextUrl.pathname) === '/events';
  if (!isEventsPage && (request.method === 'GET' || request.method === 'HEAD')) {
    const normalizedPath = normalizePath(request.nextUrl.pathname);
    const orgRedirects = soloEdgeConfig?.redirects?.[org];

    if (orgRedirects && typeof orgRedirects === 'object') {
      const redirectKey = redirectLookupKeys(hostname, normalizedPath).find((key) => orgRedirects[key]);
      const redirectPath = redirectKey ? orgRedirects[redirectKey] : null;
      if (typeof redirectPath === 'string') {
        let target: URL | null = null;

        if (redirectPath.startsWith('/')) {
          target = new URL(redirectPath, request.url);
        } else {
          try {
            const externalUrl = new URL(redirectPath);
            if (externalUrl.protocol === 'http:' || externalUrl.protocol === 'https:') {
              target = externalUrl;
            }
          } catch {
            target = null;
          }
        }

        if (target) {
          const redirectUrl = target;
          // Keep the target's own query params and pass through incoming ones;
          // params configured on the redirect target win on conflict.
          request.nextUrl.searchParams.forEach((value, key) => {
            if (!redirectUrl.searchParams.has(key)) {
              redirectUrl.searchParams.append(key, value);
            }
          });
          return NextResponse.redirect(redirectUrl);
        }
      }
    }
  }

  const headers = new Headers(request.headers);
  headers.set('x-site-org', org);
  headers.set('x-site-theme', theme);
  headers.set('x-site-domain', hostname);

  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ['/:path*'],
};
