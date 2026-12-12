#!/usr/bin/env python3
"""
Deterministic frame-by-frame Three.js + SVG documentary renderer.
Uses Playwright + installed Google Chrome to render exact 1920x1080 @ 30fps frames
and streams directly into ffmpeg with audio/mix.wav -> out.mp4.

Usage:
  .venv/bin/python render.py --preview   # Render 16 diagnostic keyframes to preview_frames/
  .venv/bin/python render.py             # Render all 900 frames + mux audio -> out.mp4
"""
import argparse
import functools
import http.server
import json
import os
import socketserver
import subprocess
import sys
import threading
import time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

PREVIEW_TIMES = [
    0.70,   # Beat 1: Satellite + first X slash
    1.25,   # Beat 1: Satellite fully crossed out
    2.50,   # Beat 1: Plunging through paper-cut waves + 99% entering
    4.30,   # Beat 1: Ocean floor fiber cable + 99% hero stat
    6.40,   # Beat 2: 3D paper-cut world map Atlantic cables drawing
    8.60,   # Beat 2: Global network expanding + 1.4M km counter
    10.10,  # Beat 2: Wide global map + landing hubs
    11.80,  # Beat 3: Drafting table cable + 21mm caliper
    13.40,  # Beat 3: Steel armor cutaway + callout
    14.30,  # Beat 3: Copper sleeve cutaway + callout
    16.00,  # Beat 3: Hair-thin glass fibers pulsing light + all callouts
    18.10,  # Beat 4: Dragging ship anchor kicking up seabed silt
    19.15,  # Beat 4: Cable snapped + crimson fault alert
    21.70,  # Beat 4: Repair ship hauling cable in catenary
    22.65,  # Beat 4: Optical splice flash + traffic restored
    25.20,  # Beat 5: Global pullback + line 1
    27.60,  # Beat 5: Full closing punch over glowing paper Earth
]


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_server():
    handler = functools.partial(QuietHandler, directory=ROOT)
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


def launch_browser(p):
    launch_args = [
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--enable-webgl",
        "--ignore-gpu-blocklist",
        "--use-gl=angle",
        "--use-angle=metal",
        "--enable-unsafe-swiftshader",
        "--font-render-hinting=none",
    ]
    if os.path.exists(CHROME_PATH):
        return p.chromium.launch(executable_path=CHROME_PATH, headless=True, args=launch_args)
    return p.chromium.launch(headless=True, args=launch_args)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", action="store_true", help="Render diagnostic keyframes to preview_frames/")
    args = parser.parse_args()

    with open(os.path.join(ROOT, "audio", "timing.json"), "r", encoding="utf-8") as f:
        timing = json.load(f)

    fps = int(timing["fps"])
    total_frames = int(timing["total_frames"])

    httpd, port = start_server()
    url = f"http://127.0.0.1:{port}/scene/index.html"
    print(f"Serving scene at {url}")

    try:
        with sync_playwright() as p:
            browser = launch_browser(p)
            page = browser.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

            page.goto(url, wait_until="networkidle")
            page.wait_for_function("window.__sceneReady === true || Boolean(window.__sceneError)", timeout=20000)
            scene_err = page.evaluate("window.__sceneError || null")
            if scene_err:
                raise RuntimeError(f"Scene initialization error: {scene_err}")
            page.evaluate("document.fonts.ready")
            time.sleep(0.15)

            if args.preview:
                out_dir = os.path.join(ROOT, "preview_frames")
                os.makedirs(out_dir, exist_ok=True)
                for idx, t in enumerate(PREVIEW_TIMES):
                    page.evaluate("t => window.renderFrame(t)", t)
                    # Wait 1 rAF so DOM/SVG layout flushes cleanly before screenshot
                    page.evaluate("() => new Promise(r => requestAnimationFrame(() => r()))")
                    fname = os.path.join(out_dir, f"key_{idx:02d}_t{t:05.2f}s.png")
                    page.screenshot(path=fname, type="png")
                    print(f"  saved {os.path.relpath(fname, ROOT)}")
                print(f"Preview complete ({len(PREVIEW_TIMES)} keyframes). Errors: {len(errors)}")
            else:
                audio_mix = os.path.join(ROOT, "audio", "mix.wav")
                out_mp4 = os.path.join(ROOT, "out.mp4")
                ffmpeg_cmd = [
                    "ffmpeg",
                    "-y",
                    "-f", "image2pipe",
                    "-vcodec", "png",
                    "-r", str(fps),
                    "-i", "-",
                    "-i", audio_mix,
                    "-map", "0:v:0",
                    "-map", "1:a:0",
                    "-c:v", "libx264",
                    "-profile:v", "high",
                    "-level", "4.2",
                    "-pix_fmt", "yuv420p",
                    "-crf", "17",
                    "-preset", "medium",
                    "-r", str(fps),
                    "-c:a", "aac",
                    "-b:a", "192k",
                    "-ar", "48000",
                    "-ac", "2",
                    "-shortest",
                    "-movflags", "+faststart",
                    out_mp4,
                ]
                proc = subprocess.Popen(ffmpeg_cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
                t0 = time.time()
                for frame in range(total_frames):
                    t = frame / float(fps)
                    page.evaluate("t => window.renderFrame(t)", t)
                    png_bytes = page.screenshot(type="png")
                    proc.stdin.write(png_bytes)
                    if (frame + 1) % 90 == 0 or frame == total_frames - 1:
                        elapsed = time.time() - t0
                        rate = (frame + 1) / max(0.01, elapsed)
                        print(f"  rendered {frame + 1:3d}/{total_frames} frames ({rate:.1f} fps, {elapsed:.1f}s)")
                proc.stdin.close()
                stderr_out = proc.stderr.read().decode("utf-8", errors="replace")
                ret = proc.wait()
                if ret != 0:
                    raise RuntimeError(f"ffmpeg failed (code {ret}):\n{stderr_out[-1500:]}")
                print(f"Encoded {out_mp4} cleanly in {time.time() - t0:.1f}s! Page errors: {len(errors)}")

            if errors:
                print("Console/Page errors encountered:")
                for e in errors[:10]:
                    print(" ", e)
            browser.close()
    finally:
        httpd.shutdown()


if __name__ == "__main__":
    main()
