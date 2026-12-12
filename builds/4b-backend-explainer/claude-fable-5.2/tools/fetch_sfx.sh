#!/bin/sh
# Download the Kenney CC0 sound packs used by the mix into assets/sfx_src/<pack>/ (skips packs already present).
# Uses the same "Continue without donating" download link the asset page offers.
set -e
cd "$(dirname "$0")/.."
UA="Mozilla/5.0 (Macintosh)"
for p in interface-sounds impact-sounds ui-audio; do
  d="assets/sfx_src/$p"
  if [ -d "$d/Audio" ]; then echo "have $p"; continue; fi
  mkdir -p "$d"
  id=$(printf 'assets/%s' "$p" | xxd -p | tr -d '\n')
  url=$(curl -sL -A "$UA" -e "https://kenney.nl/assets/$p" "https://kenney.nl/download-link/$id" | python3 -I -c "import json,sys; print(json.load(sys.stdin).get('url',''))")
  [ -n "$url" ] || { echo "could not get a download link for $p — download it by hand from https://kenney.nl/assets/$p"; exit 1; }
  curl -sL -A "$UA" -o "$d/$p.zip" "$url"
  (cd "$d" && unzip -qo "$p.zip")
  echo "fetched $p ($(find "$d" -name '*.ogg' | wc -l | tr -d ' ') sounds)"
done
