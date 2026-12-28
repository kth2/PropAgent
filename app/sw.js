// Fresh copy when online, saved copy when offline or slow.
const CACHE = 'propagent-3';
const FILES = ['./', 'index.html', 'style.css', 'font.woff2', 'manifest.webmanifest', 'js/app.js', 'js/estimate.js', 'js/money.js', 'js/advice.js', 'js/help.js', 'js/plan.js', 'js/guide.js', 'data/penang.json', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('propagent-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = await cache.match(e.request, { ignoreSearch: true });
    const live = fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) cache.put(e.request, r.clone()); return r; });
    if (!saved) return live;
    live.catch(() => {});
    e.waitUntil(live.catch(() => {}));
    return Promise.race([live.catch(() => saved), new Promise((s) => setTimeout(() => s(saved), 3000))]);
  })());
});
