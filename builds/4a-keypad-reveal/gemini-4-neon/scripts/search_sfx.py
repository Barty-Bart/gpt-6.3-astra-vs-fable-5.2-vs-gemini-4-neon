import html
import json
import re
import urllib.parse
import urllib.request

HEADERS = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"}


def fetch(url):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=15) as r:
        return r.read().decode("utf-8", "ignore")


def search_freesound(query, limit=6):
    url = (
        "https://freesound.org/search/?q="
        + urllib.parse.quote(query)
        + "&f="
        + urllib.parse.quote('license:"Creative Commons 0"')
    )
    data = fetch(url)
    links = list(dict.fromkeys(re.findall(r"/people/[^\"'<> ]+/sounds/\d+/", data)))[:limit]
    results = []
    for link in links:
        purl = "https://freesound.org" + link
        try:
            pdata = fetch(purl)
            title_m = re.search(r"<title>(.*?)</title>", pdata, re.S)
            mp3_m = re.search(r"https://cdn\.freesound\.org/previews/[^\"'<>]+-hq\.mp3", pdata)
            ogg_m = re.search(r"https://cdn\.freesound\.org/previews/[^\"'<>]+-hq\.ogg", pdata)
            lic = "CC0" if "creativecommons.org/publicdomain/zero" in pdata else "OTHER"
            dur_m = re.search(r'data-duration="([^"]+)"', pdata)
            title = html.unescape(title_m.group(1).strip()) if title_m else "?"
            results.append(
                {
                    "license": lic,
                    "duration": dur_m.group(1) if dur_m else "?",
                    "title": title,
                    "page_url": purl,
                    "mp3_url": mp3_m.group(0) if mp3_m else None,
                    "ogg_url": ogg_m.group(0) if ogg_m else None,
                }
            )
        except Exception as e:
            results.append({"page_url": purl, "error": str(e)})
    return results


def main():
    queries = {
        "metal_tick": "metal tick click",
        "ratchet": "ratchet click",
        "short_whoosh": "short whoosh",
        "plug_snap": "plug in click",
        "mech_switch": "mechanical switch",
    }
    all_res = {}
    for cat, q in queries.items():
        print(f"\n=== {cat}: {q} ===")
        res = search_freesound(q, 5)
        all_res[cat] = res
        for r in res:
            if "error" in r:
                print("  ERR:", r)
            else:
                print(
                    f"  [{r['license']}] {r['duration']}s | {r['title']}\n"
                    f"     page: {r['page_url']}\n"
                    f"     mp3 : {r['mp3_url']}"
                )
    with open("sfx_candidates.json", "w") as f:
        json.dump(all_res, f, indent=2)


if __name__ == "__main__":
    main()
