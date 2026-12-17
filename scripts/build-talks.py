#!/usr/bin/env python3
"""Śrīla Prabhupāda's conversations, morning walks, interviews and letters for the Study library, from Vanisource
(vanisource.org), used with permission.

  python3 scripts/build-talks.py vm-src/conversations.json.gz vm-src/letters.json.gz

The "Fetch Vanisource conversations and letters" action keeps their wikitext on the branch vm-src. Each becomes a
chapter of a prose book, by year: data/study/cv*.json (conversations: "Morning Walk · Los Angeles, 3 December 1973")
and data/study/lt*.json (letters: "To Gurudāsa · Montreal, 16 July 1968"). Verses they quote are found by
build-books.py like any book's, so a verse page lists the conversations and letters that cite it. Run build-books.py
afterwards: it adds these books to the index and to the catalogue (scripts/talks.json says which books there are).
"""
import gzip, importlib.util, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
from balance import balanced
spec = importlib.util.spec_from_file_location('bl', ROOT / 'scripts/build-lectures.py')
bl = importlib.util.module_from_spec(spec); spec.loader.exec_module(bl)

DEST = ROOT / 'data/study'
MAX = 2_400_000
CREDIT = {'cv': 'Conversations of His Divine Grace A. C. Bhaktivedanta Swami Prabhupāda, © The Bhaktivedanta Book Trust International. '
                'Transcripts from Vanisource (vanisource.org, Vanipedia), used with permission.',
          'lt': 'Letters of His Divine Grace A. C. Bhaktivedanta Swami Prabhupāda, © The Bhaktivedanta Book Trust International. '
                'From Vanisource (vanisource.org, Vanipedia), used with permission.'}
TITLE = {'cv': 'Conversations and morning walks', 'lt': 'Letters'}
MONTHS = bl.MONTHS


def parse(t):
    """('lt' or 'cv', heading, sort key, year) from a Vanisource page name, or None."""
    m = re.match(r'^(\d{6})(?:-\d+)?\w?\s*-\s*(.*)$', t)
    if not m: return None
    code, rest = m.groups()
    year = int('19' + code[:2]) if code != '000000' else None
    date = bl.when(code)
    if (x := re.match(r'^(Letter|Telegram)(?:\s+[A-Z])?\s+to\s+(.+?)\s+written from\s+(.+?)\s*$', rest)):
        kind, who, place = x.groups()
        place = '' if re.match(r'Unknown', place) else place
        lead = 'Telegram to ' if kind == 'Telegram' else 'To '
        where = ', '.join(p for p in (place, date) if p)
        return 'lt', lead + who + (' · ' + where if where else ''), code, year
    if (x := re.match(r'^(.*?)\s+-\s+(.+?)\s*$', rest)):
        what, place = x.groups()
        what = re.sub(r'\s+[A-Z]$', '', what)            # "Morning Walk A", "Room Conversation B"
        what = re.sub(r'\bHindi\b', '(Hindi)', what).replace('Conversation in Bengali', 'Conversation (Bengali)')
        where = ', '.join(p for p in (place, date) if p)
        return 'cv', what + (' · ' + where if where else ''), code, year
    return None


def main(*srcs):
    books = {'cv': {}, 'lt': {}}
    seen = set()
    for src in srcs:
        for x in json.load(gzip.open(src, 'rt', encoding='utf-8')):
            if x['t'] in seen: continue
            seen.add(x['t'])
            t = parse(x['t'])
            if not t: continue
            kind, h, code, year = t
            p, audio = bl.body(x['w'])
            # the date and the page's own label lines are in the heading already
            p = [q for q in p if not (isinstance(q, str) and re.fullmatch(r'(Unknown Date|[A-Z][a-z]+ \d{1,2}, \d{4}|\d{2}-\d{2}-\d{2})\.?', re.sub(r'<[^>]+>', '', q)))]
            if len(p) < (1 if kind == 'lt' else 3): continue
            c = {'h': h, 'p': p, 'src': 'https://vanisource.org/wiki/' + x['t'].replace(' ', '_')}
            if audio: c['audio'] = audio
            books[kind].setdefault(year or 0, []).append((code, c))
    for old in list(DEST.glob('cv*.json')) + list(DEST.glob('lt*.json')): old.unlink()
    made = []
    for kind, years in books.items():
        # years with only a few share a book with the next ("Letters, 1947–1966"); undated ones go last
        runs, run = [], []
        for y in sorted(k for k in years if k):
            run.append(y)
            if len(years[y]) >= 100 or sum(len(years[x]) for x in run) >= 60: runs.append(run); run = []
        if run:
            if runs and sum(len(years[x]) for x in run) < 30: runs[-1] += run
            else: runs.append(run)
        if 0 in years: runs.append([0])
        for run in runs:
            year = run[0]
            chs = [c for y in run for _, c in sorted(years[y], key=lambda x: x[0])]
            mon = lambda c: next((m for m in MONTHS if re.search(rf'\b{m}\b', c['h'])), '')
            parts = balanced(chs, MAX, lambda a, b: mon(a) != mon(b))
            for i, part in enumerate(parts):
                fid = (f'{kind}{year % 100:02d}' + (f'x{run[-1] % 100:02d}' if len(run) > 1 else '')) if year else f'{kind}undated'
                if len(parts) > 1: fid += 'abcdefghij'[i]
                yname = (f'{year}–{run[-1]}' if len(run) > 1 else str(year)) if year else 'undated'
                span = ''
                if len(parts) > 1:
                    # from the first dated talk to the last: months within a year, or month and year across years
                    stamp = lambda c: (lambda m, y: (m + (' ' + y if len(run) > 1 and y else '')) if m else '')(mon(c), (re.search(r'(19\d\d)$', c['h']) or [None, ''])[1])
                    ds = [stamp(c) for c in part if stamp(c)]
                    a, b = (ds[0], ds[-1]) if ds else ('', '')
                    span = f' ({a} – {b})' if a and b and a != b else f' ({a})' if a else f' (part {i + 1})'
                title = f'{TITLE[kind]}, {yname}{span}'
                out = {'id': fid, 'book': fid, 'kind': 'prose', 'title': title, 'credit': CREDIT[kind],
                       'talks': kind, 'chapters': part}
                p = DEST / f'{fid}.json'
                p.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
                made.append({'id': fid, 'kind': kind, 'title': title, 'count': len(part), 'kb': p.stat().st_size // 1024})
    for m in made: print(f"{m['id']}: {m['count']} · {m['kb']} KB · {m['title']}")
    (ROOT / 'scripts/talks.json').write_text(json.dumps(made, ensure_ascii=False, indent=1), encoding='utf-8')
    for k in books: print(k, sum(m['count'] for m in made if m['kind'] == k), 'in', sum(1 for m in made if m['kind'] == k), 'files')


if __name__ == '__main__':
    main(*(sys.argv[1:] or ['vm-src/conversations.json.gz', 'vm-src/letters.json.gz']))
