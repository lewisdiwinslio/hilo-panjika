// Songbook tab: Śrī Gauḍīya Gīti-guccha, from data/songs.json (made by scripts/extract-songs.py and scripts/extract-front.py).
// Views: #songs (list and search), #song-N (one song), #list (my kīrtana list), #list-3-17-45 (a shared list),
// #about-N (the book's introduction and "How to Perform Kīrtana"). Anything else shows the calendar.
// window.Songbook.related(day) gives songs for a calendar day (used by the day panel).
// It also routes the Study tab (#study, #v-…): study.js draws it, through window.Study.
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// translations keep the book's italics and bold as <i>/<b>; everything else is escaped
const rich = s => esc(s).replace(/&lt;(\/?)([ib])&gt;/g, '<$1$2>').replace(/&lt;br&gt;/g, '<br>').replace(/&amp;emsp;/g, '&emsp;')
  .replace(/&lt;a href=&quot;(https:\/\/[^&"]+)&quot;&gt;(.*?)&lt;\/a&gt;/g, '<a href="$1">$2</a>').replace(/_a/g, '<span class="sa">a</span>');
// verses mark the silent a (printed grey in the book) as _a
const verse = s => esc(s).replace(/_a/g, '<span class="sa">a</span>');
const plain = s => String(s).replace(/_a/g, 'a');
const store = {
  get(k, d) { try { const v = localStorage.getItem('gg-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('gg-' + k, JSON.stringify(v)); } catch (e) {} },
};
// search ignores diacritics, the book's special letters, hyphens and spaces inside words
const fold = s => plain(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/ĵ/g, 'j').replace(/ŵ/g, 'w').replace(/[’'‘“”]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// motion: unhurried and smooth (an ease-out curve); everything here moves only transform and opacity
const EASE = MOTION.ease, MOVE = MOTION.fold, OPEN = MOTION.fold;
const pageText = p => p > 0 ? p : 'xxxix';
// paintings for parts of the book (see window.LOOKS in index.html)
const artFor = (part, cls = 'sg-art') => {
  const L = window.LOOKS, id = L && L.parts[part];
  if (!id) return '';
  const a = L.art[id], pp = L.partPos && L.partPos[id];
  const pos = pp ? pp[0] : a.pos, apos = pp ? pp[1] : (a.apos || a.pos);
  return `<figure class="${cls}"><img src="${L.src(id)}" alt="${esc(a.alt)}" style="--pos:${pos};--apos:${apos}" loading="lazy" decoding="async"></figure>`;
};
const STAR = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" fill-opacity="0" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 3.2l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.6l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/></svg>';
const LOTUS = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 40 40" style="flex:none"><g fill="none" stroke="var(--gold)" stroke-width="1.8" stroke-linejoin="round">' +
  [0, 45, 90, 135, 180, 225, 270, 315].map(r => `<path d="M20 3.5C23.6 8.5 23.6 14.5 20 19C16.4 14.5 16.4 8.5 20 3.5Z" transform="rotate(${r} 20 20)"/>`).join('') +
  '</g><circle cx="20" cy="20" r="2.6" fill="var(--gold)"/></svg>';

let book = null, loading = null;
// my kīrtana list: song ids in the order they'll be sung (the first version saved the same array as "saved")
let list = store.get('list', null) || store.get('saved', []);
const saveList = () => store.set('list', list);
let size = store.get('size', 1), showTr = store.get('tr', true), query = '';
let mode = 'all';           // list view showing: 'all' or 'list'
let fromList = false;       // was the open song reached from my list (Next then follows the list)

const load = () => loading || (loading = fetch('data/songs.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
  book = d;
  d.songs.forEach((s, i) => {
    s.id = i;
    const fv = (s.blocks.find(b => b.v) || { v: [''] }).v.map(l => plain(l.replace(/^\t/, '')));
    s.first = fv[0].length < 26 && fv[1] ? fv[0] + ' ' + fv[1] : fv[0];   // a half-line alone is too short to recognise
    s.key = fold([s.title, s.sub, s.by.join(' '), s.group || '', s.first].join(' '));
    s.all = fold(s.blocks.map(b => (b.v || []).join(' ')).join(' '));
    s.keyJ = s.key.replace(/ /g, ''); s.allJ = s.all.replace(/ /g, '');
    s.ctx = fold([s.part, s.chapter || '', s.section, s.group || '', s.title].join(' '));
    s.auth = fold(s.by.join(' '));
  });
  // the book's numbering changed (version 2 keeps the Maṅgalācaraṇa whole and adds Jaya-dhvani): move saved songs over
  const ver = (d.meta && d.meta.ver) || 1;
  if (store.get('bookver', 1) !== ver && d.meta && d.meta.renumber) {
    const m = d.meta.renumber, mv = ids => [...new Set(ids.map(i => m[i]).filter(i => i != null))];
    list = mv(list); saveList(); store.set('recent', mv(store.get('recent', [])));
    const lv = String(store.get('lastView', '')).match(/^#song-(\d+)$/); if (lv) store.set('lastView', m[lv[1]] != null ? '#song-' + m[lv[1]] : '#songs');
  }
  store.set('bookver', ver);
  // contents: parts, each with its sections
  d.parts = [];
  for (const s of d.songs) {
    let p = d.parts.at(-1);
    if (!p || p.name !== s.part) d.parts.push(p = { name: s.part, first: s.id, count: 0, sections: [], chapters: [] });
    p.count++;
    if (s.chapter && !p.chapters.includes(s.chapter)) p.chapters.push(s.chapter);
    const sec = s.section && s.section !== s.part ? s.section : '';
    let q = p.sections.at(-1);
    if (sec && (!q || q.name !== sec)) p.sections.push(q = { name: sec, first: s.id, count: 0 });
    if (sec) q.count++;
  }
  return d;
}).catch(e => { loading = null; throw e; }));

// ---------- views ----------
const views = { cal: $('view-cal'), songs: $('view-songs'), study: $('view-study') };
const isStudy = h => /^#(study|v-|b-|gl|off|vq-)/.test(h);
// a song by its title (or the title as the book's lists spell it): its number, or -1
const key = t => fold(plain(String(t))).replace(/\(.*?\)/g, '').replace(/\b(sri|srila)\b/g, '').replace(/[^a-z]/g, '').replace(/j/g, 'y').replace(/w/g, 'v').replace(/a(?=[^aeiou]|$)/g, '');
function findSong(t) {
  if (!book) return -1;
  const k = key(t);
  if (!k) return -1;
  let s = book.songs.find(s => key(s.title) === k);
  if (!s) s = book.songs.find(s => key(s.title).startsWith(k) || k.startsWith(key(s.title)) && key(s.title).length > 8);
  if (!s) s = book.songs.find(s => key(s.first).startsWith(k));
  return s ? s.id : -1;
}
const tabs = document.querySelectorAll('.tabbar a');
let lock = null;
const wake = async on => {
  try {
    if (on && !lock && 'wakeLock' in navigator && document.visibilityState === 'visible') { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
    if (!on && lock) { await lock.release(); lock = null; }
  } catch (e) { lock = null; }
};
let lastRoute = '', lastRouteT = 0;
const route = async ev => {
  if (ev && ev.type && window.navSkip) return;      // the tab bar is going back down to the calendar: nothing to draw
  const h = location.hash;
  // Back fires both popstate and hashchange: one page, drawn once
  if (ev && ev.type && h === lastRoute && performance.now() - lastRouteT < 150) return;
  lastRoute = h; lastRouteT = performance.now();
  const fm = h.match(/^#find-(.+)$/);
  if (fm) { try { await load(); } catch (e) {} const id = findSong(decodeURIComponent(fm[1])); history.replaceState(history.state, '', id >= 0 ? '#song-' + id : '#songs'); return route(); }
  const m = h.match(/^#song-(\d+)$/), shared = h.match(/^#list-([\d-]+)$/), about = h.match(/^#about-(\d+)(?:-([a-z-]+))?$/);
  const inSongs = h === '#songs' || h === '#list' || !!(m || shared || about);
  const inStudy = isStudy(h) && !!views.study;
  const tab = inSongs ? 'songs' : inStudy ? 'study' : 'cal';
  const shown = views[tab], switching = shown.hidden;
  for (const k in views) if (views[k]) views[k].hidden = k !== tab;
  // switching tabs: the new page fades in
  if (switching && !RM()) shown.animate([{ opacity: 0 }, { opacity: 1 }], { duration: MOTION.page, easing: MOTION.ease });
  tabs.forEach(a => a.setAttribute('aria-current', a.dataset.v === tab ? 'page' : 'false'));
  document.title = inSongs ? 'Gīti-guccha · Hilo Pañjikā' : inStudy ? 'Study · Hilo Pañjikā' : 'Hilo Pañjikā';
  if (!inSongs) { wake(false); stopPartWatch(); if (inStudy && window.Study) window.Study.route(h); return; }
  const out = $('songs-body');
  if (!book) {
    out.innerHTML = '<p class="sb-msg">Opening the songbook…</p>';
    try { await load(); } catch (e) { out.innerHTML = '<p class="sb-msg">The songbook couldn\'t load. Connect to the internet once, then it works offline.</p>'; return; }
  }
  stopPartWatch();
  if (m && book.songs[+m[1]]) { showSong(book.songs[+m[1]]); wake(true); return; }
  wake(false);
  if (shared) return showShared(shared[1].split('-').map(Number).filter(i => book.songs[i]));
  if (about && book.front && book.front[+about[1]]) return showAbout(+about[1], about[2]);
  mode = h === '#list' ? 'list' : 'all';
  showList();
};
// ---------- going back ----------
// The songbook stacks like a book: the song list (or my list) underneath, a song or reading on top. The phone's
// Back and "‹ Songs" both return to that list, never past it to the calendar; Next and Previous turn the page
// in place, so Back doesn't step through every song read.
const isList = h => h === '#songs' || h === '#list' || h === '#study';
const isPage = h => /^#(song-|about-|list-|find-|v-|b-|gl|off|vq-)/.test(h);
const home = h => isStudy(h) ? '#study' : '#songs';      // the list a page sits on
const sibling = (a, b) => a.replace(/\d+$/, '') === b.replace(/\d+$/, '') && /\d$/.test(a) && /\d$/.test(b);
const tabOf = h => isStudy(h) ? 'study' : (isList(h) || isPage(h)) ? 'songs' : 'cal';
// over: open on top of wherever this is (from the calendar or a day's panel, or another tab), so Back returns there
function go(h, over) {
  const cur = location.hash;
  if (cur === h) return route();
  if (over || tabOf(cur) !== tabOf(h)) { history.pushState({ under: cur }, '', h); return route(); }
  if (isPage(h)) {
    // Next and Previous turn the page in place; any other link from a page (a verse's lecture, a talk's verse) goes on
    // top of it, so the phone's Back returns to the page it was opened from
    if (isPage(cur) && sibling(cur, h)) history.replaceState(history.state, '', h);
    else if (isPage(cur)) history.pushState({ under: cur }, '', h);
    else {
      const under = isList(cur) && home(cur) === home(h) ? cur : home(h);
      if (under !== cur) history.pushState(null, '', under);
      history.pushState({ under }, '', h);
    }
  } else history.pushState(null, '', h);
  route();
}
function back(target) {
  const st = history.state;
  if (st && st.under === target) history.back();
  else { history.replaceState(null, '', target); route(); }
}
window.SBGo = go;
document.addEventListener('click', e => {
  if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest('a[href^="#"]'); if (!a) return;
  const h = a.getAttribute('href');
  // a page's own "‹ back" to the page it was opened from: step back, so the history doesn't grow
  if (a.classList.contains('sg-back') && history.state && history.state.under === h) { e.preventDefault(); history.back(); return; }
  if (isPage(h)) { e.preventDefault(); go(h); }
  else if (isList(h) && isPage(location.hash)) { e.preventDefault(); back(h); }
  else if (isList(h)) { e.preventDefault(); go(h); }
});
// opened straight at a song (a shared link, or reopening the app there): put the list underneath
if (!navDepth() && (isPage(location.hash) || isList(location.hash))) {
  const h = location.hash;
  history.replaceState(null, '', location.pathname + location.search);
  if (isPage(h)) { history.pushState(null, '', home(h)); history.pushState({ under: home(h) }, '', h); }
  else history.pushState(null, '', h);
}
addEventListener('hashchange', route);
document.addEventListener('lookchange', () => { if (!views.songs.hidden && book) route(); });
addEventListener('popstate', route);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && /^#song-/.test(location.hash)) wake(true); });
// The tab bar never stacks up history: each tab sits straight on the calendar, so Back from any tab goes to the
// calendar, and Back there leaves the app. Tapping the tab you're on goes to its first page.
tabs.forEach(a => a.addEventListener('click', async e => {
  e.preventDefault();
  const v = a.dataset.v, here = tabOf(location.hash);
  const target = v === here ? (v === 'songs' ? '#songs' : v === 'study' ? '#study' : '')
    : v === 'songs' ? store.get('lastView', '#songs') : v === 'study' ? store.get('studyView', '#study') : '';
  if (v === here && v === 'cal' && navDepth() === 0) { window.scrollTo({ top: 0, behavior: RM() ? 'auto' : 'smooth' }); return; }
  await toBase();
  if (target) { if (isPage(target)) { history.pushState(null, '', home(target)); history.pushState({ under: home(target) }, '', target); } else history.pushState(null, '', target); }
  route();
  scrollTo(0, 0);
}));

// ---------- song list ----------
// The book's 29 parts are collapsible rows; an open part's header stays pinned under the search bar.
let listScroll = 0, qTimer = 0;
// only one part is open at a time
let open = new Set(store.get('open', []).slice(-1));
const saveOpen = () => store.set('open', [...open]);
const stopPartWatch = () => {};
function rowHTML(s, extra = '') {
  return `<a class="sb-row" href="#song-${s.id}" data-id="${s.id}">
    <span class="sb-t">${list.includes(s.id) ? '<span class="sb-star" aria-label="In my list">★</span> ' : ''}${esc(s.title)}${s.sub ? ` <span class="sb-sub">${esc(s.sub)}</span>` : ''}</span>
    <span class="sb-f">${esc(s.first)}</span>
    <span class="sb-m">${esc(s.by[0] || '')}${s.by[0] ? ' · ' : ''}p. ${pageText(s.page)}${extra ? ' · ' + extra : ''}</span></a>`;
}
function tools() {
  return `<div class="sb-tools" id="sb-tools">
    <input id="sb-q" type="search" placeholder="Search songs, lines, authors, page" value="${esc(query)}" aria-label="Search the songbook" autocomplete="off">
    <div class="sb-chips">
      <button type="button" id="sb-mylist" aria-pressed="${mode === 'list'}">★ My list (${list.length})</button>
      ${mode === 'all' ? `<button type="button" id="sb-fold" ${open.size && !query ? '' : 'hidden'}><span class="fold-i" aria-hidden="true"></span>Close</button>` : ''}
    </div>
  </div>`;
}
function bindTools() {
  const qi = $('sb-q');
  qi.addEventListener('input', () => {
    query = qi.value;
    if (mode === 'list' && query) { mode = 'all'; history.replaceState(null, '', '#songs'); }
    // only the results are redrawn: the search box itself is left alone while typing,
    // so the phone keyboard (backspace, word suggestions) keeps working normally
    // results follow a moment after the last key, so holding backspace never waits on redrawing the list
    clearTimeout(qTimer); qTimer = setTimeout(() => { listScroll = 0; showList(true); }, 120);
  });
  $('sb-mylist').addEventListener('click', () => { query = ''; go(mode === 'list' ? '#songs' : '#list'); });
  const fold = $('sb-fold');
  if (fold) fold.addEventListener('click', () => { open.clear(); saveOpen(); listScroll = 0; showList(); });
  // pinned part headers sit just under the search bar
  const t = $('sb-tools');
  if (t) document.documentElement.style.setProperty('--tools-h', t.offsetHeight + 'px');
}
function partHTML(p, i) {
  const isOpen = open.has(i);
  const secNames = p.chapters.length ? p.chapters : p.sections.map(s => s.name);
  const hint = secNames.length ? secNames.slice(0, 3).join(' · ') + (secNames.length > 3 ? ' · …' : '') : '';
  let rows = '';
  if (isOpen) {
    rows += artFor(p.name, 'pt-art');
    let sec = '', ch = '';
    for (let id = p.first; id < p.first + p.count; id++) {
      const s = book.songs[id];
      if ((s.chapter || '') !== ch) { ch = s.chapter || ''; sec = ''; if (ch) rows += `<h4 class="sb-ch">${esc(ch)}</h4>`; }
      const sn = s.section && s.section !== s.part && s.section !== s.chapter ? s.section : '';
      if (sn && sn !== sec) { sec = sn; rows += `<h5 class="sb-sec">${esc(sn)}</h5>`; }
      rows += rowHTML(s);
    }
  }
  return `<section class="pt${isOpen ? ' open' : ''}" data-part="${i}">
    <button type="button" class="pt-h" aria-expanded="${isOpen}" aria-controls="pt-b-${i}">
      <span class="pt-txt"><span class="pt-n">${esc(p.name)}</span>${hint && !isOpen ? `<span class="pt-s">${esc(hint)}</span>` : ''}</span>
      <span class="pt-c">${p.count}</span><span class="pt-chev" aria-hidden="true"></span>
    </button>
    <div class="pt-b" id="pt-b-${i}">${rows}</div>
  </section>`;
}
function showList(typing = false) {
  if (!typing) lastShown = null;
  store.set('lastView', mode === 'list' ? '#list' : '#songs');
  views.songs.classList.remove('reading');
  views.songs.classList.toggle('compact', mode === 'list' || !!query);
  const out = $('songs-body');
  if (mode === 'list') return showMyList();
  const q = fold(query), qJ = q.replace(/ /g, '');
  let html = '', hits = 0;
  const pg = query.trim().match(/^(?:p(?:age|g)?\.?\s*)?(\d{1,3}|xxxix)$/i);
  if (pg) {
    // a page number: the songs printed on that page (a song that starts earlier and runs onto it counts too)
    const n = /xxxix/i.test(pg[1]) ? -1 : +pg[1];
    const on = book.songs.filter((s, i) => {
      const next = book.songs[i + 1], end = next ? Math.max(s.page, next.page - (next.page > s.page ? 1 : 0)) : s.page + 20;
      return s.page === n || (s.page < n && n <= end);
    });
    // pages at the back of the book are readings
    const READ = [[421, 422, 2], [423, 426, 3], [427, 430, 4], [431, 437, 5], [439, 441, 6], [443, 447, 7]];
    const rd = READ.find(([a, b]) => n >= a && n <= b);
    html = on.length && n <= 420 ? `<h3 class="sb-part">Page ${esc(pageText(n))} <span>${on.length}</span></h3>${on.map(s => rowHTML(s)).join('')}`
      : rd && book.front[rd[2]] ? `<h3 class="sb-part">Page ${n}</h3><a class="sb-row" href="#about-${rd[2]}"><span class="sb-t">${esc(book.front[rd[2]].title)}</span><span class="sb-m">From the back of the book · p. ${rd[0]}–${rd[1]}</span></a>`
      : `<p class="sb-msg">Nothing is printed on page ${esc(pg[1])}. The songs run from page xxxix to page 420, and the readings at the back to page 447.</p>`;
    html += `<p class="sb-count">Searching by page number</p>`;
  } else if (q) {
    const top = [], inText = [];
    for (const s of book.songs) {
      if (q.split(' ').every(w => s.key.includes(w) || s.keyJ.includes(w)) || s.keyJ.includes(qJ)) { top.push(rowHTML(s)); continue; }
      if (qJ.length < 3 || !(s.all.includes(q) || s.allJ.includes(qJ))) continue;
      const b = s.blocks.find(b => { const t = fold((b.v || []).join(' ')); return t.includes(q) || t.replace(/ /g, '').includes(qJ); });
      inText.push(rowHTML(s, b && b.n ? `found in verse ${b.n}` : 'found in the text'));
    }
    hits = top.length + inText.length;
    if (top.length) html += `<h3 class="sb-part">Titles, first lines and authors <span>${top.length}</span></h3>${top.join('')}`;
    if (inText.length) html += `<h3 class="sb-part">Found in the verses <span>${inText.length}</span></h3>${inText.join('')}`;
    if (!hits) html = '<p class="sb-msg">No songs match that search.</p>';
    html += `<p class="sb-count">${hits} of ${book.songs.length}</p>`;
  } else {
    const rec = store.get('recent', []).filter(id => book.songs[id]).slice(0, 6);
    html = `<div id="sb-today"></div>${rec.length ? `<h3 class="sb-hl">Recently opened</h3><div class="sb-recent">${rec.map(id => `<a href="#song-${id}">${esc(book.songs[id].title)}</a>`).join('')}</div>` : ''}<h3 class="sb-hl">From the book</h3><div class="sb-abouts">${book.front.map((f, i) => `<a class="sb-about" href="#about-${i}">${esc(SHORT[i] || f.title)}</a>`).join('')}</div>
      <div class="pts">${book.parts.map(partHTML).join('')}</div>`;
  }
  const res = $('sb-res');
  if (typing && res && $('sb-q')) {
    res.innerHTML = html + credit();
    const f = $('sb-fold'); if (f) f.hidden = !(open.size && !query);
  } else {
    out.innerHTML = tools() + `<div id="sb-res">${html + credit()}</div>`;
    bindTools();
    enter($('sb-res'));
  }
  out.querySelectorAll('.sb-row').forEach(a => a.addEventListener('click', () => { listScroll = scrollY; fromList = false; }));
  out.querySelectorAll('.pt').forEach(bindPart);
  // songs for today's festivals and appearance days, from the calendar
  const td = !q && window.HiloToday && window.HiloToday();
  if (td) related(td).then(r => {
    const box = $('sb-today'); if (!box || !r.length) return;
    box.innerHTML = `<h3 class="sb-hl">For today</h3>${r.slice(0, 5).map(x => `<a class="sb-row sb-td" href="#song-${x.id}"><span class="sb-t">${esc(x.title)}</span><span class="sb-m">${esc(x.why)}</span></a>`).join('')}`;
  }).catch(() => {});
  if (!(typing && scrollY === listScroll)) requestAnimationFrame(() => scrollTo(0, listScroll));
}
// open or close a part. Only one part is open at a time. Nothing animates height (that redraws the whole list
// every frame and stutters on a phone): rows fade, and the parts below glide to their new places (FLIP),
// while the tapped heading stays exactly where it was on screen.
let partBusy = false;
function fillPart(sec, k) {
  const tmp = document.createElement('div'); tmp.innerHTML = partHTML(book.parts[k], k);
  const n = tmp.firstElementChild, isOpen = open.has(k);
  sec.className = n.className;
  const h = sec.querySelector('.pt-h');
  h.setAttribute('aria-expanded', isOpen);
  h.querySelector('.pt-txt').innerHTML = n.querySelector('.pt-txt').innerHTML;
  const body = sec.querySelector('.pt-b');
  body.innerHTML = n.querySelector('.pt-b').innerHTML;
  body.querySelectorAll('.sb-row').forEach(a => a.addEventListener('click', () => { listScroll = scrollY; fromList = false; }));
  return body;
}
const onScreen = el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
// run change(), then slide part headings from their old places to their new ones. Headings that were off screen and
// come into view glide in from the edge rather than appearing at once, so the motion is the same speed everywhere.
function glide(change) {
  const secs = [...document.querySelectorAll('.pts > .pt')];
  const was = new Map(secs.map(s => [s, s.getBoundingClientRect().top]));
  change();
  if (RM()) return [];
  return glideFrom(was);
}
function glideFrom(was) {
  const out = [], H = innerHeight;
  for (const [s, y] of was) {
    const r = s.getBoundingClientRect(), now = r.top;
    if (r.bottom < 0 || now > H) continue;            // ends off screen: nothing to see
    let dy = y - now;
    if (y > H) dy = Math.min(dy, H - now + 24);        // came up from below the screen
    if (y + r.height < 0) dy = Math.max(dy, -now - r.height - 24);  // came down from above
    if (Math.abs(dy) > 1) out.push(s.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: MOVE, easing: EASE }));
  }
  return out;
}
const fadeRows = body => RM() || !onScreen(body) ? Promise.resolve()
  : body.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: MOTION.out, easing: MOTION.easeOut }).finished.catch(() => {});
function bindPart(sec) {
  if (sec.dataset.bound) return; sec.dataset.bound = '1';
  const btn = sec.querySelector('.pt-h');
  btn.addEventListener('click', async () => {
    if (partBusy) return;
    partBusy = true;
    try {
      const i = +sec.dataset.part, wasOpen = open.has(i);
      const th = ($('sb-tools') || { offsetHeight: 0 }).offsetHeight;
      const pinned = wasOpen && sec.getBoundingClientRect().top < th;   // closing from inside a part scrolled under the search bar
      const before = sec.getBoundingClientRect().top;
      const keep = () => { const want = pinned ? th : Math.max(before, th), top = sec.getBoundingClientRect().top; if (Math.abs(top - want) > .5) scrollTo(0, scrollY + top - want); };
      const others = wasOpen ? [] : [...open].filter(k => k !== i).map(k => [k, document.querySelector(`.pt[data-part="${k}"]`)]).filter(x => x[1]);
      wasOpen ? open.delete(i) : (open.clear(), open.add(i));
      saveOpen();
      const f = $('sb-fold'); if (f) f.hidden = !open.size;
      if (wasOpen) {
        if (pinned) { fillPart(sec, i); keep(); return; }
        sec.classList.remove('open'); btn.setAttribute('aria-expanded', 'false');   // the chevron turns while the rows fade
        await fadeRows(sec.querySelector('.pt-b'));
        await Promise.all(glide(() => { fillPart(sec, i); keep(); }).map(a => a.finished.catch(() => {})));
        return;
      }
      // the part that was open fades its rows first (if they're on screen), then everything settles together
      others.forEach(([, el]) => { el.classList.remove('open'); el.querySelector('.pt-h').setAttribute('aria-expanded', 'false'); });
      sec.classList.add('open'); btn.setAttribute('aria-expanded', 'true');
      await Promise.all(others.map(([, el]) => fadeRows(el.querySelector('.pt-b'))));
      let body;
      const moves = glide(() => { others.forEach(([k, el]) => fillPart(el, k)); body = fillPart(sec, i); keep(); });
      if (!RM()) moves.push(body.animate([{ opacity: 0, transform: 'translateY(-14px)' }, { opacity: 1, transform: 'none' }], { duration: OPEN, easing: EASE }));
      await Promise.all(moves.map(a => a.finished.catch(() => {})));
    } finally { partBusy = false; }
  });
}

const IDX = b => `${b.letter ? `<h3 class="ab-letter">${esc(b.letter)}</h3>` : ''}<ul class="ab-idx">${b.idx.map(e => `<li><a href="#song-${e.id}"><span>${verse(e.t)}</span><small>${e.p}</small></a></li>`).join('')}</ul>`;
const METER = 5;   // the Verse Meter Guide among the readings
const SHORT = ['About the book', 'Performing kīrtana', 'Upadeśāvalī · Keśava Gosvāmī', 'Upadeśāvalī · Prabhupāda', 'Pronunciation', 'Verse meters', 'Bhaktivinoda’s songs', 'Songs index', 'Our guru-varga'];
// ---------- my kīrtana list ----------
const shareURL = ids => location.origin + location.pathname + '#list-' + ids.join('-');
function showMyList() {
  const out = $('songs-body');
  const rows = list.map((id, k) => { const s = book.songs[id]; return `<div class="ml-row">
      <span class="ml-n">${k + 1}</span>
      <a href="#song-${id}" class="ml-t"><b>${esc(s.title)}</b><span>${esc(s.first)}</span></a>
      <span class="ml-b">
        <button type="button" data-up="${k}" aria-label="Move up" ${k === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" data-down="${k}" aria-label="Move down" ${k === list.length - 1 ? 'disabled' : ''}>↓</button>
        <button type="button" data-rm="${k}" aria-label="Remove from list">✕</button>
      </span></div>`; }).join('');
  out.innerHTML = tools() + `<h3 class="sb-part">My kīrtana list <span>${list.length}</span></h3>
    ${list.length ? rows + `<div class="ml-act">
        <button type="button" class="btn" id="ml-start">Start with song 1</button>
        <button type="button" class="btn lt" id="ml-share">Copy link to share</button>
        <button type="button" class="btn lt" id="ml-clear">Clear list</button></div><p id="ml-msg" class="sb-msg" role="status"></p>`
      : '<p class="sb-msg">Your list is empty. Open a song and tap the ☆ star. Songs stay in the order you add them, and you can move them up or down here. Next and Previous on a song then follow your list.</p>'}` + credit();
  bindTools();
  const redraw = () => { saveList(); showMyList(); };
  out.querySelectorAll('[data-up]').forEach(b => b.addEventListener('click', () => { const k = +b.dataset.up; [list[k - 1], list[k]] = [list[k], list[k - 1]]; redraw(); }));
  out.querySelectorAll('[data-down]').forEach(b => b.addEventListener('click', () => { const k = +b.dataset.down; [list[k + 1], list[k]] = [list[k], list[k + 1]]; redraw(); }));
  out.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () => { list.splice(+b.dataset.rm, 1); redraw(); }));
  out.querySelectorAll('.ml-t').forEach(a => a.addEventListener('click', () => { fromList = true; }));
  if (!list.length) return;
  $('ml-start').addEventListener('click', () => { fromList = true; go('#song-' + list[0]); });
  $('ml-share').addEventListener('click', async () => {
    const u = shareURL(list), msg = $('ml-msg');
    try { await navigator.clipboard.writeText(u); msg.textContent = 'Link copied. Anyone who opens it sees this list in the app.'; }
    catch (e) { msg.textContent = 'Copy this link: ' + u; }
  });
  const clr = $('ml-clear');
  clr.addEventListener('click', () => {
    if (clr.dataset.sure) { list = []; redraw(); return; }
    clr.dataset.sure = '1'; clr.textContent = 'Tap again to clear';
    setTimeout(() => { if (clr.isConnected) { delete clr.dataset.sure; clr.textContent = 'Clear list'; } }, 3000);
  });
}
function showShared(ids) {
  views.songs.classList.remove('reading');
  views.songs.classList.add('compact');
  scrollTo(0, 0);
  const out = $('songs-body');
  out.innerHTML = `<div class="sg-bar"><a class="sg-back" href="#songs">‹ Songs</a></div>
    <h3 class="sb-part">Shared kīrtana list <span>${ids.length}</span></h3>
    ${ids.map((id, k) => `<div class="ml-row"><span class="ml-n">${k + 1}</span><a href="#song-${id}" class="ml-t"><b>${esc(book.songs[id].title)}</b><span>${esc(book.songs[id].first)}</span></a></div>`).join('')}
    <div class="ml-act">
      <button type="button" class="btn" id="sh-use">Use as my list</button>
      ${list.length ? `<button type="button" class="btn lt" id="sh-add">Add to my list (${list.length})</button>` : ''}
    </div>
    ${list.length ? '<p class="sb-msg">“Use as my list” replaces the list you have now.</p>' : ''}` + credit();
  $('sh-use').addEventListener('click', () => { list = ids.slice(); saveList(); location.hash = '#list'; });
  if ($('sh-add')) $('sh-add').addEventListener('click', () => { for (const id of ids) if (!list.includes(id)) list.push(id); saveList(); location.hash = '#list'; });
}

// ---------- about the book ----------
function showAbout(i, anchor) {
  lastShown = null;
  views.songs.classList.add('reading');
  store.set('lastView', '#about-' + i);
  const f = book.front[i];
  $('songs-body').innerHTML = `<div class="sg-bar"><a class="sg-back" href="#songs">‹ Songs</a></div>
    <article class="sg ab" style="--fs:${size}"><p class="sg-where">${esc(f.where || 'From the front of the book')}</p><h2>${esc(f.title)}</h2>
    ${f.blocks.map(b => b.idx ? IDX(b) : b.h ? `<h3>${rich(b.h)}</h3>` : b.h3 ? `<h4${b.id ? ` id="m-${b.id}"` : ''}>${rich(b.h3)}</h4>` : b.p ? `<p>${rich(b.p)}</p>` : b.note ? `<p class="ab-note">${rich(b.note)}</p>`
      : b.songs ? `<ul class="ab-songs">${b.songs.map(t => { const id = findSong(t); return `<li>${id >= 0 ? `<a href="#song-${id}">${rich(t)}</a>` : rich(t)}</li>`; }).join('')}</ul>`
      : b.lines ? `<p class="ab-lines"${b.id ? ` id="m-${b.id}"` : ''}>${b.lines.map(rich).join('<br>')}</p>`
      : b.cite ? `<p class="ab-cite">— ${rich(b.cite)}</p>`
      : b.sign ? `<p class="ab-sign">${b.sign.map(rich).join('<br>')}</p>` : b.sep ? '<hr>' : b.img ? `<figure class="ab-photo"><img src="images/book/${b.img}" alt="${esc(b.cap)}" width="${b.pw}" height="${b.ph}" loading="lazy" decoding="async"><figcaption>${esc(b.cap)}${b.credit ? `<small>${esc(b.credit)}</small>` : ''}</figcaption></figure>` : '').join('')}
    </article>
    <nav class="sg-nav">${book.front[i - 1] ? `<a href="#about-${i - 1}"><small>Previous</small>${esc(book.front[i - 1].title)}</a>` : '<a href="#songs"><small>Back to</small>All songs</a>'}
      ${book.front[i + 1] ? `<a class="nx" href="#about-${i + 1}"><small>Next</small>${esc(book.front[i + 1].title)}</a>` : `<a class="nx" href="#songs"><small>Next</small>All songs</a>`}</nav>` + credit();
  enter($('songs-body').querySelector('.ab'));
  const target = anchor && document.getElementById('m-' + anchor);
  if (target) { target.classList.add('hl'); requestAnimationFrame(() => target.scrollIntoView({ block: 'start' })); return; }
  scrollTo(0, 0);
}

// ---------- one song ----------
// a line drawing from the book: the lines are a mask, printed in the look's ink colour
const drawing = a => `<figure class="bk-art"><div class="bk-m" role="img" aria-label="Line drawing from the book" style="--m:url('images/book/${a.f}');aspect-ratio:${a.w}/${a.h};width:min(100%,${Math.round(a.w * 0.9)}px)"></div>${a.by ? `<figcaption>Drawing by ${esc(a.by)} · used with permission</figcaption>` : ''}</figure>`;
let lastShown = null;   // the song on screen before this one, to slide Next/Previous the right way
const enter = (el, dx = 0) => { if (el && !RM()) el.animate([{ opacity: 0, transform: dx ? `translateX(${dx}px)` : 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: MOTION.page, easing: EASE }); };
function showSong(s) {
  store.set('lastView', '#song-' + s.id);
  store.set('recent', [s.id, ...store.get('recent', []).filter(i => i !== s.id)].slice(0, 6));
  views.songs.classList.add('reading');
  const out = $('songs-body');
  const pos = list.indexOf(s.id);
  const inList = fromList && pos >= 0;
  const prev = inList ? book.songs[list[pos - 1]] : book.songs[s.id - 1];
  const next = inList ? book.songs[list[pos + 1]] : book.songs[s.id + 1];
  const anyTr = s.blocks.some(b => b.tr);
  out.innerHTML = `
    <div class="sg-bar">
      <a class="sg-back" href="${inList ? '#list' : '#songs'}" aria-label="Back">‹ ${inList ? 'My list' : 'Songs'}</a>
      <span class="sg-sp"></span>
      <button type="button" id="sg-save" class="ic" aria-pressed="${pos >= 0}" aria-label="${pos >= 0 ? 'In my list (tap to remove)' : 'Add to my list'}">${STAR}</button>
      ${anyTr ? `<button type="button" id="sg-tr" aria-pressed="${showTr}">English</button>` : ''}
      <button type="button" id="sg-minus" aria-label="Smaller text">A−</button>
      <button type="button" id="sg-plus" aria-label="Larger text">A+</button>
    </div>
    ${inList ? `<p class="sg-inlist">Song ${pos + 1} of ${list.length} in my list</p>` : ''}
    <article class="sg" style="--fs:${size}">
      <header class="sg-h">
      ${artFor(s.part)}
      <p class="sg-where">${esc(s.part)}${s.chapter ? ' › ' + esc(s.chapter) : ''}${s.section && s.section !== s.chapter ? ' › ' + esc(s.section) : ''}${s.group ? ' › ' + esc(s.group.replace(/^\(|\)$/g, '')) : ''} · page ${pageText(s.page)}</p>
      <h2>${esc(s.title)}</h2>
      ${s.sub ? `<p class="sg-subt">${esc(s.sub)}</p>` : ''}
      ${s.by.map(b => `<p class="sg-by">${esc(b)}</p>`).join('')}
      ${s.meter ? `<p class="sg-meter">Meter: ${s.meter.map(m => `<a href="#about-${METER}-${m.a}">${esc(m.n)}</a>${m.v ? ` (${esc(m.v)})` : ` <span>· ${esc(m.d)}</span>`}`).join('; ')}</p>` : ''}
      <div class="orn" aria-hidden="true">${LOTUS}</div>
      </header>
      ${s.blocks.map((b, k) => (s.art || []).filter(a => a.at === k).map(drawing).join('') + `<section class="sg-b">
        ${b.h ? `<h3 class="sg-hd">${rich(b.h)}</h3>` : ''}
        ${b.pre ? b.pre.map(n => `<p class="sg-note sg-pre">${rich(n)}</p>`).join('') : ''}
        ${b.v ? `<div class="sg-v">${b.v.map((l, i) => `<div${l.startsWith('\t') ? ' class="in"' : ''}>${verse(l.replace(/^\t/, ''))}${b.n && i === b.v.length - 1 ? ` <span class="sg-n">(${esc(b.n)})</span>` : ''}</div>`).join('')}</div>` : ''}
        ${b.src ? `<p class="sg-src">${rich(b.src)}${window.Study && window.Study.refOf(b.src) ? ` <a class="sg-look" href="#v-${window.Study.refOf(b.src)}">Look up ›</a>` : ''}</p>` : ''}
        ${b.tr ? `<p class="sg-tr"${showTr ? '' : ' hidden'}>${rich(b.tr)}</p>` : ''}
        ${b.notes ? b.notes.map(n => `<p class="sg-note">${rich(n)}</p>`).join('') : ''}
      </section>`).join('')}
    ${(s.art || []).filter(a => a.at >= s.blocks.length).map(drawing).join('')}
    </article>
    <nav class="sg-nav">
      ${prev ? `<a href="#song-${prev.id}"><small>Previous${inList ? ' in my list' : ''}</small>${esc(prev.title)}</a>` : '<span></span>'}
      ${next ? `<a href="#song-${next.id}" class="nx"><small>Next${inList ? ' in my list' : ''}</small>${esc(next.title)}</a>` : inList ? '<a href="#list" class="nx"><small>End of list</small>Back to my list</a>' : '<span></span>'}
    </nav>
    ${credit()}`;
  scrollTo(0, 0);
  {
    const order = inList ? list : null, a = lastShown, here = s.id;
    const dir = a === null || a === here ? 0 : order ? Math.sign(order.indexOf(here) - order.indexOf(a)) : Math.sign(here - a);
    enter(out.querySelector('.sg'), dir * 36); enter(out.querySelector('.sg-nav'), dir * 36);
    lastShown = here;
  }
  $('sg-save').addEventListener('click', e => {
    const k = list.indexOf(s.id);
    if (k >= 0) list.splice(k, 1); else list.push(s.id);
    saveList();
    const on = list.includes(s.id);
    try { navigator.vibrate && navigator.vibrate(on ? 18 : 10); } catch (e) {}
    const b = $('sg-save');
    b.setAttribute('aria-pressed', on);
    b.setAttribute('aria-label', on ? 'In my list (tap to remove)' : 'Add to my list');
  });
  if (anyTr) $('sg-tr').addEventListener('click', e => {
    showTr = !showTr; store.set('tr', showTr);
    e.target.setAttribute('aria-pressed', showTr);
    out.querySelectorAll('.sg-tr').forEach(p => p.hidden = !showTr);
  });
  const setSize = d => { size = Math.min(1.8, Math.max(0.8, Math.round((size + d) * 10) / 10)); store.set('size', size); out.querySelector('.sg').style.setProperty('--fs', size); };
  $('sg-minus').addEventListener('click', () => setSize(-0.1));
  $('sg-plus').addEventListener('click', () => setSize(0.1));
}

const credit = () => book ? `<p class="sb-credit">A lighter <span class="sa">a</span> in the verses is silent in Bengali pronunciation, as in the printed book.</p>
  <p class="sb-credit">Song texts and translations from <i>Śrī Gauḍīya Gīti-guccha</i>, 7th edition (2016), ${esc(book.meta.copyright)}, used under the
  <a href="${esc(book.meta.license_url)}">Creative Commons Attribution-NoDerivatives 4.0</a> license and shown unchanged. The book, with its art and layout, is free to download from
  <a href="${esc(book.meta.download)}">purebhakti.com</a>.</p>` : '';

// ---------- songs for a calendar day ----------
// Appearance and disappearance days: songs by that personality, and songs about them (their name in the part, section or title).
// Festivals: the matching part of the book, or songs whose part, section or title name the festival's subject.
const HONOR = new Set(['sri', 'srila', 'srimad', 'srimati', 'jagad', 'guru', 'tridandisvami', 'nitya', 'lila', 'pravista', 'om', 'visnupada', 'astottara', 'sata', 'lord', 'of', 'the', 'and', 'appearance', 'disappearance', 'festival', 'ki', 'jaya', 'his', 'her']);
const GENERIC = new Set(['gosvami', 'maharaja', 'thakura', 'dasa', 'prabhu', 'prabhupada', 'acarya', 'pandita', 'babaji', 'devi', 'svami', 'bhakti', 'bhaktivedanta', 'kaviraja', 'gosvamini', 'mahasaya', 'sarakara', 'puri', 'bharati', 'tirtha']);
const FESTIVALS = [
  [/gaura purnima/, s => s.part === 'Śrī Gaurāṅga'],
  [/janmastami/, s => s.part === 'Śrī Kṛṣṇa'],
  [/radhastami/, s => s.part === 'Śrī Rādhā'],
  [/nityananda trayodasi/, s => /nityananda|nitai/.test(s.ctx)],
  [/nrsimha/, s => /nrsimha|nrsingha/.test(s.ctx)],
  [/govardhana|annakuta|giriraja/, s => /govardhana|giriraja/.test(s.ctx)],
  [/balarama|baladeva/, s => /balarama/.test(s.ctx)],
  [/tulasi/, s => /tulasi/.test(s.ctx)],
  [/advaita acarya/, s => /advaita/.test(s.ctx)],
  [/srivasa/, s => /srivasa/.test(s.ctx)],
  [/ratha yatra|snana yatra|candana yatra|return journey/, s => /jagannathastakam/.test(s.ctx)],
];
function related(day) {
  return load().then(() => {
    const found = new Map();
    const add = (s, why) => { if (!found.has(s.id)) found.set(s.id, why); };
    for (const e of day.e) {
      if (e.k === 'fast') { book.songs.filter(s => s.part === 'Śrī Ekādaśī').forEach(s => add(s, 'Ekādaśī')); continue; }
      if (!['vais', 'fest', 'xfast'].includes(e.k)) continue;
      const t = e.t.replace(/^Appearance of |^Disappearance of /i, '').split(/ ~ | — | - |:/)[0].trim();
      { const ft = fold(e.t); for (const [re, test] of FESTIVALS) if (re.test(ft)) book.songs.filter(test).forEach(s => add(s, 'for ' + t)); }
      const words = fold(t).split(' ').filter(w => w.length > 2 && !HONOR.has(w));
      const core = words.filter(w => !GENERIC.has(w));
      if (!core.length) continue;
      for (const s of book.songs) {
        const aw = s.auth.split(' '), cw = s.ctx.split(' ');
        if (words.length >= 2 && words.every(w => aw.includes(w))) add(s, 'by ' + t);
        // about them: the whole name in the title or headings, or the person is the subject of the part or section
        else if (e.k === 'vais' && ((words.length >= 2 && words.every(w => cw.includes(w))) || (core.length >= 2 && core.every(w => cw.includes(w))))) add(s, 'about ' + t);
      }
    }
    return [...found].map(([id, why]) => ({ id, title: book.songs[id].title, by: book.songs[id].by[0] || '', why }));
  });
}
// on a song, swipe sideways for the next or previous song (as the Next and Previous buttons at the bottom)
if (window.swipe) window.swipe(views.songs, () => /^#song-/.test(location.hash) ? $('songs-body').querySelector('.sg') : null, k => {
  if (!/^#song-/.test(location.hash)) return false;
  const a = $('songs-body').querySelector(k > 0 ? '.sg-nav a.nx' : '.sg-nav a:not(.nx)');
  if (!a || !/^#song-/.test(a.getAttribute('href'))) return false;
  go(a.getAttribute('href'));
});
window.Songbook = { related, load, go, back, fold, verse: verse, rich, plain };

route();
}
