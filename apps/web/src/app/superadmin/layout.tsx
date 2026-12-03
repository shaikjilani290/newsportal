import type { Metadata } from 'next';
import { SuperadminShell } from '@/components/superadmin/superadmin-shell';

export const metadata: Metadata = { title: { default: 'ప్లాట్‌ఫారమ్ నిర్వహణ', template: '%s | ప్లాట్‌ఫారమ్' }, robots: { index: false, follow: false } };

export default function SuperadminLayout({ children }: { children: React.ReactNode }) {
  return <SuperadminShell>{children}</SuperadminShell>;
}
