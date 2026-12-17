#!/usr/bin/env python3
"""Vaniquotes (vaniquotes.org, Vanipedia; used with permission): Śrīla Prabhupāda's words by topic, for Study search.

    python3 scripts/build-vaniquotes.py <vq-src folder>/vaniquotes.json.gz

Each Vaniquotes page is one quote (its title is the sentence) in topic categories, naming its source. Writes data/vq/:
  topics.json   [[topic, quotes, shard]]  the topics people search (Vaniquotes' own word categories such as "With" left out)
  t/<shard>.json {topic: [quote numbers]}  books first, then lectures, conversations and letters
  q/<n>.json    250 quotes each: [quote, source name, where it opens in the app or '']
Loaded only when searching, online (about 40 MB in all, too much to keep on a phone).
"""
import collections, glob, gzip, json, pathlib, re, sys, unicodedata, zlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'data/vq'
META = re.compile(r'(Pages|Compilation|Overview|Spoken Words|Vaniquotes|Chapters|Purports|Verse|Canto|lila|Lectures|Conversations|'
                  r'Letters|Questions|Krsna Book|Nectar of|Dictionary|Cited|Prabhupada Speaks|Sanskrit|Books|Audio|Quotes|Category|'
                  r'Translations|Introduction|Preface|Vanipedia|Vanisource|Needing|Stub|Edit|Dates|Year|19[67]\d)', re.I)
STOP = set('''a about above actually after again against all also although always am an and another any anyone anything are as at be
because become becomes becoming been before began being below between both but by called can cannot come comes consider continue could
did different do does doing done down due during each especially even ever every everyone everything few first for from further get
gets give given gives go goes going good great had has have having he her here hers herself him himself his how however i if immediately
in into is it its itself just know known let like likeness made make makes many may me means might more most much must my myself never no
nor not now of off often on once one ones only or other others otherwise our ours ourselves out over own people person perform place
remain said same say says see should similarly simply since so some someone something sometimes soon still such take takes tell than
that the their theirs them themselves then there therefore these they this those three through to too try two under until up upon us
use very want was way we well were what whatever when where whether which while who whom whose why will with within without would yet
you your yours yourself sp disciples someone as is called act words according'''.split())

def fold(t): return ''.join(c for c in unicodedata.normalize('NFKD', t) if not unicodedata.combining(c)).lower()

def topical(c):
    if META.search(c): return False
    ws = re.findall(r'[a-z]+', fold(re.sub(r'\([^)]*\)', '', c)))
    return bool(ws) and not all(w in STOP for w in ws)

# where a source opens in the app: Prabhupāda's lectures, conversations and letters by their Vanisource page
talk = {}
for f in glob.glob(str(ROOT / 'data/study/*.json')):
    if not re.search(r'/(lec|cv|lt)[^/]*\.json$', f): continue
    d = json.load(open(f, encoding='utf-8'))
    for i, ch in enumerate(d.get('chapters') or []):
        s = ch.get('src') or ''
        if 'vanisource.org/wiki/' in s:
            talk[fold(s.split('/wiki/', 1)[1].replace('_', ' '))] = f"#b-{d['id']}-{i + 1}"

MONTHS = {m: i for i, m in enumerate('january february march april may june july august september october november december'.split(), 1)}
by_day = collections.defaultdict(list)                  # 690715 → [(page name folded, href)]
for k, h in talk.items():
    m = re.match(r'(\d{6})', k)
    if m: by_day[m.group(1)].append((k, h))


def yymmdd(s):
    f = fold(s)
    m = re.search(r'([a-z]+)\s+(\d{1,2}),?\s+(19\d\d)', f) or re.search(r'(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+),?\s+(19\d\d)', f)
    if not m: return None
    a, b, y = m.groups()
    mon, day = (a, b) if a.isalpha() else (b, a)
    if mon not in MONTHS: return None
    return f'{y[2:]}{MONTHS[mon]:02d}{int(day):02d}'


def where(s):
    """A Vaniquotes source name ("Letter to Vibhavati -- Los Angeles 15 July, 1969") → the same talk in the app, whose
    Vanisource page is named by its date ("690715 - Letter to Vibhavati written from Los Angeles")."""
    h = talk.get(fold(s))
    if h: return h
    day = yymmdd(s)
    if not day or day not in by_day: return ''
    c = by_day[day]
    if len(c) == 1: return c[0][1]
    ws = set(re.findall(r'[a-z]{3,}', fold(s.split('--')[0]))) - {'letter', 'lecture', 'on', 'the', 'and', 'conversation', 'walk', 'morning', 'room'}
    best = max(c, key=lambda kh: len(ws & set(re.findall(r'[a-z]{3,}', kh[0]))))
    if ws & set(re.findall(r'[a-z]{3,}', best[0])): return best[1]
    nums = re.findall(r'\d+', s.split('--')[0])               # "Lecture on BG 2.14": its verse, "BG 02.14" on Vanisource
    for k, h in c:
        if nums and all(re.search(r'\b0*' + n + r'\b', k) for n in nums): return h
    return ''


def kind(s):
    if re.match(r'(BG|SB|CC|ISO|Iso|NOI|NOD|KB|TLC|Krsna|Bhag|Sri Isopanisad|Nectar|Easy|Light|Raja|Teachings|Message|Life Comes|Beyond|Elevation|Perfection|Path|Science|On the Way|Matchless|Dharma|Transcendental|Civilization|Rajavidya|Search|Laws|Topmost|Krsna Consciousness)', s): return 0
    if 'Letter' in s: return 3
    if re.search(r'Lecture|Class|Arrival|Initiation|Festival|Speech|Address|Bhajan|Purport to', s): return 1
    return 2

d = json.load(gzip.open(sys.argv[1]))
quotes, members = [], collections.defaultdict(list)
for x in d:
    if not x['s'] or len(x['s']) > 2: continue          # one quote (a page listing many is an overview)
    if any(re.search(r'Overview|Compilation', c) for c in x['c']): continue
    tops = [c for c in x['c'] if topical(c)]
    if not tops: continue
    s = x['s'][0].strip()
    h = where(s)
    q = len(quotes); quotes.append([x['t'].strip(), s, h, kind(s)])
    for c in tops: members[c].append(q)
topics = [(c, ids) for c, ids in members.items() if len(ids) >= 3]
topics.sort(key=lambda t: fold(t[0]))
if OUT.exists():
    for f in OUT.rglob('*.json'): f.unlink()
(OUT / 't').mkdir(parents=True, exist_ok=True); (OUT / 'q').mkdir(parents=True, exist_ok=True)
NS = 256
shards = collections.defaultdict(dict)
index = []
for c, ids in topics:
    k = zlib.crc32(c.encode()) % NS
    ids.sort(key=lambda q: (quotes[q][3], q))
    shards[k][c] = ids
    index.append([c, len(ids), k])
for k, v in shards.items():
    (OUT / f't/{k}.json').write_text(json.dumps(v, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
for n in range(0, len(quotes), 250):
    (OUT / f'q/{n // 250}.json').write_text(json.dumps([q[:3] for q in quotes[n:n + 250]], ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
(OUT / 'topics.json').write_text(json.dumps(index, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(len(quotes), 'quotes,', len(index), 'topics,', sum(1 for q in quotes if q[2]), 'open in the app,', sum(1 for q in quotes if q[3] == 0), 'from books')
