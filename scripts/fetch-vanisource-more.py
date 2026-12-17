#!/usr/bin/env python3
"""Śrīla Prabhupāda's conversations, morning walks, interviews and letters from Vanisource (vanisource.org, part of
Vanipedia; transcripts used with permission). For reading and for searching by topic with Vaniquotes.

Run by the "Fetch Vanisource conversations and letters" action:   python3 scripts/fetch-vanisource-more.py /tmp/vm

Lists every page of the wiki, keeps those titled as a dated conversation or letter ("760101 - Morning Walk -
Nellore", "690101 - Letter to Hamsaduta written from Los Angeles"), and saves their wikitext:
conversations.json and letters.json, [{t, w}]. One request a second.
"""
import json, os, re, sys, time, urllib.parse, urllib.request
import importlib.util
spec = importlib.util.spec_from_file_location('fv', os.path.join(os.path.dirname(__file__), 'fetch-vanisource.py'))
fv = importlib.util.module_from_spec(spec); spec.loader.exec_module(fv)
get = fv.get

DATED = re.compile(r'^\d{6}[A-Z]?\s*-\s*(.*)$')


def main(dest):
    os.makedirs(dest, exist_ok=True)
    titles, cont = [], {}
    while True:
        d = get({'action': 'query', 'list': 'allpages', 'apnamespace': '0', 'aplimit': '500', 'apfilterredir': 'nonredirects', **cont})
        for p in d['query']['allpages']:
            m = DATED.match(p['title'])
            if m and not re.match(r'(?i)lecture', m.group(1)): titles.append(p['title'])
        if 'continue' not in d: break
        cont = d['continue']
    letters = [t for t in titles if re.search(r'(?i)-\s*letter to', t)]
    convs = [t for t in titles if t not in set(letters)]
    print(len(convs), 'conversations and talks,', len(letters), 'letters', flush=True)
    for name, ts in (('conversations', convs), ('letters', letters)):
        out = []
        for i in range(0, len(ts), 50):
            d = get({'action': 'query', 'titles': '|'.join(ts[i:i + 50]), 'prop': 'revisions', 'rvprop': 'content', 'rvslots': 'main'})
            for p in d['query'].get('pages', []):
                w = ((p.get('revisions') or [{}])[0].get('slots') or {}).get('main', {}).get('content', '')
                if w: out.append({'t': p['title'], 'w': w})
            if i % 1000 == 0: print(name, i, len(ts), flush=True)
        json.dump(out, open(os.path.join(dest, name + '.json'), 'w', encoding='utf-8'), ensure_ascii=False)
        print(name, len(out), flush=True)


if __name__ == '__main__':
    main(sys.argv[1])
