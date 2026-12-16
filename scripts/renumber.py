"""Map each song number of the previous songs.json to its number in the new one (by page and title),
and raise the data version, so the app can move saved lists and recent songs over."""
import json, sys, unicodedata
T = lambda t: unicodedata.normalize("NFC", t).replace(" ", "").lstrip(".")
old = json.load(open(sys.argv[1])); new = json.load(open(sys.argv[2]))
O, N = old["songs"], new["songs"]
idx = {(s["page"], T(s["title"])): i for i, s in enumerate(N)}
whole = {s["part"]: i for i, s in enumerate(N) if s["part"] == "Maṅgalācaraṇa"}
ren = {}
for i, s in enumerate(O):
    k = (s["page"], T(s["title"]))
    if k in idx: ren[i] = idx[k]
    elif s["part"] in whole: ren[i] = whole[s["part"]]
    else:
        c = [j for j, n in enumerate(N) if n["page"] == s["page"] and (n["title"] in s["title"] or s["title"] in n["title"])]
        if c: ren[i] = c[0]
ver = old["meta"].get("ver", 1)
same = len(O) == len(N) and all(ren.get(i) == i for i in range(len(O)))
new["meta"]["ver"] = ver if same else ver + 1
new["meta"]["renumber"] = old["meta"].get("renumber", {}) if same else {str(k): v for k, v in ren.items()}
json.dump(new, open(sys.argv[2], "w"), ensure_ascii=False, separators=(",", ":"))
print("songs", len(O), "->", len(N), "version", new["meta"]["ver"], "mapped", len(ren))
