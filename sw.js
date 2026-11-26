/* Push only. Page requests stay on the network so updates and AI stay current. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('push', event => {
  // Fixed clean copy prevents in-app profanity reaching the Lock Screen.
  event.waitUntil(self.registration.showNotification('Clive is online', {
    body: 'Your command center is connected. Ready when you are, Eric.',
    icon: '/icons/clive-192.png',
    badge: '/icons/clive-192.png',
    tag: 'clive-connection-test',
    data: {url: '/'}
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    const existing = windows.find(client => new URL(client.url).origin === self.location.origin);
    if (existing) return existing.focus();
    return self.clients.openWindow('/');
  })());
});
