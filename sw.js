// Checkmate Quest service worker: works offline after the first visit.
// Bump VERSION whenever you deploy changed files so players get the update.
const VERSION = 'cq-v10';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest',
  'src/sprites.js', 'src/audio.js', 'src/core.js', 'src/puzzles.js', 'src/newbie.js', 'src/world.js', 'src/pieces.js', 'src/game.js', 'src/board3d.js', 'src/vendor/three.min.js',
  'fonts/press-start-2p.woff2',
  'icons/icon-32.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Stale-while-revalidate for our own files: instant from cache, refreshed in the background.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
