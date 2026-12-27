// שירת הים · עבודה בלי חיבור
// שומר במכשיר את האתר עצמו, את ספריות המפה, ואת אריחי המפה שכבר נצפו, כדי שאפשר יהיה לפתוח את האתר ואת המפות האלה גם בלי קליטה.
// נתונים חיים (דיווחים, חדשות, ניתוב, לוויין לניתוח) לא נשמרים: הם נטענים מחדש כשיש חיבור.
const SHELL = 'shy-shell-v1', LIB = 'shy-lib-v1', TILES = 'shy-tiles-v1', MAX_TILES = 6000;
const LIB_HOSTS = ['cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'unpkg.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const TILE_RE = /(\/tile\/\d+\/\d+\/\d+|\/\d+\/\d+\/\d+(@\dx)?\.(png|jpe?g|webp|pbf|mvt)(\?|$)|\/tiles\/WebMercatorQuad\/\d+\/\d+\/\d+)/i;
const TILE_HOSTS = ['arcgisonline.com', 'arcgis.com', 'tile.openstreetmap.org', 'basemaps.cartocdn.com', 'tiles.openfreemap.org', 'tile.opentopomap.org', 'openseamap.org', 'planetarycomputer.microsoft.com'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['./', './index.html'])).catch(() => {}).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => ![SHELL, LIB, TILES].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });

const timeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
let trimAt = 0;
async function trim() { if (Date.now() - trimAt < 60000) return; trimAt = Date.now(); try { const c = await caches.open(TILES), ks = await c.keys(); if (ks.length > MAX_TILES) for (const k of ks.slice(0, ks.length - MAX_TILES)) await c.delete(k); } catch {} }

self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return; let u; try { u = new URL(req.url); } catch { return; }
  // האתר עצמו: קודם מהרשת (כדי לקבל גרסה חדשה), ואם אין חיבור מהמכשיר
  if (u.origin === self.location.origin && (req.mode === 'navigate' || /\/(index\.html)?$/.test(u.pathname))) {
    e.respondWith(timeout(fetch(req), 6000).then((r) => { if (r && r.ok) { const cp = r.clone(); caches.open(SHELL).then((c) => c.put('./index.html', cp)).catch(() => {}); } return r; })
      .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')).then((r) => r || new Response('<h1 dir="rtl">אין חיבור, והאתר עוד לא נשמר במכשיר.</h1>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } })))); return; }
  // ספריות: מהמכשיר אם יש, ובמקביל מתעדכן ברקע
  if (LIB_HOSTS.some((h) => u.hostname === h)) {
    e.respondWith(caches.open(LIB).then(async (c) => { const hit = await c.match(req); const net = fetch(req).then((r) => { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()).catch(() => {}); return r; }).catch(() => null); return hit || (await net) || Response.error(); })); return; }
  // אריחי מפה: מהרשת, ונשמרים במכשיר; בלי חיבור מוחזר העותק השמור. נשמרים רק אריחים עם CORS (לא "אטומים"), כדי לא לנפח את המקום במכשיר.
  if (TILE_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith('.' + h)) && TILE_RE.test(u.pathname + u.search)) {
    e.respondWith((async () => { const c = await caches.open(TILES), key = u.href;
      try { const r = await timeout(fetch(req.mode === 'no-cors' ? new Request(u.href, { mode: 'cors', credentials: 'omit' }) : req), 12000);
        if (r && r.ok && r.type !== 'opaque') { c.put(key, r.clone()).then(trim).catch(() => {}); } return r; }
      catch { const hit = await c.match(key); if (hit) return hit; try { return await fetch(req); } catch { return Response.error(); } } })()); }
});
self.addEventListener('message', (e) => { if (e.data === 'clear-tiles') e.waitUntil(caches.delete(TILES)); if (e.data === 'count') e.waitUntil(caches.open(TILES).then((c) => c.keys()).then((ks) => e.source && e.source.postMessage({ tiles: ks.length }))); });
