"""Generate energetic neural voiceover via edge-tts with exact word-level timestamps."""
import asyncio
import json
import os
import subprocess
import edge_tts

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
AUDIO_DIR = os.path.join(BASE_DIR, "audio")
os.makedirs(AUDIO_DIR, exist_ok=True)

VOICE = "en-US-AndrewNeural"
RATE = "+7%"
PITCH = "+2Hz"

# 7 punchy beats (~66 words) targeting ~24.8 seconds total duration
BEATS = [
    {
        "id": "hook",
        "text": "Why can you stare at a task for hours... without starting?",
        "pad_after": 0.28,
    },
    {
        "id": "friction",
        "text": "Because starting takes ten times more energy than continuing.",
        "pad_after": 0.25,
    },
    {
        "id": "twist",
        "text": "The fix? The Two-Minute Rule.",
        "pad_after": 0.30,
    },
    {
        "id": "slice",
        "text": "Shrink any dreaded mountain down to a two-minute first step.",
        "pad_after": 0.24,
    },
    {
        "id": "examples",
        "text": "Don't write the report—open the doc. Don't run five miles—tie your shoes.",
        "pad_after": 0.26,
    },
    {
        "id": "snowball",
        "text": "Cross two minutes, friction vanishes, and momentum snowballs downhill.",
        "pad_after": 0.30,
    },
    {
        "id": "punchline",
        "text": "Stop waiting for motivation. Just start for two minutes.",
        "pad_after": 0.85,  # crisp visual hold on victory badge at end
    },
]


def get_duration(path: str) -> float:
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


async def synth_beat(beat: dict, idx: int):
    raw_mp3 = os.path.join(AUDIO_DIR, f"beat_{idx:02d}_{beat['id']}.mp3")
    wav_path = os.path.join(AUDIO_DIR, f"beat_{idx:02d}_{beat['id']}.wav")
    comm = edge_tts.Communicate(
        beat["text"],
        voice=VOICE,
        rate=RATE,
        pitch=PITCH,
        boundary="WordBoundary",
    )
    words = []
    with open(raw_mp3, "wb") as f:
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                words.append(
                    {
                        "word": chunk["text"],
                        "start": chunk["offset"] / 10_000_000.0,
                        "duration": chunk["duration"] / 10_000_000.0,
                    }
                )

    # Trim trailing/leading dead silence lightly so transitions feel snappy
    # Wait: keep leading intact so WordBoundary offsets remain 100% aligned!
    # Just convert to 48kHz stereo PCM WAV and measure exact active end from last word + 0.14s tail
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            raw_mp3,
            "-ar",
            "48000",
            "-ac",
            "2",
            wav_path,
        ],
        check=True,
    )
    full_dur = get_duration(wav_path)
    if words:
        last_end = words[-1]["start"] + words[-1]["duration"]
        # Trim excessive TTS trailing silence while keeping natural breath tail
        trim_dur = min(full_dur, last_end + 0.14)
    else:
        trim_dur = full_dur

    trimmed_wav = os.path.join(AUDIO_DIR, f"beat_{idx:02d}_{beat['id']}_trim.wav")
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            wav_path,
            "-t",
            f"{trim_dur:.4f}",
            "-af",
            "afade=t=out:st=" + f"{max(0.0, trim_dur - 0.04):.4f}:d=0.04",
            "-ar",
            "48000",
            "-ac",
            "2",
            trimmed_wav,
        ],
        check=True,
    )
    return trimmed_wav, trim_dur, words


async def main():
    lead_in = 0.25  # brief 0.25s visual hook-in before first syllable
    cursor = lead_in
    all_words = []
    beat_timings = []
    concat_parts = []

    # Generate leading silence
    lead_wav = os.path.join(AUDIO_DIR, "sil_lead.wav")
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            f"anullsrc=r=48000:cl=stereo:d={lead_in:.4f}",
            lead_wav,
        ],
        check=True,
    )
    concat_parts.append(lead_wav)

    for idx, beat in enumerate(BEATS):
        wav_path, dur, words = await synth_beat(beat, idx)
        beat_start = cursor
        beat_speech_end = cursor + dur
        beat_end = beat_speech_end + beat["pad_after"]

        shifted_words = []
        for w in words:
            sw = {
                "word": w["word"],
                "start": round(beat_start + w["start"], 4),
                "end": round(beat_start + w["start"] + w["duration"], 4),
                "beat": beat["id"],
            }
            all_words.append(sw)
            shifted_words.append(sw)

        beat_timings.append(
            {
                "id": beat["id"],
                "text": beat["text"],
                "start": round(beat_start, 4),
                "speech_end": round(beat_speech_end, 4),
                "end": round(beat_end, 4),
                "words": shifted_words,
            }
        )

        concat_parts.append(wav_path)
        pad_wav = os.path.join(AUDIO_DIR, f"sil_pad_{idx:02d}.wav")
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-f",
                "lavfi",
                "-i",
                f"anullsrc=r=48000:cl=stereo:d={beat['pad_after']:.4f}",
                pad_wav,
            ],
            check=True,
        )
        concat_parts.append(pad_wav)
        cursor = beat_end

    # Concatenate into audio/vo.wav
    list_file = os.path.join(AUDIO_DIR, "concat.txt")
    with open(list_file, "w") as f:
        for p in concat_parts:
            f.write(f"file '{p}'\n")

    vo_wav = os.path.join(AUDIO_DIR, "vo.wav")
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            list_file,
            "-ar",
            "48000",
            "-ac",
            "2",
            vo_wav,
        ],
        check=True,
    )

    total_dur = get_duration(vo_wav)
    timing = {
        "voice": VOICE,
        "rate": RATE,
        "pitch": PITCH,
        "total_duration": round(total_dur, 4),
        "fps": 30,
        "total_frames": int(round(total_dur * 30)),
        "beats": beat_timings,
        "words": all_words,
    }
    timing_path = os.path.join(AUDIO_DIR, "timing.json")
    with open(timing_path, "w") as f:
        json.dump(timing, f, indent=2)

    print(f"Generated {vo_wav}: {total_dur:.2f}s ({timing['total_frames']} frames)")
    for b in beat_timings:
        print(f"  [{b['start']:5.2f}s - {b['end']:5.2f}s] ({b['id']}): {b['text']}")


if __name__ == "__main__":
    asyncio.run(main())
