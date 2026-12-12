"""Body shell: front end, hood, cab, doors, glass (all sprung, children of CTRL_BODY)."""
import math

from mathutils import Vector

from . import meshkit as K
from . import params as P
from .materials import M

BELT = 1.22
ARCH_R = 0.50
ARCH_Z = 0.42
R_F = 0.07          # shoulder fillet radius of the front shell
T_IN = 0.035        # flat return on top before the hood shut line
GAP = 0.006         # half panel gap


# ------------------------------------------------------------------ surfaces
def plan_w(x):
    """Half width of the body side in plan view."""
    if x <= 1.70:
        w = 0.915
    elif x <= 2.10:
        w = 0.915 - 0.040 * K.smooth((x - 1.70) / 0.40)
    else:
        t = min((x - 2.10) / 0.40, 0.99999)
        w = 0.875 * (1 - t ** 4) ** 0.25
    if x < -2.25:
        w -= 0.015 * K.smooth((-2.25 - x) / 0.40)
    return w


def nose_x(y):
    t = min(abs(y) / 0.875, 0.99999)
    return 2.10 + 0.40 * (1 - t ** 4) ** 0.25


def barrel(z):
    zz = min(z, BELT)
    return 0.030 * ((zz - 0.82) / 0.40) ** 2


def side_y(x, z, gh=False):
    y = plan_w(x) - barrel(z)
    if gh and z > BELT:
        y -= 0.012 * K.smooth((z - BELT) / 0.04) + 0.30 * (z - BELT)
    return y


def roof_z(x):
    if x > -0.35:
        return 1.835 - 0.068 * ((x + 0.35) / 0.65) ** 2
    return 1.835 - 0.030 * ((x + 0.35) / 0.63) ** 2


def roof_surf(x, y):
    return roof_z(x) - 0.035 * (y / 0.62) ** 2


def ztop(x):
    """Top of the side windows / door frames."""
    return roof_z(x) - 0.085


def hood_z(x, y):
    xx = max(x, 1.02)
    z = 1.245 - 0.10 * ((xx - 1.02) / 1.40) ** 1.5 - 0.045 * (y / 0.80) ** 2
    z += 0.012 * K.smooth((0.36 - abs(y)) / 0.10) * K.smooth((2.36 - x) / 0.25)
    return z


def door_front_x(z):
    """Front shut line of the front door (follows the A pillar above the belt)."""
    if z <= BELT:
        return 0.983
    line = 0.90 - (z - BELT) * 1.217
    if z < BELT + 0.05:
        return K.lerp(0.983, 0.90 - 0.05 * 1.217, (z - BELT) / 0.05)
    return line


def arch_z(x, xc):
    d = ARCH_R ** 2 - (x - xc) ** 2
    return ARCH_Z + math.sqrt(d) if d > 0 else ARCH_Z


# ------------------------------------------------------------------ front shell
def _station_side(x):
    """(px, py, nx, ny) on the plan curve, parameterised by x."""
    e = 1e-4
    dy = (plan_w(x + e) - plan_w(x - e)) / (2 * e)
    n = Vector((-dy, 1.0)).normalized()
    return (x, plan_w(x), n.x, n.y)


def _station_nose(y):
    e = 1e-4
    dx = (nose_x(y + e) - nose_x(y - e)) / (2 * e)
    n = Vector((1.0, -dx)).normalized()
    return (nose_x(y), y, n.x, n.y)


def front_section(st, zb, fracs, nfil=4):
    """Section of the front shell at a plan station: up the side, round the
    shoulder fillet, short flat return to the hood shut line."""
    px, py, nx, ny = st

    def at(off, z):
        return (px - nx * off, py - ny * off, z)

    zs = 1.05
    for _ in range(5):
        off_c = barrel(zs) + R_F
        zs = hood_z(px - nx * off_c, py - ny * off_c) - R_F
    pts = [at(barrel(K.lerp(zb, zs, f)), K.lerp(zb, zs, f)) for f in fracs]
    for k in range(1, nfil + 1):
        a = 0.5 * math.pi * k / nfil
        pts.append(at(barrel(zs) + R_F - R_F * math.cos(a), zs + R_F * math.sin(a)))
    off_e = barrel(zs) + R_F + T_IN
    ex, ey = px - nx * off_e, py - ny * off_e
    pts.append((ex, ey, hood_z(ex, ey) + (zs + R_F - hood_z(px - nx * (barrel(zs) + R_F),
                                                         py - ny * (barrel(zs) + R_F)))))
    return pts


def fender_stations():
    xs = [0.992, 1.03, 1.07, 1.106]
    for i in range(1, 22):
        th = math.radians(K.lerp(170.8, 37.6, i / 21))
        xs.append(1.6 + ARCH_R * math.cos(th))
    xs += K.linspace(1.996, 2.272, 6)[1:]
    return xs


def fender_zb(x):
    zb = max(0.50, arch_z(x, 1.6)) if 1.10 < x < 2.10 else 0.50
    if x >= 1.99:
        zb = max(zb, 0.725)
    return zb


FASCIA_SIDE_X = [2.284, 2.33, 2.38]
FASCIA_NOSE_Y = [0.80, 0.72, 0.64, 0.56, 0.50, 0.40, 0.30, 0.20, 0.10, 0.0]
FASCIA_FR = [0.0, 0.15, 0.30, 0.45, 0.60, 0.75, 0.90, 1.0]


def fascia_stations():
    left = [_station_side(x) for x in FASCIA_SIDE_X] + [_station_nose(y) for y in FASCIA_NOSE_Y]
    right = [(px, -py, nx, -ny) for (px, py, nx, ny) in reversed(left[:-1])]
    return left + right


def hood_boundary():
    """Left half of the hood outline (rear-left corner -> centre front)."""
    pts = []
    fr = K.linspace(0, 1, 8)
    for x in fender_stations():
        if x < 1.03:
            continue
        s = front_section(_station_side(x), fender_zb(x), fr)
        pts.append(s[-1])
    for st in fascia_stations()[:len(FASCIA_SIDE_X) + len(FASCIA_NOSE_Y)]:
        s = front_section(st, 0.70, FASCIA_FR)
        pts.append(s[-1])
    return pts


def _coons(rear, front, left, right):
    """Coons patch on xy; rear/front run left->right, left/right rear->front."""
    nu, nv = len(left), len(rear)
    G = []
    for i in range(nu):
        u = i / (nu - 1)
        row = []
        for j in range(nv):
            v = j / (nv - 1)
            x = ((1 - u) * rear[j][0] + u * front[j][0] + (1 - v) * left[i][0] + v * right[i][0]
                 - ((1 - u) * (1 - v) * rear[0][0] + (1 - u) * v * rear[-1][0]
                    + u * (1 - v) * front[0][0] + u * v * front[-1][0]))
            y = ((1 - u) * rear[j][1] + u * front[j][1] + (1 - v) * left[i][1] + v * right[i][1]
                 - ((1 - u) * (1 - v) * rear[0][1] + (1 - u) * v * rear[-1][1]
                    + u * (1 - v) * front[0][1] + u * v * front[-1][1]))
            row.append((x, y))
        G.append(row)
    return G


def build_front(R, BODY):
    body = R['body']
    paint, trim = M['PAINT_FOREST_GREEN'], M['TRIM_MATTE_BLACK']
    fr = K.linspace(0, 1, 8)

    # ---- fenders ----
    for s, tag in ((1, 'L'), (-1, 'R')):
        Pg = []
        for x in fender_stations():
            sec = front_section(_station_side(x), fender_zb(x), fr)
            Pg.append([(p[0], s * p[1], p[2]) for p in sec])
        mb = K.MB()
        mb.grid_solid(Pg, 0.012, lambda p: Vector((0.3, -p.y, -0.6)))
        mb.to_object('BODY_FENDER_' + tag, BODY, [paint], parent=body, smooth_angle=50)

    # ---- fascia (body colour nose with grille + headlight apertures) ----
    sts = fascia_stations()
    Pf = [front_section(st, 0.70, FASCIA_FR) for st in sts]
    nL = len(FASCIA_SIDE_X) + len(FASCIA_NOSE_Y)      # 13 stations per half incl. centre
    ncol = len(sts)
    holes = set()
    i_h0, i_h1 = 1, 6                                 # x=2.33 .. y=0.56
    i_g0 = 7                                          # y=0.50
    for i in range(i_h0, i_h1):
        for j in (4, 5):
            holes.add((i, j))
            holes.add((ncol - 2 - i, j))
    for i in range(i_g0, ncol - 1 - i_g0):
        for j in range(1, 6):
            holes.add((i, j))
    mb = K.MB()
    mb.grid_solid(Pf, 0.035, lambda p: Vector((-1.0, -p.y * 0.8, -0.5)), holes=holes)
    mb.to_object('BODY_FASCIA', BODY, [paint], parent=body, smooth_angle=50)

    def inset(i, j, d):
        """Fascia grid point pushed inward (along the plan normal) by d."""
        px, py, nx, ny = sts[i]
        p = Pf[i][j]
        return Vector((p[0] - nx * d, p[1] - ny * d, p[2]))

    # ---- headlights ----
    for s, tag in ((1, 'L'), (-1, 'R')):
        idx = list(range(i_h0, i_h1 + 1)) if s > 0 else [ncol - 1 - i for i in range(i_h0, i_h1 + 1)]
        lens = [[inset(i, j, 0.006) for j in (4, 5, 6)] for i in idx]
        mb = K.MB()
        mb.grid_solid(lens, 0.004, lambda p: Vector((-1.0, -p.y, 0)))
        mb.to_object('BODY_HEADLIGHT_LENS_' + tag, BODY, [M['LENS_CLEAR']], parent=body)
        mb = K.MB()
        back = [[inset(i, j, 0.085) for j in (4, 5, 6)] for i in idx]
        mb.grid_solid(back, 0.01, lambda p: Vector((-1.0, -p.y, 0)), mat=0)
        # DRL light blade along the top edge + lower signature
        for (j0, d, r, mat) in ((6, 0.030, 0.008, 2), (4, 0.030, 0.006, 2)):
            path = []
            for i in idx:
                p = inset(i, j0, d)
                p.z += -0.014 if j0 == 6 else 0.014
                path.append(p)
            mb.tube(path, r, n=8, mat=mat)
        # two projector modules
        for k in (2, 4):
            i = idx[k]
            c = (inset(i, 4, 0.05) + inset(i, 6, 0.05)) / 2
            px, py, nx, ny = sts[i]
            ax = Vector((nx, ny, 0))
            mb.cyl(c - ax * 0.03, c + ax * 0.012, 0.034, n=20, mat=1)
            mb.cyl(c + ax * 0.012, c + ax * 0.016, 0.026, n=20, mat=3)
            mb.sphere(c + ax * 0.010, 0.024, mat=3, axis=ax, squash=0.6)
        mb.to_object('BODY_HEADLIGHT_' + tag, BODY,
                     [M['TRIM_GLOSS_BLACK'], M['REFLECTOR'], M['EMIT_DRL'], M['EMIT_HEADLIGHT']],
                     parent=body)

    # ---- grille ----
    mb = K.MB()
    g_idx = list(range(i_g0, ncol - i_g0))
    backing = [[inset(i, j, 0.10) for j in (0, 3, 6)] for i in g_idx]
    mb.grid_solid(backing, 0.01, lambda p: Vector((-1.0, 0, 0)), mat=0)
    for f in (0.20, 0.36, 0.52, 0.68, 0.84):
        path = []
        for i in g_idx:
            p0, p1 = inset(i, 1, 0.022), inset(i, 5, 0.022)
            path.append(p0.lerp(p1, (f - 0.15) / 0.75 * 1.0))
        mb.sweep([(-0.016, -0.006), (0.016, -0.006), (0.010, 0.020), (-0.010, 0.020)], path,
                 mat=0, lock_up=True)
    for i in g_idx[1:-1:2]:                       # vertical ribs
        p0, p1 = inset(i, 1, 0.045), inset(i, 5, 0.045)
        mb.cyl(p0, p1, 0.007, n=6, mat=0)
    for i in g_idx[2:-2:3]:                       # stand-offs: bars -> mesh backing
        for j in (2, 4):
            mb.cyl(inset(i, j, 0.018), inset(i, j, 0.108), 0.006, n=6, mat=0)
    for i in (g_idx[0], g_idx[-1]):               # backing frame returns to the grille surround
        for j in (0, 3, 6):
            mb.cyl(inset(i, j, 0.0), inset(i, j, 0.104), 0.008, n=6, mat=0)
    # brushed centre bar
    path = [inset(i, 1, 0.012).lerp(inset(i, 5, 0.012), 0.5) for i in g_idx[1:-1]]
    mb.sweep([(-0.020, -0.004), (0.020, -0.004), (0.014, 0.014), (-0.014, 0.014)], path,
             mat=1, lock_up=True)
    mb.to_object('BODY_GRILLE', BODY, [trim, M['BRUSHED_ALU']], parent=body)

    # ---- hood (Coons patch inside the shut lines) ----
    hb = hood_boundary()                              # left half, rear -> centre front
    hb = [(p[0], p[1]) for p in hb]
    # corner = station y=0.72 on the nose (bend of the outline)
    n_side = len(hb) - len(FASCIA_NOSE_Y) + 1         # index of nose station y=0.72... tuned below
    k_corner = len(hb) - len(FASCIA_NOSE_Y) + 1
    left = K.resample([(p[0], p[1], 0) for p in hb[:k_corner + 1]], 26)
    front_half = [(p[0], p[1], 0) for p in hb[k_corner:]]
    front_half = K.resample(front_half, 9)
    front = front_half + [(p[0], -p[1], 0) for p in reversed(front_half[:-1])]
    right = [(p[0], -p[1], 0) for p in left]
    y0 = left[0][1]
    rear = [(left[0][0], K.lerp(y0, -y0, j / (len(front) - 1)), 0) for j in range(len(front))]
    G = _coons(rear, front, left, right)
    ni, nj = len(G), len(G[0])
    Ph = []
    for i in range(ni):
        row = []
        for j in range(nj):
            x, y = G[i][j]
            # pull in by the panel gap towards the patch centre
            cx = 1.75
            sx, sy = (x - cx), y
            x2 = cx + sx * (1 - GAP / 0.70)
            y2 = sy * (1 - GAP / 0.80)
            row.append((x2, y2, hood_z(x, y)))
        Ph.append(row)
    mb = K.MB()
    mb.grid_solid(Ph, 0.014, (0, 0, -1))
    mb.to_object('BODY_HOOD', BODY, [paint], parent=body, smooth_angle=50)
    R['hood_rear_y'] = abs(y0)

    # ---- cowl + wipers ----
    mb = K.MB()
    ys = K.linspace(-0.80, 0.80, 15)
    Pc = [[(x, y, hood_z(1.02, y) - 0.014 + (0.0 if x > 1.0 else 0.004)) for y in ys] for x in (1.032, 0.948)]
    mb.grid_solid(Pc, 0.03, (0, 0, -1))
    for y0 in (0.52, -0.14):
        a = Vector((0.975, y0 - 0.02, hood_z(1.02, y0) + 0.026))
        b = Vector((0.966, y0 - 0.60, hood_z(1.02, y0 - 0.60) + 0.026))
        mb.cyl(a, b, 0.007, n=6)
        piv = Vector((0.992, y0 - 0.25, hood_z(1.02, y0 - 0.25) + 0.002))
        mb.cyl(piv, (a + b) / 2 + Vector((0, 0, 0.008)), 0.005, n=6)
        mb.cyl(piv - Vector((0, 0, 0.012)), piv + Vector((0, 0, 0.012)), 0.014, n=10)
    mb.to_object('BODY_COWL_WIPERS', BODY, [trim], parent=body)

    # ---- front bumper (dark matte, swept round the nose) ----
    path = []
    for x in (2.12, 2.20, 2.28, 2.34, 2.38):
        path.append((x, -plan_w(x), 0.0))
    for y in K.linspace(-0.80, 0.80, 21):
        path.append((nose_x(y), y, 0.0))
    for x in (2.38, 2.34, 2.28, 2.20, 2.12):
        path.append((x, plan_w(x), 0.0))
    sec = [(0.475, -0.030), (0.455, 0.025), (0.475, 0.066), (0.60, 0.074), (0.70, 0.060),
           (0.728, 0.022), (0.728, -0.030)]
    mb = K.MB()
    mb.sweep(sec, path, mat=0, lock_up=True)
    # brushed lower guard + recovery hooks + fog lamps + plate
    mb.box((2.552, 0, 0.50), (0.05, 0.90, 0.075), ch=0.012, mat=1)
    for s in (1, -1):
        c = Vector((2.548, 0.34 * s, 0.52))
        mb.torus(c, (0, 1, 0), 0.030, 0.010, n=18, m=8, mat=1)
        mb.box((2.535, 0.34 * s, 0.52), (0.03, 0.05, 0.06), ch=0.006, mat=1)
        f = Vector((nose_x(0.66) + 0.058, 0.66 * s, 0.60))
        mb.cyl(f - Vector((0.03, 0, 0)), f + Vector((0.010, 0, 0)), 0.036, n=20, mat=0)
        mb.cyl(f + Vector((0.010, 0, 0)), f + Vector((0.014, 0, 0)), 0.029, n=20, mat=2)
    mb.box((2.578, 0, 0.635), (0.008, 0.36, 0.10), ch=0.002, mat=3)
    mb.to_object('BODY_FRONT_BUMPER', BODY,
                 [trim, M['BRUSHED_STEEL'], M['EMIT_DRL'], M['TRIM_GLOSS_BLACK']], parent=body,
                 smooth_angle=40)

    # ---- engine bay aprons + radiator (close the shell, dark) ----
    mb = K.MB()
    for s in (1, -1):
        mb.box2((1.06, s * 0.362, 0.70), (2.215, s * 0.372, 1.08))   # aprons carry the radiator
    for s in (1, -1):                                                # lower splash closures ahead of the wheels
        mb.box2((1.95, s * 0.362, 0.585), (2.215, s * 0.372, 0.70))
    mb.box2((2.20, -0.37, 0.57), (2.26, 0.37, 1.02), ch=0.01)        # radiator pack
    mb.box2((2.256, -0.36, 0.58), (2.275, 0.36, 1.00))               # condenser
    mb.box2((1.03, -0.84, 0.86), (1.045, 0.84, 1.17))                # upper firewall
    mb.to_object('BODY_ENGINE_BAY', BODY, [M['INT_DARK']], parent=body)


# ------------------------------------------------------------------ cab
def _door_grid(x_front_fn, x_rear, n_mid):
    """Grid for a door: returns (P[i][j] as (x,z) pairs, hole cells, row split index).
    i = column (front->rear), j = row (bottom->top)."""
    FRAME = 0.055
    ncol = n_mid + 3

    def col_x(k, z):
        xf = x_front_fn(z)
        if k == 0:
            return xf
        if k == ncol - 1:
            return x_rear
        a, b = xf - FRAME, x_rear + FRAME
        return K.lerp(a, b, (k - 1) / (ncol - 3))

    lower = K.linspace(0.512, BELT, 9)                 # 9 mm above the sill
    cols = []
    for k in range(ncol):
        zt = 1.70
        for _ in range(8):
            zt = ztop(col_x(k, zt))
        zs = list(lower) + [BELT + 0.035]
        for v in (0.25, 0.5, 0.75, 1.0):
            zs.append(K.lerp(BELT + 0.035, zt - 0.045, v))
        zs.append(zt)
        cols.append([(col_x(k, z), z) for z in zs])
    nrow = len(cols[0])
    holes = {(i, j) for i in range(1, ncol - 2) for j in range(9, nrow - 2)}
    return cols, holes


def build_cab(R, BODY):
    body = R['body']
    paint, trim, gloss = M['PAINT_FOREST_GREEN'], M['TRIM_MATTE_BLACK'], M['TRIM_GLOSS_BLACK']
    glass = M['GLASS']

    # 9 mm shut lines: readable in the side profile without looking toy-like
    doors = (('F', door_front_x, -0.058, 7), ('R', lambda z: -0.067, -0.955, 6))
    for s, tag in ((1, 'L'), (-1, 'R')):
        inward = Vector((0, -s, 0))
        for dn, xf_fn, x_rear, n_mid in doors:
            cols, holes = _door_grid(xf_fn, x_rear, n_mid)
            Pd = [[(x, s * side_y(x, z, True), z) for (x, z) in c] for c in cols]
            mb = K.MB()
            mb.grid_solid(Pd, 0.035, inward, holes=holes,
                          mat_fn=lambda i, j: 1 if j >= 8 else 0)
            name = 'BODY_DOOR_%s%s' % (dn, tag)
            mb.to_object(name, BODY, [paint, gloss], parent=body, smooth_angle=50)
            # glass, recessed 20 mm behind the outer skin, 5 mm thick
            ncol, nrow = len(cols), len(cols[0])
            Pg = []
            for i in range(0, ncol):
                row = []
                for j in range(8, nrow):
                    x, z = cols[i][j]
                    if i == 0:
                        x -= 0.02
                    if i == ncol - 1:
                        x += 0.02
                    if j == nrow - 1:
                        z -= 0.015
                    row.append((x, s * (side_y(x, z, True) - 0.020), z))
                Pg.append(row)
            mb = K.MB()
            mb.grid_solid(Pg, 0.005, inward)
            mb.to_object('BODY_GLASS_DOOR_%s%s' % (dn, tag), BODY, [glass], parent=body)
            # handle
            hx = x_rear + 0.16
            hy = side_y(hx, 1.105)
            mb = K.MB()
            mb.box((hx, s * (hy + 0.012), 1.105), (0.15, 0.022, 0.030), ch=0.008, mat=0)
            mb.box((hx, s * (hy - 0.002), 1.105), (0.19, 0.012, 0.058), ch=0.004, mat=1)
            mb.to_object('BODY_HANDLE_%s%s' % (dn, tag), BODY, [paint, gloss], parent=body)

        # ---- A pillar ----
        Pa = []
        for t in K.linspace(0, 1, 9):
            z = K.lerp(1.19, 1.70, t)
            yw = K.lerp(0.775, 0.625, t)
            xw = K.lerp(1.00, 0.30, t) - 0.05 * (yw / 0.78) ** 2 + 0.012
            zw = K.lerp(hood_z(1.02, 0.775) - 0.005, roof_surf(0.30, 0.625) - 0.012, t)
            A = Vector((xw, yw, zw))
            xd = door_front_x(z) + 0.012
            B = Vector((xd, side_y(xd, z, True), z))
            Mid = Vector((xw + 0.004, B.y - 0.012, (zw + z) / 2))
            row = []
            for u in K.linspace(0, 1, 5):
                p = (1 - u) ** 2 * A + 2 * u * (1 - u) * Mid + u * u * B
                row.append((p.x, s * p.y, p.z))
            Pa.append(row)
        mb = K.MB()
        mb.grid_solid(Pa, 0.03, lambda p: Vector((-0.6, -p.y, -0.1)))
        mb.to_object('BODY_A_PILLAR_' + tag, BODY, [paint], parent=body, smooth_angle=60)

        # ---- mirror ----
        mb = K.MB()
        my = side_y(0.86, 1.275, True)
        mb.box((0.86, s * (my + 0.03), 1.27), (0.07, 0.09, 0.035), ch=0.01, mat=0)
        mb.box((0.84, s * (my + 0.135), 1.30), (0.085, 0.16, 0.16), ch=0.03, mat=0)
        mb.box((0.796, s * (my + 0.135), 1.30), (0.006, 0.135, 0.13), ch=0.004, mat=1)
        mb.box((0.886, s * (my + 0.20), 1.30), (0.006, 0.03, 0.05), ch=0.002, mat=2)
        mb.to_object('BODY_MIRROR_' + tag, BODY, [trim, M['MIRROR'], M['EMIT_AMBER']],
                     parent=body)

        # ---- rocker / sill ----
        mb = K.MB()
        mb.box2((-0.975, s * 0.79, 0.432), (1.085, s * 0.912, 0.503), ch=0.014)
        mb.to_object('BODY_ROCKER_' + tag, BODY, [trim], parent=body)

        # ---- B pillar + jamb fillers (dark, behind the gaps) ----
        mb = K.MB()
        for (x0, x1) in ((-0.115, -0.015), (-1.00, -0.93), (0.93, 1.02)):
            mb.box2((x0, s * 0.80, 0.50), (x1, s * 0.86, 1.22))
        zs_p = K.linspace(1.20, 1.76, 11)
        for z0, z1 in zip(zs_p[:-1], zs_p[1:]):
            zm = 0.5 * (z0 + z1)
            # upper B pillar between the window frames (follows the tumblehome)
            yo = side_y(-0.065, zm, True)
            mb.box2((-0.115, s * (yo - 0.080), z0 - 0.004), (-0.015, s * (yo - 0.022), z1 + 0.004))
            # dark return behind the door / A-pillar shut line
            if zm < 1.70:
                xd = door_front_x(zm)
                yo = side_y(xd, zm, True)
                mb.box2((xd - 0.012, s * (yo - 0.050), z0 - 0.004), (xd + 0.032, s * (yo - 0.016), z1 + 0.004))
        mb.to_object('BODY_JAMBS_' + tag, BODY, [M['INT_DARK']], parent=body)

    # ---- windshield ----
    Pw = []
    for t in K.linspace(0, 1, 9):
        yw = K.lerp(0.775, 0.625, t)
        row = []
        for v in K.linspace(-1, 1, 15):
            y = v * yw
            xb = 1.00 - 0.05 * (y / 0.78) ** 2
            xt = 0.30 - 0.04 * (y / 0.63) ** 2
            zb = hood_z(1.02, y) - 0.005
            zt = roof_surf(0.30, y) - 0.012
            bulge = 0.022 * math.sin(math.pi * t)
            row.append((K.lerp(xb, xt, t) + bulge * 0.64, y, K.lerp(zb, zt, t) + bulge * 0.77))
        Pw.append(row)
    mb = K.MB()
    mb.grid_solid(Pw, 0.006, (-0.77, 0, -0.64))
    mb.to_object('BODY_WINDSHIELD', BODY, [glass], parent=body)
    # black ceramic frit band + header trim
    mb = K.MB()
    mb.grid_solid([[(p[0] - 0.006, p[1], p[2] - 0.005) for p in Pw[i]] for i in (7, 8)], 0.01,
                  (-0.77, 0, -0.64))
    mb.grid_solid([[(p[0] - 0.006, p[1], p[2] - 0.005) for p in Pw[i]] for i in (0, 1)], 0.01,
                  (-0.77, 0, -0.64))
    mb.to_object('BODY_WINDSHIELD_TRIM', BODY, [gloss], parent=body)

    # ---- roof ----
    Pr = []
    for u in K.linspace(0, 1, 13):
        half = []
        x_ref = K.lerp(0.312, -0.985, u)
        ze = ztop(x_ref) + 0.012
        ye = side_y(x_ref, ze, True)
        a = 0.09
        zb_ = roof_surf(x_ref, ye - a)
        for k in range(6):
            ph = 0.5 * math.pi * k / 5
            half.append((ye - a + a * math.cos(ph), ze + (zb_ - ze) * math.sin(ph)))
        for y in K.linspace(ye - a, 0, 8)[1:]:
            half.append((y, roof_surf(x_ref, y)))
        half = K.resample([(h[0], h[1], 0) for h in half], 12)
        full = [(h[0], h[1]) for h in half] + [(-h[0], h[1]) for h in reversed(half[:-1])]
        row = []
        for (y, z) in full:
            xfront = 0.312 - 0.04 * (y / 0.63) ** 2
            row.append((K.lerp(xfront, -0.985, u), y, z))
        Pr.append(row)
    mb = K.MB()
    mb.grid_solid(Pr, 0.028, (0, 0, -1))
    mb.to_object('BODY_ROOF', BODY, [paint], parent=body, smooth_angle=50)
    mb = K.MB()                                          # shark fin antenna
    mb.prism([(-0.80, 0.0), (-0.62, 0.0), (-0.67, 0.012), (-0.79, 0.030)], -0.018, 0.018,
             plane='XZ', fn=lambda a, b, d: (a, d * (1 - b / 0.04), roof_surf(-0.7, 0) - 0.004 + b))
    mb.to_object('BODY_ANTENNA', BODY, [gloss], parent=body)

    # ---- rear cab wall with window ----
    zs = K.linspace(0.785, 1.24, 5) + [1.27] + K.linspace(1.27, 1.66, 4)[1:] + [1.70, 1.80]
    cols_u = [-1.0, -0.5, None, None, None, None, None, None, None, 0.5, 1.0]
    Pc = []
    for k in range(11):
        row = []
        for j, z in enumerate(zs):
            yz = min(z, 1.72)
            Y = side_y(-0.975, yz, True) - 0.004
            if k == 0 or k == 10:
                y = (-Y if k == 0 else Y)
            elif k == 1 or k == 9:
                y = (-1 if k == 1 else 1) * (0.55 + (Y - 0.55) * 0.5)
            else:
                y = K.lerp(-0.55, 0.55, (k - 2) / 6)
            zz = z
            if j == len(zs) - 1:
                zz = roof_surf(-0.975, y) - 0.03
                if abs(y) > 0.60:
                    zz = min(zz, ztop(-0.975) + 0.0)
            row.append((-0.975 + 0.012 * (z - 0.78) / 1.0, y, zz))
        Pc.append(row)
    holes = {(i, j) for i in range(2, 8) for j in range(5, 8)}
    mb = K.MB()
    mb.grid_solid(Pc, 0.03, (1, 0, 0), holes=holes)
    mb.to_object('BODY_CAB_REAR', BODY, [paint], parent=body, smooth_angle=50)
    mb = K.MB()
    mb.box2((-0.958, -0.57, 1.25), (-0.953, 0.57, 1.68), ch=0.001)
    mb.to_object('BODY_GLASS_REAR', BODY, [glass], parent=body)

    # ---- cab floor, tunnel, toe board (seen from underneath) ----
    mb = K.MB()
    for s in (1, -1):
        mb.box2((-0.55, s * 0.21, 0.640), (0.90, s * 0.885, 0.660))            # floor halves
        mb.box2((-0.55, s * 0.20, 0.640), (0.95, s * 0.22, 0.800))             # tunnel walls
        for yy in (0.33, 0.68):                                                # under-floor ribs
            mb.box2((-0.50, s * (yy - 0.03), 0.628), (0.80, s * (yy + 0.03), 0.642), ch=0.006)
        for xx in (0.55, 0.10, -0.30):                                         # cross ribs
            mb.box2((xx - 0.025, s * 0.24, 0.630), (xx + 0.025, s * 0.86, 0.642), ch=0.005)
        mb.box2((-0.57, s * 0.772, 0.470), (1.03, s * 0.792, 0.660))           # inner sill wall
        mb.box2((-0.985, s * 0.772, 0.470), (-0.55, s * 0.792, 0.800))
    mb.box2((-0.55, -0.22, 0.780), (0.95, 0.22, 0.800))                        # tunnel top
    mb.box2((-0.985, -0.885, 0.780), (-0.55, 0.885, 0.800))                    # rear raised floor
    mb.box2((-0.57, -0.885, 0.640), (-0.55, 0.885, 0.800))                     # riser
    # toe board (sloped) + lower firewall
    for s in (1, -1):
        mb.box((0.955, s * 0.5525, 0.752), (0.02, 0.665, 0.26),
               rot=K.Matrix.Rotation(math.radians(32), 3, 'Y'))
        mb.box2((0.95, s * 0.20, 0.640), (1.03, s * 0.22, 0.86))
    mb.box2((0.95, -0.22, 0.84), (1.03, 0.22, 0.86))
    mb.box2((1.015, -0.885, 0.84), (1.035, 0.885, 0.90))
    mb.to_object('BODY_CAB_FLOOR', BODY, [M['CHASSIS_GREY']], parent=body)


def flare(mb, xc, s, th0=4.0, th1=176.0, n=44):
    """Wheel arch flare: closed section swept round the arch, hugging the body side."""
    sec = [(0.490, -0.040), (0.490, 0.026), (0.528, 0.034), (0.572, 0.028), (0.590, 0.010),
           (0.590, -0.006), (0.502, -0.006)]
    k = len(sec)
    verts = []
    for i in range(n):
        th = math.radians(K.lerp(th0, th1, i / (n - 1)))
        for (r, o) in sec:
            x = xc + r * math.cos(th)
            z = ARCH_Z + r * math.sin(th)
            y = side_y(xc + ARCH_R * math.cos(th), max(ARCH_Z + ARCH_R * math.sin(th), 0.46)) + o
            verts.append((x, s * y, z))
    faces = []
    for i in range(n - 1):
        for j in range(k):
            j2 = (j + 1) % k
            faces.append((i * k + j, i * k + j2, (i + 1) * k + j2, (i + 1) * k + j))
    faces.append(list(range(k))[::-1])
    faces.append(list(range((n - 1) * k, n * k)))
    mb.add(verts, faces, 0)


def build(R):
    from . import bed, interior
    BODY = K.collection('BODY')
    build_front(R, BODY)
    build_cab(R, BODY)
    bed.build(R, BODY)
    interior.build(R)
