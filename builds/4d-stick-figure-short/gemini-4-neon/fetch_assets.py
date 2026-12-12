"""Download free open-source Three.js and Google Fonts assets locally into assets/."""
import os
import urllib.request

ASSETS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets")
os.makedirs(ASSETS_DIR, exist_ok=True)

FILES = {
    "three.module.min.js": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js",
    "PermanentMarker-Regular.ttf": "https://github.com/google/fonts/raw/main/apache/permanentmarker/PermanentMarker-Regular.ttf",
    "Kalam-Bold.ttf": "https://github.com/google/fonts/raw/main/ofl/kalam/Kalam-Bold.ttf",
    "PatrickHand-Regular.ttf": "https://github.com/google/fonts/raw/main/ofl/patrickhand/PatrickHand-Regular.ttf",
}

for filename, url in FILES.items():
    dest = os.path.join(ASSETS_DIR, filename)
    if os.path.exists(dest) and os.path.getsize(dest) > 1000:
        print(f"Already exists: {filename} ({os.path.getsize(dest)} bytes)")
        continue
    print(f"Downloading {filename} from {url} ...")
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = resp.read()
    with open(dest, "wb") as f:
        f.write(data)
    print(f"Saved {filename} ({len(data)} bytes)")
