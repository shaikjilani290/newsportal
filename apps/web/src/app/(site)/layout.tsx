import type { Metadata, Viewport } from 'next';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { PwaRegister } from '@/components/pwa-register';
import { PwaOverlays } from '@/components/pwa-overlays';
import { MobilePrefsProvider } from '@/components/mobile-prefs-provider';
import { MobileBottomNav } from '@/components/mobile-bottom-nav';
import { getConfig } from '@/lib/server-api';
import type { CSSProperties } from 'react';

export async function generateMetadata(): Promise<Metadata> {
  const config = await getConfig();
  if (!config) return {};
  const branding = config.tenant.branding;
  const settings = config.tenant.settings;
  const name = settings.siteNameTe ?? config.tenant.name;
  const theme = branding.primaryColor || settings.primaryColor || '#b91c1c';
  return {
    applicationName: name,
    manifest: '/manifest.webmanifest',
    appleWebApp: { capable: true, title: branding.pwaShortName || branding.logoText || name, statusBarStyle: 'default' },
    icons: {
      icon: [
        { url: '/api/public/pwa-icon/192', sizes: '192x192', type: 'image/png' },
        { url: '/api/public/pwa-icon/64', sizes: '64x64', type: 'image/png' },
      ],
      apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
      shortcut: '/api/public/pwa-icon/64',
    },
    themeColor: theme,
  };
}

export async function generateViewport(): Promise<Viewport> {
  const config = await getConfig();
  const theme = config?.tenant.branding.primaryColor || config?.tenant.settings.primaryColor || '#b91c1c';
  return {
    width: 'device-width', initialScale: 1, maximumScale: 5, viewportFit: 'cover', themeColor: theme,
  };
}

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const config = await getConfig();
  if (!config) return <>{children}</>;
  const primary = config.tenant.branding.primaryColor || config.tenant.settings.primaryColor || '#b91c1c';
  const accent = config.tenant.branding.accentColor || config.tenant.settings.accentColor || '#f59e0b';
  const style = {
    '--brand': primary,
    '--brand-dark': config.tenant.branding.primaryColor || '#7f1d1d',
    '--accent': accent,
  } as CSSProperties;
  return (
    <PwaRegister tenantSlug={config.tenant.slug}>
      <MobilePrefsProvider tenantSlug={config.tenant.slug}>
        <div style={style} data-theme={config.tenant.branding.theme ?? 'classic'} className="min-h-screen">
          <Header config={config} />
          <main className="site-main">{children}</main>
          <Footer config={config} />
          <MobileBottomNav />
          <PwaOverlays />
        </div>
      </MobilePrefsProvider>
    </PwaRegister>
  );
}
