"""Extract the songs of Śrī Gauḍīya Gīti-guccha (7th ed., 2016 PDF) into songs.json.

Roles come from the book's fonts:
  Aver-Bold 12            song title (Aver-Bold 10 right after it: subtitle)
  Calibri-Bold 8 / 7      author line(s) under the title; elsewhere small headings
  Calibri-Bold >= 9.5     verse text (original language, roman)
  Calibri-Bold 8.8 "(n)"  verse number
  Aver / Aver-Italic 9.3-10.1  English translation (italic = <i>)
  Aver < 9.3              notes and instructions
  Calibri-Bold(-Italic) 8.4-8.6  source reference of a verse
Running headers (top), page numbers (bottom) and side tabs (right edge) are skipped.
The Contents pages give each song's part and section.
"""
import json, re, sys, unicodedata, difflib
import pymupdf as fitz

PDF = sys.argv[1] if len(sys.argv) > 1 else "ggg.pdf"
OFFSET = 40          # book page n is pdf page n + OFFSET
FIRST, LAST = 39, 460  # pdf pages that hold songs (Jaya-dhvani .. last song)

doc = fitz.open(PDF)
PARTS = {"Sr- Guru": "Śrī Guru", "Vais.n.avas": "Vaiṣṇavas"}

def fix_part(s):
    s = re.sub(r"\s+", " ", s.replace("", "").replace("�", "")).strip()
    s = s.replace("Sr-", "Śrī").replace("Sr -", "Śrī").replace("Sr ", "Śrī ")
    s = s.replace(".n.", "ṇ").replace("s.n", "ṣṇ").replace(".s", "ṣ").replace(".t", "ṭ").replace(".d", "ḍ").replace(".r", "ṛ").replace(".h", "ḥ").replace(".m", "ṁ")
    s = s.replace("-a", "ā").replace("-i", "ī").replace("-u", "ū").replace("a-", "ā").replace("i-", "ī").replace("u-", "ū").replace("�-", "ī")
    return s

def lines_of(pno):
    """Spans grouped into visual lines, top to bottom, each line's spans left to right."""
    spans = []
    for b in doc[pno].get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            if abs(l["dir"][0]) < 0.5:
                continue                   # side tab (vertical text)
            for s in l["spans"]:
                if s["text"].strip() == "":
                    continue
                spans.append(dict(t=s["text"], f=s["font"], z=round(s["size"], 1), c=s["color"],
                                  x0=s["bbox"][0], x1=s["bbox"][2], y=s["bbox"][1], base=s["origin"][1]))
    spans.sort(key=lambda s: (round(s["base"]), s["x0"]))
    out = []
    for s in spans:
        if out and abs(out[-1][-1]["base"] - s["base"]) < 2.6 and not (s["z"] == 8.8 and re.fullmatch(r"\(\d+\)", s["t"].strip()) and False):
            out[-1].append(s)
        else:
            out.append([s])
    for l in out:
        l.sort(key=lambda s: s["x0"])
    return [l for l in out if l]

GREY = 0x797a7d
def join(spans, italic=False):
    txt = ""
    prev = None
    for s in spans:
        t = s["t"].replace("\u00a0", " ")      # the book often sets a no-break space next to italics
        if s.get("c") == GREY and t.strip() == "a":
            txt = txt.rstrip(" ") if prev is not None and s["x0"] - prev["x1"] < 3.5 else txt
            txt += "_a" + (" " if t.endswith(" ") else "")
            prev = s
            continue
        if italic and "Italic" in s["f"]:
            t = "<i>" + t.strip() + "</i>" + (" " if t.endswith(" ") else "")
            if s["t"].replace("\u00a0", " ").startswith(" "):
                t = " " + t
        if prev is not None and not txt.endswith(" ") and not t.startswith(" ") and s["x0"] - prev["x1"] > 1.6:
            txt += " "
        txt += t
        prev = s
    return txt

def role(line):
    f, z = line[0]["f"], line[0]["z"]
    y, x = line[0]["y"], line[0]["x0"]
    text = "".join(s["t"] for s in line).strip()
    if y < 32 and z <= 8.1:
        return "skip"                      # running header
    if y > 440 and re.fullmatch(r"[\divxl]+", text):
        return "skip"                      # page number
    if re.fullmatch(r"\d{1,2}", text) and z < 8:
        return "skip"                      # superscript footnote marker
    if f.startswith("NouveauFLF"):
        return "part"
    if any(s["f"] == "Ornament" for s in line):
        return "section"
    if f == "Aver-Bold" and z >= 10.9:
        return "title"
    if f == "Aver-Bold" and 9.9 <= z <= 10.1:
        return "subtitle"
    if f.startswith("Calibri-Bold") and z >= 9.5 and z != 10.0:
        return "verse"
    if f.startswith("Calibri-Bold") and z == 10.0 and not re.fullmatch(r"\d+", text):
        return "verse"
    if f == "Calibri-Bold" and z in (8.8, 7.0, 8.4) and re.fullmatch(r"\(\d+\)", text):
        return "num"
    if f == "Calibri-Bold" and z in (8.8, 8.9):
        return "verse"                     # a few verses are set a little smaller
    if f in ("Calibri", "Calibri-Italic") and z == 8.0 or f == "Calibri-BoldItalic" and z == 9.0:
        return "src"                       # references set in plain Calibri
    if f == "Calibri-Bold" and z == 9.0:
        return "head"                      # small heading inside a song, e.g. "Spoken by Lord Brahmā"
    if f.startswith("Calibri-Bold") and 8.3 <= z <= 8.7:
        return "src"
    if f.startswith("Aver") and 9.3 <= z <= 10.1:
        return "tr"
    if f.startswith("Aver") and z < 9.3:
        return "note"
    if f.startswith("Calibri-Bold") and z <= 8.1:
        return "small"
    return "skip"

# ---------- Contents: part / section / title / page ----------
toc = []
part = chapter = section = ""
for pno in range(6, 20):
    for line in lines_of(pno):
        f, z = line[0]["f"], line[0]["z"]
        text = join([s for s in line if not re.fullmatch(r"[\divxl]+", s["t"].strip())]).strip()
        nums = [s["t"].strip() for s in line if s["f"] in ("Calibri", "AGaramondPro-Regular") and re.fullmatch(r"[\divxl]+", s["t"].strip())]
        if f.startswith("NouveauFLF") or (f == "Aver-Bold" and z >= 11.5):
            p = fix_part(text)
            if p and p != "Contents" and re.search(r"\w{2}", p):
                if f.startswith("NouveauFLF"):
                    part, chapter, section = p, "", ""     # big decorative heading: a part of the book
                else:
                    chapter, section = text.strip(), ""   # smaller heading: a chapter within the part
        elif f == "Calibri-Bold" and z <= 8.1 and line[0]["y"] > 32 and line[0]["x0"] < 60:
            if toc and toc[-1].get("_sec_cont") and False:
                pass
            # sections can wrap over two lines with no page number
            if section and prev_was_section:
                section += " " + text
            else:
                section = text
            prev_was_section = True
            continue
        elif f.startswith("Aver-Bold") and nums:
            n = nums[0]
            if re.fullmatch(r"\d+", n):
                toc.append(dict(part=part, chapter=chapter, section=section, title=text, page=int(n)))
        prev_was_section = False
print("contents entries:", len(toc), file=sys.stderr)

def para(lines):
    """Join wrapped lines into paragraphs; keep a hyphen at a line end without a space."""
    out = ""
    for l in lines:
        if not out:
            out = l
        elif re.sub(r"</i>$", "", out).endswith(("-", "—", "―")):
            if out.endswith("</i>") and l.startswith("<i>"):
                out = out[:-4] + l[3:]
            else:
                out += l
        else:
            out += " " + l
    return re.sub(r"</i>\s*<i>", " ", re.sub(r"\s+", " ", out)).strip()

# ---------- Body ----------
songs = []
cur = None
block = None  # current verse block

def new_block():
    return dict(v=[], n="", tr=[], src="", notes=[])

def flush_block():
    global block
    if cur is not None and block and (block["v"] or block["tr"] or block["notes"] or block.get("pre")):
        cur["blocks"].append(block)
    block = new_block()

cur_section = ""
FOOT = "\x00"   # marks a footnote kept whole (its sung lines included)
for pno in range(FIRST - 1, LAST):
    book_page = pno + 1 - OFFSET
    foot = None
    last_part_y = None
    for line in lines_of(pno):
        r = role(line)
        if r == "skip":
            continue
        # a footnote at the foot of a page: it and every line after it on the page stay together as one note
        if foot is not None:
            foot.append((r == "note" or r == "tr", join(line, True).strip())); continue
        if r == "note" and re.match(r"\d+\s+\S", join(line).strip()) and line[0]["y"] > 200 and cur is not None:
            foot = [(True, join(line, True).strip())]; continue
        if r == "part":
            text = "".join(s["t"] for s in line)
            if last_part_y is not None and cur is not None and cur.get("part_open"):
                cur["raw"] += " " + text; continue
            flush_block()
            cur = dict(title="", raw=text, sub="", by=[], page=book_page, section_hdr="", blocks=[], from_section=True, part_open=True)
            songs.append(cur); block = new_block(); last_part_y = line[0]["y"]
            continue
        if r == "section":
            cur_section = join([s for s in line if s["f"] != "Ornament"]).strip()
            flush_block()
            cur = dict(title=cur_section, sub="", by=[], page=book_page, section_hdr=cur_section, blocks=[], from_section=True)
            songs.append(cur)
            block = new_block()
            continue
        if r == "title":
            text = join(line).strip()
            group = ""
            carry = []
            if cur is not None and cur.get("from_section") and not cur["blocks"] and not (block["v"] or block["tr"]):
                group = cur.get("group", "") if not cur.get("part_open") else ("Siddhi-lālasā · " + cur["opener_sub"] if "Siddhi" in cur["raw"] and cur.get("opener_sub") else "")
                carry = ([para(block["notes"])] if block["notes"] else []) + block.get("pre", [])
                songs.pop(); cur = None                # the heading only introduced a titled song
            if cur is not None and not cur.get("from_section") and not cur["blocks"] and block is not None and not (block["v"] or block["tr"] or block["notes"]) and cur["page"] == book_page and not cur["by"]:
                cur["title"] += " " + text          # title wrapped onto a second line
                continue
            flush_block()
            cur = dict(title=text, sub="", by=[], page=book_page, section_hdr=cur_section, blocks=[])
            if group:
                cur["group"] = group.strip("() ")
            songs.append(cur)
            block = new_block()
            if carry:
                block["pre"] = carry
            continue
        if cur is None:
            continue
        if r == "subtitle":
            if not cur["blocks"] and not block["v"]:
                cur["sub"] = (cur["sub"] + " " + join(line).strip()).strip()
            else:
                block["notes"].append("<b>" + join(line, True).strip() + "</b>")
            continue
        if r == "head":
            if block["v"] or block["tr"]:
                flush_block()
            block.setdefault("pre", []).append("<b>" + join(line).strip() + "</b>")
            continue
        if r == "small":
            text = join(line).strip()
            if re.fullmatch(r"\d+", text):
                continue                       # footnote marker
            if cur.get("from_section") and not cur["blocks"] and not block["v"]:
                cur["group"] = (cur.get("group", "") + " " + text).strip()
            elif not cur["blocks"] and not block["v"] and not block["tr"]:
                cur["by"].append(text.strip("~ ").strip())
            continue
        if r == "verse" and cur.get("part_open") and not cur["blocks"] and not block["v"] and line[0]["z"] == 10.0:
            cur["opener_sub"] = join(line).strip(); continue   # e.g. "Hankering for Ultimate Perfection" under "Siddhi-lālasā"
        if r == "verse":
            if block["tr"] or block["n"] or block["notes"] and block["v"]:
                flush_block()
            text = join(line).rstrip()
            if re.match(r"\[", text.strip()):
                if block["v"]:
                    flush_block()
                block.setdefault("pre", []).append(join(line, True).strip())   # an instruction in brackets
                continue
            # typesetting quirk: a space after ḍ/ṭ/ṇ before the vowel a ("makaraṇḍ a" is printed "makaraṇḍa")
            text = re.sub(r"([ḍṭṇḓ]|[dtn][\u0323\u032d]) +(_?a)(?=[\s,.;:!?)\-’'—]|$)", r"\1\2", text)
            m = re.search(r"\s*\((\d+)\)\s*$", text)
            if m:
                text = text[:m.start()]
            x = line[0]["x0"]; x1 = line[-1]["x1"]
            halves = [t for t in re.split(r"\s{3,}", text.strip()) if t]
            for k, part_ in enumerate(halves):
                # a row printed as two half-lines: first half flush left, second indented
                block["v"].append((part_, (-1 if len(halves) > 1 else x) if k == 0 else 10**6, (x + x1) / 2 if len(halves) == 1 else None))
            if m:
                block["n"] = m.group(1)
            # a verse number can sit on the same line
            continue
        if r == "num":
            block["n"] = "".join(s["t"] for s in line).strip("() ")
            continue
        if r == "src":
            block["src"] = (block["src"] + " " + join(line, True).strip()).strip()
            continue
        if r == "tr":
            text = join(line, True).strip()
            block["tr"].append(text)
            continue
        if r == "note":
            text = join(line, True).strip()
            if block["v"] and not block["tr"] and line[0]["z"] >= 8.5 and not re.match(r"\d", text):
                block["tr"].append(text)    # small translation text under a verse
            elif not block["v"] and not block["tr"]:
                block.setdefault("pre", []).append(text)   # an instruction before the verse
            else:
                block["notes"].append(text)
            continue
    if foot is not None and cur is not None:
        # prose lines of a footnote are joined into paragraphs; sung lines inside it keep their own lines
        paras, run = [], []
        for prose, t in foot:
            if prose and re.match(r"\d+\s+\S", t) and run:
                paras.append(run); run = []
            run.append((prose, t))
        if run: paras.append(run)
        for pr in paras:
            out_, prose_buf = [], []
            for prose, t in pr:
                if prose: prose_buf.append(t)
                else:
                    if prose_buf: out_.append(para(prose_buf)); prose_buf = []
                    out_.append(t)
            if prose_buf: out_.append(para(prose_buf))
            block["notes"].append(FOOT + "<br>".join(out_))
flush_block()



for s in songs:
    s["title"] = re.sub(r"^[.\s]+", "", re.sub(r"\s+", " ", s["title"])).strip()
    for b in s["blocks"]:
        b["tr"] = para(b["tr"])
        # a footnote number removed from a line can leave "senses ." — close the gap; and "( I" -> "(I"
        b["tr"] = re.sub(r"(\S) +([.,;:!?])(?=\s|$|<)", r"\1\2", b["tr"]).replace("( ", "(")
        plain_ = [n for n in b["notes"] if not n.startswith(FOOT)]
        b["notes"] = ([para(plain_)] if plain_ else []) + [re.sub(r"\s+", " ", n[1:]).strip() for n in b["notes"] if n.startswith(FOOT)]
        if b.get("pre"):
            merged = []
            for x in b["pre"]:
                if merged and not x.startswith("<b>") and not merged[-1].startswith("<b>") and not re.search(r"[.\]):!?”]$", merged[-1]):
                    merged[-1] = para([merged[-1], x])      # one instruction wrapped over two lines
                else:
                    merged.append(para([x]))
            b["pre"] = merged
        # verse number may have been glued to the last line
        if b["v"] and not b["n"]:
            t, x, c = b["v"][-1]
            m = re.search(r"\s*\((\d+)\)\s*$", t)
            if m:
                b["n"] = m.group(1); b["v"][-1] = (t[:m.start()], x, c)
    for b in s["blocks"]:
        if b["v"]:
            xs = [x for _, x, _ in b["v"] if 0 <= x < 10**6]
            cs = [c for _, x, c in b["v"] if c is not None]
            lo = min(xs) if xs else 0
            # centred verses (same middle, different starts) have no indents
            centred = len(cs) > 1 and max(cs) - min(cs) < 8 and max(xs) - min(xs) > 8
            # an indented line starts with a tab; the app shows it indented like the book
            b["v"] = [("\t" if x == 10**6 or (not centred and x >= 0 and x - lo > 12) else "") + t for t, x, _ in b["v"]]
    s["blocks"] = [{k: v for k, v in b.items() if v} for b in s["blocks"]]

# ---------- match body songs to contents entries ----------
norm = lambda t: re.sub(r"[^a-z]", "", unicodedata.normalize("NFKD", t.lower()).encode("ascii", "ignore").decode())
by_page = {}
for e in toc:
    by_page.setdefault(e["page"], []).append(e)
used = set()
for s in songs:
    cands = by_page.get(s["page"], []) + by_page.get(s["page"] - 1, []) + by_page.get(s["page"] + 1, [])
    best = None
    for e in cands:
        if id(e) in used:
            continue
        a, b = norm(e["title"]), norm(s["title"] + s["sub"])
        if not b:
            continue                      # a part opener with no title of its own
        if a and (a in b or b in a or a[:12] == b[:12] or difflib.SequenceMatcher(None, a, b[:len(a) + 3]).ratio() > 0.85):
            best = e; break
    if best:
        used.add(id(best)); s["part"], s["chapter"], s["section"] = best["part"], best["chapter"], best["section"]; s["toc"] = best["title"]
for s in songs:
    if s["page"] < 1:
        s["part"], s["section"] = "Jaya-dhvani", ""
    elif s["page"] < 10:
        s["part"], s["section"] = "Maṅgalācaraṇa", ""
    elif s["page"] < 23 and "part" not in s:
        s["part"], s["section"] = "Additional Prayers", s.get("section_hdr", "")
PART_NAMES = {"Guru": "Śrī Guru", "Vaisṇavas": "Vaiṣṇavas", "Pañcātattva": "Pañca-tattva", "Gauranga": "Śrī Gaurāṅga",
  "Siddhīlālasā": "Siddhi-lālasā", "Radha": "Śrī Rādhā", "Krṣṇa": "Śrī Kṛṣṇa", "Namākrtana": "Śrī Nāma-kīrtana",
  "Siks.asṭ.aka": "Śrī Śikṣāṣṭaka", "Upadesamrṭa": "Śrī Upadeśāmṛta", "Saran.agati": "Śaraṇāgati", "Arati": "Ārati",
  "Mahāprasada": "Mahā-prasāda", "Ekada´s": "Śrī Ekādaśī", "Hindi & Braj Bhasha Krtanas": "Hindi & Braj Bhāṣā Kīrtanas",
  "Oriya Krtanas": "Oriya Kīrtanas"}
def clean_part(p):
    k = re.sub(r"^(Sr|Śrī)\W*\s*", "", p.replace("\x07", "")).strip()
    return PART_NAMES.get(k, PART_NAMES.get(p, p))
songs[:] = [s for s in songs if any(b.get("v") for b in s["blocks"])]
# part openers that carry text of their own
OPENERS = {"jayadhvani": "Jaya-dhvani", "theglories of mahaprasada": "The Glories of Mahā-prasāda"}
for i, s in enumerate(songs):
    if s.get("part_open"):
        key = re.sub(r"[^a-z ]", "", unicodedata.normalize("NFKD", s["raw"].lower()).encode("ascii", "ignore").decode())
        key = re.sub(r"\s+", " ", key).replace(" ", "") if "dhvani" in key else re.sub(r"\s+", " ", key).strip()
        s["title"] = OPENERS.get(key, "Mahā-prasāda" if "prasa" in key else fix_part(s["raw"]))
        if "prasa" in key:
            s["title"] = "The Glories of Mahā-prasāda"
            s["part"], s["chapter"], s["section"] = "Mahāprasada", "", ""
        s.pop("raw", None)
for s in songs:
    if "part" in s: s["part"] = clean_part(s["part"])
# carry part/section forward for songs the contents don't list on their own
last = {}
for s in songs:
    if "part" in s:
        last = dict(part=s["part"], chapter=s.get("chapter", ""), section=s["section"])
    else:
        s.update(last); s["unlisted"] = True

missing = [e for e in toc if id(e) not in used]
print("songs:", len(songs), " matched:", sum(1 for s in songs if "toc" in s), " contents not matched:", len(missing), file=sys.stderr)
for e in missing[:40]:
    print("  missing:", e["page"], e["title"], file=sys.stderr)

for s in songs:
    for k in ("section_hdr", "from_section", "toc", "unlisted", "part_open", "raw", "opener_sub"):
        s.pop(k, None)
# ---------- typesetting gaps: a space the PDF leaves after a dotted letter inside one word ("kṛ ṣṇa") ----------
def _strings(o, f):
    if isinstance(o, str): return f(o)
    if isinstance(o, list): return [_strings(x, f) for x in o]
    if isinstance(o, dict): return {k: (_strings(v, f) if k not in ("page",) else v) for k, v in o.items()}
    return o
songs[:] = _strings(songs, lambda t: unicodedata.normalize("NFC", t))
WORD = r"[^\W\d]+(?:_a)?"
vocab = {}
for s_ in songs:
    for b in s_["blocks"]:
        for t in (b.get("v") or []) + [b.get("tr", ""), s_["title"]]:
            for w in re.findall(WORD, t):
                vocab[w] = vocab.get(w, 0) + 1
def _mend(t):
    def fix(m):
        a, b = m.group(1), m.group(2)
        whole = a + b
        return whole if vocab.get(whole, 0) >= 2 else m.group(0)
    return re.sub(r"([^\W\d]*[ṛṣṇḍṭḥḍṃ̇̃]) ([^\W\d][^\W\d_]*(?:_a)?)", fix, t)
songs[:] = _strings(songs, _mend)

# ---------- the Maṅgalācaraṇa is recited as one prayer: keep it whole, with its headings ----------
first = next(i for i, s in enumerate(songs) if s["part"] == "Maṅgalācaraṇa")
mang = [s for s in songs if s["part"] == "Maṅgalācaraṇa"]
whole = dict(title="Maṅgalācaraṇa", sub="", by=[], page=mang[0]["page"], part="Maṅgalācaraṇa", section="", blocks=[])
for s in mang:
    bl = [dict(b) for b in s["blocks"]]
    bl[0]["h"] = s["title"]
    whole["blocks"] += bl
songs[:] = songs[:first] + [whole] + [s for s in songs[first:] if s["part"] != "Maṅgalācaraṇa"]
# ---------- Jaya-dhvani: one call per block ----------
for s in songs:
    if s["part"] == "Jaya-dhvani":
        out = []
        for b in s["blocks"]:
            cur_b = dict(v=[], pre=b.get("pre", []))
            for l in b.get("v", []):
                cur_b["v"].append(l.lstrip("\t"))
                if re.search(r"(jay_?a|bol)!\s*$", l):
                    out.append({k: v for k, v in cur_b.items() if v}); cur_b = dict(v=[])
            if cur_b["v"] or cur_b.get("pre"):
                out.append({k: v for k, v in cur_b.items() if v})
        s["blocks"] = out
        s["title"] = "Jaya-dhvani"

meta = dict(source="Śrī Gauḍīya Gīti-guccha, An Anthology of Gauḍīya Vaiṣṇava Songs, Abridged Edition, 7th edition (February 2016)",
            publisher="Gauḍīya Vedānta Publications", copyright="© 2013 Gauḍīya Vedānta Publications",
            license="Creative Commons Attribution-NoDerivatives 4.0 International (text only; not the design, photos or art)",
            license_url="https://creativecommons.org/licenses/by-nd/4.0/", download="https://purebhakti.com/resources/ebooks-magazines/bhakti-books/english/617-gaudiya-giti-guccha-7th-edition-2016")
json.dump(dict(meta=meta, songs=songs), open("songs.json", "w"), ensure_ascii=False, separators=(",", ":"))
