/*
 * Service worker mínimo de CANDY CAR.
 *
 * Solo existe para que el navegador considere la web instalable. A propósito
 * NO guarda nada en caché: cada petición va a la red, así el juego se
 * actualiza al instante y nunca se queda con una versión vieja.
 */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(fetch(event.request));
});
