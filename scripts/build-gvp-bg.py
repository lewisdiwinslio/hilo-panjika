#!/usr/bin/env python3
"""Build data/study/gbg.json: Śrīmad Bhagavad-gītā with Śrīla Viśvanātha Cakravartī Ṭhākura's Sārārtha-varṣiṇī and
Śrīla Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja's Sārārtha-varṣiṇī Prakāśikā-vṛtti (4th edition, 2015, Gauḍīya Vedānta
Publications), from the book's PDF (purebhakti.com; fetched by the "Fetch books" action onto the books-src branch):

  python3 scripts/build-gvp-bg.py books-src/gvp-bg.pdf      (needs: pip install pymupdf)

The PDF's text is set in the Balaram fonts, which store diacritics as other letters (ç for ś, ä for ā …): those spans
are converted to Unicode. Its Devanāgarī uses a legacy font that can't be converted reliably, so it is left out
(the Study tab shows the Devanāgarī from Bhagavad-gītā As It Is). Running heads and page numbers are dropped.
Text © 2015 Gauḍīya Vedānta Publications, CC BY-ND 4.0; used unchanged.
"""
import json, pathlib, re, sys
import pymupdf

ROOT = pathlib.Path(__file__).resolve().parent.parent
BAL = str.maketrans({'ä': 'ā', 'Ä': 'Ā', 'é': 'ī', 'É': 'Ī', 'ü': 'ū', 'Ü': 'Ū', 'å': 'ṛ', 'Å': 'Ṛ', 'è': 'ṝ', 'ì': 'ṅ', 'Ì': 'Ṅ',
                     'ï': 'ñ', 'Ï': 'Ñ', 'ö': 'ṭ', 'Ö': 'Ṭ', 'ò': 'ḍ', 'Ò': 'Ḍ', 'ë': 'ṇ', 'Ë': 'Ṇ', 'ç': 'ś', 'Ç': 'Ś',
                     'ñ': 'ṣ', 'Ñ': 'Ṣ', 'à': 'ṁ', 'À': 'Ṁ', 'ù': 'ḥ', 'Ù': 'Ḥ', 'û': 'ḷ', '\xad': '',
                     ' ': ' ', ' ': ' ', ' ': ' ', '\xa0': ' ', ' ': ' '})
UNICODE_FONTS = ('AGaramond', 'AARitu', 'Trajan', 'RamaGaramond')


def dec(span):
    t = span['text']
    return t if span['font'].startswith(UNICODE_FONTS) else t.translate(BAL)


def esc(t):
    return t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def html_of(spans):
    """Spans of one line: text with <i> and <b> where the font is italic or bold."""
    out = ''
    for s in spans:
        t = esc(dec(s))
        f = s['font']
        it, bd = 'Italic' in f, 'Bold' in f
        if not t.strip(): out += t; continue
        if it: t = f'<i>{t}</i>'
        if bd: t = f'<b>{t}</b>'
        out += t
    return re.sub(r'</i>(\s*)<i>', r'\1', re.sub(r'</b>(\s*)<b>', r'\1', out))


def join(a, b):
    if not a: return b.strip()
    a = a.rstrip()
    plain_end = re.sub(r'<[^>]+>$', '', a)
    if plain_end.endswith(('-', '–')) and not plain_end.endswith(' –'):   # a word broken at the hyphen of a compound
        return a + b.lstrip()
    return a + ' ' + b.lstrip()


def tidy(h):
    h = re.sub(r'\s+', ' ', h).strip()
    h = re.sub(r'</i>(\s*)<i>', r'\1', h)
    return h


SECTIONS = [  # labels in the book → the names shown
    (r'Bhāvānuvāda of Śrīla Viśvanātha', 'Sārārtha-varṣiṇī (bhāvānuvāda)'),
    (r'Prakāśikā', 'Sārārtha-varṣiṇī Prakāśikā-vṛtti'),
    (r'Sārārtha', 'Sārārtha-varṣiṇī (bhāvānuvāda)'),
]


def main(pdf):
    d = pymupdf.open(pdf)
    chapters, verses = {}, []
    ch = 0
    v = None             # the verse being read
    state = None         # 'verse' (roman lines), 'syn', 'tr', 'com'
    sec = None           # the commentary section being read: {'h': name, 'p': [...]}
    para = None          # the paragraph being read: [kind, html]
    last_y = 0

    def end_para():
        nonlocal para
        if para and sec is not None and para[1].strip():
            h = tidy(para[1])
            sec['p'].append(h if para[0] == 'p' else {para[0]: h})
        para = None

    done = False
    for pg in range(d.page_count):
        if done: break
        page = d[pg]
        lines = []
        for b in page.get_text('dict')['blocks']:
            for l in b.get('lines', []):
                sp = [s for s in l['spans'] if s['text']]
                if not sp: continue
                y, x = l['bbox'][1], l['bbox'][0]
                if y < 45 or y > 560: continue                      # running heads and page numbers
                lines.append((y, x, sp))
        body = [x for y, x, sp in lines if sp[0]['font'] == 'Balaram' and round(sp[0]['size'], 1) == 10.5]
        margin = min(body) if body else (43 if pg % 2 == 0 else 48)
        for y, x, sp in lines:
            first = next((s for s in sp if s['text'].strip()), sp[0])     # an indented line starts with spaces in another font
            f, z = first['font'], round(first['size'], 1)
            text = ''.join(dec(s) for s in sp).strip()
            if f.startswith('ScaKarunya') and pg > 69 and text in ('Glossary', 'General Index', 'Index of Bhagavad-gītā Verses', 'Index of Quoted Verses'):
                end_para(); done = True; break                      # the back of the book
            if f.startswith('ScaKarunya') and z >= 20:              # a chapter's title
                if pg < 69: continue
                end_para(); v = None; state = None
                ch += 1; chapters[ch] = text
                continue
            if pg < 69 or not ch: continue
            if f.startswith('AGaramondPro') and z == 12.0:
                m = re.fullmatch(r'Verses?\s+(\d+)(?:\s*[-–]\s*(\d+))?', text)
                if m:
                    end_para()
                    v = {'n': [ch, int(m.group(1))]}
                    if m.group(2): v['to'] = int(m.group(2))
                    v['r'], v['s'], v['t'], v['c'] = [], '', '', []
                    verses.append(v); state = 'pre'; sec = None
                continue
            if v is None: continue
            if all(s['font'].startswith(('AARitu', 'AGaramond', 'RamaGaramond')) for s in sp) or (f == 'Balaram' and z == 13.0): continue
            if f.startswith('AGaramond'):                       # a number at the start of a line: judge the line by its next span
                nxt = next((s for s in sp if not s['font'].startswith('AGaramond')), sp[0]); f, z = nxt['font'], round(nxt['size'], 1)
            if 'Italic' in f and (f.startswith('ScaGoudy') or 'Bold' in f) and state in ('pre', 'verse'):
                state = 'verse'; v['r'].append(re.sub(r'\s+', ' ', text)); continue
            if state == 'verse' and f.startswith('Balaram') and z <= 10.1:
                state = 'syn'
            if state == 'syn':
                if 'Bold' in f and z >= 10.4:
                    state = 'tr'
                else:
                    v['s'] = join(v['s'], html_of(sp)); continue
            if state == 'tr':
                if 'Bold' in f and z >= 10.4:
                    v['t'] = join(v['t'], html_of(sp).replace('<b>', '').replace('</b>', '')); continue
                state = 'com'
            if state != 'com': continue
            # a section's label: the bold small text at the start of the line
            if f == 'BalaramBold' and z <= 9.6:
                lab = ''
                k = 0
                while k < len(sp) and sp[k]['font'] == 'BalaramBold' and round(sp[k]['size'], 1) <= 9.6:
                    lab += dec(sp[k]); k += 1
                lab = lab.strip()
                rest = sp[k:]
                prev = sec['label'] if sec is not None and sec.get('open') else None
                if prev is not None:                            # a label running over two lines
                    sec['label'] = prev + ' ' + lab
                else:
                    end_para()
                    sec = {'label': lab, 'p': [], 'open': True}
                    v['c'].append(sec)
                if rest:
                    sec['open'] = False
                    para = ['p', html_of(rest)]
                last_y = y
                continue
            if sec is None:
                sec = {'label': '', 'p': [], 'open': False}; v['c'].append(sec)
            sec['open'] = False
            h = html_of(sp)
            indent = x - margin
            italic = all('Italic' in s['font'] for s in sp if re.search(r'\w', s['text']))
            if z <= 10.1 and italic and indent > 8:
                kind = 'q'                                       # a quoted verse
                if para and para[0] == 'q' and y - last_y < 18: para[1] += '<br>' + h.strip()
                else: end_para(); para = ['q', h.strip()]
            elif z <= 10.1 and indent > 8:
                kind = 'qt'                                      # its translation
                if para and para[0] == 'qt' and y - last_y < 18: para[1] = join(para[1], h)
                else: end_para(); para = ['qt', h]
            else:
                new = para is None or para[0] != 'p' or indent > 6 or y - last_y > 19
                if new: end_para(); para = ['p', h]
                else: para[1] = join(para[1], h)
            last_y = y
    end_para()
    # tidy: section names, empty sections
    for v in verses:
        out = []
        for s in v['c']:
            name = next((n for pat, n in SECTIONS if re.search(pat, s['label'], flags=re.I)), s['label'].rstrip(':') or 'Commentary')
            if not s['p']: continue
            if out and out[-1]['h'] == name: out[-1]['p'] += s['p']
            else: out.append({'h': name, 'p': s['p']})
        v['c'] = out
        v['s'] = tidy(v['s']); v['t'] = tidy(v['t'])
        if not v['c']: del v['c']
    names = {str(k): n for k, n in chapters.items()}
    lib = {'id': 'gbg', 'book': 'gbg', 'title': 'Śrīmad Bhagavad-gītā', 'abbr': 'Gītā',
           'credit': 'Śrīmad Bhagavad-gītā, with the bhāvānuvāda of Śrīla Viśvanātha Cakravartī Ṭhākura’s Sārārtha-varṣiṇī '
                     'and the Sārārtha-varṣiṇī Prakāśikā-vṛtti by Śrī Śrīmad Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja, 4th edition '
                     '(2015). © Gauḍīya Vedānta Publications, CC BY-ND 4.0, used unchanged and with permission. Translations of quoted '
                     'verses marked * are by Śrīla Bhaktivedānta Svāmī Mahārāja, © BBT International.',
           'names': names, 'verses': verses}
    p = ROOT / 'data/study/gbg.json'
    p.write_text(json.dumps(lib, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    counts = {}
    for v in verses: counts[v['n'][0]] = counts.get(v['n'][0], 0) + 1
    print(f'{len(verses)} verses, {len(names)} chapters, {p.stat().st_size // 1024} KB; per chapter {counts}')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'books-src/gvp-bg.pdf')
