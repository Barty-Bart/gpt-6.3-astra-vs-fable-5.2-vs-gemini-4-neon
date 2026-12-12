"""Deterministic Three.js frame-by-frame renderer (parallel workers) and FFmpeg MP4 encoder."""
import argparse
import concurrent.futures
import functools
import http.server
import json
import os
import shutil
import socketserver
import subprocess
import sys
import threading
import time
from playwright.sync_api import sync_playwright

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FRAMES_DIR = os.path.join(BASE_DIR, "frames")
PREVIEW_DIR = os.path.join(BASE_DIR, "preview_frames")
OUT_MP4 = os.path.join(BASE_DIR, "out.mp4")
AUDIO_MIX = os.path.join(BASE_DIR, "audio", "mix.wav")
TIMING_JSON = os.path.join(BASE_DIR, "audio", "timing.json")


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


class ThreadedTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def start_server():
    handler = functools.partial(QuietHandler, directory=BASE_DIR)
    httpd = ThreadedTCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


def find_chrome():
    candidates = [
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        shutil.which("google-chrome"),
        shutil.which("chromium"),
    ]
    for c in candidates:
        if c and os.path.exists(c):
            return c
    return None


def render_chunk(url, chrome_path, frame_indices, out_dir, worker_id):
    errors = []
    with sync_playwright() as p:
        launch_kwargs = {
            "headless": True,
            "args": [
                "--enable-webgl",
                "--ignore-gpu-blocklist",
                "--use-gl=angle",
                "--use-angle=swiftshader-webgl",
                "--enable-unsafe-swiftshader",
                "--disable-crash-reporter",
            ],
        }
        if chrome_path:
            launch_kwargs["executable_path"] = chrome_path

        browser = p.chromium.launch(**launch_kwargs)
        page = browser.new_page(viewport={"width": 1080, "height": 1920}, device_scale_factor=1)
        page.on("pageerror", lambda err: errors.append(f"[W{worker_id}] PAGEERROR: {err}"))
        page.on(
            "console",
            lambda msg: errors.append(f"[W{worker_id}] CONSOLE {msg.type}: {msg.text}")
            if msg.type == "error"
            else None,
        )

        page.goto(url, wait_until="networkidle")
        page.wait_for_function("() => window.__READY__ === true", timeout=30000)

        for idx, fnum in enumerate(frame_indices):
            page.evaluate("f => window.renderFrame(f)", fnum)
            out_path = os.path.join(out_dir, f"frame_{fnum:04d}.png")
            page.screenshot(path=out_path, type="png")
            if (idx + 1) % 50 == 0 or idx + 1 == len(frame_indices):
                print(f"  [Worker {worker_id}] {idx + 1}/{len(frame_indices)} frames done", flush=True)

        browser.close()
    return errors


def render_frames(frame_indices, out_dir, workers=4, label="Full"):
    os.makedirs(out_dir, exist_ok=True)
    httpd, port = start_server()
    url = f"http://127.0.0.1:{port}/web/index.html"
    chrome_path = find_chrome()
    t0 = time.time()

    actual_workers = max(1, min(workers, len(frame_indices)))
    chunks = [frame_indices[i::actual_workers] for i in range(actual_workers)]
    all_errors = []

    try:
        if actual_workers == 1:
            all_errors.extend(render_chunk(url, chrome_path, chunks[0], out_dir, 0))
        else:
            with concurrent.futures.ProcessPoolExecutor(max_workers=actual_workers) as ex:
                futs = [
                    ex.submit(render_chunk, url, chrome_path, chunk, out_dir, wid)
                    for wid, chunk in enumerate(chunks)
                ]
                for fut in concurrent.futures.as_completed(futs):
                    all_errors.extend(fut.result())
    finally:
        httpd.shutdown()

    elapsed = time.time() - t0
    print(f"[{label}] Rendered {len(frame_indices)} frames in {elapsed:.1f}s ({len(frame_indices)/elapsed:.1f} f/s)", flush=True)

    if all_errors:
        print("Browser errors detected:", file=sys.stderr)
        for e in all_errors:
            print(" ", e, file=sys.stderr)
        sys.exit(1)


def encode_mp4():
    print(f"Encoding {OUT_MP4} with FFmpeg (1080x1920 @ 30fps, H.264 + AAC stereo)...", flush=True)
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "warning",
            "-framerate",
            "30",
            "-i",
            os.path.join(FRAMES_DIR, "frame_%04d.png"),
            "-i",
            AUDIO_MIX,
            "-c:v",
            "libx264",
            "-preset",
            "medium",
            "-crf",
            "18",
            "-pix_fmt",
            "yuv420p",
            "-r",
            "30",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-movflags",
            "+faststart",
            "-shortest",
            OUT_MP4,
        ],
        check=True,
    )
    print(f"Encoded {OUT_MP4} ({os.path.getsize(OUT_MP4) / (1024 * 1024):.2f} MB)")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", action="store_true", help="Render key frames across every beat only")
    parser.add_argument("--workers", type=int, default=4, help="Parallel headless browser workers")
    parser.add_argument("--encode-only", action="store_true", help="Encode existing frames/ into out.mp4")
    parser.add_argument("--frames-only", action="store_true", help="Render frames/ without running FFmpeg")
    args = parser.parse_args()

    if args.encode_only:
        encode_mp4()
        return

    with open(TIMING_JSON) as f:
        timing = json.load(f)
    total_frames = timing["total_frames"]

    if args.preview:
        sample_times = [3.48, 4.50, 7.95, 10.35, 13.65, 15.85, 18.25, 19.85, 21.35, 24.20]
        indices = [min(total_frames - 1, int(round(t * 30))) for t in sample_times]
        render_frames(indices, PREVIEW_DIR, workers=1, label="Preview")
    else:
        if os.path.exists(FRAMES_DIR):
            shutil.rmtree(FRAMES_DIR)
        render_frames(list(range(total_frames)), FRAMES_DIR, workers=args.workers, label="Full")
        if not args.frames_only:
            encode_mp4()


if __name__ == "__main__":
    main()
