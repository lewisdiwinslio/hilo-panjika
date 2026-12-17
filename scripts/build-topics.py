#!/usr/bin/env python3
"""The purebhakti.com topic pages the calendar links to ("Read hari-kathā"), as lists the app opens itself:
data/study/topics.json, {topic number: [[file, chapter, title] for a talk in the library, or ['', url, title]]}.

    python3 scripts/build-topics.py <pb-src folder>/tags.json      (from the "Fetch purebhakti topics" action)
"""
import glob, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = 'https://www.purebhakti.com'
src = {}
for f in glob.glob(str(ROOT / 'data/study/hk*.json')):
    d = json.load(open(f, encoding='utf-8'))
    for i, c in enumerate(d['chapters']):
        if c.get('src'): src[re.sub(r'^https?://www\.purebhakti\.com', '', c['src'])] = (d['id'], i + 1, c['h'])
out, have, n = {}, 0, 0
for u, arts in json.load(open(sys.argv[1], encoding='utf-8')).items():
    m = re.search(r'/tags/(\d+)', u)
    if not m or not arts: continue
    rows = []
    for a in arts:
        n += 1
        if a['url'] in src: have += 1; f, i, h = src[a['url']]; rows.append([f, i, h])
        else: rows.append(['', BASE + a['url'], a['title']])
    out[m.group(1)] = rows
(ROOT / 'data/study/topics.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(len(out), 'topics,', n, 'talks,', have, 'in the library')
