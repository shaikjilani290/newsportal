import { getConfig } from '@/lib/server-api';

export const dynamic = 'force-dynamic';

export async function GET() {
  const config = await getConfig();
  const name = config?.tenant.settings.siteNameTe ?? config?.tenant.name ?? 'Telugu News';
  const short = (config?.tenant.branding.pwaShortName || config?.tenant.branding.logoText || config?.tenant.settings.siteNameEn || name).slice(0, 24);
  const primary = config?.tenant.branding.primaryColor ?? config?.tenant.settings.primaryColor ?? '#b91c1c';
  const background = config?.tenant.branding.theme === 'midnight' ? '#0f1115' : '#fbf8f2';
  const icon = (size: number, purpose: 'any' | 'maskable') => ({
    src: '/api/public/pwa-icon/' + size + (purpose === 'maskable' ? '?maskable=1' : ''),
    sizes: size + 'x' + size, type: 'image/png', purpose,
  });
  const body = {
    id: '/', name, short_name: short,
    description: config?.tenant.settings.seoDescription ?? 'తాజా తెలుగు వార్తలు, ఈ-పేపర్, స్పాట్ న్యూస్',
    start_url: '/?source=pwa', scope: '/', display: 'standalone', display_override: ['standalone', 'minimal-ui'],
    orientation: 'portrait-primary', background_color: background, theme_color: primary, lang: 'te', dir: 'ltr',
    categories: ['news', 'magazines'], prefer_related_applications: false,
    icons: [
      icon(192, 'any'), icon(512, 'any'), icon(192, 'maskable'), icon(512, 'maskable'),
      { src: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png', purpose: 'any' },
    ],
    shortcuts: [
      { name: 'తాజా వార్తలు', short_name: 'తాజా', url: '/', icons: [{ src: '/api/public/pwa-icon/192', sizes: '192x192', type: 'image/png' }] },
      { name: 'స్పాట్ న్యూస్', short_name: 'స్పాట్', url: '/spot-news', icons: [{ src: '/api/public/pwa-icon/192', sizes: '192x192', type: 'image/png' }] },
      { name: 'ఈ-పేపర్', short_name: 'ఈ-పేపర్', url: '/epaper', icons: [{ src: '/api/public/pwa-icon/192', sizes: '192x192', type: 'image/png' }] },
      { name: 'నా ప్రొఫైల్', short_name: 'ప్రొఫైల్', url: '/profile', icons: [{ src: '/api/public/pwa-icon/192', sizes: '192x192', type: 'image/png' }] },
    ],
  };
  return new Response(JSON.stringify(body), {
    headers: { 'content-type': 'application/manifest+json', 'cache-control': 'public, max-age=300' },
  });
}
