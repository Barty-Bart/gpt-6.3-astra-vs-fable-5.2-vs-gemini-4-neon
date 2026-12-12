#!/usr/bin/env python3
"""Search freesound.org for CC0 sounds (HTML search page, CC0 license filter) and list results."""
import sys, re, urllib.request, urllib.parse, html
def search(q, extra=""):
    f = 'license:"Creative Commons 0"' + (" " + extra if extra else "")
    url = "https://freesound.org/search/?" + urllib.parse.urlencode({"q": q, "f": f, "s": "Downloads (most first)"})
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    page = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")
    out = []
    for m in re.finditer(r'<div\s+class="bw-player".*?>', page, re.S):
        tag = m.group(0)
        g = lambda k: html.unescape((re.search(k + r'="([^"]*)"', tag) or [None, ""])[1])
        out.append((g("data-sound-id"), float(g("data-duration") or 0), g("data-title"), g("data-mp3"), g("data-num-downloads"), g("data-username")))
    return out
if __name__ == "__main__":
    for q in sys.argv[1:]:
        extra = ""
        if "|" in q: q, extra = q.split("|", 1)
        print(f"## {q}  [{extra}]")
        for r in search(q, extra):
            print(f"{r[0]:>8} {r[1]:7.2f}s  {r[2][:60]:60}  {r[3]}")
