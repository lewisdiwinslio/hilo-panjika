#!/usr/bin/env python3
"""Vaniquotes (vaniquotes.org, part of Vanipedia; used with permission): Śrīla Prabhupāda's words gathered by topic.
Each page collects quotes on one subject ("Surrender to Krsna") and sits in topic categories; each quote names its
source (a verse of his books, a lecture, a conversation). For searching by topic in the app.

Run by the "Fetch Vaniquotes" action:   python3 scripts/fetch-vaniquotes.py /tmp/vq/vaniquotes.json

Writes [{t: page title, c: [categories], s: [sources it quotes, as Vanisource page names]}]. One request a second.
"""
import json, re, sys, time, urllib.parse, urllib.request

API = 'https://vaniquotes.org/w/api.php'
UA = 'hilo-panjika study app (github.com/lewisdiwinslio/hilo-panjika); used with permission of Vanipedia'


def get(params):
    params = {**params, 'format': 'json', 'formatversion': '2', 'maxlag': '5'}
    url = API + '?' + urllib.parse.urlencode(params)
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=90) as r: d = json.load(r)
            if 'error' in d and d['error'].get('code') == 'maxlag': time.sleep(5); continue
            time.sleep(1)
            return d
        except Exception as e:
            print('retry', attempt, e, flush=True); time.sleep(5 * (attempt + 1))
    print('gave up', url, flush=True); return {}


SRC = re.compile(r'\[\[\s*Vanisource:([^\]|#]+)')


def main(dest):
    out, cont, n = [], {}, 0
    while True:
        d = get({'action': 'query', 'generator': 'allpages', 'gapnamespace': '0', 'gaplimit': '50', 'gapfilterredir': 'nonredirects',
                 'prop': 'revisions|categories', 'rvprop': 'content', 'rvslots': 'main', 'cllimit': 'max', 'clshow': '!hidden', **cont})
        for p in (d.get('query') or {}).get('pages', []):
            w = ((p.get('revisions') or [{}])[0].get('slots') or {}).get('main', {}).get('content', '')
            src = list(dict.fromkeys(s.strip() for s in SRC.findall(w)))
            cats = [c['title'].split(':', 1)[1] for c in p.get('categories', [])]
            if src: out.append({'t': p['title'], 'c': cats, 's': src})
        n += 1
        if n % 20 == 0:
            print(n * 50, 'pages read,', len(out), 'kept', flush=True)
            json.dump(out, open(dest, 'w', encoding='utf-8'), ensure_ascii=False)
        if 'continue' not in d: break
        cont = d['continue']
    json.dump(out, open(dest, 'w', encoding='utf-8'), ensure_ascii=False)
    print(len(out), 'topic pages', flush=True)


if __name__ == '__main__':
    main(sys.argv[1])
