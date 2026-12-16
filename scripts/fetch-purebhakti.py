#!/usr/bin/env python3
"""Fetch hari-kathā from purebhakti.com (Gauḍīya Vedānta Publications), used with permission: Śrīla Bhaktivedānta
Nārāyaṇa Gosvāmī Mahārāja's discourses (Teachers › Bhakti Discourses, by year) and the issues of Rays of the
Harmonist (Resources › eBooks & Magazines).

Run by the "Fetch purebhakti" action on GitHub's servers:

  python3 scripts/fetch-purebhakti.py /tmp/pb

Writes discourses.json ([{url, title, year, date, html}]) and rays-*.pdf with rays.json. One request a second.
"""
import html, json, os, re, sys, time, urllib.request

BASE = 'https://www.purebhakti.com'
UA = 'hilo-panjika study app (github.com/lewisdiwinslio/hilo-panjika); used with permission of Gaudiya Vedanta Publications'   # headers are ASCII


def fetch(url, binary=False):
    for attempt in range(4):
        try:
            req = urllib.request.Request(url if url.startswith('http') else BASE + url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=90) as r: data = r.read()
            time.sleep(1)
            return data if binary else data.decode('utf-8', 'replace')
        except Exception as e:
            print('retry', attempt, url, e, flush=True); time.sleep(5 * (attempt + 1))
    return b'' if binary else ''


def links(page, pattern):
    return list(dict.fromkeys(html.unescape(m) for m in re.findall(r'href="(' + pattern + r')"', page)))


samples, DEST = 0, '.'


def article(url):
    page = fetch(url)
    t = re.search(r'<h[12][^>]*itemprop="headline"[^>]*>(.*?)</h[12]>', page, re.S) or re.search(r'<title>(.*?)</title>', page, re.S)
    body = re.search(r'<div[^>]*itemprop="articleBody"[^>]*>(.*?)</div>\s*(?:<ul class="pager|<div class="(?:tags|pager|article-info)|</article>|<dl)', page, re.S) \
        or re.search(r'<div[^>]*itemprop="articleBody"[^>]*>(.*)', page, re.S)
    if not body:                                          # Joomla 4: <div class="com-content-article__body">, or the whole item page
        body = re.search(r'<div[^>]*class="[^"]*(?:com-content-article__body|article-body|item-content)[^"]*"[^>]*>(.*?)(?:<ul class="pager|<nav class="pagenavigation|<div class="(?:tags|pager)|</article>)', page, re.S) \
            or re.search(r'<div[^>]*class="[^"]*item-page[^"]*"[^>]*>(.*?)(?:<ul class="pager|<nav class="pagenavigation|</main>|<footer)', page, re.S)
    global samples
    if samples < 3:                                       # a few pages as they come, to check the reading of them
        samples += 1
        with open(os.path.join(DEST, f'sample-{samples}.html'), 'w', encoding='utf-8') as f: f.write(page)
    d = re.search(r'<time[^>]*datetime="([^"]+)"', page)
    return {'url': url, 'title': html.unescape(re.sub(r'<[^>]+>', '', t.group(1))).strip() if t else '',
            'date': d.group(1) if d else '', 'html': body.group(1) if body else ''}


def main(dest):
    global DEST
    DEST = dest
    os.makedirs(dest, exist_ok=True)
    # the discourses: each year's category, every page of it
    top = fetch('/teachers/bhakti-discourses')
    years = links(top, r'/teachers/bhakti-discourses/\d+-discourses-[\w-]+')
    arts = []
    for y in years:
        seen_pages, todo = set(), [y + '?limit=0', y]
        while todo:
            u = todo.pop(0)
            if u in seen_pages: continue
            seen_pages.add(u)
            page = fetch(u)
            for a in links(page, re.escape(y) + r'/\d+-[\w-]+'):
                if a not in arts: arts.append(a)
            for p in links(page, re.escape(y) + r'\?(?:limit=\d+&(?:amp;)?)?start=\d+'): todo.append(p)
        print(y, len(arts), 'articles so far', flush=True)
    out = []
    for a in arts:
        x = article(a); x['year'] = re.search(r'discourses-([\w-]+)/', a).group(1); out.append(x)
        print(len(out), len(x['html']), x['title'][:70], flush=True)
    with open(os.path.join(dest, 'discourses.json'), 'w', encoding='utf-8') as f: json.dump(out, f, ensure_ascii=False)
    # Rays of the Harmonist: the issues' files
    rays = []
    for folder in ['/resources/ebooks-magazines/harmonist-magazine', '/resources/harmonist-monthly']:
        page = fetch(folder + '?limit=0')
        for a in links(page, re.escape(folder) + r'/[\w-]+/file|/resources/ebooks-magazines/harmonist-magazine/[\w-]+/file'):
            if any(r['url'] == a for r in rays): continue
            data = fetch(a, binary=True)
            if not data.startswith(b'%PDF'): continue
            name = f'rays-{len(rays) + 1:02d}.pdf'
            with open(os.path.join(dest, name), 'wb') as f: f.write(data)
            rays.append({'url': a, 'file': name, 'slug': a.split('/')[-2]})
            print('rays', name, a, flush=True)
    with open(os.path.join(dest, 'rays.json'), 'w', encoding='utf-8') as f: json.dump(rays, f, ensure_ascii=False, indent=1)
    print(len(out), 'discourses,', len(rays), 'issues of Rays of the Harmonist')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'pb')
