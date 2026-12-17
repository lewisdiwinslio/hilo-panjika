#!/usr/bin/env python3
"""Śrīla Prabhupāda's lectures for the Study library, from Vanisource (vanisource.org), used with permission.

  python3 scripts/build-lectures.py vani-src/vanisource-lectures.json.gz

The "Fetch Vanisource" action keeps the lectures' wikitext on the branch vani-src. Each lecture becomes a chapter of a
prose book (data/study/lec*.json): its title says what it's on, where and when ("Lecture on BG 16.7 · Tokyo,
27 January 1975"); its "ref" and "to" are the verses it takes up, so build-books.py lists it on those verses' pages;
"audio" is its recording. The books are the lectures on the Gītā, on each canto of the Bhāgavatam, on the
Caitanya-caritāmṛta, and the rest, split so that no file is too big for a phone to fetch for one lecture.
"""
import sys as _s; _s.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parent)); from balance import balanced
import gzip, html, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DEST = ROOT / 'data/study'
CREDIT = ('Lectures of His Divine Grace A. C. Bhaktivedanta Swami Prabhupāda, © The Bhaktivedanta Book Trust International. '
          'Transcripts from Vanisource (vanisource.org, Vanipedia), used with permission.')
MONTHS = 'January February March April May June July August September October November December'.split()
MAX = 2_400_000
yr_of = lambda c: (__import__('re').search(r'(19\d\d)$', c['h']) or [None, None])[1]
# cut between verses of different chapters, or between years of talks
CUT_OK = lambda a, b: (a.get('ref') or '').rsplit('.', 1)[0] != (b.get('ref') or '').rsplit('.', 1)[0] if a.get('ref') else yr_of(a) != yr_of(b)          # bytes of JSON per file
LILA = {'adi': 'Ādi', 'madhya': 'Madhya', 'antya': 'Antya'}


def when(code):
    if not re.fullmatch(r'\d{6}', code) or code == '000000': return ''
    y, m, d = int(code[:2]), int(code[2:4]), int(code[4:6])
    return f'{d} {MONTHS[m - 1]} 19{y:02d}' if 1 <= m <= 12 and d else f'{MONTHS[m - 1]} 19{y:02d}' if 1 <= m <= 12 else f'19{y:02d}'


def parse_title(t):
    m = re.match(r'^(\d{6})\w?\s*-\s*Lecture(?:\s+on)?(?:\s+(.*?))?\s+-\s+([^-]+?)\s*$', t)
    if not m: return None
    code, what, place = m.groups(); what = what or ''
    ref = to = None; group = 'other'; order = (9, 0, 0, 0)
    if (x := re.match(r'BG\s+(\d+)\.(\d+)(?:\s*-\s*(\d+))?', what)):
        c, v = int(x.group(1)), int(x.group(2)); ref = f'bg-{c}.{v}'; to = int(x.group(3)) if x.group(3) else None
        group = 'bg-' + ('1' if c <= 6 else '2' if c <= 12 else '3'); order = (0, c, v, 0); name = f'BG {c}.{v}' + (f'–{to}' if to else '')
    elif (x := re.match(r'SB\s+(\d+)\.(\d+)\.(\d+)(?:\s*-\s*(\d+))?', what)):
        k, c, v = int(x.group(1)), int(x.group(2)), int(x.group(3)); ref = f'sb-{k}.{c}.{v}'; to = int(x.group(4)) if x.group(4) else None
        group = f'sb-{k}'; order = (1, k, c, v); name = f'SB {k}.{c}.{v}' + (f'–{to}' if to else '')
    elif (x := re.match(r'CC\s+(Adi|Madhya|Antya)\s+(\d+)\.(\d+)(?:\s*-\s*(\d+))?', what, re.I)):
        l, c, v = x.group(1).lower(), int(x.group(2)), int(x.group(3)); ref = f'cc-{l}-{c}.{v}'; to = int(x.group(4)) if x.group(4) else None
        group = 'cc'; order = (2, ['adi', 'madhya', 'antya'].index(l), c, v); name = f'CC {LILA[l]} {c}.{v}' + (f'–{to}' if to else '')
    elif (x := re.match(r'(?:ISO|Sri Isopanisad)\s+(\d+)(?:\s*-\s*(\d+))?', what)):
        ref = f'iso-{int(x.group(1))}'; to = int(x.group(2)) if x.group(2) else None; order = (3, int(x.group(1)), 0, 0); name = f'Īśopaniṣad {int(x.group(1))}'; group = 'isobs'
    elif (x := re.match(r'BS\s+(?:5\.)?(\d+)(?:\s*-\s*(\d+))?', what)):
        ref = f'bs-5.{int(x.group(1))}'; to = int(x.group(2)) if x.group(2) else None; order = (4, int(x.group(1)), 0, 0); name = f'Brahma-saṁhitā 5.{int(x.group(1))}'; group = 'isobs'
    else:
        name = re.sub(r'\bNOD\b', 'The Nectar of Devotion', re.sub(r'\bBG\b', 'Bhagavad-gītā', re.sub(r'\bSB\b', 'Śrīmad-Bhāgavatam', re.sub(r'\bBS\b', 'Brahma-saṁhitā', what))))
        name = re.sub(r'^Festival\s+', '', name)
        name = {'': 'Lecture', 'Excerpt': 'Lecture (excerpt)', 'Pandal': 'Pandal lecture', 'Hindi': 'Lecture', 'Bengali': 'Lecture'}.get(name, name)
        order = (5 if 'Nectar' in name else 6, 0, 0, 0)
        group = 'nod' if 'Nectar' in name else 'isobs' if 'Brahma-saṁhitā' in name else 'talks'
    tail = re.sub(r'\s*(Hindi|Bengali)$', '', what) != what
    title = f'Lecture on {name}' if (ref or order[0] == 5) and not name.startswith('Lecture') else name
    if tail: title += ' (' + re.search(r'(Hindi|Bengali)$', what).group(1) + ')'
    date = when(code)
    return {'h': f"{title} · {place}{', ' + date if date else ''}", 'ref': ref, 'to': to, 'group': group, 'order': (*order, code)}


def strip_templates(w):
    prev = None
    while prev != w:
        prev = w; w = re.sub(r'\{\{[^{}]*\}\}', '', w)
    return w


def inline(s):
    s = re.sub(r'\[\[(?:File|Image|Category):[^\]]*\]\]', '', s)
    s = re.sub(r'\[\[[^|\]]*\|([^\]]*)\]\]', r'\1', s)
    s = re.sub(r'\[\[([^\]]*)\]\]', r'\1', s)
    s = re.sub(r'\[https?://\S+\s+([^\]]+)\]', r'\1', s)
    s = re.sub(r'<(?!/?(?:b|i)>)[^>]+>', '', s)
    s = html.unescape(s)
    s = s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
    s = re.sub(r"'''(.*?)'''", r'<b>\1</b>', s)
    s = re.sub(r"''(.*?)''", r'<i>\1</i>', s)
    s = s.replace("'''", '').replace("''", '')
    return re.sub(r'\s+', ' ', s).strip()


def body(w):
    audio = re.search(r'<mp3player>\s*(\S+?)\s*</mp3player>', w)
    w = re.sub(r'<!--.*?-->', '', w, flags=re.S)
    w = re.sub(r'<mp3player>.*?</mp3player>', '', w, flags=re.S)
    w = re.sub(r'<div class="code">.*?</div>', '', w, flags=re.S)
    w = re.sub(r'<div[^>]*>.*?</div>', lambda m: '' if re.search(r'Category:|Nectar Drop|Go-previous|Lectures by Date', m.group(0)) else m.group(0), w, flags=re.S)
    w = strip_templates(w)
    w = re.sub(r'^\s*\[\[Category:[^\]]*\]\]\s*$', '', w, flags=re.M)
    w = re.sub(r'^\s*\[*\s*category:.*$', '', w, flags=re.M | re.I)              # a category line left open, or split over two lines
    out, verse = [], []

    def flush():
        if verse:
            src = [l for l in verse if re.fullmatch(r'\(.*\)', re.sub(r'<[^>]+>', '', l))]
            lines = [l for l in verse if l not in src]
            if lines: out.append({'q': '<br>'.join(lines)})
            for s in src: out.append({'qt': s})
            verse.clear()
    for line in w.split('\n'):
        if re.match(r'^\s*:', line):
            t = inline(line.lstrip(': '))
            if t: verse.append(t)
            continue
        flush()
        if (h := re.match(r'^\s*=+\s*(.*?)\s*=+\s*$', line)):
            t = inline(h.group(1))
            if t: out.append({'h': t})
            continue
        t = inline(line)
        if t and not re.fullmatch(r'[-—_\s]*', t): out.append(t)
    flush()
    return out, audio.group(1) if audio else None


GROUP_TITLE = {'bg-1': 'Lectures on the Bhagavad-gītā, chapters 1–6', 'bg-2': 'Lectures on the Bhagavad-gītā, chapters 7–12',
               'bg-3': 'Lectures on the Bhagavad-gītā, chapters 13–18', 'cc': 'Lectures on the Caitanya-caritāmṛta',
               'nod': 'Lectures on The Nectar of Devotion', 'isobs': 'Lectures on Śrī Īśopaniṣad and Brahma-saṁhitā',
               'talks': 'Festivals, initiations, arrivals and other talks'}
KEYS = ['bg', 'sb', 'cc', 'nod', 'isobs', 'talks']


def nice(ref):            # "cc-adi-1.1" → "Ādi 1.1", "sb-1.2.10" → "1.2.10"
    m = re.match(r'cc-(adi|madhya|antya)-(.*)', ref or '')
    return f'{LILA[m.group(1)]} {m.group(2)}' if m else re.sub(r'^[a-z]+-', '', ref or '')


def main(src):
    d = json.load(gzip.open(src, 'rt', encoding='utf-8')) if str(src).endswith('.gz') else json.load(open(src, encoding='utf-8'))
    groups = {}
    for x in d:
        t = parse_title(x['t'])
        if not t: continue
        p, audio = body(x['w'])
        if len(p) < 3: continue
        c = {'h': t['h'], 'p': p}
        if t['ref']: c['ref'] = t['ref']
        if t['to']: c['to'] = t['to']
        if audio: c['audio'] = audio
        c['src'] = 'https://vanisource.org/wiki/' + x['t'].replace(' ', '_')
        groups.setdefault(t['group'], []).append(((t['order'][-1],) if t['group'] == 'talks' else t['order'], c))
    for old in DEST.glob('lec*.json'): old.unlink()
    made = []
    # cantos with only a lecture or two share a book with the next ones ("Cantos 10–12")
    sb = sorted((int(g.split('-')[1]), g) for g in groups if g.startswith('sb-'))
    merged, run = {}, []
    for k, g in sb:
        run.append((k, g))
        if sum(len(groups[x]) for _, x in run) >= 20 or k == sb[-1][0]:
            if k == sb[-1][0] and sum(len(groups[x]) for _, x in run) < 20 and merged:   # a few left at the end: with the last book
                last = list(merged)[-1]; a0 = last.split('-')[1].split('x')[0]
                merged[f'sb-{a0}x{run[-1][0]}'] = merged.pop(last) + [c for _, x in run for c in groups.pop(x)]; run = []; continue
            name = f'sb-{run[0][0]}' if len(run) == 1 else f'sb-{run[0][0]}x{run[-1][0]}'
            merged[name] = [c for _, x in run for c in groups.pop(x)]; run = []
    groups.update(merged)
    def canto_title(g):
        a, _, b = g.split('-')[1].partition('x')
        return f'Lectures on the Śrīmad-Bhāgavatam, Canto {a}' if not b else f'Lectures on the Śrīmad-Bhāgavatam, Cantos {a}–{b}'
    for g in sorted(groups, key=lambda g: (KEYS.index(g.split('-')[0]), int(g.split('-')[1].split('x')[0]) if g.startswith('sb-') else g)):
        chs = [c for _, c in sorted(groups[g], key=lambda x: x[0])]
        title = GROUP_TITLE.get(g) or canto_title(g)
        # split so that each file stays small enough to fetch for one lecture
        parts = balanced(chs, MAX, CUT_OK)
        for i, part in enumerate(parts):
            fid = 'lec' + g.replace('-', '') + ('abcdefghij'[i] if len(parts) > 1 else '')
            span = ''
            if len(parts) > 1:
                a, b = part[0].get('ref') or '', part[-1].get('ref') or ''
                yr = lambda c: re.search(r'(19\d\d)$', c['h']).group(1) if re.search(r'(19\d\d)$', c['h']) else ''
                span = f' ({nice(a)} – {nice(b)})' if a and b else f' ({yr(part[0])}–{yr(part[-1])})' if yr(part[0]) and yr(part[-1]) else f' (part {i + 1})'
            out = {'id': fid, 'book': fid, 'kind': 'prose', 'title': title + span, 'credit': CREDIT, 'lectures': True, 'chapters': part}
            p = DEST / f'{fid}.json'
            p.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
            made.append((fid, out['title'], len(part), p.stat().st_size // 1024))
    for m in made: print(f'{m[0]}: {m[2]} lectures, {m[3]} KB · {m[1]}')
    (ROOT / 'scripts/lectures.json').write_text(json.dumps([{'id': m[0], 'title': m[1], 'count': m[2]} for m in made], ensure_ascii=False, indent=1), encoding='utf-8')
    print(sum(m[2] for m in made), 'lectures in', len(made), 'files')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'vani-src/vanisource-lectures.json.gz')
