/* Offline shell for the Hilo Vaiṣṇava Calendar. Network first for the app's own files, so new dates and new versions show as soon
   as the phone is online; offline, the last saved copy opens. The fonts and the paintings for all three looks are saved on install,
   so every look works offline. (When scripts/art.json gets new paintings, add their files here and change CACHE.) */
const CACHE = "panjika-v11";
const SHELL = ["./","./index.html","./songbook.js","./data/hilo.json","./data/songs.json","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png","./fonts/fonts.css","./fonts/noto-sans-latin-400-normal.woff2","./fonts/noto-sans-latin-500-normal.woff2","./fonts/noto-sans-latin-600-normal.woff2","./fonts/noto-sans-latin-700-normal.woff2","./fonts/noto-sans-latin-ext-400-normal.woff2","./fonts/noto-sans-latin-ext-500-normal.woff2","./fonts/noto-sans-latin-ext-600-normal.woff2","./fonts/noto-sans-latin-ext-700-normal.woff2","./fonts/noto-sans-vietnamese-400-normal.woff2","./fonts/noto-sans-vietnamese-500-normal.woff2","./fonts/noto-sans-vietnamese-600-normal.woff2","./fonts/noto-sans-vietnamese-700-normal.woff2","./fonts/noto-serif-display-latin-600-normal.woff2","./fonts/noto-serif-display-latin-ext-600-normal.woff2","./fonts/noto-serif-display-vietnamese-600-normal.woff2","./fonts/noto-serif-latin-400-italic.woff2","./fonts/noto-serif-latin-400-normal.woff2","./fonts/noto-serif-latin-500-italic.woff2","./fonts/noto-serif-latin-500-normal.woff2","./fonts/noto-serif-latin-600-normal.woff2","./fonts/noto-serif-latin-ext-400-italic.woff2","./fonts/noto-serif-latin-ext-400-normal.woff2","./fonts/noto-serif-latin-ext-500-italic.woff2","./fonts/noto-serif-latin-ext-500-normal.woff2","./fonts/noto-serif-latin-ext-600-normal.woff2","./fonts/noto-serif-vietnamese-400-italic.woff2","./fonts/noto-serif-vietnamese-400-normal.woff2","./fonts/noto-serif-vietnamese-500-italic.woff2","./fonts/noto-serif-vietnamese-500-normal.woff2","./fonts/noto-serif-vietnamese-600-normal.woff2","./images/art/1971.301.jpg","./images/art/1971.80.jpg","./images/art/1988.120.jpg","./images/art/1988.70.jpg","./images/art/1989.339.jpg","./images/art/2001.45.jpg","./images/art/2003.154.jpg","./images/art/2013.352.jpg","./images/art/2018.157.jpg"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {}))))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== self.location.origin) return;
  const key = r.mode === "navigate" ? "./index.html" : u.pathname.endsWith("/data/hilo.json") ? "./data/hilo.json" : u.pathname.endsWith("/data/songs.json") ? "./data/songs.json" : r;
  // paintings and fonts never change under the same name: use the saved copy first
  if (/\/(fonts|images)\//.test(u.pathname)) { e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); } return res; }))); return; }
  e.respondWith(fetch(r).then(res => {
    if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)).catch(() => {}); }
    return res;
  }).catch(() => caches.match(key).then(m => m || caches.match(r))));
});
