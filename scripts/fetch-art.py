"""Download the paintings listed in scripts/art.json from the Cleveland Museum of Art's
open-access image server, trim each to its painted area and save a phone-sized copy in images/art/.
Run by .github/workflows/fetch-art.yml (the museum's server is reachable from GitHub)."""
import io, json, sys, urllib.request
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent.parent
cfg = json.loads((root / 'scripts' / 'art.json').read_text())
out = root / 'images' / 'art'
out.mkdir(parents=True, exist_ok=True)
MAX = 1400
for p in cfg['paintings']:
    pid = p['id']
    if (out / f'{pid}.jpg').exists() and not p.get('refetch'):
        continue
    url = p.get('url') or f'https://openaccess-cdn.clevelandart.org/{pid}/{pid}_print.jpg'
    req = urllib.request.Request(url, headers={'User-Agent': 'hilo-panjika (github.com/lewisdiwinslio/hilo-panjika)'})
    data = urllib.request.urlopen(req, timeout=120).read()
    im = Image.open(io.BytesIO(data)).convert('RGB')
    w, h = im.size
    l, t, r, b = p['crop']
    im = im.crop((round(l * w), round(t * h), round(r * w), round(b * h)))
    im.thumbnail((MAX, MAX), Image.LANCZOS)
    dest = out / f'{pid}.jpg'
    im.save(dest, 'JPEG', quality=80, optimize=True, progressive=True)
    print(pid, im.size, dest.stat().st_size // 1024, 'KB')
