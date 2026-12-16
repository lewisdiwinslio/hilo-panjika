#!/usr/bin/env python3
"""Build a prose book of the Study library (data/study/<id>.json) from an ePub of Śrī Chaitanya Sāraswat Maṭh
(scsmath.org; fetched onto the books-src branch by the "Fetch books" action):

  python3 scripts/build-epub-prose.py bhagavat books-src/scs-bhagavat.epub

Their ePubs mark each paragraph with a class: section titles start chapters, subheadings stay as headings inside
them, verses in roman letters are set apart (the Devanāgarī and Bengali lines are left out), and so are the lines that
name a verse's source. Per-book settings are in BOOKS below. Used with the permission of Śrī Chaitanya Sāraswat Maṭh.
"""
import html, json, pathlib, re, sys, zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
SM, GM, BV = 'Śrīla Bhakti Rakṣak Śrīdhar Dev-Goswāmī Mahārāja', 'Śrīla Bhakti Sundar Govinda Dev-Goswāmī Mahārāja', 'Śrīla Bhaktivinoda Ṭhākura'
BOOKS = {
    'bhagavat': {'title': 'The Bhāgavat', 'by': BV},
    'bdarshan': {'title': 'Bhāgavat Darśan', 'by': GM},
    'gvolcano': {'title': 'The Golden Volcano of Divine Love', 'by': SM,        # Part Two: the Śikṣāṣṭaka, a verse a chapter
                 'refs': ['Part Two', 'Unlimited Names', 'Humbler Than', 'Unalloyed Devotion', 'King of the Land', 'Hankering for',
                          'Forever Without', 'Union in Separation']},
    'cmlp': {'title': 'Śrī Chaitanya Mahāprabhu: His Life and Precepts', 'by': BV},
    'sgg': {'title': 'Śrī Guru and His Grace', 'by': SM},
    'pj': {'title': 'Śrī Śrī Prapanna-jīvanāmṛtam', 'by': SM},
    'gr': {'title': 'Golden Reflections', 'by': GM},
    'hh': {'title': 'Heart and Halo', 'by': SM},
    'hc': {'title': 'Home Comfort', 'by': SM},
    'if': {'title': 'Inner Fulfilment', 'by': SM},
    'nmm': {'title': 'The Nectarean Glories of Śrī Nityānanda Prabhu', 'by': GM},
    'os': {'title': 'In Search of the Original Source', 'by': GM},
    'rt': {'title': 'Revealed Truth', 'by': GM},
    'ds': {'title': 'The Divine Servitor', 'by': GM},
}


def clean(h):
    h = re.sub(r'<span class="[^"]*(?:Bold|bold)[^"]*">(.*?)</span>', r'<b>\1</b>', h, flags=re.S)
    h = re.sub(r'<span class="[^"]*(?:Italic|italic)[^"]*">(.*?)</span>', r'<i>\1</i>', h, flags=re.S)
    h = re.sub(r'<br\s*/?>', '<br>', h)
    h = re.sub(r'<(?!/?(?:b|i|br)>)[^>]+>', '', h)
    h = html.unescape(re.sub(r'\s+', ' ', h)).strip()
    h = h.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
    h = re.sub(r'&lt;(/?)(b|i|br)&gt;', r'<\1\2>', h)
    h = re.sub(r'</([ib])>(\s*)<\1>', r'\2', h)
    return re.sub(r'^(<br>)+|(<br>)+$', '', h).strip()


def main(bid, epub):
    cfg = BOOKS[bid]
    z = zipfile.ZipFile(epub)
    opf = next(n for n in z.namelist() if n.endswith('.opf'))
    o = z.read(opf).decode('utf-8')
    hrefs = {m.group(1): m.group(2) for m in re.finditer(r'<item id="([^"]+)" href="([^"]+)"', o)}
    order = [hrefs[i] for i in re.findall(r'<itemref idref="([^"]+)"', o) if i in hrefs]
    base = opf.rsplit('/', 1)[0] + '/' if '/' in opf else ''
    chapters = []
    for href in order:
        t = z.read(base + href.replace('%20', ' ')).decode('utf-8')
        for m in re.finditer(r'<(p|h\d)(?: id="[^"]*")?(?: class="([^"]*)")?[^>]*>(.*?)</\1>', t, flags=re.S):
            cls, inner = m.group(2) or '', m.group(3)
            c = clean(inner)
            if not re.sub(r'<[^>]+>', '', c).strip(): continue
            if re.match(r'(cr|book-|toc|contents)', cls) or 'copyright' in cls: continue
            if cls.startswith('section-title') or m.group(1).startswith('h'):
                c = re.sub(r'</?[ib]>', '', c).replace('<br>', ' · ')
                if chapters and not chapters[-1]['p']: chapters[-1]['h'] += ' · ' + c
                else: chapters.append({'h': c, 'p': []})
                continue
            if not chapters: chapters.append({'h': cfg['title'], 'p': []})
            ps = chapters[-1]['p']
            if '-d' in cls.split('-1em')[0] or re.match(r'(s|r)\d-d|p1-d', cls):      # Devanāgarī or Bengali: left out
                continue
            if cls.startswith('subheading'):
                ps.append({'h': re.sub(r'</?[ib]>', '', c)})
            elif re.match(r's\d', cls):                                  # a verse in roman letters
                if ps and isinstance(ps[-1], dict) and 'q' in ps[-1] and not cls.endswith('1em-a'): ps[-1]['q'] += '<br>' + c
                else: ps.append({'q': c})
            elif re.match(r'r\d', cls):                                  # the verse's source
                ps.append({'qt': c})
            else:
                ps.append(c)
    # the title page and the back cover are not chapters
    for c in chapters:
        c['h'] = re.sub(r'\s*·\s*', ' · ', re.sub(r':\s*·', ':', c['h'])).strip()
    sik = ['cc-antya-20.12', 'cc-antya-20.16', 'cc-antya-20.21', 'cc-antya-20.29', 'cc-antya-20.32', 'cc-antya-20.36', 'cc-antya-20.39', 'cc-antya-20.47']
    for i, t in enumerate(cfg.get('refs', [])):
        for c in chapters:
            if c['h'].startswith(t): c['ref'] = sik[i + cfg.get('first_ref', 0)]
    chapters = [c for c in chapters if not re.match(r'(abbreviations|glossary|index|sanskrit verse index|verse index)\b', c['h'].lower())]
    small = lambda c: sum(len(re.sub(r'<[^>]+>', '', str(x))) for x in c['p']) < 400
    chapters = [c for c in chapters if not ((c['h'] == cfg['title'] or c['h'].lower().startswith(cfg['title'].lower()[:20])) and small(c))
                and not re.match(r'(inner )?(front|back) cover', c['h'].lower())]       # the title page and the covers
    chapters = [c for c in chapters if c['p'] and c['h'].lower() not in ('back cover', 'front cover')
                and not (len(c['p']) <= 3 and sum(len(str(x)) for x in c['p']) < 120)]
    out = {'id': bid, 'book': bid, 'kind': 'prose', 'title': cfg['title'],
           'credit': f"{cfg['title']}, by {cfg['by']}. © Śrī Chaitanya Sāraswat Maṭh, Nabadwip; used with permission.",
           'chapters': chapters}
    p = ROOT / f'data/study/{bid}.json'
    p.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f"{bid}: {len(chapters)} chapters, {sum(len(c['p']) for c in chapters)} paragraphs, {p.stat().st_size // 1024} KB: "
          + ' | '.join(c['h'][:30] for c in chapters))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
