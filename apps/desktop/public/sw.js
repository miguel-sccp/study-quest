// Service worker do site do Study Quest: só para mostrar notificações (Android e iPhone exigem).
// Não guarda nada em cache e não mexe nas requisições.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const to = (event.notification.data && event.notification.data.to) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) {
          c.navigate(new URL(`./#${to}`, self.registration.scope).href).catch(() => undefined);
          return c.focus();
        }
      }
      return self.clients.openWindow(new URL(`./#${to}`, self.registration.scope).href);
    }),
  );
});
