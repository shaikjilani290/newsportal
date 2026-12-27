import type { Metadata, Viewport } from 'next';
import { Libre_Baskerville, Noto_Sans_Telugu, Noto_Serif_Telugu, Playfair_Display } from 'next/font/google';
import './globals.css';

const playfair = Playfair_Display({ subsets: ['latin'], variable: '--font-display', display: 'swap' });
const baskerville = Libre_Baskerville({ subsets: ['latin'], weight: ['400', '700'], style: ['normal', 'italic'], variable: '--font-serif-en', display: 'swap' });
const notoSerifTe = Noto_Serif_Telugu({ subsets: ['telugu', 'latin'], weight: ['400', '500', '600', '700', '800', '900'], variable: '--font-serif', display: 'swap' });
const notoSansTe = Noto_Sans_Telugu({ subsets: ['telugu', 'latin'], weight: ['400', '500', '600', '700'], variable: '--font-sans', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Telugu News Platform', template: '%s | Telugu News' },
  description: 'Multi-tenant Telugu and English news publishing platform with spot news, e-paper and reader subscriptions.',
  applicationName: 'Telugu News Platform',
  formatDetection: { telephone: false },
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icons/icon-192.png', apple: '/icons/icon-192.png' },
};
export const viewport: Viewport = {
  width: 'device-width', initialScale: 1, maximumScale: 5, viewportFit: 'cover', themeColor: '#b91c1c',
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="te" suppressHydrationWarning>
      <body className={`${playfair.variable} ${baskerville.variable} ${notoSerifTe.variable} ${notoSansTe.variable}`}>{children}</body>
    </html>
  );
}