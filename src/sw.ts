/// <reference lib="webworker" />

interface PrecacheEntry {
  url: string;
  revision?: string | null;
}

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<PrecacheEntry | string>;
};

const PRECACHE_NAME = 'locus-precache-v4';
const RUNTIME_CACHE_NAME = 'locus-runtime-v4';

// Vite can include an icon through both includeAssets and the app manifest.
// Duplicate requests cause Cache.addAll to reject the entire install batch.
const PRECACHE_URLS = Array.from(
  new Set(
    (self.__WB_MANIFEST ?? []).map((entry) => typeof entry === 'string' ? entry : entry.url),
  ),
);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PRECACHE_NAME)
      .then((cache) =>
        Promise.allSettled(PRECACHE_URLS.map(url=>cache.add(url))),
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
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                /^locus-(precache|runtime)-v/.test(key) &&
                key !== PRECACHE_NAME &&
                key !== RUNTIME_CACHE_NAME,
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Skip API calls and cross-origin streaming media
  if (url.pathname.startsWith('/api/')) return;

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

  // Cache-first for theme icons & Google Fonts
  const isCacheFirstAsset =
    (url.origin === self.location.origin &&
      /\/(?:vendor-xyflow|ort-wasm)[^/]*\.(?:js|mjs|wasm)$/.test(
        url.pathname,
      )) ||
    /\/icons\/themes\/.*\.webp$/i.test(url.pathname) ||
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com';

  if (isCacheFirstAsset) {
    event.respondWith(
      caches.open(RUNTIME_CACHE_NAME).then(async (cache) => {
        const hit = await caches.match(request);
        if (hit) return hit;
        const fresh = await fetch(request);
        if (fresh.ok || fresh.type === 'opaque') {
          void cache.put(request, fresh.clone());
        }
        return fresh;
      }),
    );
    return;
  }

  // Same-origin precached static assets: cache-first with network fallback
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => cached ?? fetch(request).then((response) => {
        if (response.ok && url.pathname.startsWith('/assets/')) {
          const copy = response.clone();
          void caches.open(RUNTIME_CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      })),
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
