#!/usr/bin/env python3
"""Build the Study tab's library: data/study/bg.json from the Sanskrit of the Bhagavad-gītā.

Source: data/verse.json of github.com/gita/gita (released into the public domain under the Unlicense). Only the
Devanāgarī verse text is used; that dataset's English translations and word meanings are left out.

  curl -sO https://raw.githubusercontent.com/gita/gita/main/data/verse.json
  python3 scripts/build-study.py verse.json

Each verse gets its Devanāgarī lines and a roman transliteration in the style of Gauḍīya books (ṁ for anusvāra,
śrī-bhagavān uvāca). The verse numbering matches the editions read in the Gauḍīya line (chapter 13 has 35 verses).
It also notes which songbook songs contain a line of each verse (data/songs.json), so a verse can open its songs.
"""
import json, re, sys, unicodedata, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent

# ---------- Devanāgarī to roman ----------
V = {'अ': 'a', 'आ': 'ā', 'इ': 'i', 'ई': 'ī', 'उ': 'u', 'ऊ': 'ū', 'ऋ': 'ṛ', 'ॠ': 'ṝ', 'ऌ': 'ḷ', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au'}
M = {'ा': 'ā', 'ि': 'i', 'ी': 'ī', 'ु': 'u', 'ू': 'ū', 'ृ': 'ṛ', 'ॄ': 'ṝ', 'ॢ': 'ḷ', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au'}
C = {'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ṅ', 'च': 'c', 'छ': 'ch', 'ज': 'j', 'झ': 'jh', 'ञ': 'ñ',
     'ट': 'ṭ', 'ठ': 'ṭh', 'ड': 'ḍ', 'ढ': 'ḍh', 'ण': 'ṇ', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
     'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v',
     'श': 'ś', 'ष': 'ṣ', 'स': 's', 'ह': 'h', 'ळ': 'ḻ'}
OTHER = {'ं': 'ṁ', 'ः': 'ḥ', 'ँ': 'm̐', 'ऽ': '’', '्': '', 'ॐ': 'oṁ'}
DIG = dict(zip('०१२३४५६७८९', '0123456789'))


def roman(s):
    out, i = [], 0
    while i < len(s):
        ch = s[i]
        if ch in C:
            out.append(C[ch])
            nx = s[i + 1] if i + 1 < len(s) else ''
            if nx == '़':                     # nukta: keep the letter as it is
                i += 1; nx = s[i + 1] if i + 1 < len(s) else ''
            if nx in M:
                out.append(M[nx]); i += 2; continue
            if nx == '्':
                i += 2; continue
            out.append('a'); i += 1; continue
        if ch in V: out.append(V[ch])
        elif ch in OTHER: out.append(OTHER[ch])
        elif ch in DIG: out.append(DIG[ch])
        else: out.append(ch)
        i += 1
    return ''.join(out)


SPEAKERS = [  # how the books print who is speaking
    (r'^श्री\s*भगवानुवाच', 'श्रीभगवानुवाच', 'śrī-bhagavān uvāca'),
    (r'^धृतराष्ट्र\s*उवाच', 'धृतराष्ट्र उवाच', 'dhṛtarāṣṭra uvāca'),
    (r'^स(?:ञ्|ं)जय\s*उवाच', 'सञ्जय उवाच', 'sañjaya uvāca'),
    (r'^अर्जुन\s*उवाच', 'अर्जुन उवाच', 'arjuna uvāca'),
]


VIRAMA, ENDS = '\u094d', ('\u0903', '\u0902', '\u094d')
VOWEL_OF = {'': 'अ', 'ा': 'आ', 'ि': 'इ', 'ी': 'ई', 'ु': 'उ', 'ू': 'ऊ', 'ृ': 'ऋ', 'े': 'ए', 'ै': 'ऐ', 'ो': 'ओ', 'ौ': 'औ'}


def rejoin(lines):
    """Verses of four long lines (triṣṭubh): the source breaks some words at the line's end, as in कदाचि / न्नायं.
    The books end the line with the whole word (kadācin / nāyaṁ): move the sandhi consonant back to the line above."""
    out = [lines[0]]
    for nxt in lines[1:]:
        prev = out[-1]
        m = None
        if not prev.endswith(ENDS) and not prev.endswith(' '):
            m = (re.match(r'^((\w)्\2)', nxt)                 # geminate: न्न, ल्ल, द्द
                 or re.match(r'^(र्)(?=\w)', nxt)               # -r: र्न च
                 or re.match(r'^(स्)(?=त)', nxt)                # -s: स्ते, स्त्वम्, स्तव (not स्व)
                 or re.match(r'^([नद]्)(?=य)', nxt)             # न्यन्यानि (jīrṇāny anyāni), द्यच्छोकम् (-d yac)
                 or re.match(r'^(म)(?=[ािीुूृेैोौ]|[^ऀ-ॿ]|[क-ह])', nxt))  # -m before a vowel: मणोः, माश्चर्य
        if m:
            c = m.group(1)
            if c in ('म', 'न्'):       # -m or -ny before a vowel: the vowel starts the line
                rest = nxt[1:] if c == 'म' else nxt[3:]
                sign = rest[0] if rest and rest[0] in VOWEL_OF else ''
                out[-1] = prev + ('म्' if c == 'म' else 'न्य्')
                nxt = VOWEL_OF[sign] + rest[len(sign):]
            elif len(c) == 3:            # geminate: the first one goes back
                out[-1] = prev + c[:2]; nxt = nxt[2:]
            else:                        # र्, स्, द्
                out[-1] = prev + c; nxt = nxt[2:]
        out.append(nxt)
    return out


def split_verse(text, ch, vn):
    t = text.replace('‌', '').replace('‍', '')
    t = re.sub('्ि(\\w)', '्\\1ि', t)   # typo in the source: श्िच for श्चि
    t = t.replace('श्रृ', 'शृ')                              # श्रृणोति for शृणोति
    t = re.sub(r'[।|]+\s*\d+\.\d+\s*[।|]*', '', t)      # the verse number at the end
    t = re.sub(r'\s*\n\s*', '\n', t).strip()
    speaker = None
    for pat, dev, rom in SPEAKERS:
        m = re.match(pat, t)
        if m:
            speaker = (dev, rom); t = t[m.end():].strip(); break
    # half-verses end with a daṇḍa; some verses in the source have no line breaks
    parts = [p.strip() for p in re.split(r'\n|।', t) if p.strip()]
    lines = [re.sub(r'\s+', ' ', p) for p in parts]
    if len(lines) >= 4:
        lines = rejoin(lines)
    if not lines:
        raise SystemExit(f'empty verse {ch}.{vn}')
    return speaker, lines


# ---------- matching verse lines with the songbook ----------
def key(s):
    s = unicodedata.normalize('NFD', s.replace('_a', 'a'))
    s = re.sub(r'[̀-ͯ]', '', s).lower()
    s = re.sub(r'[^a-z]', '', s)
    # spelling the books vary: nasal before a consonant, v/b, final m
    s = s.replace('m', 'n').replace('b', 'v').replace('w', 'v').replace('j', 'y')
    return s


# Chapter 1 from verse 20 on: the source follows the usual Sanskrit numbering (47 verses); the Gauḍīya editions
# (Vedabase and the books that cite it) group the same half-verses differently and end at 1.46. Half-verses per verse:
CH1 = [(20, 20, 3), (21, 22, 3), (23, 23, 2), (24, 24, 2), (25, 25, 2), (26, 26, 3), (27, 27, 2), (28, 28, 2),
       (29, 29, 2), (30, 30, 2), (31, 31, 2), (32, 35, 8), (36, 36, 3), (37, 38, 4)] + [(n, n, 2) for n in range(39, 47)]
# who speaks before which half-verse (the source puts "arjuna uvāca" at the start of its 1.21 and 1.28)
CH1_SPEAKER = {'सेनयोरुभयोर्मध्ये रथं': 'अर्जुन उवाच', 'एवमुक्तो हृषीकेशो': 'सञ्जय उवाच',
               'दृष्ट्वेमं स्वजनं': 'अर्जुन उवाच', 'एवमुक्त्वाऽर्जुनः': 'सञ्जय उवाच'}


def regroup_ch1(recs):
    """recs: [(vn, speaker, lines)] for chapter 1, usual numbering. Returns [(v, to, speaker, lines)]."""
    head = [(vn, vn, sp, ls) for vn, sp, ls in recs if vn < 20]
    halves = []
    for vn, sp, ls in recs:
        if vn >= 20: halves += ls
    assert sum(n for _, _, n in CH1) == len(halves), (sum(n for _, _, n in CH1), len(halves))
    out, k = [], 0
    for v, to, n in CH1:
        ls = halves[k:k + n]; k += n
        sp = next((s for p, s in CH1_SPEAKER.items() if ls[0].startswith(p)), None)
        out.append((v, to, sp, ls))
    return head + out


SP_ROMAN = {'श्रीभगवानुवाच': 'śrī-bhagavān uvāca', 'धृतराष्ट्र उवाच': 'dhṛtarāṣṭra uvāca',
            'सञ्जय उवाच': 'sañjaya uvāca', 'अर्जुन उवाच': 'arjuna uvāca'}


NAMES = ['Arjuna-viṣāda-yoga', 'Sāṅkhya-yoga', 'Karma-yoga', 'Jñāna-karma-sannyāsa-yoga', 'Karma-sannyāsa-yoga',
         'Dhyāna-yoga', 'Jñāna-vijñāna-yoga', 'Akṣara-brahma-yoga', 'Rāja-vidyā-rāja-guhya-yoga', 'Vibhūti-yoga',
         'Viśva-rūpa-darśana-yoga', 'Bhakti-yoga', 'Kṣetra-kṣetrajña-vibhāga-yoga', 'Guṇa-traya-vibhāga-yoga',
         'Puruṣottama-yoga', 'Daivāsura-sampad-vibhāga-yoga', 'Śraddhā-traya-vibhāga-yoga', 'Mokṣa-sannyāsa-yoga']


def main(src):
    verses = json.load(open(src, encoding='utf-8'))
    songs = json.load(open(ROOT / 'data/songs.json', encoding='utf-8'))['songs']
    song_lines = []
    for sid, s in enumerate(songs):
        for b in s['blocks']:
            if b.get('v'):
                k = key(' '.join(b['v']))
                if k: song_lines.append((sid, k))
    by_ch = {}
    for v in sorted(verses, key=lambda x: (x['chapter_number'], x['verse_number'])):
        ch, vn = v['chapter_number'], v['verse_number']
        speaker, lines = split_verse(v['text'], ch, vn)
        by_ch.setdefault(ch, []).append((vn, speaker[0] if speaker else None, lines))
    out, total, linked = [], 0, 0
    for ch in sorted(by_ch):
        recs = regroup_ch1(by_ch[ch]) if ch == 1 else [(vn, vn, sp, ls) for vn, sp, ls in by_ch[ch]]
        for vn, to, sp, lines in recs:
            rom = [roman(l) for l in lines]
            rec = {'c': ch, 'v': vn, 'dev': lines, 'rom': rom}
            if to != vn: rec['to'] = to
            if sp: rec['sp'] = [sp, SP_ROMAN[sp]]
            # songs holding a whole half-verse of this verse
            ks = [key(r) for r in rom if len(key(r)) >= 18]
            hits = sorted({sid for sid, sk in song_lines for k in ks if k in sk})
            if hits:
                rec['songs'] = hits; linked += 1
            out.append(rec); total += 1
    counts = {}
    for r in out: counts[r['c']] = max(counts.get(r['c'], 0), r.get('to', r['v']))
    assert sum(counts.values()) == 700 and counts[1] == 46 and counts[13] == 35, counts
    lib = {
        'id': 'bg', 'title': 'Śrīmad Bhagavad-gītā', 'abbr': 'BG', 'lang': 'Sanskrit',
        'credit': 'Sanskrit text from the public-domain gita/gita dataset (github.com/gita/gita, Unlicense); '
                  'transliteration made for this app.',
        'chapters': [counts[c] for c in sorted(counts)],
        'names': NAMES,
        'verses': out,
    }
    dest = ROOT / 'data/study'
    dest.mkdir(exist_ok=True)
    (dest / 'bg.json').write_text(json.dumps(lib, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'{total} verses (700 numbered), {linked} found in the songbook -> data/study/bg.json')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'verse.json')
