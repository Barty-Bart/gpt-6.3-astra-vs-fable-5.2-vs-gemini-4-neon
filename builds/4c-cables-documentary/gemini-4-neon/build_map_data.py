#!/usr/bin/env python3
"""
Preprocess Natural Earth 110m GeoJSON + authentic subsea cable coordinates into scene/world_data.json.
"""
import json
import os

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "vendor", "ne_110m_countries.geojson")
DST = os.path.join(ROOT, "scene", "world_data.json")
os.makedirs(os.path.dirname(DST), exist_ok=True)


def ring_area(ring):
    a = 0.0
    for i in range(len(ring) - 1):
        x1, y1 = ring[i][0], ring[i][1]
        x2, y2 = ring[i + 1][0], ring[i + 1][1]
        a += x1 * y2 - x2 * y1
    return abs(a) * 0.5


def clean_ring(ring):
    # Clamp latitudes to [-58, 76] for a balanced archival world map projection
    pts = []
    for lon, lat in ring:
        lat_c = max(-58.0, min(76.0, float(lat)))
        lon_c = max(-180.0, min(180.0, float(lon)))
        pts.append([round(lon_c, 2), round(lat_c, 2)])
    # Remove consecutive duplicate vertices
    dedup = []
    for p in pts:
        if not dedup or dedup[-1] != p:
            dedup.append(p)
    return dedup


def main():
    with open(SRC, "r", encoding="utf-8") as f:
        geo = json.load(f)

    polygons = []
    for feat in geo["features"]:
        props = feat.get("properties", {})
        name = props.get("NAME") or props.get("ADMIN") or ""
        if name == "Antarctica":
            continue
        geom = feat["geometry"]
        raw_polys = []
        if geom["type"] == "Polygon":
            raw_polys.append(geom["coordinates"][0])
        elif geom["type"] == "MultiPolygon":
            for mp in geom["coordinates"]:
                raw_polys.append(mp[0])

        for ring in raw_polys:
            cleaned = clean_ring(ring)
            if len(cleaned) < 4:
                continue
            if ring_area(cleaned) < 0.35:
                continue
            polygons.append({"name": name, "ring": cleaned})

    # Real iconic subsea cable corridors (lon, lat waypoints)
    cables = [
        {
            "name": "MAREA",
            "region": "Trans-Atlantic",
            "major": True,
            "points": [[-75.97, 36.85], [-55.0, 39.2], [-28.6, 38.9], [-9.5, 42.6], [-2.93, 43.26]],
        },
        {
            "name": "Grace Hopper",
            "region": "Trans-Atlantic",
            "major": True,
            "points": [[-72.9, 40.75], [-52.0, 44.5], [-26.0, 48.2], [-4.54, 50.82]],
        },
        {
            "name": "Dunant",
            "region": "Trans-Atlantic",
            "major": True,
            "points": [[-75.97, 36.85], [-50.0, 41.0], [-22.0, 45.0], [-1.94, 46.72]],
        },
        {
            "name": "EllaLink",
            "region": "Europe-South America",
            "major": True,
            "points": [[-9.14, 38.72], [-18.5, 25.0], [-28.0, 10.0], [-38.52, -3.73]],
        },
        {
            "name": "2Africa West",
            "region": "Europe-Africa",
            "major": True,
            "points": [
                [-4.54, 50.82], [-10.8, 38.5], [-18.2, 21.0], [-17.46, 14.71],
                [-12.0, 3.0], [3.39, 6.45], [8.5, -8.0], [13.5, -24.0], [18.42, -33.92]
            ],
        },
        {
            "name": "2Africa East",
            "region": "Africa-Red Sea",
            "major": True,
            "points": [
                [18.42, -33.92], [32.0, -29.5], [41.5, -16.0], [39.66, -4.04],
                [50.5, 10.5], [43.14, 11.57], [38.0, 21.0], [32.55, 29.96], [29.91, 31.20], [5.36, 43.29]
            ],
        },
        {
            "name": "SEA-ME-WE 5",
            "region": "Europe-Asia",
            "major": True,
            "points": [
                [5.36, 43.29], [16.0, 35.5], [29.91, 31.20], [32.55, 29.96],
                [43.14, 11.57], [58.0, 15.0], [72.87, 19.07], [79.86, 6.92],
                [92.0, 5.0], [103.81, 1.35]
            ],
        },
        {
            "name": "SJC / APG",
            "region": "East Asia",
            "major": True,
            "points": [
                [103.81, 1.35], [109.5, 11.0], [114.16, 22.31], [121.56, 25.03], [139.95, 34.97]
            ],
        },
        {
            "name": "FASTER (West Pacific)",
            "region": "Trans-Pacific",
            "major": True,
            "points": [[139.95, 34.97], [156.0, 39.0], [178.0, 42.5]],
        },
        {
            "name": "FASTER (East Pacific)",
            "region": "Trans-Pacific",
            "major": True,
            "points": [[-178.0, 42.5], [-152.0, 44.5], [-123.95, 45.52]],
        },
        {
            "name": "Jupiter (West)",
            "region": "Trans-Pacific",
            "major": False,
            "points": [[139.95, 34.97], [160.0, 31.0], [178.0, 29.5]],
        },
        {
            "name": "Jupiter (East)",
            "region": "Trans-Pacific",
            "major": False,
            "points": [[-178.0, 29.5], [-150.0, 31.5], [-118.19, 33.77]],
        },
        {
            "name": "Southern Cross (East)",
            "region": "US-Australia",
            "major": True,
            "points": [[-118.19, 33.77], [-140.0, 27.0], [-157.85, 21.30], [-178.0, -5.0]],
        },
        {
            "name": "Southern Cross (West)",
            "region": "US-Australia",
            "major": True,
            "points": [[178.0, -5.0], [176.5, -18.5], [165.0, -28.0], [151.20, -33.86]],
        },
        {
            "name": "INDIGO",
            "region": "Indian Ocean",
            "major": False,
            "points": [[103.81, 1.35], [104.5, -12.0], [112.0, -25.0], [115.86, -31.95], [134.0, -37.0], [151.20, -33.86]],
        },
        {
            "name": "SAm-1 Atlantic",
            "region": "Americas",
            "major": True,
            "points": [
                [-80.19, 25.76], [-64.0, 18.0], [-48.0, 5.0], [-38.52, -3.73],
                [-36.5, -14.0], [-43.17, -22.90], [-53.5, -34.0], [-58.38, -34.60]
            ],
        },
        {
            "name": "Curie / SAm-1 Pacific",
            "region": "Americas",
            "major": False,
            "points": [
                [-118.19, 33.77], [-110.0, 18.0], [-95.0, 8.0], [-79.51, 8.98],
                [-82.0, -4.0], [-77.04, -12.04], [-73.5, -24.0], [-71.61, -33.04]
            ],
        },
        {
            "name": "SACS",
            "region": "South Atlantic",
            "major": False,
            "points": [[-38.52, -3.73], [-16.0, -7.0], [4.0, -8.5], [13.23, -8.83]],
        },
        {
            "name": "SAFE",
            "region": "South Indian",
            "major": False,
            "points": [[18.42, -33.92], [44.0, -32.0], [57.5, -20.16], [76.26, 9.93], [100.3, 5.4]],
        },
    ]

    stations = [
        {"name": "NEW YORK", "lon": -74.00, "lat": 40.71},
        {"name": "BUDE, UK", "lon": -4.54, "lat": 50.82},
        {"name": "MARSEILLE", "lon": 5.36, "lat": 43.29},
        {"name": "SUEZ", "lon": 32.55, "lat": 29.96},
        {"name": "MUMBAI", "lon": 72.87, "lat": 19.07},
        {"name": "SINGAPORE", "lon": 103.81, "lat": 1.35},
        {"name": "TOKYO", "lon": 139.95, "lat": 34.97},
        {"name": "SYDNEY", "lon": 151.20, "lat": -33.86},
        {"name": "LOS ANGELES", "lon": -118.19, "lat": 33.77},
        {"name": "FORTALEZA", "lon": -38.52, "lat": -3.73},
        {"name": "CAPE TOWN", "lon": 18.42, "lat": -33.92},
    ]

    out = {"polygons": polygons, "cables": cables, "stations": stations}
    with open(DST, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    print(f"Wrote {DST}: {len(polygons)} land polygons, {len(cables)} cable routes, {len(stations)} hubs")


if __name__ == "__main__":
    main()
