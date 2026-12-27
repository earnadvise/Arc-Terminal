/*
 * This file replaces an old offline-cache worker that kept serving outdated
 * pages and styles to returning visitors. Browsers re-check this file on every
 * visit. When they pick it up it clears every cache, removes itself and reloads
 * the open pages once, so visitors get the current site.
 */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    } catch (e) { /* nothing to clear */ }
    try {
      await self.registration.unregister();
    } catch (e) { /* already removed */ }
    try {
      const clients = await self.clients.matchAll({ type: 'window' });
      clients.forEach((client) => {
        try { client.navigate(client.url); } catch (e) { /* page already closed */ }
      });
    } catch (e) { /* no open pages */ }
  })());
});
