"""Generate the voiceover with edge-tts (free Microsoft Edge neural TTS) and
dump per-word timestamps so every animation beat can be locked to the audio.

usage: uv run --with edge-tts python tools/tts.py [voice] [rate]
writes: audio/vo.mp3, audio/words.json
"""
import asyncio, json, sys, pathlib
import edge_tts

ROOT = pathlib.Path(__file__).resolve().parent.parent
VOICE = sys.argv[1] if len(sys.argv) > 1 else "en-US-AndrewNeural"
RATE = sys.argv[2] if len(sys.argv) > 2 else "+10%"
OUT = sys.argv[3] if len(sys.argv) > 3 else "vo"


async def main():
    text = (ROOT / "script.txt").read_text().strip()
    com = edge_tts.Communicate(text, VOICE, rate=RATE, boundary="WordBoundary")
    words = []
    with open(ROOT / "audio" / f"{OUT}.mp3", "wb") as f:
        async for chunk in com.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                words.append({
                    "text": chunk["text"],
                    "start": round(chunk["offset"] / 1e7, 3),
                    "end": round((chunk["offset"] + chunk["duration"]) / 1e7, 3),
                })
    (ROOT / "audio" / f"{OUT}.words.json").write_text(json.dumps(
        {"voice": VOICE, "rate": RATE, "words": words}, indent=1))
    print(VOICE, RATE, "words:", len(words), "last word ends:", words[-1]["end"])

asyncio.run(main())
