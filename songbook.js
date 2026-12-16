// Songbook tab: Śrī Gauḍīya Gīti-guccha, from data/songs.json (made by scripts/extract-songs.py).
// Views: #songs (list and search), #song-N (one song). Anything else shows the calendar.
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// translations keep the book's italics as <i>…</i>; everything else is escaped
const rich = s => esc(s).replace(/&lt;(\/?)([ib])&gt;/g, '<$1$2>');
// verses mark the silent a (printed grey in the book) as _a
const verse = s => esc(s).replace(/_a/g, '<span class="sa">a</span>');
const plain = s => String(s).replace(/_a/g, 'a');
const store = {
  get(k, d) { try { const v = localStorage.getItem('gg-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('gg-' + k, JSON.stringify(v)); } catch (e) {} },
};
// search ignores diacritics and the book's special letters
const fold = s => plain(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/ĵ/g, 'j').replace(/ŵ/g, 'w').replace(/[’'‘“”]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

let book = null, loading = null;
let saved = new Set(store.get('saved', []));
let size = store.get('size', 1), showTr = store.get('tr', true), onlySaved = false, query = '';

const load = () => loading || (loading = fetch('data/songs.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
  book = d;
  d.songs.forEach((s, i) => {
    s.id = i;
    s.first = plain((s.blocks.find(b => b.v) || { v: [''] }).v[0].replace(/^\t/, ''));
    s.key = fold([s.title, s.sub, s.by.join(' '), s.group || '', s.first].join(' '));
    s.all = fold(s.blocks.map(b => (b.v || []).join(' ')).join(' '));
    s.keyJ = s.key.replace(/ /g, ''); s.allJ = s.all.replace(/ /g, '');
  });
  return d;
}).catch(e => { loading = null; throw e; }));

// ---------- views ----------
const views = { cal: $('view-cal'), songs: $('view-songs') };
const tabs = document.querySelectorAll('.tabbar a');
let lock = null;
const wake = async on => {
  try {
    if (on && !lock && 'wakeLock' in navigator && document.visibilityState === 'visible') { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
    if (!on && lock) { await lock.release(); lock = null; }
  } catch (e) { lock = null; }
};
const route = async () => {
  const h = location.hash, m = h.match(/^#song-(\d+)$/);
  const inSongs = h === '#songs' || !!m;
  views.cal.hidden = inSongs; views.songs.hidden = !inSongs;
  tabs.forEach(a => a.setAttribute('aria-current', (a.dataset.v === 'songs') === inSongs ? 'page' : 'false'));
  document.title = inSongs ? 'Gīti-guccha · Hilo Vaiṣṇava Calendar' : 'Hilo Vaiṣṇava Calendar';
  if (!inSongs) { wake(false); return; }
  const out = $('songs-body');
  if (!book) {
    out.innerHTML = '<p class="sb-msg">Opening the songbook…</p>';
    try { await load(); } catch (e) { out.innerHTML = '<p class="sb-msg">The songbook couldn\'t load. Connect to the internet once, then it works offline.</p>'; return; }
  }
  if (m && book.songs[+m[1]]) { showSong(book.songs[+m[1]]); wake(true); }
  else { showList(); wake(false); }
};
addEventListener('hashchange', route);
addEventListener('popstate', route);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && /^#song-/.test(location.hash)) wake(true); });
tabs.forEach(a => a.addEventListener('click', e => {
  e.preventDefault();
  const target = a.dataset.v === 'songs' ? (store.get('lastView', '#songs')) : '';
  if (target) { if (location.hash !== target) location.hash = target; else route(); }
  else { history.pushState(null, '', location.pathname); route(); }
  scrollTo(0, 0);
}));

// ---------- list ----------
let listScroll = 0;
function showList() {
  store.set('lastView', '#songs');
  views.songs.classList.remove('reading');
  const out = $('songs-body');
  const q = fold(query);
  const parts = [];
  let hits = 0;
  for (const s of book.songs) {
    if (onlySaved && !saved.has(s.id)) continue;
    let where = '';
    if (q) {
      const qJ = q.replace(/ /g, '');
      if (!q.split(' ').every(w => s.key.includes(w) || s.keyJ.includes(w)) && !s.keyJ.includes(qJ)) {
        if (qJ.length < 3 || !(s.all.includes(q) || s.allJ.includes(qJ))) continue;
        const b = s.blocks.find(b => { const t = fold((b.v || []).join(' ')); return t.includes(q) || t.replace(/ /g, '').includes(qJ); });
        where = b && b.n ? `found in verse ${b.n}` : 'found in the text';
      }
    }
    hits++;
    // while searching: title and first-line matches first, then matches inside the verses
    const group = q ? (where ? 'Found in the verses' : 'Titles, first lines and authors') : s.part;
    let p = q ? parts.find(x => x.name === group) : parts.at(-1);
    if (!p || p.name !== group) { p = { name: group, rows: [] }; if (q && where) parts.push(p); else if (q) parts.unshift(p); else parts.push(p); }
    p.rows.push(`<a class="sb-row" href="#song-${s.id}">
      <span class="sb-t">${saved.has(s.id) ? '<span class="sb-star" aria-label="Saved">★</span> ' : ''}${esc(s.title)}${s.sub ? ` <span class="sb-sub">${esc(s.sub)}</span>` : ''}</span>
      <span class="sb-f">${esc(s.first)}</span>
      <span class="sb-m">${esc(s.by[0] || '')}${s.by[0] ? ' · ' : ''}p. ${s.page > 0 ? s.page : 'xxxix'}${where ? ' · ' + where : ''}</span></a>`);
  }
  const jump = !q && !onlySaved ? `<nav class="sb-parts scroll" aria-label="Parts">${parts.map((p, i) => `<a href="#songs" data-part="${i}">${esc(p.name)}</a>`).join('')}</nav>` : '';
  out.innerHTML = `
    <div class="sb-tools">
      <input id="sb-q" type="search" placeholder="Search titles, first lines, authors, verses" value="${esc(query)}" aria-label="Search the songbook" autocomplete="off">
      <div class="sb-chips">
        <button type="button" id="sb-all" aria-pressed="${!onlySaved}">All songs</button>
        <button type="button" id="sb-saved" aria-pressed="${onlySaved}">★ Saved (${saved.size})</button>
      </div>
    </div>
    ${jump}
    ${parts.length ? parts.map((p, i) => `<h3 class="sb-part" id="sb-part-${i}">${esc(p.name)} <span>${p.rows.length}</span></h3>${p.rows.join('')}`).join('')
      : `<p class="sb-msg">${onlySaved ? 'No saved songs yet. Open a song and tap ☆ Save to keep it here, for example for tonight\'s kīrtana.' : 'No songs match that search.'}</p>`}
    <p class="sb-count">${hits} of ${book.songs.length}</p>
    ${credit()}`;
  const qi = $('sb-q');
  qi.addEventListener('input', () => { query = qi.value; const pos = qi.selectionStart; showList(); const n = $('sb-q'); n.focus(); n.setSelectionRange(pos, pos); });
  $('sb-all').addEventListener('click', () => { onlySaved = false; showList(); });
  $('sb-saved').addEventListener('click', () => { onlySaved = true; showList(); });
  out.querySelectorAll('[data-part]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); $('sb-part-' + a.dataset.part).scrollIntoView({ block: 'start' }); }));
  out.querySelectorAll('.sb-row').forEach(a => a.addEventListener('click', () => { listScroll = scrollY; }));
  requestAnimationFrame(() => scrollTo(0, listScroll));
}

// ---------- one song ----------
function showSong(s) {
  store.set('lastView', '#song-' + s.id);
  views.songs.classList.add('reading');
  const out = $('songs-body');
  const prev = book.songs[s.id - 1], next = book.songs[s.id + 1];
  const anyTr = s.blocks.some(b => b.tr);
  out.innerHTML = `
    <div class="sg-bar">
      <a class="sg-back" href="#songs" aria-label="Back to all songs">‹ Songs</a>
      <span class="sg-sp"></span>
      <button type="button" id="sg-save" aria-pressed="${saved.has(s.id)}">${saved.has(s.id) ? '★ Saved' : '☆ Save'}</button>
      ${anyTr ? `<button type="button" id="sg-tr" aria-pressed="${showTr}">English</button>` : ''}
      <button type="button" id="sg-minus" aria-label="Smaller text">A−</button>
      <button type="button" id="sg-plus" aria-label="Larger text">A+</button>
    </div>
    <article class="sg" style="--fs:${size}">
      <p class="sg-where">${esc(s.part)}${s.section ? ' › ' + esc(s.section) : ''}${s.group ? ' › ' + esc(s.group.replace(/^\(|\)$/g, '')) : ''} · page ${s.page > 0 ? s.page : 'xxxix'}</p>
      <h2>${esc(s.title)}</h2>
      ${s.sub ? `<p class="sg-subt">${esc(s.sub)}</p>` : ''}
      ${s.by.map(b => `<p class="sg-by">${esc(b)}</p>`).join('')}
      ${s.blocks.map(b => `<section class="sg-b">
        ${b.v ? `<div class="sg-v">${b.v.map((l, i) => `<div${l.startsWith('\t') ? ' class="in"' : ''}>${verse(l.replace(/^\t/, ''))}${b.n && i === b.v.length - 1 ? ` <span class="sg-n">(${esc(b.n)})</span>` : ''}</div>`).join('')}</div>` : ''}
        ${b.src ? `<p class="sg-src">${rich(b.src)}</p>` : ''}
        ${b.tr ? `<p class="sg-tr"${showTr ? '' : ' hidden'}>${rich(b.tr)}</p>` : ''}
        ${b.notes ? b.notes.map(n => `<p class="sg-note">${rich(n)}</p>`).join('') : ''}
      </section>`).join('')}
    </article>
    <nav class="sg-nav">
      ${prev ? `<a href="#song-${prev.id}"><small>Previous</small>${esc(prev.title)}</a>` : '<span></span>'}
      ${next ? `<a href="#song-${next.id}" class="nx"><small>Next</small>${esc(next.title)}</a>` : '<span></span>'}
    </nav>
    ${credit()}`;
  scrollTo(0, 0);
  $('sg-save').addEventListener('click', e => {
    saved.has(s.id) ? saved.delete(s.id) : saved.add(s.id);
    store.set('saved', [...saved]);
    e.target.setAttribute('aria-pressed', saved.has(s.id));
    e.target.textContent = saved.has(s.id) ? '★ Saved' : '☆ Save';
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

const credit = () => book ? `<p class="sb-credit">A lighter <span class="sa">a</span> in the verses is silent in Bengali pronunciation, as in the printed book.</p><p class="sb-credit">Song texts and translations from <i>Śrī Gauḍīya Gīti-guccha</i>, 7th edition (2016), ${esc(book.meta.copyright)}, used under the
  <a href="${esc(book.meta.license_url)}">Creative Commons Attribution-NoDerivatives 4.0</a> license and shown unchanged. The book, with its art and layout, is free to download from
  <a href="${esc(book.meta.download)}">purebhakti.com</a>.</p>` : '';

route();
}
