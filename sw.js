// שמירה לשימוש בקליטה חלשה. נרשם רק כשהמשתמש בוחר "שמירת האזור" במצב שטח.
// קבצי האתר והנתונים: קודם מהרשת ואם אין – מהמטמון. אריחי מפה: קודם מהמטמון.
const CACHE = 'rh-offline-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
const TILE = /\.(pbf|mvt|png|jpg|jpeg|webp)(\?|$)|\/tile\/\d+\/\d+\/\d+/i;
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || /token=/.test(request.url)) return; // בקשות עם הרשאה לא נשמרות
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = () => cache.match(request.url);
    if (TILE.test(request.url)) { const c = await hit(); if (c) return c; }
    try {
      const r = await fetch(request);
      if (r.ok && await hit()) cache.put(request.url, r.clone()); // מרעננים רק מה שכבר נשמר
      return r;
    } catch (err) {
      const c = await hit() || (request.mode === 'navigate' ? await cache.match(request.url.split(/[?#]/)[0]) : null);
      if (c) return c;
      throw err;
    }
  })());
});
