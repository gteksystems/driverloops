// Loop Nav service worker: keeps the app and the map around the loop on the phone so a dead spot doesn't blank the screen.
const CACHE = "loopnav-v1";
const MAP_HOSTS = ["tiles.openfreemap.org", "unpkg.com"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(["./"]).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

const store = (req, res) => { if (res && (res.ok || res.type === "opaque")) caches.open(CACHE).then(c => c.put(req, res.clone())).catch(() => {}); return res; };

// Network first, but if the network is slow or gone and we have a saved copy, use that.
const netFirst = async (req, ms) => {
  const cached = await caches.match(req);
  const net = fetch(req).then(r => store(req, r));
  if (!cached) return net;
  return Promise.race([net.catch(() => cached), new Promise(res => setTimeout(() => res(cached), ms))]);
};
// Saved copy first (map tiles, fonts and the map library never change at the same address).
const cacheFirst = async req => {
  const cached = await caches.match(req);
  if (cached) return cached;
  return fetch(req).then(r => store(req, r));
};

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) { e.respondWith(netFirst(req, 3000).catch(() => caches.match("./"))); return; }
  if (MAP_HOSTS.includes(url.hostname)) {
    const hasExt = /\.[a-z0-9]{2,5}$/i.test(url.pathname);
    e.respondWith(hasExt ? cacheFirst(req) : netFirst(req, 3000));   // style + tile index (no file extension) may change; the rest doesn't
  }
});
