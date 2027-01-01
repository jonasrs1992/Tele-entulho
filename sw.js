// Only the static files in this GitHub Pages project belong to this app.
const root = self.registration.scope;
const prefix = 'tele-entulho:' + root + ':';
const version = prefix + '9';
const index = new URL('index.html', root).href;
const resources = ['manifest.webmanifest', 'icone-192.png', 'icone-512.png', 'icone-adaptavel.png',
  'navegacao/rotas-9.js', 'navegacao/guia-9.js', 'navegacao/guia-9.css', 'navegacao/vias-9.json']
  .map(path => new URL(path, root).href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(version);
    await cache.addAll([index, ...resources].map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== version)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  const home = request.mode === 'navigate' && (url.href === root || url.href === index);
  if (!home && !resources.includes(url.href)) return;
  const key = home ? index : url.href;
  // Revalidate online so new versions of the map reach installed copies too.
  const fresh = fetch(request, {cache: 'no-cache'});
  event.waitUntil(fresh.then(async response => {
    if (!response.ok || response.redirected || response.type !== 'basic') return;
    const copy = response.clone();
    const cache = await caches.open(version);
    await cache.put(key, copy);
  }).catch(() => {}));
  event.respondWith((async () => {
    const response = await fresh.catch(() => null);
    if (response && (response.ok || response.status < 500)) return response;
    const saved = await caches.match(key, {cacheName: version});
    return saved || response || Response.error();
  })());
});
