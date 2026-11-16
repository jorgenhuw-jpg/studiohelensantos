/* Service worker do Studio Helen Santos (Web Push). */
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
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
    icon: '/favicon.png',
    badge: '/favicon.png',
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
