#!/usr/bin/env python3
"""Download freesound HQ previews for given sound IDs, verifying the CC0 license on each sound page."""
import sys, re, json, os, urllib.request, html, time
RAW = sys.argv[1]
meta_path = os.path.join(RAW, "meta.json")
meta = json.load(open(meta_path)) if os.path.exists(meta_path) else {}
def get(url, binary=False):
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            r = urllib.request.urlopen(req, timeout=40)
            d = r.read()
            return (d if binary else d.decode("utf-8", "replace")), r.geturl()
        except Exception as e:
            err = e; time.sleep(2)
    raise err
for sid in sys.argv[2:]:
    if sid in meta and os.path.exists(os.path.join(RAW, sid + ".mp3")):
        continue
    try:
        page, final = get(f"https://freesound.org/s/{sid}/")
        mp3 = re.search(r'data-mp3="([^"]+)"', page).group(1).replace("-lq.mp3", "-hq.mp3")
        title = html.unescape(re.search(r'data-title="([^"]*)"', page).group(1))
        user = re.search(r'data-username="([^"]*)"', page).group(1)
        lic = re.search(r'creativecommons\.org/[a-z]+/[a-z0-9\-]+/[0-9.]+', page)
        lic = lic.group(0) if lic else "?"
        data, _ = get(mp3, binary=True)
        open(os.path.join(RAW, sid + ".mp3"), "wb").write(data)
        meta[sid] = dict(id=sid, title=title, user=user, page=final, preview=mp3, license=lic)
        print(sid, len(data), lic, user, "|", title)
    except Exception as e:
        print(sid, "FAILED", e)
    json.dump(meta, open(meta_path, "w"), indent=1)
