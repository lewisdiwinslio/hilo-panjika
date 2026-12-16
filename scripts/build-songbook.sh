#!/bin/sh
# Rebuild data/songs.json from the book's PDF: songs, front readings, back readings, and the map from the
# previous numbering (so lists saved on phones keep their songs).
set -e
PDF="$1"; HERE="$(cd "$(dirname "$0")" && pwd)"; OUT="$HERE/../data/songs.json"
TMP="$(mktemp -d)"; cd "$TMP"
python3 "$HERE/extract-songs.py" "$PDF"
python3 "$HERE/extract-front.py" "$PDF" songs.json > /dev/null
python3 "$HERE/extract-back.py" "$PDF" songs.json > /dev/null
python3 "$HERE/renumber.py" "$OUT" songs.json
python3 "$HERE/extract-art.py" "$PDF" songs.json "$HERE/../images/book"   # the book's drawings and photographs (needs pymupdf)
cp songs.json "$OUT"
