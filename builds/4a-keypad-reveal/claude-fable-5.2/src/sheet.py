#!/usr/bin/env python3
"""Contact sheet for review: sheet.py out.jpg cols [--w 960] img1 img2 ..."""
import sys, subprocess
out, cols = sys.argv[1], int(sys.argv[2]); rest = sys.argv[3:]
w = 960
if rest[0] == "--w": w = int(rest[1]); rest = rest[2:]
n = len(rest)
cmd = ["ffmpeg", "-v", "error", "-y"]
for f in rest: cmd += ["-i", f]
fc = "".join(f"[{i}:v]scale={w}:-1[v{i}];" for i in range(n))
if n == 1:
    fc = f"[0:v]scale={w}:-1[o]"
else:
    lay = "|".join(("+".join(["w0"] * (i % cols)) or "0") + "_" + ("+".join(["h0"] * (i // cols)) or "0") for i in range(n))
    fc += "".join(f"[v{i}]" for i in range(n)) + f"xstack=inputs={n}:layout={lay}:fill=black[o]"
cmd += ["-filter_complex", fc, "-map", "[o]", "-q:v", "3", out]
subprocess.run(cmd, check=True)
