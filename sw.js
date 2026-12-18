const CACHE_NAME = 'kr-salary-cal-vu11';
const STAGED_CACHE_NAME = 'kr-salary-staged-update';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        ASSETS.map((url) =>
          fetch(new Request(url, { cache: 'reload' }))
            .then((resp) => (resp && resp.ok ? cache.put(url, resp) : null))
            .catch(() => null)
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== STAGED_CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);

  if (reqUrl.pathname.endsWith('/version.json') || reqUrl.pathname.endsWith('/sw.js')) {
    event.respondWith(fetch(event.request, { cache: 'no-store' }));
    return;
  }

  const isHtml = event.request.mode === 'navigate' || reqUrl.pathname.endsWith('/') || reqUrl.pathname.endsWith('.html');
  if (isHtml) {
    // Offline staged install: serve pre-downloaded staged index.html
    if (reqUrl.searchParams.has('staged')) {
      event.respondWith(
        caches.open(STAGED_CACHE_NAME).then((sc) => sc.match('./index.html')).then((stagedResp) => {
          if (stagedResp) {
            const clone = stagedResp.clone();
            caches.open(CACHE_NAME).then((c) => { c.put('./index.html', clone.clone()); c.put('./', clone); });
            return stagedResp;
          }
          return fetch(event.request, { cache: 'no-store' }).catch(() => caches.match('./index.html'));
        })
      );
      return;
    }

    if (reqUrl.searchParams.has('v')) {
      event.respondWith(
        fetch(event.request, { cache: 'no-store' }).then((resp) => {
          if (resp && resp.status === 200) {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put('./index.html', clone.clone());
              cache.put('./', clone);
            });
          }
          return resp;
        }).catch(() => caches.open(STAGED_CACHE_NAME).then((sc) => sc.match('./index.html')).then((s) => s || caches.match('./index.html')))
      );
      return;
    }

    event.respondWith(
      caches.match(event.request, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(event.request, { cache: 'no-store' }).then((resp) => {
          if (resp && resp.status === 200) {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', clone));
          }
          return resp;
        }).catch(() => caches.match('./index.html'));
      })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((resp) => {
        if (resp && resp.status === 200 && resp.type === 'basic') {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return resp;
      }).catch(() => caches.match('./index.html'));
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow('./');
    })
  );
});
