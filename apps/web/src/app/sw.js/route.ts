export const dynamic = 'force-static';

export async function GET() {
  const build = Date.now().toString(36);
  const sw = String.raw`
const params = new URL(self.location.href).searchParams;
const TENANT = (params.get('tenant') || 'default').replace(/[^a-z0-9-]/gi, '').toLowerCase();
const PUBLICATION = 'Telugu News';
const BUILD = '${build}';
const VERSION = 'tn-v2-' + TENANT + '-' + BUILD;
const PREFIX = 'tn-' + TENANT + '-';
const STATIC = ['/icons/icon-192.png', '/icons/icon-512.png', '/icons/maskable-512.png', '/icons/apple-touch-icon.png', '/icons/favicon-32.png'];
const PRIVATE_PREFIXES = ['/admin', '/superadmin', '/account', '/login', '/register', '/subscribe', '/impersonate', '/profile', '/bookmarks', '/api/'];
const CACHEABLE_NAV = ['/', '/category/', '/district/', '/tag/', '/telugu-news/', '/spot-news', '/epaper', '/pages/', '/search', '/categories', '/local', '/offline'];
const ASSET_RE = /\/_next\/static\/|\.(?:png|webp|jpg|jpeg|svg|css|js|woff2?)$/i;

function isPrivatePath(pathname) {
  return PRIVATE_PREFIXES.some((prefix) => pathname === prefix.replace(/\/$/, '') || pathname.startsWith(prefix));
}

function isCacheableNavigation(pathname) {
  if (!pathname || pathname === '/') return true;
  return CACHEABLE_NAV.some((entry) => (entry === '/' ? pathname === '/' : pathname === entry || pathname.startsWith(entry)));
}

function isPublicMedia(url) {
  if (!url.pathname.startsWith('/api/media/')) return false;
  if (url.pathname.startsWith('/api/media/signed')) return false;
  const full = url.pathname + url.search;
  if (/\/epaper\/.*-high\.webp$/i.test(url.pathname)) return false;
  if (/\/epaper\/.*\/original\.pdf$/i.test(url.pathname)) return false;
  if (url.pathname.includes('/premium/')) return false;
  if (full.includes('premium')) return false;
  return /\.(?:webp|png|jpe?g|avif)$/i.test(url.pathname);
}

function canStoreResponse(response, allowPrivate) {
  if (!response) return false;
  if (!response.ok) return false;
  if (response.type === 'opaque' || response.type === 'error') return false;
  if (response.headers.get('set-cookie')) return false;
  // App Router pages are rendered per-request and often carry private/no-store
  // cache headers; the public navigation allowlist is still safe to cache so
  // the shell works offline. Private routes never reach this check.
  if (allowPrivate) return true;
  const cacheControl = (response.headers.get('cache-control') || '').toLowerCase();
  if (cacheControl.includes('no-store') || cacheControl.includes('private')) return false;
  return true;
}

async function putIfCacheable(cacheName, request, response, allowPrivate) {
  if (!canStoreResponse(response, allowPrivate)) return response;
  // Clone synchronously before the first await: the caller returns the
  // response to the page immediately, and cloning after an await races with
  // the body being consumed (which used to make caching fail silently).
  let copy;
  try { copy = response.clone(); } catch (error) { return response; }
  try {
    const cache = await caches.open(cacheName);
    // Key by URL with a plain GET request: Cache.put rejects navigation-mode
    // requests in Chromium, which would silently skip public page caching.
    const key = new Request(typeof request === 'string' ? request : request.url, { method: 'GET' });
    await cache.put(key, copy);
  } catch (error) { /* storage quota or unsupported scheme */ }
  return response;
}

// Self-contained offline fallback: never depends on a Next.js page chunk (which
// may not be cached when the network drops), yet still lists locally saved
// bookmarks from localStorage.
function offlineShell() {
  const css = 'body{margin:0;background:#fbf8f2;color:#161412;font-family:system-ui,-apple-system,sans-serif}main{max-width:520px;margin:0 auto;padding:48px 20px;text-align:center}.ic{width:64px;height:64px;margin:0 auto;border-radius:999px;background:#f4eee3;color:#b91c1c;display:grid;place-items:center;font-size:28px;font-weight:900}h1{font-size:24px;margin:16px 0 8px}p{color:#6b6459;line-height:1.6;font-size:14px}.btns{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:20px}.btn{display:inline-block;padding:10px 16px;border-radius:12px;background:#b91c1c;color:#fff;text-decoration:none;font-weight:800;font-size:14px}.btn2{background:#fff;color:#161412;border:1px solid #e4dccd}.saved{margin-top:24px;text-align:left;background:#fff;border:1px solid #e4dccd;border-radius:18px;padding:14px}.saved:empty{display:none}.saved h2{font-size:14px;margin:0 0 6px}.saved a{display:block;padding:10px 0;border-bottom:1px solid #e4dccd;color:#161412;text-decoration:none;font-weight:700;font-size:14px}.saved a:last-child{border-bottom:0}';
  const script = '(function(){try{var rows=JSON.parse(localStorage.getItem("tn:' + TENANT + ':bookmarks")||"[]");var box=document.getElementById("tn-offline-saved");if(!box||!Array.isArray(rows)||!rows.length)return;var title=document.createElement("h2");title.textContent="సేవ్ చేసిన వార్తలు";box.appendChild(title);rows.slice(0,8).forEach(function(row){if(!row||!row.id)return;var a=document.createElement("a");a.href="/telugu-news/"+(row.categorySlug||"news")+"/"+row.slug+"-"+row.id;a.textContent=row.titleTe||"వార్త";box.appendChild(a);});}catch(e){}})();';
  const html = '<!doctype html><html lang="te"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>ఆఫ్‌లైన్</title><style>' + css + '</style></head><body><main data-mobile-offline><div class="ic">!</div><h1>మీరు ఆఫ్‌లైన్‌లో ఉన్నారు</h1><p>ఇంటర్నెట్ రాగానే తాజా వార్తలు లోడ్ అవుతాయి. మీరు ఇంతకుముందు చదివినవి, సేవ్ చేసినవి దిగువన ఉన్నాయి.</p><div class="btns"><a class="btn" href="/">హోమ్‌కు వెళ్లండి</a><a class="btn btn2" href="/bookmarks">సేవ్ చేసినవి</a></div><div class="saved" id="tn-offline-saved"></div></main><script>' + script + '</script></body></html>';
  return new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

self.addEventListener('install', (event) => {
  // Precache tenant icons. Activation is controlled by the page (SKIP_WAITING)
  // so readers can choose when to load a new edition, except on the very first
  // install where the page promotes us immediately.
  event.waitUntil(caches.open(VERSION).then((cache) => Promise.allSettled(STATIC.map((url) => cache.add(new Request(url, { cache: 'reload' }))))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith('tn-') && key !== VERSION).map((key) => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
  if (data.type === 'CLEAR_PUBLIC_CACHES') {
    event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key === VERSION || key === VERSION + '-media').map((key) => caches.delete(key)))));
  }
});

async function handleNavigation(event, url) {
  const request = event.request;
  const cacheable = isCacheableNavigation(url.pathname) && !isPrivatePath(url.pathname);
  try {
    const fresh = await fetch(request);
    if (cacheable && canStoreResponse(fresh, true)) {
      event.waitUntil(putIfCacheable(VERSION, request, fresh, true));
    }
    return fresh;
  } catch (error) {
    // Serve the cached shell for public pages already visited; everything else
    // (including the /offline route itself) gets the self-contained fallback.
    if (cacheable && url.pathname !== '/offline') {
      const cache = await caches.open(VERSION);
      const cached = await cache.match(new Request(request.url, { method: 'GET' }));
      if (cached) return cached;
    }
    return offlineShell();
  }
}

async function handleAsset(event, url, cacheName) {
  const cached = await caches.match(event.request);
  if (cached) return cached;
  const fresh = await fetch(event.request);
  if (canStoreResponse(fresh)) event.waitUntil(putIfCacheable(cacheName || VERSION, event.request, fresh));
  return fresh;
}

async function handleMedia(event, url) {
  const cacheName = VERSION + '-media';
  const cache = await caches.open(cacheName);
  const cached = await cache.match(event.request);
  if (cached) return cached;
  const fresh = await fetch(event.request);
  if (canStoreResponse(fresh)) {
    event.waitUntil(cache.put(event.request, fresh.clone()).then(async () => {
      const keys = await cache.keys();
      if (keys.length > 120) await Promise.all(keys.slice(0, keys.length - 120).map((key) => cache.delete(key)));
    }).catch(() => undefined));
  }
  return fresh;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  let url;
  try { url = new URL(request.url); } catch (error) { return; }
  if (url.origin !== self.location.origin) return;

  if (url.pathname === '/sw.js' || url.pathname === '/manifest.webmanifest') return;
  if (url.pathname.startsWith('/_next/webpack-hmr') || url.pathname.startsWith('/_next/static/chunks/webpack')) return;

  // RSC payload requests (client-side navigation) are always live; never cache them.
  if (url.searchParams.has('_rsc') || request.headers.get('RSC') === '1') return;

  if (url.pathname.startsWith('/api/')) {
    if (isPublicMedia(url)) { event.respondWith(handleMedia(event, url)); return; }
    if (url.pathname.startsWith('/api/public/pwa-icon/')) { event.respondWith(handleAsset(event, url, VERSION + '-media')); return; }
    return;
  }

  if (isPrivatePath(url.pathname)) {
    if (request.mode === 'navigate') { event.respondWith(handleNavigation(event, url)); }
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(event, url));
    return;
  }

  if (url.pathname.startsWith('/_next/static/') || ASSET_RE.test(url.pathname)) {
    // Next.js image optimizer URLs for public media are safe to cache as assets.
    if (url.pathname.startsWith('/_next/image')) {
      const source = url.searchParams.get('url') || '';
      if (source.includes('/api/media/') && (source.includes('premium') || source.includes('-high.webp') || source.startsWith('/api/media/signed'))) return;
    }
    event.respondWith(handleAsset(event, url, VERSION).catch(() => caches.match(request)));
  }
});

function safeNotificationUrl(raw) {
  if (typeof raw !== 'string' || !raw) return '/';
  if (/^https?:\/\//i.test(raw)) {
    try { const parsed = new URL(raw); if (parsed.origin === self.location.origin) return parsed.pathname + parsed.search + parsed.hash; return '/'; } catch (error) { return '/'; }
  }
  if (raw.startsWith('//')) return '/';
  return raw.startsWith('/') ? raw : '/';
}

self.addEventListener('push', (event) => {
  let data = { title: PUBLICATION, body: 'కొత్త వార్తను చదవండి', url: '/' };
  try { if (event.data) data = { ...data, ...event.data.json() }; } catch (error) { try { const text = event.data && event.data.text(); if (text) data.body = text; } catch (inner) {} }
  const target = safeNotificationUrl(data.url || (data.data && data.data.url));
  const options = {
    body: data.body,
    icon: (typeof data.icon === 'string' && data.icon.startsWith('/') && !data.icon.startsWith('//')) ? data.icon : '/api/public/pwa-icon/192',
    badge: (typeof data.badge === 'string' && data.badge.startsWith('/') && !data.badge.startsWith('//')) ? data.badge : '/api/public/pwa-icon/64',
    tag: typeof data.tag === 'string' && data.tag ? data.tag : 'tn-news',
    renotify: Boolean(data.tag),
    requireInteraction: Boolean(data.requireInteraction || data.breaking),
    vibrate: data.breaking ? [120, 60, 120, 60, 120] : [80, 40, 80],
    data: { url: target, campaignId: data.campaignId || null, breaking: Boolean(data.breaking) },
  };
  event.waitUntil(self.registration.showNotification(String(data.title || PUBLICATION).slice(0, 120), options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = safeNotificationUrl((event.notification.data && event.notification.data.url) || '/');
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        try {
          const clientUrl = new URL(client.url);
          if (clientUrl.origin === self.location.origin && 'focus' in client) {
            if ('navigate' in client) return client.navigate(target).then((page) => (page && 'focus' in page ? page.focus() : client.focus())).catch(() => client.focus());
            return client.focus();
          }
        } catch (error) { /* ignore malformed client URLs */ }
      }
      return self.clients.openWindow ? self.clients.openWindow(target) : undefined;
    })
  );
});
`;
  return new Response(sw, {
    headers: {
      'content-type': 'application/javascript; charset=utf-8',
      'cache-control': 'public, max-age=0, must-revalidate',
    },
  });
}
