#!/usr/bin/env python3
"""QA contact sheet: reference frames (top of each pair) vs our rendered frames (bottom).
   usage: tools/compare.py <t_start> <t_end> <n> [--frames DIR] [--out FILE] [--w 640] [--cols 4]
   Reference frames are decoded only into analysis/ for viewing; they never enter the render pipeline."""
import sys, os, subprocess, argparse
from PIL import Image, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('t0', type=float); ap.add_argument('t1', type=float); ap.add_argument('n', type=int)
ap.add_argument('--frames', default='frames'); ap.add_argument('--out', default=None); ap.add_argument('--w', type=int, default=640); ap.add_argument('--cols', type=int, default=4)
ap.add_argument('--refonly', action='store_true')
a = ap.parse_args()
FPS = 24
fr = sorted(set(round((a.t0 + (a.t1 - a.t0) * i / max(1, a.n - 1)) * FPS) for i in range(a.n))) if a.n > 1 else [round(a.t0 * FPS)]
w = a.w; h = round(w * 9 / 16)
cols = min(a.cols, len(fr)); rows = (len(fr) + cols - 1) // cols
cellh = h if a.refonly else 2 * h + 6
sheet = Image.new('RGB', (cols * w, rows * cellh), (40, 0, 60))
d = ImageDraw.Draw(sheet)
os.makedirs(os.path.join(ROOT, 'analysis/refcache'), exist_ok=True)
for i, f in enumerate(fr):
    rp = os.path.join(ROOT, f'analysis/refcache/r_{f:05d}.jpg')
    if not os.path.exists(rp):
        subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{max(0.0, (f - 0.5) / FPS):.4f}', '-i', os.path.join(ROOT, 'reference.mp4'), '-frames:v', '1', '-q:v', '3', '-y', rp], stderr=subprocess.DEVNULL)
    x = (i % cols) * w; y = (i // cols) * cellh
    try: sheet.paste(Image.open(rp).convert('RGB').resize((w, h), Image.LANCZOS), (x, y))
    except Exception as e: pass
    if not a.refonly:
        op = os.path.join(ROOT, a.frames, f'f_{f:05d}.png')
        if os.path.exists(op): sheet.paste(Image.open(op).convert('RGB').resize((w, h), Image.LANCZOS), (x, y + h))
        else: d.text((x + 10, y + h + 10), 'missing ' + os.path.basename(op), fill=(255, 80, 80))
    d.rectangle([x, y, x + 150, y + 16], fill=(0, 0, 0)); d.text((x + 3, y + 2), f'{f / FPS:7.2f}s f{f} REF', fill=(255, 255, 0))
    if not a.refonly:
        d.rectangle([x, y + h, x + 60, y + h + 16], fill=(0, 0, 0)); d.text((x + 3, y + h + 2), 'OURS', fill=(0, 255, 120))
out = a.out or os.path.join(ROOT, f'analysis/cmp_{a.t0:.1f}_{a.t1:.1f}.jpg')
sheet.save(out, quality=88); print(out, 'frames:', ','.join(map(str, fr)))
