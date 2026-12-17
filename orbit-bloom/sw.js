'use strict';

// Service worker: keeps a copy of the game so it still starts without a connection.
// It always tries the network first, so a new version is never held back by an old copy.
const CACHE = 'orbit-bloom-v11';
const FILES = [
  './',
  'index.html',
  'style.css',
  'manifest.webmanifest',
  'src/config.js',
  'src/text.js',
  'src/audio.js',
  'src/world.js',
  'src/render.js',
  'src/main.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  // Save each file on its own. If one cannot be saved, the rest still are, and the
  // game is saved file by file anyway the first time it is played online (see below).
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(FILES.map((file) => cache.add(file).catch(() => {}))))
      .catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(() => caches.match(request, { ignoreSearch: true }))
  );
});
