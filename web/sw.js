const VERSION = '77a536c1e03f';
// App shell cache. VERSION is a hash of index.html stamped by `npm run sync:gas`, so every page change
// ships a new worker. A new worker only takes over on the next open, so nobody gets a half-updated page.
// Menu data is not handled here: the page keeps its own day file and /api/ always goes to the network.
const CACHE = 'shell-' + VERSION;
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon-180.png', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(p => new Request(p, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.indexOf('shell-') === 0 && k !== CACHE).map(k => caches.delete(k)))));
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
