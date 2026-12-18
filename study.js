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
const EASE = MOTION.ease;
const enter = (el, dx = 0) => { if (el && !RM()) el.animate([{ opacity: 0, transform: dx ? `translateX(${dx}px)` : 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: MOTION.page, easing: EASE }); };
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
  // Śrīla Bhakti Rakṣak Śrīdhar Dev-Goswāmī Mahārāja's: The Hidden Treasure of the Sweet Absolute
  sgita: { n: 'Śrīmad Bhagavad-gītā: The Hidden Treasure of the Sweet Absolute', short: 'Bhagavad-gītā (Hidden Treasure)', a: 'Gītā HT', parts: 2, re: /\b(sgita|hidden treasure)\b/ },
  sb: { n: 'Śrīmad-Bhāgavatam', short: 'Śrīmad-Bhāgavatam', a: 'SB', parts: 3, re: /\b(sb|bhag|bhagavatam|srimad bhagavatam|srimad bhagavata|bhagavata purana)\b/ },
  cc: { n: 'Śrī Caitanya-caritāmṛta', short: 'Caitanya-caritāmṛta', a: 'CC', parts: 2, re: /\b(cc|caitanya caritamrta|chaitanya charitamrita|caitanya cartamrta)\b/ },
  iso: { n: 'Śrī Īśopaniṣad', short: 'Śrī Īśopaniṣad', a: 'Īśo', parts: 1, re: /\b(iso|isopanisad|isopanishad)\b/ },
  noi: { n: 'The Nectar of Instruction', short: 'Nectar of Instruction', a: 'NOI', parts: 1, re: /\b(noi|upadesamrta|upadeshamrita|nectar of instruction)\b/ },
  bs: { n: 'Śrī Brahma-saṁhitā', short: 'Brahma-saṁhitā', a: 'Bs', parts: 2, re: /\b(bs|brahma samhita)\b/ },
};
const LILA = ['adi', 'madhya', 'antya'];
const GITAS = ['bg', 'gbg', 'sgita'];                    // the editions of the Gītā in the library
const GITA_ED = { bg: ['Bhagavad-gītā As It Is', 'Śrīla Prabhupāda'], gbg: ['With Sārārtha-varṣiṇī', 'Śrīla Viśvanātha Cakravartī Ṭhākura · Śrīla Nārāyaṇa Gosvāmī Mahārāja'],
  sgita: ['The Hidden Treasure of the Sweet Absolute', 'Śrīla Śrīdhara Mahārāja'] };
const LILA_NAME = { adi: 'Ādi-līlā', madhya: 'Madhya-līlā', antya: 'Antya-līlā' };
// strict: the whole text is a reference (the search box); otherwise find one inside a citation
function parseRef(text, strict, chapter) {
  // like fold, but keeping the dots, colons and dashes between numbers
  const f = String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[–—]/g, '-')
    .replace(/[^a-z0-9.:\- ]+/g, ' ').replace(/([a-z])[.\-]+(?=[a-z\s]|$)/g, '$1 ').replace(/\blila\b/g, ' ').replace(/\s+/g, ' ').trim();
  let b = ['gbg', 'sgita', ...Object.keys(BOOKS)].find(k => BOOKS[k].re.test(f));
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
    else if (!(chapter && n.length === BOOKS[b].parts - 1)) return null;   // "Śrīmad Bhāgavatam (10.31)": the chapter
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
  if (GITAS.includes(r.b)) return { id: r.b, n: r.n };
  if (r.b === 'sb' && r.n.length && r.n[0] <= 10) return { id: 'sb-' + r.n[0], n: r.n };
  if (r.b === 'cc' && r.lila) return { id: 'cc-' + r.lila, n: r.n };
  if (r.b === 'iso' || r.b === 'noi') return { id: r.b, n: r.n };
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
    (d.verses || []).forEach((v, i) => { v.i = i; v.ref = mkRef(d.book, lila, v.n, v.to || 0); v.file = id; });
    books[id] = d;
    return d;
  }).catch(e => { delete loading[id]; throw e; }));
}
let index = null, indexing = null, citedBy = null, cites = null, onVerse = {}, lecOn = {}, hkOn = {};
function loadIndex() {
  return indexing || (indexing = getList().then(l => fetchJSON(l.index, true)).then(d => {
    const fs = d.files;
    d.v = d.v.map(([fi, n, to, rom, tr]) => {
      const f = fs[fi], lila = f.book === 'cc' ? f.id.slice(3) : '';
      return { ref: mkRef(f.book, lila, n.split('.').map(Number), to), file: f.id, rom, tr, rk: skey(rom), tf: ' ' + fold(tr) + ' ' };
    });
    d.byKey = {};
    for (const v of d.v) d.byKey[v.ref.key] = v;
    citedBy = d.cites; onVerse = d.ch || {}; lecOn = d.lec || {}; hkOn = d.hk || {};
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

// ---------- the catalogue: each main text and the books under it (data/study/catalog.json, from scripts/catalog.json) ----------
let catalog = null;
async function getCatalog() {
  if (catalog) return catalog;
  try {
    const r = await fetch('data/study/catalog.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    catalog = await r.json();
    try { (await caches.open(OFFLINE)).put('data/study/catalog.json', new Response(JSON.stringify(catalog))); } catch (e) {}
  } catch (e) {
    const m = await caches.open(OFFLINE).then(c => c.match('data/study/catalog.json')).catch(() => null);
    catalog = m ? await m.json() : { texts: [] };
  }
  return catalog;
}
const VERSE_BOOKS = ['bg', 'gbg', 'sgita', 'sb', 'cc', 'iso', 'noi'];
const bookHref = id => VERSE_BOOKS.includes(id) ? `#v-${id}` : `#b-${id}`;
// "sb-10.21" → "SB 10.21"; "cc-madhya-8" → "CC Madhya 8"
const coversName = k => { const r = keyRef(k); return r ? refShort(r) : k.replace(/^brs-/, 'BRS ').replace(/^([a-z]+)-/, (m, b) => b.toUpperCase() + ' '); };
// a book's portions, with runs of chapters joined: CC Madhya 19–25
function coversText(list) {
  const names = list.map(coversName), out = [];
  for (const n of names) {
    const m = n.match(/^(.*?)(\d+)$/), last = out[out.length - 1];
    if (m && last && last.pre === m[1] && +m[2] === last.to + 1) { last.to = +m[2]; continue; }
    out.push(m ? { pre: m[1], from: +m[2], to: +m[2] } : { pre: n, from: null });
  }
  return out.map(o => o.from === null ? o.pre : o.pre + o.from + (o.to > o.from ? '–' + o.to : '')).join(', ');
}
// the books of the catalogue that focus on this chapter (or canto) or on this verse
function focusOn(r, verse) {
  if (!catalog) return [];
  const keys = new Set();
  if (r.b === 'sb') { keys.add(`sb-${r.n[0]}`); if (r.n.length > 1) keys.add(`sb-${r.n[0]}.${r.n[1]}`); }
  else if (r.b === 'cc') { if (r.n.length) keys.add(`cc-${r.lila}-${r.n[0]}`); }
  else if (r.n.length) keys.add(`${GITAS.includes(r.b) ? 'bg' : r.b}-${r.n[0]}`);
  if (verse) keys.add(GITAS.includes(r.b) ? r.key.replace(/^[a-z]+-/, 'bg-') : r.key);
  const out = [];
  for (const t of catalog.texts) for (const b of t.books) if (b.covers && b.covers.some(c => keys.has(c)) && b.id !== r.b && !GITAS.includes(b.id)) out.push(b);
  return out;
}
const focusRows = bs => bs.map(b => b.have ? `<a class="song" href="${bookHref(b.id)}"><b>${esc(b.title)}</b><span>${esc(b.by)}${b.covers ? ' · ' + coversText(b.covers) : ''}</span></a>`
  : `<div class="song st-soon"><b>${esc(b.title)}</b><span>${esc(b.by)} · coming</span></div>`).join('');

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
const QSTOP = new Set('what is the of a an to in on for and or how why who whom which does do did can i my me we our you your about tell explain should would could was were are be been it its this that these those there with from by as at if so'.split(' '));
// a question ("what is the position of the jīva?") searches its content words; a short phrase keeps every word
const words = q => { const ws = fold(q).split(' ').filter(w => w.length > 1 || /\d/.test(w)); const c = ws.filter(w => !QSTOP.has(w)); return ws.length >= 3 && c.length ? c : ws; };
const hasAll = (tf, ws) => ws.every(w => tf.includes(' ' + w));
// a sentence that holds the words, for showing under a result
function snippet(t, ws, max = 180) {
  t = plainText(t);
  const sents = t.match(/[^.!?;]+[.!?;]*/g) || [t];
  const best = sents.find(x => hasAll(' ' + fold(x) + ' ', ws)) || sents.find(x => ws.some(w => fold(x).includes(w))) || sents[0];
  const c = best.trim();
  return c.length > max ? c.slice(0, max - 2).replace(/\s+\S*$/, '') + ' …' : c;
}
// ---------- searching within one book, or one main text with its books ----------
// scope: null (everything), { kind: 'file', id: 'sb-1', label } (a canto, a līlā, a prose book …),
// { kind: 'book', id: 'sb', label } (all of a verse book's files) or { kind: 'text', id: 'sb', label } (a main text and
// the books under it in the catalogue)
let scope = store.get('st-scope', null);
const setScope = sc => { scope = sc; store.set('st-scope', sc); };
// the files a scope covers (null: all)
function scopeFiles() {
  if (!scope || !list) return null;
  const all = list.files;
  if (scope.kind === 'file') return all.filter(f => f.id === scope.id).map(f => f.id);
  if (scope.kind === 'book') return all.filter(f => f.book === scope.id).map(f => f.id);
  const t = catalog && catalog.texts.find(x => x.id === scope.id);
  const ids = new Set(t ? t.books.map(b => b.id).concat(lecBooks(catalog).filter(b => LEC_TEXT(b.id) === t.id).map(b => b.id)) : []);
  return all.filter(f => ids.has(f.book) || ids.has(f.id)).map(f => f.id);
}
async function search(q) {
  const out = { bg: [], gbg: [], sgita: [], sb: [], cc: [], iso: [], noi: [], purports: [], books: [], songs: [], titles: [] };
  const inScope = scopeFiles(), okFile = id => !inScope || inScope.includes(id);
  // a small scope is searched whole, purports and chapters too: bring its files in
  if (inScope && inScope.length <= 4) await Promise.all(inScope.map(id => loadFile(id).catch(() => {})));
  const k = skey(q), ws = words(q), phrase = ' ' + fold(q);
  if (k.length < 3 && ws.join('').length < 3) return out;
  try { await loadIndex(); } catch (e) { out.offline = true; }
  // the books and chapters whose titles match: "Jaiva-dharma", "Gopī-gīta", "Rāya Rāmānanda"
  if (ws.length && !inScope) {
    await getCatalog().catch(() => {});
    if (catalog) for (const t of catalog.texts) for (const b of t.books)
      if (b.have && hasAll(' ' + fold(b.title + ' ' + b.id) + ' ', ws)) out.titles.push({ href: bookHref(b.id), t: b.title, sub: b.by });
    if (index && index.prose) for (const [id, ts] of Object.entries(index.prose)) ts.slice(1).forEach((h, i) => {
      if (out.titles.length < 200 && hasAll(' ' + fold(h) + ' ', ws) && !/^(verse|text|song|chapter|part|act|śloka)s? [\w–-]+$/i.test(h))
        out.titles.push({ href: `#b-${id}-${i + 1}`, t: h, sub: ts[0] });
    });
  }
  if (index) for (const v of index.v) {
    if (!okFile(v.file)) continue;
    const inR = k.length >= 4 && v.rk.includes(k), inT = ws.length && hasAll(v.tf, ws);
    if (!inR && !inT) continue;
    out[v.ref.b].push({ v, text: inT ? snippet(v.tr, ws) : v.rom, sanskrit: !inT, rank: inT && v.tf.includes(phrase) ? 0 : 1 });
  }
  for (const b of ['bg', 'gbg', 'sgita', 'sb', 'cc']) out[b].sort((x, y) => x.rank - y.rank);
  // purports: in the books on this phone (saved, or opened today)
  if (ws.length) for (const id of Object.keys(books)) if (books[id].chapters && okFile(id)) books[id].chapters.forEach((c, i) => {
    const ps = c.p.map(x => typeof x === 'string' ? x : x.q || x.qt || x.h || '');
    const j = ps.findIndex(p => hasAll(' ' + fold(plainText(p)) + ' ', ws));
    if (j >= 0) out.books.push({ id, n: i + 1, title: books[id].title, ch: c.h, text: snippet(ps[j], ws) });
  });
  if (ws.length) for (const id of Object.keys(books)) if (okFile(id)) for (const v of books[id].verses || []) {
    const ps = v.p || (v.c ? v.c.flatMap(c => c.p.map(x => typeof x === 'string' ? x : x.q || x.qt)) : null);
    if (!ps) continue;
    const i = ps.findIndex(p => hasAll(' ' + fold(plainText(p)) + ' ', ws));
    if (i >= 0) out.purports.push({ v, text: snippet(ps[i], ws) });
  }
  if (!inScope) for (const p of await songPassages()) {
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
// ---------- where the reader is: the place in each chapter, and the last thing read ----------
const SIZES = [0.9, 1, 1.12, 1.25];                     // text size of the reading pages ("Aa")
let sizeAt = Math.min(SIZES.length - 1, Math.max(0, +store.get('st-size', 1) || 0));
const applySize = () => document.documentElement.style.setProperty('--st-size', SIZES[sizeAt]);
applySize();
const sizeBtn = () => `<button type="button" id="st-size" aria-label="Text size">Aa</button>`;
function wireSize() {
  const b = $('st-size'); if (!b) return;
  b.addEventListener('click', () => {
    const f = readFrac(); sizeAt = (sizeAt + 1) % SIZES.length; store.set('st-size', sizeAt); applySize();
    if (f) scrollTo(0, f * (document.documentElement.scrollHeight - innerHeight));      // keep the place
  });
}
// ---------- the glossary: tap a Sanskrit term (in italics) to see what it means ----------
let glossP = null, gloss = null, glossAlias = {};
const getGlossary = () => glossP || (glossP = getList().then(l => l.glossary ? fetchJSON(l.glossary, true) : { terms: {} })
  .then(d => (gloss = d.terms, glossAlias = d.alias || {}, d)).catch(e => { glossP = null; throw e; }));
// the entry for a word as the books write it: "jīvas" → jīva, "rasa-" → rasa, "bhakti-latā-bīja" whole or not at all
function glossKey(w) {
  if (!gloss) return null;
  const k = fold(w).replace(/^(the|a|an) /, '').replace(/ /g, '');
  if (!k || k.length < 3) return null;
  for (const c of [k, k.replace(/s$/, ''), k.replace(/es$/, ''), k.replace(/as$/, 'a'), k.replace(/is$/, 'i')]) { if (gloss[c]) return c; if (glossAlias[c]) return glossAlias[c]; }
  return null;
}
const DIA = /[āīūṛṝḷṣṇśṁṅñḥṭḍĀĪŪṚṢṆŚṬḌ]/;
const WORD = /([A-Za-zāīūṛṝḷṣṇśṁṅñḥṭḍĀĪŪṚṢṆŚṬḌ’'-]*[āīūṛṝḷṣṇśṁṅñḥṭḍĀĪŪṚṢṆŚṬḌ][A-Za-zāīūṛṝḷṣṇśṁṅñḥṭḍĀĪŪṚṢṆŚṬḌ’'-]*)/;
// names on nearly every page, and honorifics: not underlined in running text
const COMMON = new Set('krsna sri srila srimad radha caitanya mahaprabhu bhagavan gauranga vrndavana gosvami prabhupada thakura maharaja bhagavatam srimadbhagavatam gita bhagavadgita radharani nityananda arjuna vyasadeva svami vaisnava vaisnavas'.split(' '));
function glossify(root) {
  if (!root) return;
  getGlossary().then(() => {
    if (!root.isConnected) return;
    const done = new Set();                       // each term once on a page: its first appearance
    for (const el of root.querySelectorAll('.st-pp i, .st-trans i, .st-pp em')) {
      if (el.classList.contains('gl') || el.closest('.st-q') || el.textContent.length > 40) continue;
      const k = glossKey(el.textContent); if (!k || done.has(k)) continue;
      done.add(k);
      el.classList.add('gl'); el.dataset.g = k; el.setAttribute('role', 'button'); el.tabIndex = 0;
    }
    // terms written upright (Śrīla Prabhupāda's purports, the SCS books): a word with diacritics is Sanskrit or
    // Bengali, never English, so such words are looked up too; the names on every page are left alone
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n =>
      n.parentElement.closest('.st-pp, .st-trans') && !n.parentElement.closest('.gl, .st-q, i, em, b, h4, a, button') && DIA.test(n.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
    const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const n of nodes) {
      const parts = n.data.split(WORD); if (parts.length < 2) continue;
      let changed = false;
      const frag = parts.map((w, i) => {
        if (i % 2 === 0 || !DIA.test(w)) return document.createTextNode(w);
        const k = glossKey(w);
        if (!k || done.has(k) || COMMON.has(k)) return document.createTextNode(w);
        done.add(k); changed = true;
        const sp = document.createElement('span'); sp.className = 'gl'; sp.dataset.g = k; sp.setAttribute('role', 'button'); sp.tabIndex = 0; sp.textContent = w;
        return sp;
      });
      if (changed) n.replaceWith(...frag);
    }
  }).catch(() => {});
}
// #gl: every term, A to Z, with a filter
let glLetter = '';
async function showGlossary() {
  remember('#gl');
  body().innerHTML = bar('#study', 'Study') + '<div class="st-page"><p class="sb-msg">Opening the glossary…</p></div>';
  try { await getGlossary(); } catch (e) { body().querySelector('.st-page').innerHTML = '<p class="st-note">The glossary isn\'t on this phone yet. Connect once to fetch it.</p>'; return; }
  const all = Object.entries(gloss).map(([k, e]) => ({ k, t: e[0], d: e[1][0][0], n: e[1].length })).sort((a, b) => a.k.localeCompare(b.k));
  const letters = [...new Set(all.map(x => x.k[0].toUpperCase()))].filter(c => /[A-Z]/.test(c));
  body().innerHTML = bar('#study', 'Study') + `<div class="st-page"><p class="sg-where">Study</p><h2 class="st-h">Glossary</h2><div class="orn" aria-hidden="true">${LOTUS}</div>
    <p class="st-note">${all.length} terms from the glossaries of the Gauḍīya Vedānta Publications books. Tap one for its meanings, the chapters on it, and where the books take it up. In the books, terms like these are underlined: tap them as you read.</p>
    <input class="st-glq" id="st-glq" type="search" placeholder="Filter by term or meaning" aria-label="Filter the glossary" autocomplete="off" autocapitalize="off" spellcheck="false">
    <div class="st-az">${letters.map(c => `<button type="button" data-l="${c}" aria-pressed="${glLetter === c}">${c}</button>`).join('')}</div>
    <div id="st-gll"></div></div>`;
  const list = $('st-gll'), q = $('st-glq');
  const draw = () => {
    const f = fold(q.value), ws = f.split(' ').filter(Boolean);
    let xs = all;
    if (ws.length) xs = all.filter(x => x.k.includes(f) || ws.every(w => (' ' + fold(x.d) + ' ').includes(' ' + w)))
      .sort((a, b) => (b.k.startsWith(f) - a.k.startsWith(f)) || (b.k.includes(f) - a.k.includes(f)) || a.k.localeCompare(b.k));
    else if (glLetter) xs = all.filter(x => x.k[0].toUpperCase() === glLetter);
    else xs = all.filter(x => x.k[0].toUpperCase() === (letters[0] || 'A'));
    list.innerHTML = xs.slice(0, 300).map(x => `<button type="button" class="st-gli gl" data-g="${esc(x.k)}"><b>${esc(x.t)}</b><span>${esc(x.d)}</span></button>`).join('')
      + (xs.length > 300 ? `<p class="st-note">${xs.length - 300} more: type a little more to narrow it.</p>` : '') + (xs.length ? '' : '<p class="sb-msg">No term or meaning has those words.</p>');
  };
  q.addEventListener('input', draw);
  body().querySelector('.st-az').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    glLetter = b.dataset.l; q.value = '';
    body().querySelectorAll('.st-az button').forEach(x => x.setAttribute('aria-pressed', x === b));
    draw();
  });
  if (!glLetter) { glLetter = letters[0]; body().querySelector('.st-az button').setAttribute('aria-pressed', 'true'); }
  draw();
  scrollTo(0, 0); enter(body().querySelector('.st-page'));
}
// "see Sakhī", "(see svarūpa-śakti)": a tap away
const seeLinks = h => h.replace(/\b([Ss]ee(?: also)?) ([^.;:)\]]{2,40}?)(?=[.;:)\]]|$)/g, (m, s, t) => { const k = glossKey(t.replace(/&[^;]+;/g, '')); return k ? `${s} <span class="gl" data-g="${esc(k)}" role="button" tabindex="0">${t}</span>` : m; });
async function showGloss(k) {
  await getGlossary().catch(() => {});
  const e = gloss && gloss[k]; if (!e) return;
  const cat = await getCatalog();
  const title = id => { for (const t of cat.texts) for (const b of t.books) if (b.id === id) return b.title; return id; };
  let pn = $('st-gl');
  if (!pn) {
    pn = document.createElement('div'); pn.id = 'st-gl'; pn.className = 'st-gl'; pn.setAttribute('role', 'dialog'); document.body.appendChild(pn);
    pn.addEventListener('click', ev => {
      if (ev.target.closest('.st-gl-x') || ev.target.closest('.st-gl-ch')) { pn.hidden = true; return; }
      const f = ev.target.closest('.st-gl-find');
      if (f) { pn.hidden = true; query = f.dataset.q; store.set('st-q', query); setScope(null); showAll = ''; SB().go('#study'); if ($('st-q')) { $('st-q').value = query; results(false); } return; }
      const m = ev.target.closest('.st-gl-more'); if (m) { pn.querySelectorAll('.st-gl-d[hidden]').forEach(x => { x.hidden = false; }); m.remove(); }
    });
    document.addEventListener('click', ev => { if (!pn.hidden && !ev.target.closest('#st-gl') && !ev.target.closest('.gl')) pn.hidden = true; }, true);
  }
  const ds = e[1];
  // where the books take it up: chapters named for it, and a search of every book
  let chs = [];
  try {
    const t = await getTitles(), w = ' ' + fold(e[0].replace(/\(.*?\)|,.*$/g, '')) + ' ';
    for (const [id, ts] of Object.entries(t.prose)) ts.forEach((h, i) => { if (i && (' ' + fold(h) + ' ').includes(w)) chs.push({ h: `#b-${id}-${i}`, t: h.replace(/^\d+\.\s*/, ''), s: ts[0] }); });
    for (const [fid, ns] of Object.entries(t.names)) for (const [c, h] of Object.entries(ns)) if ((' ' + fold(h) + ' ').includes(w)) {
      const key = fid.startsWith('sb-') ? `sb-${fid.slice(3)}.${c}` : `${fid}-${c}`; const r = keyRef(key);
      if (r) chs.push({ h: vhref(r), t: h, s: refName(r) });
    }
  } catch (x) {}
  pn.innerHTML = `<div class="st-gl-h"><b>${esc(e[0])}</b><button type="button" class="st-gl-x" aria-label="Close">✕</button></div>
    ${ds.map((d, i) => `<p class="st-gl-d"${i > 1 ? ' hidden' : ''}>${seeLinks(esc(d[0]))}<small> — ${esc(title(d[1]))}</small></p>`).join('')}
    ${ds.length > 2 ? `<button type="button" class="st-gl-more">${ds.length - 2} more from other books</button>` : ''}
    ${chs.length ? `<p class="st-gl-l">Chapters on it</p>${chs.slice(0, 6).map(c => `<a class="st-gl-ch" href="${esc(c.h)}"><b>${esc(c.t)}</b><span>${esc(c.s)}</span></a>`).join('')}` : ''}
    <button type="button" class="st-gl-find" data-q="${esc(e[0])}">Find “${esc(e[0])}” in the books ›</button>`;
  pn.hidden = false; pn.scrollTop = 0;
  if (window.closeOnBack) closeOnBack(pn, () => { pn.hidden = true; });     // the phone's Back closes it, and stays on the page
}
document.addEventListener('click', ev => { const g = ev.target.closest('.gl'); if (g) { ev.preventDefault(); showGloss(g.dataset.g); } });
for (const ev of ['hashchange', 'popstate']) addEventListener(ev, () => { const gp = $('st-gl'); if (gp) gp.hidden = true; });   // other tabs too
document.addEventListener('keydown', ev => { const g = ev.target.closest && ev.target.closest('.gl'); if (g && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); showGloss(g.dataset.g); } });
// ---------- sharing: a card image of a verse or a passage, its link, its text ----------
const pageLink = h => location.origin + location.pathname + h;
// info: { label, title, lines (the verse, may be empty), text, foot, link, copy (all of the text), name (file name) }
async function cardCanvas(info) {
  const W = 1080, H = 1350, P = 96, cs = getComputedStyle(document.documentElement), v = k => cs.getPropertyValue(k).trim();
  const bg = v('--bg') || '#fff', ink = v('--ink') || '#222', acc = v('--acc') || '#a33', soft = v('--soft') || '#666', gold = v('--gold') || acc;
  const SERIF = '"Noto Serif", Georgia, serif', DISP = '"Noto Serif Display", "Noto Serif", Georgia, serif', SANS = '"Noto Sans", system-ui, sans-serif';
  try { await Promise.all([`400 40px ${SERIF}`, `600 40px ${DISP}`, `700 26px ${SANS}`].map(f => document.fonts.load(f, 'Śrī ṛṣṭ ā'))); } catch (e) {}
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  x.strokeStyle = gold; x.lineWidth = 6; x.strokeRect(30, 30, W - 60, H - 60);
  x.lineWidth = 1.5; x.strokeRect(46, 46, W - 92, H - 92);
  const wrap = (t, font, max) => {               // lines of t that fit in max pixels
    x.font = font; const out = [];
    for (const para of String(t).split('\n')) {
      let line = '';
      for (const w of para.split(/\s+/).filter(Boolean)) {
        const tr = line ? line + ' ' + w : w;
        if (x.measureText(tr).width > max && line) { out.push(line); line = w; } else line = tr;
      }
      out.push(line);
    }
    return out;
  };
  // the sizes that fit: the verse and the translation shrink together, down to a floor; past it, the text is cut
  const top = 150, bottom = H - 150;
  let vs = 42, ts = 44, vl, tl, fit, lines = info.lines, need = 0;
  for (;;) {
    vl = lines.flatMap(l => wrap(l, `400 ${vs}px ${SERIF}`, W - 2 * P));
    tl = wrap(info.text, `400 ${ts}px ${SERIF}`, W - 2 * P);
    need = (vl.length ? vl.length * vs * 1.45 + 46 : 0) + tl.length * ts * 1.5;
    fit = need <= bottom - top - 260;
    if (fit) break;
    if (ts <= 32 && lines.length) { lines = []; vs = 42; ts = 40; continue; }   // a long verse: the translation alone, readable
    if (ts <= 27) break;
    ts -= 1; vs = Math.max(28, vs - 1);
  }
  if (!fit) {                                     // still too long: as many lines as fit, then …
    const room = Math.floor((bottom - top - 260 - (vl.length ? vl.length * vs * 1.45 + 46 : 0)) / (ts * 1.5));
    tl = tl.slice(0, Math.max(3, room)); tl[tl.length - 1] = tl[tl.length - 1].replace(/\s*\S*$/, ' …');
  }
  let y = top;
  x.textAlign = 'center'; x.fillStyle = acc; x.font = `700 26px ${SANS}`;
  x.letterSpacing = '4px';
  x.fillText(info.label.toUpperCase().slice(0, 60), W / 2, y); x.letterSpacing = '0px';
  y += 84; x.fillStyle = ink; x.font = `600 ${info.title.length > 34 ? 46 : 60}px ${DISP}`;
  for (const l of wrap(info.title, x.font, W - 2 * P).slice(0, 2)) { x.fillText(l, W / 2, y); y += 66; }
  y -= 20;
  // the ornament: a line, a diamond, a line
  x.strokeStyle = gold; x.lineWidth = 2; x.beginPath(); x.moveTo(P + 60, y); x.lineTo(W / 2 - 22, y); x.moveTo(W / 2 + 22, y); x.lineTo(W - P - 60, y); x.stroke();
  x.fillStyle = gold; x.beginPath(); x.moveTo(W / 2, y - 11); x.lineTo(W / 2 + 11, y); x.lineTo(W / 2, y + 11); x.lineTo(W / 2 - 11, y); x.fill();
  y += 70;
  y += Math.max(0, (bottom - 40 - y - need) / 2) * 0.8;     // the text in the middle of what's left (a little above)
  if (vl.length) {
    x.fillStyle = acc; x.font = `400 ${vs}px ${SERIF}`;
    for (const l of vl) { x.fillText(l, W / 2, y); y += vs * 1.45; }
    y += 46;
  }
  x.textAlign = info.lines.length ? 'left' : 'center'; x.fillStyle = ink; x.font = `400 ${ts}px ${SERIF}`;
  const tx = info.lines.length ? P : W / 2;
  for (const l of tl) { x.fillText(l, tx, y); y += ts * 1.5; }
  // the foot: where it is from
  x.textAlign = 'center'; x.fillStyle = soft; x.font = `400 22px ${SANS}`;
  for (const [i, l] of wrap(info.foot, x.font, W - 2 * P - 40).slice(0, 2).entries()) x.fillText(l, W / 2, H - 126 + i * 30);
  x.fillStyle = gold; x.font = `700 18px ${SANS}`; x.letterSpacing = '3px'; x.fillText('HILO PAÑJIKĀ', W / 2, H - 66); x.letterSpacing = '0px';
  return c;
}
// ---------- Ask Claude: the passage or question, handed to Claude in a new chat (claude.ai/new?q=…) ----------
const ASK_WHO = 'the Gauḍīya Vaiṣṇava ācāryas (Śrīla Prabhupāda\'s books and lectures, Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja\'s books and hari-kathā, and the śāstra they comment on)';
const stripTags = h => String(h).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&[a-z]+;/g, ' ');
const askURL = q => 'https://claude.ai/new?q=' + encodeURIComponent(q.length > 3500 ? q.slice(0, 3500) + '…' : q);
const askPassage = (title, text) => askURL(`I'm studying ${title}.\n\n"${String(text || '').trim().slice(0, 2400)}"\n\nHelp me understand this in the light of ${ASK_WHO}, citing verses and books where you can. My question: `);
const askQuestion = q => askURL(`Help me research this question from the teachings of ${ASK_WHO}, citing verses and books where you can:\n\n${q}`);
// a small, always-visible button under a page's heading (the fuller link stays at the bottom of the page)
const askPill = (href, label) => `<a class="st-askpill" href="${esc(href)}" target="_blank" rel="noopener"><svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5l1.9 6.1 6.1 1.9-6.1 1.9L12 18.5l-1.9-6.1L4 10.5l6.1-1.9z"/><path d="M19 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" opacity=".7"/></svg>${esc(label)}</a>`;
const askLink = (href, label, sub) => `<a class="song st-ask" href="${esc(href)}" target="_blank" rel="noopener"><b>${esc(label)} ↗</b><span>${esc(sub)}</span></a>`;

function sharePanel(info) {
  const old = $('st-share-p'); if (old) { old.remove(); return; }
  const ed = $('st-note-ed'); if (ed) ed.remove();
  const pn = document.createElement('div'); pn.id = 'st-share-p'; pn.className = 'st-note-ed st-share-p';
  const canFiles = !!(navigator.canShare && navigator.share);
  pn.innerHTML = `${info.text ? '<div class="st-card-pv"><p class="st-note">Making the card…</p></div>' : `<p class="st-note">To make a card from this chapter, select a passage first, then tap Share.</p>`}
    <div class="st-share-b">
      ${info.text ? `<button type="button" data-a="img">${canFiles ? 'Share image' : 'Save image'}</button>` : ''}
      <button type="button" data-a="link">Copy link</button><button type="button" data-a="text">Copy text</button>
    </div>
    <div class="rel">${askLink(askPassage(info.title, info.copy), 'Ask Claude about this', info.text ? 'Opens Claude with the passage; add your question' : 'Opens Claude with this page; add your question')}</div>`;
  body().querySelector('.sg-bar').after(pn);
  if (window.closeOnBack) closeOnBack(pn, () => pn.remove());
  let canvas = null, blob = null;
  const ready = info.text ? cardCanvas(info).then(cv => new Promise(res => cv.toBlob(b => res([cv, b]), 'image/png'))).then(([cv, b]) => {
    canvas = cv; blob = b;
    const pv = pn.querySelector('.st-card-pv'); if (!pv) return;
    const img = new Image(); img.alt = 'The card'; img.src = URL.createObjectURL(b); pv.innerHTML = ''; pv.appendChild(img);
  }) : Promise.resolve();
  const say = (btn, t) => { const o = btn.textContent; btn.textContent = t; setTimeout(() => { btn.textContent = o; }, 1600); };
  pn.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.a === 'link') { try { await navigator.clipboard.writeText(info.link); say(b, 'Link copied'); } catch (x) { say(b, 'Couldn\'t copy'); } }
    if (b.dataset.a === 'text') { try { await navigator.clipboard.writeText(info.copy + '\n' + info.link); say(b, 'Copied'); } catch (x) { say(b, 'Couldn\'t copy'); } }
    if (b.dataset.a === 'img') {
      await ready; if (!blob) return;
      const file = new File([blob], info.name + '.png', { type: 'image/png' });
      if (canFiles && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: info.title, text: info.link }); } catch (x) {}
      } else {
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
        say(b, 'Saved');
      }
    }
  });
}
const shareBtn = () => `<button type="button" id="st-share" aria-label="Share: an image, the link or the text"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 10.8l7.4-4.3M8.3 13.2l7.4 4.3"/></svg><span>Share</span></button>`;
// ---------- backup: everything kept on this phone (saved, notes, places, kīrtana lists, settings) in one file ----------
const BAK_SKIP = /^(hvc-data|gg-bookver)$/;          // the calendar's dates come back by themselves
function backupData() {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^(gg-|hvc-)/.test(k) && !BAK_SKIP.test(k)) data[k] = localStorage.getItem(k); }
  return { app: 'hilo-panjika', v: 1, at: new Date().toISOString(), data };
}
async function backupFile(btn) {
  const d = backupData(), day = d.at.slice(0, 10);
  const file = new File([JSON.stringify(d, null, 1)], `hilo-panjika-backup-${day}.json`, { type: 'application/json' });
  store.set('st-bak-at', d.at);
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Hilo Pañjikā backup' }); return; } catch (x) { if (x.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  if (btn) { btn.textContent = 'Saved to Downloads'; setTimeout(() => { btn.textContent = 'Back up now'; }, 2200); }
}
// restore: saved things and lists are joined with what's here, places kept for both; settings come from the file
function restoreData(d) {
  if (!d || d.app !== 'hilo-panjika' || !d.data) throw new Error('not a Hilo Pañjikā backup');
  let n = 0;
  for (const [k, raw] of Object.entries(d.data)) {
    if (!/^(gg-|hvc-)/.test(k) || BAK_SKIP.test(k)) continue;
    let val = raw;
    try {
      const a = JSON.parse(raw), b = JSON.parse(localStorage.getItem(k));
      if (Array.isArray(a) && Array.isArray(b)) {
        const key = x => x && typeof x === 'object' ? (x.k || x.id || JSON.stringify(x)) : JSON.stringify(x);
        const seen = new Set(b.map(key)); val = JSON.stringify([...b, ...a.filter(x => !seen.has(key(x)))]);
      } else if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) val = JSON.stringify({ ...a, ...b });
    } catch (e) {}
    localStorage.setItem(k, val); n++;
  }
  return n;
}
function backupHTML(plain) {
  const at = store.get('st-bak-at', ''), n = marks().length;
  if (plain) return `<section class="st-bak"><h3 class="st-lbl">Backup · ${at ? 'last ' + new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'not yet'}</h3>
    <p class="st-note">Your saved things${n ? ` (${n})` : ''} and their notes, your places in the books, your kīrtana lists and your settings live only in this phone's browser. A backup puts them in one small file: keep it in Drive or email it to yourself. Restoring adds it to what's here, on this phone or a new one.</p>
    <div class="st-share-b"><button type="button" class="st-bak-go" data-a="img">Back up now</button><button type="button" class="st-bak-in">Restore from a file</button></div>
    <input type="file" class="st-bak-file" accept=".json,application/json,text/plain" hidden></section>`;
  return `<details class="st-off st-bak"${store.get('st-bak-open', false) ? ' open' : ''}><summary><span class="st-off-t">Backup</span><span class="st-off-s">${at ? 'last ' + new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'not yet'}</span><span class="pt-chev" aria-hidden="true"></span></summary>
    <p class="st-note">Your saved things${n ? ` (${n})` : ''} and their notes, your places in the books, your kīrtana lists and your settings live only in this phone's browser. A backup puts them in one small file: keep it in Drive or email it to yourself. Restoring adds it to what's here, on this phone or a new one.</p>
    <div class="st-share-b"><button type="button" class="st-bak-go" data-a="img">Back up now</button><button type="button" class="st-bak-in">Restore from a file</button></div>
    <input type="file" class="st-bak-file" accept=".json,application/json,text/plain" hidden>
  </details>`;
}
// ---------- saved: verses and places in chapters, each with a note (kept on this phone) ----------
const marks = () => store.get('st-marks', []);
const MARK_SVG = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 3h12v18l-6-4.5L6 21z"/></svg>';
const markBtn = k => `<button type="button" id="st-mark" class="st-mark" aria-pressed="${marks().some(m => m.k === k)}" aria-label="Save this, with a note">${MARK_SVG}</button>`;
// info: { k, h, t, s } of the page on screen; a chapter's mark keeps the place read (f) and any text selected (q)
function wireMark(info) {
  const b = $('st-mark'); if (!b) return;
  b.addEventListener('click', () => {
    let ms = marks(), m = ms.find(x => x.k === info.k);
    if (!m) {
      const sel = String(getSelection ? getSelection() : '').trim();
      m = { ...info, at: Date.now(), note: '', f: info.h.startsWith('#b-') ? Math.round(readFrac() * 1000) / 1000 : 0, q: sel.slice(0, 600) };
      ms.unshift(m); store.set('st-marks', ms); b.setAttribute('aria-pressed', 'true');
    }
    noteEditor(info.k);
  });
}
function noteEditor(k) {
  const old = $('st-note-ed'); if (old) { old.remove(); return; }
  const m = marks().find(x => x.k === k); if (!m) return;
  const ed = document.createElement('div'); ed.id = 'st-note-ed'; ed.className = 'st-note-ed';
  ed.innerHTML = `<p class="st-note-h">Saved${m.q ? ' · with the passage you selected' : ''}</p>
    <textarea rows="3" placeholder="A note (optional)" aria-label="Note">${esc(m.note || '')}</textarea>
    <div class="st-note-b"><button type="button" data-a="del">Remove</button><span></span><button type="button" data-a="done">Done</button></div>`;
  const bar = body().querySelector('.sg-bar'); bar.after(ed);
  if (window.closeOnBack) closeOnBack(ed, () => { keep(); ed.remove(); });
  const ta = ed.querySelector('textarea');
  const keep = () => { const ms = marks(), x = ms.find(y => y.k === k); if (x) { x.note = ta.value.trim(); store.set('st-marks', ms); } };
  ta.addEventListener('input', keep);
  ed.addEventListener('click', e => {
    const a = e.target.closest('button'); if (!a) return;
    if (a.dataset.a === 'del') { store.set('st-marks', marks().filter(x => x.k !== k)); const mb = $('st-mark'); if (mb) mb.setAttribute('aria-pressed', 'false'); }
    else keep();
    ed.remove();
  });
  if (!m.note) ta.focus({ preventScroll: true });
}
const quoted = q => /^[“"‘']/.test(q) ? q : `“${q}”`;
const markText = m => `${m.t}${m.x ? '\n' + m.x : m.s ? ' — ' + m.s : ''}${m.q ? '\n' + quoted(m.q) : ''}${m.note ? '\nNote: ' + m.note : ''}`;
function savedHTML() {
  const ms = marks(); if (!ms.length) return '';
  const row = m => `<a class="sb-row st-mk" href="${esc(m.h)}" data-k="${esc(m.k)}"><span class="sb-t">${esc(m.t)}</span>${m.s ? `<span class="sb-m">${esc(m.s)}</span>` : ''}${m.q ? `<span class="sb-f st-tr">${esc(quoted(m.q.length > 160 ? m.q.slice(0, 160) + '…' : m.q))}</span>` : ''}${m.note ? `<span class="st-mk-n">${esc(m.note)}</span>` : ''}</a>`;
  return `<details class="st-off st-saved"${store.get('st-saved-open', true) ? ' open' : ''}><summary><span class="st-off-t">Saved</span><span class="st-off-s">${ms.length}</span><span class="pt-chev" aria-hidden="true"></span></summary>
    ${ms.map(row).join('')}<button type="button" class="st-dl st-copy-all">Copy all, with notes</button>
    <p class="st-note st-bak-hint">Kept on this phone only: <b>Backup</b>, at the foot of this page, keeps a copy.</p></details>`;
}
let reading = null;                                     // the chapter on screen: { key, h, t, s }
const readFrac = () => { const m = document.documentElement.scrollHeight - innerHeight; return m > 0 ? Math.min(1, Math.max(0, scrollY / m)) : 0; };
function setReading(r) {
  reading = r;
  if (r) store.set('st-last', { h: r.h, t: r.t, s: r.s, f: (store.get('st-pos', {})[r.key]) || 0 });
}
let posTimer = 0;
addEventListener('scroll', () => {
  if (!reading || !$('view-study') || $('view-study').hidden) return;
  clearTimeout(posTimer);
  posTimer = setTimeout(() => {
    if (!reading) return;
    const pos = store.get('st-pos', {}), f = Math.round(readFrac() * 1000) / 1000;
    pos[reading.key] = f;
    const keys = Object.keys(pos); if (keys.length > 300) delete pos[keys[0]];     // the oldest places go
    store.set('st-pos', pos);
    store.set('st-last', { h: reading.h, t: reading.t, s: reading.s, f });
  }, 350);
}, { passive: true });
const bar = (back, label, extra = '') => `<div class="sg-bar"><a class="sg-back" href="${back}"><span>‹ ${esc(label)}</span></a><span class="sg-sp"></span>${extra}</div>`;
const vhref = r => `#v-${r.key}`;
const verseRow = (r, text, cls = '') => `<a class="sb-row" href="${vhref(r)}"><span class="sb-t">${esc(refShort(r))}</span><span class="sb-f${cls}">${esc(text)}</span></a>`;
function songRow(r) {
  const s = r.p.s;
  return `<a class="sb-row" href="#song-${s.id}"><span class="sb-t">${esc(s.title)}</span><span class="sb-f${r.verse ? '' : ' st-tr'}">${esc(r.text)}</span><span class="sb-m">Gīti-guccha · ${esc(s.by[0] || s.part)} · p. ${s.page}</span></a>`;
}

function drawScope() {
  const el = $('st-scope'); if (!el) return;
  el.hidden = !scope;
  el.innerHTML = scope ? `<span>Searching in <b>${esc(scope.label)}</b></span><button type="button" aria-label="Search all the books">All books ✕</button>` : '';
  const q = $('st-q'); if (q) q.placeholder = scope ? 'Words to search in ' + scope.label : 'Verse (SB 1.2.6) or words';
  const t = $('st-tools'); if (t) document.documentElement.style.setProperty('--tools-h', t.offsetHeight + 'px');
}
// a "Search in …" link on a book's pages: opens the Study page searching only there
const scopeLink = (kind, id, label) => `<button type="button" class="st-in" data-kind="${kind}" data-id="${esc(id)}" data-label="${esc(label)}"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg>Search in ${esc(label)}</button>`;
async function showHome() {
  remember('#study');
  const out = body();
  if (!$('st-tools')) {
    out.innerHTML = `<div class="sb-tools" id="st-tools">
      <input id="st-q" type="search" enterkeyhint="search" placeholder="Verse (SB 1.2.6), words, or a question" aria-label="Look up a verse or search" autocomplete="off" autocapitalize="off" spellcheck="false">
      <div class="st-scope" id="st-scope"></div>
    </div><div id="st-res"></div>`;
    $('st-scope').addEventListener('click', e => { if (e.target.closest('button')) { setScope(null); drawScope(); results(false); $('st-q').focus(); } });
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
  drawScope();
  await results(false);
  scrollTo(0, homeY);
  const t = $('st-tools');
  if (t) document.documentElement.style.setProperty('--tools-h', t.offsetHeight + 'px');
}

let searchRun = 0;
// "Show all" inside an open part of the results
const moreClick = e => { const b = e.target.closest('.st-more'); if (b) { showAll = b.dataset.all; results(true); } };
async function results(typing) {
  const res = $('st-res'); if (!res) return;
  $('view-study').classList.toggle('compact', !!query.trim());
  const q = query.trim(), run = ++searchRun;
  if (!q && scope) { res.innerHTML = `<p class="sb-msg">Type words to search in ${esc(scope.label)}: its translations${scopeFiles() && scopeFiles().length <= 4 ? ', purports and chapters' : ', and the purports of its books saved on this phone'}.</p>`; return; }
  if (!q) { const h = await homeHTML(); if (run === searchRun) res.innerHTML = h; return; }   // a search typed meanwhile wins
  const r = parseRef(q, true);
  let html = '';
  if (r && !scope) {
    html += `<h3 class="sb-part">Verse</h3><a class="sb-row" href="${vhref(r)}"><span class="sb-t">${esc(refName(r))}</span><span class="sb-m">${fileOf(r) ? 'Open the verse' : 'Where to read it, and what cites it'}</span></a>`;
    res.innerHTML = html;
    return;
  }
  if (!index) res.innerHTML = '<p class="sb-msg">Searching…</p>';   // the first search loads the index
  const found = await search(q);
  if (run !== searchRun) return;     // a newer search started
  const cap = (arr, id, row) => {
    const n = showAll === id ? arr.length : 30;
    return arr.slice(0, n).map(row).join('') + (arr.length > n ? `<button type="button" class="st-more" data-all="${id}">Show all ${arr.length}</button>` : '');
  };
  // one part per book: the translations of each verse book, then the purports and chapters of the books on the phone,
  // then the songbook
  const groups = [];
  try { await getGlossary(); } catch (e) {}
  const gk = !scope && glossKey(q);
  if (gk) groups.push({ key: 'gloss', title: 'Glossary', sub: gloss[gk][0], n: 1,
    rows: () => `<button type="button" class="sb-row gl st-gl-row" data-g="${esc(gk)}"><span class="sb-t">${esc(gloss[gk][0])}</span><span class="sb-f">${esc(gloss[gk][1][0][0].slice(0, 160))}${gloss[gk][1][0][0].length > 160 ? '…' : ''}</span><span class="sb-m">Tap for ${gloss[gk][1].length > 1 ? 'all ' + gloss[gk][1].length + ' definitions' : 'the definition'}</span></button>` });
  const vqs = scope ? [] : await vqTopics(q);
  if (run !== searchRun) return;
  if (vqs.length) groups.push({ key: 'vq', title: 'Śrīla Prabhupāda on this topic', sub: 'From Vaniquotes', n: vqs.length,
    rows: () => cap(vqs, 'vq', ([i, t, n]) => `<a class="sb-row" href="#vq-${i}"><span class="sb-t">${esc(t)}</span><span class="sb-m">${n} quote${n > 1 ? 's' : ''}</span></a>`) });
  if (found.titles.length) groups.push({ key: 'titles', title: 'Books and chapters', sub: 'Titles that match', n: found.titles.length,
    rows: () => cap(found.titles, 'titles', x => `<a class="sb-row" href="${x.href}"><span class="sb-t">${esc(x.t)}</span><span class="sb-m">${esc(x.sub)}</span></a>`) });
  const NAME = { bg: 'Bhagavad-gītā As It Is', gbg: 'Bhagavad-gītā with Sārārtha-varṣiṇī', sgita: 'Bhagavad-gītā: The Hidden Treasure' };
  for (const b of ['bg', 'gbg', 'sgita', 'sb', 'cc', 'iso', 'noi']) if (found[b].length)
    groups.push({ key: b, title: NAME[b] || BOOKS[b].n, sub: 'Verses and translations', n: found[b].length, rows: () => cap(found[b], b, x => verseRow(x.v.ref, x.text, x.sanskrit ? '' : ' st-tr')) });
  const byBook = new Map();
  for (const x of found.purports) { const k = x.v.ref.b; if (!byBook.has(k)) byBook.set(k, []); byBook.get(k).push(x); }
  for (const [k, arr] of byBook)
    groups.push({ key: 'pp-' + k, title: NAME[k] || BOOKS[k].n, sub: k === 'gbg' || k === 'sgita' ? 'In the commentaries' : 'In the purports', n: arr.length, rows: () => cap(arr, 'pp-' + k, x => verseRow(x.v.ref, x.text, ' st-tr')) });
  const byProse = new Map();
  for (const x of found.books) { if (!byProse.has(x.id)) byProse.set(x.id, []); byProse.get(x.id).push(x); }
  for (const [k, arr] of byProse)
    groups.push({ key: 'bk-' + k, title: arr[0].title, sub: 'In its chapters', n: arr.length, rows: () => cap(arr, 'bk-' + k, x => `<a class="sb-row" href="#b-${x.id}-${x.n}"><span class="sb-t">${esc(x.ch)}</span><span class="sb-f st-tr">${esc(x.text)}</span></a>`) });
  if (found.songs.length) groups.push({ key: 'songs', title: 'Śrī Gauḍīya Gīti-guccha', sub: 'Songs', n: found.songs.length, rows: () => cap(found.songs, 'songs', songRow) });
  // the first part is open, unless one the reader opened is still there
  if (!groups.some(g => g.key === openPart.results)) openPart.results = groups.length ? groups[0].key : null;
  if (groups.length) {
    const total = groups.reduce((a, g) => a + g.n, 0);
    html += `<p class="st-count">${total} found in ${groups.length} book${groups.length > 1 ? 's' : ''}${found.purports.length || found.books.length ? '' : ' · purports and chapters are searched in the books saved on this phone'}</p>`
      + partsHTML('results', groups.map(g => partHTML('results', g.key, g.title, g.sub, g.n, g.rows())));
  }
  if (found.offline) html = `<p class="st-note">The books' search index isn't on this phone yet, so only the songbook was searched. Connect once to search the books.</p>` + html;
  if (!html) html = `<p class="sb-msg">Nothing found for “${esc(q)}”. Sanskrit can be typed without diacritics (karmany evadhikaras te); English words search the translations and the songbook.</p>`;
  // a question, or a few words: Claude can think it through with the passages in front of you
  if (q.trim().split(/\s+/).length >= 3 || /\?\s*$/.test(q)) html += `<div class="rel st-askq">${askLink(askQuestion(q.trim()), 'Ask Claude this question', 'Opens Claude with your question, to research it from the ācāryas\' teachings')}</div>`;
  res.innerHTML = html;
  res.onclick = moreClick;
  if (!typing) enter(res);
}

async function homeHTML() {
  const ex = ['BG 2.47', 'SB 1.2.6', 'CC Madhya 22.1', 'Īśo 1', 'kṛṣṇa-prema', 'surrender', 'holy name'];
  let l = null;
  try { l = await getList(); } catch (e) {}
  const cat = await getCatalog();
  const last = store.get('st-last', null);
  const cont = last && last.h ? `<a class="st-cont" href="${esc(last.h)}"><small>Continue reading${last.f > 0.02 ? ` · ${Math.round(last.f * 100)}%` : ''}</small><b>${esc(last.t)}</b><span>${esc(last.s || '')}</span></a>` : '';
  const view = libView();
  const off = l ? await offCount(l) : null;
  const bak = store.get('st-bak-at', '');
  return cont + `<div class="st-ex" aria-label="Examples">${ex.map(x => `<button type="button" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</div>
    ${savedHTML()}
    <h3 class="sb-part">Library</h3>
    <div class="st-seg" role="group" aria-label="Arrange the library">${LIB_VIEWS.map(([k, n]) => `<button type="button" data-view="${k}" aria-pressed="${k === view}">${n}</button>`).join('')}</div>
    <div id="st-lib-list">${libHTML(cat, view)}</div>
    <a class="sb-row st-gg" href="#gl"><span class="sb-t">Glossary</span><span class="sb-m">Sanskrit and Bengali terms, from the glossaries of the Gauḍīya Vedānta Publications books</span></a>
    <a class="sb-row st-gg" href="#songs"><span class="sb-t">Śrī Gauḍīya Gīti-guccha</span><span class="sb-m">Searched together with the books · in the Songbook tab</span></a>
    <a class="sb-row st-gg" href="#off"><span class="sb-t">Saving offline and backup</span><span class="sb-m">${off ? `${off.saved} of ${off.total} saved on this phone` : 'Read with no connection; keep your notes safe'} · ${bak ? 'backed up ' + new Date(bak).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'not backed up yet'}</span></a>
    <p class="sb-credit">${LIB_CREDIT}</p>`;
}
const LIB_CREDIT = 'Books by His Divine Grace A. C. Bhaktivedanta Swami Prabhupāda, © The Bhaktivedanta Book Trust International, used with permission; text of the original editions from Vedabase Original (vedabase.cc); his lectures transcribed by Vanisource (vanisource.org), used with permission. Hari-kathā of Śrīla Nārāyaṇa Gosvāmī Mahārāja from purebhakti.com, used with permission. Books of Gauḍīya Vedānta Publications, CC BY-ND 4.0, used unchanged and with permission.';
// ---------- the library, three ways in: by text, by teacher, by kind ----------
const LIB_VIEWS = [['text', 'By text'], ['teacher', 'By teacher'], ['kind', 'By kind']];
const libView = () => { const v = store.get('st-view', 'text'); return LIB_VIEWS.some(x => x[0] === v) ? v : 'text'; };
// Śrīla Prabhupāda's lecture transcripts: which text each volume belongs with
const LEC_TEXT = id => /^lecbg/.test(id) ? 'bg' : /^lecsb/.test(id) ? 'sb' : /^leccc/.test(id) ? 'cc' : /^lecnod/.test(id) ? 'brs' : /^lecisobs/.test(id) ? 'iso' : null;
const lecBooks = cat => ((cat.texts.find(t => t.id === 'lec') || {}).books || []);
const hkBooks = cat => ((cat.texts.find(t => t.id === 'hk') || {}).books || []);
// Śrīla Prabhupāda's conversations and letters (build-talks.py), each in books by year
const cvBooks = cat => ((cat.texts.find(t => t.id === 'conv') || {}).books || []);
const ltBooks = cat => ((cat.texts.find(t => t.id === 'letters') || {}).books || []);
const yearRows = bs => bs.map(b => `<a class="sb-row st-bk" href="${bookHref(b.id)}"><span class="sb-t">${esc(b.title.replace(/^(Conversations and morning walks|Letters), /, ''))}</span><span class="sb-m">${esc(b.by)}</span></a>`).join('');
const SEP_TEXTS = ['lec', 'hk', 'rays', 'conv', 'letters'];
const OTHER_BOOKS = ['orig', 'acarya', 'nmt', 'lives', 'dhama'];       // books not on one text: 'Other books' in By text, 'More books' when saving                       // talks: listed by teacher and by kind, not as a text
const TEACHERS = [
  ['Śrīla A. C. Bhaktivedānta Swami Prabhupāda', /Prabhupāda/],
  ['Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja', /Nārāyaṇa Gosvāmī/],
  ['Śrīla Bhakti Rakṣaka Śrīdhara Mahārāja', /Śrīdhara Mahārāja|Chaitanya Sāraswat/],
  ['Śrīla Bhakti Sundar Govinda Mahārāja', /Govinda Mahārāja/],
  ['Śrīla Bhaktivinoda Ṭhākura', /Bhaktivinoda/],
  ['Śrīla Viśvanātha Cakravartī Ṭhākura', /Viśvanātha/],
];
const KINDS = [
  ['translation', 'Translations with purports', b => b.kind === 'translation', 'The texts themselves, verse by verse'],
  ['commentary', 'Commentaries', b => b.kind === 'commentary', 'A text with an ācārya\'s commentary'],
  ['study', 'Summaries and studies', b => /^(summary|focus|related)$/.test(b.kind), 'On a text, a chapter or a verse'],
  ['original', 'Original works', b => b.kind === 'original', 'Books in their own right'],
  ['talks', 'Talks in book form', b => b.kind === 'lectures', 'Talks on a text, gathered into books'],
  ['magazine', 'Rays of the Harmonist', b => b.kind === 'magazine', 'The journal Śrīla Nārāyaṇa Gosvāmī Mahārāja founded, issue by issue'],
];
const sameTitle = (a, b) => { const x = fold(a).replace(/\b(sri|srimad)\b/g, '').trim(), y = fold(b).replace(/\b(sri|srimad)\b/g, '').trim(); return x.includes(y) || y.includes(x); };
function bookRow(b, textTitle, noBy) {
  const sub = [noBy ? '' : b.by, BOOK_META[b.id] || '', b.covers ? coversText(b.covers) : '', textTitle && !sameTitle(b.title, textTitle) ? 'on ' + textTitle : ''].filter(Boolean).join(' · ');
  return b.have ? `<a class="sb-row st-bk" href="${bookHref(b.id)}"><span class="sb-t">${esc(b.title)}</span><span class="sb-m">${esc(sub)}</span></a>`
    : `<div class="sb-row st-bk st-soon"><span class="sb-t">${esc(b.title)}</span><span class="sb-m">${esc(sub)} · coming</span></div>`;
}
const lecRows = bs => bs.map(b => `<a class="sb-row st-bk" href="${bookHref(b.id)}"><span class="sb-t">${esc(b.title.replace(/^Lectures on (the )?/, ''))}</span><span class="sb-m">${esc(b.by)}</span></a>`).join('');
const hkBookRows = bs => bs.map(b => `<a class="sb-row st-bk" href="${bookHref(b.id)}"><span class="sb-t">${esc(b.title.replace(/^Hari-kathā, /, ''))}</span><span class="sb-m">${esc(b.by)}</span></a>`).join('');
const lecCount = bs => bs.reduce((a, b) => a + (parseInt(b.by) || 0), 0);
function libHTML(cat, view) {
  const all = cat.texts.filter(t => !['lec', 'hk', 'conv', 'letters'].includes(t.id)).flatMap(t => t.books.map(b => ({ b, t })));
  const lec = lecBooks(cat), hk = hkBooks(cat), cv = cvBooks(cat), lt = ltBooks(cat);
  if (view === 'teacher') {
    const used = new Set();
    const parts = TEACHERS.map(([name, re]) => {
      const mine = all.filter(x => re.test(x.b.by || ''));
      mine.forEach(x => used.add(x.b.id));
      const groups = KINDS.map(([, n, f]) => [n, mine.filter(x => f(x.b))]).filter(g => g[1].length);
      const ls = /Prabhupāda/.test(name) ? lec : [], hs = /Nārāyaṇa/.test(name) ? hk : [];
      const cs = /Prabhupāda/.test(name) ? cv : [], ws = /Prabhupāda/.test(name) ? lt : [];
      if (!mine.length && !ls.length && !hs.length) return '';
      const rows = groups.map(([n, xs]) => `<h4 class="st-grp">${esc(n)}</h4>` + xs.map(x => bookRow(x.b, x.t.title, !/·/.test(x.b.by || ''))).join('')).join('') +
        (ls.length ? `<h4 class="st-grp">Lectures · ${lecCount(ls)} transcripts, with recordings</h4>${lecRows(ls)}` : '') +
        (hs.length ? `<h4 class="st-grp">Hari-kathā · ${lecCount(hs)} talks</h4>${hkBookRows(hs)}` : '') +
        (cs.length ? `<h4 class="st-grp">Conversations and morning walks · ${lecCount(cs)}, by year</h4>${yearRows(cs)}` : '') +
        (ws.length ? `<h4 class="st-grp">Letters · ${lecCount(ws)}, by year</h4>${yearRows(ws)}` : '');
      return partHTML('lib', 'who-' + name, name, groups.map(g => g[0]).concat(ls.length ? ['Lectures'] : [], hs.length ? ['Hari-kathā'] : [], cs.length ? ['Conversations'] : [], ws.length ? ['Letters'] : []).join(' · '), mine.length + ls.length + hs.length + cs.length + ws.length, rows);
    });
    const rest = all.filter(x => !used.has(x.b.id));
    if (rest.length) parts.push(partHTML('lib', 'who-other', 'The Gosvāmīs and other ācāryas', 'In the translations of Gauḍīya Vedānta Publications', rest.length, rest.map(x => bookRow(x.b, x.t.title)).join('')));
    return partsHTML('lib', parts.filter(Boolean));
  }
  if (view === 'kind') {
    const parts = KINDS.map(([k, n, f, sub]) => {
      const xs = all.filter(x => f(x.b));
      return xs.length ? partHTML('lib', 'kind-' + k, n, sub, xs.length, xs.map(x => bookRow(x.b, x.t.title)).join('')) : '';
    });
    if (hk.length) parts.push(partHTML('lib', 'kind-hk', 'Hari-kathā', `${lecCount(hk)} talks of Śrīla Nārāyaṇa Gosvāmī Mahārāja`, hk.length, hkBookRows(hk)));
    if (lec.length) parts.push(partHTML('lib', 'kind-lec', 'Śrīla Prabhupāda\'s lectures', `${lecCount(lec)} transcripts, with recordings`, lec.length, lecRows(lec)));
    if (cv.length) parts.push(partHTML('lib', 'kind-cv', 'Śrīla Prabhupāda\'s conversations', `${lecCount(cv)} conversations, morning walks and interviews`, cv.length, yearRows(cv)));
    if (lt.length) parts.push(partHTML('lib', 'kind-lt', 'Śrīla Prabhupāda\'s letters', `${lecCount(lt)} letters, by year`, lt.length, yearRows(lt)));
    return partsHTML('lib', parts.filter(Boolean));
  }
  // by text: each main text with its editions, commentaries and studies, and Śrīla Prabhupāda's lectures on it
  // books that aren't on one text (original works, lives, holy places …) come last, together, by their group
  const others = cat.texts.filter(t => OTHER_BOOKS.includes(t.id) && t.books.length);
  const otherPart = others.length ? partHTML('texts', 'other', 'Other books', others.map(t => t.title).join(' · '), others.reduce((a, t) => a + t.books.length, 0),
    others.map(t => `<h4 class="st-grp">${esc(t.title)}</h4>` + t.books.map(b => bookRow(b)).join('')).join('')) : '';
  return partsHTML('texts', cat.texts.filter(t => !SEP_TEXTS.includes(t.id) && !OTHER_BOOKS.includes(t.id)).map(t => {
    const ls = lec.filter(b => LEC_TEXT(b.id) === t.id);
    const have = t.books.filter(b => b.have).length;
    const sub = [t.by, have === t.books.length ? `${have} ${have > 1 ? 'books' : 'book'}` : `${have} of ${t.books.length} ready`, ls.length ? 'lectures' : ''].filter(Boolean).join(' · ');
    if (t.books.length === 1 && !ls.length) {         // one book: no folding to open, straight to it
      const b = t.books[0];
      return b.have ? `<div class="pt st-one"><a class="pt-h" href="${bookHref(b.id)}"><span class="pt-txt"><span class="pt-n">${esc(t.title)}</span><span class="pt-s">${esc([t.by, !sameTitle(b.title, t.title) ? b.title : '', b.by].filter((x, i, a) => x && a.indexOf(x) === i).join(' · '))}</span></span><span class="pt-go" aria-hidden="true">›</span></a></div>` : '';
    }
    return partHTML('texts', t.id, t.title, sub, t.books.length + ls.length, textRows(t) + (ls.length ? `<h4 class="st-grp">Śrīla Prabhupāda's lectures</h4>${lecRows(ls)}` : ''));
  }).concat(otherPart ? [otherPart] : []));
}
async function offCount(l) {                           // the same reckoning as the saving page: this version of each file
  const cat = await getCatalog().catch(() => null);
  if (!cat) return null;
  const { on } = await offGroups(l, cat);
  return { saved: [l.index, ...l.files].filter(on).length, total: l.files.length + 1 };
}
// ---------- #off: saving offline, and backup ----------
// The files in the library's own groups (each main text, then the lectures, the hari-kathā and the magazine), each group
// folding open to its files, with its size and a button to save it all.
const headOf = new Map();                              // a file in a mixed group: the heading it goes under
async function offGroups(l, cat) {
  const done = new Set(), groups = [];
  for (const t of cat.texts) {
    const fs = l.files.filter(f => t.books.some(b => b.id === f.book || b.id === f.id) && !done.has(f.id));
    if (!fs.length) continue;
    fs.forEach(f => done.add(f.id));
    // the three great texts, the talks and the magazine on their own; the smaller texts together
    if (['bg', 'sb', 'cc', 'hk', 'lec', 'conv', 'letters'].includes(t.id)) groups.push({ id: t.id, title: t.title, files: fs });
    else if (OTHER_BOOKS.includes(t.id) || t.id === 'rays') {     // original works, lives, the magazine …: one group
      let bk = groups.find(g => g.id === 'books');
      if (!bk) groups.push(bk = { id: 'books', title: 'More books', sub: [], files: [] });
      bk.files.push(...fs); bk.sub.push(t.title); fs.forEach(f => headOf.set(f.id, t.title));
    } else {
      let more = groups.find(g => g.id === 'more');
      if (!more) groups.push(more = { id: 'more', title: 'More texts', sub: [], files: [] });
      more.files.push(...fs); more.sub.push(t.title.replace(/^Śrī (Śrī )?/, '')); fs.forEach(f => headOf.set(f.id, t.title));
    }
  }
  const more = groups.find(g => g.id === 'more');
  if (more) more.title = `More texts: ${more.sub.slice(0, 3).join(', ')} and others`;
  const bk = groups.find(g => g.id === 'books');
  if (bk) bk.title = `More books: ${bk.sub.slice(0, 2).join(', ')} and others`;
  // the talks last, after the books
  groups.sort((a, b) => ['hk', 'lec', 'conv', 'letters'].includes(a.id) - ['hk', 'lec', 'conv', 'letters'].includes(b.id));
  const keys = new Set();
  try { for (const k of await (await caches.open(OFFLINE)).keys()) { const u = new URL(k.url); keys.add(u.pathname.split('/').pop() + u.search); } } catch (e) {}
  const on = f => keys.has(urlOf(f).split('/').pop());
  return { groups, on };
}
const kbOf = fs => fs.reduce((a, f) => a + (f.kb || 0), 0);
const fileLabel = f => f.book === 'bg' ? 'Bhagavad-gītā As It Is' : f.book === 'gbg' ? 'With Sārārtha-varṣiṇī' : f.book === 'sb' || f.book === 'cc' ? f.title.replace(/^.*?, /, '') : f.title.replace(/^(Lectures on (the )?|Hari-kathā, |Rays of the Harmonist, |Conversations and morning walks, |Letters, )/, '');
async function showOffline() {
  remember('#off');
  const out = body(), y = location.hash === '#off' && $('st-offp-mark') ? scrollY : 0;
  let l = null;
  try { l = await getList(); } catch (e) {}
  const cat = await getCatalog().catch(() => null);
  let parts = '', head = '', savedN = 0, total = 0;
  if (l && cat) {
    const { groups, on } = await offGroups(l, cat);
    const books = groups.filter(g => !['lec', 'hk', 'conv', 'letters'].includes(g.id)).flatMap(g => g.files);
    const idxOn = on(l.index);
    total = l.files.length + 1; savedN = idxOn + l.files.filter(on).length;
    head = `<div class="st-lib"><div><b>Search index</b><small>Every verse and translation · ${mb(l.index.kb)}${idxOn ? ' · kept automatically once you search' : ''}</small></div>
      <button type="button" class="st-dl" data-id="index" aria-pressed="${idxOn}">${idxOn ? 'Saved ✓' : 'Save offline'}</button></div>
      <button type="button" class="st-dl st-all" data-id="all">${books.every(on) && idxOn ? 'Every book saved ✓' : `Save every book · ${mb(kbOf(books) + l.index.kb)}`}</button>
      <p class="st-note">Every book leaves out the lectures, hari-kathā, conversations and letters, which are larger: save them from their own groups below.</p>`;
    parts = partsHTML('off', groups.map(g => {
      const n = g.files.filter(on).length, kb = kbOf(g.files);
      const rows = (g.files.length > 1 ? `<button type="button" class="st-dl st-all st-grp-all" data-id="grp:${esc(g.id)}">${n === g.files.length ? 'All saved ✓' : `Save all ${g.files.length} · ${mb(kb)}`}</button>` : '') +
        g.files.map((f, i) => (headOf.has(f.id) && headOf.get(f.id) !== headOf.get((g.files[i - 1] || {}).id) ? `<h4 class="st-grp">${esc(headOf.get(f.id))}</h4>` : '') + `<div class="st-lib"><div><b>${esc(fileLabel(f))}</b><small>${f.count} ${f.kind === 'prose' ? (isLec(f) ? 'lectures' : isHk(f) ? 'talks' : /^cv/.test(f.id) ? 'conversations' : /^lt/.test(f.id) ? 'letters' : 'chapters') : 'verses'} · ${mb(f.kb)}</small></div>
          <button type="button" class="st-dl" data-id="${f.id}" aria-pressed="${on(f)}">${on(f) ? 'Saved ✓' : 'Save offline'}</button></div>`).join('');
      return partHTML('off', g.id, g.title, `${n ? `${n} of ${g.files.length} saved` : g.files.length + (g.files.length > 1 ? ' files' : ' file')} · ${mb(kb)}`, n === g.files.length ? '✓' : '', rows);
    }));
  }
  out.innerHTML = bar('#study', 'Study') + `<article class="sg st-offp" id="st-offp-mark">
    <header class="sg-h"><h2>Saving and backup</h2><div class="orn" aria-hidden="true">${LOTUS}</div></header>
    ${backupHTML(true)}
    <h3 class="st-lbl">Offline${l ? ` · ${savedN} of ${total} saved` : ''}</h3>
    <p class="st-note">Books open online as you read. Save them here to read and search them with no connection; a saved book's purports and chapters are searched too. Tap <b>Saved ✓</b> to take a book off the phone again.</p>
    ${l ? head + parts : '<p class="st-note">Connect to the internet to see the library.</p>'}
  </article>`;
  if (y) scrollTo(0, y); else { scrollTo(0, 0); enter(out.querySelector('.st-offp')); }
}
// ---------- folding lists (the Books list, search results, a verse's citations): each part opens like the songbook's ----------
// A list is <div class="pts st-pts" data-kind="…">, its parts <section class="pt" data-key="…">. One part of a list is
// open at a time. Rows are drawn when a part opens; partRows keeps them from when the list was drawn.
const partRows = new Map();
const openPart = { texts: store.get('st-open', null) };
const remembered = { texts: v => store.set('st-open', v) };
function partHTML(kind, key, title, sub, count, rows) {
  partRows.set(kind + '|' + key, rows);
  const isOpen = openPart[kind] === key;
  return `<section class="pt${isOpen ? ' open' : ''}" data-key="${esc(key)}">
    <button type="button" class="pt-h" aria-expanded="${isOpen}">
      <span class="pt-txt"><span class="pt-n">${esc(title)}</span>${sub ? `<span class="pt-s">${esc(sub)}</span>` : ''}</span>
      <span class="pt-c">${count}</span><span class="pt-chev" aria-hidden="true"></span>
    </button>
    <div class="pt-b">${isOpen ? rows : ''}</div>
  </section>`;
}
const partsHTML = (kind, items) => `<div class="pts st-pts" data-kind="${kind}">${items.join('')}</div>`;
// the Books list: each main text with its translations, commentaries, summaries and focus books
const BOOK_META = { bg: 'Original edition, 1972', gbg: 'Gauḍīya Vedānta Publications, 2015', sgita: 'Śrī Chaitanya Sāraswat Maṭh', sb: 'Cantos 1–10 · original editions', cc: 'Original edition, 1975' };
function textRows(t) {
  return (t.books.some(b => b.have) ? scopeLink('text', t.id, t.title) : '') + t.books.map(b => {
    const sub = [b.by, BOOK_META[b.id] || '', b.covers ? coversText(b.covers) : ''].filter(Boolean).join(' · ');
    return b.have ? `<a class="sb-row st-bk" href="${bookHref(b.id)}"><span class="sb-t">${esc(b.title)}</span><span class="sb-m">${esc(sub)}</span></a>`
      : `<div class="sb-row st-bk st-soon"><span class="sb-t">${esc(b.title)}</span><span class="sb-m">${esc(sub)} · coming</span></div>`;
  }).join('');
}
// Nothing animates height: rows fade, and the headings below glide to their new places, while the tapped heading
// stays where it was on screen (as in the songbook).
const MOVE = MOTION.fold, OPEN = MOTION.fold;
const onScreen = el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
function glide(list, change) {
  const secs = [...list.querySelectorAll(':scope > .pt')];
  // whatever follows the list on the page glides too
  const after = [];
  for (let n = list.nextElementSibling; n && after.length < 6; n = n.nextElementSibling) after.push(n);
  const was = new Map([...secs, ...after].map(x => [x, x.getBoundingClientRect().top]));
  change();
  if (RM()) return [];
  // as in the songbook: headings that come into view glide in from the edge instead of appearing at once
  const out = [], H = innerHeight;
  for (const [x, y] of was) {
    const r = x.getBoundingClientRect(), now = r.top;
    if (r.bottom < 0 || now > H) continue;
    let dy = y - now;
    if (y > H) dy = Math.min(dy, H - now + 24);
    if (y + r.height < 0) dy = Math.max(dy, -now - r.height - 24);
    if (Math.abs(dy) > 1) out.push(x.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: MOVE, easing: EASE }));
  }
  return out;
}
const fadeRows = el => !el || RM() || !onScreen(el) || !el.children.length ? Promise.resolve()
  : el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: MOTION.out, easing: MOTION.easeOut }).finished.catch(() => {});
let partBusy = false;
async function togglePart(sec) {
  if (partBusy) return;
  partBusy = true;
  try {
    const list = sec.parentElement, kind = list.dataset.kind, key = sec.dataset.key, wasOpen = openPart[kind] === key;
    const sticky = $('st-tools') && !$('st-tools').closest('[hidden]') ? $('st-tools').offsetHeight : 0;
    const th = body().querySelector('.sg-bar') ? body().querySelector('.sg-bar').offsetHeight : sticky;
    const pinned = wasOpen && sec.getBoundingClientRect().top < th;
    const before = sec.getBoundingClientRect().top;
    const keep = () => { const want = pinned ? th : Math.max(before, th), top = sec.getBoundingClientRect().top; if (Math.abs(top - want) > .5) scrollTo(0, scrollY + top - want); };
    const other = !wasOpen && openPart[kind] != null ? [...list.children].find(x => x.dataset.key === openPart[kind]) : null;
    openPart[kind] = wasOpen ? null : key;
    if (remembered[kind]) remembered[kind](openPart[kind]);
    const btn = sec.querySelector('.pt-h'), b = sec.querySelector('.pt-b');
    const empty = el => { if (!el) return; el.innerHTML = ''; el.getAnimations().forEach(a => a.cancel()); };
    if (wasOpen) {
      sec.classList.remove('open'); btn.setAttribute('aria-expanded', 'false');
      if (pinned) { empty(b); keep(); return; }
      await fadeRows(b);
      await Promise.all(glide(list, () => { empty(b); keep(); }).map(a => a.finished.catch(() => {})));
      return;
    }
    if (other) { other.classList.remove('open'); other.querySelector('.pt-h').setAttribute('aria-expanded', 'false'); }
    sec.classList.add('open'); btn.setAttribute('aria-expanded', 'true');
    if (other) await fadeRows(other.querySelector('.pt-b'));
    const moves = glide(list, () => { if (other) empty(other.querySelector('.pt-b')); if (b) b.innerHTML = partRows.get(kind + '|' + key) || ''; keep(); });
    if (!RM() && b) moves.push(b.animate([{ opacity: 0, transform: 'translateY(-14px)' }, { opacity: 1, transform: 'none' }], { duration: OPEN, easing: EASE }));
    await Promise.all(moves.map(a => a.finished.catch(() => {})));
  } finally { partBusy = false; }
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
const isLec = f => /^lec/.test(f.id), isHk = f => /^hk/.test(f.id), isTalk = f => /^(cv|lt)\d|^(cv|lt)undated/.test(f.id);
async function saveAll(btn) {
  const l = await getList(), id = btn.dataset.id, lec = id === 'lec', hk = id === 'hk', grp = id.startsWith('grp:') ? id.slice(4) : null;
  let all;
  if (grp) { const cat = await getCatalog(); all = ((await offGroups(l, cat)).groups.find(g => g.id === grp) || { files: [] }).files; }
  else all = lec ? l.files.filter(isLec) : hk ? l.files.filter(isHk) : [l.index, ...l.files.filter(f => !isLec(f) && !isHk(f) && !isTalk(f))];
  // all of them saved already: the button takes them off the phone again, after asking
  if (/saved ✓/.test(btn.textContent)) {
    if (!confirm(`Remove ${all.length === 1 ? 'this book' : `these ${all.length} books`} from this phone? They still open online, and you can save them again.`)) return;
    btn.disabled = true;
    try { const c = await caches.open(OFFLINE); for (const f of all) if (f !== l.index) await c.delete(urlOf(f)); } catch (e) {}
    btn.disabled = false;
    showOffline(); return;
  }
  btn.disabled = true;
  let n = 0;
  for (const f of all) {
    btn.textContent = `Saving ${++n} of ${all.length}…`;
    try { await fetchJSON(f, true); } catch (e) { btn.textContent = 'Stopped: connect and try again'; btn.disabled = false; return; }
    const b = body().querySelector(`.st-dl[data-id="${f.id}"]`);
    if (b) { b.setAttribute('aria-pressed', 'true'); b.textContent = 'Saved ✓'; }
  }
  btn.textContent = lec ? 'Lectures saved ✓' : hk ? 'Hari-kathā saved ✓' : grp ? 'All saved ✓' : 'Every book saved ✓';
  if (location.hash === '#off') showOffline();            // the groups' counts and sizes, fresh
}

// #v-bg, #v-sb, #v-cc: the book's parts
async function showBook(b) {
  remember('#v-' + b);
  const l = await getList();
  let rows = '';
  if (GITAS.includes(b)) {
    const d = await loadFile(b);
    rows = Object.entries(d.names).map(([c, n]) => chRow(`#v-${b}-${c}`, c, n, d.verses.filter(v => v.n[0] === +c).length + ' verses')).join('');
  } else if (b === 'sb') {
    rows = l.files.filter(f => f.book === 'sb').map(f => chRow(`#v-${f.id}`, f.id.slice(3), `Canto ${f.id.slice(3)}`, `${f.chapters} chapters · ${f.count} verses`)).join('');
  } else if (b === 'cc') {
    rows = LILA.map((x, i) => { const f = fileMeta('cc-' + x); return chRow(`#v-cc-${x}`, i + 1, LILA_NAME[x], `${f.chapters} chapters · ${f.count} verses`); }).join('');
  }
  body().innerHTML = bar('#study', 'Study') + `<div class="st-page"><p class="sg-where">The library</p><h2 class="st-h">${esc(BOOKS[b].n)}</h2>
    <div class="orn" aria-hidden="true">${LOTUS}</div>${scopeLink(GITAS.includes(b) ? 'file' : 'book', b, BOOKS[b].short)}${rows}</div>`;
  scrollTo(0, 0); enter(body().querySelector('.st-page'));
}
const chRow = (href, num, name, meta) => `<a class="sb-row st-ch" href="${href}"><span class="st-num">${esc(num)}</span><span><span class="sb-t">${esc(name)}</span><span class="sb-m">${esc(meta)}</span></span></a>`;
// #v-iso, #v-noi: a book of verses without chapters
async function showFlat(b) {
  const d = await loadFile(b);
  remember('#v-' + b);
  body().innerHTML = bar('#study', 'Study') + `<div class="st-page"><p class="sg-where">The library</p><h2 class="st-h">${esc(BOOKS[b].n)}</h2>
    <div class="orn" aria-hidden="true">${LOTUS}</div>${scopeLink('file', b, BOOKS[b].short)}
    ${d.verses.map(v => `<a class="sb-row" href="${vhref(v.ref)}"><span class="sb-t">${b === 'iso' ? 'Mantra' : 'Text'} ${v.n[0]}</span><span class="sb-f">${esc(v.r[0] || '')}</span><span class="sb-m st-trm">${esc(snippet(v.t, [], 120))}</span></a>`).join('')}
    <p class="sb-credit">${esc(d.credit)}</p></div>`;
  scrollTo(0, 0); enter(body().querySelector('.st-page'));
}
// the catalogue entry of a book (its main text, and what it covers)
const catEntry = id => { for (const t of (catalog || { texts: [] }).texts) for (const b of t.books) if (b.id === id) return { t, b }; return null; };
// #b-nod: a prose book's chapters
async function showProse(id) {
  const d = await loadFile(id);
  await getCatalog();
  remember('#b-' + id);
  const e = catEntry(id);
  body().innerHTML = bar('#study', 'Study') + `<div class="st-page"><p class="sg-where">${e ? esc(e.t.title) : 'The library'}${e && e.b.covers ? ' · ' + esc(coversText(e.b.covers)) : ''}</p><h2 class="st-h">${esc(d.title)}</h2>
    <p class="st-by">${esc(e ? e.b.by : '')}</p>
    <div class="orn" aria-hidden="true">${LOTUS}</div>${scopeLink('file', id, d.title)}
    ${d.chapters.map((c, i) => `<a class="sb-row" href="#b-${id}-${i + 1}"><span class="sb-t">${esc(c.h)}</span>${c.ref ? `<span class="sb-m">${esc(coversName(c.ref))}</span>` : ''}</a>`).join('')}
    <p class="sb-credit">${esc(d.credit)}</p></div>`;
  scrollTo(0, 0); enter(body().querySelector('.st-page'));
}
// #b-nod-6: one chapter
let lastCh = null;
async function showProseChapter(id, n) {
  const d = await loadFile(id);
  const c = d.chapters[n - 1];
  if (!c) return showProse(id);
  remember(`#b-${id}-${n}`);
  const prev = d.chapters[n - 2], next = d.chapters[n];
  const para = x => typeof x === 'string' ? `<p>${rich(x)}</p>` : x.q ? `<p class="st-q">${rich(x.q)}</p>` : x.qt ? `<p class="st-qt">${rich(x.qt)}</p>` : `<h4 class="st-sub">${rich(x.h)}</h4>`;
  let ref = '';
  if (c.ref) { const r = keyRef(c.ref); if (r) ref = `<section class="rel st-read"><a class="song" href="${vhref(r)}"><b>${esc(refName(r))}${c.to ? '–' + c.to : ''} ›</b><span>${d.lectures ? 'The verse this lecture is on' : 'The verse this chapter takes up'}</span></a></section>`; }
  if (c.audio) ref += `<section class="st-audio"><p class="st-gl-l">Listen</p><audio controls preload="none" src="${esc(c.audio)}"></audio><p class="st-note">The recording plays online.</p></section>`;
  if (c.refs) { const rs = c.refs.map(keyRef).filter(Boolean); if (rs.length) ref += `<details class="st-syn st-hkrefs"><summary>Verses in this talk · ${rs.length}</summary><div class="rel">${rs.map(x => `<a class="song" href="${vhref(x)}"><b>${esc(refName(x))}</b></a>`).join('')}</div></details>`; }
  if (c.src) ref += `<section class="rel st-read"><a class="song" href="${esc(c.src)}"><b>${/purebhakti/.test(c.src) ? 'On purebhakti.com' : 'On Vanisource'} ↗</b><span>${/purebhakti/.test(c.src) ? 'This talk online' : /vanisource.org\/wiki\/\d+[-\w]*_-_(Letter|Telegram)/.test(c.src) ? 'This letter online' : /Lecture/.test(c.src) ? 'This lecture online' : 'This conversation online'}</span></a></section>`;
  // a long chapter's sections, to jump to
  let hi = 0;
  const heads = c.p.map((x, i) => typeof x !== 'string' && x.h && plainText(x.h).length < 80 && !/^[“"‘']/.test(plainText(x.h)) ? { i, h: x.h } : null).filter(Boolean);
  const toc = heads.length >= 4 ? `<details class="st-toc"><summary>In this chapter <span>${heads.length} sections</span></summary>${heads.map(x => `<button type="button" data-to="st-h${x.i}">${rich(x.h)}</button>`).join('')}</details>` : '';
  const para2 = (x, i) => typeof x !== 'string' && x.h ? `<h4 class="st-sub" id="st-h${i}">${rich(x.h)}</h4>` : para(x);
  body().innerHTML = bar(`#b-${id}`, d.title.length > 26 ? 'Contents' : d.title, markBtn(`${id}-${n}`) + sizeBtn() + shareBtn()) + `
    <article class="sg st-verse st-prose">
      <header class="sg-h"><p class="sg-where">${esc(d.title)}</p>${(() => {                             // a talk or article: its title, then where and when, or who wrote it
        const talk = d.lectures || d.harikatha || d.talks || /^rays/.test(id), [t0, ...rest] = c.h.split(' · '), t = talk && rest.length ? t0 : c.h;
        return `<h2${t.length > 60 ? ' class="st-long"' : ''}>${esc(t)}</h2>${talk && rest.length ? `<p class="sg-by">${esc(rest.join(' · '))}</p>` : ''}`;
      })()}<div class="orn" aria-hidden="true">${LOTUS}</div>
      ${askPill('https://claude.ai/new', 'Ask Claude about this')}</header>
      ${ref}${toc}
      <div class="st-pp">${c.p.map(para2).join('')}</div>
    </article>
    <nav class="sg-nav">${prev ? `<a href="#b-${id}-${n - 1}"><small>Previous</small>${esc(prev.h)}</a>` : '<span></span>'}${next ? `<a class="nx" href="#b-${id}-${n + 1}"><small>Next</small>${esc(next.h)}</a>` : '<span></span>'}</nav>
    <p class="sb-credit">${esc(d.credit)}</p>`;
  // Ask Claude: about the passage you've selected, or else the chapter's opening
  body().querySelector('.st-askpill').addEventListener('click', e => {
    const sel = String(getSelection ? getSelection() : '').trim();
    const all = c.p.map(x => plainText(typeof x === 'string' ? x : (x.q || x.qt || x.h || '').replace(/<br>/g, '\n'))).join('\n\n');
    e.currentTarget.href = askPassage(`${d.title}, ${c.h}`, sel || all.slice(0, 2400));
  });
  $('st-share').addEventListener('click', () => {
    const sel = String(getSelection ? getSelection() : '').trim();
    const all = c.p.map(x => plainText(typeof x === 'string' ? x : (x.q || x.qt || x.h || '').replace(/<br>/g, '\n'))).join('\n\n');
    sharePanel({ label: d.title, title: c.h.replace(/^\d+\.\s*/, ''), lines: [], text: sel ? (/^[“"‘]/.test(sel) ? sel : `“${sel}”`) : '',
      foot: d.credit.split(/(?<![A-Z])\.\s/)[0], link: pageLink(`#b-${id}-${n}`), copy: (sel || all) + `\n\n(${d.title}, ${c.h})`, name: `${id}-${n}` });
  });
  wireSize();
  glossify(body().querySelector('.st-prose'));
  wireMark({ k: `${id}-${n}`, h: `#b-${id}-${n}`, t: c.h.replace(/^\d+\.\s*/, ''), s: d.title });
  const tc = body().querySelector('.st-toc');
  if (tc) tc.addEventListener('click', e => { const b = e.target.closest('button[data-to]'); if (b) { tc.open = false; $(b.dataset.to).scrollIntoView({ behavior: 'smooth' }); } });
  const dx = lastCh && lastCh.id === id ? (n > lastCh.n ? 40 : -40) : 0;
  lastCh = { id, n };
  const key = `${id}-${n}`, was = store.get('st-pos', {})[key] || 0;
  setReading({ key, h: `#b-${id}-${n}`, t: d.title, s: c.h });
  scrollTo(0, 0); enter(body().querySelector('.st-verse'), dx);
  // back where the reader left off (not for a chapter finished, or barely begun)
  if (was > 0.02 && was < 0.98) requestAnimationFrame(() => scrollTo(0, was * (document.documentElement.scrollHeight - innerHeight)));
}

// #v-sb-1, #v-cc-adi: the chapters of a canto or līlā
async function showPart(r, fid) {
  const d = await loadFile(fid);
  remember(vhref(r));
  const pre = r.b === 'sb' ? `sb-${r.n[0]}.` : `${r.key}-`;
  const count = c => d.verses.filter(v => v.n[v.n.length - 2] === +c).length;
  body().innerHTML = bar(`#v-${r.b}`, BOOKS[r.b].short) + `<div class="st-page"><p class="sg-where">${esc(BOOKS[r.b].n)}</p><h2 class="st-h">${esc(r.b === 'sb' ? 'Canto ' + r.n[0] : LILA_NAME[r.lila])}</h2>
    <div class="orn" aria-hidden="true">${LOTUS}</div>${scopeLink('file', fid, r.b === 'sb' ? 'SB Canto ' + r.n[0] : 'CC ' + LILA_NAME[r.lila])}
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
  const upKey = GITAS.includes(r.b) ? r.b : r.b === 'sb' ? `sb-${r.n[0]}` : `cc-${r.lila}`;
  const upName = GITAS.includes(r.b) ? 'Chapters' : r.b === 'sb' ? `Canto ${r.n[0]}` : LILA_NAME[r.lila];
  const where = GITAS.includes(r.b) ? 'Bhagavad-gītā' : r.b === 'sb' ? `Śrīmad-Bhāgavatam · Canto ${r.n[0]}` : `Caitanya-caritāmṛta · ${LILA_NAME[r.lila]}`;
  const has = x => d.names[x];
  const sib = x => r.b === 'sb' ? `#v-sb-${r.n[0]}.${x}` : r.b === 'cc' ? `#v-cc-${r.lila}-${x}` : `#v-${r.b}-${x}`;
  await getCatalog();
  const focus = focusOn(r, false);
  body().innerHTML = bar(`#v-${upKey}`, upName) + `<div class="st-page"><p class="sg-where">${esc(where)} · Chapter ${c}</p><h2 class="st-h">${esc(d.names[c] || '')}</h2>
    <div class="orn" aria-hidden="true">${LOTUS}</div>
    ${focus.length ? `<section class="rel st-focus"><h3>Books on this chapter</h3>${focusRows(focus)}</section>` : ''}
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
// a talk of hari-kathā in a list: its title, then where and when
const hkRow = k => {
  const m = k.match(/^@([a-z0-9]+)-(\d+)$/), t = m && index && index.prose && index.prose[m[1]], h = t ? t[+m[2]] : k;
  const [what, ...where] = String(h).split(' · ');
  return `<a class="song" href="#b-${m ? m[1] + '-' + m[2] : ''}"><b>${esc(what)}</b><span>${esc(where.join(' · '))}</span></a>`;
};
// a lecture in a list: where and when, then what it's on
const lecRow = k => {
  const m = k.match(/^@([a-z0-9]+)-(\d+)$/), t = m && index && index.prose && index.prose[m[1]], h = t ? t[+m[2]] : k;
  const [what, where] = String(h).split(' · ');
  return `<a class="song" href="#b-${m ? m[1] + '-' + m[2] : ''}"><b>${esc(where || what)}</b><span>${esc(where ? what : '')}</span></a>`;
};
const refRow = (key, extra) => {
  const pm = key.match(/^@([a-z][a-z0-9]*)-(\d+)$/);
  if (pm) {
    const t = index && index.prose && index.prose[pm[1]];
    // a conversation or a letter is known by its own heading ("Morning Walk · Los Angeles, 3 December 1973")
    if (t && /^(cv|lt)/.test(pm[1])) return `<a class="song" href="#b-${pm[1]}-${pm[2]}"><b>${esc(t[+pm[2]] || '')}</b><span>${/^lt/.test(pm[1]) ? 'Letter' : ''}</span></a>`;
    return `<a class="song" href="#b-${pm[1]}-${pm[2]}"><b>${esc(t ? t[0] : pm[1])}</b><span>${esc(t ? t[+pm[2]] : 'Chapter ' + pm[2])}</span></a>`;
  }
  const iv = index && index.byKey[key], r = iv ? iv.ref : keyRef(key);
  if (!r) return '';
  return `<a class="song" href="${vhref(r)}"><b>${esc(refName(r))}</b><span>${esc(extra || (iv ? snippet(iv.tr, [], 140) : ''))}</span></a>`;
};

let lastVerse = null, origOn = store.get('st-dev', true);
// one verse
// the group left open on each verse ("lectures on this verse"), so coming back from a talk finds it still open
const verseOpen = {};
const openFor = key => { openPart.verse = verseOpen[key] || null; remembered.verse = x => { verseOpen[key] = x; }; };
async function showVerse(d, v) {
  const r = v.ref;
  openFor(r.key);
  remember(vhref(r));
  const prev = d.verses[v.i - 1], next = d.verses[v.i + 1];
  const flat = v.n.length === 1;
  const chKey = flat ? r.b : GITAS.includes(r.b) ? `${r.b}-${v.n[0]}` : r.b === 'sb' ? `sb-${v.n[0]}.${v.n[1]}` : `cc-${r.lila}-${v.n[0]}`;
  const ch = flat ? 0 : v.n[v.n.length - 2];
  await getCatalog();
  const focus = focusOn(r, true);
  const where = flat ? BOOKS[r.b].n : GITAS.includes(r.b) ? `Bhagavad-gītā · Chapter ${ch}` : r.b === 'sb' ? `Śrīmad-Bhāgavatam · Canto ${v.n[0]} · Chapter ${ch}` : `Caitanya-caritāmṛta · ${LILA_NAME[r.lila]} · Chapter ${ch}`;
  const last = v.n[v.n.length - 1];
  const sc = (await songCitations())[r.key] || [];
  const book = await SB().load();
  try { await loadIndex(); } catch (e) {}
  const on = onVerse[r.key] || [];                       // whole chapters on this verse (Śikṣāṣṭaka, Gopī-gīta …)
  const isTk = k => /^@(cv|lt)/.test(k);              // conversations and letters get their own list
  const all = ((citedBy && citedBy[r.key]) || []).filter(k => !on.includes(k)), by = all.filter(k => !isTk(k)), tk = all.filter(isTk), out = (cites && cites[r.key]) || [];
  const rel = related(d, v);
  const font = v.os === 'bn' ? 'bn' : 'sa';
  // everything on this verse, in one list of folding parts, closed until opened
  const vp = [];
  const lecs = lecOn[r.key] || [];
  if (lecs.length) vp.push(partHTML('verse', 'lec', 'Śrīla Prabhupāda\'s lectures', `Transcripts and recordings`, lecs.length, `<div class="rel">${lecs.map(lecRow).join('')}</div>`));
  if (tk.length) vp.push(partHTML('verse', 'tk', 'In Śrīla Prabhupāda\'s conversations and letters', 'Where he quotes it', tk.length, `<div class="rel">${tk.map(k => refRow(k)).join('')}</div>`));
  const hks = hkOn[r.key] || [];
  if (hks.length) vp.push(partHTML('verse', 'hk', 'Śrīla Nārāyaṇa Gosvāmī Mahārāja\'s hari-kathā', 'Talks that quote it', hks.length, `<div class="rel">${hks.map(hkRow).join('')}</div>`));
  if (on.length) vp.push(partHTML('verse', 'on', 'Chapters on this verse', 'Whole chapters written on it', on.length, `<div class="rel">${on.map(k => refRow(k)).join('')}</div>`));
  if (focus.length) vp.push(partHTML('verse', 'focus', `Books on this ${r.b === 'sb' && focus.every(b => (b.covers || []).some(c => /^sb-\d+$/.test(c))) ? 'canto' : 'chapter'}`, 'Studies and talks on the part it\'s in', focus.length, focusRows(focus)));
  if (by.length) vp.push(partHTML('verse', 'by', 'Cited in', 'Purports, commentaries and chapters that quote it', by.length, `<div class="rel">${by.map(k => refRow(k)).join('')}</div>`));
  if (out.length) vp.push(partHTML('verse', 'out', 'Verses quoted here', 'Cited in its purport or commentary', out.length, `<div class="rel">${out.map(k => refRow(k)).join('')}</div>`));
  if (sc.length) vp.push(partHTML('verse', 'sc', 'In the songbook', 'Songs that quote it', sc.length, `<div class="rel">${sc.map(c => `<a class="song" href="#song-${c.id}"><b>${esc(book.songs[c.id].title)}</b><span>${SB().rich(c.src)}</span></a>`).join('')}</div>`));
  if (rel.length) vp.push(partHTML('verse', 'rel', 'Verses with the same words', 'Sharing its rarer words', rel.length, `<div class="rel">${rel.map(x => `<a class="song" href="${vhref(x.x.ref)}"><b>${esc(refShort(x.x.ref))}</b><span>${esc(x.x.r[0] || '')}</span></a>`).join('')}</div>`));
  const ask = `<div class="rel st-askv">${askLink(askPassage(`${refName(r)}${d.title ? ' (' + d.title + ')' : ''}`, `${(v.r || []).join(' / ')}\n\n${stripTags(v.t || '')}`), 'Ask Claude about this verse', 'Opens Claude with the verse and its translation; add your question')}</div>`;
  const verseParts = (vp.length ? `<h3 class="st-lbl st-on">On this verse</h3>${partsHTML('verse', vp)}` : '') + ask;
  // the same verse in the other editions of the Gītā
  const others = GITAS.includes(r.b) ? GITAS.filter(g => g !== r.b && fileMeta(g)).map(g => mkRef(g, '', v.n)) : [];
  // this edition has no Devanāgarī of its own: borrow As It Is's when it's on the phone
  if (r.b === 'gbg' && !v.o && books.bg) { const w = findIn(books.bg, v.n); if (w && w.n[1] === v.n[1] && (w.to || 0) === (v.to || 0)) { v.o = w.o; v.os = w.os; } }
  body().innerHTML = bar(`#v-${chKey}`, flat ? BOOKS[r.b].short : `Chapter ${ch}`,
    (v.o ? `<button type="button" id="st-dev" aria-pressed="${origOn}" aria-label="Show the ${v.os === 'bn' ? 'Bengali' : 'Devanāgarī'}">${v.os === 'bn' ? 'বাং' : 'देव'}</button>` : '') + markBtn(r.key) + sizeBtn() + shareBtn()) + `
    <article class="sg st-verse">
      <header class="sg-h"><p class="sg-where">${esc(where)}${d.names[ch] ? ' · ' + esc(d.names[ch]) : ''}</p>
      <h2>${r.b === 'iso' ? 'Mantra' : 'Text'}${v.to ? `s ${last}–${v.to}` : ` ${last}`}</h2><div class="orn" aria-hidden="true">${LOTUS}</div>
      ${askPill(askPassage(`${refName(r)}${d.title ? ' (' + d.title + ')' : ''}`, `${(v.r || []).join(' / ')}\n\n${stripTags(v.t || '')}`), 'Ask Claude about this verse')}</header>
      ${v.o ? `<div class="st-dev st-${font}" lang="${font === 'bn' ? 'bn' : 'sa'}"${origOn ? '' : ' hidden'}>${v.o.map(l => `<div>${esc(l)}</div>`).join('')}</div>` : ''}
      <div class="sg-v st-rom" lang="sa-Latn">${v.r.map(l => `<div>${esc(l)}</div>`).join('')}</div>
      ${v.s ? `<details class="st-syn"><summary>${r.b === 'gbg' || r.b === 'sgita' ? 'Word for word' : 'Synonyms'}</summary><p>${rich(v.s)}</p></details>` : ''}
      <h3 class="st-lbl">Translation</h3>
      <p class="st-trans">${rich(v.t)}</p>
      ${v.p ? `<h3 class="st-lbl">Purport</h3><div class="st-pp">${v.p.map(p => `<p>${rich(p)}</p>`).join('')}</div>` : ''}
      ${(v.c || []).map(c => `<h3 class="st-lbl">${esc(c.h)}</h3><div class="st-pp">${c.p.map(p => typeof p === 'string' ? `<p>${rich(p)}</p>` : p.q ? `<p class="st-q">${rich(p.q)}</p>` : `<p class="st-qt">${rich(p.qt)}</p>`).join('')}</div>`).join('')}
      ${others.length ? `<section class="rel st-read"><h3>This verse in the other editions</h3>${others.map(o => `<a class="song" href="${vhref(o)}"><b>${esc(GITA_ED[o.b][0])} ›</b><span>${esc(GITA_ED[o.b][1])}</span></a>`).join('')}</section>` : ''}
      ${verseParts}
      ${r.b === 'gbg' || r.b === 'sgita' ? '' : `<section class="rel st-read"><a class="song" href="${online(r)}"><b>On Vedabase Original ↗</b><span>This verse online</span></a></section>`}
    </article>
    <nav class="sg-nav">${prev ? `<a href="${vhref(prev.ref)}"><small>Previous</small>${esc(refShort(prev.ref))}</a>` : '<span></span>'}${next ? `<a class="nx" href="${vhref(next.ref)}"><small>Next</small>${esc(refShort(next.ref))}</a>` : '<span></span>'}</nav>
    <p class="sb-credit">${esc(d.credit)}</p>`;
  wireSize();
  glossify(body().querySelector('.st-verse'));
  wireMark({ k: r.key, h: vhref(r), t: refName(r), s: plainText(v.t).slice(0, 90) + (plainText(v.t).length > 90 ? '…' : ''), x: plainText(v.t) });
  setReading({ key: r.key, h: vhref(r), t: refName(r), s: (d.names[ch] || '') });
  const dv = $('st-dev');
  if (dv) dv.addEventListener('click', () => {
    origOn = !origOn; store.set('st-dev', origOn);
    dv.setAttribute('aria-pressed', origOn); body().querySelector('.st-dev').hidden = !origOn;
  });
  $('st-share').addEventListener('click', () => sharePanel({ label: where, title: refName(r), lines: v.r, text: plainText(v.t),
    foot: d.credit.split(/(?<![A-Z])\.\s/)[0], link: pageLink(vhref(r)), copy: `${v.r.join('\n')}\n\n${plainText(v.t)}\n(${refName(r)})`, name: r.key }));
  const sb = body().querySelector('.sg-bar');
  if (sb) document.documentElement.style.setProperty('--bar-h', sb.offsetHeight + 'px');
  const dx = lastVerse && lastVerse.f === v.file ? (v.i > lastVerse.i ? 40 : v.i < lastVerse.i ? -40 : 0) : 0;
  lastVerse = { f: v.file, i: v.i };
  scrollTo(0, 0); enter(body().querySelector('.st-verse'), dx);
}

function refParts(r, by, sc) {
  const vp = [], lecs = lecOn[r.key] || [];
  if (lecs.length) vp.push(partHTML('verse', 'lec', 'Śrīla Prabhupāda\'s lectures', 'Transcripts and recordings', lecs.length, `<div class="rel">${lecs.map(lecRow).join('')}</div>`));
  const hks = hkOn[r.key] || [];
  if (hks.length) vp.push(partHTML('verse', 'hk', 'Śrīla Nārāyaṇa Gosvāmī Mahārāja\'s hari-kathā', 'Talks that quote it', hks.length, `<div class="rel">${hks.map(hkRow).join('')}</div>`));
  if (by.length) vp.push(partHTML('verse', 'by', 'Cited in', 'Purports, commentaries and chapters that quote it', by.length, `<div class="rel">${by.map(k => refRow(k)).join('')}</div>`));
  if (sc.length) vp.push(partHTML('verse', 'sc', 'In the songbook', 'Songs that quote it', sc.length, `<div class="rel">${sc.map(c => `<a class="song" href="#song-${c.id}"><b>${esc(c.title)}</b><span>${SB().rich(c.src)}</span></a>`).join('')}</div>`));
  return vp.length ? `<h3 class="st-lbl st-on">On this verse</h3>${partsHTML('verse', vp)}` : '';
}
// a reference to a verse that isn't in the library (or doesn't exist)
async function showRef(r, inLib) {
  openFor(r.key);
  remember(vhref(r));
  const sc = (await songCitations())[r.key] || [];
  try { await loadIndex(); } catch (e) {}
  const on = onVerse[r.key] || [];
  const by = ((citedBy && citedBy[r.key]) || []).filter(k => !on.includes(k));
  const beyond = r.b === 'sb' && (r.n[0] > 10 || (r.n[0] === 10 && r.n.length > 1 && r.n[1] > 13));
  const where = beyond ? 'Śrīla Prabhupāda\'s translation of the Bhāgavatam ends at the Tenth Canto\'s 13th chapter; the Bhaktivedanta Book Trust\'s edition continues from there.' : 'This book isn\'t in the app\'s library yet.';
  await getCatalog();
  const focus = focusOn(r, r.n.length === BOOKS[r.b].parts);
  body().innerHTML = bar('#study', 'Study') + `<article class="sg st-verse">
    <header class="sg-h"><p class="sg-where">${esc(BOOKS[r.b].n)}</p><h2>${esc(refName(r))}</h2><div class="orn" aria-hidden="true">${LOTUS}</div></header>
    <p class="st-note">${on.length && !beyond ? 'Read this verse with its commentary in the chapter below.' : beyond || !inLib ? esc(where) : 'There is no such verse in this book. Check the numbers.'}</p>
    ${on.length ? `<section class="rel st-read"><h3>Chapters on this verse</h3>${on.map(k => refRow(k)).join('')}</section>` : ''}
    ${focus.length ? `<section class="rel"><h3>Books on this ${r.n.length === BOOKS[r.b].parts ? 'verse\'s chapter' : 'chapter'}</h3>${focusRows(focus)}</section>` : ''}
    ${inLib && !beyond ? '' : `<section class="rel st-read"><h3>Read it</h3><a class="song" href="${beyond ? online(r).replace('vedabase.cc', 'vedabase.io') : online(r)}"><b>${beyond ? 'Vedabase' : 'Vedabase Original'} ↗</b><span>${r.n.length === BOOKS[r.b].parts ? 'This verse' : 'This chapter'} online</span></a></section>`}
    ${refParts(r, by, sc)}
  </article>`;
  scrollTo(0, 0); enter(body().querySelector('.st-verse'));
}

let homeY = 0;
// Going back up (a chapter's "‹ Contents", a verse's "‹ Chapter 2"): the page you came down from opens where you left it
const pageY = {}, cameFrom = {};
let curPage = '';
async function route(h) {
  const from = curPage;
  if (from && from !== h) pageY[from] = scrollY;
  const up = from && cameFrom[from] === h;
  const sib = (a, b) => a.replace(/\d+$/, '') === b.replace(/\d+$/, '');     // Next and Previous: the same page underneath
  if (from && from !== h && !up) cameFrom[h] = sib(from, h) && cameFrom[from] ? cameFrom[from] : from;
  curPage = h;
  await route1(h);
  if (up && h !== '#study' && pageY[h] && location.hash === h) requestAnimationFrame(() => scrollTo(0, pageY[h]));
}
async function route1(h) {
  const out = body();
  const gp = $('st-gl'); if (gp) gp.hidden = true;     // a glossary entry closes with the page it was opened on
  if ($('st-tools') && h !== '#study') homeY = scrollY;  // the Study page keeps its place for the way back
  reading = null;                                       // a reading page sets it again
  warm();
  if (h === '#study') return showHome();
  if (h === '#gl') return showGlossary();
  if (h === '#off') return showOffline();
  const vq = h.match(/^#vq-(\d+)$/);
  if (vq) return showTopic(+vq[1]);
  const pb = h.match(/^#b-([a-z0-9]+)(?:-(\d+))?$/);
  if (pb) {
    try {
      if (!books[pb[1]]) out.innerHTML = bar('#study', 'Study') + '<p class="sb-msg">Opening…</p>';
      await getList();
      if (!fileMeta(pb[1])) { history.replaceState(history.state, '', '#study'); return showHome(); }
      await loadFile(pb[1]);
      if (location.hash !== h) return;
      return pb[2] ? showProseChapter(pb[1], +pb[2]) : showProse(pb[1]);
    } catch (e) { out.innerHTML = bar('#study', 'Study') + '<p class="sb-msg">This book couldn\'t load. Connect to the internet once, or save it for offline use from the Study page.</p>'; return; }
  }
  const r = keyRef(h.slice(3));
  if (!r) { history.replaceState(history.state, '', '#study'); return showHome(); }
  const loadingMsg = () => { out.innerHTML = bar('#study', 'Study') + '<p class="sb-msg">Opening…</p>'; };
  const fail = () => { out.innerHTML = bar('#study', 'Study') + '<p class="sb-msg">This book couldn\'t load. Connect to the internet once, or save it for offline use from the Study page.</p>'; };
  const P = BOOKS[r.b].parts, inLib = [...GITAS, 'sb', 'cc', 'iso', 'noi'].includes(r.b);
  try {
    if (!inLib) return showRef(r, false);
    if (!r.n.length && !(r.b === 'cc' && r.lila)) { if (!list) loadingMsg(); await getList(); return P === 1 ? showFlat(r.b) : showBook(r.b); }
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
body().addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('st-off')) store.set(e.target.classList.contains('st-saved') ? 'st-saved-open' : e.target.classList.contains('st-bak') ? 'st-bak-open' : 'st-off', e.target.open); }, true);
body().addEventListener('click', e => {
  const go = e.target.closest('.st-bak-go'); if (go) { backupFile(go); return; }
  const inb = e.target.closest('.st-bak-in'); if (inb) body().querySelector('.st-bak-file').click();
});
body().addEventListener('change', async e => {
  if (!e.target.classList.contains('st-bak-file') || !e.target.files[0]) return;
  const btn = body().querySelector('.st-bak-in');
  try {
    const n = restoreData(JSON.parse(await e.target.files[0].text()));
    btn.textContent = `Restored ${n} items · reloading`; setTimeout(() => location.reload(), 900);
  } catch (x) { btn.textContent = 'That isn\'t a Hilo Pañjikā backup'; setTimeout(() => { btn.textContent = 'Restore from a file'; }, 2600); }
  e.target.value = '';
});
// a saved place opens where it was saved; "Copy all" puts every saved thing, with its note, on the clipboard
body().addEventListener('click', async e => {
  const mk = e.target.closest('.st-mk');
  if (mk) { const m = marks().find(x => x.k === mk.dataset.k); if (m && m.f) { const pos = store.get('st-pos', {}); pos[m.k] = m.f; store.set('st-pos', pos); } return; }
  const ca = e.target.closest('.st-copy-all'); if (!ca) return;
  try { await navigator.clipboard.writeText(marks().map(markText).join('\n\n')); ca.textContent = 'Copied'; } catch (x) { ca.textContent = 'Couldn\'t copy'; }
  setTimeout(() => { ca.textContent = 'Copy all, with notes'; }, 1600);
});
body().addEventListener('click', e => {
  const si = e.target.closest('.st-in');
  if (si) {
    setScope({ kind: si.dataset.kind, id: si.dataset.id, label: si.dataset.label });
    query = ''; store.set('st-q', '');
    SB().go('#study');
    setTimeout(() => { const q = $('st-q'); if (q) { q.value = ''; q.focus(); } }, 80);
    return;
  }
  const ph = e.target.closest('.st-pts .pt-h');
  if (ph) { togglePart(ph.closest('.pt')); return; }
  const ex = e.target.closest('.st-ex button');
  if (ex) { query = ex.dataset.q; store.set('st-q', query); $('st-q').value = query; results(false); return; }
  const sv = e.target.closest('.st-seg button');
  if (sv) {
    store.set('st-view', sv.dataset.view);
    for (const x of sv.parentElement.children) x.setAttribute('aria-pressed', x === sv);
    getCatalog().then(cat => { const box = $('st-lib-list'); if (box) box.innerHTML = libHTML(cat, sv.dataset.view); });
    return;
  }
  const dl = e.target.closest('.st-dl');
  if (dl) /^(all|lec|hk|grp:)/.test(dl.dataset.id) ? saveAll(dl) : save(dl).then(() => { if (location.hash === '#off') showOffline(); });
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

// ---------- readings for a calendar day (the calendar's "Readings for today") ----------
// for the festivals and the Lord's appearances, chosen; for a Vaiṣṇava's day, the books they wrote and the chapters
// about them, found by name. 'v:' a verse, chapter or book of the verse books; 'b:id:words' the chapter whose title
// has those words ('b:id' the book).
const READINGS = [
  [/janmastami/, ['v:sb-10.3', 'b:kb:birth of lord krsna', 'v:sb-10.2']],
  [/nandotsava/, ['v:sb-10.5', 'b:kb:meeting of nanda']],
  [/jhulana yatra/, ['b:hk2003:the swing ceremony', 'b:rays12:sri jhulana yatra']],
  [/radhastami/, ['b:rrs:radha-tattva', 'v:cc-adi-4', 'b:gupa:who is sri krsna']],
  [/gaura purnima/, ['v:cc-adi-13', 'b:gvolcano:a mysterious incarnation', 'b:cmlp:his life', 'v:cc-adi-3']],
  [/nityananda trayodasi/, ['v:cc-adi-5', 'b:nmm']],
  [/advaita acarya appearance/, ['v:cc-adi-6']],
  [/appearance of lord balarama/, ['v:cc-adi-5', 'b:kb:lord balarama visits vrndavana']],
  [/nrsimha ?caturdasi/, ['v:sb-7.8', 'v:sb-7.9']],
  [/rama ?navami/, ['v:sb-9.10', 'v:sb-9.11']],
  [/vamana dvadasi/, ['v:sb-8.18', 'v:sb-8.19', 'v:sb-8.20']],
  [/varaha dvadasi/, ['v:sb-3.13']],
  [/advent of srimad bhagavad ?gita/, ['v:bg', 'b:ebg', 'b:gbg']],
  [/govardhana ?puja/, ['b:kb:worshiping govardhana hill']],
  [/rasa ?yatra|vasanta ?rasa/, ['b:kb:the rasa dance: introduction', 'b:kb:description of the rasa dance', 'b:gopi']],
  [/beginning of urja ?vrata|damodara masa begins/, ['b:dam', 'v:sb-10.9', 'b:butter']],
  [/bahulastami|appearance of sri radha kunda/, ['b:gupa:the glories of sri radha-kunda', 'v:noi-9', 'v:noi-11']],
  [/vyasa purnima/, ['v:sb-1.7', 'v:sb-1.4', 'b:sgg']],
  [/snana ?yatra.*jagannatha/, ['b:jry:well known history', 'b:ory:the appearance of lord jagannatha', 'b:jry:the first secret']],
  [/ratha ?yatra chariot/, ['v:cc-madhya-13', 'v:cc-madhya-14', 'b:jry:the narration of ratha', 'b:jry:mood at ratha', 'b:ory:mood at ratha']],
  [/return journey/, ['v:cc-madhya-14', 'b:jry:lament in separation', 'b:ory:sending the deity back']],
  [/gundica ?marjana/, ['v:cc-madhya-12', 'b:jry:cleaning of gundica']],
  [/hera pancami/, ['v:cc-madhya-14', 'b:jry:hera pancami']],
  [/candana ?yatra/, ['b:jry:invocation prayers']],
  [/cida ?dahi/, ['v:cc-antya-6']],
  [/gopastami|gostastami/, ['b:kb:killing of dhenukasura']],
  [/katyayani ?vrata begins/, ['b:kb:stealing the garments']],
  [/sannyasa ?lila/, ['v:cc-adi-17', 'b:gvolcano:a tragedy of separation']],
  [/siva ?ratri/, ['v:sb-8.7']],
  [/festival of jagannatha misra/, ['v:cc-adi-14']],
  [/visvarupa ?mahotsava/, ['v:cc-adi-15']],
];
// how the calendar names an author, and how the catalogue does
const AUTHORS = [
  [/bhaktivedanta swami/, /prabhupada/], [/bhaktivedanta narayana|narayana gosvami/, /narayana gosvami/],
  [/raksaka sridhara|raksak sridhar/, /sridhara maharaja/], [/sarvasva govinda/, /govinda maharaja/],
  [/bhaktivinoda/, /bhaktivinoda/], [/visvanatha cakravarti/, /visvanatha/], [/rupa gosvami/, /rupa gosvami/],
  [/sanatana gosvami/, /sanatana gosvami/], [/raghunatha dasa gosvami/, /raghunatha dasa/], [/jayadeva/, /jayadeva/],
  [/krsnadasa kaviraja/, /krsnadasa kaviraja/],
];
const HONOR = new Set('sri srila srimad srimati tridandisvami jagad guru namacarya nitya lila pravista appearance disappearance festival of the and consort maha visnu avatara day'.split(' '));
let titlesP = null;
const getTitles = () => titlesP || (titlesP = getList().then(l => l.titles ? fetchJSON(l.titles, true) : { prose: {}, names: {} }).catch(e => { titlesP = null; throw e; }));
async function readingsFor(day) {
  const [t, cat] = await Promise.all([getTitles(), getCatalog()]);
  const out = [], seen = new Set();
  const bookTitle = id => { for (const x of cat.texts) for (const b of x.books) if (b.id === id) return b; return null; };
  const add = (h, title, why) => { if (h && !seen.has(h)) { seen.add(h); out.push({ h, t: title, s: why }); } };
  const verseName = key => {
    const r = keyRef(key); if (!r) return null;
    if (!r.n.length) return BOOKS[r.b].n;
    const fid = r.b === 'sb' ? `sb-${r.n[0]}` : r.b === 'cc' ? `cc-${r.lila}` : r.b;
    const ch = r.n.length >= (r.b === 'sb' ? 2 : 1) ? (t.names[fid] || {})[r.n[r.b === 'sb' ? 1 : 0]] : '';
    return refName(r) + (ch && r.n.length === BOOKS[r.b].parts - 1 ? ' · ' + ch : '');
  };
  const pick = (spec, why) => {
    const [kind, id, words] = spec.split(':');
    if (kind === 'v') { const r = keyRef(id); if (r) add(vhref(r), verseName(id), why); return; }
    const b = bookTitle(id); if (!b || !b.have) return;
    if (!words) { add(`#b-${id}`, b.title, why); return; }
    const ts = t.prose[id] || [], i = ts.findIndex((h, j) => j && fold(h).includes(fold(words)));
    // a talk or an article: its own title, then where it's from ("The Swing Ceremony · Hari-kathā, 2003")
    const own = /^(hk|rays)/.test(id) ? `${ts[i].split(' · ')[0]} · ${/^rays/.test(id) ? 'Rays of the Harmonist' : b.title}` : `${b.title} · ${ts[i].replace(/^\d+\.\s*/, '')}`;
    if (i > 0) add(`#b-${id}-${i}`, own, why);
  };
  // talks and articles given for the day: Nārāyaṇa Mahārāja's hari-kathā, Śrīla Prabhupāda's lectures, Rays of the
  // Harmonist — every word of the festival's or the devotee's name in the title ("Gaura Purnima", "Rathayatra")
  const talkLabel = (id, h) => `${h.split(' · ')[0]} · ${/^rays/.test(id) ? 'Rays of the Harmonist' : /^hk/.test(id) ? 'Hari-kathā' : 'Lecture'}${h.split(' · ')[1] ? ', ' + h.split(' · ')[1] : ''}`;
  const GENERIC = new Set(['begins', 'ends', 'appearance', 'disappearance', 'festival', 'day', 'tithi', 'fast', 'observed', 'celebration', 'mahotsava']);
  const talksOn = (name, why) => {
    const ws = fold(name).split(/[\s-]+/).filter(w => w.length > 2 && !HONOR.has(w) && !GENERIC.has(w));
    if (!ws.length || (ws.length === 1 && ws[0].length < 6)) return;
    const flat = s => fold(s).replace(/[^a-z0-9]+/g, '');
    const has = h => { const f = ' ' + fold(h.split(' · ')[0]).replace(/[^a-z0-9 ]/g, ' ') + ' '; return ws.every(w => f.includes(' ' + w + ' ')) || flat(h.split(' · ')[0]).includes(ws.join('')); };
    let n = 0;
    for (const pre of ['hk', 'rays', 'lec']) for (const [id, ts] of Object.entries(t.prose)) {
      if (!id.startsWith(pre)) continue;
      ts.forEach((h, i) => { if (i && n < 6 && has(h) && !seen.has(`#b-${id}-${i}`)) { add(`#b-${id}-${i}`, talkLabel(id, h), why + name); n++; } });
    }
  };
  for (const e of day.e) {
    if (!['fest', 'vais', 'xfast'].includes(e.k)) continue;
    const ft = fold(e.t), name = e.t.replace(/\s*\((?!.*\)\s*$)[^)]*\)/g, '').split(/ ~ | — |\(|:|,|’s |'s /)[0].replace(/^Appearance of /i, '').replace(/^(Tridaṇḍisvāmī|Jagad-guru|Nāmācārya|Mahā-viṣṇu-avatāra|Maha-viṣṇu-avatāra)\s+/i, '').replace(/^Śrī Śrīmad /, 'Śrīla ').trim();
    for (const [re, specs] of READINGS) if (re.test(ft)) specs.forEach(x => pick(x, 'for ' + name));
    talksOn(name, e.k === 'vais' ? 'about ' : 'for ');
    if (e.k !== 'vais') continue;
    // the books they wrote
    for (const [re, by] of AUTHORS) if (re.test(ft)) {
      let n = 0;                                          // a few of their books: the rest are a tap away in Study
      for (const x of cat.texts) for (const b of x.books)
        if (n < 4 && b.have && (by.test(fold(b.by || '')) || (by.test(fold(x.by || '')) && x.books[0] === b)) && !seen.has(bookHref(b.id))) { add(bookHref(b.id), b.title, 'by ' + name); n++; }
    }
    // chapters about them: every word of their name in the chapter's title
    const ws = fold(name).split(/[\s-]+/).filter(w => w.length > 2 && !HONOR.has(w));
    if (ws.length < 2 && !(ws.length === 1 && ws[0].length >= 7)) continue;
    const has = h => { const f = ' ' + fold(h).replace(/[^a-z0-9 ]/g, ' ') + ' '; return ws.every(w => f.includes(' ' + w + ' ')); };
    for (const [fid, ns] of Object.entries(t.names)) {
      if (fid === 'gbg' || fid === 'sgita') continue;
      for (const [c, h] of Object.entries(ns)) if (has(h)) {
        const key = fid.startsWith('sb-') ? `sb-${fid.slice(3)}.${c}` : fid.startsWith('cc-') ? `${fid}-${c}` : `${fid}-${c}`;
        add(`#v-${key}`, `${verseName(key)}`, 'about ' + name);
      }
    }
    for (const [id, ts] of Object.entries(t.prose)) if (!/^(hk|lec|rays)/.test(id)) ts.forEach((h, i) => { if (i && has(h)) add(`#b-${id}-${i}`, `${ts[0]} · ${h.replace(/^\d+\.\s*/, '')}`, 'about ' + name); });
  }
  return out;
}
// ---------- Vaniquotes: Śrīla Prabhupāda's words by topic (data/vq, from scripts/build-vaniquotes.py; online only) ----------
let vqIndex = null;
async function vqLoad() {
  if (!vqIndex) {
    const r = await fetch('data/vq/topics.json'); if (!r.ok) throw new Error(r.status);
    vqIndex = (await r.json()).map(([t, n, k], i) => ({ i, t, n, k, f: ' ' + fold(t) + ' ' }));
  }
  return vqIndex;
}
// the topics whose name holds every word typed: the name itself first, then the shortest, then the largest
async function vqTopics(q) {
  const ws = words(q);
  if (!ws.length || ws.join('').length < 3) return [];
  let ix; try { ix = await vqLoad(); } catch (e) { return []; }
  const f = ' ' + fold(q).trim() + ' ';
  return ix.filter(x => hasAll(x.f, ws))
    .sort((a, b) => (a.f === f ? 0 : 1) - (b.f === f ? 0 : 1) || a.t.length - b.t.length || b.n - a.n)
    .slice(0, 60).map(x => [x.i, x.t, x.n]);
}
const vqShard = {}, vqQ = {};
const vqJSON = (u, m) => m[u] || (m[u] = fetch(u).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { delete m[u]; throw e; }));
async function showTopic(i) {
  const out = body();
  out.innerHTML = bar('#study', 'Study') + '<p class="sb-msg">Opening…</p>';
  let x, ids;
  try { x = (await vqLoad())[i]; ids = (await vqJSON(`data/vq/t/${x.k}.json`, vqShard))[x.t]; }
  catch (e) { out.innerHTML = bar('#study', 'Study') + '<p class="sb-msg">Śrīla Prabhupāda\'s words by topic come from Vaniquotes and need the internet.</p>'; return; }
  if (location.hash !== `#vq-${i}`) return;
  const page = `<div class="st-page"><p class="sg-where">Śrīla Prabhupāda on this topic</p><h2 class="st-h">${esc(x.t)}</h2>
    <p class="vq-sub">${x.n} quote${x.n > 1 ? 's' : ''} from his books, lectures, conversations and letters, gathered by Vaniquotes</p>
    <div id="vq-list"></div><button type="button" class="st-more" id="vq-more" hidden>Show more</button>
    <p class="st-note">From <a href="https://vaniquotes.org/wiki/Category:${encodeURIComponent(x.t.replace(/ /g, '_'))}" target="_blank" rel="noopener">Vaniquotes</a>, used with permission.</p></div>`;
  out.innerHTML = bar(cameFrom[`#vq-${i}`] || '#study', 'Back') + page;
  let shown = 0;
  const more = async () => {
    const part = ids.slice(shown, shown + 25); shown += part.length;
    const rows = await Promise.all(part.map(async q => (await vqJSON(`data/vq/q/${Math.floor(q / 250)}.json`, vqQ))[q % 250]));
    const list = $('vq-list'); if (!list) return;
    list.insertAdjacentHTML('beforeend', rows.map(([t, src, h]) => {
      const r = !h && parseRef(src.replace(/\s*\(19\d\d\)\s*$/, ''), false, true);
      const href = h || (r ? vhref(r) : '');
      const link = href ? `<a href="${href}">${esc(src)}</a>` : `<a href="https://vanisource.org/wiki/${encodeURIComponent(src.replace(/ /g, '_'))}" target="_blank" rel="noopener">${esc(src)} ↗</a>`;
      return `<div class="vq-q"><p>${esc(t)}</p><span class="sb-m">${link}</span></div>`;
    }).join(''));
    $('vq-more').hidden = shown >= ids.length;
    $('vq-more').textContent = `Show more (${ids.length - shown} left)`;
  };
  $('vq-more').onclick = () => more().catch(() => {});
  await more().catch(() => { const l = $('vq-list'); if (l) l.innerHTML = '<p class="sb-msg">These quotes need the internet.</p>'; });
}

// the hari-kathā a purebhakti.com topic page lists (data/study/topics.json): the talks in the library open here, the rest online
let topics = null;
async function topicTalks(n) {
  if (!topics) {
    try { const r = await fetch('data/study/topics.json'); if (!r.ok) throw new Error(r.status); topics = await r.json(); }
    catch (e) { return null; }
  }
  return (topics[n] || []).map(([f, i, t]) => f ? { h: `#b-${f}-${i}`, t: t.replace(/ · .*$/, ''), s: (t.match(/ · (.*)$/) || [, ''])[1] } : { u: i, t, s: 'On purebhakti.com' });
}
window.Study = { readingsFor, topicTalks, route, refOf: src => { const r = parseRef(String(src).replace(/<[^>]+>/g, ''), false, true); return r ? r.key : null; }, parseRef };
// the height of a page's bar, for the folding parts' headers that stick under it
new MutationObserver(() => {
  const b = document.querySelector('.sg-bar');
  if (b && b.offsetHeight) document.documentElement.style.setProperty('--sgbar-h', b.offsetHeight + 'px');
}).observe(body() || document.body, { childList: true, subtree: !body() });
if (/^#(study|v-|b-|gl|off)/.test(location.hash)) route(location.hash);
// a song opened before this file loaded: draw it again, now with its "Look up ›" links (songbook.js redraws on lookchange)
else if (/^#song-/.test(location.hash)) document.dispatchEvent(new Event('lookchange'));
}
