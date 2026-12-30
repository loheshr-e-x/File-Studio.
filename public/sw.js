const CACHE_NAME = 'universal-editor-v2';
const CACHE_PREFIX = 'universal-editor-';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.add(self.registration.scope).catch(() => {});
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Let cross-origin CDN streams (ZetaOffice WASM, FFmpeg) bypass the SW stream wrapper
  // so multi-100MB WebAssembly streaming compilation is never aborted.
  if (url.origin !== self.location.origin) {
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cachedResponse = await cache.match(request);

    try {
      const response = await fetch(request);
      if (response.status === 200) {
        event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
      }
      return addIsolationHeaders(response, request);
    } catch (error) {
      if (cachedResponse) {
        return addIsolationHeaders(cachedResponse, request);
      }
      throw error;
    }
  })());
});

function addIsolationHeaders(response, request) {
  if (response.type === 'opaque' || response.status === 0) return response;
  const isNavigation = request.mode === 'navigate';
  const isWorker = request.destination === 'worker';
  if (!isNavigation && !isWorker) return response;

  const headers = new Headers(response.headers);
  if (isNavigation || isWorker) {
    headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  }
  if (isNavigation) {
    headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}
