import { getConfig } from '@/lib/server-api';

export const dynamic = 'force-dynamic';
export async function GET() {
  const config = await getConfig();
  const name = config?.tenant.settings.siteNameTe ?? config?.tenant.name ?? 'Telugu News';
  const short = (config?.tenant.branding.logoText || name).slice(0, 14);
  const primary = config?.tenant.branding.primaryColor ?? '#b91c1c';
  const body = {
    name, short_name: short, description: config?.tenant.settings.seoDescription ?? 'తాజా తెలుగు వార్తలు, ఈ-పేపర్, స్పాట్ న్యూస్',
    id: '/', start_url: '/?source=pwa', scope: '/', display: 'standalone', orientation: 'portrait-primary',
    background_color: '#fbf8f2', theme_color: primary, lang: 'te', dir: 'ltr',
    categories: ['news', 'magazines'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'తాజా వార్తలు', url: '/', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'ఈ-పేపర్', url: '/epaper' },
      { name: 'స్పాట్ న్యూస్', url: '/spot-news' },
    ],
  };
  return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/manifest+json', 'cache-control': 'public, max-age=300' } });
}
