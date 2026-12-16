/* Offline shell for the Hilo Vaiṣṇava Calendar. Network first for the app's own files, so new dates and new versions show as soon
   as the phone is online; offline, the last saved copy opens. Other sites (Google Fonts, Google Calendar links) are not cached. */
const CACHE = "panjika-v10";
const SHELL = ["./", "./index.html", "./songbook.js", "./data/hilo.json", "./data/songs.json", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== self.location.origin) return;
  const key = r.mode === "navigate" ? "./index.html" : u.pathname.endsWith("/data/hilo.json") ? "./data/hilo.json" : u.pathname.endsWith("/data/songs.json") ? "./data/songs.json" : r;
  e.respondWith(fetch(r).then(res => {
    if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)).catch(() => {}); }
    return res;
  }).catch(() => caches.match(key).then(m => m || caches.match(r))));
});
