#!/usr/bin/env python3
"""Analysis-only: fit the Earth limb circle (centre, radius in px) in reference frames to key the `space` choreography."""
import sys, subprocess, numpy as np, cv2, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def frame(f):
    p = f'{ROOT}/analysis/refcache/full_{f:05d}.png'
    if not os.path.exists(p): subprocess.run(['ffmpeg','-v','error','-ss',f'{max(0,(f-0.5)/24):.4f}','-i',f'{ROOT}/reference.mp4','-frames:v','1','-y',p],stderr=subprocess.DEVNULL)
    return cv2.imread(p)
def fit(pts):
    x, y = pts[:,0], pts[:,1]; A = np.c_[2*x, 2*y, np.ones(len(x))]; b = x*x + y*y
    c, *_ = np.linalg.lstsq(A, b, rcond=None); cx, cy = c[0], c[1]; R = np.sqrt(c[2] + cx*cx + cy*cy); return cx, cy, R
for f in [int(a) for a in sys.argv[1].split(',')]:
    im = frame(f); g = cv2.GaussianBlur(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY), (5,5), 0).astype(np.float32)
    mask = np.ones_like(g, bool); mask[440:640, 440:1480] = False       # ignore centred title text
    thr = float(sys.argv[2]) if len(sys.argv) > 2 else 26
    pts = []
    for x in range(8, 1912, 6):
        col = g[:, x]; ys = np.where((col > thr) & mask[:, x])[0]
        if len(ys) and ys[0] > 3:
            y0 = ys[0]
            if (col[y0:y0+8] > thr*0.7).mean() > 0.6: pts.append((x, y0))   # reject isolated stars
    pts = np.array(pts, float)
    if len(pts) < 12: print(f, 'no fit', len(pts)); continue
    for it in range(6):
        cx, cy, R = fit(pts); d = np.abs(np.hypot(pts[:,0]-cx, pts[:,1]-cy) - R)
        keep = d < max(2.5, np.percentile(d, 80))
        if keep.sum() < 10: break
        pts = pts[keep]
    print(f'f{f} t={f/24:6.2f} cx={cx:7.1f} cy={cy:7.1f} R={R:7.1f} top={cy-R:6.1f} n={len(pts)} res={d.mean():.2f}')
