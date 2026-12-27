import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AdminShell } from '@/components/admin/admin-shell';
import { DashboardI18nProvider } from '@/components/admin/i18n-provider';
import { SessionRefresher } from '@/components/session-refresher';
import { defaultLanding, hasAnySessionCookie, isStaffRole, loginRedirectUrl, requestedPath, serverCurrentUser } from '@/lib/server-auth';
import { normalizeLanguage } from '@/lib/i18n';

export const metadata: Metadata = { title: { default: 'Newsroom', template: '%s | Newsroom' }, robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!hasAnySessionCookie()) redirect(loginRedirectUrl());
  const user = await serverCurrentUser();
  if (!user) return <SessionRefresher next={requestedPath() || '/admin'} />;
  if (!isStaffRole(user.role)) redirect(defaultLanding(user.role));
  // New tenants and staff start in English. The saved user preference (if any)
  // is applied after login, so the selection survives logout and later logins.
  const initialLanguage = normalizeLanguage(user.preferences?.dashboardLanguage ?? user.language ?? 'en');
  return (
    <DashboardI18nProvider initialLanguage={initialLanguage} locked={user.role === 'super_admin'}>
      <AdminShell>{children}</AdminShell>
    </DashboardI18nProvider>
  );
}
