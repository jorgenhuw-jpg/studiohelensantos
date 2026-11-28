/* Service worker do Studio Helen Santos (PWA + Web Push). */
const CACHE = 'shs-shell-v2';
const SHELL = [
  '/',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/apple-touch-icon.png',
];
const STATIC_PREFIXES = ['/assets/', '/icons/'];
const NO_CACHE_PATHS = ['/auth/callback', '/login', '/admin-login'];

function isCacheable(url) {
  if (url.origin !== self.location.origin) return false;

  const path = url.pathname;
  if (NO_CACHE_PATHS.some((entry) => path === entry || path.startsWith(`${entry}/`))) {
    return false;
  }

  return SHELL.includes(path) || STATIC_PREFIXES.some((prefix) => path.startsWith(prefix));
}

function canStore(response) {
  if (!response || response.status !== 200 || response.type !== 'basic') return false;
  return !/no-store|no-cache/i.test(response.headers.get('Cache-Control') || '');
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

/* Apenas o shell e assets estáticos são cacheados; rotas de login/callback nunca. */
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (!isCacheable(url)) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (canStore(response)) {
          const copy = response.clone();
          event.waitUntil(
            caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined),
          );
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => {
          if (cached) return cached;
          if (request.mode === 'navigate') return caches.match('/');
          return Response.error();
        }),
      ),
  );
});

self.addEventListener('push', (event) => {
  let data = {};

  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'Studio Helen Santos', body: event.data ? event.data.text() : '' };
  }

  const title = data.title || 'Studio Helen Santos';
  const options = {
    body: data.body || 'Você tem um lembrete do salão.',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: data.url || '/',
    tag: data.tag || 'studio-helen-santos',
    renotify: true,
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const target = event.notification.data || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.navigate(target);
          return client.focus();
        }
      }

      if (self.clients.openWindow) {
        return self.clients.openWindow(target);
      }

      return null;
    }),
  );
});
