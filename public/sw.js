/* myKyar: online-first updates with offline fallback for installed games. */
const CACHE = 'mykyar-offline-v14-complete-endgame-voice';
const CORE = ["/", "/ai-worker.js", "/app.js", "/sound-effects.js", "/apple-touch-icon.png", "/board-view.js", "/config.js", "/community.js", "/endgame-data.js", "/engine.js", "/favicon.ico", "/footer.js", "/icon-192.png", "/icon-512.png", "/index.html", "/lesson-data.js", "/lessons.html", "/lessons.js", "/manifest.webmanifest", "/network-config.js", "/privacy.html", "/puzzle-data.js", "/styles.css", "/terms.html"];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // A partially failed download must not prevent the whole update from installing.
    const results = await Promise.allSettled(CORE.map(async path => {
      const response = await fetch(new Request(path, {cache:'no-store'}));
      if (!response.ok) throw new Error(path + ': ' + response.status);
      await cache.put(path, response);
    }));
    if (results.some(r => r.status === 'rejected')) {
      throw new Error('Offline update incomplete; keeping existing service worker.');
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith('mykyar-offline-') && n !== CACHE).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  const url = new URL(request.url);
  // Avoid caching multiplayer endpoints, Firebase/API calls, or unrelated resources.
  const path = url.pathname === '/' ? '/' : url.pathname;
  if (!CORE.includes(path)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      // Online users see new releases instead of being stuck on an old cache.
      const response = await fetch(new Request(request, {cache:'no-store'}));
      if (!response.ok) throw new Error('HTTP ' + response.status);
      await cache.put(path, response.clone());
      return response;
    } catch (error) {
      const cached = await cache.match(path);
      if (cached) return cached;
      if (request.mode === 'navigate') {
        const fallback = await cache.match('/index.html');
        if (fallback) return fallback;
      }
      throw error;
    }
  })());
});
