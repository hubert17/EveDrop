const CACHE_NAME = 'evedrop-shell-v2';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './vendor/petite-vue.es.js',
  './js/app.js',
  './js/keep-awake.js',
  './js/time-engine.js',
  './js/storage.js',
  './js/themes.js',
  './js/prompt-generator.js',
  './js/celebration.js',
  './js/audio.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

const NETWORK_ONLY_HOSTS = new Set([
  'time.now',
  'cloudflare.com',
  'www.cloudflare.com',
  'timeapi.io',
  'worldtimeapi.org',
]);

const FONT_HOSTS = new Set([
  'fonts.googleapis.com',
  'fonts.gstatic.com',
]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('evedrop-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return;
  }

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Always hit the network for HEAD requests, clock-drift probes (?t=...), and time APIs.
  if (
    req.method === 'HEAD' ||
    url.searchParams.has('t') ||
    NETWORK_ONLY_HOSTS.has(url.hostname)
  ) {
    event.respondWith(fetch(req));
    return;
  }

  // Stale-while-revalidate for optional Google Fonts.
  if (FONT_HOSTS.has(url.hostname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        const networkPromise = fetch(req)
          .then((res) => {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
    return;
  }

  // Ignore other cross-origin requests (e.g. user-supplied remote background images).
  if (url.origin !== self.location.origin) {
    return;
  }

  // Cache-first for same-origin app shell assets with offline index fallback for navigation.
  event.respondWith(
    caches.match(req, { ignoreSearch: false }).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => {
          if (req.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return new Response('Offline', { status: 503, statusText: 'Offline' });
        });
    })
  );
});
