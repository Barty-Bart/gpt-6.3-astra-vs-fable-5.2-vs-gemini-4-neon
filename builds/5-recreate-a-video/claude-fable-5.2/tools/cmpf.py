#!/usr/bin/env python3
"""QA sheet for explicit frame numbers: tools/cmpf.py <frames_dir> <out.jpg> f1,f2,... [--w 480] [--cols 4]"""
import sys, os, subprocess
from PIL import Image, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
d, out, fr = sys.argv[1], sys.argv[2], [int(x) for x in sys.argv[3].split(',')]
w = int(sys.argv[sys.argv.index('--w') + 1]) if '--w' in sys.argv else 480
cols = int(sys.argv[sys.argv.index('--cols') + 1]) if '--cols' in sys.argv else 4
h = round(w * 9 / 16); cols = min(cols, len(fr)); rows = (len(fr) + cols - 1) // cols
sh = Image.new('RGB', (cols * w, rows * (2 * h + 6)), (40, 0, 60)); dr = ImageDraw.Draw(sh)
os.makedirs(os.path.join(ROOT, 'analysis/refcache'), exist_ok=True)
for i, f in enumerate(fr):
    rp = os.path.join(ROOT, f'analysis/refcache/r_{f:05d}.jpg')
    if not os.path.exists(rp): subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{max(0.0, (f - 0.5) / 24):.4f}', '-i', os.path.join(ROOT, 'reference.mp4'), '-frames:v', '1', '-q:v', '3', '-y', rp], stderr=subprocess.DEVNULL)
    x = (i % cols) * w; y = (i // cols) * (2 * h + 6)
    sh.paste(Image.open(rp).convert('RGB').resize((w, h), Image.LANCZOS), (x, y))
    op = os.path.join(ROOT, d, f'f_{f:05d}.png')
    if os.path.exists(op): sh.paste(Image.open(op).convert('RGB').resize((w, h), Image.LANCZOS), (x, y + h))
    dr.rectangle([x, y, x + 130, y + 14], fill=(0, 0, 0)); dr.text((x + 3, y + 1), f'{f / 24:7.2f}s f{f}', fill=(255, 255, 0))
sh.save(out, quality=88); print(out)
