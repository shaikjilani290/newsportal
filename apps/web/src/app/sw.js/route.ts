export const dynamic = 'force-static';
export async function GET() {
  const sw = [
    "const VERSION = 'tn-v1';",
    "const STATIC = ['/offline', '/icons/icon-192.png', '/icons/icon-512.png'];",
    "self.addEventListener('install', (event) => { event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(STATIC)).then(() => self.skipWaiting())); });",
    "self.addEventListener('activate', (event) => { event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key)))).then(() => self.clients.claim())); });",
    "self.addEventListener('fetch', (event) => {",
    "  const request = event.request;",
    "  if (request.method !== 'GET') return;",
    "  const url = new URL(request.url);",
    "  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin') || url.pathname.startsWith('/superadmin')) return;",
    "  if (request.mode === 'navigate') {",
    "    event.respondWith(fetch(request).then((response) => { const copy = response.clone(); caches.open(VERSION).then((cache) => cache.put(request, copy)); return response; }).catch(() => caches.match(request).then((cached) => cached || caches.match('/offline'))));",
    "    return;",
    "  }",
    "  if (/\\.(png|webp|jpg|jpeg|svg|css|js|woff2)$/.test(url.pathname)) {",
    "    event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => { const copy = response.clone(); caches.open(VERSION).then((cache) => cache.put(request, copy)); return response; })));",
    "  }",
    "});",
    "self.addEventListener('push', (event) => {",
    "  let data = { title: 'వార్తా అప్‌డేట్', body: 'కొత్త వార్తను చదవండి', url: '/' };",
    "  try { if (event.data) data = { ...data, ...event.data.json() }; } catch (error) {}",
    "  event.waitUntil(self.registration.showNotification(data.title, { body: data.body, icon: data.icon || '/icons/icon-192.png', badge: '/icons/icon-192.png', data: { url: data.url }, vibrate: [80, 40, 80] }));",
    "});",
    "self.addEventListener('notificationclick', (event) => { event.notification.close(); const url = (event.notification.data && event.notification.data.url) || '/'; event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => { for (const client of list) { if (client.url.includes(self.location.origin) && 'focus' in client) return client.focus(); } return clients.openWindow(url); })); });",
  ].join('\n');
  return new Response(sw, { headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate' } });
}