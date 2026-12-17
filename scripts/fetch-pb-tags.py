#!/usr/bin/env python3
"""The purebhakti.com topic pages the calendar links to ("Read hari-kathā" on a festival, a tithi's hari-kathā):
which articles each lists, and the text of those articles, so the app can open them itself.

Run by the "Fetch purebhakti topics" action:   python3 scripts/fetch-pb-tags.py data/hilo.json <pb folder>

<pb folder> holds discourses.json from the pb-src branch (those articles aren't fetched again). Writes tags.json
({topic url: [{url, title}]}), articles.json (the other articles, as in discourses.json) and two sample pages.
One request a second.
"""
import html, json, os, re, sys, time, importlib.util

spec = importlib.util.spec_from_file_location('fp', os.path.join(os.path.dirname(__file__), 'fetch-purebhakti.py'))
fp = importlib.util.module_from_spec(spec); spec.loader.exec_module(fp)
fetch, BASE = fp.fetch, fp.BASE

SKIP = re.compile(r'^/(tags|component|index\.php|images|media|templates|search|login|resources/vaisnava-calendar|calendar-information)\b|\.(pdf|jpg|png|mp3)$|#', re.I)


def topic(url, dest, n):
    """The articles a topic page lists, page after page."""
    out, seen, start = [], set(), 0
    while True:
        page = fetch(url + ('&' if '?' in url else '?') + f'limit=50&start={start}')
        if n < 2:
            with open(os.path.join(dest, f'tag-sample-{n + 1}.html'), 'w', encoding='utf-8') as f: f.write(page)
        main = re.search(r'<main.*?</main>', page, re.S)
        main = main.group(0) if main else page
        new = 0
        for href, title in re.findall(r'<a[^>]+href="(/[^"]+)"[^>]*>(.*?)</a>', main, re.S):
            href = html.unescape(href).split('?')[0]
            t = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', html.unescape(title))).strip()
            if SKIP.search(href) or href.count('/') < 2 or not t or href in seen: continue
            seen.add(href); out.append({'url': href, 'title': t}); new += 1
        if not new or start > 1000: break
        start += 50
    return out


def main(cal, dest):
    days = json.load(open(cal, encoding='utf-8'))
    days = days['days'] if isinstance(days, dict) else days
    urls = sorted({x for d in days for x in [d.get('h')] + [e.get('u') for e in d.get('e', [])] if x and 'purebhakti' in x})
    # every topic on the site, with its name, for searching by topic: the tag list, page after page
    names, start = {}, 0
    while start < 5000:
        page = fetch(f'{BASE}/tags?limit=100&start={start}')
        if start == 0:
            with open(os.path.join(dest, 'tags-index-sample.html'), 'w', encoding='utf-8') as f: f.write(page)
        found = {html.unescape(h).split('?')[0]: re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', html.unescape(t))).strip()
                 for h, t in re.findall(r'<a[^>]+href="(/tags/\d+[^"]*)"[^>]*>(.*?)</a>', page, re.S)}
        new = {k: v for k, v in found.items() if k not in names and v}
        if not new: break
        names.update(new); start += 100
    print(len(names), 'topics on the site', flush=True)
    json.dump(names, open(os.path.join(dest, 'tag-names.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    urls = sorted(set(urls) | {BASE + k for k in names})
    have = set()
    try: have = {d['url'] for d in json.load(open(os.path.join(dest, 'discourses.json'), encoding='utf-8'))}
    except Exception as e: print('no discourses.json', e)
    tags, want = {}, {}
    for i, u in enumerate(urls):
        tags[u] = topic(u, dest, i)
        for a in tags[u]: want.setdefault(a['url'], a['title'])
        print(i + 1, len(urls), u, len(tags[u]), flush=True)
    json.dump(tags, open(os.path.join(dest, 'tags.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    arts = []
    for j, (u, t) in enumerate(sorted(want.items())):
        if u in have: continue
        x = fp.article(u)
        if x and x.get('html'):
            x['url'] = u; arts.append(x)
        print('article', j, len(want), u, len((x or {}).get('html', '')), flush=True)
    json.dump(arts, open(os.path.join(dest, 'articles.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print(len(urls), 'topics,', len(want), 'articles listed,', len(arts), 'fetched')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
