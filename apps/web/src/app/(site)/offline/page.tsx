import type { Metadata } from 'next';
import { OfflinePanel } from '@/components/mobile/offline-panel';

export const metadata: Metadata = { title: 'ఆఫ్‌లైన్' };

export default function OfflinePage() {
  return <OfflinePanel />;
}
