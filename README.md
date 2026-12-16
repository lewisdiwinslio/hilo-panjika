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

The Study tab (`study.js`) looks up verses and searches the library together with the songbook.
- Type a reference (BG 2.47, Gita 18.66, SB 10.31.1, CC Ādi 1.7; Enter opens it) or words. Sanskrit can be typed with or
  without diacritics or hyphens (karmany evadhikaras te), or in Devanāgarī; English searches the songbook's translations.
- A verse shows its Devanāgarī (the देव button hides it) and roman text, a link to its translation and purport on
  Vedabase, the songs that quote or cite it, and verses that share its rarer words. Swipe for the next verse.
- A reference to a book not yet in the library shows its Vedabase link and the songbook songs that cite it. Source
  references under the songbook's verses have a "Look up ›" link to the same page.
- Books are files in `data/study/`, listed in `LIB` at the top of `study.js`. "Save offline" keeps one on the phone
  (in its own cache, `panjika-study`, which app updates leave alone); change its `v` when the file is rebuilt.
- `data/study/bg.json`: the Sanskrit of the Bhagavad-gītā, from the public-domain [gita/gita](https://github.com/gita/gita)
  dataset (Unlicense; its translations are not used), made by `scripts/build-study.py`, which also writes the
  transliteration and regroups chapter 1 from 1.20 on to the numbering of the Gauḍīya editions (1.21–22, 1.32–35,
  1.37–38, ending at 1.46). Fonts: Noto Serif Devanagari (SIL Open Font License).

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
Swipe sideways on a song for the next or previous song, and in a day's details for the next or previous day.
