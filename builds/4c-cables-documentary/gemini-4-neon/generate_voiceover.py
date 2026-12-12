#!/usr/bin/env python3
"""
Generate documentary voiceover narration using edge-tts with exact word-level timestamps.
Generates each of the 5 beats cleanly, trims ONLY trailing/leading dead silence safely,
assembles a single 30.0-second narration track (audio/vo.wav), and writes audio/timing.json.
"""
import asyncio
import json
import os
import subprocess
import edge_tts

ROOT = os.path.dirname(os.path.abspath(__file__))
AUDIO_DIR = os.path.join(ROOT, "audio")
BEATS_DIR = os.path.join(AUDIO_DIR, "beats")
os.makedirs(BEATS_DIR, exist_ok=True)

VOICE = "en-US-AndrewNeural"
RATE = "+2%"
PITCH = "-2Hz"

BEATS = [
    {
        "id": "beat1_hook",
        "target_start": 0.20,
        "text": "Forget satellites. Ninety-nine percent of intercontinental data runs along the ocean floor.",
    },
    {
        "id": "beat2_scale",
        "target_start": 5.05,
        "text": "Over five hundred subsea cables span one point four million kilometers across every ocean.",
    },
    {
        "id": "beat3_cross_section",
        "target_start": 10.65,
        "text": "Barely garden-hose wide, steel armor and copper shield hair-thin glass fibers pulsing pure light.",
    },
    {
        "id": "beat4_danger",
        "target_start": 17.20,
        "text": "Yet one dragging ship anchor can snap a lifeline, sending deep-sea repair ships to haul and splice it.",
    },
    {
        "id": "beat5_takeaway",
        "target_start": 24.40,
        "text": "The cloud isn't in the sky. It sleeps on the ocean floor.",
    },
]


def ffprobe_duration(path: str) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            path,
        ],
        text=True,
    )
    return float(out.strip())


async def synth_beat(beat: dict) -> dict:
    mp3_path = os.path.join(BEATS_DIR, f"{beat['id']}.mp3")
    wav_path = os.path.join(BEATS_DIR, f"{beat['id']}.wav")
    communicate = edge_tts.Communicate(
        beat["text"],
        VOICE,
        rate=RATE,
        pitch=PITCH,
        boundary="WordBoundary",
    )
    words = []
    with open(mp3_path, "wb") as f:
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                words.append(
                    {
                        "word": chunk["text"],
                        "offset": round(chunk["offset"] / 10_000_000.0, 4),
                        "duration": round(chunk["duration"] / 10_000_000.0, 4),
                    }
                )

    # Convert to 48kHz mono WAV and trim ONLY trailing silence (via areverse) so internal
    # sentence pauses are 100% preserved and word offsets stay exact!
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            mp3_path,
            "-af",
            "areverse,silenceremove=start_periods=1:start_silence=0.06:start_threshold=-50dB,areverse",
            "-ar",
            "48000",
            "-ac",
            "1",
            wav_path,
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    dur = ffprobe_duration(wav_path)
    return {
        "id": beat["id"],
        "text": beat["text"],
        "wav_path": wav_path,
        "duration": round(dur, 4),
        "words": words,
        "target_start": beat["target_start"],
    }


async def main() -> None:
    results = []
    for beat in BEATS:
        print(f"Synthesizing {beat['id']}...")
        res = await synth_beat(beat)
        print(f"  duration = {res['duration']:.3f}s ({len(res['words'])} words)")
        results.append(res)

    cursor = 0.18
    min_gap = 0.32
    scheduled = []
    for r in results:
        start = max(cursor, r["target_start"])
        end = start + r["duration"]
        scheduled.append(
            {
                "id": r["id"],
                "text": r["text"],
                "wav_path": r["wav_path"],
                "start": round(start, 4),
                "end": round(end, 4),
                "duration": r["duration"],
                "words": [
                    {
                        "word": w["word"],
                        "start": round(start + w["offset"], 4),
                        "end": round(start + w["offset"] + w["duration"], 4),
                    }
                    for w in r["words"]
                ],
            }
        )
        cursor = end + min_gap

    total_voice_end = scheduled[-1]["end"]
    print(f"\nScheduled voiceover timeline (ends at {total_voice_end:.3f}s):")
    for s in scheduled:
        print(f"  {s['id']:22s}  {s['start']:6.2f}s -> {s['end']:6.2f}s  ({s['duration']:.2f}s)")

    total_duration = 30.0 if total_voice_end <= 29.2 else round(total_voice_end + 1.0, 2)
    print(f"Total video duration target: {total_duration:.2f}s")

    inputs = ["-f", "lavfi", "-t", f"{total_duration:.3f}", "-i", "anullsrc=r=48000:cl=stereo"]
    filter_parts = []
    mix_labels = ["[0:a]"]
    for idx, s in enumerate(scheduled, start=1):
        inputs.extend(["-i", s["wav_path"]])
        delay_ms = int(round(s["start"] * 1000))
        filter_parts.append(
            f"[{idx}:a]aformat=channel_layouts=stereo,adelay={delay_ms}|{delay_ms}[b{idx}]"
        )
        mix_labels.append(f"[b{idx}]")

    filter_complex = (
        ";".join(filter_parts)
        + f";{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=first:normalize=0,"
        "highpass=f=75,acompressor=threshold=-18dB:ratio=2.5:attack=8:release=120,"
        "alimiter=limit=0.95[out]"
    )
    vo_out = os.path.join(AUDIO_DIR, "vo.wav")
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            *inputs,
            "-filter_complex",
            filter_complex,
            "-map",
            "[out]",
            "-ar",
            "48000",
            "-ac",
            "2",
            vo_out,
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    print(f"Wrote {vo_out} ({ffprobe_duration(vo_out):.3f}s)")

    manifest = {
        "voice": VOICE,
        "rate": RATE,
        "pitch": PITCH,
        "fps": 30,
        "total_duration": total_duration,
        "total_frames": int(round(total_duration * 30)),
        "beats": [
            {
                "id": s["id"],
                "text": s["text"],
                "start": s["start"],
                "end": s["end"],
                "duration": s["duration"],
                "words": s["words"],
            }
            for s in scheduled
        ],
    }
    timing_path = os.path.join(AUDIO_DIR, "timing.json")
    with open(timing_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(f"Wrote {timing_path}")


if __name__ == "__main__":
    asyncio.run(main())
