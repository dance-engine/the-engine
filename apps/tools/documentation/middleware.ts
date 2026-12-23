import { clerkMiddleware } from '@clerk/nextjs/server';

export default clerkMiddleware(async (auth, request) => {
  const { pathname } = request.nextUrl;
  // API and diagram handlers return 401/403 instead of redirecting to HTML.
  if (pathname === '/' || pathname === '/docs' || pathname.startsWith('/docs/')) {
    await auth.protect();
  }
}, { signInUrl: '/user/sign-in' });

export const config = {
  matcher: ['/', '/docs/:path*', '/user/:path*', '/api/:path*', '/diagrams/:path*', '/__clerk/:path*'],
};
