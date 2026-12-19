/* Service worker של שירת הים: מעטפת האפליקציה במטמון, ואריחי מפה במטמון מוגבל לשימוש חלקי בלי רשת.
   נתוני API (חדשות, אירועים, מדיה) אף פעם לא נשמרים: תמיד מהרשת. */
const VER = 'shirat-v10';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
const LIB = ['https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css', 'https://cdnjs.cloudflare.com/ajax/libs/leaflet.markercluster/1.5.3/leaflet.markercluster.js'];
const TILE_HOSTS = /(^|\.)(arcgisonline\.com|basemaps\.cartocdn\.com|tile\.openstreetmap\.org|tile\.opentopomap\.org|tiles\.maps\.eox\.at|gibs\.earthdata\.nasa\.gov|wayback\.maptiles\.arcgis\.com|tiles\.openseamap\.org)$/;
const TILE_MAX = 700;
self.addEventListener('install', (e) => { e.waitUntil((async () => { const c = await caches.open(VER + '-shell'); await Promise.allSettled(SHELL.map((u) => c.add(u))); await Promise.allSettled(LIB.map((u) => fetch(u, { mode: 'no-cors' }).then((r) => c.put(u, r)))); self.skipWaiting(); })()); });
self.addEventListener('activate', (e) => { e.waitUntil((async () => { for (const k of await caches.keys()) if (!k.startsWith(VER)) await caches.delete(k); await self.clients.claim(); })()); });
async function trim(cache, max) { const ks = await cache.keys(); for (let i = 0; i < ks.length - max; i++) await cache.delete(ks[i]); }
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET') return; const u = new URL(r.url);
  if (u.origin === location.origin && u.pathname.startsWith('/api/')) return; // API: רשת בלבד
  if (TILE_HOSTS.test(u.hostname) && r.destination === 'image') {
    e.respondWith((async () => { const c = await caches.open(VER + '-tiles'), hit = await c.match(r); const net = fetch(r).then((resp) => { if (resp.ok || resp.type === 'opaque') { c.put(r, resp.clone()).then(() => trim(c, TILE_MAX)); } return resp; }).catch(() => hit); return hit || net; })());
    return;
  }
  if (r.mode === 'navigate' && u.origin === location.origin) { // דפים: קודם הרשת (כך עדכון באתר מגיע מיד), ומטמון רק בלי רשת
    e.respondWith((async () => { const c = await caches.open(VER + '-shell'); try { const resp = await fetch(r); if (resp.ok) c.put('index.html', resp.clone()); return resp; } catch (_) { return (await c.match(r, { ignoreSearch: true })) || (await c.match('index.html')) || (await c.match('./')) || Response.error(); } })());
    return;
  }
  if (u.origin === location.origin || LIB.includes(r.url)) {
    e.respondWith((async () => { const c = await caches.open(VER + '-shell'), hit = await c.match(r, { ignoreSearch: true }); const net = fetch(r).then((resp) => { if (resp.ok) c.put(r, resp.clone()); return resp; }).catch(() => hit || Response.error()); return hit || net; })());
  }
});
