// Study tab: look up a verse by its reference and search across the library: the Sanskrit of the Bhagavad-gītā
// (data/study/bg.json, made by scripts/build-study.py) and the songbook (data/songs.json).
// Views: #study (search, books, offline library), #v-bg (the book's chapters), #v-bg-2 (a chapter), #v-bg-2.47 (a verse).
// A reference to a book that isn't in the library yet (#v-sb-10.31.1, #v-cc-madhya-22.1) shows where to read it
// and the songs in the songbook that cite it. songbook.js routes to here (window.Study.route) and links its source
// references here (window.Study.refOf).
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('gg-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('gg-' + k, JSON.stringify(v)); } catch (e) {} },
};
const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(.22,.61,.36,1)';
const enter = (el, dx = 0) => { if (el && !RM()) el.animate([{ opacity: 0, transform: dx ? `translateX(${dx}px)` : 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: EASE }); };
const SB = () => window.Songbook;
const fold = s => String(s).replace(/_a/g, 'a').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[’'‘“”]/g, '').replace(/[^a-z0-9ऀ-ॿ ]+/g, ' ').replace(/\s+/g, ' ').trim();
// Sanskrit and Bengali in roman letters: ignore spaces, hyphens and the spellings that vary (krishna / kṛṣṇa, saṅga / saṁga, v / b)
const skey = s => fold(s).replace(/[^a-zऀ-ॿ]/g, '').replace(/sh/g, 's').replace(/ri/g, 'r').replace(/ch/g, 'c')
  .replace(/[wb]/g, 'v').replace(/m/g, 'n').replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/oo/g, 'u');
const LOTUS = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 40 40" style="flex:none"><g fill="none" stroke="var(--gold)" stroke-width="1.8" stroke-linejoin="round">' +
  [0, 45, 90, 135, 180, 225, 270, 315].map(r => `<path d="M20 3.5C23.6 8.5 23.6 14.5 20 19C16.4 14.5 16.4 8.5 20 3.5Z" transform="rotate(${r} 20 20)"/>`).join('') +
  '</g><circle cx="20" cy="20" r="2.6" fill="var(--gold)"/></svg>';

// ---------- the library ----------
// Each book is one file, downloaded for offline use from the Study page. Change v when the file is rebuilt,
// so phones fetch the new copy.
const LIB = [
  { id: 'bg', file: 'data/study/bg.json', v: 1, size: '75 KB', what: 'Sanskrit, all 700 verses' },
];
const OFFLINE = 'panjika-study';
const url = b => `${b.file}?v=${b.v}`;
const books = {};          // id → loaded book
const loading = {};
function loadBook(id) {
  const b = LIB.find(x => x.id === id);
  if (!b) return Promise.reject(new Error('no book ' + id));
  return loading[id] || (loading[id] = fetch(url(b)).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
    d.verses.forEach((v, i) => {
      v.i = i;
      v.key = skey((v.sp ? v.sp[1] + ' ' : '') + v.rom.join(' '));
      v.dkey = v.dev.join('').replace(/[\s।॥]/g, '');
      v.ref = `${v.c}.${v.v}${v.to ? '–' + v.to : ''}`;
    });
    books[id] = d;
    return d;
  }).catch(e => { delete loading[id]; throw e; }));
}
const saved = async b => { try { return !!(await (await caches.open(OFFLINE)).match(url(b))); } catch (e) { return false; } };

// ---------- references ----------
// "BG 2.47", "Gita 2.47", "2.47", "SB 10.31.1", "Bhag. 1.2.6", "CC Madhya 22.1", "Cc. Ādi 1.7", "Śrīmad-Bhāgavatam (7.9.1)"
const BOOKS = {
  bg: { n: 'Bhagavad-gītā', a: 'BG', parts: 2, re: /\b(bg|gita|bhagavad gita|bhagavadgita|gitopanisad)\b/ },
  sb: { n: 'Śrīmad-Bhāgavatam', a: 'SB', parts: 3, re: /\b(sb|bhag|bhagavatam|srimad bhagavatam|srimad bhagavata|bhagavata purana)\b/ },
  cc: { n: 'Śrī Caitanya-caritāmṛta', a: 'CC', parts: 2, re: /\b(cc|caitanya caritamrta|chaitanya charitamrita|caitanya cartamrta)\b/ },
  iso: { n: 'Śrī Īśopaniṣad', a: 'Īśo', parts: 1, re: /\b(iso|isopanisad|isopanishad)\b/ },
  noi: { n: 'Śrī Upadeśāmṛta', a: 'Upadeśāmṛta', parts: 1, re: /\b(noi|upadesamrta|upadeshamrita|nectar of instruction)\b/ },
  bs: { n: 'Śrī Brahma-saṁhitā', a: 'Bs', parts: 2, re: /\b(bs|brahma samhita)\b/ },
};
const LILA = ['adi', 'madhya', 'antya'];
const LILA_NAME = { adi: 'Ādi-līlā', madhya: 'Madhya-līlā', antya: 'Antya-līlā' };
// strict: the whole text is a reference (the search box); otherwise find one inside a citation
function parseRef(text, strict) {
  // like fold, but keeping the dots, colons and dashes between numbers
  const f = String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[–—]/g, '-')
    .replace(/[^a-z0-9.:\- ]+/g, ' ').replace(/([a-z])[.\-]+(?=[a-z\s]|$)/g, '$1 ').replace(/\blila\b/g, ' ').replace(/\s+/g, ' ').trim();
  let b = Object.keys(BOOKS).find(k => BOOKS[k].re.test(f));
  const nums = [...f.matchAll(/(\d+)(?:\s*[.:]\s*(\d+))?(?:\s*[.:]\s*(\d+))?(?:\s*-\s*(\d+))?/g)];
  if (!nums.length) return null;
  const m = nums[nums.length - 1];
  let n = [m[1], m[2], m[3]].filter(Boolean).map(Number), to = m[4] ? +m[4] : 0;
  if (!b) { if (!strict || n.length !== 2) return null; b = 'bg'; }
  if (strict) {   // nothing but the book, līlā and numbers
    const rest = f.replace(BOOKS[b].re, ' ').replace(/\b(adi|madhya|antya)\b/, ' ').replace(m[0], ' ').replace(/\b(text|verse|ch|chapter)\b/g, ' ').trim();
    if (rest) return null;
  }
  let lila = '';
  if (b === 'cc') {
    lila = (f.match(/\b(adi|madhya|antya)\b/) || [])[1] || '';
    if (!lila && n.length === 3 && n[0] <= 3) { lila = LILA[n[0] - 1]; n = n.slice(1); }
    if (!lila || n.length !== 2) return null;
  } else if (n.length !== BOOKS[b].parts) {
    if (b === 'bs' && n.length === 1) n = [5, n[0]];        // the Brahma-saṁhitā we have is its fifth chapter
    else if (b === 'bg' && n.length === 1 && !strict) return null;
    else if (n.length !== BOOKS[b].parts) return null;
  }
  if (to && to <= n[n.length - 1]) to = 0;
  return { b, n, lila, to, key: `${b}-${lila ? lila + '-' : ''}${n.join('.')}${to ? '-' + to : ''}` };
}
const keyRef = k => {
  const m = k.match(/^([a-z]+)-(?:(adi|madhya|antya)-)?([\d.]+)(?:-(\d+))?$/);
  if (!m || !BOOKS[m[1]]) return null;
  return { b: m[1], lila: m[2] || '', n: m[3].split('.').map(Number), to: m[4] ? +m[4] : 0, key: k };
};
const refName = r => `${BOOKS[r.b].n} ${r.lila ? LILA_NAME[r.lila] + ' ' : ''}${r.n.join('.')}${r.to ? '–' + r.to : ''}`;
const vedabase = r => `https://vedabase.io/en/library/${r.b}/${r.lila ? r.lila + '/' : ''}${r.n.slice(0, -1).map(x => x + '/').join('')}${r.n[r.n.length - 1]}${r.to ? '-' + r.to : ''}/`;
// the verse of the library this reference names (grouped verses such as 1.21–22 answer to either number)
function findVerse(r) {
  const d = books[r.b];
  if (!d || r.n.length !== 2) return null;
  return d.verses.find(v => v.c === r.n[0] && v.v <= r.n[1] && r.n[1] <= (v.to || v.v)) || null;
}

// ---------- songbook citations ----------
let cites = null;      // reference key → [{ id, title, src }]
async function citations() {
  if (cites) return cites;
  const book = await SB().load();
  cites = {};
  for (const s of book.songs) for (const b of s.blocks) {
    if (!b.src) continue;
    const r = parseRef(b.src.replace(/<[^>]+>/g, ''), false);
    if (r) (cites[r.key] = cites[r.key] || []).push({ id: s.id, title: s.title, src: b.src });
  }
  return cites;
}

// ---------- search ----------
let passages = null;   // songbook verses and translations, for searching
async function songPassages() {
  if (passages) return passages;
  const book = await SB().load();
  passages = [];
  for (const s of book.songs) s.blocks.forEach((b, k) => {
    if (!b.v && !b.tr) return;
    const lines = (b.v || []).map(l => SB().plain(l.replace(/^\t/, '')));
    passages.push({ s, k, lines, key: skey(lines.join(' ')), lkeys: lines.map(skey), tr: b.tr || '', trf: b.tr ? fold(b.tr.replace(/<[^>]+>/g, '')) : '' });
  });
  return passages;
}
const words = q => fold(q).split(' ').filter(w => w.length > 1);
// a sentence of a translation that holds the words, for showing under the song's title
function snippet(tr, ws) {
  const t = tr.replace(/<[^>]+>/g, '');
  const sents = t.match(/[^.!?;]+[.!?;]*/g) || [t];
  const best = sents.find(x => ws.every(w => fold(x).includes(w))) || sents.find(x => ws.some(w => fold(x).includes(w))) || sents[0];
  const c = best.trim();
  return c.length > 170 ? c.slice(0, 168).replace(/\s+\S*$/, '') + ' …' : c;
}
async function search(q) {
  const out = { verses: [], songs: [] };
  const k = skey(q), ws = words(q);
  if (k.length < 3) return out;
  const dev = /[ऀ-ॿ]/.test(q), dq = q.replace(/[\s।॥]/g, '');
  for (const id of Object.keys(books)) for (const v of books[id].verses) {
    if (dev ? v.dkey.includes(dq) : v.key.includes(k)) {
      const li = dev ? 0 : Math.max(0, v.rom.findIndex(l => skey(l).includes(k.slice(0, 12))));
      out.verses.push({ book: id, v, line: v.rom[li] });
    }
  }
  if (!dev) for (const p of await songPassages()) {
    const inV = p.key.includes(k);
    const inTr = ws.length && ws.every(w => (' ' + p.trf + ' ').includes(' ' + w) );
    if (!inV && !inTr) continue;
    const li = inV ? Math.max(0, p.lkeys.findIndex(l => l.includes(k.slice(0, 12)))) : -1;
    out.songs.push({ p, text: inV ? p.lines[li] : snippet(p.tr, ws), verse: inV });
  }
  // a song shows once: its first matching passage
  const seen = new Set();
  out.songs = out.songs.filter(r => !seen.has(r.p.s.id) && seen.add(r.p.s.id));
  return out;
}

// ---------- pages ----------
const body = () => $('study-body');
let query = store.get('st-q', ''), qTimer = 0, showAll = '';
const remember = h => store.set('studyView', h);
const bar = (back, label, extra = '') => `<div class="sg-bar"><a class="sg-back" href="${back}">‹ ${esc(label)}</a><span class="sg-sp"></span>${extra}</div>`;

function verseRow(id, v, line) {
  return `<a class="sb-row" href="#v-${id}-${v.c}.${v.v}"><span class="sb-t">${esc(BOOKS[id].a)} ${esc(v.ref)}</span><span class="sb-f">${esc(line || v.rom[0])}</span></a>`;
}
function songRow(r) {
  const s = r.p.s;
  return `<a class="sb-row" href="#song-${s.id}"><span class="sb-t">${esc(s.title)}</span><span class="sb-f${r.verse ? '' : ' st-tr'}">${esc(r.text)}</span><span class="sb-m">Gīti-guccha · ${esc(s.by[0] || s.part)} · p. ${s.page}</span></a>`;
}

async function showHome() {
  remember('#study');
  $('view-study').classList.toggle('compact', !!query.trim());
  const out = body();
  if (!$('st-tools')) {
    out.innerHTML = `<div class="sb-tools" id="st-tools">
      <input id="st-q" type="search" enterkeyhint="search" placeholder="A verse (BG 2.47) or words to search" aria-label="Look up a verse or search" autocomplete="off" autocapitalize="off" spellcheck="false">
    </div><div id="st-res"></div>`;
    const qi = $('st-q');
    qi.value = query;
    qi.addEventListener('input', () => {
      query = qi.value; store.set('st-q', query); showAll = '';
      clearTimeout(qTimer); qTimer = setTimeout(() => results(true), 150);
    });
    qi.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      const r = parseRef(qi.value, true);
      if (r) { e.preventDefault(); qi.blur(); SB().go(`#v-${r.key}`); }
    });
  }
  await results(false);
}

async function results(typing) {
  const res = $('st-res'); if (!res) return;
  $('view-study').classList.toggle('compact', !!query.trim());
  const q = query.trim();
  if (!q) return res.innerHTML = await homeHTML();
  try { await loadBook('bg'); } catch (e) {}
  let html = '';
  const r = parseRef(q, true);
  if (r) {
    const v = findVerse(r);
    html += `<h3 class="sb-part">Verse</h3>`;
    html += v ? verseRow(r.b, v, v.rom[0])
      : `<a class="sb-row" href="#v-${r.key}"><span class="sb-t">${esc(refName(r))}</span><span class="sb-m">${books[r.b] ? 'No such verse in this book' : 'Where to read it, and songs that cite it'}</span></a>`;
  }
  const found = r ? { verses: [], songs: [] } : await search(q);
  const cap = (list, id, row) => {
    const n = showAll === id ? list.length : 25;
    return list.slice(0, n).map(row).join('') + (list.length > n ? `<button type="button" class="st-more" data-all="${id}">Show all ${list.length}</button>` : '');
  };
  if (found.verses.length) html += `<h3 class="sb-part">Bhagavad-gītā <span>${found.verses.length}</span></h3>` + cap(found.verses, 'bg', x => verseRow(x.book, x.v, x.line));
  if (found.songs.length) html += `<h3 class="sb-part">Śrī Gauḍīya Gīti-guccha <span>${found.songs.length}</span></h3>` + cap(found.songs, 'songs', songRow);
  if (!html) html = `<p class="sb-msg">Nothing found for “${esc(q)}”. Sanskrit can be typed without diacritics (karmany evadhikaras te), and English searches the songbook's translations.</p>`;
  res.innerHTML = html;
  res.querySelectorAll('.st-more').forEach(b => b.addEventListener('click', () => { showAll = b.dataset.all; results(true); }));
  if (!typing) enter(res);
}

async function homeHTML() {
  const ex = ['BG 2.47', 'BG 9.34', 'BG 18.66', 'SB 1.2.6', 'CC Ādi 1.7', 'kṛṣṇa-prema', 'surrender'];
  let lib = '';
  for (const b of LIB) {
    const on = await saved(b), d = books[b.id];
    lib += `<div class="st-lib"><div><b>${esc(BOOKS[b.id].n)}</b><small>${esc(b.what)} · ${esc(b.size)}</small></div>
      <button type="button" class="st-dl" data-id="${b.id}" aria-pressed="${on}">${on ? 'Saved ✓' : 'Save offline'}</button></div>`;
  }
  return `<div class="st-ex" aria-label="Examples">${ex.map(x => `<button type="button" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</div>
    <h3 class="sb-part">Books</h3>
    <a class="sb-row" href="#v-bg"><span class="sb-t">Śrīmad Bhagavad-gītā</span><span class="sb-f">Sanskrit, in Devanāgarī and roman letters</span><span class="sb-m">18 chapters · 700 verses</span></a>
    <a class="sb-row" href="#songs"><span class="sb-t">Śrī Gauḍīya Gīti-guccha</span><span class="sb-f">Verses and translations, searched together with the Gītā</span><span class="sb-m">In the Songbook tab</span></a>
    <h3 class="sb-part">Offline</h3>
    <p class="st-note">The songbook is always on the phone. Save a book here to read and search it with no connection.</p>
    ${lib}
    <p class="st-note">A reference to a book that isn't here yet (such as SB 10.31.1) shows where to read it, and the songs that cite it.</p>
    <p class="sb-credit">The Sanskrit of the Bhagavad-gītā is from the public-domain <a href="https://github.com/gita/gita">gita/gita</a> dataset; its roman transliteration was made for this app.</p>`;
}

async function toggleSave(btn) {
  const b = LIB.find(x => x.id === btn.dataset.id);
  btn.disabled = true;
  try {
    const c = await caches.open(OFFLINE);
    if (await c.match(url(b))) { await c.delete(url(b)); btn.setAttribute('aria-pressed', 'false'); btn.textContent = 'Save offline'; }
    else {
      btn.textContent = 'Saving…';
      const r = await fetch(url(b), { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      await c.put(url(b), r);
      // older copies of the same book go
      for (const k of await c.keys()) if (k.url.includes(b.file) && !k.url.endsWith(url(b))) await c.delete(k);
      btn.setAttribute('aria-pressed', 'true'); btn.textContent = 'Saved ✓';
    }
  } catch (e) { btn.textContent = 'Couldn\'t save — try again online'; }
  btn.disabled = false;
}

// #v-bg: the chapters
function showBook(id) {
  const d = books[id];
  remember('#v-' + id);
  body().innerHTML = bar('#study', 'Study') + `<div class="st-page"><p class="sg-where">The library</p><h2 class="st-h">Śrīmad Bhagavad-gītā</h2>
    <div class="orn" aria-hidden="true">${LOTUS}</div>
    ${d.names.map((n, i) => `<a class="sb-row st-ch" href="#v-${id}-${i + 1}"><span class="st-num">${i + 1}</span><span><span class="sb-t">${esc(n)}</span><span class="sb-m">${d.chapters[i]} verses</span></span></a>`).join('')}
    <p class="sb-credit">${esc(d.credit)}</p></div>`;
  scrollTo(0, 0); enter(body().querySelector('.st-page'));
}
// #v-bg-2: the verses of a chapter
function showChapter(id, c) {
  const d = books[id];
  remember(`#v-${id}-${c}`);
  const vs = d.verses.filter(v => v.c === c);
  body().innerHTML = bar(`#v-${id}`, 'Chapters') + `<div class="st-page"><p class="sg-where">Bhagavad-gītā · Chapter ${c}</p><h2 class="st-h">${esc(d.names[c - 1])}</h2>
    <div class="orn" aria-hidden="true">${LOTUS}</div>
    ${vs.map(v => `<a class="sb-row" href="#v-${id}-${v.c}.${v.v}"><span class="sb-t">${esc(v.ref)}</span><span class="sb-f">${esc(v.rom[0])}</span></a>`).join('')}
    <nav class="sg-nav">${c > 1 ? `<a href="#v-${id}-${c - 1}"><small>Previous</small>Chapter ${c - 1}</a>` : '<span></span>'}${c < d.names.length ? `<a class="nx" href="#v-${id}-${c + 1}"><small>Next</small>Chapter ${c + 1}</a>` : '<span></span>'}</nav></div>`;
  scrollTo(0, 0); enter(body().querySelector('.st-page'));
}

// verses that share the rarer words of this one (in the same book)
let df = null;
const toks = v => [...new Set(v.rom.join(' ').split(/\s+/).map(w => skey(w)).filter(w => w.length >= 5))];
function related(id, v) {
  const d = books[id];
  if (!df) { df = {}; for (const x of d.verses) { x.toks = toks(x); for (const t of x.toks) df[t] = (df[t] || 0) + 1; } }
  const mine = v.toks.filter(t => df[t] > 1 && df[t] <= 12);
  if (!mine.length) return [];
  const score = [];
  for (const x of d.verses) {
    if (x === v) continue;
    let s = 0; const shared = [];
    for (const t of mine) if (x.toks.includes(t)) { s += Math.log(d.verses.length / df[t]); shared.push(t); }
    if (s > 0) score.push({ x, s, shared });
  }
  return score.sort((a, b) => b.s - a.s).filter(r => r.s >= 3.5).slice(0, 5);
}

let lastVerse = null, devOn = store.get('st-dev', true);
// #v-bg-2.47: one verse
async function showVerse(id, v) {
  const d = books[id];
  remember(`#v-${id}-${v.c}.${v.v}`);
  const r = { b: id, n: [v.c, v.v], to: v.to || 0, lila: '' };
  const prev = d.verses[v.i - 1], next = d.verses[v.i + 1];
  const cs = (await citations())[`${id}-${v.c}.${v.v}`] || [];
  const inSongs = [...new Set((v.songs || []).concat(cs.map(c => c.id)))];
  const book = await SB().load();
  const rel = related(id, v);
  body().innerHTML = bar(`#v-${id}-${v.c}`, `Chapter ${v.c}`,
    `<button type="button" id="st-dev" aria-pressed="${devOn}" aria-label="Show the Devanāgarī">देव</button><button type="button" id="st-copy">Copy</button>`) + `
    <article class="sg st-verse">
      <header class="sg-h"><p class="sg-where">Bhagavad-gītā · Chapter ${v.c} · ${esc(d.names[v.c - 1])}</p>
      <h2>${v.to ? `Texts ${v.v}–${v.to}` : `Text ${v.v}`}</h2><div class="orn" aria-hidden="true">${LOTUS}</div></header>
      ${v.sp ? `<p class="st-sp">${esc(v.sp[1])}</p>` : ''}
      <div class="st-dev" lang="sa"${devOn ? '' : ' hidden'}>${v.sp ? `<div class="st-dsp">${esc(v.sp[0])}</div>` : ''}${v.dev.map((l, i) => `<div>${esc(l)}${i === v.dev.length - 1 ? ` ॥ ${toDev(v.ref)} ॥` : i % 2 || v.dev.length === 2 ? ' ।' : ''}</div>`).join('')}</div>
      <div class="sg-v st-rom" lang="sa-Latn">${v.rom.map(l => `<div>${esc(l)}</div>`).join('')}</div>
      <section class="rel st-read"><h3>Translation and commentary</h3>
        <a class="song" href="${vedabase(r)}"><b>Bhagavad-gītā As It Is ↗</b><span>Śrīla Prabhupāda's translation and purport, on Vedabase</span></a>
      </section>
      ${inSongs.length ? `<section class="rel"><h3>In the songbook</h3>${inSongs.map(i => `<a class="song" href="#song-${i}"><b>${esc(book.songs[i].title)}</b><span>${esc(book.songs[i].by[0] || book.songs[i].part)}</span></a>`).join('')}</section>` : ''}
      ${rel.length ? `<section class="rel"><h3>Verses with the same words</h3>${rel.map(x => `<a class="song" href="#v-${id}-${x.x.c}.${x.x.v}"><b>${esc(BOOKS[id].a)} ${esc(x.x.ref)}</b><span>${esc(x.x.rom[0])}</span></a>`).join('')}</section>` : ''}
    </article>
    <nav class="sg-nav">${prev ? `<a href="#v-${id}-${prev.c}.${prev.v}"><small>Previous</small>${esc(BOOKS[id].a)} ${esc(prev.ref)}</a>` : '<span></span>'}${next ? `<a class="nx" href="#v-${id}-${next.c}.${next.v}"><small>Next</small>${esc(BOOKS[id].a)} ${esc(next.ref)}</a>` : '<span></span>'}</nav>
    <p class="sb-credit">${esc(d.credit)}</p>`;
  $('st-dev').addEventListener('click', e => {
    devOn = !devOn; store.set('st-dev', devOn);
    e.currentTarget.setAttribute('aria-pressed', devOn); body().querySelector('.st-dev').hidden = !devOn;
  });
  $('st-copy').addEventListener('click', async e => {
    const t = `${(v.sp ? v.sp[1] + '\n' : '')}${v.rom.join('\n')}\n(Bhagavad-gītā ${v.ref})`;
    try { await navigator.clipboard.writeText(t); e.target.textContent = 'Copied'; } catch (x) { e.target.textContent = 'Couldn\'t copy'; }
    setTimeout(() => { e.target.textContent = 'Copy'; }, 1600);
  });
  const dx = lastVerse && lastVerse.b === id ? (v.i > lastVerse.i ? 40 : v.i < lastVerse.i ? -40 : 0) : 0;
  lastVerse = { b: id, i: v.i };
  scrollTo(0, 0); enter(body().querySelector('.st-verse'), dx);
}
const toDev = s => String(s).replace(/\d/g, d => '०१२३४५६७८९'[d]).replace('–', '-');

// a reference to a book not in the library
async function showRef(r) {
  remember('#v-' + r.key);
  const cs = (await citations())[r.key] || [];
  const inLib = !!books[r.b];
  body().innerHTML = bar('#study', 'Study') + `<article class="sg st-verse">
    <header class="sg-h"><p class="sg-where">${esc(BOOKS[r.b].n)}</p><h2>${esc(refName(r))}</h2><div class="orn" aria-hidden="true">${LOTUS}</div></header>
    <p class="st-note">${inLib ? 'There is no such verse in this book. Check the numbers.' : 'This book isn\'t in the app\'s library yet.'}</p>
    ${inLib ? '' : `<section class="rel st-read"><h3>Read it</h3><a class="song" href="${vedabase(r)}"><b>Vedabase ↗</b><span>Śrīla Prabhupāda's edition, with translation and purport</span></a></section>`}
    ${cs.length ? `<section class="rel"><h3>Cited in the songbook</h3>${cs.map(c => `<a class="song" href="#song-${c.id}"><b>${esc(c.title)}</b><span>${SB().rich(c.src)}</span></a>`).join('')}</section>` : ''}
  </article>`;
  scrollTo(0, 0); enter(body().querySelector('.st-verse'));
}

async function route(h) {
  const out = body();
  if (h === '#study') return showHome();
  const m = h.match(/^#v-([a-z]+)(?:-(?:(adi|madhya|antya)-)?([\d.]+(?:-\d+)?))?$/);
  if (!m || !BOOKS[m[1]]) { history.replaceState(history.state, '', '#study'); return showHome(); }
  const id = m[1];
  if (LIB.some(b => b.id === id) && !books[id]) {
    out.innerHTML = bar('#study', 'Study') + '<p class="sb-msg">Opening the book…</p>';
    try { await loadBook(id); } catch (e) { out.innerHTML = bar('#study', 'Study') + '<p class="sb-msg">This book couldn\'t load. Connect to the internet once, or save it for offline use from the Study page.</p>'; return; }
  }
  if (location.hash !== h) return;     // moved on while loading
  if (!m[3]) return books[id] ? showBook(id) : showHome();
  if (books[id] && /^\d+$/.test(m[3]) && books[id].names[+m[3] - 1]) return showChapter(id, +m[3]);
  const r = keyRef(h.slice(3));
  if (!r) return showHome();
  const v = findVerse(r);
  return v ? showVerse(id, v) : showRef(r);
}

body().addEventListener('click', e => {
  const ex = e.target.closest('.st-ex button');
  if (ex) { query = ex.dataset.q; store.set('st-q', query); $('st-q').value = query; results(false); return; }
  const dl = e.target.closest('.st-dl');
  if (dl) toggleSave(dl);
});
// on a verse, swipe sideways for the next or previous verse
if (window.swipe) window.swipe($('view-study'), () => body().querySelector('.st-verse'), k => {
  const a = body().querySelector(k > 0 ? '.sg-nav a.nx' : '.sg-nav a:not(.nx)');
  if (!a) return false;
  SB().go(a.getAttribute('href'));
});

window.Study = { route, refOf: src => { const r = parseRef(String(src).replace(/<[^>]+>/g, ''), false); return r ? r.key : null; }, parseRef };
if (/^#(study|v-)/.test(location.hash)) route(location.hash);
}
