const scope = self.registration.scope;
const release = new URL(self.location.href).searchParams.get('release') || 'v1';
const cachePrefix = 'typeready-shell:' + scope + ':';
const cacheName = cachePrefix + release;
const offlineUrl = new URL('pwa/offline.html', scope).href;
const iconUrl = new URL('pwa/icon-192.png', scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([offlineUrl, iconUrl].map((url) => new Request(url, {
      cache: 'reload', credentials: 'omit', redirect: 'error',
    })));
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'activate-update') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith(cachePrefix) && key !== cacheName)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;

  if (request.url === iconUrl) {
    event.respondWith(caches.open(cacheName).then(async (cache) =>
      (await cache.match(iconUrl)) ?? fetch(request)));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(offlineUrl)) ?? Response.error();
    }));
  }
});
