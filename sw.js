// Retire previous offline caches. Never intercept or store future requests.
self.addEventListener('install', e => { e.waitUntil(self.skipWaiting()); });
self.addEventListener('activate', e => { e.waitUntil((async () => {
  const names = await caches.keys();
  await Promise.all(names.filter(n => n.startsWith('s21-hamradio')).map(n => caches.delete(n)));
  await self.clients.claim();
  await self.registration.unregister();
})()); });
