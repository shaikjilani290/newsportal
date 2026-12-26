import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SuperadminShell } from '@/components/superadmin/superadmin-shell';
import { SessionRefresher } from '@/components/session-refresher';
import { defaultLanding, hasAnySessionCookie, loginRedirectUrl, requestedPath, serverCurrentUser } from '@/lib/server-auth';

export const metadata: Metadata = { title: { default: 'ప్లాట్‌ఫారమ్ నిర్వహణ', template: '%s | ప్లాట్‌ఫారమ్' }, robots: { index: false, follow: false } };

export default async function SuperadminLayout({ children }: { children: React.ReactNode }) {
  if (!hasAnySessionCookie()) redirect(loginRedirectUrl());
  const user = await serverCurrentUser();
  if (!user) return <SessionRefresher next={requestedPath() || '/superadmin'} />;
  if (user.role !== 'super_admin') redirect(defaultLanding(user.role));
  return <SuperadminShell>{children}</SuperadminShell>;
}
