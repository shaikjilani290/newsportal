import { STAFF_ROLES, safeRedirectPath } from '@news/shared';

const STAFF = STAFF_ROLES as readonly string[];

export function requestedNext(search: string): string {
  return safeRedirectPath(new URLSearchParams(search).get('next'), '');
}

export function landingPath(role: string): string {
  if (role === 'super_admin') return '/superadmin';
  if (STAFF.includes(role)) return '/admin';
  return '/account';
}

/**
 * Picks the post-login destination from the `next` query parameter, but only
 * when it stays inside the role's own area. Anything else (external URL,
 * protocol-relative URL, another role's console) falls back to the role's
 * default landing page.
 */
export function postLoginPath(role: string, search: string): string {
  const next = requestedNext(search);
  const fallback = landingPath(role);
  if (!next) return fallback;
  const isPlatform = role === 'super_admin';
  const isStaff = STAFF.includes(role);
  const inSuperadmin = next === '/superadmin' || next.startsWith('/superadmin/') || next.startsWith('/superadmin?');
  const inAdmin = next === '/admin' || next.startsWith('/admin/') || next.startsWith('/admin?');
  if (inSuperadmin) return isPlatform ? next : fallback;
  if (inAdmin) return isStaff ? next : fallback;
  return isPlatform ? fallback : next;
}
