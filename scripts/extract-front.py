"""Front pages of Śrī Gauḍīya Gīti-guccha: Introduction (with the pronunciation guide) and
How to Perform Kīrtana — Words from Our Ācāryas. Adds "front" to songs.json.
Paragraphs start with an indent or a gap; headings are Calibri-Bold 12 / Aver-Bold 14;
attributions under a quote are Calibri 9 (italic for titles)."""
import json, re, sys
import pymupdf as fitz

PDF = sys.argv[1] if len(sys.argv) > 1 else "ggg.pdf"
OUT = sys.argv[2] if len(sys.argv) > 2 else "songs.json"
doc = fitz.open(PDF)

def spans_of(pno):
    out = []
    for b in doc[pno - 1].get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            sp = [s for s in l["spans"] if s["text"].strip()]
            if sp:
                out.append(dict(y=sp[0]["origin"][1], x=sp[0]["bbox"][0], f=sp[0]["font"], z=round(sp[0]["size"], 1), spans=sp))
    out.sort(key=lambda l: (round(l["y"]), l["x"]))
    return out

def text(sp):
    t = ""
    for s in sp:
        x = s["text"]
        if "Italic" in s["font"]:
            lead, core, tail = re.match(r"(\s*)(.*?)(\s*)$", x).groups()
            x = f"{lead}<i>{core}</i>{tail}" if core else x
        t += x
    return re.sub(r"</i>(\s*)<i>", r"\1", t)

def section(title, pages):
    global base
    blocks, cur, last_y, cite = [], None, None, None
    dropcap = ""
    for p in pages:
        L = spans_of(p)
        body = [round(l["x"]) for l in L if l["f"].startswith("Aver") and 9.5 <= l["z"] <= 10.5]
        base = min(set(body), key=lambda v: (-body.count(v), v)) if body else 43   # the page's usual left margin
        dc = next((l for l in L if l["f"].startswith("AmbrosiaMF")), None)
        for l in L:
            if dc is not None and l["f"].startswith("Aver") and l["x"] > base + 8 and abs(l["y"] - dc["y"]) < 30:
                l["x"] = base                      # lines beside the drop cap are not indented paragraphs
        first_body = True
        for l in L:
            f, z, y, x = l["f"], l["z"], l["y"], l["x"]
            t = text(l["spans"]).strip()
            if y < 36 or y > 440 and re.fullmatch(r"[\divxl]+", t) or f.startswith(("NouveauFLF", "Medusa")):
                continue
            if f.startswith("AmbrosiaMF"):
                continue
            if t.startswith("***"):
                blocks.append(dict(sep=True)); cur = None; continue
            if (f == "Calibri-Bold" and z >= 11.5) or (f == "Aver-Bold" and z >= 13):
                blocks.append(dict(h=t)); cur = None; continue
            if f.startswith("Calibri") and 8.5 <= z <= 9.5:
                if cite is not None and blocks and "cite" in blocks[-1] and y - last_y < 16:
                    blocks[-1]["cite"] += " " + t
                else:
                    blocks.append(dict(cite=t)); cite = True
                cur = None; last_y = y; continue
            if f.startswith("Aver") and 9.5 <= z <= 10.5:
                if dc is not None and first_body:
                    t = re.sub(r"^(<i>)?", lambda m: (m.group(1) or "") + dc["spans"][0]["text"].strip(), t, count=1)
                first_body = False
                new_para = cur is None or x - base > 8 or (last_y is not None and y - last_y > 15)
                if new_para:
                    cur = dict(p=t); blocks.append(cur)
                else:
                    joiner = "" if re.sub(r"</i>$", "", cur["p"]).endswith(("-", "—")) else " "
                    cur["p"] = (cur["p"] + joiner + t).replace("</i> <i>", " ")
                last_y = y; cite = None
                continue
        # left margin alternates between odd and even pages
    return dict(title=title, blocks=blocks)

# body left margin: even pages 35, odd pages 43; an indented first line marks a paragraph
base = 0
def run(title, pages):
    global base
    res = dict(title=title, blocks=[])
    for p in pages:
        part = section(title, [p])
        # continue a paragraph that runs over the page break
        if res["blocks"] and part["blocks"] and "p" in part["blocks"][0] and "p" in res["blocks"][-1] and not res["blocks"][-1]["p"].rstrip().endswith((".", "”", "!", "?", ":")):
            res["blocks"][-1]["p"] += " " + part["blocks"].pop(0)["p"]
        res["blocks"] += part["blocks"]
    return res

front = [run("Introduction", range(21, 27)), run("How to Perform Kīrtana — Words from Our Ācāryas", range(27, 30))]
for s in front:
    for b in s["blocks"]:
        for k in ("p", "cite", "h"):
            if k in b:
                b[k] = re.sub(r"\s+", " ", b[k].replace("\u00ad ", "").replace("\u00ad", "")).strip()
                b[k] = re.sub(r"(?<=[a-z])1(?=\s)", "", b[k])   # footnote marker
for s in front:
    out = []
    for b in s["blocks"]:
        if "p" in b:
            b["p"] = b["p"].replace("</i><i>", "")
        # short closing lines (a sign-off) stay together as one block of lines
        if "p" in b and len(b["p"]) < 55 and not b["p"].endswith((".", "”")) and out and ("sign" in out[-1] or ("p" in out[-1] and len(out[-1]["p"]) < 55)):
            prev = out.pop()
            out.append(dict(sign=prev.get("sign", [prev.get("p")]) + [b["p"]]))
            continue
        out.append(b)
    s["blocks"] = out
d = json.load(open(OUT))
d["front"] = front
json.dump(d, open(OUT, "w"), ensure_ascii=False, separators=(",", ":"))
for s in front:
    print(s["title"], len(s["blocks"]), "blocks")
    for b in s["blocks"][:40]:
        k = next(iter(b)); print("  ", k, str(b[k])[:110])
