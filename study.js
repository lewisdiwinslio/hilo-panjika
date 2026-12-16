// Study tab: look up a verse by its reference and search across the library and the songbook.
// The library is Śrīla Prabhupāda's books in their original editions (data/study/*.json, made from the Vedabase
// Original ePubs by scripts/build-books.py): Bhagavad-gītā As It Is, Śrīmad-Bhāgavatam (Cantos 1–10, one file per
// canto) and Śrī Caitanya-caritāmṛta (one file per līlā). data/study/index.json holds every verse's roman text and
// translation for searching, and which purports cite which verse; data/study/files.json lists the files.
// Views: #study (search, books, offline) · #v-sb (a book) · #v-sb-1 (a canto) · #v-sb-1.2 (a chapter) ·
// #v-sb-1.2.6 (a verse) · #v-cc-adi-1.7 (a verse of a līlā). A reference to a book that isn't in the library
// (#v-bs-5.1) shows where to read it and what cites it. songbook.js routes here (window.Study.route) and links its
// source references here (window.Study.refOf).
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// the books' text keeps only <i>, <b> and <br> (scripts/build-books.py escapes everything else)
const rich = s => String(s);
const store = {
  get(k, d) { try { const v = localStorage.getItem('gg-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('gg-' + k, JSON.stringify(v)); } catch (e) {} },
};
const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(.22,.61,.36,1)';
const enter = (el, dx = 0) => { if (el && !RM()) el.animate([{ opacity: 0, transform: dx ? `translateX(${dx}px)` : 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: EASE }); };
const SB = () => window.Songbook;
const fold = s => String(s).replace(/_a/g, 'a').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[’'‘“”]/g, '').replace(/[^a-z0-9ऀ-৿ ]+/g, ' ').replace(/\s+/g, ' ').trim();
// Sanskrit and Bengali in roman letters: ignore spaces, hyphens and the spellings that vary (krishna / kṛṣṇa, saṅga / saṁga, v / b)
const skey = s => fold(s).replace(/[^a-z]/g, '').replace(/sh/g, 's').replace(/ri/g, 'r').replace(/ch/g, 'c')
  .replace(/[wb]/g, 'v').replace(/m/g, 'n').replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/oo/g, 'u');
const plainText = h => String(h).replace(/<br>/g, ' ').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const LOTUS = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 40 40" style="flex:none"><g fill="none" stroke="var(--gold)" stroke-width="1.8" stroke-linejoin="round">' +
  [0, 45, 90, 135, 180, 225, 270, 315].map(r => `<path d="M20 3.5C23.6 8.5 23.6 14.5 20 19C16.4 14.5 16.4 8.5 20 3.5Z" transform="rotate(${r} 20 20)"/>`).join('') +
  '</g><circle cx="20" cy="20" r="2.6" fill="var(--gold)"/></svg>';

// ---------- books and references ----------
const BOOKS = {
  bg: { n: 'Bhagavad-gītā As It Is', short: 'Bhagavad-gītā', a: 'BG', parts: 2, re: /\b(bg|gita|bhagavad gita|bhagavadgita|gitopanisad)\b/ },
  // Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja's edition, with the Sārārtha-varṣiṇī (references to "BG" open As It Is)
  gbg: { n: 'Śrīmad Bhagavad-gītā', short: 'Bhagavad-gītā (Sārārtha-varṣiṇī)', a: 'Gītā SV', parts: 2, re: /\b(gbg|sarartha varsini)\b/ },
  sb: { n: 'Śrīmad-Bhāgavatam', short: 'Śrīmad-Bhāgavatam', a: 'SB', parts: 3, re: /\b(sb|bhag|bhagavatam|srimad bhagavatam|srimad bhagavata|bhagavata purana)\b/ },
  cc: { n: 'Śrī Caitanya-caritāmṛta', short: 'Caitanya-caritāmṛta', a: 'CC', parts: 2, re: /\b(cc|caitanya caritamrta|chaitanya charitamrita|caitanya cartamrta)\b/ },
  iso: { n: 'Śrī Īśopaniṣad', short: 'Īśopaniṣad', a: 'Īśo', parts: 1, re: /\b(iso|isopanisad|isopanishad)\b/ },
  noi: { n: 'Śrī Upadeśāmṛta', short: 'Upadeśāmṛta', a: 'Upadeśāmṛta', parts: 1, re: /\b(noi|upadesamrta|upadeshamrita|nectar of instruction)\b/ },
  bs: { n: 'Śrī Brahma-saṁhitā', short: 'Brahma-saṁhitā', a: 'Bs', parts: 2, re: /\b(bs|brahma samhita)\b/ },
};
const LILA = ['adi', 'madhya', 'antya'];
const LILA_NAME = { adi: 'Ādi-līlā', madhya: 'Madhya-līlā', antya: 'Antya-līlā' };
// strict: the whole text is a reference (the search box); otherwise find one inside a citation
function parseRef(text, strict) {
  // like fold, but keeping the dots, colons and dashes between numbers
  const f = String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[–—]/g, '-')
    .replace(/[^a-z0-9.:\- ]+/g, ' ').replace(/([a-z])[.\-]+(?=[a-z\s]|$)/g, '$1 ').replace(/\blila\b/g, ' ').replace(/\s+/g, ' ').trim();
  let b = ['gbg', ...Object.keys(BOOKS)].find(k => BOOKS[k].re.test(f));
  const nums = [...f.matchAll(/(\d+)(?:\s*[.:]\s*(\d+))?(?:\s*[.:]\s*(\d+))?(?:\s*-\s*(\d+))?/g)];
  if (!nums.length) return null;
  const m = nums[nums.length - 1];
  let n = [m[1], m[2], m[3]].filter(Boolean).map(Number), to = m[4] ? +m[4] : 0;
  if (!b) { if (!strict || n.length !== 2) return null; b = 'bg'; }
  if (strict) {   // nothing but the book, līlā and numbers
    const rest = f.replace(BOOKS[b].re, ' ').replace(/\b(adi|madhya|antya)\b/, ' ').replace(m[0], ' ').replace(/\b(text|texts|verse|ch|chapter)\b/g, ' ').trim();
    if (rest) return null;
  }
  let lila = '';
  if (b === 'cc') {
    lila = (f.match(/\b(adi|madhya|antya)\b/) || [])[1] || '';
    if (!lila && n.length === 3 && n[0] <= 3) { lila = LILA[n[0] - 1]; n = n.slice(1); }
    if (!lila || n.length !== 2) return null;
  } else if (n.length !== BOOKS[b].parts) {
    if (b === 'bs' && n.length === 1) n = [5, n[0]];        // the Brahma-saṁhitā we have is its fifth chapter
    else return null;
  }
  if (to && to <= n[n.length - 1]) to = 0;
  return mkRef(b, lila, n, to);
}
const mkRef = (b, lila, n, to = 0) => ({ b, lila, n, to, key: `${b}-${lila ? lila + '-' : ''}${n.join('.')}` });
// "sb-1.2.6", "cc-adi-1.7", "bg-2" (a chapter), "sb" (the book): any depth
const keyRef = k => {
  const m = k.match(/^([a-z]+)(?:-(adi|madhya|antya))?(?:-([\d.]+))?$/);
  if (!m || !BOOKS[m[1]] || (m[2] && m[1] !== 'cc')) return null;
  return { b: m[1], lila: m[2] || '', n: m[3] ? m[3].split('.').map(Number) : [], to: 0, key: k };
};
const refName = r => `${BOOKS[r.b].short} ${r.lila ? LILA_NAME[r.lila] + ' ' : ''}${r.n.join('.')}${r.to ? '–' + r.to : ''}`;
const refShort = r => `${BOOKS[r.b].a} ${r.lila ? LILA_NAME[r.lila].replace('-līlā', '') + ' ' : ''}${r.n.join('.')}${r.to ? '–' + r.to : ''}`;
// the original edition online (vedabase.cc), the same addresses as vedabase.io
const online = r => `https://vedabase.cc/en/library/${r.b}/${r.lila ? r.lila + '/' : ''}${r.n.slice(0, -1).map(x => x + '/').join('')}${r.n[r.n.length - 1]}${r.to ? '-' + r.to : ''}/`;
// which file of the library holds this reference, and the verse numbers inside that file
function fileOf(r) {
  if (r.b === 'bg' || r.b === 'gbg') return { id: r.b, n: r.n };
  if (r.b === 'sb' && r.n.length && r.n[0] <= 10) return { id: 'sb-' + r.n[0], n: r.n };
  if (r.b === 'cc' && r.lila) return { id: 'cc-' + r.lila, n: r.n };
  return null;
}

// ---------- the library's files ----------
const OFFLINE = 'panjika-study';
let list = null;           // data/study/files.json
const books = {};          // file id → loaded file
const loading = {};
const urlOf = f => `data/study/${f.id}.json?v=${f.v}`;
async function getList() {
  if (list) return list;
  try {
    const r = await fetch('data/study/files.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    list = await r.json();
    try { (await caches.open(OFFLINE)).put('data/study/files.json', new Response(JSON.stringify(list))); } catch (e) {}
  } catch (e) {
    const m = await caches.open(OFFLINE).then(c => c.match('data/study/files.json')).catch(() => null);
    if (!m) throw e;
    list = await m.json();
  }
  return list;
}
const fileMeta = id => list && list.files.find(f => f.id === id);
async function isSaved(f) { try { return !!(await (await caches.open(OFFLINE)).match(urlOf(f))); } catch (e) { return false; } }
// keep: also save it for offline use (the search index is always kept once fetched)
async function fetchJSON(f, keep) {
  const u = urlOf(f);
  const c = await caches.open(OFFLINE).catch(() => null);
  const hit = c && await c.match(u);
  if (hit) return hit.json();
  const r = await fetch(u);
  if (!r.ok) throw new Error(r.status);
  if (keep && c) {
    await c.put(u, r.clone()).catch(() => {});
    for (const k of await c.keys()) if (k.url.includes(`/data/study/${f.id}.json`) && !k.url.endsWith(u)) c.delete(k);
  }
  return r.json();
}
function loadFile(id) {
  return loading[id] || (loading[id] = getList().then(() => {
    const f = fileMeta(id);
    if (!f) throw new Error('no file ' + id);
    return fetchJSON(f, false);
  }).then(d => {
    const lila = d.book === 'cc' ? id.slice(3) : '';
    d.verses.forEach((v, i) => { v.i = i; v.ref = mkRef(d.book, lila, v.n, v.to || 0); v.file = id; });
    books[id] = d;
    return d;
  }).catch(e => { delete loading[id]; throw e; }));
}
let index = null, indexing = null, citedBy = null, cites = null;
function loadIndex() {
  return indexing || (indexing = getList().then(l => fetchJSON(l.index, true)).then(d => {
    const fs = d.files;
    d.v = d.v.map(([fi, n, to, rom, tr]) => {
      const f = fs[fi], lila = f.book === 'cc' ? f.id.slice(3) : '';
      return { ref: mkRef(f.book, lila, n.split('.').map(Number), to), file: f.id, rom, tr, rk: skey(rom), tf: ' ' + fold(tr) + ' ' };
    });
    d.byKey = {};
    for (const v of d.v) d.byKey[v.ref.key] = v;
    citedBy = d.cites;
    cites = {};
    for (const [t, srcs] of Object.entries(citedBy)) for (const s of srcs) (cites[s] = cites[s] || []).push(t);
    index = d;
    return d;
  }).catch(e => { indexing = null; throw e; }));
}
// the verse a reference names in a loaded file (a grouped verse such as SB 1.2.28–29 answers to either number)
function findIn(d, n) {
  const k = n.length - 1;
  return d.verses.find(v => v.n.length === n.length && v.n.slice(0, k).every((x, i) => x === n[i]) && v.n[k] <= n[k] && n[k] <= (v.to || v.n[k])) || null;
}
// in the index (no file needed): the verse's key, for a reference that may name the second verse of a group
function indexKey(r) {
  if (!index) return r.key;
  if (index.byKey[r.key]) return r.key;
  const k = r.n.length - 1;
  const hit = index.v.find(v => v.ref.b === r.b && v.ref.lila === r.lila && v.ref.n.length === r.n.length &&
    v.ref.n.slice(0, k).every((x, i) => x === r.n[i]) && v.ref.n[k] <= r.n[k] && r.n[k] <= (v.ref.to || v.ref.n[k]));
  return hit ? hit.ref.key : r.key;
}

// ---------- songbook citations ----------
let songCites = null;      // reference key → [{ id, title, src }]
async function songCitations() {
  if (songCites) return songCites;
  const book = await SB().load();
  songCites = {};
  for (const s of book.songs) for (const b of s.blocks) {
    if (!b.src) continue;
    const r = parseRef(b.src.replace(/<[^>]+>/g, ''), false);
    if (r) (songCites[r.key] = songCites[r.key] || []).push({ id: s.id, title: s.title, src: b.src });
  }
  return songCites;
}

// ---------- search ----------
let passages = null;   // songbook verses and translations
async function songPassages() {
  if (passages) return passages;
  const book = await SB().load();
  passages = [];
  for (const s of book.songs) s.blocks.forEach((b, k) => {
    if (!b.v && !b.tr) return;
    const lines = (b.v || []).map(l => SB().plain(l.replace(/^\t/, '')));
    passages.push({ s, k, lines, key: skey(lines.join(' ')), lkeys: lines.map(skey), tr: b.tr || '', tf: b.tr ? ' ' + fold(b.tr.replace(/<[^>]+>/g, '')) + ' ' : '' });
  });
  return passages;
}
const words = q => fold(q).split(' ').filter(w => w.length > 1 || /\d/.test(w));
const hasAll = (tf, ws) => ws.every(w => tf.includes(' ' + w));
// a sentence that holds the words, for showing under a result
function snippet(t, ws, max = 180) {
  t = plainText(t);
  const sents = t.match(/[^.!?;]+[.!?;]*/g) || [t];
  const best = sents.find(x => hasAll(' ' + fold(x) + ' ', ws)) || sents.find(x => ws.some(w => fold(x).includes(w))) || sents[0];
  const c = best.trim();
  return c.length > max ? c.slice(0, max - 2).replace(/\s+\S*$/, '') + ' …' : c;
}
async function search(q) {
  const out = { bg: [], gbg: [], sb: [], cc: [], purports: [], songs: [] };
  const k = skey(q), ws = words(q), phrase = ' ' + fold(q);
  if (k.length < 3 && ws.join('').length < 3) return out;
  try { await loadIndex(); } catch (e) { out.offline = true; }
  if (index) for (const v of index.v) {
    const inR = k.length >= 4 && v.rk.includes(k), inT = ws.length && hasAll(v.tf, ws);
    if (!inR && !inT) continue;
    out[v.ref.b].push({ v, text: inT ? snippet(v.tr, ws) : v.rom, sanskrit: !inT, rank: inT && v.tf.includes(phrase) ? 0 : 1 });
  }
  for (const b of ['bg', 'gbg', 'sb', 'cc']) out[b].sort((x, y) => x.rank - y.rank);
  // purports: in the books on this phone (saved, or opened today)
  if (ws.length) for (const id of Object.keys(books)) for (const v of books[id].verses) {
    const ps = v.p || (v.c ? v.c.flatMap(c => c.p.map(x => typeof x === 'string' ? x : x.q || x.qt)) : null);
    if (!ps) continue;
    const i = ps.findIndex(p => hasAll(' ' + fold(plainText(p)) + ' ', ws));
    if (i >= 0) out.purports.push({ v, text: snippet(ps[i], ws) });
  }
  for (const p of await songPassages()) {
    const inV = k.length >= 4 && p.key.includes(k);
    const inTr = ws.length && hasAll(p.tf, ws);
    if (!inV && !inTr) continue;
    const li = inV ? Math.max(0, p.lkeys.findIndex(l => l.includes(k.slice(0, 12)))) : -1;
    out.songs.push({ p, text: inV ? p.lines[li] : snippet(p.tr, ws), verse: inV });
  }
  const seen = new Set();
  out.songs = out.songs.filter(r => !seen.has(r.p.s.id) && seen.add(r.p.s.id));
  return out;
}

// ---------- pages ----------
const body = () => $('study-body');
let query = store.get('st-q', ''), qTimer = 0, showAll = '';
const remember = h => store.set('studyView', h);
const bar = (back, label, extra = '') => `<div class="sg-bar"><a class="sg-back" href="${back}">‹ ${esc(label)}</a><span class="sg-sp"></span>${extra}</div>`;
const vhref = r => `#v-${r.key}`;
const verseRow = (r, text, cls = '') => `<a class="sb-row" href="${vhref(r)}"><span class="sb-t">${esc(refShort(r))}</span><span class="sb-f${cls}">${esc(text)}</span></a>`;
function songRow(r) {
  const s = r.p.s;
  return `<a class="sb-row" href="#song-${s.id}"><span class="sb-t">${esc(s.title)}</span><span class="sb-f${r.verse ? '' : ' st-tr'}">${esc(r.text)}</span><span class="sb-m">Gīti-guccha · ${esc(s.by[0] || s.part)} · p. ${s.page}</span></a>`;
}

async function showHome() {
  remember('#study');
  const out = body();
  if (!$('st-tools')) {
    out.innerHTML = `<div class="sb-tools" id="st-tools">
      <input id="st-q" type="search" enterkeyhint="search" placeholder="A verse (SB 1.2.6) or words to search" aria-label="Look up a verse or search" autocomplete="off" autocapitalize="off" spellcheck="false">
    </div><div id="st-res"></div>`;
    const qi = $('st-q');
    qi.value = query;
    qi.addEventListener('input', () => {
      query = qi.value; store.set('st-q', query); showAll = '';
      clearTimeout(qTimer); qTimer = setTimeout(() => results(true), 200);
    });
    qi.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      const r = parseRef(qi.value, true);
      if (r) { e.preventDefault(); qi.blur(); SB().go(vhref(r)); }
    });
  }
  await results(false);
}

let searchRun = 0;
async function results(typing) {
  const res = $('st-res'); if (!res) return;
  $('view-study').classList.toggle('compact', !!query.trim());
  const q = query.trim(), run = ++searchRun;
  if (!q) { res.innerHTML = await homeHTML(); return; }
  const r = parseRef(q, true);
  let html = '';
  if (r) {
    html += `<h3 class="sb-part">Verse</h3><a class="sb-row" href="${vhref(r)}"><span class="sb-t">${esc(refName(r))}</span><span class="sb-m">${fileOf(r) ? 'Open the verse' : 'Where to read it, and what cites it'}</span></a>`;
    res.innerHTML = html;
    return;
  }
  if (!index && !typing) res.innerHTML = '<p class="sb-msg">Searching…</p>';
  const found = await search(q);
  if (run !== searchRun) return;     // a newer search started
  const cap = (arr, id, row) => {
    const n = showAll === id ? arr.length : 20;
    return arr.slice(0, n).map(row).join('') + (arr.length > n ? `<button type="button" class="st-more" data-all="${id}">Show all ${arr.length}</button>` : '');
  };
  for (const b of ['bg', 'gbg', 'sb', 'cc']) if (found[b].length)
    html += `<h3 class="sb-part">${esc(b === 'gbg' ? 'Bhagavad-gītā with Sārārtha-varṣiṇī' : BOOKS[b].n)} <span>${found[b].length}</span></h3>` + cap(found[b], b, x => verseRow(x.v.ref, x.text, x.sanskrit ? '' : ' st-tr'));
  if (found.purports.length) html += `<h3 class="sb-part">In the purports <span>${found.purports.length}</span></h3><p class="st-note">Books saved on this phone, or opened today.</p>` + cap(found.purports, 'pp', x => verseRow(x.v.ref, x.text, ' st-tr'));
  if (found.songs.length) html += `<h3 class="sb-part">Śrī Gauḍīya Gīti-guccha <span>${found.songs.length}</span></h3>` + cap(found.songs, 'songs', songRow);
  if (found.offline) html = `<p class="st-note">The books' search index isn't on this phone yet, so only the songbook was searched. Connect once to search the books.</p>` + html;
  if (!html) html = `<p class="sb-msg">Nothing found for “${esc(q)}”. Sanskrit can be typed without diacritics (karmany evadhikaras te); English words search the translations and the songbook.</p>`;
  res.innerHTML = html;
  res.querySelectorAll('.st-more').forEach(b => b.addEventListener('click', () => { showAll = b.dataset.all; results(true); }));
  if (!typing) enter(res);
}

async function homeHTML() {
  const ex = ['BG 2.47', 'SB 1.2.6', 'CC Madhya 22.1', 'Bs 5.1', 'kṛṣṇa-prema', 'surrender', 'holy name'];
  let l = null;
  try { l = await getList(); } catch (e) {}
  let rows = '', saved = 0, total = 0;
  if (l) {
    const groups = [['bg', 'Bhagavad-gītā As It Is'], ['gbg', 'Bhagavad-gītā with Sārārtha-varṣiṇī'], ['sb', 'Śrīmad-Bhāgavatam'], ['cc', 'Śrī Caitanya-caritāmṛta']];
    const idxSaved = await isSaved(l.index);
    total = l.files.length + 1; saved += idxSaved;
    rows += `<div class="st-lib"><div><b>Search index</b><small>Every verse and translation · ${mb(l.index.kb)}</small></div>
      <button type="button" class="st-dl" data-id="index" aria-pressed="${idxSaved}">${idxSaved ? 'Saved ✓' : 'Save offline'}</button></div>`;
    for (const [b, name] of groups) {
      const fs = l.files.filter(f => f.book === b);
      rows += `<h4 class="st-grp">${esc(name)}</h4>`;
      for (const f of fs) {
        const on = await isSaved(f); saved += on;
        const label = b === 'bg' ? '1972 edition' : b === 'gbg' ? '4th edition, 2015' : f.title.replace(/^.*?, /, '');
        rows += `<div class="st-lib"><div><b>${esc(label)}</b><small>${f.count} verses · ${mb(f.kb)}</small></div>
          <button type="button" class="st-dl" data-id="${f.id}" aria-pressed="${on}">${on ? 'Saved ✓' : 'Save offline'}</button></div>`;
      }
    }
  }
  return `<div class="st-ex" aria-label="Examples">${ex.map(x => `<button type="button" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</div>
    <h3 class="sb-part">Books</h3>
    <a class="sb-row" href="#v-bg"><span class="sb-t">Bhagavad-gītā As It Is</span><span class="sb-f">18 chapters, with synonyms, translations and purports</span><span class="sb-m">Original edition, 1972</span></a>
    <a class="sb-row" href="#v-gbg"><span class="sb-t">Śrīmad Bhagavad-gītā</span><span class="sb-f">With Śrīla Viśvanātha Cakravartī Ṭhākura's Sārārtha-varṣiṇī and Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja's Prakāśikā-vṛtti</span><span class="sb-m">Gauḍīya Vedānta Publications, 2015</span></a>
    <a class="sb-row" href="#v-sb"><span class="sb-t">Śrīmad-Bhāgavatam</span><span class="sb-f">Cantos 1–10, as Śrīla Prabhupāda left them</span><span class="sb-m">Original editions</span></a>
    <a class="sb-row" href="#v-cc"><span class="sb-t">Śrī Caitanya-caritāmṛta</span><span class="sb-f">Ādi-, Madhya- and Antya-līlā</span><span class="sb-m">Original edition, 1975</span></a>
    <a class="sb-row" href="#songs"><span class="sb-t">Śrī Gauḍīya Gīti-guccha</span><span class="sb-f">Searched together with the books</span><span class="sb-m">In the Songbook tab</span></a>
    <details class="st-off"${store.get('st-off', false) ? ' open' : ''}><summary><span class="st-off-t">Offline</span><span class="st-off-s">${saved} of ${total} saved</span><span class="pt-chev" aria-hidden="true"></span></summary>
    <p class="st-note">Books open online as you read. Save them here to read and search them with no connection; a saved book's purports are searched too.</p>
    <button type="button" class="st-dl st-all" data-id="all">Save everything</button>
    ${l ? rows : '<p class="st-note">Connect to the internet to see the library.</p>'}
    </details>
    <p class="sb-credit">Books by His Divine Grace A. C. Bhaktivedanta Swami Prabhupāda, © The Bhaktivedanta Book Trust International, used with permission; text of the original editions from Vedabase Original (vedabase.cc).</p>`;
}
const mb = kb => kb >= 1000 ? (kb / 1024).toFixed(1) + ' MB' : kb + ' KB';

async function save(btn) {
  const id = btn.dataset.id, l = await getList();
  const f = id === 'index' ? l.index : fileMeta(id);
  btn.disabled = true;
  try {
    const c = await caches.open(OFFLINE);
    if (await c.match(urlOf(f))) {
      await c.delete(urlOf(f)); btn.setAttribute('aria-pressed', 'false'); btn.textContent = 'Save offline';
    } else {
      btn.textContent = 'Saving…';
      await fetchJSON(f, true);
      btn.setAttribute('aria-pressed', 'true'); btn.textContent = 'Saved ✓';
      if (id !== 'index' && !books[id]) loadFile(id).catch(() => {});
    }
  } catch (e) { btn.textContent = 'Couldn\'t save, try again'; }
  btn.disabled = false;
}
async function saveAll(btn) {
  const l = await getList(), all = [l.index, ...l.files];
  btn.disabled = true;
  let n = 0;
  for (const f of all) {
    btn.textContent = `Saving ${++n} of ${all.length}…`;
    try { await fetchJSON(f, true); } catch (e) { btn.textContent = 'Stopped: connect and try again'; btn.disabled = false; return; }
    const b = body().querySelector(`.st-dl[data-id="${f.id}"]`);
    if (b) { b.setAttribute('aria-pressed', 'true'); b.textContent = 'Saved ✓'; }
  }
  btn.textContent = 'Everything saved ✓';
}

// #v-bg, #v-sb, #v-cc: the book's parts
async function showBook(b) {
  remember('#v-' + b);
  const l = await getList();
  let rows = '';
  if (b === 'bg' || b === 'gbg') {
    const d = await loadFile(b);
    rows = Object.entries(d.names).map(([c, n]) => chRow(`#v-${b}-${c}`, c, n, d.verses.filter(v => v.n[0] === +c).length + ' verses')).join('');
  } else if (b === 'sb') {
    rows = l.files.filter(f => f.book === 'sb').map(f => chRow(`#v-${f.id}`, f.id.slice(3), `Canto ${f.id.slice(3)}`, `${f.chapters} chapters · ${f.count} verses`)).join('');
  } else if (b === 'cc') {
    rows = LILA.map((x, i) => { const f = fileMeta('cc-' + x); return chRow(`#v-cc-${x}`, i + 1, LILA_NAME[x], `${f.chapters} chapters · ${f.count} verses`); }).join('');
  }
  body().innerHTML = bar('#study', 'Study') + `<div class="st-page"><p class="sg-where">The library</p><h2 class="st-h">${esc(BOOKS[b].n)}</h2>
    <div class="orn" aria-hidden="true">${LOTUS}</div>${rows}</div>`;
  scrollTo(0, 0); enter(body().querySelector('.st-page'));
}
const chRow = (href, num, name, meta) => `<a class="sb-row st-ch" href="${href}"><span class="st-num">${esc(num)}</span><span><span class="sb-t">${esc(name)}</span><span class="sb-m">${esc(meta)}</span></span></a>`;
// #v-sb-1, #v-cc-adi: the chapters of a canto or līlā
async function showPart(r, fid) {
  const d = await loadFile(fid);
  remember(vhref(r));
  const pre = r.b === 'sb' ? `sb-${r.n[0]}.` : `${r.key}-`;
  const count = c => d.verses.filter(v => v.n[v.n.length - 2] === +c).length;
  body().innerHTML = bar(`#v-${r.b}`, BOOKS[r.b].short) + `<div class="st-page"><p class="sg-where">${esc(BOOKS[r.b].n)}</p><h2 class="st-h">${esc(r.b === 'sb' ? 'Canto ' + r.n[0] : LILA_NAME[r.lila])}</h2>
    <div class="orn" aria-hidden="true">${LOTUS}</div>
    ${Object.entries(d.names).map(([c, n]) => chRow(`#v-${pre}${c}`, c, n, count(c) + ' verses')).join('')}
    <p class="sb-credit">${esc(d.credit)}</p></div>`;
  scrollTo(0, 0); enter(body().querySelector('.st-page'));
}
// #v-bg-2, #v-sb-1.2, #v-cc-adi-1: the verses of a chapter
async function showChapter(r, fid) {
  const d = await loadFile(fid);
  remember(vhref(r));
  const c = r.n[r.n.length - 1];
  const vs = d.verses.filter(v => v.n.length === r.n.length + 1 && r.n.every((x, i) => v.n[i] === x));
  const upKey = r.b === 'bg' || r.b === 'gbg' ? r.b : r.b === 'sb' ? `sb-${r.n[0]}` : `cc-${r.lila}`;
  const upName = r.b === 'bg' || r.b === 'gbg' ? 'Chapters' : r.b === 'sb' ? `Canto ${r.n[0]}` : LILA_NAME[r.lila];
  const where = r.b === 'bg' || r.b === 'gbg' ? 'Bhagavad-gītā' : r.b === 'sb' ? `Śrīmad-Bhāgavatam · Canto ${r.n[0]}` : `Caitanya-caritāmṛta · ${LILA_NAME[r.lila]}`;
  const has = x => d.names[x];
  const sib = x => r.b === 'sb' ? `#v-sb-${r.n[0]}.${x}` : r.b === 'cc' ? `#v-cc-${r.lila}-${x}` : `#v-${r.b}-${x}`;
  body().innerHTML = bar(`#v-${upKey}`, upName) + `<div class="st-page"><p class="sg-where">${esc(where)} · Chapter ${c}</p><h2 class="st-h">${esc(d.names[c] || '')}</h2>
    <div class="orn" aria-hidden="true">${LOTUS}</div>
    ${vs.map(v => `<a class="sb-row" href="${vhref(v.ref)}"><span class="sb-t">${esc(v.n.join('.'))}${v.to ? '–' + v.to : ''}</span><span class="sb-f">${esc(v.r[0] || '')}</span><span class="sb-m st-trm">${esc(snippet(v.t, [], 120))}</span></a>`).join('')}
    <nav class="sg-nav">${has(c - 1) ? `<a href="${sib(c - 1)}"><small>Previous</small>Chapter ${c - 1}</a>` : '<span></span>'}${has(c + 1) ? `<a class="nx" href="${sib(c + 1)}"><small>Next</small>Chapter ${c + 1}</a>` : '<span></span>'}</nav></div>`;
  scrollTo(0, 0); enter(body().querySelector('.st-page'));
}

// verses in the same file that share the rarer words of this one
const toks = v => [...new Set(v.r.join(' ').split(/[\s\-]+/).map(w => skey(w)).filter(w => w.length >= 5))];
function related(d, v) {
  if (!d.df) { d.df = {}; for (const x of d.verses) { x.toks = toks(x); for (const t of x.toks) d.df[t] = (d.df[t] || 0) + 1; } }
  const N = d.verses.length, mine = v.toks.filter(t => d.df[t] > 1 && d.df[t] <= Math.max(6, N / 120));
  if (!mine.length) return [];
  const score = [];
  for (const x of d.verses) {
    if (x === v) continue;
    let s = 0;
    for (const t of mine) if (x.toks.includes(t)) s += Math.log(N / d.df[t]);
    if (s > 0) score.push({ x, s });
  }
  return score.sort((a, b) => b.s - a.s).filter(r => r.s >= Math.log(N) * 1.1).slice(0, 4);
}
const refRow = (key, extra) => {
  const iv = index && index.byKey[key], r = iv ? iv.ref : keyRef(key);
  if (!r) return '';
  return `<a class="song" href="${vhref(r)}"><b>${esc(refName(r))}</b><span>${esc(extra || (iv ? snippet(iv.tr, [], 140) : ''))}</span></a>`;
};

let lastVerse = null, origOn = store.get('st-dev', true);
// one verse
async function showVerse(d, v) {
  const r = v.ref;
  remember(vhref(r));
  const prev = d.verses[v.i - 1], next = d.verses[v.i + 1];
  const chKey = r.b === 'bg' || r.b === 'gbg' ? `${r.b}-${v.n[0]}` : r.b === 'sb' ? `sb-${v.n[0]}.${v.n[1]}` : `cc-${r.lila}-${v.n[0]}`;
  const ch = v.n[v.n.length - 2];
  const where = r.b === 'bg' || r.b === 'gbg' ? `Bhagavad-gītā · Chapter ${ch}` : r.b === 'sb' ? `Śrīmad-Bhāgavatam · Canto ${v.n[0]} · Chapter ${ch}` : `Caitanya-caritāmṛta · ${LILA_NAME[r.lila]} · Chapter ${ch}`;
  const last = v.n[v.n.length - 1];
  const sc = (await songCitations())[r.key] || [];
  const book = await SB().load();
  try { await loadIndex(); } catch (e) {}
  const by = (citedBy && citedBy[r.key]) || [], out = (cites && cites[r.key]) || [];
  const rel = related(d, v);
  const font = v.os === 'bn' ? 'bn' : 'sa';
  // the same verse in the other edition of the Gītā
  const other = r.b === 'bg' || r.b === 'gbg' ? mkRef(r.b === 'bg' ? 'gbg' : 'bg', '', v.n) : null;
  // this edition has no Devanāgarī of its own: borrow As It Is's when it's on the phone
  if (r.b === 'gbg' && !v.o && books.bg) { const w = findIn(books.bg, v.n); if (w && w.n[1] === v.n[1] && (w.to || 0) === (v.to || 0)) { v.o = w.o; v.os = w.os; } }
  body().innerHTML = bar(`#v-${chKey}`, `Chapter ${ch}`,
    (v.o ? `<button type="button" id="st-dev" aria-pressed="${origOn}" aria-label="Show the ${v.os === 'bn' ? 'Bengali' : 'Devanāgarī'}">${v.os === 'bn' ? 'বাং' : 'देव'}</button>` : '') + '<button type="button" id="st-copy">Copy</button>') + `
    <article class="sg st-verse">
      <header class="sg-h"><p class="sg-where">${esc(where)}${d.names[ch] ? ' · ' + esc(d.names[ch]) : ''}</p>
      <h2>${v.to ? `Texts ${last}–${v.to}` : `Text ${last}`}</h2><div class="orn" aria-hidden="true">${LOTUS}</div></header>
      ${v.o ? `<div class="st-dev st-${font}" lang="${font === 'bn' ? 'bn' : 'sa'}"${origOn ? '' : ' hidden'}>${v.o.map(l => `<div>${esc(l)}</div>`).join('')}</div>` : ''}
      <div class="sg-v st-rom" lang="sa-Latn">${v.r.map(l => `<div>${esc(l)}</div>`).join('')}</div>
      ${v.s ? `<details class="st-syn"><summary>${r.b === 'gbg' ? 'Word for word' : 'Synonyms'}</summary><p>${rich(v.s)}</p></details>` : ''}
      <h3 class="st-lbl">Translation</h3>
      <p class="st-trans">${rich(v.t)}</p>
      ${v.p ? `<h3 class="st-lbl">Purport</h3><div class="st-pp">${v.p.map(p => `<p>${rich(p)}</p>`).join('')}</div>` : ''}
      ${(v.c || []).map(c => `<h3 class="st-lbl">${esc(c.h)}</h3><div class="st-pp">${c.p.map(p => typeof p === 'string' ? `<p>${rich(p)}</p>` : p.q ? `<p class="st-q">${rich(p.q)}</p>` : `<p class="st-qt">${rich(p.qt)}</p>`).join('')}</div>`).join('')}
      ${other ? `<section class="rel st-read"><a class="song" href="${vhref(other)}"><b>${r.b === 'bg' ? 'With Sārārtha-varṣiṇī ›' : 'Bhagavad-gītā As It Is ›'}</b><span>${r.b === 'bg' ? 'Śrīla Viśvanātha Cakravartī Ṭhākura and Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja on this verse' : 'Śrīla Prabhupāda\'s translation and purport of this verse'}</span></a></section>` : ''}
      ${by.length ? `<section class="rel"><h3>Cited in ${by.length > 1 ? by.length + ' purports' : 'a purport'}</h3>${by.slice(0, 12).map(k => refRow(k)).join('')}${by.length > 12 ? `<button type="button" class="st-more" id="st-by">Show all ${by.length}</button>` : ''}</section>` : ''}
      ${out.length ? `<section class="rel"><h3>Verses this purport cites</h3>${out.map(k => refRow(k)).join('')}</section>` : ''}
      ${sc.length ? `<section class="rel"><h3>In the songbook</h3>${sc.map(c => `<a class="song" href="#song-${c.id}"><b>${esc(book.songs[c.id].title)}</b><span>${SB().rich(c.src)}</span></a>`).join('')}</section>` : ''}
      ${rel.length ? `<section class="rel"><h3>Verses with the same words</h3>${rel.map(x => `<a class="song" href="${vhref(x.x.ref)}"><b>${esc(refShort(x.x.ref))}</b><span>${esc(x.x.r[0] || '')}</span></a>`).join('')}</section>` : ''}
      ${r.b === 'gbg' ? '' : `<section class="rel st-read"><a class="song" href="${online(r)}"><b>On Vedabase Original ↗</b><span>This verse online</span></a></section>`}
    </article>
    <nav class="sg-nav">${prev ? `<a href="${vhref(prev.ref)}"><small>Previous</small>${esc(refShort(prev.ref))}</a>` : '<span></span>'}${next ? `<a class="nx" href="${vhref(next.ref)}"><small>Next</small>${esc(refShort(next.ref))}</a>` : '<span></span>'}</nav>
    <p class="sb-credit">${esc(d.credit)}</p>`;
  const dv = $('st-dev');
  if (dv) dv.addEventListener('click', () => {
    origOn = !origOn; store.set('st-dev', origOn);
    dv.setAttribute('aria-pressed', origOn); body().querySelector('.st-dev').hidden = !origOn;
  });
  const sa = $('st-by');
  if (sa) sa.addEventListener('click', () => { sa.insertAdjacentHTML('beforebegin', by.slice(12).map(k => refRow(k)).join('')); sa.remove(); });
  $('st-copy').addEventListener('click', async e => {
    const t = `${v.r.join('\n')}\n\n${plainText(v.t)}\n(${refName(r)})`;
    try { await navigator.clipboard.writeText(t); e.target.textContent = 'Copied'; } catch (x) { e.target.textContent = 'Couldn\'t copy'; }
    setTimeout(() => { e.target.textContent = 'Copy'; }, 1600);
  });
  const dx = lastVerse && lastVerse.f === v.file ? (v.i > lastVerse.i ? 40 : v.i < lastVerse.i ? -40 : 0) : 0;
  lastVerse = { f: v.file, i: v.i };
  scrollTo(0, 0); enter(body().querySelector('.st-verse'), dx);
}

// a reference to a verse that isn't in the library (or doesn't exist)
async function showRef(r, inLib) {
  remember(vhref(r));
  const sc = (await songCitations())[r.key] || [];
  try { await loadIndex(); } catch (e) {}
  const by = (citedBy && citedBy[r.key]) || [];
  const where = r.b === 'sb' && r.n[0] > 10 ? 'Śrīla Prabhupāda\'s translation ends in the Tenth Canto; the Bhaktivedanta Book Trust\'s edition continues from there.' : 'This book isn\'t in the app\'s library yet.';
  body().innerHTML = bar('#study', 'Study') + `<article class="sg st-verse">
    <header class="sg-h"><p class="sg-where">${esc(BOOKS[r.b].n)}</p><h2>${esc(refName(r))}</h2><div class="orn" aria-hidden="true">${LOTUS}</div></header>
    <p class="st-note">${inLib ? 'There is no such verse in this book. Check the numbers.' : esc(where)}</p>
    ${inLib ? '' : `<section class="rel st-read"><h3>Read it</h3><a class="song" href="${r.b === 'sb' && r.n[0] > 10 ? online(r).replace('vedabase.cc', 'vedabase.io') : online(r)}"><b>${r.b === 'sb' && r.n[0] > 10 ? 'Vedabase' : 'Vedabase Original'} ↗</b><span>This verse online</span></a></section>`}
    ${by.length ? `<section class="rel"><h3>Cited in ${by.length > 1 ? by.length + ' purports' : 'a purport'}</h3>${by.map(k => refRow(k)).join('')}</section>` : ''}
    ${sc.length ? `<section class="rel"><h3>Cited in the songbook</h3>${sc.map(c => `<a class="song" href="#song-${c.id}"><b>${esc(c.title)}</b><span>${SB().rich(c.src)}</span></a>`).join('')}</section>` : ''}
  </article>`;
  scrollTo(0, 0); enter(body().querySelector('.st-verse'));
}

async function route(h) {
  const out = body();
  warm();
  if (h === '#study') return showHome();
  const r = keyRef(h.slice(3));
  if (!r) { history.replaceState(history.state, '', '#study'); return showHome(); }
  const loadingMsg = () => { out.innerHTML = bar('#study', 'Study') + '<p class="sb-msg">Opening…</p>'; };
  const fail = () => { out.innerHTML = bar('#study', 'Study') + '<p class="sb-msg">This book couldn\'t load. Connect to the internet once, or save it for offline use from the Study page.</p>'; };
  const P = BOOKS[r.b].parts, inLib = ['bg', 'gbg', 'sb', 'cc'].includes(r.b);
  try {
    if (!inLib) return showRef(r, false);
    if (!r.n.length && !(r.b === 'cc' && r.lila)) { if (!list) loadingMsg(); await getList(); return showBook(r.b); }
    const f = fileOf(r.n.length ? r : { ...r, n: [1] });
    if (!f || !(await getList()) || !fileMeta(f.id)) return showRef(r, false);
    if (!books[f.id]) loadingMsg();
    const d = await loadFile(f.id);
    if (location.hash !== h) return;     // moved on while loading
    if (r.b === 'cc' && !r.n.length) return showPart(r, f.id);
    if (r.b === 'sb' && r.n.length === 1) return showPart(r, f.id);
    if (r.n.length === P - 1) return d.names[r.n[r.n.length - 1]] ? showChapter(r, f.id) : showRef(r, true);
    if (r.n.length !== P) return showRef(r, true);
    const v = findIn(d, r.n);
    return v ? showVerse(d, v) : showRef(r, true);
  } catch (e) { fail(); }
}

// the Offline section opens and closes; it starts closed, and the phone remembers
body().addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('st-off')) store.set('st-off', e.target.open); }, true);
body().addEventListener('click', e => {
  const ex = e.target.closest('.st-ex button');
  if (ex) { query = ex.dataset.q; store.set('st-q', query); $('st-q').value = query; results(false); return; }
  const dl = e.target.closest('.st-dl');
  if (dl) dl.dataset.id === 'all' ? saveAll(dl) : save(dl);
});
// on a verse, swipe sideways for the next or previous verse
if (window.swipe) window.swipe($('view-study'), () => body().querySelector('.st-verse'), k => {
  const a = body().querySelector(k > 0 ? '.sg-nav a.nx' : '.sg-nav a:not(.nx)');
  if (!a) return false;
  SB().go(a.getAttribute('href'));
});
// saved books are searched (purports too) without opening them first: read in once the Study tab is first opened
let warmed = false;
const warm = () => { if (warmed) return; warmed = true;
  getList().then(l => Promise.all(l.files.map(async f => { if (await isSaved(f)) loadFile(f.id).catch(() => {}); }))).catch(() => {}); };

window.Study = { route, refOf: src => { const r = parseRef(String(src).replace(/<[^>]+>/g, ''), false); return r ? r.key : null; }, parseRef };
if (/^#(study|v-)/.test(location.hash)) route(location.hash);
// a song opened before this file loaded: draw it again, now with its "Look up ›" links (songbook.js redraws on lookchange)
else if (/^#song-/.test(location.hash)) document.dispatchEvent(new Event('lookchange'));
}
