/* GDR Poker service worker. Version v22.
   HTML and script updates must win over an older cached copy. The previous
   shell (gdr-shell-tournament-1) was cache-first for tournament/*.js, so a
   phone kept the first JavaScript forever while the HTML came from the
   network. That mix left the table with no seats and the old season seeds. */
const CACHE = 'gdr-shell-v22';
const SHELL = ["./","./index.html","./manifest.webmanifest","./icons/apple-touch-icon.png","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-512-maskable.png"];
const TOURNAMENT = ["./tournament/","./tournament/index.html","./tournament/engine.js","./tournament/ai.js","./tournament/tournament.js","./tournament/ui.js","./tournament/manifest.webmanifest"];
const VEGAS = ["./vegas/","./vegas/index.html","./vegas/engine.js","./vegas/ai.js","./vegas/vegas.js","./vegas/ui.js","./vegas/manifest.webmanifest"];

function isCode(url){
  if (url.pathname.endsWith('/session.json')) return false;
  return url.pathname.endsWith('/') || /\.(html|js|css|webmanifest)$/.test(url.pathname);
}
function scoped(path){
  return new URL(path, self.location.href).href;
}
function offlinePage(url){
  if (/\/vegas(\/|$)/.test(url.pathname)) {
    return caches.match(scoped('./vegas/index.html')).then(function(hit){
      return hit || caches.match(scoped('./vegas/'));
    });
  }
  if (url.pathname.indexOf('/tournament') !== -1) return caches.match(scoped('./tournament/index.html'));
  return caches.match(scoped('./index.html')).then(function(r){ return r || caches.match(scoped('./')); });
}
function networkFirst(req){
  var url = new URL(req.url);
  return fetch(req, {cache:'no-cache'}).then(function(res){
    if (res && res.ok) {
      var copy = res.clone();
      caches.open(CACHE).then(function(c){ c.put(req, copy); });
    }
    return res;
  }).catch(function(){
    return caches.match(req).then(function(hit){
      if (hit) return hit;
      if (req.mode === 'navigate') return offlinePage(url);
      return hit;
    });
  });
}

self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(SHELL); }).then(function(){
    return caches.open(CACHE);
  }).then(function(c){
    return Promise.all(TOURNAMENT.concat(VEGAS).map(function(u){ return c.add(u).catch(function(){ return null; }); }));
  }).then(function(){ return self.skipWaiting(); }));
});
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k.startsWith('gdr-shell-') && k !== CACHE; }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener('fetch', function(e){
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/session.json')) return;
  if (req.mode === 'navigate' || isCode(url)) {
    e.respondWith(networkFirst(req));
    return;
  }
  e.respondWith(caches.match(req).then(function(hit){
    return hit || fetch(req).then(function(res){
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function(c){ c.put(req, copy); });
      }
      return res;
    });
  }));
});
