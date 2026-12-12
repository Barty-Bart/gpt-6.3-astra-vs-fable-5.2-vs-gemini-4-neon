#!/usr/bin/env python3
"""Download all free/CC0/MIT assets locally for deterministic offline rendering."""

import io
import json
import os
import re
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"

HEADERS = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) backend-explainer/1.0"}


def fetch_bytes(url: str, timeout: int = 30) -> bytes:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def download_file(url: str, dest: Path) -> str:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 0:
        print(f"  [cached] {dest.relative_to(ROOT)}")
        return url
    data = fetch_bytes(url)
    dest.write_bytes(data)
    print(f"  [ok] {dest.relative_to(ROOT)} ({len(data):,} bytes)")
    return url


def fetch_kenney_github_pack(zip_url: str, page_url: str, dest_dir: Path) -> dict:
    dest_dir.mkdir(parents=True, exist_ok=True)
    existing = list(dest_dir.glob("*.wav")) + list(dest_dir.glob("*.ogg"))
    if existing:
        print(f"  [cached] Kenney pack already has {len(existing)} audio files")
        return {"page_url": page_url, "zip_url": zip_url, "files": len(existing)}

    print(f"  [zip] Downloading {zip_url}")
    zip_bytes = fetch_bytes(zip_url, timeout=60)
    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as zf:
        count = 0
        for member in zf.namelist():
            low = member.lower()
            if (low.endswith(".wav") or low.endswith(".ogg")) and not member.startswith("__MACOSX"):
                out_name = Path(member).name
                (dest_dir / out_name).write_bytes(zf.read(member))
                count += 1
            elif low.endswith("license.txt") or low.endswith("license.md"):
                (dest_dir / Path(member).name).write_bytes(zf.read(member))
    print(f"  [ok] Extracted {count} audio files to {dest_dir.relative_to(ROOT)}")
    return {"page_url": page_url, "zip_url": zip_url, "files": count}


def main():
    manifest = {"three": {}, "icons": {}, "fonts": {}, "sfx": {}}

    print("1. Downloading Three.js r170 ES modules...")
    three_files = {
        "three.module.js": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
        "SVGLoader.js": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/SVGLoader.js",
        "RoomEnvironment.js": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/environments/RoomEnvironment.js",
        "RoundedBoxGeometry.js": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/geometries/RoundedBoxGeometry.js",
    }
    for name, url in three_files.items():
        manifest["three"][name] = download_file(url, ASSETS / "vendor" / name)

    print("2. Downloading Simple Icons SVGs (CC0 1.0)...")
    icons = [
        "cloudflare",
        "nginx",
        "nodedotjs",
        "docker",
        "redis",
        "postgresql",
        "rabbitmq",
    ]
    for slug in icons:
        url = f"https://cdn.simpleicons.org/{slug}"
        manifest["icons"][slug] = download_file(url, ASSETS / "icons" / f"{slug}.svg")

    print("3. Downloading OFL Fonts (Plus Jakarta Sans & JetBrains Mono)...")
    fonts = {
        "plus-jakarta-sans-500.woff2": "https://cdn.jsdelivr.net/npm/@fontsource/plus-jakarta-sans@5.1.0/files/plus-jakarta-sans-latin-500-normal.woff2",
        "plus-jakarta-sans-700.woff2": "https://cdn.jsdelivr.net/npm/@fontsource/plus-jakarta-sans@5.1.0/files/plus-jakarta-sans-latin-700-normal.woff2",
        "plus-jakarta-sans-800.woff2": "https://cdn.jsdelivr.net/npm/@fontsource/plus-jakarta-sans@5.1.0/files/plus-jakarta-sans-latin-800-normal.woff2",
        "jetbrains-mono-500.woff2": "https://cdn.jsdelivr.net/npm/@fontsource/jetbrains-mono@5.1.0/files/jetbrains-mono-latin-500-normal.woff2",
        "jetbrains-mono-700.woff2": "https://cdn.jsdelivr.net/npm/@fontsource/jetbrains-mono@5.1.0/files/jetbrains-mono-latin-700-normal.woff2",
    }
    for name, url in fonts.items():
        manifest["fonts"][name] = download_file(url, ASSETS / "fonts" / name)

    print("4. Downloading Kenney.nl CC0 Interface Sounds (via Calinou GitHub mirror)...")
    try:
        manifest["sfx"]["interface-sounds"] = fetch_kenney_github_pack(
            "https://github.com/Calinou/kenney-interface-sounds/archive/refs/heads/master.zip",
            "https://kenney.nl/assets/interface-sounds",
            ASSETS / "sfx" / "kenney-interface-sounds",
        )
    except Exception as exc:
        print(f"  [warn] Failed interface-sounds: {exc}")

    manifest_path = ASSETS / "assets_manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2))
    print(f"Done! Wrote {manifest_path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
