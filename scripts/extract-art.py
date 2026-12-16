#!/usr/bin/env python3
"""The book's line drawings and its photographs of the guru-varga, for the songbook.

usage: extract-art.py BOOK.pdf songs.json IMAGES_DIR

Line drawings are saved as transparent PNGs (the lines only), so the app can print them in each look's ink colour.
Each goes with the song it sits beside in the book, before the verse that follows it on the page (or at the end of
the song when it closes the page). The photographs (book pages before Jaya-dhvani) become the reading
"Our guru-varga". Credits are as printed on the book's copyright page; the artists gave permission for this app.
"""
import io, json, re, sys, unicodedata
import pymupdf
from PIL import Image, ImageChops, ImageOps

pdf, songs_path, out_dir = sys.argv[1:4]
doc = pymupdf.open(pdf)
book = json.load(open(songs_path))
S = book['songs']
OFF = 40   # PDF page = book page + 40

# from the copyright page: "Line Drawings in this book are copyright of each respective artist and are used with permission"
ARTISTS = {
    'Syāmarānī dāsī': [104, 107, 109, 111, 125, 243, 354, 356, 377],
    'Rādhā-mohāna dāsa and Mañjarī dāsī': [48, 52, 54, 56, 62, 385],
    'Anāndinī dāsī': [58, 70, 93, 96, 132, 373, 378],
}
def artist(page):
    # the copyright page counts some pages one off; take the nearest credited page
    best = min(((abs(p - page), a) for a, ps in ARTISTS.items() for p in ps))
    return best[1] if best[0] <= 2 else ''

def norm(s):
    s = unicodedata.normalize('NFD', s)
    return re.sub(r'[^a-z]', '', ''.join(c for c in s if not unicodedata.combining(c)).lower())

def block_text(b):
    t = ' '.join(b.get('v') or []) + ' ' + (b.get('tr') or '') + ' ' + (b.get('h') or '') + ' ' + ' '.join(b.get('pre') or [])
    return norm(re.sub(r'<[^>]+>', '', t))

def image_on(page):
    """The page's largest picture: its rectangle and a PIL image (with its soft mask applied as alpha)."""
    best = None
    for im in page.get_images(full=True):
        xref, smask = im[0], im[1]
        for r in page.get_image_rects(xref):
            if r.width > 40 and (not best or r.width * r.height > best[0].width * best[0].height):
                best = (r, xref, smask)
    if not best: return None, None
    r, xref, smask = best
    pix = pymupdf.Pixmap(doc, xref)
    try:
        img = Image.open(io.BytesIO(pix.tobytes('png')))
    except Exception:
        # some photographs are stored in a form PNG can't take directly: render that part of the page at the image's own size
        z = pix.width / r.width
        img = Image.open(io.BytesIO(page.get_pixmap(matrix=pymupdf.Matrix(z, z), clip=r).tobytes('png')))
        return r, img
    if smask:
        m = Image.open(io.BytesIO(pymupdf.Pixmap(doc, smask).tobytes('png'))).convert('L').resize(img.size)
        img = img.convert('RGBA'); img.putalpha(m)
    return r, img

def place(page, rect):
    """(song id, block index to put the drawing before) for a drawing on this PDF page."""
    bp = page.number + 1 - OFF
    blocks = sorted([b for b in page.get_text('blocks') if len(norm(b[4])) > 12], key=lambda b: b[1])
    cands = [i for i, s in enumerate(S) if s['page'] <= bp][-3:] + [i for i, s in enumerate(S) if s['page'] == bp + 1][:1]
    def find(txt):
        t = norm(txt)[:40]
        if len(t) <= 12: return None
        for i in cands:
            for k, b in enumerate(S[i]['blocks']):
                if t in block_text(b): return i, k
            if t[:25] in norm(S[i]['title'] + ' ' + ' '.join(S[i]['by'])): return i, 0
        return None
    for b in [b for b in blocks if b[1] >= rect.y1 - 3][:4]:          # the text just below the drawing
        h = find(b[4])
        if h: return h
    for b in reversed([b for b in blocks if b[3] <= rect.y0 + 3][-4:]):  # else the text just above it
        h = find(b[4])
        if h: return h[0], h[1] + 1
    return None

for s in S: s.pop('art', None)
n = 0
for page in doc:
    bp = page.number + 1 - OFF
    if bp < 40 or bp > 420: continue   # songs only (the appendix's small emblem is left out)
    rect, img = image_on(page)
    if not img: continue
    hit = place(page, rect)
    if not hit:
        print('no song found for the drawing on book page', bp, file=sys.stderr); continue
    sid, at = hit
    # lines only: dark = opaque, paper = transparent
    g = ImageOps.grayscale(img.convert('RGB')) if img.mode != 'L' else img
    alpha = ImageOps.invert(g)
    if img.mode == 'RGBA': alpha = ImageChops.darker(alpha, img.split()[3])
    line = Image.new('LA', g.size, 0); line.putalpha(alpha)
    name = f'p{bp:03d}.png'
    line.save(f'{out_dir}/{name}', optimize=True)
    S[sid].setdefault('art', []).append({'f': name, 'w': g.size[0], 'h': g.size[1], 'at': at, 'by': artist(bp), 'page': bp})
    n += 1

# the guru-varga photographs, in the book's order (PDF pages 31-38; their captions are in an old font that doesn't extract)
PHOTOS_AT = {
    31: 'nitya-līlā-praviṣṭa oṁ viṣṇupāda Śrī Śrīmad Bhaktivedānta Nārāyaṇa Gosvāmī Mahārāja',
    32: 'nitya-līlā-praviṣṭa oṁ viṣṇupāda Śrī Śrīmad Bhaktivedānta Vāmana Gosvāmī Mahārāja',
    33: 'nitya-līlā-praviṣṭa oṁ viṣṇupāda Śrī Śrīmad Bhaktivedānta Svāmī Gosvāmī Mahārāja',
    34: 'nitya-līlā-praviṣṭa oṁ viṣṇupāda Śrī Śrīmad Bhakti Prajñāna Keśava Gosvāmī Mahārāja',
    35: 'jagad-guru nitya-līlā-praviṣṭa oṁ viṣṇupāda Śrī Śrīmad Bhaktisiddhānta Sarasvatī Prabhupāda',
    36: 'nitya-līlā-praviṣṭa oṁ viṣṇupāda Śrīla Gaura-kiśora dāsa Bābājī Mahārāja',
    37: 'nitya-līlā-praviṣṭa oṁ viṣṇupāda Śrīla Saccidānanda Bhaktivinoda Ṭhākura',
    38: 'Śrīla Narottama dāsa Ṭhākura',
}
PHOTOS = []
for pno, cap in PHOTOS_AT.items():
    page = doc[pno - 1]
    rect, img = image_on(page)
    credit = next((' '.join(b[4].split()) for b in page.get_text('blocks') if b[4].strip().startswith('©')), '')
    fn = f'photo-{pno:02d}.jpg'
    bg = Image.new('RGB', img.size, 'white')
    bg.paste(img.convert('RGB'), mask=img.split()[3] if img.mode == 'RGBA' else None)
    bg = bg.convert('L')   # the photographs are black and white
    bg.save(f'{out_dir}/{fn}', quality=82, optimize=True, progressive=True)
    cap = re.sub(r'^.*viṣṇupāda ', '', cap)   # the photograph's own frame already carries the honorifics
    PHOTOS.append({'img': fn, 'pw': img.size[0], 'ph': img.size[1], 'cap': cap, 'credit': credit})

book['front'] = [f for f in book['front'] if f.get('title') != 'Our guru-varga']
book['front'].append({
    'title': 'Our guru-varga', 'where': 'From the front of the book',
    'blocks': [{'p': 'The book opens with these photographs of our guru-varga, the line of spiritual masters.'}] + PHOTOS,
})
json.dump(book, open(songs_path, 'w'), ensure_ascii=False, separators=(',', ':'))
print(f'{n} drawings, {len(PHOTOS)} photographs', file=sys.stderr)
