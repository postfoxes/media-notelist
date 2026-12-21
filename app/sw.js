// Service worker (Langkah 08; desain 06 "Strategi caching", 07 K10, 10 "Rilis").
// - App files: pre-cached per version, cache-first. A new version waits until the page says
//   "skip waiting" (the user tapped Muat ulang), so nobody is reloaded in the middle of typing.
// - AniList cover thumbnails (/cover/medium/): cache-first, at most 2.000.
// - Large covers (/cover/large/): network-first, cache fallback, at most 50.
// - Cast and crew photos (AniList /character/medium/, /staff/medium/; TMDB w185): with the thumbnails.
// - Everything else (AniList API, other sites): not touched, goes to the network.
// IndexedDB is never touched here: updating the app cannot lose data.
importScripts('./sw-manifest.js');

const APP_CACHE = `cinescope-${self.CS_VERSION}`;
const MEDIUM = 'cinescope-covers-medium';
const LARGE = 'cinescope-covers-large';
const LIMITS = { [MEDIUM]: 2000, [LARGE]: 50 };
const COVER_HOST = 's4.anilist.co';
const TMDB_IMG_HOST = 'image.tmdb.org';   // film and series posters (Langkah 13): w342 in lists, w780 on cards

self.addEventListener('install', event => {
  event.waitUntil(caches.open(APP_CACHE).then(c => c.addAll(self.CS_FILES.map(f => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keep = new Set([APP_CACHE, MEDIUM, LARGE]);
    for (const k of await caches.keys()) if (k.startsWith('cinescope-') && !keep.has(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
  if (event.data === 'VERSION') event.source?.postMessage({ type: 'VERSION', version: self.CS_VERSION });
});

async function trim(name) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  const extra = keys.length - LIMITS[name];
  for (let i = 0; i < extra; i++) await cache.delete(keys[i]);   // oldest first (insertion order)
}

// Only CORS responses are stored: an opaque one could not be drawn on the Story canvas
// and is counted far larger against the storage quota.
const storable = res => res && res.ok && res.type !== 'opaque';

async function coverCacheFirst(req) {
  const cache = await caches.open(MEDIUM);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (storable(res)) { await cache.put(req, res.clone()); trim(MEDIUM); }
  return res;
}

async function coverNetworkFirst(req) {
  const cache = await caches.open(LARGE);
  try {
    const res = await fetch(req);
    if (storable(res)) { await cache.put(req, res.clone()); trim(LARGE); }
    return res;
  } catch (err) {
    const hit = await cache.match(req);
    if (hit) return hit;
    throw err;
  }
}

async function appFile(req) {
  const cache = await caches.open(APP_CACHE);
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  return fetch(req);
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    // Every page of the app is the same index.html (routes live in the #hash).
    if (req.mode === 'navigate') {
      event.respondWith(caches.open(APP_CACHE).then(c => c.match('./')).then(hit => hit || fetch(req)));
      return;
    }
    event.respondWith(appFile(req));
    return;
  }
  if (url.hostname === COVER_HOST && url.pathname.includes('/cover/medium/')) { event.respondWith(coverCacheFirst(req)); return; }
  if (url.hostname === COVER_HOST && url.pathname.includes('/cover/large/')) { event.respondWith(coverNetworkFirst(req)); return; }
  if (url.hostname === TMDB_IMG_HOST && url.pathname.startsWith('/t/p/w342/')) { event.respondWith(coverCacheFirst(req)); return; }
  if (url.hostname === TMDB_IMG_HOST && url.pathname.startsWith('/t/p/w780/')) { event.respondWith(coverNetworkFirst(req)); return; }
  // Cast and crew photos (Langkah 14): small, kept like cover thumbnails.
  if (url.hostname === COVER_HOST && /\/(character|staff)\/medium\//.test(url.pathname)) { event.respondWith(coverCacheFirst(req)); return; }
  if (url.hostname === TMDB_IMG_HOST && url.pathname.startsWith('/t/p/w185/')) { event.respondWith(coverCacheFirst(req)); return; }
});
