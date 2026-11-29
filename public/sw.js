// Offline support. Pages: network first, cached copy when offline (so a new song list shows at once).
// Built files have a hash in their name, so they are served from the cache first.
// The cache name is also used by src/main.ts, which saves the song list here on the first visit.
const CACHE = 'sing-k-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(['./'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const key = request.mode === 'navigate' ? './' : request;
      const fromNetwork = () =>
        fetch(request).then((response) => {
          if (response.ok) cache.put(key, response.clone());
          return response;
        });
      if (request.mode === 'navigate') {
        return fromNetwork().catch(async () => (await cache.match(key)) || Response.error());
      }
      return (await cache.match(request)) || fromNetwork();
    }),
  );
});
