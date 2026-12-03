import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { PwaRegister } from '@/components/pwa-register';
import { getConfig } from '@/lib/server-api';
import type { CSSProperties } from 'react';

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const config = await getConfig();
  if (!config) return <>{children}</>;
  const style = {
    '--brand': config.tenant.branding.primaryColor || config.tenant.settings.primaryColor || '#b91c1c',
    '--brand-dark': config.tenant.branding.primaryColor || '#7f1d1d',
    '--accent': config.tenant.branding.accentColor || config.tenant.settings.accentColor || '#f59e0b',
  } as CSSProperties;
  return (
    <div style={style} data-theme={config.tenant.branding.theme ?? 'classic'} className="min-h-screen">
      <Header config={config} />
      <main>{children}</main>
      <Footer config={config} />
      <PwaRegister tenantSlug={config.tenant.slug} />
    </div>
  );
}
