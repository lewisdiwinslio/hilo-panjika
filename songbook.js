// Songbook tab: Śrī Gauḍīya Gīti-guccha, from data/songs.json (made by scripts/extract-songs.py and scripts/extract-front.py).
// Views: #songs (list and search), #song-N (one song), #list (my kīrtana list), #list-3-17-45 (a shared list),
// #about-N (the book's introduction and "How to Perform Kīrtana"). Anything else shows the calendar.
// window.Songbook.related(day) gives songs for a calendar day (used by the day panel).
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// translations keep the book's italics and bold as <i>/<b>; everything else is escaped
const rich = s => esc(s).replace(/&lt;(\/?)([ib])&gt;/g, '<$1$2>');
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
const pageText = p => p > 0 ? p : 'xxxix';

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
    s.ctx = fold([s.part, s.section, s.group || '', s.title].join(' '));
    s.secw = fold([s.part, s.section, s.group || ''].join(' ')).split(' ');
    s.auth = fold(s.by.join(' '));
  });
  // contents: parts, each with its sections
  d.parts = [];
  for (const s of d.songs) {
    let p = d.parts.at(-1);
    if (!p || p.name !== s.part) d.parts.push(p = { name: s.part, first: s.id, count: 0, sections: [] });
    p.count++;
    const sec = s.section && s.section !== s.part ? s.section : '';
    let q = p.sections.at(-1);
    if (sec && (!q || q.name !== sec)) p.sections.push(q = { name: sec, first: s.id, count: 0 });
    if (sec) q.count++;
  }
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
  const h = location.hash;
  const m = h.match(/^#song-(\d+)$/), shared = h.match(/^#list-([\d-]+)$/), about = h.match(/^#about-(\d+)$/);
  const inSongs = h === '#songs' || h === '#list' || !!(m || shared || about);
  views.cal.hidden = inSongs; views.songs.hidden = !inSongs;
  tabs.forEach(a => a.setAttribute('aria-current', (a.dataset.v === 'songs') === inSongs ? 'page' : 'false'));
  document.title = inSongs ? 'Gīti-guccha · Hilo Vaiṣṇava Calendar' : 'Hilo Vaiṣṇava Calendar';
  if (!inSongs) { wake(false); stopPartWatch(); return; }
  const out = $('songs-body');
  if (!book) {
    out.innerHTML = '<p class="sb-msg">Opening the songbook…</p>';
    try { await load(); } catch (e) { out.innerHTML = '<p class="sb-msg">The songbook couldn\'t load. Connect to the internet once, then it works offline.</p>'; return; }
  }
  stopPartWatch();
  if (m && book.songs[+m[1]]) { showSong(book.songs[+m[1]]); wake(true); return; }
  wake(false);
  if (shared) return showShared(shared[1].split('-').map(Number).filter(i => book.songs[i]));
  if (about && book.front && book.front[+about[1]]) return showAbout(+about[1]);
  mode = h === '#list' ? 'list' : 'all';
  showList();
};
addEventListener('hashchange', route);
addEventListener('popstate', route);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && /^#song-/.test(location.hash)) wake(true); });
tabs.forEach(a => a.addEventListener('click', e => {
  e.preventDefault();
  const target = a.dataset.v === 'songs' ? store.get('lastView', '#songs') : '';
  if (target) { if (location.hash !== target) location.hash = target; else route(); }
  else { history.pushState(null, '', location.pathname); route(); }
  scrollTo(0, 0);
}));

// ---------- song list ----------
let listScroll = 0, partWatch = null;
const stopPartWatch = () => { if (partWatch) { removeEventListener('scroll', partWatch); partWatch = null; } };
function rowHTML(s, extra = '') {
  return `<a class="sb-row" href="#song-${s.id}" data-id="${s.id}">
    <span class="sb-t">${list.includes(s.id) ? '<span class="sb-star" aria-label="In my list">★</span> ' : ''}${esc(s.title)}${s.sub ? ` <span class="sb-sub">${esc(s.sub)}</span>` : ''}</span>
    <span class="sb-f">${esc(s.first)}</span>
    <span class="sb-m">${esc(s.by[0] || '')}${s.by[0] ? ' · ' : ''}p. ${pageText(s.page)}${extra ? ' · ' + extra : ''}</span></a>`;
}
function tools() {
  return `<div class="sb-tools">
    <input id="sb-q" type="search" placeholder="Search titles, first lines, authors, verses" value="${esc(query)}" aria-label="Search the songbook" autocomplete="off">
    <div class="sb-chips">
      <button type="button" id="sb-toc-btn" class="sb-toc-btn" aria-haspopup="dialog"><span class="lbl">Contents</span><span id="sb-cur"></span><span aria-hidden="true" class="car">▾</span></button>
      <button type="button" id="sb-mylist" aria-pressed="${mode === 'list'}">★ My list (${list.length})</button>
    </div>
  </div>`;
}
function bindTools() {
  const qi = $('sb-q');
  qi.addEventListener('input', () => {
    query = qi.value;
    if (mode === 'list' && query) { mode = 'all'; history.replaceState(null, '', '#songs'); }
    const pos = qi.selectionStart; listScroll = 0; showList(); const n = $('sb-q'); n.focus(); n.setSelectionRange(pos, pos);
  });
  $('sb-toc-btn').addEventListener('click', openToc);
  $('sb-mylist').addEventListener('click', () => { query = ''; location.hash = mode === 'list' ? '#songs' : '#list'; });
}
function showList() {
  store.set('lastView', mode === 'list' ? '#list' : '#songs');
  views.songs.classList.remove('reading');
  stopPartWatch();
  const out = $('songs-body');
  if (mode === 'list') return showMyList();
  const q = fold(query), qJ = q.replace(/ /g, '');
  let html = '', hits = 0;
  if (q) {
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
  } else {
    hits = book.songs.length;
    html = `<div class="sb-abouts"><a class="sb-about" href="#about-0">About the book · pronunciation guide</a><a class="sb-about" href="#about-1">How to perform kīrtana</a></div>`;
    book.parts.forEach((p, i) => {
      html += `<h3 class="sb-part" id="sb-part-${i}" data-part="${i}">${esc(p.name)} <span>${p.count}</span></h3>`;
      let sec = '';
      for (let id = p.first; id < p.first + p.count; id++) {
        const s = book.songs[id];
        const sn = s.section && s.section !== s.part ? s.section : '';
        if (sn && sn !== sec) { sec = sn; html += `<h4 class="sb-sec" id="sb-sec-${id}">${esc(sn)}</h4>`; }
        html += rowHTML(s);
      }
    });
  }
  out.innerHTML = tools() + html + `<p class="sb-count">${hits} of ${book.songs.length}</p>` + credit();
  bindTools();
  out.querySelectorAll('.sb-row').forEach(a => a.addEventListener('click', () => { listScroll = scrollY; fromList = false; }));
  // the Contents button names the part you're scrolling through
  const cur = $('sb-cur');
  const heads = [...out.querySelectorAll('.sb-part[data-part]')];
  const update = () => {
    let name = '';
    for (const h of heads) { if (h.getBoundingClientRect().top < 150) name = book.parts[h.dataset.part].name; else break; }
    cur.textContent = name ? ': ' + name : '';
  };
  if (heads.length) { partWatch = update; addEventListener('scroll', update, { passive: true }); }
  requestAnimationFrame(() => { scrollTo(0, listScroll); update(); });
}

// ---------- contents sheet ----------
const toc = $('sb-toc');
function openToc() {
  const parts = book.parts.map((p, i) => `<details class="toc-p"><summary><span>${esc(p.name)}</span><span class="c">${p.count}</span></summary>
      <a href="#songs" data-go="sb-part-${i}">All of ${esc(p.name)}</a>
      ${p.sections.map(s => `<a href="#songs" data-go="sb-sec-${s.first}">${esc(s.name)} <span class="c">${s.count}</span></a>`).join('')}
    </details>`).join('');
  toc.innerHTML = `<div class="toc-in"><header><h2>Contents</h2><button type="button" class="x" id="toc-close" aria-label="Close">×</button></header>
    <a class="toc-a" href="#about-0" data-about>About the book · pronunciation guide</a>
    <a class="toc-a" href="#about-1" data-about>How to perform kīrtana</a>
    <a class="toc-a" href="#list" data-about>★ My kīrtana list (${list.length})</a>
    <h3>Parts of the book</h3><p class="toc-hint">Tap a part to see its sections.</p>${parts}</div>`;
  toc.showModal(); document.documentElement.classList.add('locked');
  $('toc-close').addEventListener('click', () => toc.close());
  toc.querySelectorAll('[data-go]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault(); toc.close(); query = '';
    const go = () => { const el = $(a.dataset.go); if (el) el.scrollIntoView({ block: 'start' }); };
    if (location.hash !== '#songs' || mode !== 'all') { mode = 'all'; listScroll = 0; history.pushState(null, '', '#songs'); showList(); }
    else if ($('sb-q').value) { listScroll = 0; showList(); }
    requestAnimationFrame(() => requestAnimationFrame(go));
  }));
  toc.querySelectorAll('[data-about]').forEach(a => a.addEventListener('click', () => toc.close()));
}
toc.addEventListener('click', e => { if (e.target === toc) toc.close(); });
toc.addEventListener('close', () => document.documentElement.classList.remove('locked'));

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
      : '<p class="sb-msg">Your list is empty. Open a song and tap ☆ Add to list. Songs stay in the order you add them, and you can move them up or down here. Next and Previous on a song then follow your list.</p>'}` + credit();
  bindTools();
  const redraw = () => { saveList(); showMyList(); };
  out.querySelectorAll('[data-up]').forEach(b => b.addEventListener('click', () => { const k = +b.dataset.up; [list[k - 1], list[k]] = [list[k], list[k - 1]]; redraw(); }));
  out.querySelectorAll('[data-down]').forEach(b => b.addEventListener('click', () => { const k = +b.dataset.down; [list[k + 1], list[k]] = [list[k], list[k + 1]]; redraw(); }));
  out.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () => { list.splice(+b.dataset.rm, 1); redraw(); }));
  out.querySelectorAll('.ml-t').forEach(a => a.addEventListener('click', () => { fromList = true; }));
  if (!list.length) return;
  $('ml-start').addEventListener('click', () => { fromList = true; location.hash = '#song-' + list[0]; });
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
function showAbout(i) {
  views.songs.classList.add('reading');
  store.set('lastView', '#about-' + i);
  const f = book.front[i];
  $('songs-body').innerHTML = `<div class="sg-bar"><a class="sg-back" href="#songs">‹ Songs</a></div>
    <article class="sg ab" style="--fs:${size}"><p class="sg-where">From the front of the book</p><h2>${esc(f.title)}</h2>
    ${f.blocks.map(b => b.h ? `<h3>${rich(b.h)}</h3>` : b.p ? `<p>${rich(b.p)}</p>` : b.cite ? `<p class="ab-cite">— ${rich(b.cite)}</p>`
      : b.sign ? `<p class="ab-sign">${b.sign.map(rich).join('<br>')}</p>` : b.sep ? '<hr>' : '').join('')}
    </article>
    <nav class="sg-nav">${book.front[i - 1] ? `<a href="#about-${i - 1}"><small>Previous</small>${esc(book.front[i - 1].title)}</a>` : '<a href="#songs"><small>Back to</small>All songs</a>'}
      ${book.front[i + 1] ? `<a class="nx" href="#about-${i + 1}"><small>Next</small>${esc(book.front[i + 1].title)}</a>` : `<a class="nx" href="#songs"><small>Next</small>All songs</a>`}</nav>` + credit();
  scrollTo(0, 0);
}

// ---------- one song ----------
function showSong(s) {
  store.set('lastView', '#song-' + s.id);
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
      <button type="button" id="sg-save" aria-pressed="${pos >= 0}">${pos >= 0 ? '★ In list' : '☆ Add to list'}</button>
      ${anyTr ? `<button type="button" id="sg-tr" aria-pressed="${showTr}">English</button>` : ''}
      <button type="button" id="sg-minus" aria-label="Smaller text">A−</button>
      <button type="button" id="sg-plus" aria-label="Larger text">A+</button>
    </div>
    ${inList ? `<p class="sg-inlist">Song ${pos + 1} of ${list.length} in my list</p>` : ''}
    <article class="sg" style="--fs:${size}">
      <p class="sg-where">${esc(s.part)}${s.section ? ' › ' + esc(s.section) : ''}${s.group ? ' › ' + esc(s.group.replace(/^\(|\)$/g, '')) : ''} · page ${pageText(s.page)}</p>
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
      ${prev ? `<a href="#song-${prev.id}"><small>Previous${inList ? ' in my list' : ''}</small>${esc(prev.title)}</a>` : '<span></span>'}
      ${next ? `<a href="#song-${next.id}" class="nx"><small>Next${inList ? ' in my list' : ''}</small>${esc(next.title)}</a>` : inList ? '<a href="#list" class="nx"><small>End of list</small>Back to my list</a>' : '<span></span>'}
    </nav>
    ${credit()}`;
  scrollTo(0, 0);
  $('sg-save').addEventListener('click', e => {
    const k = list.indexOf(s.id);
    if (k >= 0) list.splice(k, 1); else list.push(s.id);
    saveList();
    const on = list.includes(s.id);
    e.target.setAttribute('aria-pressed', on);
    e.target.textContent = on ? '★ In list' : '☆ Add to list';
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
window.Songbook = { related };

route();
}
