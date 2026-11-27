// Copia local de la app y de las baldosas. En http://192.168.x el celular a veces no permite el service worker.
const CACHE = 'redsos-v3';
const SHELL = [
  '/brigadista.html',
  '/consulta.html',
  '/ayuda.html',
  '/css/estilo.css',
  '/js/geo.js',
  '/js/comun.js',
  '/js/panel.js',
  '/js/teselas.js',
  '/js/baliza.js',
  '/js/consulta.js',
  '/js/ayuda.js',
  '/vendor/leaflet/leaflet.js',
  '/vendor/leaflet/leaflet.css',
  '/vendor/bootstrap/css/bootstrap.min.css',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const claves = await caches.keys();
    await Promise.all(claves.filter((clave) => clave !== CACHE).map((clave) => caches.delete(clave)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) return;
  const esTesela = url.hostname === 'tile.openstreetmap.org';
  const esLocal = url.origin === self.location.origin;
  if (!esTesela && !esLocal) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (esTesela) {
      const guardada = await cache.match(req);
      if (guardada) return guardada;
    }
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      const guardada = await cache.match(req);
      if (guardada) return guardada;
      throw err;
    }
  })());
});
