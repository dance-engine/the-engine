// import next from 'next';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getSoloEdgeConfig, toDomainLookupMap, normalizePath, redirectLookupKeys } from '@dance-engine/utils/solo-edge-config';
import { STANDARD_EVENT_LAYOUT, joinSoloThemeName, splitSoloThemeName } from '@dance-engine/utils/solo-themes';




export async function middleware(request: NextRequest) {
  const nextHost = request.nextUrl.hostname;
  const headerHost = request.headers.get("Host")?.split(':')?.[0] || 'localhost';
  const hostname = nextHost === 'localhost' ? headerHost : nextHost;
  const soloEdgeConfig = await getSoloEdgeConfig();
  const edgeDomainToOrgMap = soloEdgeConfig?.domains ? toDomainLookupMap(soloEdgeConfig.domains) : null;
  const edgeOrgToThemeMap = soloEdgeConfig?.themes ? toDomainLookupMap(soloEdgeConfig.themes) : null;

  // <org>.localhost on this computer, or <org>.danceengine from a phone (a name set up on the local network).
  const localOrganisation = process.env.NODE_ENV === 'development'
    ? hostname.match(/^(?:www\.)?([a-z0-9]+(?:-[a-z0-9]+)*)\.(?:localhost|danceengine)$/)?.[1]
    : null;
  const org = localOrganisation || edgeDomainToOrgMap?.[hostname] || 'default-org';
  // The core theme editor's preview: the colours being edited, and the theme if another one is being tried out.
  const themePreview = request.nextUrl.searchParams.get('theme-preview');
  const isThemePreview = Boolean(themePreview && themePreview.length <= 2000);
  const previewName = isThemePreview ? request.nextUrl.searchParams.get('theme-preview-name') : null;
  const previewTheme = previewName && /^[a-z0-9-]{1,200}$/.test(previewName) ? previewName : null;

  // The org's theme, any variant and its event layout are stored as one name.
  const { eventLayout, ...themeAndVariant } = splitSoloThemeName(previewTheme || edgeOrgToThemeMap?.[org] || 'default');
  const theme = joinSoloThemeName(themeAndVariant);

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
  // Always overwritten, so a visitor can't send the header themselves.
  headers.set('x-site-event-layout', eventLayout || STANDARD_EVENT_LAYOUT);

  // ?preview on any page: event listings include draft events (lib/preview.ts). Always overwritten, like the
  // theme preview below, so a visitor can't send the header themselves.
  headers.delete('x-site-preview');
  if (request.nextUrl.searchParams.has('preview')) headers.set('x-site-preview', '1');

  // The colours being edited in core, for withThemePreview (lib/themePreview.ts).
  // Always overwritten, so a visitor can't send the header themselves. Previews aren't for search engines.
  headers.delete('x-theme-preview');
  if (themePreview && isThemePreview) {
    headers.set('x-theme-preview', themePreview);
    const response = NextResponse.next({ request: { headers } });
    response.headers.set('X-Robots-Tag', 'noindex');
    return response;
  }

  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ['/:path*'],
};
