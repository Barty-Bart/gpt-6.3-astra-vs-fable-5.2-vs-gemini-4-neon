#!/usr/bin/env python3
"""Generate neural TTS narration beat-by-beat and produce build/timeline.json."""

import asyncio
import json
import subprocess
import sys
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build"
VO_DIR = BUILD / "vo_beats"

VOICE = "en-US-AndrewMultilingualNeural"
RATE = "+0%"
PITCH = "+0Hz"

BEATS = [
    {
        "id": "hook",
        "label": "CLIENT REQUEST",
        "caption": "What happens behind a single click?",
        "text": "What happens behind a single mouse click?",
        "gap_after": 0.45,
    },
    {
        "id": "cdn_lb",
        "label": "DNS · CDN · LOAD BALANCER",
        "caption": "DNS & CDN edge route traffic through a load balancer",
        "text": "First, DNS and a CDN edge route your request to a load balancer, spreading traffic across healthy servers.",
        "gap_after": 0.45,
    },
    {
        "id": "api_cache",
        "label": "API SERVER · REDIS CACHE",
        "caption": "API checks in-memory Redis cache first (< 1 ms)",
        "text": "An API server checks an in-memory Redis cache first, serving hot data in under a millisecond.",
        "gap_after": 0.45,
    },
    {
        "id": "db_queue",
        "label": "POSTGRESQL · ASYNC QUEUE",
        "caption": "Cache miss queries PostgreSQL & queues background jobs",
        "text": "On a miss, it queries PostgreSQL while sending slow background jobs to an async message queue.",
        "gap_after": 0.45,
    },
    {
        "id": "response",
        "label": "200 OK · RESPONSE",
        "caption": "Response races back to update your browser instantly",
        "text": "The response races back to your browser, updating the screen instantly.",
        "gap_after": 0.50,
    },
    {
        "id": "closing",
        "label": "SYSTEMS ARCHITECTURE",
        "caption": "One click. Seven layers. Under 100 milliseconds.",
        "text": "One click. Seven layers. Under a hundred milliseconds.",
        "gap_after": 0.0,
    },
]


def probe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    ).strip()
    return float(out)


TEMPO = 1.06


def trim_silence_to_wav(src_mp3: Path, dst_wav: Path) -> tuple[float, float]:
    """Convert to 48kHz mono WAV, apply subtle studio pace polish, and return (dur, leading_trim_sec)."""
    # Measure how much leading silence is stripped so WordBoundary offsets stay sample-accurate
    raw_wav = dst_wav.with_suffix(".raw.wav")
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            str(src_mp3),
            "-ar",
            "48000",
            "-ac",
            "1",
            "-c:a",
            "pcm_s16le",
            str(raw_wav),
        ],
        check=True,
    )
    start_trimmed = dst_wav.with_suffix(".st.wav")
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            str(raw_wav),
            "-af",
            "silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB",
            "-ar",
            "48000",
            "-ac",
            "1",
            "-c:a",
            "pcm_s16le",
            str(start_trimmed),
        ],
        check=True,
    )
    leading_trim = max(0.0, probe_duration(raw_wav) - probe_duration(start_trimmed))
    raw_wav.unlink(missing_ok=True)
    start_trimmed.unlink(missing_ok=True)

    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            str(src_mp3),
            "-af",
            f"silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB,areverse,atempo={TEMPO},apad=pad_dur=0.03",
            "-ar",
            "48000",
            "-ac",
            "1",
            "-c:a",
            "pcm_s16le",
            str(dst_wav),
        ],
        check=True,
    )
    return probe_duration(dst_wav), leading_trim


async def synth_beat(beat: dict, voice: str, rate: str) -> tuple[Path, list]:
    VO_DIR.mkdir(parents=True, exist_ok=True)
    mp3_path = VO_DIR / f"{beat['id']}.mp3"
    words_path = VO_DIR / f"{beat['id']}.words.json"

    if mp3_path.exists() and mp3_path.stat().st_size > 2000 and words_path.exists():
        words = json.loads(words_path.read_text())
        if len(words) > 0:
            print(f"  [cached] {beat['id']} ({len(words)} words)")
            return mp3_path, words

    last_err = None
    for attempt in range(1, 6):
        word_marks = []
        try:
            comm = edge_tts.Communicate(
                beat["text"],
                voice=voice,
                rate=rate,
                pitch=PITCH,
                boundary="WordBoundary",
            )
            tmp_mp3 = VO_DIR / f"{beat['id']}.tmp.mp3"
            with open(tmp_mp3, "wb") as f:
                async for chunk in comm.stream():
                    if chunk["type"] == "audio":
                        f.write(chunk["data"])
                    elif chunk["type"] == "WordBoundary":
                        word_marks.append(
                            {
                                "text": chunk["text"],
                                "offset": chunk["offset"] / 10_000_000.0,
                                "duration": chunk["duration"] / 10_000_000.0,
                            }
                        )
            if tmp_mp3.stat().st_size > 1000 and len(word_marks) > 0:
                tmp_mp3.replace(mp3_path)
                words_path.write_text(json.dumps(word_marks, indent=2))
                return mp3_path, word_marks
        except Exception as exc:
            last_err = exc
            print(f"  [retry {attempt}/5] {beat['id']} failed: {exc}")
            await asyncio.sleep(2.0 * attempt)
    raise RuntimeError(f"Failed to synthesize {beat['id']} after 5 attempts: {last_err}")


async def main():
    BUILD.mkdir(parents=True, exist_ok=True)
    VO_DIR.mkdir(parents=True, exist_ok=True)

    voice = VOICE
    rate = RATE
    print(f"Synthesizing {len(BEATS)} beats with edge-tts ({voice}, rate={rate})...")

    raw_clips = []
    for beat in BEATS:
        mp3_path, word_marks = await synth_beat(beat, voice, rate)
        wav_path = VO_DIR / f"{beat['id']}.wav"
        dur, leading_trim = trim_silence_to_wav(mp3_path, wav_path)
        scaled_words = [
            {
                "text": w["text"],
                "offset": round(max(0.0, (w["offset"] - leading_trim) / TEMPO), 4),
                "duration": round(w["duration"] / TEMPO, 4),
            }
            for w in word_marks
        ]
        print(f"  [{beat['id']:10s}] {dur:.3f}s ({len(scaled_words)} words, trim={leading_trim:.3f}s) — {beat['text']}")
        raw_clips.append((beat, wav_path, dur, scaled_words))

    # Target exact 30.0s (900 frames at 30 fps) with natural cinematic breathing room
    lead_in = 0.45
    spoken_total = sum(d for _, _, d, _ in raw_clips)
    target_total = 30.0
    extra = target_total - (lead_in + spoken_total)
    tail_out = round(max(0.85, min(1.35, extra * 0.36)), 4)
    per_gap = round(max(0.24, (extra - tail_out) / (len(BEATS) - 1)), 4)
    for b, _, _, _ in raw_clips[:-1]:
        b["gap_after"] = per_gap
    est_total = lead_in + spoken_total + sum(b["gap_after"] for b, _, _, _ in raw_clips) + tail_out
    print(f"Spoken total: {spoken_total:.3f}s | per_gap={per_gap:.3f}s | tail={tail_out:.3f}s | total={est_total:.3f}s")

    # Round total duration to exact integer frames at 30 fps
    fps = 30
    total_frames = int(round(est_total * fps))
    total_duration = total_frames / fps

    # Build timeline entries
    cursor = lead_in
    timeline_beats = []
    for i, (beat, wav_path, dur, word_marks) in enumerate(raw_clips):
        start = round(cursor, 4)
        end = round(cursor + dur, 4)
        next_start = round(end + beat["gap_after"], 4) if i < len(raw_clips) - 1 else round(total_duration, 4)
        timeline_beats.append(
            {
                "index": i,
                "id": beat["id"],
                "label": beat["label"],
                "caption": beat["caption"],
                "text": beat["text"],
                "wav": str(wav_path.relative_to(ROOT)),
                "speak_start": start,
                "speak_end": end,
                "beat_start": 0.0 if i == 0 else round(start - 0.15, 4),
                "beat_end": next_start if i == len(raw_clips) - 1 else round(next_start - 0.15, 4),
                "duration": round(dur, 4),
                "words": word_marks,
            }
        )
        cursor = next_start

    # Assemble single clean narration WAV using ffmpeg adelay + amix
    vo_master = BUILD / "vo_master.wav"
    cmd = ["ffmpeg", "-y", "-v", "error"]
    for b in timeline_beats:
        cmd += ["-i", str(ROOT / b["wav"])]
    filter_parts = []
    mix_inputs = []
    for i, b in enumerate(timeline_beats):
        delay_ms = int(round(b["speak_start"] * 1000))
        filter_parts.append(f"[{i}:a]adelay={delay_ms}|{delay_ms},apad=whole_dur={total_duration:.4f}[v{i}]")
        mix_inputs.append(f"[v{i}]")
    filter_complex = ";".join(filter_parts) + f";{''.join(mix_inputs)}amix=inputs={len(timeline_beats)}:duration=longest:normalize=0,atrim=0:{total_duration:.4f},asetpts=PTS-STARTPTS[out]"
    cmd += [
        "-filter_complex",
        filter_complex,
        "-map",
        "[out]",
        "-ar",
        "48000",
        "-ac",
        "2",
        "-c:a",
        "pcm_s16le",
        str(vo_master),
    ]
    subprocess.run(cmd, check=True)

    timeline = {
        "fps": fps,
        "total_frames": total_frames,
        "total_duration": round(total_duration, 4),
        "voice": voice,
        "rate": rate,
        "lead_in": lead_in,
        "beats": timeline_beats,
    }
    timeline_path = BUILD / "timeline.json"
    timeline_path.write_text(json.dumps(timeline, indent=2))
    print(f"Wrote {vo_master.relative_to(ROOT)} ({probe_duration(vo_master):.3f}s) and {timeline_path.relative_to(ROOT)} ({total_frames} frames)")


if __name__ == "__main__":
    asyncio.run(main())
