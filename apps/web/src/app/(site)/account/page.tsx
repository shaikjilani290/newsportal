import type { Metadata } from 'next';
import { AccountDashboard } from '@/components/account-dashboard';
export const metadata: Metadata = { title: 'నా ఖాతా' };
export default function AccountPage() { return <AccountDashboard />; }
