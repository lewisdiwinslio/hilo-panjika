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
import collections, json, pathlib, re, sys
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
SKIP_FONTS = ('P22Corinthia', 'ZapfDingbats', 'Wingdings', 'LDecoration',      # ornaments
              'Devanagari', 'ScaMahadev')                                       # verses in Devanāgarī or Bengali letters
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
BOOKS = {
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


def is_it(f):
    return bool(re.search(r'Ital|Ita$|It$|-It\b|Oblique', f))


def dec(s):
    t = s['text']
    if s['font'].startswith(UNICODE_FONTS): return t
    if s['font'].startswith(('Gara', 'Gaudiya')): return t.translate(GARA)
    if s['font'].startswith('Phyllis'): return t.translate(PHYL)
    return t.translate(BAL)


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


def tidy(h):
    h = re.sub(r'\s+', ' ', h).strip()
    return re.sub(r'</([ib])>(\s*)<\1>', r'\2', h)


def main(bid, pdf):
    cfg = BOOKS[bid]
    d = pymupdf.open(pdf)
    sizes = collections.Counter()
    for pg in d:
        for b in pg.get_text('dict')['blocks']:
            for l in b.get('lines', []):
                for s in l['spans']: sizes[round(s['size'], 1)] += len(s['text'])
    body = sizes.most_common(1)[0][0]
    chapters, para, last_y, started, done = [], None, 0, False, False
    pz = 0

    def end_para():
        nonlocal para
        if para and chapters and para[1].strip():
            h = tidy(para[1])
            chapters[-1]['p'].append(h if para[0] == 'p' else {para[0]: h})
        para = None

    for pg in d:
        if done: break
        H = pg.rect.height
        lines = []
        pending = None
        for b in pg.get_text('dict')['blocks']:
            for l in b.get('lines', []):
                sp = [s for s in l['spans'] if s['text'].strip() and not s['font'].startswith(SKIP_FONTS)]
                if not sp: continue
                y, x = l['bbox'][1], l['bbox'][0]
                allsp = [s for s in l['spans'] if not s['font'].startswith(SKIP_FONTS)]
                # a drop cap: a big first letter that starts a paragraph, not a title
                drop = sp[0]['size'] > 1.6 * body and len(sp[0]['text'].strip()) <= 2 and sp[0]['text'].strip().isalpha()
                if drop and len(sp) == 1:                         # the cap on a line of its own: it joins the next line
                    pending = sp[0]; continue
                if pending is not None and not drop:
                    sp = [pending] + sp; allsp = [pending] + allsp; drop = True
                pending = None
                z = max(round(s['size'], 1) for s in (sp[1:] if drop else sp))
                text = ''.join(dec(s) for s in allsp).strip()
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
            if first_on_page and started and para and para[0] == 'p' and z <= body + 0.2 and x - margin <= 6 \
                    and not re.search(r'[.!?:”’"]\s*(</[ib]>)?$', para[1].rstrip()):
                last_y = y - 1.2 * z                            # a paragraph running on from the page before
            first_on_page = False
            inset = right < rmax - 12                               # stops short of the right margin: an indented block
            italic = all(is_it(s['font']) for s in sp if re.search(r'\w', s['text']))
            if z >= cfg.get('title_size', body + 3) and len(text) < 60 and not (len(text) > 28 and right >= rmax - 15):   # a chapter's title (not a big first line)
                low = text.lower()
                if any(w in low for w in cfg.get('stop', [])) and started: done = True; break
                if not started and cfg.get('start') and not text.startswith(cfg['start']): continue
                started = True
                end_para()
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
    chapters = [c for c in merged if c['p']]
    for c in chapters:
        c['p'] = [{'h': re.sub(r'</?b>', '', x['qt'])} if isinstance(x, dict) and re.fullmatch(r'<b>[^<]{1,40}</b>', x.get('qt', '')) else x for x in c['p']]
        c['h'] = re.sub(r'\s+', ' ', c['h']).strip()
        c['h'] = re.sub(r'\b(Four|Six|Seven|Eight|Nine)tee$', r'\1teen', c['h'])
        if not re.search(r'\b(chapter|part|text|verse|canto)\s+\d+$', c['h'], re.I):
            c['h'] = re.sub(r'\s+\d+$', '', c['h'])                    # a page number set beside the title
    if cfg.get('marks'):                       # passages headed by their verse ("8.61"): the chapter covers those verses
        for c in chapters:
            ns = [m.group(1) for x in c['p'] if isinstance(x, str) for m in [re.match(r'<b>\s*(\d+\.\d+)\b', x)] if m]
            ns = [n for n in ns if n.split('.')[0] == ns[0].split('.')[0]] if ns else []
            if ns:
                c['ref'] = f"{cfg['marks']}-{ns[0]}"
                if int(ns[-1].split('.')[1]) > int(ns[0].split('.')[1]): c['to'] = int(ns[-1].split('.')[1])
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
