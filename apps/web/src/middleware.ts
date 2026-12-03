import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Proxy browser API calls to the NestJS service on the same origin. Preserving
// the public Host header is what lets the API resolve the tenant (or platform)
// from the request, exactly as it will behind Caddy in production.
export function middleware(request: NextRequest) {
  if (!request.nextUrl.pathname.startsWith('/api/')) return NextResponse.next();
  const api = process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000';
  const target = new URL(request.nextUrl.pathname + request.nextUrl.search, api);
  const headers = new Headers(request.headers);
  headers.set('x-forwarded-host', request.nextUrl.host);
  headers.set('x-forwarded-proto', request.nextUrl.protocol.replace(':', ''));
  return NextResponse.rewrite(target, { request: { headers } });
}

export const config = { matcher: '/api/:path*' };
