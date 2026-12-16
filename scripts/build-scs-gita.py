#!/usr/bin/env python3
"""Build data/study/sgita.json: Śrīmad Bhagavad-gītā, The Hidden Treasure of the Sweet Absolute, by Śrīla Bhakti Rakṣak
Śrīdhar Dev-Goswāmī Mahārāja (2nd edition, Śrī Chaitanya Sāraswat Maṭh), from its ePub (scsmath.org; fetched by the
"Fetch books" action onto the books-src branch):

  python3 scripts/build-scs-gita.py books-src/scs-gita.epub

Each verse: Devanāgarī, roman text, word for word, translation, and any explanation that follows it in the book.
The book's spelling (uvācha, Madhusūdan) is kept as printed. Used with the permission of Śrī Chaitanya Sāraswat Maṭh.
"""
import html, json, pathlib, re, sys, zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
NUM = {'One': 1, 'Two': 2, 'Three': 3, 'Four': 4, 'Five': 5, 'Six': 6, 'Seven': 7, 'Eight': 8, 'Nine': 9, 'Ten': 10, 'Eleven': 11,
       'Twelve': 12, 'Thirteen': 13, 'Fourteen': 14, 'Fifteen': 15, 'Sixteen': 16, 'Seventeen': 17, 'Eighteen': 18}
DEVNUM = str.maketrans('०१२३४५६७८९', '0123456789')


def clean(h):
    h = re.sub(r'<span class="(?:Bold|bold)[^"]*">(.*?)</span>', r'<b>\1</b>', h, flags=re.S)
    h = re.sub(r'<span class="Italic[^"]*">(.*?)</span>', r'<i>\1</i>', h, flags=re.S)
    h = re.sub(r'<br\s*/?>', '<br>', h)
    h = re.sub(r'<(?!/?(?:b|i|br)>)[^>]+>', '', h)
    h = html.unescape(re.sub(r'\s+', ' ', h)).strip()
    h = h.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
    h = re.sub(r'&lt;(/?)(b|i|br)&gt;', r'<\1\2>', h)
    return re.sub(r'</b>(\s*)<b>', r'\1', h)


def lines(h):
    return [re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', l))).strip() for l in re.split(r'<br\s*/?>', h) if re.sub(r'<[^>]+>', '', l).strip()]


def main(epub):
    z = zipfile.ZipFile(epub)
    opf = next(n for n in z.namelist() if n.endswith('.opf'))
    o = z.read(opf).decode('utf-8')
    hrefs = {m.group(1): m.group(2) for m in re.finditer(r'<item id="([^"]+)" href="([^"]+)"', o)}
    order = [hrefs[i] for i in re.findall(r'<itemref idref="([^"]+)"', o) if i in hrefs]
    base = opf.rsplit('/', 1)[0] + '/'
    names, verses = {}, []
    ch = 0
    v = None
    sp_dev = sp_rom = None
    for href in order:
        t = z.read(base + href.replace('%20', ' ')).decode('utf-8')
        for m in re.finditer(r'<p(?: id="[^"]*")? class="([^"]+)"[^>]*>(.*?)</p>', t, flags=re.S):
            cls, inner = m.group(1), m.group(2)
            txt = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', inner))).strip()
            if cls.startswith('section-title'):
                mm = re.search(r'Chapter (\w+)', txt)
                if mm and mm.group(1) in NUM:
                    ch = NUM[mm.group(1)]
                    rest = [x for x in lines(inner) if not x.startswith('Chapter')]
                    names[ch] = ' · '.join(rest)
                elif ch:
                    ch = 0                                  # after the last chapter: the Gītā-māhātmya and the rest
                v = None
                continue
            if not ch: continue
            if cls == 's1-d-14':                              # who speaks, in Devanāgarī
                sp_dev = txt.rstrip(' ।'); continue
            if cls.startswith('s1-d-14'):                     # a verse in Devanāgarī
                ls = lines(inner)
                mm = re.search(r'[।॥[]\s*([०-९\d]+)(?:\s*[-–]\s*([०-९\d]+))?\s*[।॥\]]?\s*$', ls[-1] if ls else '')   # ॥२४॥, or a typo ॥२५।
                if not mm: continue
                a = int(mm.group(1).translate(DEVNUM)); b = int(mm.group(2).translate(DEVNUM)) if mm.group(2) else 0
                if v is not None and v['n'][0] == ch and a <= v.get('to', v['n'][1]):   # a misprint (11.16 reads ॥१॥): the next verse
                    a, b = v.get('to', v['n'][1]) + 1, 0
                if v is not None and v['n'][0] == ch and not v['r'] and not v['t'] and a == v.get('to', v['n'][1]) + 1:
                    v['o'] += ([sp_dev + ' ।'] if sp_dev else []) + ls; v['to'] = b or a; sp_dev = None   # verses the book takes together
                    continue
                v = {'n': [ch, a], 'os': 'sa', 'o': ([sp_dev + ' ।'] if sp_dev else []) + ls, 'r': [], 's': '', 't': '', 'c': []}
                if b: v['to'] = b
                verses.append(v); sp_dev = None
                continue
            if v is None: continue
            if cls == 's1-14':
                sp_rom = txt; continue
            if cls.startswith('s1-14'):
                nn = [int(x) for x in re.findall(r'\[(\d+)\]\s*$', txt)]
                if nn and v['n'][0] == ch and nn[0] < v['n'][1] and not v['r']:   # its Devanāgarī missing (2.26): the roman's number
                    v['to'] = v.get('to', v['n'][1]); v['n'] = [ch, nn[0]]
                v['r'] += ([sp_rom] if sp_rom else []) + [re.sub(r'\s*\[[\d\s–-]+\]\s*$', '', l) for l in lines(inner)]
                sp_rom = None; continue
            if cls.startswith('ww'):
                v['s'] = re.sub(r'\s*\[[\d\s–-]+\]\s*$', '', clean(inner)); continue
            if cls.startswith('p1') and not v['t'] and re.match(r'\d+', txt):
                v['t'] = re.sub(r'^\d+(?:\s*[-–]\s*\d+)?\s*', '', clean(inner)); continue
            c = clean(inner)
            if not c: continue
            if not v['c']: v['c'].append({'h': 'Explanation', 'p': []})
            v['c'][-1]['p'].append(c)
    for v in verses:
        if not v['c']: del v['c']
    out = {'id': 'sgita', 'book': 'sgita', 'title': 'Śrīmad Bhagavad-gītā: The Hidden Treasure of the Sweet Absolute',
           'credit': 'Śrīmad Bhagavad-gītā, The Hidden Treasure of the Sweet Absolute, by Śrīla Bhakti Rakṣak Śrīdhar Dev-Goswāmī '
                     'Mahārāja (2nd edition). © Śrī Chaitanya Sāraswat Maṭh, Nabadwip; used with permission.',
           'names': {str(k): n for k, n in names.items()}, 'verses': verses}
    p = ROOT / 'data/study/sgita.json'
    p.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    cnt = {}
    for x in verses: cnt[x['n'][0]] = max(cnt.get(x['n'][0], 0), x.get('to', x['n'][1]))
    bad = [x['n'] for x in verses if not (x['r'] and x['t'])]
    print(f'{len(verses)} verses, numbered up to {sum(cnt.values())}, {len(names)} chapters, {p.stat().st_size // 1024} KB; incomplete {bad[:10]}')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'books-src/scs-gita.epub')
