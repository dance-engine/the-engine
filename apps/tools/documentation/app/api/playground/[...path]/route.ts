import { auth } from '@clerk/nextjs/server';
import { getViewer } from '@/lib/viewer';
import spec from '../../../../../../../packages/api-spec/openapi.json';

const routes = Object.entries(spec.paths).flatMap(([template, operations]) =>
  Object.entries(operations).map(([method, operation]) => {
    const security = ('security' in operation ? operation.security : undefined) ?? spec.security ?? [];
    return {
      method,
      segments: template.slice(1).split('/'),
      requiresToken: security.length > 0 && !security.some((rule: object) => !Object.keys(rule).length),
    };
  }),
);

type Context = { params: Promise<{ path: string[] }> };

function error(status: number, message: string) {
  return Response.json({ message }, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function forward(request: Request, { params }: Context) {
  const viewer = await getViewer();
  if (!viewer.signedIn) return error(401, 'Sign in to Dance Engine.');
  if (!viewer.developer) return error(403, 'Developer access required.');

  const { path } = await params;
  const method = request.method.toLowerCase();
  const origin = request.headers.get('origin');
  const url = new URL(request.url);
  const site = request.headers.get('sec-fetch-site');
  if ((site && site !== 'same-origin') ||
      (origin && (!URL.canParse(origin) || new URL(origin).host !== request.headers.get('host'))) ||
      (method !== 'get' && !origin && site !== 'same-origin')) {
    return error(403, 'Only same-origin playground requests are allowed.');
  }

  // Only forward documented operations. Never accept a destination from the browser.
  const route = routes.find(({ segments, method: verb }) =>
    verb === method && segments.length === path.length &&
    segments.every((part, i) => part.startsWith('{')
        ? /^[\w-]+$/.test(path[i])
        : part === path[i]),
  );
  if (!route) return error(404, 'Unknown API operation or invalid path parameter.');

  const base = process.env.DANCE_ENGINE_PREVIEW_API;
  if (!base) return error(503, 'The preview API has not been configured.');
  const headers = new Headers({ Accept: 'application/json' });

  try {
    const target = new URL(base);
    if (target.protocol !== 'https:') return error(503, 'The preview API requires HTTPS.');
    target.pathname = '/' + path.join('/');
    target.search = url.search;
    // Use the developer's session only for protected preview operations.
    if (route.requiresToken) {
      const { getToken } = await auth();
      const token = await getToken();
      if (!token) return error(401, 'Your session expired. Sign in again.');
      headers.set('Authorization', `Bearer ${token}`);
    }

    const body = method === 'get' ? undefined : await request.text();
    if (body) headers.set('Content-Type', 'application/json');
    const response = await fetch(target, {
      method: request.method,
      headers,
      body: body || undefined,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    });
    // Exclude upstream cookies, redirects and infrastructure headers.
    return new Response(response.body, {
      status: response.status,
      headers: {
        'Content-Type': response.body && response.headers.get('content-type')?.includes('json')
          ? 'application/json'
          : 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return error(502, 'Could not reach the preview API.');
  }
}

export { forward as GET, forward as POST, forward as PUT, forward as DELETE, forward as PATCH };
