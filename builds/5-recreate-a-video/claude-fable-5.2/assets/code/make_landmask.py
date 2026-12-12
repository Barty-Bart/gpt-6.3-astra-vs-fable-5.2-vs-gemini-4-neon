#!/usr/bin/env python3
"""Rasterise Natural Earth 1:50m land polygons (public domain) into a small equirectangular land mask
   used by the dotted globe inside the 'Fleet overview' dashboard card.
   usage: .venv/bin/python assets/code/make_landmask.py   (reads assets/space/ne_50m_land.geojson, writes assets/code/landmask.png)"""
import json, os
from PIL import Image, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
W, H = 1440, 720
gj = json.load(open(os.path.join(ROOT, 'assets/space/ne_50m_land.geojson')))
im = Image.new('L', (W, H), 0); d = ImageDraw.Draw(im)
def ring(coords, fill):
    pts = [((lon + 180) / 360 * W, (90 - lat) / 180 * H) for lon, lat in coords]
    if len(pts) >= 3: d.polygon(pts, fill=fill)
for f in gj['features']:
    g = f['geometry']
    polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
    for poly in polys:
        ring(poly[0], 255)
        for hole in poly[1:]: ring(hole, 0)
im.save(os.path.join(ROOT, 'assets/code/landmask.png'), optimize=True)
print('wrote assets/code/landmask.png', im.size)
