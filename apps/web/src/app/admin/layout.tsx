import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AdminShell } from '@/components/admin/admin-shell';
import { SessionRefresher } from '@/components/session-refresher';
import { defaultLanding, hasAnySessionCookie, isStaffRole, loginRedirectUrl, requestedPath, serverCurrentUser } from '@/lib/server-auth';

export const metadata: Metadata = { title: { default: 'న్యూస్‌రూమ్', template: '%s | న్యూస్‌రూమ్' }, robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!hasAnySessionCookie()) redirect(loginRedirectUrl());
  const user = await serverCurrentUser();
  if (!user) return <SessionRefresher next={requestedPath() || '/admin'} />;
  if (!isStaffRole(user.role)) redirect(defaultLanding(user.role));
  return <AdminShell>{children}</AdminShell>;
}
