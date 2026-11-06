const VERSION = 'f1699b0ec232';
// App shell cache. VERSION is a hash of index.html stamped by `npm run sync:gas`, so every page change
// ships a new worker. A new worker takes over at once: the open page keeps running as loaded, and the next
// load gets the new shell. Waiting instead left reloaded tabs on the old page until every copy was closed.
// Menu data is not handled here: the page keeps its own day file and /api/ always goes to the network.
const CACHE = 'shell-' + VERSION;
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon-180.png', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(p => new Request(p, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.indexOf('shell-') === 0 && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.indexOf('/api/') === 0) return;
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('/').then(hit => hit || fetch(req)));
  } else if (SHELL.indexOf(url.pathname) !== -1) {
    e.respondWith(caches.match(url.pathname).then(hit => hit || fetch(req)));
  }
});
