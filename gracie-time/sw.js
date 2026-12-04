/* Guarda Gracie Time en el teléfono para que abra sin internet.
   Si cambias algún archivo, sube el número de VERSION. */
var VERSION = 'gracie-time-v4';
var ARCHIVOS = [
  './', 'index.html', 'estilos.css', 'app.js', 'manifest.webmanifest',
  'sonidos/campana.wav', 'sonidos/campana-doble.wav', 'sonidos/bip.wav',
  'img/apple-touch-icon.png', 'img/icono-192.png', 'img/favicon-32.png',
  '../fuentes/archivo-black.woff2', '../fuentes/poppins-extrabold.woff2', '../img/gracie-colombia.png'
];

self.addEventListener('install', function (e) {
  // cache: 'reload' = pedir al servidor, no a la memoria del navegador (que puede tener la versión anterior).
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return c.addAll(ARCHIVOS.map(function (u) { return new Request(u, { cache: 'reload' }); }));
  }));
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
// cache: 'no-cache' obliga a confirmar con el servidor si hay versión nueva (es rápido: si no cambió, no se descarga).
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (r) {
      var copia = r.clone();
      caches.open(VERSION).then(function (c) { c.put(e.request, copia); });
      return r;
    }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true });
    })
  );
});
