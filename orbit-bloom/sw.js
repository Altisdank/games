'use strict';

// Service worker: keeps a copy of the game so it still starts without a connection.
// It always tries the network first, so a new version is never held back by an old copy.
const CACHE = 'orbit-bloom-v17';
const FILES = [
  './',
  'index.html',
  'style.css',
  'manifest.webmanifest',
  'src/config.js',
  'src/text.js',
  'src/audio.js',
  'src/world.js',
  'src/art.js',
  'src/paint.js',
  'src/render.js',
  'src/main.js',
  // Pre-rendered art. A file that is not there yet is skipped; the game draws its own version.
  'art/bar_window_view.webp',
  'art/bar_room.webp',
  'art/bar_room.json',
  'art/bar_counter.webp',
  'art/bar_neon.webp',
  'art/bar_neon.json',
  'art/keeper.webp',
  'art/keeper.json',
  'art/astro_bar.webp',
  'art/astro_bar.json',
  'art/astro_flight.webp',
  'art/astro_flight.json',
  'art/station.webp',
  'art/station_lights.webp',
  'art/station_lights.json',
  'art/worlds.webp',
  'art/worlds.json',
  'art/earth_horizon.webp',
  'art/fire.webp',
  'art/fire.json',
  'art/sky_nebula.webp',
  'art/sky_far.webp',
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
