/* EduPro LMS — Service Worker
 *
 * Maqsad: ilova qobig'ini (shell) keshlab, tarmoq sekin bo'lganda ham
 * sahifani ochish. API so'rovlari HECH QACHON keshlanmaydi.
 *
 * Yangi versiya chiqqanda CACHE nomini o'zgartiring (v1 -> v2).
 */
const CACHE = 'edupro-shell-v5';
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Boshqa domenlar (CDN, API) — tegilmaydi
  if (url.origin !== self.location.origin) return;

  // API va yuklab olinadigan fayllar — har doim tarmoqdan
  if (url.pathname.startsWith('/api/') || url.pathname.includes('/downloads/')) return;

  // Sahifa navigatsiyasi: avval tarmoq, xato bo'lsa keshdan
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match('./index.html').then((cached) => cached || fetch(request)),
      ),
    );
    return;
  }

  // Statik fayllar: avval kesh, keyin tarmoq
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    }),
  );
});
