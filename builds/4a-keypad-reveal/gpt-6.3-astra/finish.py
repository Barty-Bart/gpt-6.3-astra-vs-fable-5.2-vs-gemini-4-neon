"""Typeset animated captions, finish the grade and encode a Rec.709 master."""

import os, sys, time, math, subprocess
from timing import dial_steps, KEY_FRAMES, LANDING
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageChops

W, H = 1920, 1080
warm = (255, 188, 111)
white = (251, 249, 242)


def sat(x):
    return min(1, max(x, 0))


def smooth(x):
    x = sat(x)
    return x * x * (3 - 2 * x)


def ease(x):
    return 1 - (1 - sat(x)) ** 4


@lru_cache(None)
def font(sz, i=0):
    return ImageFont.truetype(
        "/System/Library/Fonts/HelveticaNeue.ttc", 3 * sz, index=i
    )


@lru_cache(120)
def line(txt, size, tracking, weight):
    ft = font(size, weight)
    # Use the font's own pair kerning even with custom letterspacing.
    lens = [
        ft.getlength(txt[i : i + 2]) - ft.getlength(txt[i + 1 : i + 2])
        for i in range(len(txt))
    ]
    w = int(sum(lens) + (len(txt) - 1) * tracking * 3 + 12)
    h = 3 * int(size * 1.45)
    m = Image.new("L", (w, h))
    d = ImageDraw.Draw(m)
    x = 6
    for c, l in zip(txt, lens):
        d.text((x, size * 3), c, font=ft, fill=255, anchor="ls")
        x += l + tracking * 3
    return m.resize((round(w / 3), round(h / 3)), Image.Resampling.LANCZOS)


def text(im, x, y, txt, sz, opacity=1, track=-1.6, weight=0, color=white, center=False):
    mask = line(txt, sz, track, weight)
    if opacity < 1:
        mask = mask.point(lambda i: i * sat(opacity))
    l = round(x - mask.width / 2) if center else round(x)
    top = round(y - sz)
    im.paste(color, (l, top, l + mask.width, top + mask.height), mask)


def glyphs(f, im, x, y, opacity):
    icon = Image.new("RGBA", (540, 144))
    d = ImageDraw.Draw(icon)
    for i, t in enumerate(KEY_FRAMES):
        active = smooth((f - t + 3) / 3) * (1 - smooth((f - t - 4) / 3.5))
        c = (255, 184, 102, round(255 * opacity * (0.71 + 0.29 * active)))
        a = 58 + 153 * i
        b = 66 + round(9 * active)
        r = 41
        k = dict(fill=(*c[:3], round(c[3] * active)), outline=c, width=8)
        if i == 0:
            d.ellipse((a - r, b - r, a + r, b + r), **k)
        elif i == 1:
            d.polygon([(a, b - r - 6), (a + 47, b + r - 5), (a - 47, b + r - 5)], **k)
        else:
            d.rounded_rectangle(
                (a - r + 3, b - r + 3, a + r - 3, b + r - 3), radius=6, **k
            )
    icon = icon.resize((180, 48), Image.Resampling.LANCZOS)
    im.paste(icon, (x, int(y)), icon)


def scale(f, im, x, y, opacity):
    icon = Image.new("RGBA", (640, 160))
    d = ImageDraw.Draw(icon)
    offset = dial_steps(f)
    for i in range(-2, 26):
        a = round(26 + (i - offset) * 44)
        h = 83 if i % 3 == 0 else 39
        op = sat((558 - a) / 125) * sat((a + 5) / 65)
        d.rounded_rectangle(
            (a, 116 - h, a + 8, 116), 3, (255, 184, 102, round(op * opacity * 255))
        )
    icon = icon.resize((213, 53), Image.Resampling.LANCZOS)
    im.paste(icon, (x, int(y)), icon)


def titles(im, f):
    if 60 <= f < 150:
        a = ease((f - 62) / 19)
        op = smooth((f - 62) / 10) * (1 - smooth((f - 135) / 12))
        glyphs(f, im, 111, 89 + 30 * (1 - a), op)
        text(im, 112, 209 + 38 * (1 - a), "Three tactile keys", 70, op, -2.2)
    if 150 <= f < 240:
        a = ease((f - 151) / 19)
        op = smooth((f - 151) / 11) * (1 - smooth((f - 227) / 11))
        scale(f, im, 108, 824 + 30 * (1 - a), op)
        text(im, 112, 948 + 38 * (1 - a), "Knurled brass dial", 70, op, -2.2)
    if 240 <= f < 309:
        a = ease((f - 241) / 19)
        op = smooth((f - 241) / 11) * (1 - smooth((f - 295) / 11))
        text(im, 960, 846 + 30 * (1 - a), "USB-C", 40, op, 4.2, 10, warm, True)
        text(
            im,
            960,
            944 + 38 * (1 - a),
            "Anodized aluminum",
            70,
            op,
            -2.2,
            0,
            white,
            True,
        )
    if f >= LANDING - 10:
        a = ease((f - LANDING + 10) / 25)
        op = smooth((f - LANDING + 10) / 15)
        text(im, 960, 892 + 45 * (1 - a), "K3 Dial", 144, op, -4.3, 10, white, True)
        a = ease((f - 362) / 26)
        op = smooth((f - 362) / 19)
        text(
            im,
            960,
            968 + 22 * (1 - a),
            "MECHANICAL MACRO PAD",
            29,
            op,
            5.3,
            10,
            warm,
            True,
        )


Y, X = np.ogrid[-1 : 1 : H * 1j, -1 : 1 : W * 1j]
vignette = 1 - 0.095 * (X * X + Y * Y) ** 1.45


def mask(a):
    return Image.fromarray(np.clip(a * 255, 0, 255).astype("uint8"))


vframes = [
    mask(vignette),
    mask(
        vignette
        * (1 - 0.51 * np.exp(-(((X + 0.8) / 0.68) ** 2) - ((Y + 1) / 0.6) ** 2))
    ),
    mask(
        vignette
        * (1 - 0.8 * np.exp(-(((X + 0.78) / 0.60) ** 2) - ((Y - 1) / 0.55) ** 2))
    ),
    mask(vignette * (1 - 0.68 * np.exp(-(((Y - 1) / 0.52) ** 2)))),
    mask(vignette * (1 - 0.55 * np.exp(-(((Y - 1) / 0.48) ** 2)))),
]
curve = [
    round(
        255 * sat((i / 255 - 0.45) * 1.045 + 0.45 + 0.028 * math.sin(i / 255 * math.pi))
    )
    for i in range(256)
]


def complete_png(path):
    # Blender may still be streaming a new frame to disk.
    if not os.path.exists(path) or os.path.getsize(path) < 32:
        return False
    with open(path, "rb") as source:
        source.seek(-8, 2)
        return source.read(8) == b"IEND\xaeB\x60\x82"


def finish(f, path=None):
    if not path:
        path = f"frames/{f:03d}.png"
        started = time.monotonic()
        while not complete_png(path):
            if time.monotonic() - started > 90:
                raise FileNotFoundError(path)
            time.sleep(0.3)
    im = Image.open(path).convert("RGB")
    assert im.size == (W, H)
    im = im.point(curve * 3)
    idx = 0 if f < 60 else 1 if f < 150 else 2 if f < 240 else 3 if f < 309 else 4
    shade = vframes[idx]
    if 309 <= f < 355:
        shade = Image.blend(vframes[0], shade, smooth((f - 322) / 33))
    im = ImageChops.multiply(im, shade.convert("RGB"))
    # Fine dither on the backdrop and machined surfaces
    noise = np.random.default_rng(1700 + f).normal(128, 0.98, (H, W))
    im = ImageChops.add(
        im, Image.fromarray(np.rint(noise).astype("uint8")).convert("RGB"), offset=-128
    )
    titles(im, f)
    if f < 7:
        im = im.point(lambda i: i * (0.69 + 0.31 * smooth(f / 7)))
    return im


if __name__ == "__main__":
    if len(sys.argv) > 1:
        for a in sys.argv[1:]:
            f = int(a.split(":")[0])
            path = a.split(":")[1] if ":" in a else None
            finish(f, path).resize((960, 540), Image.Resampling.LANCZOS).save(
                f"tests/title{f}.png"
            )
    else:
        cmd = "ffmpeg -v error -y -f rawvideo -pix_fmt rgb24 -s 1920x1080 -framerate 30 -i pipe:0 -i tests/mix.wav -map 0:v -map 1:a -vf scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p -c:v libx264 -preset slow -crf 15 -g 60 -threads 8 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 320k -ar 48000 -movflags +faststart tests/completed.mp4".split()
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        with ThreadPoolExecutor(5) as pool:
            for start in range(0, 450, 15):
                for frame in pool.map(finish, range(start, start + 15)):
                    proc.stdin.write(frame.tobytes())
                print("Encoded", start + 15, flush=True)
        proc.stdin.close()
        if proc.wait():
            raise RuntimeError("FFmpeg failed")
        os.replace("tests/completed.mp4", "out.mp4")
