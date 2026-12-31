/// <reference lib="webworker" />

import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';
import { registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';

interface PrecacheEntry {
  url: string;
  revision?: string | null;
}

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<PrecacheEntry | string>;
};

const PRECACHE_NAME = 'locus-precache-v5';
const RUNTIME_ASSETS_CACHE = 'locus-runtime-assets-v5';
const RUNTIME_MEDIA_CACHE = 'locus-runtime-media-v5';
const RUNTIME_ICONS_CACHE = 'locus-runtime-icons-v5';
const RUNTIME_FONTS_CACHE = 'locus-runtime-fonts-v5';

// Deduplicate manifest entries so Cache.add never fails on duplicate icon URLs.
const PRECACHE_URLS = Array.from(
  new Set(
    (self.__WB_MANIFEST ?? []).map((entry) =>
      typeof entry === 'string' ? entry : entry.url,
    ),
  ),
);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PRECACHE_NAME)
      .then((cache) =>
        Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url))),
      )
      .catch(() => {
        // Never fail install if an optional asset fails to precache
      }),
  );
});

self.addEventListener('message', (event) => {
  const data = event.data as { type?: string } | null | undefined;
  if (data?.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  const keepCaches = new Set([
    PRECACHE_NAME,
    RUNTIME_ASSETS_CACHE,
    RUNTIME_MEDIA_CACHE,
    RUNTIME_ICONS_CACHE,
    RUNTIME_FONTS_CACHE,
  ]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => /^locus-/.test(key) && !keepCaches.has(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Lazy runtime CacheFirst with bounded ExpirationPlugin for theme icons
registerRoute(
  ({ url, request }) =>
    request.method === 'GET' &&
    url.origin === self.location.origin &&
    /\/icons\/themes\/.*\.(?:webp|png|svg)$/i.test(url.pathname),
  new CacheFirst({
    cacheName: RUNTIME_ICONS_CACHE,
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({
        maxEntries: 120,
        maxAgeSeconds: 30 * 24 * 60 * 60,
        purgeOnQuotaError: true,
      }),
    ],
  }),
);

// Lazy runtime CacheFirst with bounded ExpirationPlugin for ambient audio & media
registerRoute(
  ({ url, request }) =>
    request.method === 'GET' &&
    url.origin === self.location.origin &&
    (/\.(?:wav|mp3|ogg|m4a|webp|png|jpg|jpeg)$/i.test(url.pathname) ||
      url.pathname.startsWith('/audio/')),
  new CacheFirst({
    cacheName: RUNTIME_MEDIA_CACHE,
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({
        maxEntries: 60,
        maxAgeSeconds: 30 * 24 * 60 * 60,
        purgeOnQuotaError: true,
      }),
    ],
  }),
);

// Lazy runtime CacheFirst with bounded ExpirationPlugin for Google Fonts
registerRoute(
  ({ url, request }) =>
    request.method === 'GET' &&
    (url.origin === 'https://fonts.googleapis.com' ||
      url.origin === 'https://fonts.gstatic.com'),
  new CacheFirst({
    cacheName: RUNTIME_FONTS_CACHE,
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({
        maxEntries: 30,
        maxAgeSeconds: 365 * 24 * 60 * 60,
        purgeOnQuotaError: true,
      }),
    ],
  }),
);

// Lazy runtime CacheFirst with bounded ExpirationPlugin for lazy-loaded JS/CSS/WASM chunks
registerRoute(
  ({ url, request }) =>
    request.method === 'GET' &&
    url.origin === self.location.origin &&
    url.pathname.startsWith('/assets/'),
  new CacheFirst({
    cacheName: RUNTIME_ASSETS_CACHE,
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({
        maxEntries: 80,
        maxAgeSeconds: 30 * 24 * 60 * 60,
        purgeOnQuotaError: true,
      }),
    ],
  }),
);

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/') || url.hostname.endsWith('.supabase.co')) {
    return;
  }

  // Defer assets/icons/audio/media already owned by Workbox registerRoute handlers
  if (
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/assets/') ||
      url.pathname.startsWith('/icons/themes/') ||
      url.pathname.startsWith('/audio/') ||
      /\.(?:wav|mp3|ogg|m4a|webp|png|jpg|jpeg|svg)$/i.test(url.pathname))
  ) {
    return;
  }

  // Navigation fallback for SPA routes
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match('/index.html');
        return cached ?? Response.error();
      }),
    );
    return;
  }

  // Fallback to precache for same-origin shell assets
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => cached ?? fetch(request)),
    );
  }
});

// Background Web Push event listener
self.addEventListener('push', (event) => {
  let payload: { title?: string; body?: string; url?: string } = {};
  try {
    payload = event.data ? (event.data.json() as typeof payload) : {};
  } catch {
    payload = { body: event.data?.text() ?? 'Time for a focus sprint.' };
  }

  const title = payload.title ?? 'LOCUS Study Reminder';
  const body =
    payload.body ?? 'Open LOCUS to continue your study session and keep your streak alive.';
  const targetUrl = payload.url ?? '/';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      data: { url: targetUrl },
    }),
  );
});

// Notification click deep-linking (focus existing tab or open target route)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data as { url?: string } | null)?.url ?? '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            void client.focus();
            if ('navigate' in client && targetUrl !== '/') {
              void (client as WindowClient).navigate(targetUrl);
            }
            return;
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      }),
  );
});
