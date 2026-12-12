#!/usr/bin/env python3
"""Deterministically render Three.js scene frame-by-frame via headless Chrome + Playwright."""

import argparse
import functools
import http.server
import json
import socketserver
import sys
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build"
CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_local_server(directory: Path):
    handler = functools.partial(QuietHandler, directory=str(directory))
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


def launch_browser(p, use_swiftshader: bool = False):
    args = [
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--disable-background-timer-throttling",
        "--disable-renderer-backgrounding",
        "--enable-webgl",
        "--ignore-gpu-blocklist",
        "--hide-scrollbars",
    ]
    if use_swiftshader:
        args += ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    else:
        args += ["--use-gl=angle", "--use-angle=metal"]

    return p.chromium.launch(
        executable_path=CHROME_PATH,
        headless=True,
        args=args,
    )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", action="store_true", help="Render key preview frames only")
    parser.add_argument("--swiftshader", action="store_true", help="Force software WebGL")
    parser.add_argument("--start", type=int, default=0, help="Start frame index")
    parser.add_argument("--end", type=int, default=-1, help="End frame index (exclusive)")
    args = parser.parse_args()

    timeline = json.loads((BUILD / "timeline.json").read_text())
    total_frames = int(timeline["total_frames"])
    fps = int(timeline["fps"])

    if args.preview:
        out_dir = BUILD / "preview"
        out_dir.mkdir(parents=True, exist_ok=True)
        # Key seconds spanning every single beat and logo
        preview_secs = [0.0, 2.15, 2.8, 4.4, 7.9, 10.9, 13.0, 16.3, 19.6, 23.2, 28.5]
        frame_indices = [min(total_frames - 1, int(round(s * fps))) for s in preview_secs]
    else:
        out_dir = BUILD / "frames"
        out_dir.mkdir(parents=True, exist_ok=True)
        end_idx = total_frames if args.end < 0 else min(total_frames, args.end)
        frame_indices = list(range(args.start, end_idx))

    httpd, port = start_local_server(ROOT)
    url = f"http://127.0.0.1:{port}/scene/index.html"
    print(f"Serving workspace on {url} | Rendering {len(frame_indices)} frames...")

    t0 = time.time()
    try:
        with sync_playwright() as p:
            browser = None
            try:
                browser = launch_browser(p, use_swiftshader=args.swiftshader)
            except Exception as exc:
                print(f"Primary Chrome launch failed ({exc}); retrying with SwiftShader...")
                browser = launch_browser(p, use_swiftshader=True)

            context = browser.new_context(
                viewport={"width": 1920, "height": 1080},
                device_scale_factor=1,
            )
            page = context.new_page()

            console_errors = []
            page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
            page.on("pageerror", lambda err: console_errors.append(str(err)))

            page.goto(url, wait_until="networkidle")
            page.wait_for_function("() => window.__READY__ === true || window.__ERROR__", timeout=30000)
            err = page.evaluate("() => window.__ERROR__ || null")
            if err:
                raise RuntimeError(f"Scene initialization error: {err}")
            if console_errors:
                print("Browser console errors:", console_errors)

            # Verify WebGL renderer info
            gl_info = page.evaluate("""() => {
                const c = document.querySelector('canvas');
                const gl = c.getContext('webgl2') || c.getContext('webgl');
                if (!gl) return 'NO WEBGL';
                const ext = gl.getExtension('WEBGL_debug_renderer_info');
                return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
            }""")
            print(f"WebGL Renderer: {gl_info}")

            for count, idx in enumerate(frame_indices, 1):
                page.evaluate("(f) => window.renderFrame(f)", idx)
                if args.preview:
                    sec = idx / fps
                    out_path = out_dir / f"preview_{sec:05.2f}s_f{idx:04d}.png"
                else:
                    out_path = out_dir / f"frame_{idx:04d}.png"
                page.screenshot(path=str(out_path), type="png", animations="disabled")

                if args.preview or count % 60 == 0 or count == len(frame_indices):
                    elapsed = time.time() - t0
                    rate = count / max(elapsed, 1e-4)
                    eta = (len(frame_indices) - count) / max(rate, 1e-4)
                    print(f"  [{count:4d}/{len(frame_indices)}] frame {idx:04d} ({idx/fps:5.2f}s) | {rate:5.1f} fps | ETA {eta:4.1f}s")

            browser.close()
    finally:
        httpd.shutdown()

    print(f"Finished rendering {len(frame_indices)} frames in {time.time() - t0:.1f}s -> {out_dir.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
