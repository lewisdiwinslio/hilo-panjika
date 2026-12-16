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
UNICODE_FONTS = ('AGaramond', 'Trajan', 'Optima', 'Times', 'Arial', 'Helvetica', 'Minion', 'AJenson')
GVP = 'Gauḍīya Vedānta Publications'
BOOKS = {
    'ebg': {'title': 'Essence of Bhagavad-gītā', 'by': 'Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja', 'pub': GVP,
            'start': 'Introduction', 'stop': ['worldwide', 'centres and contacts'], 'stop_text': ['readers are invited to correspond', 'your comments and feedback', 'gvpbookdistribution', 'please visit our websites']},
}


def dec(s):
    t = s['text']
    return t if s['font'].startswith(UNICODE_FONTS) else t.translate(BAL)


def esc(t):
    return t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def span_html(sp):
    out = ''
    for s in sp:
        t = esc(dec(s))
        if t.strip() and 'Italic' in s['font']: t = f'<i>{t}</i>'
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
        for b in pg.get_text('dict')['blocks']:
            for l in b.get('lines', []):
                sp = [s for s in l['spans'] if s['text'].strip()]
                if not sp: continue
                y, x = l['bbox'][1], l['bbox'][0]
                z = max(round(s['size'], 1) for s in sp)
                text = ''.join(dec(s) for s in l['spans']).strip()
                edge = y < 0.12 * H or y > 0.88 * H
                if (edge and (z < body - 1.5 or re.fullmatch(r'[\divxlc\s()]+', text) or re.search(r'\(\d+\)$', text))) or y > 0.96 * H or y < 0.04 * H: continue   # running heads, page numbers
                lines.append((y, x, z, sp, text, l['spans'], l['bbox'][2]))
        xs = [x for y, x, z, sp, t, a, r in lines if abs(z - body) < 0.3]
        rights = [r for y, x, z, sp, t, a, r in lines if abs(z - body) < 0.3]
        rmax = max(rights) if rights else pg.rect.width
        margin = collections.Counter(round(x) for x in xs).most_common(1)[0][0] if xs else 40
        first_on_page = True
        for y, x, z, sp, text, allsp, right in lines:
            if started and any(w in text.lower() for w in cfg.get('stop_text', [])): done = True; break
            if first_on_page and started and para and para[0] == 'p' and z <= body + 0.2 and x - margin <= 6 \
                    and not re.search(r'[.!?:”’"]\s*(</[ib]>)?$', para[1].rstrip()):
                last_y = y - 1.2 * z                            # a paragraph running on from the page before
            first_on_page = False
            inset = right < rmax - 12                               # stops short of the right margin: an indented block
            italic = all('Italic' in s['font'] for s in sp if re.search(r'\w', s['text']))
            if z >= body + 3 and len(text) < 60:                # a chapter's title
                low = text.lower()
                if any(w in low for w in cfg.get('stop', [])) and started: done = True; break
                if not started and cfg.get('start') and not text.startswith(cfg['start']): continue
                started = True
                end_para()
                if chapters and not chapters[-1]['p'] and y - last_y < 90:                # a title on two lines, or its subtitle
                    chapters[-1]['h'] += (' · ' if italic or text[:1].islower() else ' ') + text
                else: chapters.append({'h': text, 'p': []})
                last_y = y
                continue
            if not started: continue
            h = span_html(allsp)
            indent = x - margin
            bold = all('Bold' in s['font'] for s in sp if re.search(r'\w', s['text']))
            gap = y - last_y
            if bold and z >= body - 0.2 and len(text) < 90 and indent < 30:        # a heading inside the chapter
                end_para(); para = ['h', re.sub(r'</?b>', '', h)]; end_para()
            elif italic and (indent > 12 or len(text) < 55) and z <= body + 0.2:     # a quoted verse
                if para and para[0] == 'q' and gap < 1.6 * z + 4: para[1] += '<br>' + h.strip()
                else: end_para(); para = ['q', h.strip()]
            elif (indent > 6 and z < body - 0.2) or (indent > 6 and inset and para and para[0] in ('q', 'qt') and gap < 2.8 * z) \
                    or (para and para[0] == 'qt' and inset and indent > 6):         # its translation
                if para and para[0] == 'qt' and gap < 1.6 * z + 4: para[1] = join(para[1], h)
                else: end_para(); para = ['qt', h]
            elif z > body + 0.5:                                               # a chapter's first line, set larger
                end_para(); para = ['p', h, 'lead']
            else:
                lead = para is not None and len(para) > 2
                new = para is None or para[0] != 'p' or (not lead and (indent > 6 or gap > 1.9 * z)) or gap > 3 * z
                if lead: para.pop()
                if new: end_para(); para = ['p', h]
                else: para[1] = join(para[1], h)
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
    for c in chapters: c['h'] = re.sub(r'\s+', ' ', c['h']).strip()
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
