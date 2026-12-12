"""Single source of truth for timing: used by the Blender scene, the typography overlay and the audio mix.

Story order: tease (dark, unpowered) -> plug in, lights wake -> keys -> encoder -> hero.
Events are written relative to the start of their shot, so shots can be re-timed in one place."""
import json, sys

FPS = 30
DUR = 15.0
FRAMES = 450

# shot -> [first frame, end frame)   (cuts land on whole frames)
SHOTS = {
    "A": (0, 90),      # 0.0 - 3.0   macro: brass knurl in the dark, device unpowered
    "D": (90, 156),    # 3.0 - 5.2   USB-C: plug seats, lights wake
    "B": (156, 234),   # 5.2 - 7.8   three tactile keys
    "C": (234, 324),   # 7.8 - 10.8  encoder
    "E": (324, 450),   # 10.8 - 15.0 hero + title
}
ORDER = ["A", "D", "B", "C", "E"]
def start(shot): return SHOTS[shot][0] / FPS
def end(shot): return SHOTS[shot][1] / FPS
def _at(shot, rel): return round(start(shot) + rel, 4)

# key presses: (time the key bottoms out, key index 0..2)
KEYS = (
    [(_at("B", r), k) for r, k in ((0.50, 0), (0.84, 1), (1.18, 2), (1.86, 2), (1.98, 1), (2.10, 0))]   # one by one, then a fast roll back
    + [(_at("E", r), k) for r, k in ((0.62, 0), (0.76, 1), (0.90, 2))]                                     # signature roll
)

# encoder detents: (time of click, direction)   +1 = clockwise = LED arc grows
TICKS = (
    [(_at("A", r), 1) for r in (1.10, 1.72, 2.30)]                                                          # three slow ticks in the dark
    + [(_at("C", r), 1) for r in (0.60, 0.82, 1.00, 1.14, 1.25, 1.35, 1.44, 1.53, 1.63, 1.75, 1.90, 2.09, 2.33)]  # a flick
    + [(_at("C", r), -1) for r in (2.62, 2.76)]                                                             # two back
    + [(_at("E", r), -1) for r in (1.22, 1.34, 1.48, 1.66)]                                                 # signature: four back
)

PLUG = _at("D", 0.92)       # USB-C plug seats
WAKE = _at("D", 1.10)       # lights wake after plug-in
HIT_1 = start("D")          # sub hit on the first cut
HIT_2 = start("E")          # sub hit on the hero
CUTS = [start("B"), start("C")]   # the two softer cuts in between
GLINT = _at("E", 2.45)      # light glint across the chamfer
TITLE_IN = _at("E", 1.05)
FADE_OUT = _at("E", 3.55)

# LED arc level (dots lit) at the start of each powered shot; kept continuous across the cuts
LED_IDLE = 8.0
LED_START = {"C": LED_IDLE, "E": LED_IDLE + 13 - 2}
RING_IDLE = 0.28            # idle brightness of the key light rings once the device is awake

CAPTIONS = [
    # (t_in, t_out, index, title, sub)
    (_at("D", 0.25), _at("D", 2.02), "01", "USB-C", "Plug in. No drivers."),
    (_at("B", 0.25), _at("B", 2.42), "02", "Three tactile keys", "Hot-swap switches  /  2.0 mm travel"),
    (_at("C", 0.25), _at("C", 2.82), "03", "Knurled brass encoder", "24 detents  /  push to select"),
]

def as_dict():
    return dict(fps=FPS, dur=DUR, frames=FRAMES, shots=SHOTS, keys=KEYS, ticks=TICKS, plug=PLUG, wake=WAKE,
                hit1=HIT_1, hit2=HIT_2, cuts=CUTS, glint=GLINT, title_in=TITLE_IN, fade_out=FADE_OUT, captions=CAPTIONS)

if __name__ == "__main__":
    json.dump(as_dict(), open(sys.argv[1], "w") if len(sys.argv) > 1 else sys.stdout, indent=1)
