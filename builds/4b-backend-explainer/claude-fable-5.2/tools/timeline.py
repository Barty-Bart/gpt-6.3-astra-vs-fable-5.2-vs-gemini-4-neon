#!/usr/bin/env python3
"""Lay the voiceover beats on the master clock and derive every animation /
SFX cue from the *actual* spoken word timings.  Single source of truth for
both the Three.js scene (web/timeline.json) and the audio mix."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
raw = json.loads((ROOT / "audio/vo/vo_raw.json").read_text())

FPS = 30
LEAD = 0.70                               # silence before the first word
GAPS = [0.40, 0.30, 0.30, 0.30, 0.40]     # breathing room between beats
TAIL = 1.25                               # hold on the closing frame

beats, t = [], LEAD
for i, b in enumerate(raw["beats"]):
    words = [{"w": w["w"], "t0": round(t + w["t0"], 3), "t1": round(t + w["t1"], 3)} for w in b["words"]]
    beats.append({"n": b["n"], "id": b["id"], "text": b["text"], "start": round(t, 3),
                  "end": round(t + b["dur"], 3), "words": words})
    t += b["dur"] + (GAPS[i] if i < len(GAPS) else 0)
total = round((t + TAIL) * FPS) / FPS


def w(n, word, nth=0):
    hits = [x for x in beats[n - 1]["words"] if x["w"].lower().strip(".,") == word.lower()]
    return hits[nth]["t0"]


ev = {}
ev["click"] = w(1, "Buy") + 0.04
ev["launch"] = ev["click"] + 0.32
ev["title2"] = w(1, "Here's") + 0.55
ev["dns_arrive"] = w(2, "DNS") - 0.06
ev["dns_resolve"] = w(2, "address") + 0.0
ev["dns_leave"] = w(2, "CDN") - 0.58
ev["cdn_arrive"] = w(2, "CDN") + 0.06
ev["cdn_files"] = w(2, "serves") + 0.10
ev["cdn_leave"] = w(2, "load") - 0.62
ev["lb_arrive"] = w(2, "load") + 0.14
ev["lb_swing"] = w(2, "picks") + 0.02
ev["lb_pick"] = w(2, "healthy") + 0.02
ev["lb_leave"] = w(2, "healthy") + 0.45
ev["api_arrive"] = w(3, "API") - 0.18
ev["api_logic"] = w(3, "runs")
ev["q1_leave"] = w(3, "checking") + 0.02
ev["q1_arrive"] = w(3, "first") + 0.12
ev["hit"] = w(3, "hit") + 0.02
ev["q1_return"] = ev["hit"] + 0.30
ev["q1_back"] = ev["hit"] + 0.78
ev["q2_leave"] = w(4, "miss") - 1.02
ev["q2_arrive"] = w(4, "miss") - 0.28
ev["miss"] = w(4, "miss") + 0.02
ev["db_leave"] = w(4, "goes") + 0.04
ev["db_arrive"] = w(4, "database") + 0.10
ev["db_found"] = w(4, "source") + 0.02
ev["db_return"] = w(4, "source") + 0.34
ev["db_back"] = ev["db_return"] + 0.72
ev["cache_fill"] = ev["db_return"] + 0.66
ev["job_emit"] = w(4, "Slow") + 0.02
ev["job_belt"] = w(4, "jobs") + 0.45
ev["job_label"] = w(4, "emails") - 0.05
ev["work1"] = w(4, "wait") + 0.30
ev["work2"] = ev["work1"] + 1.55
ev["resp_leave"] = w(5, "response") - 0.04
ev["resp_arrive"] = w(5, "back") + 0.72
ev["screen_update"] = w(5, "screen") + 0.06
ev["outro"] = w(6, "Many") - 0.02
ev["outro2"] = w(6, "Each") - 0.02
ev["end"] = total
ev = {k: round(v, 3) for k, v in ev.items()}

out = {"fps": FPS, "duration": total, "frames": round(total * FPS), "voice": raw["voice"],
       "rate": raw["rate"], "beats": beats, "ev": ev}
(ROOT / "web").mkdir(exist_ok=True)
(ROOT / "web/timeline.json").write_text(json.dumps(out, indent=1))
print(f"duration {total:.3f}s  frames {out['frames']}")
for b in beats:
    print(f"  beat {b['n']} {b['id']:10s} {b['start']:6.2f} → {b['end']:6.2f}")
print("  " + "  ".join(f"{k}={v:.2f}" for k, v in ev.items()))
