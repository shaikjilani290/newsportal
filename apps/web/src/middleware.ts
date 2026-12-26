import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { safeRedirectPath } from '@news/shared';

// Headers that only the Next.js server (or the worker) may set when calling
// the NestJS API. Browsers must never be able to inject them: the proxy strips
// any client-supplied copy before forwarding.
const INTERNAL_HEADERS = [
  'x-internal-token',
  'x-tenant-slug',
  'x-platform-context',
  'x-revalidate-secret',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-real-ip',
];

const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000';

function proxyToApi(request: NextRequest, path: string): NextResponse {
  const isLegacyMedia = path.startsWith('/media/');
  const targetPath = isLegacyMedia ? '/api' + path : path;
  const target = new URL(targetPath + request.nextUrl.search, API_INTERNAL_URL);
  const headers = new Headers(request.headers);
  for (const name of INTERNAL_HEADERS) headers.delete(name);
  headers.set('x-forwarded-host', request.nextUrl.host);
  headers.set('x-forwarded-proto', request.nextUrl.protocol.replace(':', ''));
  return NextResponse.rewrite(target, { request: { headers } });
}

function guardConsole(request: NextRequest, path: string): NextResponse {
  const hasAccess = request.cookies.has('tn_at');
  const hasCsrf = request.cookies.has('tn_csrf');
  if (!hasAccess && !hasCsrf) {
    const login = new URL('/login', request.url);
    const next = safeRedirectPath(path + request.nextUrl.search, '/');
    if (next !== '/') login.searchParams.set('next', next);
    return NextResponse.redirect(login);
  }
  // Make the current path available to the server layout so an invalid or
  // expired session can redirect back to exactly this page after login.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-pathname', path + request.nextUrl.search);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

// 1. Proxy browser API calls to the NestJS service on the same origin.
//    Preserving the public Host header lets the API resolve the tenant (or
//    platform) from the request, exactly as it will behind Nginx/Caddy in
//    production, while internal-only headers from the browser are stripped.
// 2. Gate the newsroom/platform consoles before any HTML is rendered. The
//    server layouts additionally verify the session with the API and check the
//    role; this middleware step just avoids rendering a console shell for
//    completely anonymous visitors.
export function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path.startsWith('/api/') || path.startsWith('/media/')) return proxyToApi(request, path);
  if (path === '/admin' || path.startsWith('/admin/') || path === '/superadmin' || path.startsWith('/superadmin/')) {
    return guardConsole(request, path);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/api/:path*', '/media/:path*', '/admin', '/admin/:path*', '/superadmin', '/superadmin/:path*'],
};
