#!/usr/bin/env python3
"""Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja's hari-kathā, from purebhakti.com (used with permission).

    python3 scripts/build-harikatha.py <pb-src folder>/discourses.json

The "Fetch purebhakti" action keeps the discourses (Teachers › Bhakti Discourses, by year) on the pb-src branch.
This writes data/study/hk*.json, prose books of a few years each, every talk a chapter:
  {h: title · place, date, p: [paragraphs, {q: verse}], refs: [verse keys it quotes], src: its purebhakti page}
and scripts/harikatha.json, the list of them. build-books.py records which talks quote each verse (`hk` in
index.json), so a verse page lists "Śrīla Nārāyaṇa Gosvāmī Mahārāja's hari-kathā" on it.
"""
import sys as _s; _s.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parent)); from balance import balanced
import html, json, re, sys, pathlib, unicodedata, datetime

ROOT = pathlib.Path(__file__).resolve().parent.parent
DEST = ROOT / 'data/study'
MAX = 2_300_000
CUT_OK = lambda a, b: a['_y'] != b['_y']        # between years
CREDIT = ('Hari-kathā of Śrī Śrīmad Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja, from purebhakti.com, '
          '© Gauḍīya Vedānta Publications, used with permission. Transcribed and edited by the Harikatha team.')
MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']


def ascii_fold(s):
    s = unicodedata.normalize('NFD', s)
    return ''.join(c for c in s if not unicodedata.combining(c))


# ---- the verses a talk quotes ----
BOOKS = [(r'(?:srimad[\s-]*)?bhagavatam|bhagavata|s\.?\s?b\.?|bhag\.?', 'sb', 3),
         (r'(?:srimad[\s-]*)?bhagavad[\s-]*gita|gita|b\.?\s?g\.?|bg', 'bg', 2),
         (r'(?:sri\s+)?caitanya[\s-]*carit\w*|c\.?\s?c\.?', 'cc', 2),
         (r'(?:sri\s+)?isopanisad|iso\.?', 'iso', 1),
         (r'(?:sri\s+)?upadesamrta|upadesamrita|noi|nectar of instruction', 'noi', 1),
         (r'(?:sri\s+)?brahma[\s-]*samhita|bs', 'bs', 2)]
LILA = {'adi': 'adi', 'madhya': 'madhya', 'madya': 'madhya', 'antya': 'antya'}
REF = re.compile(r'(?P<name>(?:' + '|'.join(b for b, _, _ in BOOKS) + r'))?[\s,.:]*'
                 r'(?:(?P<lila>adi|madhya|madya|antya)(?:[\s-]*lila)?[\s,.:]*)?'
                 r'(?P<nums>\d{1,3}(?:\.\d{1,3}){0,2})(?:\s*[-–]\s*\d{1,3})?(?=[\s,;:)\].]|$)', re.I)


def refs(text):
    t = ascii_fold(text).replace('&nbsp;', ' ')
    out = []
    for m in REF.finditer(t):
        name, lila, nums = (m.group('name') or '').lower().strip(), (m.group('lila') or '').lower(), m.group('nums')
        ns = nums.split('.')
        book = next((b for pat, b, _ in BOOKS if name and re.fullmatch(pat, name, re.I)), None)
        if lila and book in (None, 'cc'): book = 'cc'
        if not book:
            # numbers with no book named: only "(10.31.9)", three numbers in brackets, which can only be the Bhāgavatam
            if len(ns) == 3 and t[max(0, m.start('nums') - 1):m.start('nums')] == '(': book = 'sb'
            else: continue
        parts = next(p for _, b, p in BOOKS if b == book)
        if book == 'bs' and len(ns) == 1: ns = ['5'] + ns
        if len(ns) != parts or (book == 'cc' and not lila): continue
        if any(int(x) == 0 for x in ns): continue
        if book == 'sb' and not (1 <= int(ns[0]) <= 12): continue
        if book == 'bg' and not (1 <= int(ns[0]) <= 18 and int(ns[1]) <= 78): continue
        out.append(f"{book}-{LILA[lila] + '-' if book == 'cc' else ''}{'.'.join(str(int(x)) for x in ns)}")
    return out


# ---- a talk's text ----
def inline(h):
    h = re.sub(r'<br\s*/?>', '\n', h)
    h = re.sub(r'<(/?)(?:em|i)(?:\s[^>]*)?>', r'<\1i>', h)
    h = re.sub(r'<(/?)(?:strong|b)(?:\s[^>]*)?>', r'<\1b>', h)
    h = re.sub(r'<(?!/?(?:i|b)>)[^>]+>', '', h)
    h = html.unescape(h).replace(' ', ' ')
    h = h.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
    h = re.sub(r'&lt;(/?[ib])&gt;', r'<\1>', h)
    h = re.sub(r'<([ib])>\s*</\1>', '', h)
    return re.sub(r'[ \t]+', ' ', re.sub(r' *\n *', '\n', h)).strip()


CREDITS = re.compile(r'^(?:<[ib]>)*\s*(?:\[?\s*(?:Assistant\s+)?Editor|Transcri|Typist|Typed|Proof[- ]?reader|Translat(?:or|ed by)|Fidelity|Layout|Paintings? copyright|Photos?\b|Editorial|Audio)', re.I)


def body(h):
    blocks = re.findall(r'<(p|h[1-6]|blockquote|li|div)(?:\s[^>]*)?>(.*?)</\1>', h, flags=re.S) or [('p', h)]
    out = []
    for tag, x in blocks:
        t = inline(x)
        if not t: continue
        if re.fullmatch(r'(?i)(movie|mp3|\(cc\)|\s)+|edition \d+', re.sub(r'</?[ib]>', '', t)): continue
        if CREDITS.match(t) or (t.count('\n') and all(CREDITS.match(l) or not l.strip() for l in t.split('\n'))): continue
        lines = [l for l in t.split('\n') if l.strip()]
        plain = re.sub(r'</?[ib]>', '', t)
        whole_i = t.startswith('<i>') and t.endswith('</i>') and t.count('<i>') == 1
        if tag.startswith('h'): out.append({'h': plain})
        elif tag == 'blockquote' or (whole_i and (len(lines) > 1 or len(plain) < 160)):
            out.append({'q': re.sub(r'</?i>', '', '\n'.join(lines))})
        else:
            out.append('<br>'.join(lines) if len(lines) > 1 and all(len(l) < 90 for l in lines) else ' '.join(lines))
    return out


def head(p0, date):
    """The first paragraph names the speaker, date and place: take the place and date from it, and drop it."""
    if not p0 or not isinstance(p0, str): return None, False
    t = re.sub(r'</?[ib]>', '', p0).replace('<br>', '\n')
    if not re.search(r'Narayana|Narayan|Gosvami|Maharaja|\b(19|20)\d\d\b', ascii_fold(t)) or len(t) > 260: return None, False
    lines = [l.strip(' ,.') for l in re.split(r'\n| {2,}', t) if l.strip()]
    lines = [l for l in lines if not re.search(r'Narayana|Gosvami|Maharaja|Srila|Sri Srimad', ascii_fold(l))]
    place = next((l for l in lines if not re.search(r'\b(19|20)\d\d\b', l) and len(l) < 60), '')
    when = next((l for l in lines if re.search(r'\b(19|20)\d\d\b', l)), '')
    return ', '.join(x for x in (place, when) if x), True


def tidy_sub(sub, title):
    """"(Los Angeles, USA, May 13, 2001, pm)" → "Los Angeles, USA, May 13, 2001, pm"; who typed it up is left out."""
    sub = re.sub(r'\s*[\[\]()]+\s*', ' ', sub).strip()
    sub = re.sub(r'\s+([,:])', r'\1', re.sub(r',\s*,', ',', sub))
    sub = re.sub(r'(?i)\b(?:audio transcript of video )?(?:edited|submitted|transcribed) by [^,]+,\s*', '', sub)
    sub = re.sub(r'(?i)^(?:an? )?(?:lecture|discourse|class) (?:given |delivered )?(?:in|at) ', '', sub)
    sub = re.sub(r'(?i)^audio transcript[^,]*,\s*', '', sub)
    if title and sub.lower().startswith(title.lower()): sub = sub[len(title):].lstrip(' ,:-')
    return sub.strip(' ,')


def nice_date(s):
    try: d = datetime.date.fromisoformat(s[:10]); return f'{d.day} {MONTHS[d.month - 1]} {d.year}'
    except Exception: return ''


GROUPS = [('1990s', 'Before 2000'), ('2000', '2000'), ('2001', '2001'), ('2002', '2002'), ('2003', '2003'),
          ('2004', '2004'), ('2005', '2005'), ('2006', '2006'), ('2007', '2007'), ('2008', '2008'), ('2009', '2009'), ('2010', '2010')]


def main(src):
    d = json.loads(pathlib.Path(src).read_text(encoding='utf-8'))
    years = {}
    for e in d:
        p = body(e['html'])
        if len(p) < 3: continue
        where, drop = head(p[0], e['date'])
        if drop: p = p[1:]
        title = html.unescape(e['title']).strip()
        sub = html.unescape(tidy_sub(where or nice_date(e['date']), title))
        text = ' '.join(x if isinstance(x, str) else x.get('q') or x.get('h') or '' for x in p)
        c = {'h': title + (f' · {sub}' if sub else ''), 'p': p, 'src': 'https://www.purebhakti.com' + e['url'],
             '_y': (re.search(r'\b(19[89]\d|20[01]\d)\b', sub or '') or re.search(r'^(\d{4})', e['date'] or '') or [None, ''])[1]}
        r = list(dict.fromkeys(refs(title + ' ' + re.sub(r'<[^>]+>', ' ', text))))
        if r: c['refs'] = r
        years.setdefault(e['year'], []).append((e['date'] or e['url'], c))
    for old in DEST.glob('hk*.json'): old.unlink()
    made = []
    for y, label in GROUPS:
        if y not in years: continue
        chs = [c for _, c in sorted(years[y], key=lambda x: x[0])]
        parts = balanced(chs, MAX, CUT_OK)
        for i, part in enumerate(parts):
            fid = 'hk' + y.replace('s', 'x') + ('abcdefgh'[i] if len(parts) > 1 else '')
            ys = sorted({c['_y'] for c in part if c['_y']})
            span = (ys[0] if len(ys) == 1 else f'{ys[0]}–{ys[-1]}') if ys else ''
            title = f'Hari-kathā, {span}' if len(parts) > 1 and span else f'Hari-kathā, {label}' + (f' ({i + 1} of {len(parts)})' if len(parts) > 1 else '')
            for c in part: c.pop('_y', None)
            book = {'id': fid, 'book': fid, 'kind': 'prose', 'harikatha': True, 'title': title, 'credit': CREDIT, 'chapters': part}
            (DEST / f'{fid}.json').write_text(json.dumps(book, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
            made.append({'id': fid, 'title': title, 'count': len(part)})
            print(f'{fid}: {len(part)} talks, {(DEST / (fid + ".json")).stat().st_size // 1024} KB · {title}')
    (ROOT / 'scripts/harikatha.json').write_text(json.dumps(made, ensure_ascii=False, indent=1), encoding='utf-8')
    n = sum(x['count'] for x in made)
    q = sum(len(c.get('refs', [])) for y in years.values() for _, c in y)
    print(f'{n} talks in {len(made)} files, quoting verses {q} times')


if __name__ == '__main__':
    main(sys.argv[1])
