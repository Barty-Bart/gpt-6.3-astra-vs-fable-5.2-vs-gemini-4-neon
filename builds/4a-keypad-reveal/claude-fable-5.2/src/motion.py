"""Motion for the K3 Dial film: physically-motivated easing (springs, damped settles) + per-shot camera/light direction.
All lengths in millimetres, time in seconds (absolute film time). No bpy dependency."""
from math import sin, cos, pi, exp, sqrt, radians
import timeline as TL

N_LIGHTS = 6
def span(shot): return TL.start(shot), TL.end(shot)
N_CARDS = 2
LIGHT_SCALE = 0.03
EXPOSURE = {"A": 0.0, "B": 0.0, "C": 0.0, "D": 0.0, "E": 0.0}

Z1 = 13.0
HY = 21.0
KEY_X = [-41.8, -22.75, -3.7]
KEY_TRAVEL = 2.0
DIAL_X = 35.0
DETENT = radians(15.0)
LED_N = 21
USB_Z = 5.6
PLUG_SEAT = (0.0, HY - 6.5, USB_Z)
WARM = (1.0, 0.86, 0.70)
COOL = (0.74, 0.86, 1.0)
WHITE = (1.0, 0.985, 0.96)

# ----------------------------------------------------------------------------- easing / physics
def clamp(x, a=0.0, b=1.0): return a if x < a else b if x > b else x
def lerp(a, b, u): return a + (b - a) * u
def lerp3(a, b, u): return tuple(lerp(a[i], b[i], u) for i in range(3))
def smooth(x): x = clamp(x); return x * x * (3 - 2 * x)
def smoother(x): x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10)     # minimum-jerk profile (hand / dolly moves)
def ease_out(x, p=2.2): return 1 - (1 - clamp(x)) ** p

def spring_step(tau, freq, zeta):
    """Unit step response of an under-damped spring (mass snapping to a new rest position)."""
    if tau <= 0: return 0.0
    w = 2 * pi * freq
    wd = w * sqrt(1 - zeta * zeta)
    return 1 - exp(-zeta * w * tau) * (cos(wd * tau) + (zeta * w / wd) * sin(wd * tau))

def crit_step(tau, w):
    """Critically damped approach: starts at rest, never overshoots (heavy camera on a dolly)."""
    if tau <= 0: return 0.0
    return 1 - (1 + w * tau) * exp(-w * tau)

def punch(tau, decay):
    return exp(-tau / decay) if tau >= 0 else 0.0

# ----------------------------------------------------------------------------- mechanics
PRESS_T = 0.070      # finger travel time to bottom-out
HOLD_T = 0.060

def key_depth(k, t):
    d = 0.0
    for tb, kk in TL.KEYS:
        if kk != k: continue
        tau = t - (tb - PRESS_T)
        if tau <= 0: continue
        if tau < PRESS_T:
            x = tau / PRESS_T
            v = x ** 1.8                                    # finger accelerates into the tactile bump, hard stop at the bottom
        elif tau < PRESS_T + HOLD_T:
            s = tau - PRESS_T
            v = 1.0 - 0.06 * exp(-s / 0.012) * abs(sin(2 * pi * 55 * s))     # tiny bottom-out chatter
        else:
            s = tau - PRESS_T - HOLD_T
            v = 1 - spring_step(s, 15.0, 0.36)              # return spring, under-damped
            if v < 0: v = -0.45 * v                         # cap hits its top stop and bounces
        d = max(d, v)
    return d * KEY_TRAVEL

def key_glow(k, t, base=0.0):
    g = 0.0
    for tb, kk in TL.KEYS:
        if kk != k: continue
        tau = t - tb
        if tau > -0.035:
            g = max(g, smooth((tau + 0.035) / 0.035) * exp(-max(tau, 0) / 0.42))
    return base + (1.0 - base) * g

def dial_angle(t, t_from, t_to):
    """Detent action: torque builds (small creep), snaps over the detent, rings and settles."""
    a = 0.0
    for tk, direction in TL.TICKS:
        if not (t_from <= tk < t_to): continue
        creep = 0.14 * smooth((t - (tk - 0.13)) / 0.11)
        snap = 0.86 * spring_step(t - (tk - 0.016), 17.0, 0.40)
        a += direction * (creep + snap)
    return -a * DETENT          # positive direction = clockwise seen from above

def led_level(t, t_from, t_to, base):
    L = base
    for tk, direction in TL.TICKS:
        if t_from <= tk < t_to:
            L += direction * smooth((t - tk + 0.01) / 0.05)
    return L

def led_values(level, gain=1.0):
    return [clamp(level - i) * gain for i in range(LED_N)]

def orbit(center, az_deg, el_deg, dist):
    az, el = radians(az_deg), radians(el_deg)
    return (center[0] + dist * cos(el) * cos(az), center[1] + dist * cos(el) * sin(az), center[2] + dist * sin(el))

def light(pos, tgt, size, power, color=WHITE, roll=0.0, spread=180.0, link=None):
    """link: None = lights everything, 'product' / 'floor' = light-linked to that collection only (static per shot)."""
    return dict(pos=pos, tgt=tgt, size=size, power=max(power, 0.0), color=color, roll=roll, spread=spread, link=link)

def card(pos, size, power, tgt=None):
    c = dict(pos=pos, size=size, power=max(power, 0.0))
    if tgt is not None: c["tgt"] = tgt
    return c

def base_state():
    return dict(key_depth=[0, 0, 0], key_glow=[0, 0, 0], dial_angle=0.0, leds=[0.0] * LED_N, plug=None, device_off=(0, 0, 0), lights=[], cards=[])

# ----------------------------------------------------------------------------- shot A: macro, brass in the dark
def shot_A(t):
    s0, s1 = span("A")
    u = (t - s0) / (s1 - s0)
    st = base_state()
    st["dial_angle"] = dial_angle(t, s0, s1)
    knob = (DIAL_X, 0.0, Z1 + 6.5)
    p = 0.75 * ease_out(u, 2.0) + 0.25 * u
    az = lerp(-68.0, -54.0, p)
    pos = orbit(knob, az, lerp(13.0, 17.0, p), lerp(108.0, 86.0, p))
    tgt = (DIAL_X - 4.0, 0.0, Z1 + 6.6)
    foc = (DIAL_X + 13.6 * cos(radians(az)), 13.6 * sin(radians(az)), Z1 + 6.5)
    st["cam"] = dict(pos=pos, tgt=tgt, lens=100.0, focus=foc, fstop=50.0)
    on = smooth((t - s0 - 0.10) / 0.9)
    sweep = lerp(-150.0, 120.0, smoother((t - s0 - 0.1) / 2.9))
    st["lights"] = [
        light((DIAL_X + sweep, -88.0, 36.0), knob, (9.0, 110.0), 2.6 * on, WARM),                 # travelling strip
        light((DIAL_X + 120.0, 70.0, 26.0), knob, (30.0, 90.0), 1.3 * on, COOL),                  # cool rim
        light((DIAL_X, 150.0, 70.0), knob, (160.0, 40.0), 1.0 * on, WHITE, link="product"),       # top edge sheen
        light((DIAL_X - 30.0, -150.0, 90.0), knob, (90.0, 60.0), 0.10 * on, WHITE),               # whisper of fill
    ]
    return st

# ----------------------------------------------------------------------------- shot B: three tactile keys (device awake)
def shot_B(t):
    s0, s1 = span("B")
    u = (t - s0) / (s1 - s0)
    st = base_state()
    st["key_depth"] = [key_depth(k, t) for k in range(3)]
    st["key_glow"] = [key_glow(k, t, base=TL.RING_IDLE) for k in range(3)]
    p = 0.8 * ease_out(u, 2.6) + 0.2 * u
    pos = lerp3((-96.0, -92.0, 41.0), (-46.0, -110.0, 36.0), p)
    tgt = lerp3((-32.0, -3.0, 13.0), (-19.0, -3.0, 13.0), p)
    st["cam"] = dict(pos=pos, tgt=tgt, lens=80.0, focus=(tgt[0], -6.0, 16.0), fstop=64.0)
    hit = 1.0 + 0.55 * punch(t - s0, 0.16)
    st["cards"] = [card((-25.0, -48.0, 0.3), (300.0, 75.0), 0.5 * hit)]
    st["lights"] = [
        light((-20.0, 190.0, 92.0), (-20.0, 0.0, 13.0), (320.0, 110.0), 7.5 * hit, WHITE),          # back sheen box
        light((-30.0, 10.0, 150.0), (-25.0, 0.0, 13.0), (130.0, 90.0), 1.3 * hit, WHITE),          # top soft
        light((-170.0, -30.0, 46.0), (-40.0, 0.0, 15.0), (18.0, 110.0), 4.2 * hit, WARM),          # warm rim, left
        light((110.0, -150.0, 34.0), (-10.0, 0.0, 14.0), (60.0, 40.0), 1.3 * hit, COOL),           # cool front kicker
        light((-20.0, 120.0, 30.0), (-22.0, 0.0, 17.0), (220.0, 10.0), 2.6 * hit, WHITE, link="product"),  # low back strip: edge highlights on the caps
    ]
    return st

# ----------------------------------------------------------------------------- shot C: the encoder
def shot_C(t):
    s0, s1 = span("C")
    u = (t - s0) / (s1 - s0)
    st = base_state()
    st["dial_angle"] = dial_angle(t, s0, s1)
    st["leds"] = led_values(led_level(t, s0, s1, TL.LED_START["C"]))
    st["key_glow"] = [TL.RING_IDLE] * 3
    knob = (DIAL_X, 0.0, Z1 + 6.0)
    p = 0.7 * ease_out(u, 2.4) + 0.3 * u
    az = lerp(-52.0, -80.0, p)
    pos = orbit(knob, az, lerp(36.0, 43.0, p), lerp(158.0, 132.0, p))
    tgt = (DIAL_X - 5.0, -1.0, Z1 + 3.0)
    foc = (DIAL_X + 10.0 * cos(radians(az)), 10.0 * sin(radians(az)), Z1 + 12.0)
    st["cam"] = dict(pos=pos, tgt=tgt, lens=85.0, focus=foc, fstop=36.0)
    hit = 1.0 + 0.6 * punch(t - s0, 0.16)
    st["lights"] = [
        light((35.0, 180.0, 135.0), (30.0, 0.0, 13.0), (300.0, 90.0), 10.0 * hit, WHITE),
        light((-70.0, -70.0, 34.0), knob, (18.0, 130.0), 2.0 * hit, WARM),
        light((160.0, -20.0, 44.0), knob, (20.0, 110.0), 1.6 * hit, COOL),
        light((30.0, 0.0, 170.0), knob, (90.0, 90.0), 0.9 * hit, WHITE),
    ]
    return st

# ----------------------------------------------------------------------------- shot D: USB-C
def plug_offset(t, s0):
    a = 46.0 - 39.0 * smoother((t - s0 - 0.10) / 0.62)          # hand brings the plug to the port mouth
    b = 7.0 * (clamp((t - (TL.PLUG - 0.13)) / 0.13) ** 1.7)  # push home, accelerating into the latch
    y = a - b
    tau = t - TL.PLUG
    if tau > 0:
        y += 0.16 * exp(-tau / 0.035) * sin(2 * pi * 28 * tau)   # latch recoil
    align = 1 - smoother((t - s0 - 0.10) / 0.55)
    return (2.8 * align, y, 1.6 * align)

def shot_D(t):
    s0, s1 = span("D")
    u = (t - s0) / (s1 - s0)
    st = base_state()
    ox, oy, oz = plug_offset(t, s0)
    st["plug"] = (PLUG_SEAT[0] + ox, PLUG_SEAT[1] + oy, PLUG_SEAT[2] + oz)
    tau = t - TL.PLUG
    nudge = -0.55 * exp(-tau / 0.07) * cos(2 * pi * 9 * tau) if tau > 0 else 0.0   # device shoved on its rubber feet
    st["device_off"] = (0.0, nudge, 0.0)
    # wake: rings ripple on, LED arc sweeps up then settles
    w = t - TL.WAKE
    st["key_glow"] = [0.0, 0.0, 0.0]
    for k in range(3):
        wk = w - 0.07 * (2 - k)
        if wk > 0:
            st["key_glow"][k] = TL.RING_IDLE + (1 - TL.RING_IDLE) * exp(-wk / 0.30) * smooth(wk / 0.05)
            st["key_glow"][k] *= smooth(wk / 0.05)
    if w > 0:
        up = smoother(w / 0.38) * LED_N
        down = (LED_N - TL.LED_IDLE) * smoother((w - 0.50) / 0.40)
        st["leds"] = led_values(up - down)
    p = 0.75 * ease_out(u, 2.4) + 0.25 * u
    pos = lerp3((84.0, 122.0, 50.0), (62.0, 114.0, 46.0), p)
    tgt = lerp3((7.0, 17.0, 8.5), (3.0, 15.0, 9.0), p)
    st["cam"] = dict(pos=pos, tgt=tgt, lens=66.0, focus=(0.0, HY + 7.0, USB_Z), fstop=52.0)
    hit = 1.0 + 0.7 * punch(t - s0, 0.18)
    st["cards"] = [card((0.0, HY + 30.0, 0.3), (340.0, 85.0), 0.8 * hit)]
    st["lights"] = [
        light((0.0, -210.0, 100.0), (0.0, 0.0, 13.0), (340.0, 90.0), 16.0 * hit, WHITE),           # sheen box (now opposite the camera)
        light((-130.0, 150.0, 24.0), (0.0, HY, 7.0), (24.0, 150.0), 3.4 * hit, WARM),             # strip raking the rear face
        light((170.0, 60.0, 60.0), (20.0, 25.0, 8.0), (20.0, 130.0), 3.4 * hit, COOL),            # cool kicker on plug + corner
        light((10.0, 70.0, 180.0), (0.0, 25.0, 8.0), (120.0, 90.0), 2.4 * hit, WHITE),            # top soft
    ]
    return st

# ----------------------------------------------------------------------------- shot E: hero + title
def shot_E(t):
    s0, s1 = span("E")
    u = (t - s0) / (s1 - s0)
    st = base_state()
    st["key_depth"] = [key_depth(k, t) for k in range(3)]
    st["key_glow"] = [key_glow(k, t, base=TL.RING_IDLE) for k in range(3)]
    st["dial_angle"] = dial_angle(t, s0, s1)
    st["leds"] = led_values(led_level(t, s0, s1, TL.LED_START["E"]))
    tau = t - s0
    pull = crit_step(tau + 0.10, 3.4)                       # dolly-back with inertia, then a slow drift
    drift = u
    center = (2.0, 0.0, 9.0)
    az = lerp(-121.0, -110.0, 0.7 * pull + 0.3 * drift)
    dist = lerp(288.0, 396.0, pull) + 14.0 * drift
    pos = orbit(center, az, lerp(27.0, 31.0, pull), dist)
    st["cam"] = dict(pos=pos, tgt=center, lens=75.0, focus=(0.0, -12.0, 14.0), fstop=20.0, shift_y=0.09)
    hit = 1.0 + 0.7 * punch(tau, 0.18)
    fade = 1.0 - smooth((t - TL.FADE_OUT) / 0.6)
    g = t - TL.GLINT
    gx = lerp(-190.0, 330.0, smoother((g + 0.45) / 0.9))
    gp = smooth((g + 0.45) / 0.2) * (1 - smooth((g - 0.25) / 0.2))
    k = hit * fade
    st["lights"] = [
        light((0.0, 340.0, 200.0), (0.0, 0.0, 13.0), (560.0, 170.0), 38.0 * k, WHITE, link="product"),   # back sheen box (product only)
        light((-20.0, 0.0, 300.0), (0.0, 0.0, 13.0), (200.0, 140.0), 5.0 * k, WHITE),                     # top soft: pool on the sweep
        light((-300.0, -60.0, 70.0), (-30.0, 0.0, 12.0), (30.0, 220.0), 9.0 * k, WARM),                   # warm rim, left
        light((300.0, -40.0, 80.0), (30.0, 0.0, 12.0), (30.0, 220.0), 5.0 * k, COOL),                     # cool rim, right
        light((gx, -150.0, 175.0), (gx - 60.0, -21.0, 13.0), (8.0, 150.0), 5.0 * gp * fade, WHITE, link="product"),  # glint strip
        light((0.0, 620.0, 150.0), (0.0, 220.0, 0.0), (900.0, 90.0), 26.0 * k, WHITE, link="floor"),      # horizon glow on the sweep
    ]
    st["cards"] = [card((-6.0, -44.0, 0.3), (360.0, 75.0), 0.55 * k)]
    return st

SHOT_FUNCS = {"A": shot_A, "B": shot_B, "C": shot_C, "D": shot_D, "E": shot_E}
