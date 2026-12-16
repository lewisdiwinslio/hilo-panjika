#!/usr/bin/env python3
"""Fetch the texts of the Gauḍīya Grantha Mandira (grantha.jiva.org, Jiva Institute), used with permission.

Run by the "Fetch Grantha Mandira" action on GitHub's servers:

  python3 scripts/fetch-grantha.py /tmp/gm

It walks the library's categories from its library page, opens each text's entry page, and downloads the file the
entry links to (kept on Google Drive), saving it as gm-<entry number>.<ext>, with list.json describing each one
(title, author, categories, file). One request a second, with a user agent that says who is asking.
"""
import html, json, os, re, sys, time, urllib.parse, urllib.request

SITE = 'https://grantha.jiva.org/index.php'
UA = 'hilo-panjika study app (github.com/lewisdiwinslio/hilo-panjika); used with permission of the Jiva Institute'


def fetch(url, binary=False):
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=90) as r:
                data = r.read(); ctype = r.headers.get('Content-Type', ''); disp = r.headers.get('Content-Disposition', '')
            time.sleep(1)
            return (data, ctype, disp) if binary else data.decode('utf-8', 'replace')
        except Exception as e:
            print('retry', attempt, url, e, flush=True); time.sleep(5 * (attempt + 1))
    return (None, '', '') if binary else ''


def text(h):
    return html.unescape(re.sub(r'<[^>]+>', ' ', h)).strip()


def drive_id(page):
    m = re.search(r'drive\.google\.com/(?:open\?id=|file/d/|uc\?(?:export=download&(?:amp;)?)?id=)([\w-]{20,})', page)
    return m.group(1) if m else None


def download(fid, dest_base):
    url = f'https://drive.usercontent.google.com/download?id={fid}&export=download&confirm=t'
    data, ctype, disp = fetch(url, binary=True)
    if not data or b'<title>Google Drive' in data[:2000]:
        return None
    m = re.search(r"filename\*?=(?:UTF-8'')?\"?([^\";]+)", disp)
    name = urllib.parse.unquote(m.group(1)) if m else ''
    ext = os.path.splitext(name)[1].lower() or {'application/pdf': '.pdf', 'text/plain': '.txt', 'application/zip': '.zip'}.get(ctype.split(';')[0], '.bin')
    with open(dest_base + ext, 'wb') as f: f.write(data)
    return os.path.basename(dest_base + ext), name


def main(dest):
    os.makedirs(dest, exist_ok=True)
    cats, entries, todo = {}, {}, [SITE + '?show=library']
    seen = set()
    while todo:
        url = todo.pop(0)
        if url in seen: continue
        seen.add(url)
        page = fetch(url)
        cname = re.search(r'<title>(.*?)</title>', page, re.S)
        for c in sorted(set(re.findall(r'show=category&(?:amp;)?c_no=(\d+)', page)), key=int):
            u = f'{SITE}?show=category&c_no={c}'
            if u not in seen: todo.append(u)
        cno = re.search(r'c_no=(\d+)', url)
        for m in re.finditer(r'<a[^>]+show=entry&(?:amp;)?e_no=(\d+)[^>]*>(.*?)</a>', page, re.S):
            e = entries.setdefault(m.group(1), {'e': int(m.group(1)), 'title': text(m.group(2)), 'cats': []})
            if cno and cno.group(1) not in e['cats']: e['cats'].append(cno.group(1))
        if cno and cname: cats[cno.group(1)] = text(cname.group(1))
        print(f'{url}: {len(entries)} entries so far', flush=True)
    print(len(entries), 'entries in', len(cats), 'categories', flush=True)
    for e in sorted(entries.values(), key=lambda x: x['e']):
        page = fetch(f"{SITE}?show=entry&e_no={e['e']}")
        a = re.search(r'author=%22([^%"]+)%22', page) or re.search(r'author=([^&"]+)', page)
        e['author'] = urllib.parse.unquote_plus(a.group(1)) if a else ''
        desc = re.search(r'<div[^>]*class="[^"]*(?:entry|desc)[^"]*"[^>]*>(.*?)</div>', page, re.S)
        e['desc'] = text(desc.group(1))[:500] if desc else ''
        fid = drive_id(page)
        if fid:
            got = download(fid, os.path.join(dest, f"gm-{e['e']}"))
            if got: e['file'], e['name'] = got
        print(e['e'], e['title'][:60], e.get('file'), flush=True)
    with open(os.path.join(dest, 'list.json'), 'w', encoding='utf-8') as f:
        json.dump({'categories': cats, 'entries': sorted(entries.values(), key=lambda x: x['e'])}, f, ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'gm')
