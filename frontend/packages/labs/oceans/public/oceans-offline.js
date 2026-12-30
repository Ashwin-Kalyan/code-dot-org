const cacheName = 'oceans-standalone-v1';
const shell = '/';

self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then(cache =>
        cache.addAll([
          shell,
          '/@vite/client',
          '/@vite/env',
          '/@react-refresh',
          '/src/bootstrap.ts',
          '/src/oceans/testHooks.ts',
          '/src/oceans/assets/models/model.json',
          '/src/oceans/assets/models/group1-shard1of1.bin',
        ]),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  const {request} = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  const isShell = request.mode === 'navigate' && url.pathname === shell;
  if (
    !isShell &&
    !/^\/(?:src\/|i18n\/|@fs\/|@vite\/|node_modules\/|@react-refresh$)/.test(
      url.pathname,
    )
  ) {
    return;
  }

  // Vite's reload timestamp changes the URL without changing the module path.
  url.searchParams.delete('t');
  // The client can import its environment module by absolute path or by alias.
  const isViteEnv = /^\/@fs\/.*\/vite\/dist\/client\/env\.mjs$/.test(
    url.pathname,
  );
  const key = isShell ? shell : isViteEnv ? '/@vite/env' : url.href;
  event.respondWith(
    (async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          await caches
            .open(cacheName)
            .then(cache => cache.put(key, response.clone()))
            .catch(() => undefined);
        }
        return response;
      } catch (error) {
        const saved = await caches.match(key, {cacheName, ignoreVary: true});
        if (saved) {
          return saved;
        }
        throw error;
      }
    })(),
  );
});
