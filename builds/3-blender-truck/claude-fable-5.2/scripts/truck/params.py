"""Shared dimensions (metres, truck frame: +X forward, +Y left, +Z up, ground z=0).

All geometry is authored at rest with CTRL_VEHICLE_ROOT at the world origin.
"""
import math

# ---------------------------------------------------------------- film
FPS = 24
F_START = 1
F_END = 336
SPEED = 2.5                      # m/s forward travel
RES = (1920, 1080)


def root_x(frame):
    """World X of CTRL_VEHICLE_ROOT at a (possibly fractional) frame."""
    return SPEED * (frame - F_START) / FPS


# ---------------------------------------------------------------- vehicle
WHEELBASE = 3.2
XF = 1.6                         # front axle x
XR = -1.6                        # rear axle x
HT = 0.81                        # half track (wheel centre plane |y|)
R_TIRE = 0.400                   # rolling radius at tread crown
TIRE_W = 0.27
ZW = R_TIRE                      # wheel centre height at rest
TRAVEL = 0.080                   # +/- suspension travel limit

X_NOSE = 2.57                    # front bumper face
X_TAIL = -2.73                   # rear bumper face
BODY_PIVOT_Z = 0.40              # CTRL_BODY origin height (roll/pitch pivot)

# frame rails
RAIL_W = 0.07
RAIL_H = 0.14

# rear suspension
LEAF_Y = 0.57                    # leaf spring centre |y|
LEAF_HALF = 0.66                 # main leaf half span
LEAF_T = 0.010                   # leaf thickness
LEAF_W = 0.062
LEAF_ZC = 0.495                  # main leaf centreline z at axle seat (rest)
LEAF_CAMBER = 0.100              # eye height above seat at rest
LEAF_EYE_SHIFT = 0.020           # rearward travel of rear eye at +80 mm
AXLE_TUBE_R = 0.045
DIFF_R = 0.175
AXLE_RATIO = 3.73

# front suspension (left side values; right side mirrored in y)
LCA_PIVOT = (1.60, 0.34, 0.30)   # centre of the inner pivot axis
LBJ = (1.60, 0.68, 0.27)         # lower ball joint at rest
UCA_PIVOT = (1.66, 0.44, 0.665)
UBJ = (1.60, 0.625, 0.68)
STEER_ARM = 0.14                 # steering arm length ahead of kingpin
STEER_RATIO = 15.0

# ---------------------------------------------------------------- road
TRENCH_HALF_W = 0.45
TRENCH_DEPTH = 0.55
TRENCH_X0 = -198.0               # full depth between X0+ramp and X1-ramp (runs the whole road)
TRENCH_X1 = 398.0
TRENCH_RAMP = 1.5
ROAD_X0 = -200.0             # the strip runs far past the filmed 35 m so its ends never show
ROAD_X1 = 400.0
ROAD_HALF_W = 3.6

# (centre x, length, height, side)  side: 'B' both tracks/full width,
# 'L' left track only, 'R' right track only
BUMPS = [
    (4.60, 1.8, 0.045, 'B'),     # side-profile shot: front axle f~30, rear f~61
    (9.80, 2.0, 0.035, 'L'),     # gentle one-sided undulation (roll)
    (17.0, 2.4, 0.030, 'B'),     # under-body glide: front f~149, rear f~180
    (root_x(250) + XR, 1.6, 0.080, 'R'),   # HERO: rear-right peak at frame 250
    (34.8, 2.0, 0.040, 'B'),     # final pull-out: front axle f~320
]


def _smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def _bump_profile(x, xc, length, h):
    d = (x - xc) / (0.5 * length)
    if abs(d) >= 1.0:
        return 0.0
    return 0.5 * h * (1 + math.cos(math.pi * d))


def _lat_weight(y, side):
    """Lateral extent of a bump: full width, or a single wheel track cushion."""
    if side == 'B':
        return 1.0
    s = 1.0 if side == 'L' else -1.0
    yy = y * s                    # positive on the bump's side
    # full height 0.56..1.12, tapering to zero at 0.47 and 1.24
    if yy <= 0.47 or yy >= 1.24:
        return 0.0
    if yy < 0.56:
        return _smooth((yy - 0.47) / 0.09)
    if yy > 1.12:
        return _smooth((1.24 - yy) / 0.12)
    return 1.0


def road_surface(x, y):
    """Driving surface height (ignores the inspection trench)."""
    z = 0.0
    for xc, length, h, side in BUMPS:
        w = _lat_weight(y, side)
        if w > 0.0:
            z += w * _bump_profile(x, xc, length, h)
    return z


def trench_depth(x):
    a = _smooth((x - TRENCH_X0) / TRENCH_RAMP)
    b = _smooth((TRENCH_X1 - x) / TRENCH_RAMP)
    return TRENCH_DEPTH * min(a, b)


def road_height(x, y):
    """Actual ground height including the inspection trench."""
    z = road_surface(x, y)
    if abs(y) < TRENCH_HALF_W - 1e-6:
        z -= trench_depth(x)
    return z


def wheel_centre_lift(x, y, r=R_TIRE, n=81):
    """Height of a rigid wheel centre above its flat-road rest height when the
    tyre circle (radius r) rolls tangent to the road profile at lateral y."""
    best = -1e9
    for i in range(n):
        xi = -0.6 * r + 1.2 * r * i / (n - 1)
        best = max(best, road_surface(x + xi, y) + math.sqrt(r * r - xi * xi))
    return best - r
