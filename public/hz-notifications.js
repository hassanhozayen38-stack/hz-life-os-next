self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
    const app = clients.find(client => new URL(client.url).origin === self.location.origin);
    return app ? app.focus() : self.clients.openWindow('./');
  }));
});
