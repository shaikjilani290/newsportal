import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Telugu News Platform', template: '%s | Telugu News' },
  description: 'Multi-tenant Telugu and English news publishing platform with spot news, e-paper and reader subscriptions.',
  applicationName: 'Telugu News Platform',
  formatDetection: { telephone: false },
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icons/icon-192.png', apple: '/icons/icon-192.png' },
};
export const viewport: Viewport = {
  width: 'device-width', initialScale: 1, maximumScale: 5, themeColor: '#b91c1c',
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="te"><body>{children}</body></html>;
}