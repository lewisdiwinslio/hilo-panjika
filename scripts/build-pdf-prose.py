#!/usr/bin/env python3
"""Build a prose book of the Study library (data/study/<id>.json) from its PDF: chapters of paragraphs, with quoted
verses and their translations set apart. For the books of Gauḍīya Vedānta Publications and Śrī Chaitanya Sāraswat Maṭh
fetched onto the books-src branch:

  python3 scripts/build-pdf-prose.py ebg books-src/gvp-ebg.pdf      (needs: pip install pymupdf)

The PDFs set their text in fonts (Balaram, ScaGoudy …) that store diacritics as other letters (ç for ś, ä for ā):
those spans are converted to Unicode. The book's own layout decides the rest: the commonest size is the body text,
larger lines are chapter titles, running heads and page numbers at the page's edges are dropped. Per-book settings
(title, credit, where the chapters start and end) are in BOOKS below.
"""
import collections, json, pathlib, re, sys, unicodedata
import pymupdf

ROOT = pathlib.Path(__file__).resolve().parent.parent
BAL = str.maketrans({'ä': 'ā', 'Ä': 'Ā', 'é': 'ī', 'É': 'Ī', 'ü': 'ū', 'Ü': 'Ū', 'å': 'ṛ', 'Å': 'Ṛ', 'è': 'ṝ', 'ì': 'ṅ', 'Ì': 'Ṅ',
                     'ï': 'ñ', 'Ï': 'Ñ', 'ö': 'ṭ', 'Ö': 'Ṭ', 'ò': 'ḍ', 'Ò': 'Ḍ', 'ë': 'ṇ', 'Ë': 'Ṇ', 'ç': 'ś', 'Ç': 'Ś',
                     'ñ': 'ṣ', 'Ñ': 'Ṣ', 'à': 'ṁ', 'À': 'Ṁ', 'ù': 'ḥ', 'Ù': 'Ḥ', 'û': 'ḷ', '\xad': '',
                     ' ': ' ', ' ': ' ', ' ': ' ', '\xa0': ' ', ' ': ' '})
# a second old encoding (the GaraScsm fonts of some books): å for ā, √ for ṇ, ß for ṣ, ® for ṛ …
GARA = str.maketrans({'å': 'ā', 'Å': 'Ā', 'î': 'ī', 'Î': 'Ī', 'ü': 'ū', 'Ü': 'Ū', '®': 'ṛ', '√': 'ṇ', 'ß': 'ṣ', 'ç': 'ś', 'Ç': 'Ś',
                      '†': 'ṭ', 'ˇ': 'Ṭ', '∫': 'ṅ', 'μ': 'ṁ', '∂': 'ḍ', '˙': 'ḥ', '‰': 'Ṛ', 'Í': 'Ṣ', 'ˆ': 'Ī', '\xad': '', '\u200a': ' ', '\u2009': ' ', '\xa0': ' '})
UNICODE_FONTS = ('AGaramond', 'Trajan', 'Optima', 'Times', 'Arial', 'Helvetica', 'Minion', 'AJenson', 'Cambria', 'Cochin', 'Didot',
                 'Hoefler', 'Georgia', 'Palatino-Roman', 'Calibri', 'Aver', 'BB-AJenson', 'RamaGaramond')
SKIP_FONTS = ('P22Corinthia', 'ZapfDingbats', 'Wingdings', 'LDecoration', 'HiddenHorzOCR', 'Ornament', 'HoeflerTextOrnaments', 'LAstrologyPi',      # ornaments
              'Devanagari', 'AARitu', 'ABShubh', 'Nadia', 'Bengkeys')  # Devanāgarī or Bengali letters
# the Godavari fonts of SCS Math's books: "ßrÈ" for Śrī, "GaurÅ⁄ga" for Gaurāṅga
GODA = str.maketrans({'Å': 'ā', 'å': 'Ā', 'È': 'ī', 'ß': 'Ś', 'Í': 'ś', '›': 'ṣ', '˜': 'ṁ', 'ˆ': 'ṇ', 'Î': 'ḍ', 'Â': 'ṛ', 'Ó': 'ḥ',
                      '⁄': 'ṅ', 'Ê': 'ṭ', 'Ë': 'ū', '†': 'Ṭ', '\xad': '', '\xa0': ' '})
# small capitals in the private-use area (Palatino): the letter itself, lower case
PUA = str.maketrans({**{0xf761 + i: chr(97 + i) for i in range(26)}, 0xe04a: 'ś', 0xe04c: 'ā', 0xe04e: 'ī', 0xfb01: 'fi', 0xfb02: 'fl', 0xf8ff: ''})
# the GaraD fonts of Subjective Evolution of Consciousness: "Vai!@ava" for Vaiṣṇava, "Ír(" for Śrī
GARAD = str.maketrans({'å': 'ā', '•': 'Ā', '(': 'ī', 'ª': 'Ī', ')': 'ū', '~': 'ṛ', '\\': 'ṛ', '±': 'ṛ', '!': 'ṣ', '@': 'ṇ', '&': 'ṅ',
                       '#': 'ḍ', '$': 'ṭ', '¢': 'Ṭ', '%': 'ḥ', '^': 'ṁ', 'ß': 'ś', 'Í': 'Ś', '\uf8ff': 'ñ', '¡': '!', '{': '(', '}': ')'})
FONTMAP = {}     # font → its encoding, judged from the letters it uses (the same font name is encoded differently in other books)


def judge_fonts(d):
    seen = collections.defaultdict(collections.Counter)
    for pg in d:
        for b in pg.get_text('dict')['blocks']:
            for l in b.get('lines', []):
                for s in l['spans']: seen[s['font']].update(ch for ch in s['text'] if ord(ch) > 127)
    FONTMAP.clear()
    for f, c in seen.items():
        n = lambda chars: sum(c[ch] for ch in chars)
        uni, bal, gara, goda = n('āīūṛṣṇśṁḥṭḍṅĀĪŚṢṚṬ'), n('äéüçñëàùöòìïÄÇ'), n('√ß®μ∫˙†î'), n('ÅÈ›˜ˆÎÂÓ⁄Ê')
        if f.startswith('GaraD'): FONTMAP[f] = GARAD
        elif f.startswith('Phyllis'): FONTMAP[f] = PHYL
        elif f.startswith('Hoefler'): FONTMAP[f] = None
        elif max(uni, bal, gara, goda) == 0:                 # no diacritics to judge by: go by the family
            FONTMAP[f] = None if f.startswith(UNICODE_FONTS) else GARA if f.startswith(('Gara', 'Gaudiya')) else BAL
        elif uni >= max(bal, gara, goda): FONTMAP[f] = None
        elif goda >= max(bal, gara): FONTMAP[f] = GODA
        elif gara > bal: FONTMAP[f] = GARA
        else: FONTMAP[f] = BAL
# the Phyllis heading fonts' own letters: "Kíîìa" for Kṛṣṇa, "gèta" for gīta
PHYL = str.maketrans({'ì': 'ṇ', 'è': 'ī', 'í': 'ṛ', 'î': 'ṣ', 'é': 'ā', 'ä': 'ā', 'ë': 'ṇ', 'ç': 'ś', 'Ç': 'Ś', 'Ã': 'Ā', 'ğ': 'ī', 'Ğ': 'ā',
                       '\u200a': ''})
NUMWORDS = {w: i for i, w in enumerate('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen '
                                      'sixteen seventeen eighteen nineteen twenty'.split())}


TENS = {'twenty': 20, 'thirty': 30, 'forty': 40, 'fifty': 50, 'sixty': 60, 'seventy': 70, 'eighty': 80, 'ninety': 90}


def norm_title(t):
    t = re.sub(r'[^a-z0-9 ]', ' ', t.lower())
    t = re.sub(r'\b(four|six|seven|eight|nine)tee\b', r'\1teen', t)      # a title whose last letter the PDF set apart
    t = re.sub(r'\b(' + '|'.join(TENS) + r') (one|two|three|four|five|six|seven|eight|nine)\b', lambda m: str(TENS[m.group(1)] + NUMWORDS[m.group(2)]), t)
    return ' '.join(str(NUMWORDS.get(w, TENS.get(w, w))) for w in t.split())
GVP = 'Gauḍīya Vedānta Publications'
SIKSASTAKA = ['cc-antya-20.12', 'cc-antya-20.16', 'cc-antya-20.21', 'cc-antya-20.29', 'cc-antya-20.32', 'cc-antya-20.36', 'cc-antya-20.39', 'cc-antya-20.47']      # the eight verses in CC Antya 20
# Rays of the Harmonist, the magazine Śrīla Nārāyaṇa Gosvāmī Mahārāja founded: an issue a book, an article a chapter
RAYS = 'Gauḍīya Vedānta Publications, from purebhakti.com'
BOOKS = {
    'rays10': {'title': 'Rays of the Harmonist, No. 9, Winter 2001: Śrī Gadādhara-tattva', 'by': 'Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja (founder)', 'pub': RAYS, 'columns': True, 'contents': True,
               'stop_text': ['available from:', 'centres and contacts']},
    'rays11': {'title': 'Rays of the Harmonist, No. 10, Summer 2002: Śrī Gaura-janma-līlā', 'by': 'Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja (founder)', 'pub': RAYS, 'columns': True, 'contents': True,
               'stop_text': ['available from:', 'centres and contacts']},
    'rays12': {'title': 'Rays of the Harmonist, No. 11, Kārttika 2002: Vasatu Mano Mama Madana-gopāle', 'by': 'Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja (founder)', 'pub': RAYS, 'columns': True, 'contents': True,
               'stop_text': ['available from:', 'centres and contacts']},
    'rays13': {'title': 'Rays of the Harmonist, No. 12, Gaura-pūrṇimā 2003: Vijayate Śacī-nandanaḥ', 'by': 'Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja (founder)', 'pub': RAYS, 'columns': True, 'contents': True,
               'stop_text': ['available from:', 'centres and contacts']},
    'rays14': {'title': 'Rays of the Harmonist, No. 13, Kārttika 2003: Love', 'by': 'Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja (founder)', 'pub': RAYS, 'columns': True, 'contents': True,
               'stop_text': ['available from:', 'centres and contacts']},
    'rays15': {'title': 'Rays of the Harmonist, No. 14, Kārttika 2004: Govinda Dāmodara Mādhaveti', 'by': 'Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja (founder)', 'pub': RAYS, 'columns': True, 'contents': True,
               'stop_text': ['available from:', 'centres and contacts']},

    'ebg': {'title': 'Essence of Bhagavad-gītā', 'by': 'Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja', 'pub': GVP,
            'start': 'Introduction', 'stop': ['worldwide', 'centres and contacts'], 'stop_text': ['readers are invited to correspond', 'your comments and feedback', 'gvpbookdistribution', 'please visit our websites']},
    'butter': {'title': 'Butter Thief', 'by': 'Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja', 'pub': GVP,
               'start': 'Introduction', 'stop': ['glossary', 'worldwide', 'centres']},
    'venu': {'title': 'Veṇu-gīta', 'by': 'Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja', 'pub': GVP,
             'start': 'Preface', 'stop': ['glossary', 'verse index', 'worldwide', 'centres'], 'verses': 'sb-10.21', 'title_size': 20},
    'gopi': {'title': 'Gopī-gīta', 'by': 'Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja', 'pub': GVP,
             'start': 'Preface', 'stop': ['glossary', 'verse index', 'worldwide', 'centres'], 'verses': 'sb-10.31'},
    'bhrs': {'title': 'Bhakti-rasāyana', 'by': 'Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja', 'pub': GVP,
             'start': 'Publisher', 'stop': ['glossary', 'verse index', 'worldwide', 'centres']},
    'stb': {'title': 'Secret Truths of the Bhāgavatam', 'by': 'Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja', 'pub': GVP,
            'start': 'The Śrīmad', 'stop': ['glossary', 'worldwide', 'centres']},
    'rrs': {'title': 'Rāya Rāmānanda Saṁvāda', 'by': 'Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja', 'pub': GVP,
            'start': 'Introduction', 'stop': ['glossary', 'verse index', 'worldwide', 'centres'], 'marks': 'cc-madhya'},
    'sik': {'title': 'Śikṣāṣṭaka', 'by': 'Śrī Caitanya Mahāprabhu, with the Sanmodana-bhāṣya of Śrīla Bhaktivinoda Ṭhākura', 'pub': GVP,
            'start': 'Preface', 'stop': ['glossary', 'verse index', 'worldwide', 'centres'], 'verse_refs': SIKSASTAKA},
    'bhr': {'title': 'Bhajana-rahasya', 'by': 'Śrīla Bhaktivinoda Ṭhākura, with commentary by Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja', 'pub': GVP,
            'start': 'Introduction to the', 'stop': ['glossary', 'verse index', 'worldwide', 'centres'], 'sub': r'Text \d+'},
}

SCS = 'Śrī Chaitanya Sāraswat Maṭh'

STOP = ['glossary', 'verse index', 'worldwide', 'centres', 'index of verses', 'bibliography', 'index', 'publications available']
CAT = {b['id']: b for t in json.loads((ROOT / 'scripts/catalog.json').read_text())['texts'] for b in t['books']}
for _id, _src, _cfg in [
        ('brsb', 'gvp-brsb', {'start': 'Introduction', 'chapter_re': r'(Text \d|Maṅgalācaraṇ)'}),
        ('rvc', 'gvp-rvc', {'start': 'Preface', 'sub': r'Text\b'}),
        ('mk', 'gvp-mk', {'start': 'Introduction', 'title_fix': {'\x02': 'ṛ', '\x06\x05': 'ṣṭ'}}),
        ('gupa', 'gvp-upa', {'start': 'Introduction', 'title_refs': [(t, f'noi-{i + 1}') for i, t in enumerate([
            'Six Urges', 'Six Impediments', 'Six Vows', 'Association That', 'to the Three Kinds', 'It is Forbidden', 'The Process of Performing',
            'The Process of Bhajana', 'What is the Topmost', 'Who is Śrī Kṛṣṇa', 'The Glories of Śrī Rādhā-kuṇḍa'])]}),
        ('eaa', 'gvp-eaa', {'start': 'Introduction', 'ref_re': (r'ślokas? (\d+)(?:\s*[-–]\s*(\d+))?', 'noi-{}')}),
        ('gbs', 'gvp-bs', {'start': 'Introduction', 'ref_re': (r'^verses? (\d+)(?:\s*[-–]\s*(\d+))?', 'bs-5.{}'), 'chapter_re': r'Verses? \d'}),
        ('unk', 'gvp-unk', {'start': 'Editor', 'chapter_re': r'(Ujjvala-nīlamaṇi-kiraṇa|\d+\b)'}),
        ('bb21', 'gvp-bb21', {'start': 'Preface'}),
        ('dam', 'gvp-dam', {'start': 'Foreword', 'chapter_re': r'(Foreword|A few words|Verse \w+$|Concluding|Appendix)'}),
        ('mana', 'gvp-mana', {'start': 'Preface'}),
        ('ukv', 'gvp-ukv', {'start': 'Introduction', 'title_re': r'Verse \d+'}),
        ('rkgd', 'gvp-rkgd', {'start': 'Foreword'}),
        ('gg', 'gvp-gg', {'start': 'Preface'}),
        ('jd', 'gvp-jd', {'start': 'Preface'}),
        ('pds', 'scs-pds', {'start': 'Introduction', 'pub': SCS}),
        ('ndm', 'scs-ndm', {'start': 'Translator', 'pub': SCS}),
        ('search', 'scs-search', {'first': 'Foreword', 'pub': SCS}),
        ('sec', 'scs-sec', {'start': 'Preface', 'pub': SCS, 'title_fix': {'(': 'ī', 'Ofmisconception': 'of Misconception', ' · ': ' '}}),
        ]:
    BOOKS[_id] = {'title': CAT[_id]['title'], 'by': CAT[_id]['by'], 'pub': GVP, 'stop': STOP, 'src': _src, **_cfg}
# the rest of purebhakti.com's books: settings in scripts/pdf-books.json (id: {start, first, stop …}), source gvp-<id>.pdf
for _id, _cfg in json.loads((ROOT / 'scripts/pdf-books.json').read_text(encoding='utf-8')).items():
    BOOKS[_id] = {'title': CAT[_id]['title'], 'by': CAT[_id]['by'], 'pub': GVP, 'stop': STOP, 'src': 'gvp-' + _id, **_cfg}


def is_it(f):
    return bool(re.search(r'Ital|Ita$|It$|-It\b|Oblique', f))


def dec(s):
    m = FONTMAP.get(s['font'], BAL)
    t = (s['text'].translate(m) if m else s['text']).translate(PUA)
    t = re.sub(r'([aiuAIU])ˉ', lambda m: {'a': 'ā', 'i': 'ī', 'u': 'ū', 'A': 'Ā', 'I': 'Ī', 'U': 'Ū'}[m.group(1)], t)
    return t


def esc(t):
    return t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def span_html(sp):
    out = ''
    for s in sp:
        t = esc(dec(s))
        if t.strip() and is_it(s['font']): t = f'<i>{t}</i>'
        elif t.strip() and 'Bold' in s['font']: t = f'<b>{t}</b>'
        out += t
    return re.sub(r'</([ib])>(\s*)<\1>', r'\2', out)


def join(a, b):
    a = a.rstrip()
    end = re.sub(r'<[^>]+>$', '', a)
    if end.endswith('-') and not end.endswith(' -'): return a + b.lstrip()
    return a + ' ' + b.lstrip()


MAC = {'a': 'ā', 'i': 'ī', 'u': 'ū', 'A': 'Ā', 'I': 'Ī', 'U': 'Ū'}
DOT = {'r': 'ṛ', 't': 'ṭ', 'd': 'ḍ', 'n': 'ṇ', 's': 'ṣ', 'm': 'ṁ', 'h': 'ḥ', 'R': 'Ṛ', 'T': 'Ṭ', 'D': 'Ḍ', 'N': 'Ṇ', 'S': 'Ṣ'}


def joined(t, title=False):
    """Accents some fonts set as separate characters: "aˉ" for ā, "´s" for ś; in titles also "r. " and ".n" for ṛ, ṇ."""
    t = re.sub(r'([aiuAIU])\s?ˉ', lambda m: MAC[m.group(1)], t)
    t = re.sub(r'´\s?([sS])', lambda m: 'ś' if m.group(1) == 's' else 'Ś', t)
    if title:
        t = re.sub(r'(?<=\w)([rtdnsmh])\. (?=[a-z])', lambda m: DOT[m.group(1)], t)
        t = re.sub(r' ?\.([rtdnsmh])(?=[a-zāīū])', lambda m: DOT[m.group(1)], t)
    return t


def tidy(h):
    h = re.sub(r'\s+', ' ', h).strip()
    return re.sub(r'</([ib])>(\s*)<\1>', r'\2', h)


FRONT = re.compile(r'(front cover|title( page)?|copyright( page)?|dedication( page)?|(table of )?contents|blank page|parampara pictures|sri guru-parampara|guru-varga)$', re.I)


def fold(t):
    t = unicodedata.normalize('NFKD', t)
    return re.sub(r'[^a-z0-9]', '', ''.join(c for c in t if not unicodedata.combining(c)).lower())


def bookmark_chapters(d, cfg, body):
    """{page: [chapter titles]} from the PDF's bookmarks, and the page where the back matter begins. A bookmark's own
    text has no diacritics ("mangalacarana"), so the title is the page's large text where that matches it."""
    deep = cfg['bookmarks'] if isinstance(cfg['bookmarks'], int) else 1
    toc, end, last = {}, None, None
    stops = cfg.get('stop', [])
    for lvl, t, p in d.get_toc():
        if lvl > deep or p < 1: continue
        t = re.sub(r'\s+', ' ', t).strip()
        if FRONT.match(t): continue
        if (any(w in t.lower() for w in stops) or re.match(r'(back cover|websites|english titles|about (the author|srila)|verse index)', t, re.I)) and toc: end = p - 1; break
        pg = d[p - 1]
        big = []
        for b in pg.get_text('dict')['blocks']:
            for l in b.get('lines', []):
                sp = [s for s in l['spans'] if s['text'].strip() and not s['font'].startswith(SKIP_FONTS)]
                if sp and max(s['size'] for s in sp) >= body + 2: big.append(''.join(dec(s) for s in sp).strip())
        key = fold(re.split(r' -- | - ', t)[-1])[:14]
        title = None
        for i in range(len(big)):                     # the shortest run of large lines that holds the bookmark's words
            for j in range(i + 1, min(i + 4, len(big)) + 1):
                cand = ' '.join(big[i:j])
                if key and key in fold(cand) and len(cand) < 140: title = cand; break
            if title: break
        if not title:
            title = re.sub(r"\b([a-z])", lambda m: m.group(1).upper(), re.sub(r' -- ', ': ', t.lower()))
            title = re.sub(r'\b(Of|The|And|In|To|A|On|For|By|With)\b(?!$)', lambda m: m.group(1).lower(), title)
            title = re.sub(r'_.*$', '', title)
            title = title[:1].upper() + title[1:]
        if (p - 1) == last and toc.get(p - 1): toc[p - 1][-1] += ' · ' + title    # a part and its first chapter on one page
        else: toc.setdefault(p - 1, []).append(title)
        last = p - 1
    return toc, end


def page_caps(pg, body):
    """Large first letters that aren't text: outlined shapes, or a letter in a decorative font the builder skips."""
    out = []
    for dr in pg.get_drawings():
        r = dr['rect']
        if 2.2 * body <= r.height <= 12 * body and 0.4 * body <= r.width <= r.height * 1.6:
            if not any(abs(r.x0 - o['r'].x0) < 4 and abs(r.y0 - o['r'].y0) < 4 for o in out): out.append({'r': r})
    for b in pg.get_text('dict')['blocks']:
        for l in b.get('lines', []):
            for sp in l['spans']:
                t = sp['text'].strip()
                if sp['size'] > 1.6 * body and len(t) == 1 and t.isalpha() and len([x for x in l['spans'] if x['text'].strip()]) <= 2:
                    q = next((x['text'].strip() for x in l['spans'] if x['text'].strip() in ('“', '"') and -3 <= sp['bbox'][0] - x['bbox'][2] < 4), '')
                    out.append({'r': pymupdf.Rect(sp['bbox']), 'ch': t.upper(), 'q': q})
    return out


_FREQ = None


def word_freq():
    """How often each English word appears in the library's translations: to tell which capital a drawn drop
    capital is ("efore" can only be "Before")."""
    global _FREQ
    if _FREQ is None:
        _FREQ = collections.Counter()
        for f in ['bg', 'sb1', 'sb10', 'cc-madhya', 'brs', 'jd', 'hk2000', 'hk2005', 'lec67', 'nod']:
            p = ROOT / f'data/study/{f}.json'
            if p.exists(): _FREQ.update(re.findall(r"[a-zāīūṛṣṇṭḍśñṅṁḥ']+", p.read_text(encoding='utf-8').lower()))
    return _FREQ


def cap_letter(pg, c, frag=''):
    """The letter a drop capital shows: by OCR (tesseract) when that makes a word with the rest of it, else the
    capital that makes the commonest word (the capitals are often ornamented past reading)."""
    w = re.match(r"[a-zāīūṛṣṇṭḍśñṅ']*", frag).group(0)
    F = word_freq()
    best = max('ABCDEFGHIJKLMNOPQRSTUVWXYZŚĀ', key=lambda L: F[(L + w).lower()])
    if not F[(best + w).lower()]: best = ''
    if 'ch' in c:                                      # a letter set in type: kept unless it makes no word and another does
        ch = c['ch'] if F[(c['ch'] + w).lower()] or not best else best
        return c.get('q', '') + ch
    import subprocess, tempfile
    with tempfile.NamedTemporaryFile(suffix='.png') as f:
        pg.get_pixmap(clip=c['r'] + (-3, -3, 3, 3), dpi=300, colorspace=pymupdf.csGRAY).save(f.name)
        r = subprocess.run(['tesseract', f.name, '-', '--psm', '10', '-c', 'tessedit_char_whitelist=ABCDEFGHIJKLMNOPQRSTUVWXYZ'],
                           capture_output=True, text=True)
    t = r.stdout.strip()
    if len(t) == 1 and F[(t + w).lower()]: return t
    return best


def unbreak(chapters):
    """A magazine set in narrow columns breaks words at line ends with an ordinary hyphen ("discus-sion"): a pair is
    joined again where the library's other books use the joined word more often than the hyphenated one."""
    words = collections.Counter()
    for f in (ROOT / 'data/study').glob('*.json'):
        if f.stem.startswith(('rays', 'index', 'files', 'catalog', 'titles', 'glossary')): continue
        t = f.read_text(encoding='utf-8').lower()
        words.update(re.findall(r"[a-zāīūṛṝḷṅñṭḍṇśṣṁḥ]+(?:-[a-zāīūṛṝḷṅñṭḍṇśṣṁḥ]+)?", t))

    def fix(m):
        a, b = m.group(1), m.group(2)
        one, two = (a + b).lower(), f'{a}-{b}'.lower()
        return a + b if words[one] > words[two] else m.group(0)
    rx = re.compile(r'(?<![\w-])([A-Za-zāīūṛṅñṭḍṇśṣṁḥ]+)-([a-zāīūṛṅñṭḍṇśṣṁḥ]+)(?![\w-])')
    def walk(x):
        if isinstance(x, str): return rx.sub(fix, x)
        return {k: walk(v) for k, v in x.items()}
    def keep(x):                                            # a stray word or page number left by the layout
        t = re.sub(r'<[^>]+>', '', x if isinstance(x, str) else ' '.join(x.values())).strip()
        return len(re.sub(r'[^\w]', '', t)) > 3 and not re.fullmatch(r'[•·\d\s()]+|[A-Z]?·', t)
    for c in chapters: c['p'] = [walk(x) for x in c['p'] if keep(x)]


def in_columns(pg):
    """A magazine's page in two columns: what spans the top first, then the left column, then the right. A block across
    the middle lower down is a pull-quote, repeating the text beside it: it is left out."""
    W = pg.rect.width; mid = W / 2
    blocks = [b for b in pg.get_text('dict')['blocks'] if 'lines' in b]
    cols = [b for b in blocks if b['bbox'][2] <= mid + 25 or b['bbox'][0] >= mid - 25]
    top_col = min((b['bbox'][1] for b in cols if b['bbox'][3] - b['bbox'][1] > 30), default=1e9)
    out = []
    for b in blocks:
        x0, y0, x1, y1 = b['bbox']
        if b in cols: out.append(((0 if x1 <= mid + 25 else 1), y0, b))
        elif y0 < top_col + 5: out.append((-1, y0, b))
    return [b for _, _, b in sorted(out, key=lambda t: (t[0], t[1]))]


def main(bid, pdf):
    cfg = BOOKS[bid]
    d = pymupdf.open(pdf)
    judge_fonts(d)
    sizes, fonts = collections.Counter(), collections.Counter()
    for pg in d:
        for b in pg.get_text('dict')['blocks']:
            for l in b.get('lines', []):
                for s in l['spans']: sizes[round(s['size'], 1)] += len(s['text']); fonts[s['font']] += len(s['text'])
    body = sizes.most_common(1)[0][0]
    bodyfont = fonts.most_common(1)[0][0]
    chapters, para, last_y, started, done = [], None, 0, False, False
    pz = 0
    in_main = False

    def end_para():
        nonlocal para
        if para and chapters and para[1].strip():
            h = tidy(para[1])
            chapters[-1]['p'].append(h if para[0] == 'p' else {para[0]: h})
        para = None

    toc = {}                                           # a magazine: its articles from the contents page
    if cfg.get('contents'):
        for n, t, by in json.loads((ROOT / 'scripts/rays.json').read_text(encoding='utf-8'))[bid]:
            toc.setdefault(n + cfg.get('page_offset', 1), []).append(t + (f' · {by}' if by else ''))
    toc_end = None
    if cfg.get('bookmarks'):                           # chapters from the PDF's own bookmarks (levels up to 'bookmarks')
        toc, toc_end = bookmark_chapters(d, cfg, body)
    for pno, pg in enumerate(d):
        if done or (toc_end is not None and pno >= toc_end): break
        H = pg.rect.height
        if toc:
            if pno < min(toc): continue
            for t in toc.get(pno, []):
                end_para(); chapters.append({'h': t, 'p': [], 'sub': 1}); started = True; last_y = 0
        lines = []
        pending = None
        caps = page_caps(pg, body)                        # drop capitals drawn as shapes (or set in a skipped font)
        used = []
        # blocks top to bottom: some books store a page's titles after its body text
        for b in (in_columns(pg) if cfg.get('columns') else sorted(pg.get_text('dict')['blocks'], key=lambda b: (round(b['bbox'][1] / 3), b['bbox'][0]))):
            for l in b.get('lines', []):
                sp = [s for s in l['spans'] if s['text'].strip() and not s['font'].startswith(SKIP_FONTS)]
                if not sp: continue
                y, x = l['bbox'][1], l['bbox'][0]
                allsp = [s for s in l['spans'] if not s['font'].startswith(SKIP_FONTS)]
                # a drop cap: a big first letter that starts a paragraph, not a title
                drop = sp[0]['size'] > 1.6 * body and len(sp[0]['text'].strip()) <= 2 and sp[0]['text'].strip().isalpha()
                if drop and len(sp) == 1:                         # the cap on a line of its own: it joins the next line
                    if any(abs(sp[0]['bbox'][0] - u.x0) < 2 and abs(sp[0]['bbox'][1] - u.y0) < 2 for u in used): continue   # already given to the line beside it
                    pending = sp[0]; continue
                if pending is not None and not drop:
                    sp = [pending] + sp; allsp = [pending] + allsp; drop = True
                pending = None
                z = max(round(s['size'], 1) for s in (sp[1:] if drop else sp))
                text = ''.join(dec(s) for s in allsp).strip()
                if caps and text[:1].islower() and not drop:
                    for c in caps:
                        if -3 <= x - c['r'].x1 <= 22 and c['r'].y0 - 6 <= y <= c['r'].y0 + body * 1.3:
                            letter = cap_letter(pg, c, text)
                            if letter:                    # into the first span too: the line is set again from its spans
                                text = letter + text
                                first = next(s for s in allsp if s['text'].strip())
                                one = dict(first); one['text'] = letter + first['text'].lstrip()
                                allsp = [one if s is first else s for s in allsp]; sp = [one if s is first else s for s in sp]
                            caps.remove(c); used.append(c['r']); break
                if len(re.findall(r'[\u0900-\u09ff]', text)) > len(text) / 3: continue
                if cfg.get('drop_re') and re.fullmatch(cfg['drop_re'], text.strip()): continue     # Bengali or Devanāgarī script, set in a Unicode font
                if any(s['font'].startswith('Hoefler') for s in allsp):   # small capitals that build ś and ā from accents: ´Sr-imad-Bh-agavatam
                    text = re.sub(r'\s*\.{4,}.*$', '', text.replace('´S', 'Ś').replace('´s', 'ś'))
                    text = re.sub(r'([A-Za-zśŚ])\s?-([aiu])', lambda m: m.group(1) + {'a': 'ā', 'i': 'ī', 'u': 'ū'}[m.group(2)], text)
                    one = dict(allsp[0]); one['text'] = text; one['font'] = 'AGaramond'
                    allsp = [one]; sp = [one]
                edge = y < 0.12 * H or y > 0.88 * H
                if (y < 0.065 * H or y > 0.93 * H) and z < body + 6 and not drop: continue          # running heads, even large ones
                if y < 0.09 * H and z < body + 2 and len(text) < 60 and not drop: continue           # small running heads a little lower
                if (edge and (z < body - 1.5 or re.fullmatch(r'[\divxlc\s()]+', text) or re.search(r'\(\d+\)$', text))) or y > 0.96 * H or y < 0.04 * H: continue   # running heads, page numbers
                if drop:                                        # the cap joins its word: "T" + "he " → "The "
                    cap = dict(sp[0]); cap['size'] = z
                    allsp = [cap] + [s for s in allsp if s is not sp[0]]
                    sp = [cap] + sp[1:]
                lines.append((y, x, z, sp, text, allsp, l['bbox'][2], drop))
        xs = [x for y, x, z, sp, t, a, r, dr in lines if abs(z - body) < 0.3]
        rights = [r for y, x, z, sp, t, a, r, dr in lines if abs(z - body) < 0.3]
        rmax = max(rights) if rights else pg.rect.width
        margin = collections.Counter(round(x) for x in xs).most_common(1)[0][0] if xs else 40
        first_on_page = True
        for y, x, z, sp, text, allsp, right, drop in lines:
            if started and any(w in text.lower() for w in cfg.get('stop_text', [])): done = True; break
            if toc and re.match(r'(continued (on|from) page \d+|(\d+\s*[•·]\s*)?rays of the harmonist|r ay s o f t h e|.{0,40}[•·]\s*\d+\s*$|\d+\s*[•·]\s*\S.{0,40}$)', text, re.I): continue
            if first_on_page and started and para and para[0] == 'p' and z <= body + 0.2 and x - margin <= 6 \
                    and not re.search(r'[.!?:”’"]\s*(</[ib]>)?$', para[1].rstrip()):
                last_y = y - 1.2 * z                            # a paragraph running on from the page before
            first_on_page = False
            inset = right < rmax - 12                               # stops short of the right margin: an indented block
            italic = all(is_it(s['font']) for s in sp if re.search(r'\w', s['text']))
            if toc and z > body * 1.18 and not drop: continue
            if toc: pass
            elif (z >= cfg.get('title_size', body + 3) and len(text) < 60 and not (len(text) > 28 and right >= rmax - 15)) \
                    or (cfg.get('title_re') and re.fullmatch(cfg['title_re'], text)):   # a chapter's title (not a big first line)
                low = text.lower()
                if any(w in low for w in cfg.get('stop', [])) and started: done = True; break
                if not started and cfg.get('start') and not text.lower().startswith(cfg['start'].lower()): continue
                started = True
                end_para()
                if cfg.get('chapter_re'):                     # once the main sections begin, only they start chapters
                    if re.match(cfg['chapter_re'], text): in_main = True
                    elif in_main and chapters and chapters[-1]['p']:
                        para = ['h', esc(text)]; end_para(); last_y = y; continue
                if chapters and cfg.get('sub') and re.match(cfg['sub'], text):         # "Text 12": a heading inside the chapter
                    para = ['h', esc(text)]; end_para(); last_y = y; continue
                if chapters and norm_title(text) == norm_title(chapters[-1]['h']): pass          # "Verse One" … "Verse 1": the same
                elif chapters and not chapters[-1]['p'] and y - last_y < 90:              # a title on two lines, or its subtitle
                    chapters[-1]['h'] += (' · ' if italic or text[:1].islower() else ' ') + text
                else: chapters.append({'h': text, 'p': []})
                last_y = y
                continue
            if not started: continue
            h = span_html(allsp)
            if chapters and not chapters[-1]['p'] and para is None and not chapters[-1].get('sub') and y - last_y < 2 * z + 12 \
                    and len(text) < 70 and len(re.sub(r'\W', '', text)) > 3 and not italic \
                    and not any(s['font'] == bodyfont for s in sp) and not re.search(r'[.,;:]$', text) \
                    and not re.match(r'(text|verse|śloka|chapter|part|song|act)\b|[\d(\[~]', text, re.I):      # its subtitle
                chapters[-1]['h'] += ' · ' + text; chapters[-1]['sub'] = 1; last_y = y; continue
            indent = x - margin
            bold = all('Bold' in s['font'] for s in sp if re.search(r'\w', s['text']))
            gap = y - last_y
            if drop:                                                           # a paragraph opening with a drop cap
                end_para(); para = ['p', h, 'lead', 3]
            elif (bold and z >= body - 0.2 and len(text) < 90 and indent < 30 and right < rmax - 40 and not (para and para[0] == 'p' and '</b>' in para[1][-14:]) and not re.search(r'[.,;]\s*$', text)) \
                    or (z >= body + 1.5 and len(text) < 45 and right < rmax - 40):   # a heading inside the chapter (not a full line of bold text)
                end_para(); para = ['h', re.sub(r'</?b>', '', h)]; end_para()
            elif italic and (indent > 12 or len(text) < 55) and z <= body + 0.2:     # a quoted verse
                if para and para[0] == 'q' and gap < 1.6 * z + 4: para[1] += '<br>' + h.strip()
                else: end_para(); para = ['q', h.strip()]
            elif (indent > 6 and z < body - 0.2) or (indent > 6 and inset and para and para[0] in ('q', 'qt') and gap < 2.8 * z) \
                    or (para and para[0] == 'qt' and inset and indent > 6):         # its translation
                if para and para[0] == 'qt' and gap < 1.6 * z + 4: para[1] = join(para[1], h)
                else: end_para(); para = ['qt', h]
            elif z > body + 0.5:                                               # a chapter's first line, set larger
                ended = para is not None and re.search(r'[.!?:”’"]\s*(</[ib]>)?\s*$', para[1]) is not None
                if para and para[0] == 'p' and abs(pz - z) < 0.3 and gap < 1.9 * z and not ended:
                    para[1] = join(para[1], h)                                 # a whole passage set larger runs on
                else:
                    end_para(); para = ['p', h, 'lead', 1]
                pz = z
            else:
                lead = para is not None and len(para) > 2
                ended = para is not None and re.search(r'[.!?:”’"]\s*(</[ib]>)?\s*$', para[1]) is not None
                # a new paragraph: indented after a finished sentence, or after a wider gap (lines wrapped around a
                # picture are indented too, but run on mid-sentence)
                new = para is None or para[0] != 'p' or (not lead and ((indent > 6 and ended) or gap > 1.9 * z)) or gap > 3 * z
                if lead:                                                       # lines beside a drop cap or after a big first line
                    para[3] -= 1
                    if para[3] <= 0: del para[2:]
                if new: end_para(); para = ['p', h]
                else: para[1] = join(para[1], h)
                pz = z
            last_y = y
    end_para()
    # "Chapter One", its motto, then its title: one chapter
    merged = []
    for c in chapters:
        prev = merged[-1] if merged else None
        if prev and re.fullmatch(r'(Chapter|Part) [\w-]+', prev['h']) and len(prev['p']) <= 2 and all(isinstance(x, dict) for x in prev['p']):
            prev['h'] = f"{prev['h']}: {c['h']}"; prev['p'] += c['p']
        else: merged.append(c)
    for c in merged: c.pop('sub', None)
    for a, b in zip(merged, merged[1:]):                      # a title page of its own ("Second Shower of Nectar"): the next chapter's
        if not a['p'] and b['p'] and len(a['h']) < 90: b['h'] = a['h'] + ' · ' + b['h']
    chapters = [c for c in merged if c['p'] and not re.fullmatch(r'(table of )?contents?', c['h'].strip().lower())]
    for c in chapters:
        c['p'] = [x for x in c['p'] if not (isinstance(x, dict) and len(re.sub(r'<[^>]+>|\W', '', str(list(x.values())[0]))) < 3)]
        c['p'] = [{'h': re.sub(r'</?b>', '', x['qt'])} if isinstance(x, dict) and re.fullmatch(r'<b>[^<]{1,40}</b>', x.get('qt', '')) else x for x in c['p']]
        c['h'] = joined(re.sub(r'\s+', ' ', c['h']).strip(), title=True)
        for a, b in cfg.get('title_fix', {}).items(): c['h'] = c['h'].replace(a, b)
        c['h'] = c['h'][:1].upper() + c['h'][1:]
        c['p'] = [{'h': joined(x['h'], True)} if isinstance(x, dict) and 'h' in x else x for x in c['p']]
        c['h'] = re.sub(r'\b(Four|Six|Seven|Eight|Nine)tee$', r'\1teen', c['h'])
        if not re.search(r'\b(chapters?|parts?|texts?|verses?|cantos?|ślokas?|kiraṇa|shower|wave)\s+\d+$|[-–]\s*\d+$|^\d+$', c['h'], re.I):
            c['h'] = re.sub(r'\s+\d+$', '', c['h'])                    # a page number set beside the title
    if cfg.get('marks'):                       # passages headed by their verse ("8.61"): the chapter covers those verses
        for c in chapters:
            ns = [m.group(1) for x in c['p'] if isinstance(x, str) for m in [re.match(r'<b>\s*(\d+\.\d+)\b', x)] if m]
            ns = [n for n in ns if n.split('.')[0] == ns[0].split('.')[0]] if ns else []
            if ns:
                c['ref'] = f"{cfg['marks']}-{ns[0]}"
                if int(ns[-1].split('.')[1]) > int(ns[0].split('.')[1]): c['to'] = int(ns[-1].split('.')[1])
    for c in chapters:                                       # display fonts' odd capitals: "FIRSt illUMInAtIoN"
        if re.search(r'[a-zāīū][A-ZĀĪŚ]', c['h']) or (c['h'].isupper() and len(c['h']) > 4):
            c['h'] = re.sub(r"\b(\w)(\w*)", lambda m: m.group(1).upper() + m.group(2).lower(), c['h'])
            c['h'] = re.sub(r'\b(Of|The|And|In|To|A|On|For)\b(?!$)', lambda m: m.group(1).lower(), c['h'])
            c['h'] = c['h'][:1].upper() + c['h'][1:]
            c['h'] = re.sub(r' · (\w)', lambda m: ' · ' + m.group(1).upper(), c['h'])
        for a, b in cfg.get('title_fix', {}).items(): c['h'] = c['h'].replace(a, b)
    out_ch = []
    for c in chapters:                                       # a page number taken for a title ("12", "20 21"): its text runs on
        if re.fullmatch(r'[\d\s.]+', c['h']) and out_ch: out_ch[-1]['p'] += c['p']
        else: out_ch.append(c)
    chapters = out_ch
    for c in chapters:                                       # "Chapter One · C H A P T E R O N E": the spaced copy goes
        parts = c['h'].split(' · ')
        if len(parts) > 1:
            keep = [p for p in parts if not (sum(len(w) == 1 for w in p.split()) > 0.6 * len(p.split()) and
                                             any(re.sub(r'\W', '', p).lower() == re.sub(r'\W', '', q).lower() for q in parts if q is not p))]
            c['h'] = ' · '.join(keep or parts)
    for c in chapters:                                       # "K.r.sṇa": a dot set before its letter
        c['h'] = re.sub(r'\.([nrsdthml])', lambda m: {'n': 'ṇ', 'r': 'ṛ', 's': 'ṣ', 'd': 'ḍ', 't': 'ṭ', 'h': 'ḥ', 'm': 'ṁ', 'l': 'ḷ'}[m.group(1)], c['h']) if re.search(r'[a-zA-Z]\.[nrsdthml]', c['h']) else c['h']
    for c in chapters:                                       # letters spaced apart: "F i r s t R a y"
        ws = c['h'].split(' ')
        if len(ws) > 4 and sum(len(w) == 1 for w in ws) > 0.6 * len(ws):
            c['h'] = re.sub(r'(?<=[a-zāīūṛṣṇṭḍśñṅ’])(?=[A-ZŚĀ])', ' ', c['h'].replace(' ', '')).replace('·', ' · ')
    for c in chapters: c['h'] = re.sub(r'^(\d+\s+)+(?=[A-Z])', '', c['h'])      # page numbers set before a title
    chapters = [c for c in chapters if not re.match(r'(for more information|our websites|websites|english titles published|your comments and feedback)', c['h'], re.I)]
    leader = re.compile(r'\.{8,}\s*(<[^>]+>\s*)*[\dxivlc]+\s*(<[^>]+>\s*)*$')    # a contents line: "Preface ........ 3"
    for c in chapters:
        c['p'] = [p for p in c['p'] if not (isinstance(p, str) and leader.search(p)) and not (isinstance(p, dict) and any(isinstance(v, str) and leader.search(v) for v in p.values()))]
    chapters = [c for c in chapters if c['p'] or c.get('sub')]
    spaced = lambda t: len(t.split()) > 3 and sum(len(w) == 1 for w in t.split()) > 0.6 * len(t.split())
    for c in chapters:                                       # "Chapter One", then "C H A P T E R O N E" and its title as headings
        if re.fullmatch(r'(Chapter|Part) [A-Z][a-z]+( [A-Z][a-z]+)?', c['h']):
            while c['p'] and isinstance(c['p'][0], dict) and spaced(c['p'][0].get('h', '')): c['p'] = c['p'][1:]
            if c['p'] and isinstance(c['p'][0], dict) and set(c['p'][0]) == {'h'} and len(c['p'][0]['h']) < 90:
                c['h'] += ' · ' + c['p'][0]['h']; c['p'] = c['p'][1:]
    for c in chapters:                                       # "Chapter One", then its title as the first line
        p0 = c['p'][0] if c['p'] else None
        if re.fullmatch(r'(Chapter|Part) [A-Z][a-z]+( [A-Z][a-z]+)?', c['h']) and isinstance(p0, str) and '<' not in p0 and len(p0) < 70 \
                and not p0.startswith('Q.') and not re.search(r'[.,;:?]\s*$|\b(of|the|and|to|in)\s*$|[’\']s\s*$', p0):
            ws = re.findall(r"[A-Za-zĀāŚśṢṣṬṭḌḍṆṇĪīŪūṚṛ][\w’'-]*", p0)
            if ws and sum(w[0].isupper() for w in ws if w.lower() not in ('of', 'the', 'and', 'in', 'to', 'by', 'a', 'is')) >= 0.6 * len(ws):
                c['h'] += ' · ' + p0.strip(); c['p'] = c['p'][1:]
    if cfg.get('skip'): chapters = chapters[cfg['skip']:]
    if cfg.get('chars'):                                     # letters a font sets in other places: "Ê" for Ṭ
        tr = str.maketrans(cfg['chars'])
        def fix(v): return v.translate(tr) if isinstance(v, str) else {k: fix(w) for k, w in v.items()} if isinstance(v, dict) else v
        for c in chapters: c['h'] = fix(c['h']); c['p'] = [fix(p) for p in c['p']]
    names = {re.sub(r'\W', '', k): v for k, v in cfg.get('names', {}).items()}
    for i, c in enumerate(chapters): c['h'] = cfg.get('names', {}).get(f'#{i + 1}') or names.get(re.sub(r'\W', '', c['h']), c['h'])      # titles the PDF sets past reading (or by number, '#1')    # front matter: title pages, the guru-varga
    if cfg.get('first'):                                     # front matter before the first real chapter
        i = next((i for i, c in enumerate(chapters) if c['h'].startswith(cfg['first'])), 0)
        chapters = chapters[i:]
    if cfg.get('ref_re'):                                    # a chapter titled by the verse it explains
        rx, tpl = cfg['ref_re']
        for c in chapters:
            m = re.search(rx, re.sub(r'\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b',
                                     lambda w: str(NUMWORDS[w.group(1)]), c['h'].lower()))
            if m:
                c['ref'] = tpl.format(int(m.group(1)))
                if m.lastindex and m.lastindex > 1 and m.group(2): c['to'] = int(m.group(2))
    for pre, ref in cfg.get('title_refs', []):               # chapters named by topic, a verse each
        for c in chapters:
            if c['h'].lower().startswith(pre.lower()): c['ref'] = ref; break
    if cfg.get('verse_refs'):                                # verses gathered from across a book (Śikṣāṣṭaka in CC Antya 20)
        for c in chapters:
            m = re.search(r'verse (\d+)', norm_title(c['h']))
            if m and int(m.group(1)) <= len(cfg['verse_refs']): c['ref'] = cfg['verse_refs'][int(m.group(1)) - 1]
    if cfg.get('verses'):                                    # a book on a chapter of the Bhāgavatam, a verse at a time
        base = cfg['verses']
        for c in chapters:
            t = norm_title(c['h'])
            m = re.match(r'chapter (\d+)', t)
            if m: base = base.rsplit('.', 1)[0] + '.' + m.group(1)       # "Chapter Thirty-two, Verses One and Two"
            m = re.search(r'verses? (\d+)(?: (?:and |to )?(\d+))?', t)
            if m:
                c['ref'] = f'{base}.{m.group(1)}'
                if m.group(2): c['to'] = int(m.group(2))
    if cfg.get('contents'): unbreak(chapters)
    out = {'id': bid, 'book': bid, 'kind': 'prose', 'title': cfg['title'],
           'credit': f"{cfg['title']}, by {cfg['by']}. © {cfg['pub']}"
                     + (', CC BY-ND 4.0, used unchanged and with permission.' if cfg['pub'] == GVP else ', used with permission.'),
           'chapters': chapters}
    p = ROOT / f'data/study/{bid}.json'
    p.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f"{bid}: {len(chapters)} chapters, {sum(len(c['p']) for c in chapters)} paragraphs, {p.stat().st_size // 1024} KB, body {body} pt: "
          + ' | '.join(c['h'][:30] for c in chapters))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
