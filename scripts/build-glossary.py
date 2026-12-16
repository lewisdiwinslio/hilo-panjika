#!/usr/bin/env python3
"""The Study library's glossary (data/study/glossary.json), from the glossaries at the end of the books of Gauḍīya Vedānta
Publications (fetched onto the books-src branch by the "Fetch books" action):

  python3 scripts/build-glossary.py books-src

An entry starts with its term in bold, then " – " and the definition, which runs on over the lines after it. The fonts
are read as build-pdf-prose.py reads them (old encodings included). The same term from several books keeps each book's
definition (the same words once). Used with the permission of Gauḍīya Vedānta Publications.
"""
import importlib.util, json, pathlib, re, sys, unicodedata

ROOT = pathlib.Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('prose', ROOT / 'scripts/build-pdf-prose.py')
prose = importlib.util.module_from_spec(spec); spec.loader.exec_module(prose)
pymupdf = prose.pymupdf

# the books with a glossary: file on books-src → the library's id for the book
BOOKS = {'gvp-bg': 'gbg', 'gvp-bb21': 'bb21', 'gvp-bhr': 'bhr', 'gvp-bhrs': 'bhrs', 'gvp-dam': 'dam', 'gvp-gopi': 'gopi',
         'gvp-mana': 'mana', 'gvp-rvc': 'rvc', 'gvp-sik': 'sik', 'gvp-stb': 'stb', 'gvp-upa': 'gupa', 'gvp-venu': 'venu',
         'gvp-brsb': 'brsb', 'gvp-mk': 'mk', 'gvp-jd': 'jd', 'gvp-rrs': 'rrs', 'gvp-eaa': 'eaa', 'gvp-gg': 'gg', 'gvp-bs': 'gbs',
         'gvp-unk': 'unk', 'gvp-ukv': 'ukv', 'gvp-rkgd': 'rkgd'}
END = re.compile(r'^\s*(index|verse index|index of verses|worldwide|centres|bibliography|other books|books by|about the author)', re.I | re.M)
DASH = re.compile(r'\s+[–—-]\s+|\s*[–—]\s*')


def fold(t):
    t = unicodedata.normalize('NFD', t)
    return re.sub(r'\s+', ' ', re.sub(r'[^a-z0-9 ]', ' ', ''.join(c for c in t if not unicodedata.combining(c)).lower())).strip()


def key(t):                          # "sthāyi-bhāva", "Sthāyibhāva": the same entry
    return fold(t).replace(' ', '')


def bold(s):
    return 'Bold' in s['font'] or 'bold' in s['font'] or (s['flags'] & 16)


def entries(path):
    d = pymupdf.open(path)
    prose.judge_fonts(d)
    start = None
    for pn in range(len(d) - 1, max(0, len(d) - 140), -1):
        if re.search(r'^\s*G\s*lossary\b', d[pn].get_text()[:400], re.M | re.I): start = pn
    if start is None: return []
    out, cur = [], None
    for pn in range(start, len(d)):
        pg = d[pn]
        if pn > start and END.search(pg.get_text()[:300]): break
        H = pg.rect.height
        for b in pg.get_text('dict')['blocks']:
            for l in b.get('lines', []):
                sp = [s for s in l['spans'] if s['text'].strip() and not s['font'].startswith(prose.SKIP_FONTS)]
                if not sp: continue
                y = l['bbox'][1]
                text = ''.join(prose.dec(s) for s in l['spans'] if not s['font'].startswith(prose.SKIP_FONTS)).strip()
                text = prose.joined(text)
                if y < 0.07 * H or y > 0.94 * H or re.fullmatch(r'[\divxlc]+|g ?lossary', text, re.I): continue   # running heads, page numbers
                if len(text) <= 2 and sp[0]['size'] > 11: continue                                    # a letter of the alphabet
                caps = re.match(r"([A-ZĀĪŪṚṢṆŚṬḌṄÑṀḤ'’\-]{3,}(?:[ -][A-ZĀĪŪṚṢṆŚṬḌṄÑṀḤ'’\-]+)*)\s{2,}(\S.*)", text) if bold(sp[0]) else None
                if caps:                                                                               # "KUMĀRAS  Four sages …"
                    cur = [caps.group(1).title(), caps.group(2)]; out.append(cur)
                elif bold(sp[0]) and DASH.search(text) and len(DASH.split(text, 1)[0]) < 70:         # a new entry
                    term, defn = [x.strip() for x in DASH.split(text, 1)]
                    cur = [term.strip(' ,;:'), defn]; out.append(cur)
                elif bold(sp[0]) and sp[0]['text'].strip().isupper() and len(sp[0]['text'].strip()) > 2 \
                        and (m := re.match(r"([A-ZĀĪŪṚṢṆŚṬḌṄÑṀḤ'’\-]+(?:[ -][A-ZĀĪŪṚṢṆŚṬḌṄÑṀḤ'’\-]+)*)\s+(\S.*)", text)):   # "BADRIKĀŚRAMA  The abode …"
                    cur = [m.group(1).title(), m.group(2)]; out.append(cur)
                elif cur:
                    cur[1] = cur[1][:-1] + text if cur[1].endswith('-') and not cur[1].endswith(' -') else cur[1] + ' ' + text
    def tidy(x):
        x = re.sub(r'\s+', ' ', x)
        x = re.sub(r'\bf (?=[il][a-z])', 'f', x)                                   # "f ive", "f lowers": a ligature split
        x = re.sub(r'\s*-{2,}\s*p+\.?\s*[\d,\s–-]+$', '', x)                      # "---p 80, 135": pages of the book
        x = re.sub(r'\s*\[[\d., a-z–-]+\]\s*$', '', x)                              # "[1.6, 3.2f]": sections of the book
        return x.strip()
    return [(t, tidy(x)) for t, x in out if t and x and len(fold(t)) > 1 and len(t) <= 45 and '?' not in t and not re.match(r'(and|or|the|of) ', t)]


def main(src):
    src = pathlib.Path(src)
    terms = {}                       # key (folded, no spaces) → [shown, [[definition, book], …]]
    alias = {}                       # another name's key → the entry's key
    for name, bid in BOOKS.items():
        f = src / f'{name}.pdf'
        if not f.exists(): continue
        es = entries(f)
        print(f'{bid}: {len(es)} entries')
        for t, x in es:
            names = [n.strip() for n in re.split(r',\s*(?:or\s+)?|\s+or\s+', re.sub(r'\(.*?\)', '', t)) if n.strip()]   # "Droṇa, Droṇācārya": one entry, two names
            k = key(names[0]) if names else ''
            if not k: continue
            e = terms.setdefault(k, [t, []])
            if not any(fold(x) == fold(y) for y, _ in e[1]): e[1].append([x, bid])
            for n in names[1:]:                    # another name of the same thing (Droṇa, Droṇācārya), not two parts of one name
                if key(n) and key(n) != k and key(n)[:3] == k[:3]: alias.setdefault(key(n), k)
    # plurals to their singular ("kauravas" → kaurava), and the other names to their entry
    for k in [k for k in terms if k.endswith('s') and k[:-1] in terms]:
        for x in terms.pop(k)[1]:
            if not any(fold(x[0]) == fold(y) for y, _ in terms[k[:-1]][1]): terms[k[:-1]][1].append(x)
    alias = {a: k for a, k in alias.items() if a not in terms and k in terms}
    out = {'credit': 'Glossaries of the books of Gauḍīya Vedānta Publications, CC BY-ND 4.0, used with permission.', 'terms': terms, 'alias': alias}
    p = ROOT / 'data/study/glossary.json'
    p.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'glossary: {len(terms)} terms, {p.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'books-src')
