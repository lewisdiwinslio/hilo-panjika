#!/usr/bin/env python3
"""Build the Study tab's books from the Vedabase Original ePubs (vedabase.cc, the original editions of Śrīla
Prabhupāda's books), fetched by the "Fetch books" action onto the books-src branch.

  git clone --depth 1 -b books-src https://github.com/lewisdiwinslio/hilo-panjika books-src
  python3 scripts/build-books.py books-src

Writes data/study/<file>.json, one per volume: bg (Bhagavad-gītā As It Is, 1972), sb-1 … sb-10 (Śrīmad-Bhāgavatam,
by canto), cc-adi, cc-madhya, cc-antya (Śrī Caitanya-caritāmṛta, 1975). Each verse keeps its original-script text
(Devanāgarī or Bengali), roman text, synonyms, translation and purport. Front matter, and the passages the ePubs
restore from the German edition (not Śrīla Prabhupāda's English), are left out.
"""
import gzip, hashlib, html, json, pathlib, re, sys, zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
VOLS = [('bg', 'vbo-bg', 'bg', 'Bhagavad-gītā As It Is', 'BG', 'Bhagavad-gītā As It Is (1972 Macmillan edition)')] + \
       [(f'sb-{n}', f'vbo-sb-{n}', 'sb', f'Śrīmad-Bhāgavatam, Canto {n}', 'SB', 'Śrīmad-Bhāgavatam (original editions)') for n in range(1, 11)] + \
       [(f'cc-{l}', f'vbo-cc-{l}', 'cc', f'Śrī Caitanya-caritāmṛta, {L}', 'CC', 'Śrī Caitanya-caritāmṛta (1975 edition)')
        for l, L in [('adi', 'Ādi-līlā'), ('madhya', 'Madhya-līlā'), ('antya', 'Antya-līlā')]] + \
       [('iso', 'vbo-iso', 'iso', 'Śrī Īśopaniṣad', 'Īśo', 'Śrī Īśopaniṣad (original edition)'),
        ('noi', 'vbo-noi', 'noi', 'The Nectar of Instruction', 'NOI', 'The Nectar of Instruction (original edition)')]
# Śrīla Prabhupāda's books in chapters of prose (and Teachings of Queen Kuntī, whose chapters each take a verse of SB 1.8)
PROSE = [('nod', 'The Nectar of Devotion'), ('kb', 'Kṛṣṇa, the Supreme Personality of Godhead'), ('tlc', 'Teachings of Lord Caitanya'),
         ('tqk', 'Teachings of Queen Kuntī'), ('lob', 'Light of the Bhāgavata'), ('poy', 'The Perfection of Yoga'),
         ('pop', 'The Path of Perfection'), ('bbd', 'Beyond Birth and Death'), ('rv', 'Rāja-vidyā: The King of Knowledge'),
         ('ttp', 'The Topmost Yoga System')]

KEEP = {'em', 'i', 'strong', 'b', 'br'}


def clean(h):
    """Inner HTML of a paragraph: keep only italics, bold and line breaks."""
    h = re.sub(r'<(/?)(\w+)[^>]*?(/?)>', lambda m: (f'<{m.group(1)}{ {"strong": "b", "em": "i"}.get(m.group(2), m.group(2)) }{"/" if m.group(3) else ""}>'
                                                    if m.group(2) in KEEP else ''), h)
    h = h.replace('<br/>', '<br>')
    h = re.sub(r'\[\[[^|\]]*\|\s*(.*?)\s*\]\]', r'\1', h)     # [[bg/4/9|[Bg. 4.9] ]] → [Bg. 4.9]
    h = html.unescape(re.sub(r'\s+', ' ', h)).strip()
    # unescape may bring back < and >: escape them, then restore the kept tags
    h = h.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
    h = re.sub(r'&lt;(/?)(i|b|br)&gt;', r'<\1\2>', h)
    h = re.sub(r'\s*\\\\\s*', '<br>', h)                     # Vedabase's " \\ ": a new line in a list or a dialogue
    return h.replace('\\', '')


def text(h):
    h = re.sub(r'\s*\\\\\s*', '\n', h).replace('\\', '')
    return html.unescape(re.sub(r'<[^>]+>', '', re.sub(r'<br\s*/?>', '\n', h))).strip()


def script(s):
    if re.search('[ঀ-৿]', s): return 'bn'
    if re.search('[ऀ-ॿ]', s): return 'sa'
    return ''


def paras(section):
    section = re.sub(r'<div class="restituido">.*?</div>', '', section, flags=re.S)
    section = re.sub(r'<h2 class="section-label">.*?</h2>', '', section)
    return [c for c in (clean(p) for p in re.findall(r'<p[^>]*>(.*?)</p>', section, flags=re.S)) if c]


def section(page, cls):
    m = re.search(rf'<div class="{cls}">(.*?)</div>\s*(?=<div class=|$)', page, flags=re.S)
    return m.group(1) if m else ''


def spine(z):
    """The ePub's pages in reading order (its content.opf), without the cover and the table of contents."""
    opf_name = next(n for n in z.namelist() if n.endswith('.opf'))
    opf = z.read(opf_name).decode('utf-8')
    base = opf_name.rsplit('/', 1)[0] + '/' if '/' in opf_name else ''
    items = {m.group(1): m.group(2) for m in re.finditer(r'<item\s[^>]*?id="([^"]+)"[^>]*?href="([^"]+)"', opf)}
    items.update({m.group(2): m.group(1) for m in re.finditer(r'<item\s[^>]*?href="([^"]+)"[^>]*?id="([^"]+)"', opf)})
    out = [base + items[i] for i in re.findall(r'<itemref\s[^>]*?idref="([^"]+)"', opf) if i in items]
    return [n for n in out if n.endswith('.xhtml') and not re.search(r'(cover|nav|toc)\.xhtml$', n)]


def parse(epub, book):
    z = zipfile.ZipFile(epub)
    files = spine(z)
    names, verses = {}, []
    for n in files:
        t = z.read(n).decode('utf-8')
        h = re.search(r'<h1 class="chapter-heading">(.*?)</h1>', t, flags=re.S)
        for page in re.findall(r'<section class="verse-page">(.*?)</section>', t, flags=re.S):
            head = text(re.search(r'<h1 class="verse-heading">(.*?)</h1>', page, flags=re.S).group(1))
            m = re.fullmatch(r'(?:(adi|madhya|antya)\.)?([\d.]+?)(?:-(\d+))?', head)
            if not m: continue
            nums = [int(x) for x in m.group(2).split('.')]
            if nums[-1] == 0: continue                       # SB 2.1.0 and the like: a chapter's opening, not a verse
            ch = nums[-2] if len(nums) > 1 else 0
            if ch not in names and h:
                names[ch] = re.sub(r'^(Chapter \d+:\s*)+', '', text(h.group(1))).strip()
            qs = re.findall(r'<blockquote class="verse">(.*?)</blockquote>', section(page, 'sanskrit-verse'), flags=re.S)
            orig = [q for q in qs if script(q)]
            rom = [q for q in qs if not script(q)]
            v = {'n': nums}
            if m.group(3): v['to'] = int(m.group(3))
            if orig:
                v['os'] = script(orig[0])
                v['o'] = [l.strip() for l in text('<br/>'.join(orig)).split('\n') if l.strip()]
            v['r'] = [l.strip() for l in text('<br/>'.join(rom)).split('\n') if l.strip()]
            syn = paras(section(page, 'synonyms-section'))
            if syn: v['s'] = ' '.join(syn)
            tr = paras(section(page, 'translation-section'))
            v['t'] = ' '.join(tr)
            pp = paras(section(page, 'purport-section'))
            if pp: v['p'] = pp
            verses.append(v)
    return names, verses


# ---------- citations: where a purport names another verse ----------
# Vanisource writes BG, SB, CC, BS and ISO in capitals, and Adi without its accent
ABBR = [(r'Bg\.?|BG|Bhagavad-gītā|<i>Bhagavad-gītā</i>', 'bg'), (r'SB|<i>SB</i>|Bhāg\.?|<i>Bhāg\.</i>|Śrīmad-Bhāgavatam|<i>Śrīmad-Bhāgavatam</i>', 'sb'),
        (r'Cc\.?|CC|<i>Cc\.</i>|Caitanya-caritāmṛta|<i>Caitanya-caritāmṛta</i>', 'cc'), (r'Bs\.?|BS|<i>Bs\.</i>|Brahma-saṁhitā,?|<i>Brahma-saṁhitā</i>,?', 'bs'),
        (r'Īśo\.?|ISO|Śrī Īśopaniṣad|<i>Śrī Īśopaniṣad</i>|<i>Īśopaniṣad</i>', 'iso')]
PARTS = {'bg': 2, 'sb': 3, 'cc': 2, 'bs': 2, 'iso': 1, 'noi': 1}
LILA = {'ādi': 'adi', 'adi': 'adi', 'madhya': 'madhya', 'antya': 'antya'}
NUMS = r'\d+(?:\.\d+)*(?:-\d+)?(?:\s*(?:,|and|;)\s*\d+(?:\.\d+)*(?:-\d+)?)*'
CITE = re.compile(r'[(\[]\s*(?:(' + '|'.join(a for a, _ in ABBR) + r')\s*)?(?:(Ādi|Adi|Madhya|Antya)(?:-līlā)?,?\s*)?(' + NUMS + r')\s*[)\]]')


# "Śrīmad-Bhāgavatam (11.3.43)", "<i>Bhagavad-gītā</i> (9.34)": the book's name, then the numbers in brackets
NAMED = re.compile(r'(?:<i>)?(Śrīmad-Bhāgavatam|Bhagavad-gītā|Gītā|Caitanya-caritāmṛta|Brahma-saṁhitā)(?:</i>)?,?\s*(?:(Ādi|Madhya|Antya)(?:-līlā)?,?\s*)?\((' + NUMS + r')\)')
NAMED_BOOK = {'Śrīmad-Bhāgavatam': 'Bhāg.', 'Bhagavad-gītā': 'Bg.', 'Gītā': 'Bg.', 'Caitanya-caritāmṛta': 'Cc.', 'Brahma-saṁhitā': 'Bs.'}


def citations(text, here_book, here_lila):
    """Verse keys (bg-2.47, sb-1.2.6, cc-adi-1.7) named in a purport paragraph."""
    out = []
    text = text + ' ' + ' '.join(f"({NAMED_BOOK[m.group(1)]} {m.group(2) + ' ' if m.group(2) else ''}{m.group(3)})" for m in NAMED.finditer(text))
    for m in CITE.finditer(text):
        ab, lila, nums = m.group(1), m.group(2), m.group(3)
        book = next((b for a, b in ABBR if ab and re.fullmatch(a, ab)), None) if ab else None
        if lila and not book: book = 'cc'
        if not book:
            book = here_book            # bare numbers: the same book
            if not book or (book == 'cc' and not lila): continue
        if book not in PARTS: continue
        if book == 'cc':
            lila = LILA[lila.lower()] if lila else (here_lila if not ab else None)
            if not lila: continue
        prev = None
        for num in re.split(r'\s*(?:,|and|;)\s*', nums):
            ns = num.split('-')[0].split('.')
            if len(ns) < PARTS[book] and prev and len(ns) == 1: ns = prev[:-1] + ns     # "5.18, 19"
            if len(ns) != PARTS[book]:
                if book == 'bs' and len(ns) == 1: ns = ['5'] + ns
                else: continue
            prev = ns
            out.append(f"{book}-{lila + '-' if book == 'cc' else ''}{'.'.join(str(int(x)) for x in ns)}")
    return out


def plain(h):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', h.replace('<br>', ' ')))).strip()


def parse_prose(epub):
    """Chapters of a prose book: [{'h': title, 'p': [paragraph | {'q': verse lines} | {'h': subheading}]}]."""
    z = zipfile.ZipFile(epub)
    files = spine(z)
    chapters = []
    for n in files:
        t = z.read(n).decode('utf-8')
        for page in re.findall(r'<section class="verse-page">(.*?)</section>', t, flags=re.S):
            head = text(re.search(r'<h1 class="verse-heading">(.*?)</h1>', page, flags=re.S).group(1)).strip('#* ').strip()
            page = re.sub(r'<div class="restituido">.*?</div>', '', page, flags=re.S)
            page = re.sub(r'<h2 class="section-label">.*?</h2>', '', page)
            page = re.sub(r'<h1 class="verse-heading">.*?</h1>', '', page, flags=re.S)
            tb = re.search(r'<p class="translation-body">(.*?)</p>', page, flags=re.S)
            if tb:                                        # Teachings of Queen Kuntī: the "translation" is the chapter's title
                head = text(tb.group(1)) if head.isdigit() else head
                page = page.replace(tb.group(0), '')
            items = []
            for m in re.finditer(r'<(p|blockquote|h3|h4)[^>]*>(.*?)</\1>', page, flags=re.S):
                tag, inner = m.group(1), m.group(2)
                if tag == 'blockquote':
                    items.append({'q': '<br>'.join(clean(l) for l in re.split(r'<br\s*/?>', inner) if clean(l))})
                elif tag in ('h3', 'h4'):
                    h = clean(inner)
                    if h and text(h) != head: items.append({'h': h})
                else:
                    c = clean(inner)
                    if c: items.append(c)
            if len(head) > 80 and 'lob' in str(epub):    # Light of the Bhāgavata: its pages are captions, not chapters
                if not chapters: chapters.append({'h': '', 'p': []})
                chapters[-1]['p'] += items or [clean(head)]
                continue
            if head in ('Dedication', 'Words from Apple'): continue
            chapters.append({'h': head, 'p': items})
    return [c for c in chapters if c['p']]


ORD = {w: i + 1 for i, w in enumerate('first second third fourth fifth sixth seventh eighth ninth tenth'.split())}
NUMS = 'One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen Twenty'.split()
CTRL = re.compile(r'[\x00-\x08\x0b-\x1f\x7f\xad]')


def unhyphen(t):
    return CTRL.sub('', re.sub(r'(?<=\w)\xad\s+(?=[a-zāīūṛṣṇṭḍśñṅṁḥ])', '', t))      # a word hyphenated at a line's end: "trans­ gressed"


def tidy_title(h):
    h = CTRL.sub('', h)
    h = re.sub(r'[ऀ-ॿঀ-৿]+[^\w]*', '', h).strip(' ·')            # Devanāgarī or Bengali letters
    h = re.sub(r'-\s*·\s*', '-', h)                                                    # "Navadvīpa- · dhāma"
    h = re.sub(r':\s*·\s*', ': ', h)
    parts = h.split(' · ')                                                             # a line broken mid-phrase
    h = parts[0]
    for x in parts[1:]:
        h += (' ' if re.match(r'[a-z&(]', x) and not re.search(r'\b(Verse|Text|Chapter|Song|Act|Part) [\w-]+$', h) else ' · ') + x
    m = re.match(r'(?i)(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth) chapter\b\s*·?\s*', h)
    if m: h = f'Chapter {NUMS[ORD[m.group(1).lower()] - 1]} · ' + h[m.end():]
    h = re.sub(r'\b(Verse|Chapter|Text|Song|Act|Part)s? (one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b',
               lambda m: m.group(0).split(' ')[0] + ' ' + m.group(2).capitalize(), h)
    h = re.sub(r'^((?:Chapter|Part|Text) [\w-]+?) (?=[A-ZĀĪŪŚṢṚṬḌṆ])(?!Verses?\b)', r'\1 · ', h)   # "Text 1 Uttama-bhakti"
    h = re.sub(r'^(\w+ Shower of Nectar) (?=[A-Z])', r'\1 · ', h)
    h = re.sub(r'\s+', ' ', h).strip(' ·')
    return h


def tidy_book(d):
    """Titles as the PDFs and ePubs leave them, put right; pages with next to no text (portraits and their captions)
    and the publisher's lists at the end left out."""
    d = json.loads(json.dumps(d))
    out = []
    for c in d['chapters']:
        if re.match(r'(?i)(publications available|other books|books by|centres|worldwide)', c['h']): break
        c['h'] = tidy_title(c['h'])
        if not re.search(r'\w', c['h']) and out:                    # "•": no title, it belongs to the page before
            out[-1]['p'] += c['p']; continue
        if re.fullmatch(r'(Text|Verse|Chapter|Śloka) [\w–-]+', c['h']):  # "Text 1", its name just after
            for j, x in enumerate(c['p'][:2]):
                if isinstance(x, dict) and 'h' in x and len(x['h']) < 70:
                    c['h'] += ' · ' + x['h']; del c['p'][j]; break
        c['p'] = [unhyphen(x) if isinstance(x, str) else {k: unhyphen(v) if k != 'h' else tidy_title(v) for k, v in x.items()}
                  for x in c['p']]
        text = sum(len(re.sub(r'<[^>]+>', '', x if isinstance(x, str) else ' '.join(x.values()))) for x in c['p'])
        if text < 80 and not c.get('ref') and len(d['chapters']) > 3: continue
        out.append(c)
    d['chapters'] = out
    return d


def main(src):
    src = pathlib.Path(src)
    dest = ROOT / 'data/study'; dest.mkdir(exist_ok=True)
    files, index, cites, prose_titles = [], [], {}, {}
    onv = {}                                              # a verse → the chapters written on it
    lec = {}                                              # a verse → Śrīla Prabhupāda's lectures on it
    hk = {}                                               # a verse → the hari-kathā that quotes it
    for fid, fname, book, title, abbr, edition in VOLS:
        f = src / f'{fname}.epub'
        if not f.exists():
            print('missing', f); continue
        names, verses = parse(f, book)
        out = {'id': fid, 'book': book, 'title': title, 'abbr': abbr,
               'credit': f'{edition}, by His Divine Grace A. C. Bhaktivedanta Swami Prabhupāda. © The Bhaktivedanta Book Trust International, '
                         'used with permission. Text from Vedabase Original (vedabase.cc).',
               'names': {str(k): v for k, v in sorted(names.items())}, 'verses': verses}
        p = dest / f'{fid}.json'
        p.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        nt = sum(1 for v in verses if not v['t'])
        print(f'{fid}: {len(verses)} verses, {len(names)} chapters, {p.stat().st_size // 1024} KB, {nt} without translation')
        lila = fid.split('-')[1] if book == 'cc' else ''
        files.append(stamp(p, {'id': fid, 'book': book, 'title': title, 'count': len(verses), 'chapters': len(names)}))
        for v in verses:
            key = f"{book}-{lila + '-' if lila else ''}{'.'.join(map(str, v['n']))}"
            index.append([len(files) - 1, '.'.join(map(str, v['n'])), v.get('to', 0), ' '.join(v['r']), plain(v['t'])])
            for t in sorted(set(c for para in v.get('p', []) + [v['t']] for c in citations(para, book, lila))):
                if t != key: cites.setdefault(t, []).append(key)
    # the prose books: searched when they're on the phone, so not in the index
    for fid, title in PROSE:
        f = src / f'vbo-{fid}.epub'
        if not f.exists(): print('missing', f); continue
        chs = parse_prose(f)
        if fid == 'lob' and chs and not chs[0]['h']: chs[0]['h'] = title
        if fid == 'tqk':                                  # chapter N takes SB 1.8.(17 + N)
            for c in chs:
                m = re.match(r'(\d+)\.', c['h'])
                if m: c['ref'] = f'sb-1.8.{17 + int(m.group(1))}'
        for i, c in enumerate(chs):
            if c.get('ref'): cites.setdefault(c['ref'], []).append(f'@{fid}-{i + 1}'); onv.setdefault(c['ref'], []).append(f'@{fid}-{i + 1}')
        out = {'id': fid, 'book': fid, 'kind': 'prose', 'title': title,
               'credit': f'{title}, by His Divine Grace A. C. Bhaktivedanta Swami Prabhupāda (original edition). © The Bhaktivedanta Book Trust '
                         'International, used with permission. Text from Vedabase Original (vedabase.cc).',
               'chapters': chs}
        p = dest / f'{fid}.json'
        p.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        files.append(stamp(p, {'id': fid, 'book': fid, 'kind': 'prose', 'title': title, 'count': len(chs), 'chapters': len(chs)}))
        prose_titles[fid] = [title] + [c['h'] for c in chs]
        # what these chapters cite counts too
        for i, c in enumerate(chs):
            for t in sorted(set(k for para in c['p'] for k in citations(para if isinstance(para, str) else para.get('q') or para.get('h') or '', 'bg' if fid in ('poy', 'pop', 'bbd', 'rv') else '', ''))):
                cites.setdefault(t, []).append(f'@{fid}-{i + 1}')
        print(f'{fid}: {len(chs)} chapters, {p.stat().st_size // 1024} KB')
    # books built by their own scripts, if they have been: other editions of the Gītā (build-gvp-bg.py, build-scs-gita.py)
    # and prose books from PDFs (build-pdf-prose.py)
    for bid in ['gbg', 'sgita']:
        g = dest / f'{bid}.json'
        if not g.exists(): continue
        d = json.loads(g.read_text(encoding='utf-8'))
        files.append(stamp(g, {'id': bid, 'book': bid, 'title': d['title'], 'count': len(d['verses']), 'chapters': len(d['names'])}))
        for v in d['verses']:
            key = f"{bid}-" + '.'.join(map(str, v['n']))
            index.append([len(files) - 1, '.'.join(map(str, v['n'])), v.get('to', 0), ' '.join(v['r']), plain(v['t'])])
            paras = [x if isinstance(x, str) else x.get('q') or x.get('qt') or '' for c in v.get('c', []) for x in c['p']]
            for t in sorted(set(c for para in paras for c in citations(para, 'bg', ''))):
                if t != 'bg-' + '.'.join(map(str, v['n'])): cites.setdefault(t, []).append(key)
        print(f"{bid}: {len(d['verses'])} verses")
    for g in sorted(dest.glob('*.json')):
        if g.stem in {f['id'] for f in files} or g.stem in ('index', 'files', 'catalog', 'titles', 'readings', 'glossary'): continue
        d = json.loads(g.read_text(encoding='utf-8'))
        if d.get('kind') != 'prose': continue
        t = tidy_book(d)
        if t != d: g.write_text(json.dumps(t, ensure_ascii=False, separators=(',', ':')), encoding='utf-8'); d = t
        fid, chs = d['id'], d['chapters']
        files.append(stamp(g, {'id': fid, 'book': fid, 'kind': 'prose', 'title': d['title'], 'count': len(chs), 'chapters': len(chs)}))
        prose_titles[fid] = [d['title']] + [c['h'] for c in chs]
        if d.get('lectures'):                             # Śrīla Prabhupāda's lectures (build-lectures.py): each on its verses
            for i, c in enumerate(chs):
                if not c.get('ref'): continue
                head, last = re.match(r'(.*?)(\d+)$', c['ref']).groups()
                for n in range(int(last), (c.get('to') or int(last)) + 1): lec.setdefault(f'{head}{n}', []).append(f'@{fid}-{i + 1}')
            print(f'{fid}: {len(chs)} lectures'); continue
        if d.get('harikatha'):                            # Śrīla Nārāyaṇa Gosvāmī Mahārāja's talks (build-harikatha.py)
            for i, c in enumerate(chs):
                for k in c.get('refs', []): hk.setdefault(k, []).append(f'@{fid}-{i + 1}')
            print(f'{fid}: {len(chs)} talks'); continue
        for i, c in enumerate(chs):                       # a chapter on one verse (Veṇu-gīta, Gopī-gīta …)
            if c.get('ref'):
                head, last = re.match(r'(.*?)(\d+)$', c['ref']).groups()          # sb-10.21.5, noi-5
                for n in range(int(last), (c.get('to') or int(last)) + 1):
                    cites.setdefault(f'{head}{n}', []).append(f'@{fid}-{i + 1}'); onv.setdefault(f'{head}{n}', []).append(f'@{fid}-{i + 1}')
        for i, c in enumerate(chs):
            for t in sorted(set(k for para in c['p'] for k in citations(para if isinstance(para, str) else para.get('q') or para.get('qt') or para.get('h') or '', '', ''))):
                cites.setdefault(t, []).append(f'@{fid}-{i + 1}')
        print(f'{fid}: {len(chs)} chapters (from its PDF)')
    # the search index: every verse's roman text and translation, and which purports cite which verse
    cites = {k: list(dict.fromkeys(v)) for k, v in cites.items()}      # each source once
    # a citation read wrongly ("Bg. 17.56", a Bhakti-rasāmṛta-sindhu number taken for the Bhāgavatam's) points at a verse
    # that does not exist; in books the library holds whole, such targets are dropped
    have = set()
    for fi, n, to, *_ in index:
        f = files[fi]; book = f['book'] + ('-' + f['id'].split('-', 1)[1] if f['book'] == 'cc' else '')
        head, last = n.rsplit('.', 1) if '.' in n else ('', n)
        for x in range(int(last), (to or int(last)) + 1): have.add(f"{book}-{head + '.' if head else ''}{x}")
    whole = re.compile(r'(bg|cc-adi|cc-madhya|cc-antya|iso|noi|sb-[1-9]\.|sb-10\.([1-9]|1[0-3])\.)')
    for t in [t for t in cites if whole.match(t) and t not in have]: del cites[t]
    for t in cites: cites[t] = [x for x in cites[t] if x.startswith('@') or not whole.match(x) or x in have]
    idx = {'files': files, 'v': index, 'cites': cites, 'prose': prose_titles, 'ch': onv, 'lec': lec, 'hk': hk}
    p = dest / 'index.json'
    p.write_text(json.dumps(idx, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'index: {len(index)} verses, {len(cites)} verses cited, {sum(map(len, cites.values()))} citations, {p.stat().st_size // 1024} KB')
    # the catalogue (scripts/catalog.json): each main text and the books under it, marked when they're in the library
    have = {f['book'] for f in files} | {f['id'] for f in files}
    cat = json.loads((ROOT / 'scripts/catalog.json').read_text(encoding='utf-8'))
    hp = ROOT / 'scripts/harikatha.json'                  # the hari-kathā, by year
    if hp.exists():
        hs = json.loads(hp.read_text(encoding='utf-8'))
        at = next((i for i, t in enumerate(cat['texts']) if t['id'] == 'orig'), len(cat['texts']))
        cat['texts'].insert(at, {'id': 'hk', 'title': 'Hari-kathā of Śrīla Nārāyaṇa Gosvāmī Mahārāja', 'by': 'Talks from purebhakti.com',
                                 'books': [{'id': x['id'], 'title': x['title'], 'by': f"{x['count']} talks", 'kind': 'harikatha'} for x in hs]})
    lp = ROOT / 'scripts/lectures.json'                   # the lecture books, under their own heading
    if lp.exists():
        ls = json.loads(lp.read_text(encoding='utf-8'))
        at = next((i for i, t in enumerate(cat['texts']) if t['id'] == 'orig'), len(cat['texts']))
        cat['texts'].insert(at, {'id': 'lec', 'title': 'Lectures of Śrīla Prabhupāda', 'by': 'Transcripts from Vanisource',
                                 'books': [{'id': x['id'], 'title': x['title'], 'by': f"{x['count']} lectures", 'kind': 'lectures'} for x in ls]})
    tk = ROOT / 'scripts/talks.json'                      # conversations and letters (build-talks.py), by year
    if tk.exists():
        ts = json.loads(tk.read_text(encoding='utf-8'))
        at = next((i for i, t in enumerate(cat['texts']) if t['id'] == 'orig'), len(cat['texts']))
        for kid, title, unit in [('lt', 'Letters of Śrīla Prabhupāda', 'letters'), ('cv', 'Conversations of Śrīla Prabhupāda', 'conversations')]:
            xs = [x for x in ts if x['kind'] == kid]
            if xs: cat['texts'].insert(at, {'id': 'conv' if kid == 'cv' else 'letters', 'title': title, 'by': 'From Vanisource',
                                            'books': [{'id': x['id'], 'title': x['title'], 'by': f"{x['count']} {unit}", 'kind': unit} for x in xs]})
    for t in cat['texts']:
        for b in t['books']:
            b['have'] = b['id'] in have
            b.pop('file', None)
    cat.pop('note', None)
    (dest / 'catalog.json').write_text(json.dumps(cat, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    # the list the app reads first: each file with a version (its content hash, so phones fetch a changed file again)
    # and its download size
    # every chapter's title, small enough for the calendar's readings for today (study.js readingsFor)
    names = {}
    for f in files:
        if f.get('kind') == 'prose': continue
        d = json.loads((dest / f'{f["id"]}.json').read_text(encoding='utf-8'))
        if d.get('names'): names[f['id']] = d['names']
    tp = dest / 'titles.json'
    tp.write_text(json.dumps({'prose': prose_titles, 'names': names}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    lst = {'index': stamp(p, {'id': 'index'}), 'titles': stamp(tp, {'id': 'titles'}), 'files': files}
    gp = dest / 'glossary.json'                           # build-glossary.py: the GVP books' glossaries
    if gp.exists(): lst['glossary'] = stamp(gp, {'id': 'glossary'})
    (dest / 'files.json').write_text(json.dumps(lst, ensure_ascii=False, indent=1), encoding='utf-8')


def stamp(p, d):
    b = p.read_bytes()
    d['v'] = hashlib.sha1(b).hexdigest()[:8]
    d['kb'] = round(len(gzip.compress(b, 6)) / 1024)      # GitHub Pages sends it compressed
    return d


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'books-src')
