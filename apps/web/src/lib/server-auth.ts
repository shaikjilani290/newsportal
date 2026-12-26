import 'server-only';
import { cookies, headers } from 'next/headers';
import { STAFF_ROLES, safeRedirectPath, type AuthUser } from '@news/shared';

const INTERNAL_URL = process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000';
const STAFF = STAFF_ROLES as readonly string[];

/**
 * Server-side session lookup. Forwards the visitor's cookies and public host to
 * the API `/auth/me` endpoint, so the console layout knows the real role before
 * any HTML is rendered. Returns null for anonymous, expired or invalid sessions.
 */
export async function serverCurrentUser(): Promise<AuthUser | null> {
  const cookieHeader = cookies().toString();
  if (!cookieHeader) return null;
  const h = headers();
  const host = (h.get('x-forwarded-host') ?? h.get('host') ?? '').split(',')[0].trim();
  try {
    const res = await fetch(INTERNAL_URL + '/api/auth/me', {
      cache: 'no-store',
      headers: {
        cookie: cookieHeader,
        ...(host ? { 'x-forwarded-host': host } : {}),
        ...(process.env.INTERNAL_API_TOKEN ? { 'x-internal-token': process.env.INTERNAL_API_TOKEN } : {}),
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { user?: AuthUser };
    return data.user ?? null;
  } catch {
    return null;
  }
}

export function hasAnySessionCookie(): boolean {
  const store = cookies();
  return store.has('tn_at') || store.has('tn_csrf');
}

/** Path the visitor originally requested, forwarded by middleware. */
export function requestedPath(): string {
  return (headers().get('x-pathname') ?? '').trim();
}

export function isStaffRole(role: string): boolean {
  return STAFF.includes(role);
}

export function defaultLanding(role: string): string {
  if (role === 'super_admin') return '/superadmin';
  if (STAFF.includes(role)) return '/admin';
  return '/account';
}

export function loginRedirectUrl(nextPath?: string): string {
  const next = safeRedirectPath(nextPath ?? requestedPath(), '');
  if (!next) return '/login';
  return '/login?next=' + encodeURIComponent(next);
}
