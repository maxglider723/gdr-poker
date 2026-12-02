/* GDR Poker service worker — app-shell cache. Version tournament-1.
   Cash and the tournament trainer are cached as their own documents.
   A navigation must never be stored on top of ./index.html, or the
   tournament page would replace the cash app (and the reverse). */
const CACHE = 'gdr-shell-tournament-1';
const SHELL = ["./","./index.html","./manifest.webmanifest","./icons/apple-touch-icon.png","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-512-maskable.png"];
const TOURNAMENT = ["./tournament/","./tournament/index.html","./tournament/engine.js","./tournament/ai.js","./tournament/tournament.js","./tournament/ui.js","./tournament/manifest.webmanifest"];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => caches.open(CACHE)).then((c) => Promise.all(TOURNAMENT.map((u) => c.add(u).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('gdr-shell-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const url = new URL(req.url);
  // Shared session counter: never cached, straight to the network (the app falls back to its local counter).
  if (url.pathname.endsWith('/session.json')) return;
  if (req.mode === 'navigate') {
    // Network first so a new version arrives when online; this URL's cached
    // document when offline. Cash and /tournament/ each keep their own entry.
    e.respondWith(fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req, {ignoreSearch: true}).then((hit) => {
      if (hit) return hit;
      if (url.pathname.indexOf('/tournament') !== -1) return caches.match('./tournament/index.html');
      return caches.match('./index.html', {ignoreSearch: true}).then((r) => r || caches.match('./'));
    })));
    return;
  }
  e.respondWith(caches.match(req, {ignoreSearch: true}).then((hit) => hit || fetch(req).then((res) => {
    if (res && res.ok && url.pathname.indexOf('/tournament/') !== -1) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
    }
    return res;
  })));
});
