"""Back pages of Śrī Gauḍīya Gīti-guccha (7th ed., 2016): the two Śrī Upadeśāvalīs (pages 421–426),
the Pronunciation Guide (427–430), the Verse Meter Guide (431–437) and the appendix of Śrīla Bhaktivinoda
Ṭhākura's songs (439–441). Appends them to "front" in songs.json, after the Introduction and How to Perform
Kīrtana, as readings the app shows in the songbook.

The Upadeśāvalīs are read from the PDF (numbered items, italics kept). The guides and the appendix are charts
and lists in the book; their words are set down here as they are printed, arranged as headings, lines and lists.
"""
import json, re, sys
import pymupdf as fitz

PDF = sys.argv[1] if len(sys.argv) > 1 else "ggg.pdf"
OUT = sys.argv[2] if len(sys.argv) > 2 else "songs.json"
OFFSET = 40
doc = fitz.open(PDF)


def lines(book_page):
    out = []
    for b in doc[book_page + OFFSET - 1].get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            sp = [s for s in l["spans"] if s["text"].strip()]
            if not sp or abs(l["dir"][0]) < 0.5:
                continue
            out.append(dict(y=sp[0]["bbox"][1], x=sp[0]["bbox"][0], f=sp[0]["font"], z=round(sp[0]["size"], 1), spans=sp))
    out.sort(key=lambda l: (round(l["y"]), l["x"]))
    return out


def text(sp):
    t = ""
    for s in sp:
        x = s["text"]
        if "Italic" in s["font"]:
            lead, core, tail = re.match(r"(\s*)(.*?)(\s*)$", x, re.S).groups()
            x = f"{lead}<i>{core}</i>{tail}" if core else x
        t += x
    return re.sub(r"</i>(\s*)<i>", r"\1", t)


def upadesavali(title, intro, pages):
    """Numbered instructions; a wrapped line continues the item above it; a small note at a page foot is a footnote."""
    blocks, notes = [dict(sign=intro)], []
    for p in pages:
        for l in lines(p):
            t = text(l["spans"]).strip()
            if l["y"] < 36 or l["y"] > 440 and re.fullmatch(r"\d+", t) or l["f"].startswith(("NouveauFLF", "Aver-Bold")):
                continue
            if l["z"] < 9:
                notes.append(re.sub(r"^(\d+)\s*", r"\1 ", t)); continue
            m = re.match(r"\((\d+)\)\s*(.*)", t)
            if m:
                blocks.append(dict(p=f"<b>({m.group(1)})</b> {m.group(2)}"))
            elif blocks and "p" in blocks[-1]:
                prev = blocks[-1]["p"]
                if prev.endswith("­"):
                    blocks[-1]["p"] = prev[:-1] + t
                elif re.sub(r"</i>$", "", prev).endswith("-"):
                    blocks[-1]["p"] = prev + t
                else:
                    blocks[-1]["p"] = prev + " " + t
    for b in blocks:
        if "p" in b:
            b["p"] = re.sub(r"\s+", " ", b["p"].replace(" ", " ")).replace("</i> <i>", " ").strip()
            b["p"] = re.sub(r"Kesarī1", "Kesarī", b["p"])
    blocks += [dict(note=n) for n in notes]
    return dict(title=title, where="From the back of the book", blocks=blocks)


up1 = upadesavali("Śrī Upadeśāvalī of Śrī Śrīmad Bhakti Prajñāna Keśava Gosvāmī Mahārāja",
                  ["of “Ācārya Kesarī” Śrī Śrīmad", "Bhakti Prajñāna Keśava Gosvāmī Mahārāja"], [421, 422])
up2 = upadesavali("Śrī Upadeśāvalī of Śrī Śrīmad Bhaktisiddhānta Sarasvatī Ṭhākura Prabhupāda",
                  ["of Śrī Śrīmad", "Bhaktisiddhānta Sarasvati Ṭhākura Prabhupāda"], [423, 424, 425, 426])
up1["blocks"] = [b for b in up1["blocks"] if not ("note" in b and b["note"].startswith("1 Kesarī"))] + [dict(note="“Kesarī” means ‘lion-like’.")]


def row(sound, sanskrit, bengali="", hindi=""):
    """One sound of the chart: Sanskrit, then Bengali and Hindi where the book gives them."""
    parts = [f"<b>{sound}</b> – {sanskrit}"]
    if bengali:
        parts.append(f"<i>Bengali:</i> {bengali}")
    if hindi:
        parts.append(f"<i>Hindi:</i> {hindi}")
    return dict(p=" · ".join(parts))


pron = dict(title="Pronunciation Guide", where="From the back of the book", blocks=[
    dict(h="The Sounds of Sanskrit, Bengali and Hindi"),
    dict(p="In the charts below, both Bengali and Hindi are pronounced as they are in Sanskrit, except where otherwise noted."),
    dict(h="Vowels"),
    row("a", "as in ‘about’", "pronounced in two ways: a as in the British pronunciation of hot¹ or ô as in ‘sofa’"),
    row("ā", "as in ‘father’"),
    row("i", "as in ‘see’", "", "as in ‘hit’"),
    row("ī", "as in ‘see’ but pronounced longer", "same as ‘i’"),
    row("u", "as in ‘mood’", "", "as in ‘put’"),
    row("ū", "as in ‘mood’ but pronounced longer", "same as ‘u’"),
    row("ṛ", "as in ‘rip’ and sometimes as in ‘reed’ (the ‘r’ sound should be slightly trilled)"),
    row("e", "as in French ‘café’"),
    row("ai", "as in ‘high’", "as in ‘boy’", "as in ‘hen’"),
    row("o", "as in ‘sofa’"),
    row("au", "as in ‘now’", "the sounds ‘o’ and ‘u’ joined together", "the sounds ‘a’ and ‘u’ joined together"),
    dict(note="¹ The Bengali pronunciation of ‘a’ doesn’t exist in American speech, but it may be substituted with the ‘a’ in ‘about’."),
    dict(h="Consonants"),
    dict(p="The Sanskrit alphabet is grouped according to the place of articulation in the mouth."),
    dict(h3="Velar"),
    row("ka", "as in ‘skit’"), row("kha", "aspirated form of ‘ka’"), row("ga", "as in ‘god’"),
    row("gha", "aspirated form of ‘ga’"), row("ṅ", "as in ‘ink’"),
    dict(h3="Palatal"),
    row("ca", "as in ‘cheap’"), row("cha", "aspirated form of ‘ca’"), row("ja", "as in ‘joke’"),
    row("jha", "aspirated form of ‘ja’"), row("ñ", "as in ‘inch’"),
    dict(h3="Retroflex"),
    row("ṭa", "as in ‘train’ but harder"), row("ṭha", "aspirated form of ‘ṭa’"), row("ḍa", "as in ‘drain’ but harder"),
    row("ḍha", "aspirated form of ‘ḍa’"),
    dict(p="<b>ḓa</b> – <i>Bengali:</i> a hard ‘r’ – the tongue makes a ‘ḍa’ sound as it moves past the palate.² · <b>ḓha</b> – <i>Bengali:</i> aspirated form of ‘ḓa’"),
    dict(h3="Dental"),
    row("ta", "as in ‘at’ with the phrase ‘at the’"), row("tha", "aspirated form of ‘ta’"), row("da", "as in ‘breadth’"),
    row("dha", "aspirated form of ‘da’"), row("na", "as in ‘anthem’"),
    dict(note="² ‘Ḓa’ is the most difficult sound for English speakers to make but it may be substituted with the American pronunciation of tt in ‘butter.’"),
    dict(h3="Labial"),
    row("pa", "as in ‘spin’"), row("pha", "aspirated form of ‘pa’", "pronounced somewhere in between ‘pha’ and ‘fa’"),
    row("ba", "as in ‘bin’"), row("bha", "aspirated form of ‘ba’"), row("ma", "as in ‘mom’"),
    dict(h3="Semivowels"),
    row("ya", "as in ‘yet’", "if this consonant begins a Bengali word it is written ‘ĵa’ – as in ‘joke’"),
    row("ra", "as in ‘Rome’ (the ‘r’ sound should be slightly trilled)"),
    row("la", "as in ‘loud’"),
    row("va", "as in ‘vest’", "this consonant doesn’t appear in the Bengali alphabet", "pronounced somewhere in between ‘vest’ and ‘west’"),
    dict(h3="Sibilants"),
    row("śa", "as in ‘ship’"), row("ṣa", "retroflex form of ‘śa’", "same as ‘śa’", "same as ‘śa’"),
    row("sa", "as in ‘sip’", "same as ‘śa’"),
    dict(h3="Aspirate"),
    row("ha", "as in ‘hip’"),
    row("kṣa", "as in ‘section’", "same as ‘kha’"), row("jña", "pronounced as ‘gya’"),
    dict(h="Challenges for English Speakers"),
    dict(p="The challenge in pronouncing Sanskrit, Bengali, and Hindi is in differentiating between the non-aspirated and aspirated forms of consonants and between retroflex and dental consonants. In English our pronunciation is somewhere in between both of these. Another challenge is in pronouncing nasal sounds."),
    dict(h3="Aspirated and Non-aspirated"),
    dict(p="The non-aspirated consonants—ka, ga, ca, ja, ṭa, ḍa, ta, da, and pa—are pronounced with minimal breath."),
    dict(p="The aspirated consonants—kha, gha, cha, jha, ṭha, ḍha, tha, dha, and pha—are pronounced while releasing the breath, as in ‘brick-house’, ‘dog-house’, ‘pitch-hook’ etc."),
    dict(h3="Retroflex and Dental"),
    dict(p="Retroflex sounds are more hard and they are made by making a ‘ta’, ‘da,’ or ‘na’ sound by curling the tongue back to touch the roof of the mouth in the center."),
    dict(p="Dental sounds are more soft and they are made by making a ‘ta’, ‘da,’ or ‘na’ sound by touching the tongue to the top of the teeth."),
    dict(h3="Nasals"),
    dict(p="All the vowels in Bengali and Hindi, except for ‘ṛ’, can be nasalized. This is done by diverting some of the breath to the nose. You can easily make the sound by pinching your nose! In our transliteration, this is represented with a tilde (~) above the letter (eg. kā̃diya)."),
    dict(p="For a more thorough guide containing audio examples and notes on our system of transliteration, please visit: <a href=\"https://www.gaudiyakirtan.com/pronunciation\">www.gaudiyakirtan.com/pronunciation</a>"),
])


def songs_list(*titles):
    return dict(songs=list(titles))


meter = dict(title="Verse Meter Guide", where="From the back of the book", blocks=[
    dict(h="Bengali Verse Meter"),
    dict(p="There are many different meters used in Bengali verses, but three are prominent. That means if you learn even one melody for each of these meters, you can sing most of the Bengali kīrtanas in this songbook."),
    dict(h3="Fourteen syllable line of two divisions (Payār)"),
    dict(p="14 syllables: 1st division (8 syllables), 2nd division (6 syllables)"),
    dict(lines=["‘gaurāṅga’ bôlite ha’be&emsp;pulaka śarīra", "‘hari hari’ bôlite&emsp;nayane ba‘be nīra"]),
    dict(p="Songs appearing in this meter:"),
    songs_list("Akrodha Paramānanda", "Āmāra’ Bôlite Prabhu!", "Āmāra Samāna Hīna", "Āśraya Kôriyā Vandõ", "Bhavārṇave Paḓe’ Mora",
               "Durlabha Mānava-janma", "E’lo Gaura-rasa-nadī", "Ei-bāra Karuṇā Karô", "Ekhôna Bujhinu Prabhu!", "‘Gaurāṅga’ Bôlite Ha‘be",
               "Gaurāṅga Tumi More", "Gorā Pahũ Nā Bhajiyā Mainu", "Hari Bôle Moder Gaura Elo", "(Hari) Haraye Namah Kṛṣṇa",
               "Hari Hari! Kabe Ha’bô Vṛndāvana-vāsī", "Hari Hari! Kabe Mora Hôibe Sudina?", "Hari He Dayāla Mora",
               "Jaya Jaya Advaita Ācārya Dayāmaya", "Jaya Jaya Gadādhara Paṇḍita Gosā̃i", "Jaya Jaya Jagannātha Śacīra-nandana",
               "Jaya Jaya Nityānanda Rohiṇī-kumāra", "Ĵe Ānilô Prema-dhana", "Jīva Jāgô, Jīva Jāgô", "Kabe Śrī Caitanya More",
               "Ke Jābi Ke Jābi Bhāi", "Ki-rūpe Pāibô Sevā", "Nadīyā-godrume", "Nadīyāra Ghāṭe Bhāi", "Nagara Bhramiyā Āmāra",
               "Nitāi Guṇa-maṇi", "Nitāi Mora Jīvana-dhana", "Nivedana Kôri Prabhu!", "Pīta-varaṇa Kali-pāvana Gorā",
               "Prabhu Tava Pada-ĵuge", "Rādhā-Kṛṣṇa Prāṇa Mora", "Sakala Vaiṣṇava Gosā̃i", "Śrī Gaura Ārati",
               "Śrī Hari-vāsare Hari-kīrtana-vidhāna", "Śrī Ĵugala Ārati", "Śrī Kṛṣṇa Caitanya Prabhu Dayā Karô",
               "Śrī Kṛṣṇa-Caitanya Prabhu Jīve Dayā", "Śrī Kṛṣṇa-kīrtane Ĵadi", "Śrī Madhyāhna Bhoga Ārati", "Śrī Maṅgala Ārati",
               "Śrī Paramgurudeva-ārati", "Śrī Tulasī Parikramā and Ārati (2)", "Śrīla Prabhupāda-ārati", "Śuniyāchi Sādhu-mukhe",
               "Tuhũ Dayā-sāgara", "Tumi Sarveśvareśvara", "Tuwā Bhakti-ānukūla", "Tuwā Bhakti-pratikūla", "Viṣaya-vāsanā-rūpa",
               "Vṛndāvana-vāsī Ĵatô"),
    dict(h3="Short line of three divisions (Laghu Tripadī)"),
    dict(p="20 syllables: 1st division (6 syllables), 2nd division (6 syllables), 3rd division (8 syllables)"),
    dict(lines=["kṛpā-bindu diyā,&emsp;karô ei dāse,&emsp;tṛṇāpekṣā ati hīna", "sakala-sahane,&emsp;bala diya karô,&emsp;nija-māne spṛhā-hīna"]),
    dict(p="Songs appearing in this meter:"),
    songs_list("Āmāra Jīvana", "Ātma-nivedana", "Avatāra-sāra", "Bhajô Bhajô Hari", "Cintāmaṇi-maya", "Dekhite Dekhite", "E Ghora-saṁsāre",
               "Emôna Gaurāṅga Binā Nāhi Āra", "Emôna Śacīra Nandana Bine", "Gopīnāth, Āmāra Upāya Nāi", "Gopīnāth, Ghucāo Saṁsāra-jvālā",
               "Gopīnāth, Mama Nivedana Śunô", "Gurudeva! Baḓô Kṛpā Kôri", "Gurudeva! Kabe Mora Sei Dina Ha’be?",
               "Gurudeva! Kabe Tava Karuṇā Prakāśe", "Gurudeva! Kṛpā-bindu Diyā", "Hā Hā Kabe Gaura-Nitāi", "Hā Hā Mora Gaura-Kiśora",
               "Hari Hari! Kabe Mora Habe Henô Dina", "Hari He! Arthera Sañcaye", "Hari He! Bhajane Utsāha", "Hari He! Dāna-pratigraha",
               "Hari He! Nīra-dharma-gata", "Hari He! Prapañce Pôḓiyā", "Hari He! Saṅga-doṣa-śūnya", "Hari He! Śrī Rūpa Gosā̃i",
               "Hari He! Tomāre Bhuliyā", "Harināma Tuwā Aneka Svarūpa", "(Ĵadi) Gaurāṅga Nahito", "Jaya Jaya Śrī Guru",
               "Kabe Āhā Gaurāṅga Bôliyā", "Kabe Gaura-vane", "Kabe Ha’be Henô Daśā Mora", "Kabe Muĩ Vaiṣṇava Cinibô", "Ki Jāni Ki Bale",
               "Kṛpā Karô Vaiṣṇava Ṭhākura", "Mana re! Kahô Nā Gaura Kathā", "Nārada Muni", "Nitāi-Gaura-nāma", "Ohe! Vaiṣṇava Ṭhākura",
               "Pālya-dāsī Kôri’", "Parama Karuṇa", "Prabhu He! Emôna Durmati", "Ramaṇī-śiromaṇi", "Sarvasva Tomāra", "Śrī Kṛṣṇa-virahe",
               "Śuddha-bhakata", "Vrajendra-nandana", "Vṛṣabhānu-sutā", "Yamunā-puline"),
    dict(h3="Long line of three divisions (Dīrgha Tripadī)"),
    dict(p="26 syllables: 1st division (6 syllables), 2nd division (6 syllables), 3rd division (10 syllables)"),
    dict(lines=["śrī guru-caraṇa-padma,&emsp;kevala bhakati-sadma,&emsp;vando muĩ sāvadhāna-mate",
               "ĵā̃hāra prasāde bhāi,&emsp;e bhava tariyā ĵāi,&emsp;kṛṣṇa-prāpti haya ĵā̃hā ha’te"]),
    dict(p="Songs appearing in this meter:"),
    songs_list("Anādi Karama-phale", "Aparādha-phale Mama", "Āre Bhāi! Bhajô Mora Gaurāṅga-caraṇa", "Bhāi-re! Eka-Dina Nīlācale",
               "Bhāi-re! Eka-Dina Śāntipure", "Bhāi-re! Rāma-Kṛṣṇa Gocāraṇe", "Bhāi-re! Śacīra Aṅgane Kabhu", "Bhāi-re! Śarīra Avidyā-jāl",
               "Bhāi-re! Śrī-Caitanya Nityānanda", "Dhana Mora Nityānanda", "Gaurāṅgera Du’ṭī Pada", "Hari Hari! Biphale Janama Gõāinu",
               "Hari Hari! Kṛpā Kôri’ Rākhô Nija Pade", "Janama Saphala Tā’ra", "Jaya Jaya Harināma", "Kabe Kṛṣṇa-dhana Pābô",
               "Kali Kukura", "Kṛṣṇa Hôite Catur-mukha", "Nitāi-pada-kamala", "Rādhikā Caraṇa-reṇu", "Rādhikā-caraṇa-padma",
               "Saptadvīpa Dīpta Kôri’", "Śrī Guru-caraṇa-padma", "Śrī Rūpa Mañjarī-pada", "Śunô, He Rasika Jana", "Ṭhākura Vaiṣṇava-gaṇa",
               "Ṭhākura Vaiṣṇava-pada", "Yaśomatī-nandana"),
    dict(h="Sanskrit Verse Meter"),
    dict(p="Meters of verses having the same number of syllables are differentiated by the classification of two types of syllable: long (<i>guru</i>) and short (<i>laghu</i>). These are represented by these symbols:"),
    dict(lines=["ᴗ = short syllables", "— = long syllables,", "ᴏ = when either a short or a long syllable may take place in a particular meter."]),
    dict(h3="Verses with lines of 8 syllables"),
    dict(lines=["<b>Anuṣṭubh:</b>", "1st and 3rd lines: ᴏᴏᴏᴏᴗ———", "2nd and 4th lines: ᴏᴏᴏᴏᴗ—ᴗ—"]),
    songs_list("Śrī Jagannāthāṣṭakam (9th verse)", "Śrī Keśavācāryāṣṭakam", "Śrī Śikṣāṣṭakam (3rd and 7th verses)",
               "Śrī Śrī Rādhā-vinoda-bihāri-tattvāṣṭakam", "Śrī Upadeśāmṛta (2nd, 3rd, and 4th verses)", "Most Bhagavad-gītā verses"),
    dict(h3="Verses with lines of both 10 and 11 syllables"),
    dict(lines=["<b>Sundarī:</b>", "1st and 3rd lines: ᴗᴗ—ᴗᴗ—ᴗ—ᴗ—", "2nd and 4th lines: ᴗᴗ——ᴗᴗ—ᴗ—ᴗ—"]),
    songs_list("Śrī Śikṣāṣṭakam (4th, 5th, and 6th verses)"),
    dict(h3="Verses with lines of 11 syllables"),
    dict(lines=["<b>Upajāti:</b> ᴏ — ᴗ — — / ᴗ ᴗ — ᴗ — —"]),
    songs_list("Śrī Govardhanāṣṭakam", "Śrī Gurvaṣṭakam", "Śrī Kṛṣṇa-nāmāṣṭakam (4th verse)", "Śrī Navadvīpāṣṭakam", "Śrī Vṛndā-devyāṣṭakam",
               "Śrī Vṛndāvanāṣṭakam", "The larger verses appearing in Bhagavad-gītā"),
    dict(lines=["<b>Svāgatā:</b> — ᴗ — / ᴗ ᴗ ᴗ — ᴗ ᴗ — —"]),
    songs_list("Śrī Kuñja-bihāryāṣṭakam"),
    dict(lines=["<b>Rathoddhatā:</b> — ᴗ — / ᴗ ᴗ ᴗ — ᴗ — ᴗ —"]),
    songs_list("Śrī Kṛṣṇa-nāmāṣṭakam (7th verse)", "Śrī Rādhā Prārthanā (2nd, 3rd, and 4th verses)"),
    dict(lines=["<b>Rājahaṁsī:</b> ᴗ ᴗ ᴗ — ᴗ — / — ᴗ — ᴗ —"]),
    songs_list("Śrī Gopī-gīta"),
    dict(h3="Verses with lines of 12 syllables"),
    dict(lines=["<b>Indravaṁśā:</b> — — ᴗ — — ᴗ ᴗ — ᴗ — ᴗ —"]),
    songs_list("Śrī Śikṣāṣṭakam (8th verse)"),
    dict(lines=["<b>Bhujaṅga-prayātaṁ:</b> ᴗ — — ᴗ — — ᴗ — — ᴗ — —"]),
    songs_list("Śrī Dāmodarāṣṭakam"),
    dict(lines=["<b>Toṭaka:</b> ᴗ ᴗ — ᴗ ᴗ — ᴗ ᴗ — ᴗ ᴗ —"]),
    songs_list("Śrī Godruma-candra-bhajanopadeśaḥ", "Śrī Madhurāṣṭakam", "Śrī Prabhupāda-padma-stavakaḥ", "Śrī Vrajarāja-sutāṣṭakam"),
    dict(h3="Verses with lines of 14 syllables"),
    dict(lines=["<b>Vasanta-tilakā:</b> — — ᴗ — ᴗ ᴗ ᴗ — / ᴗ ᴗ — ᴗ — —"]),
    songs_list("Śrī Brahmā-saṁhita (Verses 29–55)", "Śrī Gāndharvā-Samprārthanāṣṭakam", "Śrī Lalitāṣṭakam", "Śrī Śikṣāṣṭakam (2nd verse)",
               "Śrī Upadeśāmṛta (5th, 6th, 7th, and 8th verses)"),
    dict(h3="Verses with lines of 15 syllables"),
    dict(lines=["<b>Mālinī:</b> ᴗ ᴗ ᴗ ᴗ ᴗ ᴗ — — / — ᴗ — — ᴗ — —"]),
    songs_list("Śrī Govardhana-vāsa-prārthanā-daśakam", "Śrī Kṛṣṇa-nāmāṣṭakam (5th verse)", "Śrī Rādhā-kuṇḍāṣṭakam",
               "Śrī Rādhā-prārthanā (1st verse)", "Śrī Śyāma-kuṇḍāṣṭakam"),
    dict(lines=["<b>Tūṇaka:</b> — ᴗ — ᴗ — ᴗ — ᴗ — ᴗ — ᴗ — ᴗ —"]),
    songs_list("Śrī Kṛṣṇa-candrāṣṭakam", "Śrī Rādhikāṣṭakam", "Śrī Yamunāṣṭakam"),
    dict(h3="Verses with lines of 16 syllables"),
    dict(lines=["<b>Pañca-cāmara:</b> ᴗ — ᴗ — ᴗ — ᴗ — ᴗ — ᴗ — ᴗ — ᴗ —"]),
    songs_list("Śrī Nanda-nandanāṣṭakam", "Śrī Rādhā-kṛpā-kaṭākṣa-stotram"),
    dict(h3="Verses with lines of 17 syllables"),
    dict(lines=["<b>Mandākrāntā:</b> — — — — / ᴗ ᴗ ᴗ ᴗ ᴗ — / — ᴗ — — ᴗ — —"]),
    songs_list("Śrī Upadeśāmṛta (11th verse)"),
    dict(lines=["<b>Śikhariṇī:</b> ᴗ — — — — — / ᴗ ᴗ ᴗ ᴗ ᴗ — — ᴗ ᴗ ᴗ —"]),
    songs_list("Śrī Brahmā-saṁhita (Verse 56 [renumbered in this book as Verse 28])", "Śrī Jagannāthāṣṭakam", "Śrī Kṛṣṇa-nāmāṣṭakam (3rd verse)",
               "Śrī Manaḥ-śikṣā", "Śrī Nityānandāṣṭakam"),
    dict(h3="Verses with lines of 19 syllables"),
    dict(lines=["<b>Śārdūla-vikrīḍita:</b> — — — ᴗ ᴗ — ᴗ — ᴗ ᴗ ᴗ— / — — ᴗ — — ᴗ —"]),
    songs_list("Śrī Daśāvatāra-stotram (12th verse)", "Śrī Kṛṣṇa-nāmāṣṭakam (6th verse)", "Śrī Ṣaḍ-gosvāmyaṣṭakam", "Śrī Śikṣāṣṭakam (1st verse)",
               "Śrī Upadeśāmṛta (9th and 10th verses)"),
    dict(p="For more on Bengali and Sanskrit meters, please visit: <a href=\"https://www.gaudiyakirtan.com/meters\">www.gaudiyakirtan.com/meters</a>"),
])

bvt = dict(title="Songs of Śrīla Bhaktivinoda Ṭhākura in this book", where="Appendix", blocks=[
    dict(p="Songs of Śrīla Bhaktivinoda Ṭhākura that appear in this edition of Śrī Gauḍīya Gīta-guccha, by the book of his in which each was published."),
    dict(h="Śaraṇāgati"), dict(p="(comprised of fifty songs, published in 1893)"),
    dict(h3="Introductory song"), songs_list("Śrī Kṛṣṇa-Caitanya Prabhu Jīve Dayā Kôri’"),
    dict(h3="Songs from the section named ‘Dainya’"), songs_list("Āmāra Jīvana", "(Prabhu He!) Emôna Durmati"),
    dict(h3="Songs from the section named ‘Ātma-nivedana’"), songs_list("Mānasa, Deha, Geha", "‘Āmāra’ Bôlite Prabhu", "Nivedana Kôri Prabhu", "Ātma-nivedana"),
    dict(h3="Songs from the section named ‘Goptṛtve-Varaṇa’"), songs_list("Ki Jāni Ki Bale", "Sarvasva Tomāra", "Tumi Sarveśvareśvara"),
    dict(h3="Song from the section named ‘‘Avaśya Rakṣibe Kṛṣṇa’ – Viśvāsa Pālana’"), songs_list("Ekhôna Bujhinu Prabhu"),
    dict(h3="Songs from the section named ‘Bhakti-Anukūla-Mātra Kāryera Svīkāra’"), songs_list("Tuwā Bhakti-anukūla", "Śuddha-bhakata", "Rādhā-kuṇḍa-taṭa"),
    dict(h3="Song from the section named ‘Bhakti-Pratikūla-Bhāva Varjanāṅgīkāra’"), songs_list("Tuwā Bhakti-pratikūla"),
    dict(h3="Songs from the section named ‘Bhajana-lālasā’"),
    songs_list("Hari He! Prapañce Pôḓiyā", "Hari He! Arthera Sañcaye", "Hari He! Bhajane Utsāha", "Hari He! Dāna-pratigraha", "Hari He! Saṅga-doṣa-śūnya",
               "Hari He! Nīra-dharma-gata", "Ohe! Vaiṣṇava Ṭhākura", "Hari He! Tomāre Bhuliyā", "Hari He! Śrī Rūpa Gosā̃i", "Gurudeva! Baḍô Kṛpā Kôri’",
               "Gurudeva! Kṛpā-bindu Diyā", "Gurudeva! Kabe Mora Sei Dina Ha’be?", "Gurudeva! Kabe Tava Karuṇā Prakāśe"),
    dict(h3="Songs from the section named ‘Siddhi-Lālasā’"), songs_list("Kabe Gaura-vane", "Dekhite Dekhite", "Vṛṣabhānu-sutā"),
    dict(h3="Songs from the section named ‘Vijñapti’"), songs_list("Kabe Habe Bôlô"),
    dict(h="Gītāvalī"), dict(p="(comprised of seventy songs, published in 1893)"),
    dict(h3="Songs from the section named ‘Aruṇodaya-kīrtana’"), songs_list("Udilô Aruṇa", "Jīva Jāgô Jīva Jāgô"),
    dict(h3="Songs from the section named ‘Ārati-kīrtana’"), songs_list("Śrī Gaura-ārati", "Śrī Yugala-ārati", "Śrī Surabhi-kuñjera Śrī Bhoga-ārati"),
    dict(h3="Songs from the section named ‘Prasāda-sevāya’"),
    songs_list("Śarīra Avidyā-jāl", "Eka-dina Śāntipure", "Śacīra Aṅgane Kabhu", "Śrī Caitanya Nityānanda", "Eka-dina Nilācale", "Rāma-Kṛṣṇa Gocāraṇe"),
    dict(h3="Songs from the section named ‘Śrī Nagara-kīrtana’"),
    songs_list("Nadīya-Godrume", "Gāya Gorā Madhura Svare", "Rādhā-Kṛṣṇa Bôl Bôl", "Gāya Gorācā̃da Jīvera Tare", "Aṅga-upāṅga-astra-pārṣada Saṅge",
               "Nitai Ki Nāma Eneche Re", "Hari Bôle Modera Gaura Elo"),
    dict(h3="Songs from the section named ‘Śrīman Mahāprabhura Śata-nāma’"),
    songs_list("Jaya Godruma-pati Gorā", "Kali-yuga-pāvana", "Kṛṣṇa-Caitanya Advaita Prabhu Nityānanda"),
    dict(h3="Songs from the section named ‘Śrī Kṛṣṇera Viṁśottara-śata-nāma’"),
    songs_list("Kṛṣṇa Govinda Hare", "Rādhā-Vallabha, Mādhava", "Rādhā-Mādhava Kuñja-Bihārī", "Rādhā-Vallabha, Rādhā-Vinoda", "Jaya Yaśodā-nandana Kṛṣṇa"),
    dict(h3="Songs from the section named ‘Śrī Nāma-kīrtana’"), songs_list("Yaśomatī-nandana", "‘Dayāla Nitāi Caitanya’ Bôle", "Bol Hari Bol"),
    dict(h3="Songs from the section named ‘Śreya-nirṇaya’"), songs_list("Āra Kenô Māyā-jāle"),
    dict(h3="Songs from the section named ‘Bhajana-gīta’"), songs_list("Bhajô Re Bhajô Re Āmāra Mana", "Bhāvô Nā Bhāvô Nā, Mana"),
    dict(h3="Songs from the section named ‘Śrī Nāmāṣṭaka’"), songs_list("Jaya Jaya Harināma", "Harināma Tuwā Aneka Svarūpa", "Nārada Muni"),
    dict(h3="Songs from the section named ‘Śrī Rādhāṣṭaka’"),
    songs_list("Rādhikā-caraṇa-padma", "Ramaṇī-śiromaṇi", "Varaja-vipine", "Śata-koṭi Gopī", "Rādhā-bhajane Ĵadi"),
    dict(h3="Songs from the section named ‘Śrī Śikṣāṣṭaka’"),
    songs_list("Pīta-varaṇa Kali-pāvana Gorā", "Tuhũ Dayā-sāgara", "Śrī Kṛṣṇa-kīrtane Ĵadi", "Prabhu Tava Pada-ĵuge", "Anādi Karama-phale", "Aparādha-phale Mama"),
    dict(h="Kalyāṇa-kalpataru"), dict(p="(comprised of sixty-two songs, published 1880)"),
    dict(h3="Part 2 – Upalabdhi · Song from the section named ‘Nirbeda’"), songs_list("Durlabha Mānava-janma Labhiyā Saṁsāre"),
    dict(h3="Part 3 – Ucchavāsa · Songs from the section named ‘Prārthanā Dainyamayī’"),
    songs_list("Kabe Śrī Caitanya More", "Āmi Tô’ Durjana", "Bhavārṇave Pa’ḓe Mora", "Viṣaya-vāsanā-rūpa", "Āmāra Samāna Hīna"),
    dict(h3="Songs from the section named ‘Prārthanā Lālasāmayī’"),
    songs_list("Hari Hari! Kabe Mora Ha’be Henô Dina", "Kabe Mui Vaiṣṇava Cinibô", "Kṛpā Karô Vaiṣṇava Ṭhākura", "Kabe Ha’be Henô Daśā Mora",
               "Hā Hā Mora Gaura-kiśora", "Hā Hā Kabe Gaura-Nitāi", "Kabe Āhā Gaurāṅga Bôliyā"),
    dict(h3="Songs from the section named ‘Vijñapti’"),
    songs_list("Gopīnātha, Mama Nivedana Śunô", "Gopīnātha, Ghucāo Saṁsāra-jvālā", "Gopīnātha, Āmāra Upāya Nāi", "Śrī-Rādhā-Kṛṣṇa-pada-kamale"),
    dict(h3="Songs from the section named ‘Ucchavāsa-kīrtana’"),
    songs_list("Kali-Kukkura-Kadana", "Vibhāvarī Śeṣa", "Janama Saphala Tā’ra", "Śunô, He Rasika Jana", "Yamunā-puline"),
    dict(h="Śrī Śrī Gīta-mālā"), dict(p="(comprised of eighty songs, published in 1893)"),
    dict(h3="Songs from the section named ‘Siddhi-Lālasā’"),
    songs_list("Kabe Gaura-Vane", "Dekhite Dekhite", "Pālya-Dāsī Kôri", "Cintāmaṇi-May", "Vṛṣabhānu-Sutā", "Śrī Kṛṣṇa-Virahe"),
])

# ---------- Songs Index (pages 443–447): first lines and refrains, each opening its song ----------
def songs_index(songs):
    import unicodedata
    norm = lambda t: re.sub(r"[^a-z]", "", unicodedata.normalize("NFKD", t.lower().replace("_a", "a")).encode("ascii", "ignore").decode())
    entries = []      # (letter, text, page)
    for bp in range(443, 448):
        cols = {0: [], 1: []}
        for l in lines(bp):
            t = "".join(s["text"] for s in l["spans"]).replace("\u00a0", " ").strip()
            if l["y"] < 36 or l["y"] > 440 or l["f"].startswith("NouveauFLF"):
                continue
            col = 0 if l["x"] < 170 else 1
            if l["f"].startswith("Georgia"):
                cols[col].append(("letter", t)); continue
            m = re.match(r"(.*?)[\s.…]*?\.{2,}[\s.]*(\d+)$", t) or re.match(r"(.*?)\s+(\d+)$", t)
            if m:
                cols[col].append(("e", re.sub(r"\s+", " ", m.group(1)).strip(" ."), int(m.group(2))))
        for col in (0, 1):
            entries += cols[col]
    out, letter = [], None
    for e in entries:
        if e[0] == "letter":
            out.append(dict(letter=e[1], items=[])); continue
        _, t, page = e
        k = norm(t)
        best = None
        for i, s_ in enumerate(songs):
            if abs(s_["page"] - page) > 1 and not (s_["page"] <= page and i + 1 < len(songs) and songs[i + 1]["page"] > page):
                continue
            txt = norm(" ".join([s_["title"]] + [" ".join(b.get("v", [])) for b in s_["blocks"]]))
            if k[:14] and k[:14] in txt:
                best = i; break
        if best is None:   # spelled a little differently: the closest title or first line among the songs on that page
            import difflib
            cands = [i for i, s_ in enumerate(songs) if s_["page"] == page] or \
                    [max((i for i, s_ in enumerate(songs) if s_["page"] <= page), default=0)]
            score = lambda i: max(difflib.SequenceMatcher(None, k, norm(x)[:len(k)]).ratio()
                                  for x in [songs[i]["title"]] + [(b.get("v") or [""])[0] for b in songs[i]["blocks"]])
            best = max(cands, key=score)
        if not out:
            out.append(dict(letter="", items=[]))
        out[-1]["items"].append(dict(t=t, p=page, id=best))
    return dict(title="Songs Index", where="From the back of the book",
                blocks=[dict(p="First lines and refrains of the songs, as listed at the back of the book. Tap a line to open its song.")] +
                       [dict(idx=g["items"], letter=g["letter"]) for g in out if g["items"]])

# ---------- each song's meter, from the Verse Meter Guide ----------
BENGALI = {"Fourteen syllable line of two divisions (Payār)": ("Payār", "payar", "14 syllables in two divisions"),
           "Short line of three divisions (Laghu Tripadī)": ("Laghu Tripadī", "laghu-tripadi", "20 syllables in three divisions"),
           "Long line of three divisions (Dīrgha Tripadī)": ("Dīrgha Tripadī", "dirgha-tripadi", "26 syllables in three divisions")}
def _key(t):
    import unicodedata
    t = unicodedata.normalize("NFKD", t.lower()).encode("ascii", "ignore").decode()
    t = re.sub(r"\((?:[^)]*verse[^)]*)\)", "", t, flags=re.I)
    t = re.sub(r"\b(sri|srila)\b", "", t)
    t = re.sub(r"[^a-z]", "", t).replace("j", "y").replace("w", "v")
    return re.sub(r"a(?=[^aeiou]|$)", "", t)
def find_song(songs, t, sanskrit=False):
    import difflib
    k = _key(t)
    # the guide sometimes names a song by its first line
    for i, s_ in enumerate(songs):
        fl = next((b["v"][0] for b in s_["blocks"] if b.get("v")), "")
        if _key(fl).startswith(k) and len(k) > 10 and not any(_key(x["title"]) == k for x in songs):
            return i
    SK = ("Sanskrit Stotras", "Sanskrit Songs", "Addendum")
    exact = [i for i, s_ in enumerate(songs) if _key(s_["title"]) == k]
    if len(exact) > 1:      # e.g. Śrī Gurvāṣṭakam: the Sanskrit stotra, or its Bengali rendition
        pref = [i for i in exact if (songs[i]["part"] in SK) == sanskrit]
        if pref: return pref[0]
    keys = [_key(s_["title"] + " " + s_.get("sub", "")) for s_ in songs]
    tkeys = [_key(s_["title"]) for s_ in songs]
    for i, x in enumerate(tkeys):
        if x == k: return i
    for i, x in enumerate(tkeys):
        if len(k) > 7 and (x.startswith(k) or k.startswith(x) and len(x) > 7): return i
    best = max(range(len(songs)), key=lambda i: difflib.SequenceMatcher(None, k, tkeys[i]).ratio())
    return best if difflib.SequenceMatcher(None, k, tkeys[best]).ratio() > 0.8 else None
def add_meters(songs):
    name = anchor = desc = None
    for s_ in songs:
        s_.pop("meter", None)
    missed, fuzzy = [], []
    for b in meter["blocks"]:
        if "h3" in b and b["h3"] in BENGALI:
            name, anchor, desc = BENGALI[b["h3"]]; b["id"] = anchor
        elif "lines" in b and b["lines"][0].startswith("<b>"):
            name = re.sub(r"</?b>", "", b["lines"][0]).split(":")[0].strip()
            anchor = re.sub(r"[^a-z]", "-", __import__("unicodedata").normalize("NFKD", name.lower()).encode("ascii", "ignore").decode()).strip("-")
            m = re.search(r"lines of (.*?) syllables", prev_h3 or "")
            desc = f"lines of {m.group(1)} syllables" if m else ""
            b["id"] = anchor
        if "h3" in b:
            prev_h3 = b["h3"]
        if "songs" in b and name:
            for t in b["songs"]:
                if t.startswith(("Most ", "The larger")): continue
                i = find_song(songs, t, sanskrit=anchor not in ("payar", "laghu-tripadi", "dirgha-tripadi"))
                if i is not None and _key(songs[i]["title"]) != _key(t): fuzzy.append((t, songs[i]["title"]))
                if i is None: missed.append(t); continue
                note = re.search(r"\(([^)]*verse[^)]*)\)", t, re.I)
                songs[i].setdefault("meter", []).append(dict(n=name, a=anchor, d=desc, v=note.group(1) if note else ""))
    if missed: print("meter guide titles not matched:", missed)
    for f_ in fuzzy: print("  meter title", f_[0], "->", f_[1])
prev_h3 = None

d = json.load(open(OUT))
add_meters(d["songs"])
d["front"] = [f for f in d.get("front", []) if f.get("where") != "From the back of the book" and f.get("where") != "Appendix"]
d["front"] += [up1, up2, pron, meter, bvt, songs_index(d["songs"])]
json.dump(d, open(OUT, "w"), ensure_ascii=False, separators=(",", ":"))
for f in d["front"]:
    print(f["title"], len(f["blocks"]))
for b in up1["blocks"][:4] + up2["blocks"][-3:]:
    print("  ", b)
