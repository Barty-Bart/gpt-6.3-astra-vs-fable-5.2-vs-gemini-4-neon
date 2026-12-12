#!/bin/bash
# macOS, Node 20+, uv, Python 3.12 and 3.14, FFmpeg and Blender 5.2.1
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p assets cache frames
npm ci
if [[ -z "${CHROME:-}" && ! -x "$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-mac-arm64/chrome-headless-shell" ]]; then
  node_modules/.bin/playwright-core install chromium --only-shell
fi
[[ -x .venv/bin/python ]] || uv venv -p 3.14 .venv
uv pip install --python .venv/bin/python numpy==2.5.5 scipy==1.18.1 pillow==13.0.0
[[ -x .speech/bin/python ]] || uv venv -p 3.12 .speech
uv pip install --python .speech/bin/python -r requirements-speech.txt
url=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
[[ -s cache/kokoro-v1.0.onnx ]] || curl -fLsS --retry 3 "$url/kokoro-v1.0.onnx" -o cache/kokoro-v1.0.onnx
[[ -s cache/styles.bin ]] || curl -fLsS --retry 3 "$url/voices-v1.0.bin" -o cache/styles.bin
shasum -a 256 -c models.sha256
