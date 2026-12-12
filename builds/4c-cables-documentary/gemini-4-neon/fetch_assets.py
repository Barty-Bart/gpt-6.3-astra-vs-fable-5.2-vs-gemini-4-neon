#!/usr/bin/env python3
"""Fetch local offline copies of Three.js, Natural Earth 110m GeoJSON, and editorial fonts."""
import os
import re
import urllib.request

ROOT = os.path.dirname(os.path.abspath(__file__))
VENDOR = os.path.join(ROOT, "vendor")
FONTS = os.path.join(VENDOR, "fonts")
os.makedirs(FONTS, exist_ok=True)

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    )
}


def download(url: str, dest: str) -> None:
    print(f"Downloading {url} -> {os.path.relpath(dest, ROOT)}")
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = resp.read()
    with open(dest, "wb") as f:
        f.write(data)
    print(f"  saved {len(data):,} bytes")


def fetch_google_fonts() -> None:
    css_url = (
        "https://fonts.googleapis.com/css2?"
        "family=Fraunces:ital,opsz,wght@0,9..144,600;0,9..144,700;0,9..144,800;1,9..144,600&"
        "family=IBM+Plex+Mono:wght@400;500;600&"
        "family=IBM+Plex+Sans:wght@400;500;600;700&display=swap"
    )
    req = urllib.request.Request(css_url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as resp:
        css = resp.read().decode("utf-8")

    # Download each referenced woff2 and rewrite CSS to local relative paths
    urls = sorted(set(re.findall(r"url\((https://fonts\.gstatic\.com/[^)]+)\)", css)))
    for idx, url in enumerate(urls):
        ext = ".woff2" if ".woff2" in url else ".ttf"
        fname = f"font_{idx:02d}{ext}"
        fpath = os.path.join(FONTS, fname)
        download(url, fpath)
        css = css.replace(url, f"./fonts/{fname}")

    with open(os.path.join(VENDOR, "fonts.css"), "w", encoding="utf-8") as f:
        f.write(css)
    print(f"Wrote vendor/fonts.css with {len(urls)} local font files.")


def main() -> None:
    # Three.js r160 UMD/module (use classic three.min.js from cdnjs or jsdelivr)
    # Three.js r147 still includes classic build/three.min.js (global THREE) cleanly!
    # Or r170 ES module build/three.module.min.js - ES module works cleanly via local HTTP server!
    download(
        "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js",
        os.path.join(VENDOR, "three.module.min.js"),
    )
    # Natural Earth 110m countries GeoJSON (public domain)
    download(
        "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson",
        os.path.join(VENDOR, "ne_110m_countries.geojson"),
    )
    fetch_google_fonts()


if __name__ == "__main__":
    main()
