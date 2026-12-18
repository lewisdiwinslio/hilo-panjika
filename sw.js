/* Offline shell for Hilo Pañjikā. Network first for the app's own files, so new dates and new versions show as soon
   as the phone is online; offline, the last saved copy opens. The fonts and the paintings for all three looks are saved on install,
   so every look works offline. (When scripts/art.json gets new paintings, add their files here and change CACHE.) */
const CACHE = "panjika-v76";
// books of the Study tab are kept in their own cache, only when saved from the Study page (study.js)
const STUDY = "panjika-study";
const SHELL = ["./", "./index.html", "./songbook.js", "./study.js", "./moon.js", "./push-client.js", "./data/hilo.json", "./data/songs.json", "./data/study/topics.json", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-maskable-512.png", "./fonts/fonts.css", "./fonts/noto-serif-devanagari-devanagari-400-normal.woff2", "./fonts/noto-serif-bengali-bengali-400-normal.woff2", "./fonts/noto-sans-latin-400-normal.woff2", "./fonts/noto-sans-latin-500-normal.woff2", "./fonts/noto-sans-latin-600-normal.woff2", "./fonts/noto-sans-latin-700-normal.woff2", "./fonts/noto-sans-latin-ext-400-normal.woff2", "./fonts/noto-sans-latin-ext-500-normal.woff2", "./fonts/noto-sans-latin-ext-600-normal.woff2", "./fonts/noto-sans-latin-ext-700-normal.woff2", "./fonts/noto-sans-vietnamese-400-normal.woff2", "./fonts/noto-sans-vietnamese-500-normal.woff2", "./fonts/noto-sans-vietnamese-600-normal.woff2", "./fonts/noto-sans-vietnamese-700-normal.woff2", "./fonts/noto-serif-display-latin-600-normal.woff2", "./fonts/noto-serif-display-latin-ext-600-normal.woff2", "./fonts/noto-serif-display-vietnamese-600-normal.woff2", "./fonts/noto-serif-latin-400-italic.woff2", "./fonts/noto-serif-latin-400-normal.woff2", "./fonts/noto-serif-latin-500-italic.woff2", "./fonts/noto-serif-latin-500-normal.woff2", "./fonts/noto-serif-latin-600-normal.woff2", "./fonts/noto-serif-latin-ext-400-italic.woff2", "./fonts/noto-serif-latin-ext-400-normal.woff2", "./fonts/noto-serif-latin-ext-500-italic.woff2", "./fonts/noto-serif-latin-ext-500-normal.woff2", "./fonts/noto-serif-latin-ext-600-normal.woff2", "./fonts/noto-serif-vietnamese-400-italic.woff2", "./fonts/noto-serif-vietnamese-400-normal.woff2", "./fonts/noto-serif-vietnamese-500-italic.woff2", "./fonts/noto-serif-vietnamese-500-normal.woff2", "./fonts/noto-serif-vietnamese-600-normal.woff2", "./images/art/1971.301.jpg", "./images/art/1971.80.jpg", "./images/art/1973.102.b.jpg", "./images/art/1988.120.jpg", "./images/art/1988.70.jpg", "./images/art/1989.332.jpg", "./images/art/1989.339.jpg", "./images/art/2001.45.jpg", "./images/art/1989.333.jpg", "./images/art/2006.203.jpg", "./images/art/2003.114.b.jpg", "./images/art/2003.154.jpg", "./images/art/2003.168.jpg", "./images/art/2013.352.jpg", "./images/art/2018.157.jpg", "./images/art/1978.71.jpg", "./images/art/2018.181.jpg", "./images/art/1990.41.jpg", "./images/art/1984.65.jpg", "./images/art/2018.184.jpg", "./images/art/2018.104.jpg", "./images/art/2018.97.jpg", "./images/art/1987.161.jpg", "./images/art/1970.510.jpg", "./images/art/2015.435.jpg", "./images/art/2018.132.jpg", "./images/art/2003.113.b.jpg", "./images/art/1990.38.jpg", "./images/art/2018.155.jpg", "./images/art/1989.334.jpg", "./images/art/2018.172.jpg", "./images/art/1960.45.jpg", "./images/art/2018.126.jpg", "./images/book/p048.png", "./images/book/p052.png", "./images/book/p054.png", "./images/book/p056.png", "./images/book/p059.png", "./images/book/p062.png", "./images/book/p071.png", "./images/book/p097.png", "./images/book/p105.png", "./images/book/p107.png", "./images/book/p109.png", "./images/book/p111.png", "./images/book/p125.png", "./images/book/p132.png", "./images/book/p243.png", "./images/book/p355.png", "./images/book/p356.png", "./images/book/p377.png", "./images/book/p379.png", "./images/book/photo-31.jpg", "./images/book/photo-32.jpg", "./images/book/photo-33.jpg", "./images/book/photo-34.jpg", "./images/book/photo-35.jpg", "./images/book/photo-36.jpg", "./images/book/photo-37.jpg", "./images/book/photo-38.jpg"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {}))))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== STUDY).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== self.location.origin) return;
  const key = r.mode === "navigate" ? "./index.html" : u.pathname.endsWith("/data/hilo.json") ? "./data/hilo.json" : u.pathname.endsWith("/data/songs.json") ? "./data/songs.json" : r;
  // a book of the Study tab: the saved copy if there is one (its address carries its version), else the network
  // (files.json, which names the versions, is asked of the network first)
  if (/\/data\/study\//.test(u.pathname)) {
    e.respondWith(u.searchParams.has('v') ? caches.open(STUDY).then(c => c.match(r)).then(m => m || fetch(r))
      : fetch(r).catch(() => caches.open(STUDY).then(c => c.match(r))));
    return;
  }
  // paintings and fonts never change under the same name: use the saved copy first
  if (/\/(fonts|images)\//.test(u.pathname)) { e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); } return res; }))); return; }
  // no-cache: always ask GitHub whether the file changed, so a fix reaches the phone at once (not up to 10 minutes later)
  e.respondWith(fetch(r.mode === 'navigate' ? r.url : r, { cache: 'no-cache' }).then(res => {
    if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)).catch(() => {}); }
    return res;
  }).catch(() => caches.match(key).then(m => m || caches.match(r))));
});

/* notifications from the reminders service */
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(x){d={title:'Notification',body:e.data?e.data.text():''}}
  e.waitUntil(self.registration.showNotification(d.title||'',{body:d.body||'',tag:d.tag||undefined,icon:'icons/icon-192.png',badge:'icons/icon-192.png',data:{url:d.url||'./'}}))});
self.addEventListener('notificationclick',e=>{const url=(e.notification.data&&e.notification.data.url)||'./';e.notification.close();
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{for(const c of cs){if('navigate' in c&&'focus' in c){return c.focus().then(w=>w&&w.navigate?w.navigate(url).catch(()=>{}):null)}}return clients.openWindow(url)}))});
