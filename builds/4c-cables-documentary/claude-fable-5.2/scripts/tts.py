#!/usr/bin/env python3
"""Generate the narration with edge-tts (free Microsoft Edge neural voices).

Reads script.txt, synthesises one clip per beat and stores word-level
timestamps so every camera move / caption can be locked to the spoken word.

  .venv/bin/python scripts/tts.py [--voice en-US-AndrewMultilingualNeural] [--rate +0%]

Outputs: audio/vo/beat{1..5}.mp3, audio/vo/beat{n}.wav, build/words.json
"""
import argparse
import asyncio
import json
import re
import subprocess
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parent.parent


def read_beats():
    text = (ROOT / "script.txt").read_text()
    parts = re.split(r"^\[(\d) · [^\]]+\]\s*$", text, flags=re.M)
    beats = []
    for i in range(1, len(parts), 2):
        beats.append((int(parts[i]), " ".join(parts[i + 1].split())))
    return beats


async def synth(text, voice, rate, out_mp3):
    com = edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary")
    words = []
    with open(out_mp3, "wb") as f:
        async for chunk in com.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                words.append(
                    {
                        "w": chunk["text"],
                        "t": round(chunk["offset"] / 1e7, 3),
                        "d": round(chunk["duration"] / 1e7, 3),
                    }
                )
    return words


def duration(path):
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)]
    )
    return float(out)


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voice", default="en-US-AndrewMultilingualNeural")
    ap.add_argument("--rate", default="+8%")
    ap.add_argument("--final-rate", default="+0%", help="rate for the closing line (slower = more weight)")
    ap.add_argument("--only", type=int, nargs="*", help="re-synthesise just these beats, keep the other clips")
    args = ap.parse_args()

    vo = ROOT / "audio" / "vo"
    vo.mkdir(parents=True, exist_ok=True)
    (ROOT / "build").mkdir(exist_ok=True)
    result = {"voice": args.voice, "rate": args.rate, "finalRate": args.final_rate, "beats": []}
    prev = {}
    if args.only and (ROOT / "build" / "words.json").exists():
        prev = {b["n"]: b for b in json.loads((ROOT / "build" / "words.json").read_text())["beats"]}
    for n, text in read_beats():
        if args.only and n not in args.only and n in prev and prev[n]["text"] == text:
            result["beats"].append(prev[n])
            print(f"beat {n}: kept")
            continue
        mp3 = vo / f"beat{n}.mp3"
        rate = args.final_rate if n == 5 else args.rate
        for attempt in range(6):  # the free endpoint occasionally drops a connection
            try:
                words = await asyncio.wait_for(synth(text, args.voice, rate, mp3), timeout=25)
                break
            except Exception as e:  # noqa: BLE001
                print(f"  retry beat {n} ({type(e).__name__})")
                await asyncio.sleep(1.5 * (attempt + 1))
        else:
            raise SystemExit(f"TTS failed for beat {n}")
        wav = vo / f"beat{n}.wav"
        # trim leading/trailing silence so placement is exact; word times are
        # re-based on the trimmed start.
        subprocess.check_call(
            ["ffmpeg", "-y", "-v", "error", "-i", str(mp3), "-ar", "48000", "-ac", "1", str(wav)]
        )
        speech_end = words[-1]["t"] + words[-1]["d"]
        result["beats"].append(
            {"n": n, "text": text, "file": f"audio/vo/beat{n}.wav", "dur": round(duration(wav), 3),
             "speechEnd": round(speech_end, 3), "words": words}
        )
        print(f"beat {n}: {duration(wav):.2f}s file, speech {words[0]['t']:.2f}-{speech_end:.2f}s, {len(text.split())} words")
    total_words = sum(len(b["text"].split()) for b in result["beats"])
    print("total words:", total_words, " total speech:", round(sum(b["speechEnd"] for b in result["beats"]), 2))
    (ROOT / "build" / "words.json").write_text(json.dumps(result, indent=1))


asyncio.run(main())
