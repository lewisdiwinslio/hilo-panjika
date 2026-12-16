#!/usr/bin/env python3
"""Fetch Śrīla Prabhupāda's lectures from Vanisource (vanisource.org, part of Vanipedia), used with permission.

Run by the "Fetch Vanisource" action (GitHub's servers can reach the site); it writes one JSON file:

  python3 scripts/fetch-vanisource.py /tmp/vani/vanisource-lectures.json

It walks the lecture categories through the wiki's API (MediaWiki, /w/api.php), keeps every page whose title is a
lecture ("750127 - Lecture BG 16.07 - Tokyo"), and saves each one's wikitext. scripts/build-lectures.py turns them
into the app's lecture files. One request a second, with a user agent that says who is asking.
"""
import json, re, sys, time, urllib.parse, urllib.request

API = 'https://vanisource.org/w/api.php'
UA = 'hilo-panjika study app (github.com/lewisdiwinslio/hilo-panjika); used with permission of Vanipedia'
ROOTS = ['Category:Lectures - by Type', 'Category:Lectures - Vanisource', 'Category:Lectures - Bhagavad-gita As It Is',
         'Category:Lectures - Srimad-Bhagavatam', 'Category:Lectures - Sri Caitanya-caritamrta', 'Category:Lectures - Nectar of Devotion',
         'Category:Lectures - Sri Isopanisad', 'Category:Lectures - Nectar of Instruction']
LECTURE = re.compile(r'^\d{6}[A-Z]?\s*-\s*Lecture', re.I)


def get(params):
    params = {**params, 'format': 'json', 'formatversion': '2', 'maxlag': '5'}
    url = API + '?' + urllib.parse.urlencode(params)
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                d = json.load(r)
            if 'error' in d and d['error'].get('code') == 'maxlag': time.sleep(5); continue
            time.sleep(1)
            return d
        except Exception as e:
            print('retry', attempt, e, flush=True); time.sleep(5 * (attempt + 1))
    raise SystemExit('the API did not answer: ' + url)


def members(cat):
    out, cont = [], {}
    while True:
        d = get({'action': 'query', 'list': 'categorymembers', 'cmtitle': cat, 'cmlimit': '500', 'cmtype': 'page|subcat', **cont})
        out += d['query']['categorymembers']
        if 'continue' not in d: return out
        cont = d['continue']


def main(dest):
    seen_cat, pages, todo = set(), set(), [(c, 0) for c in ROOTS]
    while todo:
        cat, depth = todo.pop()
        if cat in seen_cat or depth > 4: continue
        seen_cat.add(cat)
        try: ms = members(cat)
        except SystemExit as e: print(e); continue
        for m in ms:
            if m['ns'] == 14 and 'ecture' in m['title']: todo.append((m['title'], depth + 1))
            elif m['ns'] == 0 and LECTURE.match(m['title']): pages.add(m['title'])
        print(f'{cat}: {len(ms)} members; {len(pages)} lectures so far', flush=True)
    titles = sorted(pages)
    print(len(titles), 'lectures', flush=True)
    out = []
    for i in range(0, len(titles), 50):
        d = get({'action': 'query', 'prop': 'revisions', 'rvprop': 'content', 'rvslots': 'main', 'titles': '|'.join(titles[i:i + 50])})
        for p in d['query']['pages']:
            if p.get('missing') or not p.get('revisions'): continue
            out.append({'t': p['title'], 'w': p['revisions'][0]['slots']['main']['content']})
        print(f'{len(out)} of {len(titles)} fetched', flush=True)
    with open(dest, 'w', encoding='utf-8') as f: json.dump(out, f, ensure_ascii=False)
    print('wrote', dest, len(out), 'lectures')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'vanisource-lectures.json')
