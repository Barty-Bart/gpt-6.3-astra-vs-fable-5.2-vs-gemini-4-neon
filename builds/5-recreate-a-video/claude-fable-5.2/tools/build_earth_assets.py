#!/usr/bin/env python3
"""Builds the Earth assets for the `space` scene from public-domain Natural Earth vector data:
   assets/space/coast.bin   Float32 [lon1,lat1,lon2,lat2]* coastline segments (degrees)
   assets/space/land.png    2048x1024 equirect land mask
   assets/space/lights.png  4096x2048 equirect synthetic night-lights map (cities + sprawl + corridors)
   Nothing here comes from the reference clip: lights are synthesised from city population data."""
import json, os, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
R = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets', 'space')
rng = np.random.default_rng(20261212)

# ---- coastlines -> segments
segs = []
for f in json.load(open(f'{R}/ne_50m_coastline.geojson'))['features']:
    g = f['geometry']; lines = [g['coordinates']] if g['type'] == 'LineString' else g['coordinates']
    for ln in lines:
        pts = [ln[0]]
        for p in ln[1:]:
            if abs(p[0] - pts[-1][0]) + abs(p[1] - pts[-1][1]) > 0.06: pts.append(p)
        if pts[-1] != ln[-1]: pts.append(ln[-1])
        for a, b in zip(pts[:-1], pts[1:]):
            if abs(a[0] - b[0]) < 180: segs.append([a[0], a[1], b[0], b[1]])
np.asarray(segs, dtype='<f4').tofile(f'{R}/coast.bin'); print('coast segments', len(segs))

# ---- land mask
def land_mask(w, h):
    im = Image.new('L', (w, h), 0); d = ImageDraw.Draw(im)
    for f in json.load(open(f'{R}/ne_50m_land.geojson'))['features']:
        g = f['geometry']; polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
        for poly in polys:
            for i, ring in enumerate(poly):
                d.polygon([((x + 180) / 360 * w, (90 - y) / 180 * h) for x, y in ring], fill=255 if i == 0 else 0)
    for f in json.load(open(f'{R}/ne_110m_lakes.geojson'))['features']:
        g = f['geometry']; polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
        for poly in polys: d.polygon([((x + 180) / 360 * w, (90 - y) / 180 * h) for x, y in poly[0]], fill=0)
    return im
land_mask(2048, 1024).filter(ImageFilter.GaussianBlur(0.8)).save(f'{R}/land.png')
W, H = 4096, 2048
land = np.asarray(land_mask(W, H), dtype=np.float32) / 255.0

# ---- synthetic night lights
cities = [(f['properties']['longitude'], f['properties']['latitude'], max(f['properties'].get('pop_max') or 0, 1000))
          for f in json.load(open(f'{R}/ne_10m_populated_places_simple.geojson'))['features']]
cities = np.array(cities, dtype=np.float64); print('cities', len(cities))
core = np.zeros((H, W), np.float32); sprawl = np.zeros((H, W), np.float32)
def splat(img, lon, lat, val):
    x = ((lon + 180) / 360 * W).astype(int) % W; y = np.clip(((90 - lat) / 180 * H).astype(int), 0, H - 1)
    np.add.at(img, (y, x), val)
lon, lat, pop = cities.T
dev = np.clip(1.15 - np.abs(lat - 30) / 110, 0.35, 1.0)                     # crude "electrification" weighting
splat(core, lon, lat, ((pop / 2.0e6) ** 0.75 * dev).astype(np.float32))
# suburbs / satellite towns scattered around each city (more + wider for bigger cities)
for lo, la, p, dv in zip(lon, lat, pop, dev):
    n = int(min(220, 1 + (p / 14000.0) ** 0.75)); rad = 0.08 + (p ** 0.5) / 4200.0
    r = rad * np.abs(rng.normal(0, 1, n)); a = rng.uniform(0, 2 * np.pi, n)
    splat(sprawl, lo + r * np.cos(a) / max(0.2, np.cos(np.radians(la))), la + r * np.sin(a), (rng.uniform(0.1, 1.0, n) ** 3 * 0.35 * dv).astype(np.float32))
# faint corridors (roads) linking each city to its nearest neighbours
xyz = np.c_[np.cos(np.radians(lat)) * np.cos(np.radians(lon)), np.cos(np.radians(lat)) * np.sin(np.radians(lon)), np.sin(np.radians(lat))]
tree = cKDTree(xyz); dist, idx = tree.query(xyz, k=4)
for i in range(len(cities)):
    for d_, j in zip(dist[i, 1:], idx[i, 1:]):
        if d_ > 0.045 or abs(lon[i] - lon[j]) > 20: continue
        n = int(d_ * 900) + 2; t = rng.uniform(0, 1, n)
        w_ = (min(pop[i], pop[j]) / 1.0e6) ** 0.5 * 0.05 * min(dev[i], dev[j])
        splat(sprawl, lon[i] + (lon[j] - lon[i]) * t + rng.normal(0, 0.03, n), lat[i] + (lat[j] - lat[i]) * t + rng.normal(0, 0.03, n), (rng.uniform(0.2, 1, n) * w_).astype(np.float32))
img = gaussian_filter(core, 0.8) * 5.0 + gaussian_filter(core, 2.6) * 7.0 + gaussian_filter(sprawl, 0.6) * 1.5 + gaussian_filter(sprawl, 1.8) * 0.8
img *= np.clip(gaussian_filter(land, 1.5) * 1.6, 0, 1)
img = 1.0 - np.exp(-img * 1.2)                                                # soft shoulder
Image.fromarray((np.clip(img, 0, 1) ** 0.5 * 255).astype(np.uint8)).save(f'{R}/lights.png')
print('done', float(img.mean()), float(img.max()))
