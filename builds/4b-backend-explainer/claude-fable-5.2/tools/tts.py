#!/usr/bin/env python3
"""Generate the voiceover with edge-tts (free Microsoft Edge neural TTS).

Reads script.txt, synthesises each beat separately (so every beat has an exact,
measurable duration), captures word-boundary timings, trims edge silence and
writes audio/vo/beat_N.wav + audio/vo/vo_raw.json.
"""
import asyncio, json, re, subprocess, sys
from pathlib import Path
import edge_tts
import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "audio" / "vo"
VOICE = sys.argv[1] if len(sys.argv) > 1 else "en-US-AndrewMultilingualNeural"
RATE = sys.argv[2] if len(sys.argv) > 2 else "+0%"
SR = 48000


def read_beats():
    beats = []
    for line in (ROOT / "script.txt").read_text().splitlines():
        m = re.match(r"\[(\d+)\s+([^\]]+)\]\s+(.*)", line)
        if m:
            beats.append({"n": int(m.group(1)), "id": m.group(2).strip(), "text": m.group(3).strip()})
    return beats


async def synth(beat):
    for attempt in range(6):  # the free endpoint occasionally drops or stalls a connection
        try:
            return await asyncio.wait_for(synth_once(beat), timeout=25)
        except Exception as e:  # noqa: BLE001
            print(f"  retry beat {beat['n']} ({type(e).__name__})", file=sys.stderr)
            await asyncio.sleep(2 + 2 * attempt)
    raise SystemExit(f"edge-tts failed for beat {beat['n']}")


async def synth_once(beat):
    com = edge_tts.Communicate(beat["text"], VOICE, rate=RATE, boundary="WordBoundary")
    audio, words = bytearray(), []
    async for ev in com.stream():
        if ev["type"] == "audio":
            audio.extend(ev["data"])
        elif ev["type"] == "WordBoundary":
            words.append({"w": ev["text"], "t0": ev["offset"] / 1e7, "t1": (ev["offset"] + ev["duration"]) / 1e7})
    mp3 = OUT / f"beat_{beat['n']}.mp3"
    mp3.write_bytes(bytes(audio))
    wav = OUT / f"beat_{beat['n']}_full.wav"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(mp3), "-ar", str(SR), "-ac", "1", str(wav)], check=True)
    x, _ = sf.read(wav)
    # trim leading / trailing silence (threshold -45 dBFS), keep 20 ms / 60 ms pads
    env = np.abs(x)
    idx = np.where(env > 10 ** (-45 / 20))[0]
    a = max(0, idx[0] - int(0.02 * SR))
    b = min(len(x), idx[-1] + int(0.06 * SR))
    y = x[a:b].copy()
    fade = int(0.01 * SR)
    y[:fade] *= np.linspace(0, 1, fade)
    y[-fade:] *= np.linspace(1, 0, fade)
    sf.write(OUT / f"beat_{beat['n']}.wav", y, SR, subtype="PCM_24")
    wav.unlink()
    off = a / SR
    for w in words:
        w["t0"] = round(w["t0"] - off, 4)
        w["t1"] = round(w["t1"] - off, 4)
    return {**beat, "dur": round(len(y) / SR, 4), "words": words}


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    res = [await synth(b) for b in read_beats()]
    (OUT / "vo_raw.json").write_text(json.dumps({"voice": VOICE, "rate": RATE, "beats": res}, indent=1))
    tot = 0
    for r in res:
        tot += r["dur"]
        print(f"beat {r['n']} {r['id']:10s} {r['dur']:6.2f}s  words={len(r['words'])}")
    print(f"voice={VOICE} rate={RATE} total speech {tot:.2f}s")


asyncio.run(main())
