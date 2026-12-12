from PIL import Image
import sys

n = int(sys.argv[1])
w = int(sys.argv[2])
a = sys.argv[3:]
h = w * 9 // 16
o = Image.new("RGB", (w * n, h * ((len(a) + n - 1) // n)), (34, 39, 48))
for i, k in enumerate(a):
    p = Image.open(("frames/%04d" % int(k) if k.isdigit() else "assets/" + k) + ".png").convert("RGBA")
    p.thumbnail((w, h))
    o.paste(p, (w * (i % n) + (w - p.width) // 2, h * (i // n) + (h - p.height) // 2), p)
o.save("/private/tmp/test.jpg", quality=95)
