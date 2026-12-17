# Hilo Pañjikā (hilo-panjika)

An offline phone app for the Śrī Caitanya Pañjikā (purebhakti.com) dates for Hilo, Hawaiʻi: the next Ekādaśī with its
pāraṇa (break-fast) window, today's tithi with sunrise and sunset, and the coming festivals and appearance and
disappearance days. Each fast has "Add to Google Calendar" links, so the phone's calendar sends the reminders.

GitHub Pages serves it at https://lewisdiwinslio.github.io/hilo-panjika/. In Chrome on Android: ⋮ menu → Add to Home screen.

## How the dates stay current
- `data/hilo.json` holds the dates. `.github/workflows/update-calendar.yml` runs every Monday (and by hand from the
  Actions tab): `scripts/fetch-calendar.mjs` opens the purebhakti.com calendar, chooses −10:00 Hawaii, then Hilo, reads
  the table with `scripts/parse.mjs`, and commits the file only when the dates changed. If the page can't be read or the
  result looks wrong, the saved dates are kept.
- The app shows the copy saved on the phone at once, then looks for a newer one. "Refresh dates" checks by hand.
- `sw.js` lets the app open with no connection; offline it shows the last dates it saved.
- `scripts/make-ics.mjs` also writes two calendar feeds to subscribe to: `data/hilo-fasts.ics` (fasts and pāraṇa) and `data/hilo-all.ics` (everything).
- If the dates haven't been checked for 14 days, the app says so.

## Files
`index.html` the app · `songbook.js` and `study.js` its tabs · `sw.js` offline · `manifest.webmanifest` + `icons/` home-screen install ·
`scripts/` the weekly fetch · `test/parse.test.mjs` parser tests (`npm test`).

## Songbook
The Songbook tab holds all 281 songs and prayers of *Śrī Gauḍīya Gīti-guccha*, 7th edition (2016), as the book sets
them out: Jaya-dhvani, the Maṅgalācaraṇa as one prayer with its headings, the glories of mahā-prasāda, and every song:
verses with the book's
indentation, English translations, notes and source references, with search (diacritics and hyphens ignored; a page number such as 243 or "p 26" finds what is printed on that page), saved songs,
text size and an English on/off switch. It works offline and keeps the screen awake while a song is open.
- Contents: the button by the search box names the part you're in and opens the book's parts and sections.
- My kīrtana list: songs in your own order; Next and Previous follow it; "Copy link to share" makes a `#list-…` link
  that opens the same list on someone else's phone.
- Readings from the book: the Introduction and "How to Perform Kīrtana" (`scripts/extract-front.py`); the two Śrī
  Upadeśāvalīs, the Pronunciation Guide, the Verse Meter Guide and the list of Śrīla Bhaktivinoda Ṭhākura's songs
  and the Songs Index (`scripts/extract-back.py`). Each song shows its meter from the Verse Meter Guide, linked to that meter. Song titles in the guides and every line of the index open their songs.
- Footnotes keep their sung lines (for example what to sing after "Bhāi-re! Śarīra Avidyā-jāla").
- On the calendar, a day's panel lists songs by or about that day's personality, or for the festival.

`data/songs.json` is made from the book's PDF (free from purebhakti.com) by `scripts/extract-songs.py`, which reads the
book's fonts to tell titles, verses and translations apart. Rebuild everything with
`sh scripts/build-songbook.sh Gaudiya-Giti-guccha.pdf`; it also maps the previous song numbers to the new ones
(`scripts/renumber.py`) so lists saved on phones keep their songs. Checked against the book's Contents and Songs Index:
every listed song and first line is in the app.

Text © 2013 Gauḍīya Vedānta Publications, used under the Creative Commons Attribution-NoDerivatives 4.0 license
(https://creativecommons.org/licenses/by-nd/4.0/), unchanged. The book's design, photos and art are not included.

## Study

The Study tab (`study.js`) looks up verses and searches Śrīla Prabhupāda's books together with the songbook.
- Type a reference (BG 2.47, SB 1.2.6, CC Madhya 22.1, Bs 5.1; Enter opens it) or words. Sanskrit can be typed with or
  without diacritics or hyphens (karmany evadhikaras te); English words search every translation and the songbook, and
  the purports of the books saved on the phone.
- A verse shows its Devanāgarī or Bengali (the देव / বাং button hides it), roman text, synonyms, translation and purport;
  the purports that cite it and the verses its purport cites; the songs that cite it; verses that share its rarer
  words; and its page on Vedabase Original. Swipe for the next verse. Browse by book, canto or līlā, and chapter.
- A reference to a book not in the library (Brahma-saṁhitā, the Bhāgavatam after the Tenth Canto) shows where to read
  it and the purports that cite it. Source references under the songbook's verses have a "Look up ›" link.
- The books are the original editions: Bhagavad-gītā As It Is (1972), Śrīmad-Bhāgavatam Cantos 1–10 and Śrī
  Caitanya-caritāmṛta (1975), © The Bhaktivedanta Book Trust International, used with permission. The "Fetch books"
  Action downloads the books in `scripts/books.json` (the Vedabase Original ePubs from vedabase.cc, and books from
  purebhakti.com) onto the unpublished `books-src` branch; `python3 scripts/build-books.py books-src` (after cloning that
  branch) writes `data/study/`: one file per volume, `index.json` (every verse's roman text and translation, and which
  purports cite which verse) and `files.json` (the files with their versions and download sizes).
- Śrīmad Bhagavad-gītā with Śrīla Viśvanātha Cakravartī Ṭhākura's Sārārtha-varṣiṇī (bhāvānuvāda) and Śrīla Bhaktivedānta
  Nārāyaṇa Gosvāmī Mahārāja's Sārārtha-varṣiṇī Prakāśikā-vṛtti (4th edition, 2015; © Gauḍīya Vedānta Publications,
  CC BY-ND 4.0, used unchanged and with permission): `data/study/gbg.json`, made from the book's PDF by
  `python3 scripts/build-gvp-bg.py books-src/gvp-bg.pdf` (run it before `build-books.py`, which adds it to the index).
  The PDF's Balaram-font text is converted to Unicode; its Devanāgarī is in a legacy font, so the verse shows As It Is's
  Devanāgarī when that book is on the phone. Each Gītā verse links to the same verse in the other edition.
- The Study page lists the library by main text (`scripts/catalog.json`, published as `data/study/catalog.json`): under
  each, the books that translate it, comment on it, summarise it or focus on part of it, with the portion they cover
  ("SB 10.21"). A chapter or verse of the main text lists the books on it; books not yet converted show as "coming".
  Śrīla Prabhupāda's Śrī Īśopaniṣad and Nectar of Instruction are verse books like the Gītā (`#v-iso-1`); his books in
  prose chapters (Nectar of Devotion, Kṛṣṇa, Teachings of Lord Caitanya, Teachings of Queen Kuntī …) open at `#b-nod`,
  `#b-nod-6`, and each Queen Kuntī chapter links to its verse of SB 1.8.
- The Books list folds like the songbook's parts: tap a main text to open its books (one at a time; the phone
  remembers which). Search results fold the same way, one part per book (verses and translations; purports, commentaries
  and chapters of the books on the phone; the songbook), and so do a verse's citations (cited in, verses quoted, verses
  with the same words). Three editions of the Gītā are linked verse by verse: As It Is, the Sārārtha-varṣiṇī edition, and
  Śrīla Śrīdhara Mahārāja's The Hidden Treasure of the Sweet Absolute (`data/study/sgita.json`, from its ePub by
  `scripts/build-scs-gita.py`; © Śrī Chaitanya Sāraswat Maṭh, used with permission). Prose books from PDFs (Essence of
  Bhagavad-gītā …) are made by `scripts/build-pdf-prose.py <id> <pdf>`, with each book's settings in its BOOKS table;
  SCS Math's ePubs are made by `scripts/build-epub-prose.py <id> <epub>`. The PDF converter judges each font's
  encoding from the letters it uses (Balaram, GaraScsm, Godavari, the Phyllis heading fonts, or Unicode — the same font
  name is encoded differently in different books), skips Devanāgarī and Bengali fonts and ornaments, joins drop caps to their words, and
  takes chapters titled "Verse One" … as the verses of a Bhāgavatam chapter (`'verses': 'sb-10.21'`), so Veṇu-gīta and
  Gopī-gīta link verse by verse to SB 10.21 and 10.31–32. Śikṣāṣṭaka and Part Two of The Golden Volcano link verse by
  verse to CC Antya 20, and each chapter of Rāya Rāmānanda Saṁvāda to the stretch of CC Madhya 8 it explains;
  the GVP Upadeśāmṛta, Essence of All Advice and Brahma-saṁhitā link to their verses too. Two SCS books are scans
  (Brahma-saṁhitā; Loving Search for the Lost Servant, whose text layer is poor OCR) and wait for a better source.
  run these before `build-books.py`, which adds what they made to the index and the catalogue.
- Readings for today: on a festival or a Vaiṣṇava's day the calendar's Today page shows "Readings for today" under
  "Songs for today", and each day's panel has "From the library". Festivals and the Lord's appearances have chosen
  chapters (`READINGS` in study.js: Janmāṣṭamī → SB 10.3 and Kṛṣṇa book's chapter 3, Gaura Pūrṇimā → CC Ādi 13 …);
  for a Vaiṣṇava, a few of the books they wrote (`AUTHORS`: the calendar's name for them → the catalogue's) and the
  chapters whose titles name them. It reads `data/study/titles.json` (every chapter title, 17 KB), not the index.
- Share (in a verse's or chapter's bar): a card image of the verse (its reference, the roman verse, the translation
  and the book's credit, in the look in use) to share or save, the page's link (it opens straight to that verse or
  chapter), or the text. In a chapter, select a passage first and the card is made of it.
- Glossary: `scripts/build-glossary.py books-src` gathers the glossaries of the GVP books (1,541 terms from 13 books;
  spellings that differ only by a space or hyphen, plurals and other names of the same thing are one entry, and "see …"
  inside a definition is a link)
  into `data/study/glossary.json`. In a verse or chapter, a term in italics that's in it is underlined (its first time
  on the page; a word written with diacritics is looked up too, since it can't be English, except the names on every
  page); tapping it shows each book's definition, the chapters named for it and "Find … in the books".
  Searching a term shows its entry first; "Glossary" on the Study page (`#gl`) lists every term A–Z with a filter. (Prabhupāda's purports from vedabase.cc have no italics, so their terms
  aren't marked.)
- Backup (foot of the Study page): one file with everything kept on the phone (`gg-…` and `hvc-…` in localStorage:
  saved things and notes, places, kīrtana lists, settings), shared or saved to Downloads; restoring joins it with
  what's there and reloads.
- Saved: the bookmark in a verse's or chapter's bar saves it with a note (and the passage selected, if any; a chapter
  keeps the place read). "Saved" on the Study page lists them, opens each where it was saved, and "Copy all, with
  notes" puts them on the clipboard for a class. They're kept on this phone (`gg-st-marks`), so copy them out now and
  then.
- Reading: the phone keeps your place in each chapter (`st-pos`) and the last page read (`st-last`), shown as
  "Continue reading" at the top of the Study page; a chapter opens where you left it. "Aa" in the reading bar steps the
  text size (`st-size`); a chapter with four or more sections has "In this chapter" to jump between them. A verse that
  a whole chapter is written on (Gopī-gīta, Śikṣāṣṭaka, Upadeśāmṛta …) lists it under "Chapters on this verse"
  (`ch` in the index). Searches match book and chapter titles too ("Books and chapters").
- `build-books.py` tidies the prose books' titles (line breaks, "FIRST CHAPTER", "Text 1 Uttama-bhakti"), drops
  portrait pages and publishers' lists, turns Vedabase's `\\` into line breaks, and drops citations of verses that
  can't exist in a book the library holds whole.
- Search within one book or one main text: a book, canto or līlā page has "Search in …", and so does each main text in
  the Books list (searching it with all the books under it). The search box then says where it's searching, with
  "All books ✕" to widen it again. A scope of up to four files is searched whole, purports and chapters included.
- Books open online as they're read. "Save offline" (or "Save everything") keeps them on the phone in their own cache,
  `panjika-study`, which app updates leave alone; the search index is kept once it's been fetched. A rebuilt file gets a
  new version in `files.json`, so phones fetch it again.
- Fonts: Noto Serif Devanagari and Noto Serif Bengali (SIL Open Font License).

## Looks

The app has three looks — Gallery (light, arched frame), Sandhyā (indigo and gold) and Pahari mount (ochre band, pink mount) —
defined as CSS variables on `html[data-look]` in `index.html`. "Surprise me" (the default) picks a new look each day, the same on
every phone, never the same two days running; the palette button chooses one to keep. Each look has its own paintings, listed in
`window.LOOKS.art` with their caption, crop focus and description. Festival days (Govardhana-pūjā, Gaura Pūrṇimā, Nityānanda
Trayodaśī, Janmāṣṭamī, Nandotsava, Rādhāṣṭamī) show their own painting, and songs in some parts of the book open with one.

Paintings come from the Cleveland Museum of Art's open-access collection (public domain, CC0), plus one public-domain
print of Śrī Gaurāṅga (Kolkata, 1895) from the Metropolitan Museum of Art. Each of the songbook's 21 parts has its own
painting (`window.LOOKS.parts`); paintings with `look: 'book'` appear only there. To add one: put its accession
number and crop (and `url` if it isn't from Cleveland) in `scripts/art.json` and push — the "Fetch paintings" Action downloads it into `images/art/` — then add it to
`window.LOOKS.art` and to the file list in `sw.js` (and change `CACHE`). Fonts are bundled in `fonts/` (Noto, SIL Open Font License).

The moon on each day is drawn from its tithi: each tithi is 12° of the moon's journey, Pūrṇimā is full and Amāvasyā new.

## Moonrise

`moon.js` works out moonrise and moonset for Hilo on the phone (Meeus lunar theory, SunCalc-style stepping). It matched
timeanddate.com's Hilo table for March 2027 to the minute. Days whose fast ends at moonrise (Gaura Pūrṇimā) show the time,
and every day's details show moonrise and moonset.

### Artwork from the book
`scripts/extract-art.py` (run by `build-songbook.sh`; needs `pip install pymupdf`) takes the book's 19 line drawings and
the 8 photographs of the guru-varga into `images/book/`. Each drawing is placed with the song it sits beside in the
book and credited to its artist as on the book's copyright page; the drawings and photographs are used with the
artists' and owners' permission. The photographs make the reading "Our guru-varga" and also appear on those
ācāryas' appearance and disappearance days in the calendar.

### Gestures
Swipe sideways on a tab's main page (the calendar, the song list, the Study page) for the next or previous tab;
on a song, a verse or a day's details, for the next or previous song, verse or day.

## The library's layout

The Study page's library can be arranged three ways (kept in `st-view`): **By text** (each main text with its
editions, commentaries, studies and Śrīla Prabhupāda's lectures on it), **By teacher** (matched on each book's
`by` in catalog.json, then grouped by kind) and **By kind** (translations, commentaries, summaries and studies,
original works, talks in book form, lectures). A verse page gathers everything on the verse in one "On this
verse" list: lectures, chapters on it, books on its chapter, cited in, verses quoted, the songbook, similar
verses. Saving offline and backup have their own page, `#off`.

## Hari-kathā of Śrīla Nārāyaṇa Gosvāmī Mahārāja

734 talks from purebhakti.com (Teachers › Bhakti Discourses), used with permission. The "Fetch purebhakti"
action keeps them on the `pb-src` branch with the Rays of the Harmonist PDFs; `scripts/build-harikatha.py
discourses.json` writes the `hk*` books, a year (or a few) each. Each talk keeps its place and date, its
purebhakti page, and the verses it quotes (`refs`); `build-books.py` turns those into `hk` in index.json, so a
verse page lists the talks that quote it. In the library they're under Nārāyaṇa Mahārāja (By teacher) and
Hari-kathā (By kind), and saved offline with their own button.

## Rays of the Harmonist

Six issues of the journal (Nos. 9–14, 2001–2004), from the PDFs on the `pb-src` branch, converted by
`build-pdf-prose.py rays<n> rays-<n>.pdf`. Each article comes from the issue's contents page (scripts/rays.json:
printed page, title, author); the pages are read column by column, pull-quotes and display type are left out, and
words broken at line ends are joined again where the other books use the joined word. The other issues can't be
used as they are: Nos. 1–3 and 5 lost their diacritic letters in the PDF, 6 and 7 use an unreadable font
encoding, and three are scans.

## Śrīla Prabhupāda's lectures

2,121 lecture transcripts from Vanisource (vanisource.org, part of Vanipedia), used with permission. The
"Fetch Vanisource" action (scripts/fetch-vanisource.py) keeps the pages on the `vani-src` branch, and
`scripts/build-lectures.py vanisource-lectures.json.gz` turns them into the `lec*` books: the Gītā in three
parts, the Bhāgavatam by canto (small cantos share a book), the Caitanya-caritāmṛta, The Nectar of Devotion,
Īśopaniṣad and Brahma-saṁhitā, and the other talks (festivals, initiations, arrivals) by year.

- Each lecture keeps its verse (and range), its recording and its Vanisource page. A lecture page shows the
  verse, a Listen player (online) and a link to Vanisource.
- `build-books.py` records the lectures in `index.json` as `lec` (a verse → the lectures on it), so every
  verse page has a "Śrīla Prabhupāda's lectures" part. Lectures are not counted in "Cited in".
- They are listed in the library under their own heading, and saved offline with their own button
  ("Save every book" leaves them out: they're about 14 MB).

## Open items

- **Ekādaśī readings:** link each named Ekādaśī fast to its own chapter. Candidates: *Ekādaśī-māhātmya: The Glories
  of Ekādaśī* (tr. Bhūmipati dāsa and Puṇḍarīka Vidyānidhi dāsa, Rasbihari Lal & Sons; a chapter per Ekādaśī) or
  *Śrī Mādhava-tithi* (Bhaktivedānta Daṇḍī Mahārāja). Needs the choice of book, permission and a clean digital copy.
- **Vanipedia:** waiting on permission.
- **More from Śrī Chaitanya Sāraswat Maṭh:** eight more of its ePubs are in (Golden Reflections, Heart and Halo, Home
  Comfort, Inner Fulfilment, In Search of the Original Source, Revealed Truth, The Divine Servitor, The Nectarean
  Glories of Śrī Nityānanda Prabhu).
- **SCS Brahma-saṁhitā and Loving Search for the Lost Servant:** only scans online (scsmath.org, gaudiyadarshan.com);
  ask Śrī Chaitanya Sāraswat Maṭh for the typeset files.
- **Ideas not yet started:** lighter offline saving (one main text at a time, sizes shown);
  chosen readings for festivals still without them (Jhūlana-yātrā, Snāna-yātrā).

### Śrīla Prabhupāda's conversations and letters
The "Fetch Vanisource conversations and letters" action keeps them on the branch `vm-src`;
`python3 scripts/build-talks.py vm-src/conversations.json.gz vm-src/letters.json.gz` makes the `cv*` books
(conversations, morning walks and interviews) and `lt*` books (letters), by year, and `scripts/talks.json`. Then
`build-books.py` adds them to the catalogue and finds the verses they quote (it reads Vanisource's "BG 9.10",
"CC Adi 1.7" style too), so each verse page lists "In Śrīla Prabhupāda's conversations and letters".

### More books from purebhakti.com

The rest of Gauḍīya Vedānta Publications' English books on purebhakti.com (scripts/books.json, ids `gvp-…`) are built by
`scripts/build-pdf-prose.py <id> books-src/gvp-<id>.pdf`, each with its settings in scripts/pdf-books.json: `bookmarks`
(chapters from the PDF's own bookmarks, to that depth, titled from the page's large text), `first` or `skip` (front matter
to drop), `title_size`, `drop_re` (running heads to drop) and `title_fix`. They are catalogued in scripts/catalog.json under
Works of the ācāryas, Talks of Śrīla Nārāyaṇa Gosvāmī Mahārāja, Lives, letters and remembrances, and Holy places and practice.
Three books aren't built: True Conception of Śrī Guru-tattva (scanned pages, no text), Nāmācārya Śrīla Haridāsa Ṭhākura and
The Daily Kīrtana Handbook (their text doesn't come out of the PDF).

### Hari-kathā by topic

A festival's "Read hari-kathā" (and a tithi's readings) on the calendar link to a purebhakti.com topic page. The
"Fetch purebhakti topics" action saves what each topic lists to the pb-src branch (tags.json);
`scripts/build-topics.py <pb-src>/tags.json` turns it into data/study/topics.json, and the day panel opens the list in
place: the talks that are in the Study library open there and work offline, the others open on purebhakti.com.


### Śrīla Prabhupāda on a topic (Vaniquotes)

Vaniquotes (vaniquotes.org, Vanipedia; used with permission) gathers Śrīla Prabhupāda's words by topic. The "Fetch
Vaniquotes" action saves every page to the vq-src branch; `scripts/build-vaniquotes.py <vq-src>/vaniquotes.json.gz` writes
data/vq (topics, and the quotes in files of 250, each with where its source opens in the app: a verse, or a lecture,
conversation or letter matched by its date). Study search lists the topics that match; a topic's page shows its quotes,
25 at a time. Online only: about 30 MB in all.
