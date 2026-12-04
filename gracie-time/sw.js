/* Guarda Gracie Time en el teléfono para que abra sin internet.
   Si cambias algún archivo, sube el número de VERSION. */
var VERSION = 'gracie-time-v1';
var ARCHIVOS = [
  './', 'index.html', 'estilos.css', 'app.js', 'manifest.webmanifest',
  'sonidos/campana.wav', 'sonidos/campana-doble.wav', 'sonidos/bip.wav',
  'img/apple-touch-icon.png', 'img/icono-192.png', 'img/favicon-32.png',
  '../fuentes/archivo-black.woff2', '../fuentes/poppins-extrabold.woff2'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(ARCHIVOS); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (claves) {
    return Promise.all(claves.filter(function (k) { return k.indexOf('gracie-time-') === 0 && k !== VERSION; })
      .map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});

// Primero internet (para tener siempre la última versión); sin conexión, la copia guardada.
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then(function (r) {
      var copia = r.clone();
      caches.open(VERSION).then(function (c) { c.put(e.request, copia); });
      return r;
    }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true });
    })
  );
});
