"""Procedural mesh + rig toolkit used by every build module."""
import itertools
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

pi = math.pi

# rest-pose world matrix of every object we create (root at world origin)
WM = {}
_COLL = {}


# ------------------------------------------------------------------ scene
def collection(name, parent=None):
    if name in _COLL:
        return _COLL[name]
    c = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(c)
    _COLL[name] = c
    return c


def _as_matrix(w):
    if isinstance(w, Matrix):
        return w.copy()
    return Matrix.Translation(Vector(w))


def place(ob, parent, world):
    """Parent `ob` and give it the rest world transform `world`."""
    w = _as_matrix(world)
    WM[ob.name] = w
    if parent is not None:
        ob.parent = parent
        ob.matrix_parent_inverse = Matrix.Identity(4)
        ob.matrix_basis = WM[parent.name].inverted() @ w
    else:
        ob.matrix_basis = w
    return ob


def empty(name, world, parent, coll, size=0.03, disp='PLAIN_AXES'):
    ob = bpy.data.objects.new(name, None)
    ob.empty_display_type = disp
    ob.empty_display_size = size
    coll.objects.link(ob)
    return place(ob, parent, world)


def rest_pos(ob):
    return WM[ob.name].to_translation()


def orient_y(pos, direction, up=(0, 0, 1)):
    """4x4 matrix at `pos` whose local +Y points along `direction`."""
    y = Vector(direction).normalized()
    upv = Vector(up)
    z = upv - y * upv.dot(y)
    if z.length < 1e-6:
        z = Vector((1, 0, 0)) - y * y.x
    z.normalize()
    x = y.cross(z)
    m = Matrix((
        (x.x, y.x, z.x, pos[0]),
        (x.y, y.y, z.y, pos[1]),
        (x.z, y.z, z.z, pos[2]),
        (0, 0, 0, 1)))
    return m


# ------------------------------------------------------------------ math
def perp_basis(d, hint=None):
    d = Vector(d).normalized()
    if hint is not None:
        h = Vector(hint)
    else:
        h = Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))
    u = h - d * h.dot(d)
    if u.length < 1e-6:
        h = Vector((0, 1, 0))
        u = h - d * h.dot(d)
    u.normalize()
    v = d.cross(u)
    return d, u, v


def lerp(a, b, t):
    return a + (b - a) * t


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def linspace(a, b, n):
    if n == 1:
        return [a]
    return [a + (b - a) * i / (n - 1) for i in range(n)]


def arc(cx, cy, r, a0, a1, n):
    """n points on a circle arc (degrees)."""
    return [(cx + r * math.cos(math.radians(lerp(a0, a1, i / (n - 1)))),
             cy + r * math.sin(math.radians(lerp(a0, a1, i / (n - 1)))))
            for i in range(n)]


def resample(pts, n):
    """Resample a polyline (2D or 3D tuples) to n points, uniform arc length."""
    pts = [Vector(p) for p in pts]
    cum = [0.0]
    for a, b in zip(pts, pts[1:]):
        cum.append(cum[-1] + (b - a).length)
    total = cum[-1]
    out = []
    k = 0
    for i in range(n):
        t = total * i / (n - 1)
        while k < len(pts) - 2 and cum[k + 1] < t:
            k += 1
        seg = cum[k + 1] - cum[k]
        f = 0.0 if seg < 1e-12 else (t - cum[k]) / seg
        out.append(tuple(pts[k].lerp(pts[k + 1], f)))
    return out


def fillet(points, radius, segs=6):
    """Round the corners of a 3D polyline (quadratic blends)."""
    pts = [Vector(p) for p in points]
    if len(pts) < 3:
        return pts
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        a, b, c = pts[i - 1], pts[i], pts[i + 1]
        la, lc = (a - b).length, (c - b).length
        t = min(radius, 0.45 * la, 0.45 * lc)
        p0 = b + (a - b).normalized() * t
        p1 = b + (c - b).normalized() * t
        for k in range(segs + 1):
            u = k / segs
            out.append((1 - u) ** 2 * p0 + 2 * u * (1 - u) * b + u * u * p1)
    out.append(pts[-1])
    return out


def circle_sec(r, n=10, squash=1.0):
    return [(r * math.cos(2 * pi * i / n), r * squash * math.sin(2 * pi * i / n))
            for i in range(n)]


def rrect_sec(w, h, r, n=3):
    """Rounded rectangle section, w along first axis, h along second."""
    out = []
    r = min(r, 0.49 * w, 0.49 * h)
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90),
                       (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        out.extend(arc(cx, cy, r, a0, a0 + 90, n + 1))
    return out


# ------------------------------------------------------------------ builder
class MB:
    """Accumulates closed primitives into one mesh."""

    def __init__(self):
        self.v = []
        self.f = []
        self.m = []

    def add(self, verts, faces, mat=0):
        o = len(self.v)
        self.v.extend(tuple(p) for p in verts)
        for f in faces:
            self.f.append(tuple(i + o for i in f))
            self.m.append(mat)
        return o

    # -- box ---------------------------------------------------------
    def box(self, c, size, ch=0.0, mat=0, rot=None):
        h = (size[0] / 2, size[1] / 2, size[2] / 2)
        signs = list(itertools.product((-1, 1), repeat=3))
        verts, faces = [], []
        ch = min(ch, 0.45 * min(size))
        if ch <= 0:
            idx = {}
            for sg in signs:
                idx[sg] = len(verts)
                verts.append(Vector((sg[0] * h[0], sg[1] * h[1], sg[2] * h[2])))
            for a in range(3):
                b, c2 = (a + 1) % 3, (a + 2) % 3
                for sa in (-1, 1):
                    q = []
                    for sb, sc in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                        k = [0, 0, 0]
                        k[a], k[b], k[c2] = sa, sb, sc
                        q.append(idx[tuple(k)])
                    faces.append(q)
        else:
            idx = {}
            for sg in signs:
                for a in range(3):
                    p = [sg[k] * (h[k] - ch) for k in range(3)]
                    p[a] = sg[a] * h[a]
                    idx[(sg, a)] = len(verts)
                    verts.append(Vector(p))
            for a in range(3):
                b, c2 = (a + 1) % 3, (a + 2) % 3
                for sa in (-1, 1):
                    q = []
                    for sb, sc in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                        k = [0, 0, 0]
                        k[a], k[b], k[c2] = sa, sb, sc
                        q.append(idx[(tuple(k), a)])
                    faces.append(q)
            for a in range(3):
                for b in range(a + 1, 3):
                    c2 = 3 - a - b
                    for sa in (-1, 1):
                        for sb in (-1, 1):
                            k0 = [0, 0, 0]
                            k0[a], k0[b], k0[c2] = sa, sb, -1
                            k1 = list(k0)
                            k1[c2] = 1
                            k0, k1 = tuple(k0), tuple(k1)
                            faces.append((idx[(k0, a)], idx[(k1, a)],
                                          idx[(k1, b)], idx[(k0, b)]))
            for sg in signs:
                faces.append((idx[(sg, 0)], idx[(sg, 1)], idx[(sg, 2)]))
        cv = Vector(c)
        if rot is not None:
            r3 = rot.to_3x3()
            verts = [r3 @ p for p in verts]
        self.add([p + cv for p in verts], faces, mat)

    def box2(self, lo, hi, ch=0.0, mat=0):
        """Axis aligned box from min/max corners."""
        c = [(a + b) / 2 for a, b in zip(lo, hi)]
        s = [abs(b - a) for a, b in zip(lo, hi)]
        self.box(c, s, ch, mat)

    # -- cylinders ---------------------------------------------------
    def cyl(self, p0, p1, r, n=16, r1=None, caps=True, mat=0, hint=None):
        p0, p1 = Vector(p0), Vector(p1)
        d, u, v = perp_basis(p1 - p0, hint)
        r1 = r if r1 is None else r1
        verts = []
        for i in range(n):
            a = 2 * pi * i / n
            e = u * math.cos(a) + v * math.sin(a)
            verts.append(p0 + e * r)
            verts.append(p1 + e * r1)
        faces = [(2 * i, 2 * ((i + 1) % n), 2 * ((i + 1) % n) + 1, 2 * i + 1)
                 for i in range(n)]
        if caps:
            faces.append([2 * i for i in range(n)][::-1])
            faces.append([2 * i + 1 for i in range(n)])
        self.add(verts, faces, mat)

    def ring(self, p0, p1, r_out, r_in, n=20, mat=0, hint=None):
        """Hollow tube (closed annulus ends)."""
        p0, p1 = Vector(p0), Vector(p1)
        L = (p1 - p0).length
        self.lathe([(r_in, 0), (r_out, 0), (r_out, L), (r_in, L)], p0, p1 - p0,
                   n=n, mat=mat, closed=True, hint=hint)

    def lathe(self, prof, origin=(0, 0, 0), axis=(0, 0, 1), n=24, mat=0,
              closed=False, hint=None, cap_ends=True, a0=0.0):
        o = Vector(origin)
        d, u, v = perp_basis(axis, hint)
        verts, rings = [], []
        for (r, h) in prof:
            if r < 1e-7:
                rings.append([len(verts)])
                verts.append(o + d * h)
            else:
                rings.append(list(range(len(verts), len(verts) + n)))
                for i in range(n):
                    a = a0 + 2 * pi * i / n
                    verts.append(o + d * h + (u * math.cos(a) + v * math.sin(a)) * r)
        faces = []
        m = len(prof)
        for k in (range(m) if closed else range(m - 1)):
            A, B = rings[k], rings[(k + 1) % m]
            if len(A) == 1 and len(B) == 1:
                continue
            for i in range(n):
                j = (i + 1) % n
                if len(A) == 1:
                    faces.append((A[0], B[i], B[j]))
                elif len(B) == 1:
                    faces.append((A[i], A[j], B[0]))
                else:
                    faces.append((A[i], A[j], B[j], B[i]))
        if not closed and cap_ends:
            if len(rings[0]) > 1:
                faces.append(rings[0][::-1])
            if len(rings[-1]) > 1:
                faces.append(rings[-1])
        self.add(verts, faces, mat)

    def sphere(self, c, r, n=14, m=8, mat=0, axis=(0, 0, 1), squash=1.0):
        prof = [(r * math.sin(pi * k / m), -r * squash * math.cos(pi * k / m))
                for k in range(m + 1)]
        prof[0] = (0.0, prof[0][1])
        prof[-1] = (0.0, prof[-1][1])
        self.lathe(prof, c, axis, n=n, mat=mat)

    def torus(self, c, axis, R, r, n=32, m=10, mat=0, squash=1.0):
        prof = [(R + r * math.cos(2 * pi * k / m), r * squash * math.sin(2 * pi * k / m))
                for k in range(m)]
        self.lathe(prof, c, axis, n=n, mat=mat, closed=True)

    def bolt(self, c, axis, r=0.008, h=0.006, mat=0, washer=True):
        c = Vector(c)
        d = Vector(axis).normalized()
        if washer:
            self.cyl(c, c + d * (h * 0.3), r * 1.55, n=12, mat=mat)
        self.cyl(c, c + d * h, r, n=6, mat=mat)

    # -- prisms & sweeps ---------------------------------------------
    def prism(self, poly, d0, d1, plane='XZ', mat=0, fn=None):
        """Extrude a 2D polygon. plane 'XZ' -> poly is (x,z), extruded in y
        from d0 to d1; 'XY' -> (x,y) extruded in z; 'YZ' -> (y,z) in x."""
        if fn is None:
            if plane == 'XZ':
                fn = lambda a, b, d: (a, d, b)
            elif plane == 'XY':
                fn = lambda a, b, d: (a, b, d)
            else:
                fn = lambda a, b, d: (d, a, b)
        n = len(poly)
        verts = [fn(a, b, d0) for a, b in poly] + [fn(a, b, d1) for a, b in poly]
        faces = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
        faces.append(list(range(n))[::-1])
        faces.append(list(range(n, 2 * n)))
        self.add(verts, faces, mat)

    def sweep(self, sec, path, mat=0, up=(0, 0, 1), lock_up=False,
              closed_path=False, caps=True, scale=None):
        """Sweep closed 2D section (a,b) along a 3D path.
        a is measured along the (transported) `up`, b along tangent x up."""
        path = [Vector(p) for p in path]
        n, k = len(path), len(sec)
        T = []
        for i in range(n):
            if closed_path:
                t = path[(i + 1) % n] - path[i - 1]
            elif i == 0:
                t = path[1] - path[0]
            elif i == n - 1:
                t = path[-1] - path[-2]
            else:
                t = (path[i + 1] - path[i]).normalized() + (path[i] - path[i - 1]).normalized()
            T.append(t.normalized())
        upv = Vector(up)
        N = upv - T[0] * upv.dot(T[0])
        if N.length < 1e-6:
            N = Vector((1, 0, 0)) - T[0] * T[0].x
        N.normalize()
        verts = []
        for i in range(n):
            if lock_up:
                Ni = upv - T[i] * upv.dot(T[i])
                if Ni.length > 1e-6:
                    N = Ni.normalized()
            elif i > 0:
                N = N - T[i] * N.dot(T[i])
                N.normalize()
            B = T[i].cross(N)
            sc = 1.0 if scale is None else scale(i / (n - 1))
            for (a, b) in sec:
                verts.append(path[i] + N * (a * sc) + B * (b * sc))
        faces = []
        for i in (range(n) if closed_path else range(n - 1)):
            i2 = (i + 1) % n
            for j in range(k):
                j2 = (j + 1) % k
                faces.append((i * k + j, i * k + j2, i2 * k + j2, i2 * k + j))
        if caps and not closed_path:
            faces.append(list(range(k))[::-1])
            faces.append(list(range((n - 1) * k, n * k)))
        self.add(verts, faces, mat)

    def tube(self, path, r, n=10, mat=0, closed_path=False, up=(0, 0, 1)):
        self.sweep(circle_sec(r, n), path, mat=mat, closed_path=closed_path, up=up)

    def helix(self, p0, p1, R, r_wire, turns, n_per_turn=20, n_sec=8, mat=0,
              flat_ends=0.75):
        """Coil spring from p0 to p1 (dead coils at both ends)."""
        p0, p1 = Vector(p0), Vector(p1)
        d, u, v = perp_basis(p1 - p0)
        L = (p1 - p0).length
        n = int(turns * n_per_turn)
        path = []
        for i in range(n + 1):
            t = i / n
            ang = 2 * pi * turns * t
            # pitch flattens near the ends (closed & ground coils)
            tt = t * turns
            e = flat_ends
            if tt < e:
                h = 0.5 * (tt / e) ** 2 * e
            elif tt > turns - e:
                h = (turns - e) - 0.5 * ((turns - tt) / e) ** 2 * e
            else:
                h = tt - 0.5 * e
            h = h / (turns - e) * (L - 2 * r_wire) + r_wire
            path.append(p0 + d * h + (u * math.cos(ang) + v * math.sin(ang)) * R)
        self.sweep(circle_sec(r_wire, n_sec), path, mat=mat, up=d)

    # -- thick sheet from a point grid --------------------------------
    def grid_solid(self, P, thick, inward, holes=None, mat=0, mat_fn=None):
        """Closed shell from grid P[i][j] (3D points) with given thickness.
        `inward` is a Vector or callable(p)->Vector giving the approximate
        direction in which the sheet is thickened. `holes` is a set of (i,j)
        cells left open (window apertures) - their rims get walls."""
        ni, nj = len(P), len(P[0])
        holes = holes or set()
        Pv = [[Vector(p) for p in row] for row in P]
        inner = [[None] * nj for _ in range(ni)]
        for i in range(ni):
            for j in range(nj):
                a = Pv[min(i + 1, ni - 1)][j] - Pv[max(i - 1, 0)][j]
                b = Pv[i][min(j + 1, nj - 1)] - Pv[i][max(j - 1, 0)]
                nrm = a.cross(b)
                if nrm.length < 1e-12:
                    nrm = Vector((0, 0, 1))
                nrm.normalize()
                iv = inward(Pv[i][j]) if callable(inward) else Vector(inward)
                if nrm.dot(iv) < 0:
                    nrm = -nrm
                inner[i][j] = Pv[i][j] + nrm * thick
        idx_o, idx_i = {}, {}
        verts, faces, mats = [], [], []

        def vo(i, j):
            if (i, j) not in idx_o:
                idx_o[(i, j)] = len(verts)
                verts.append(Pv[i][j])
            return idx_o[(i, j)]

        def vi(i, j):
            if (i, j) not in idx_i:
                idx_i[(i, j)] = len(verts)
                verts.append(inner[i][j])
            return idx_i[(i, j)]

        def present(i, j):
            return 0 <= i < ni - 1 and 0 <= j < nj - 1 and (i, j) not in holes

        for i in range(ni - 1):
            for j in range(nj - 1):
                if not present(i, j):
                    continue
                mm = mat_fn(i, j) if mat_fn else mat
                faces.append((vo(i, j), vo(i + 1, j), vo(i + 1, j + 1), vo(i, j + 1)))
                mats.append(mm)
                faces.append((vi(i, j), vi(i, j + 1), vi(i + 1, j + 1), vi(i + 1, j)))
                mats.append(mm)
                for (di, dj, e0, e1) in ((-1, 0, (i, j), (i, j + 1)),
                                         (1, 0, (i + 1, j), (i + 1, j + 1)),
                                         (0, -1, (i, j), (i + 1, j)),
                                         (0, 1, (i, j + 1), (i + 1, j + 1))):
                    if not present(i + di, j + dj):
                        faces.append((vo(*e0), vo(*e1), vi(*e1), vi(*e0)))
                        mats.append(mm)
        o = len(self.v)
        self.v.extend(tuple(p) for p in verts)
        for f, mm in zip(faces, mats):
            self.f.append(tuple(k + o for k in f))
            self.m.append(mm)

    # -- finish --------------------------------------------------------
    def to_object(self, name, coll, mats, origin=(0, 0, 0), parent=None,
                  smooth_angle=35.0, recalc=True, world=None):
        """Create the object. Vertices are authored in rest world (root)
        coordinates; `origin` becomes the object origin. If `world` (4x4) is
        given the vertices are instead taken as LOCAL to that matrix."""
        me = bpy.data.meshes.new(name)
        if world is None:
            o = Vector(origin)
            me.from_pydata([(p[0] - o.x, p[1] - o.y, p[2] - o.z) for p in self.v], [], self.f)
            w = Matrix.Translation(o)
        else:
            me.from_pydata([tuple(p) for p in self.v], [], self.f)
            w = world
        if not isinstance(mats, (list, tuple)):
            mats = [mats]
        for m in mats:
            me.materials.append(m)
        me.polygons.foreach_set('material_index', self.m)
        if recalc:
            bm = bmesh.new()
            bm.from_mesh(me)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            bm.to_mesh(me)
            bm.free()
        if smooth_angle:
            me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
            me.set_sharp_from_angle(angle=math.radians(smooth_angle))
        me.update()
        ob = bpy.data.objects.new(name, me)
        coll.objects.link(ob)
        place(ob, parent, w)
        return ob


def mirror_y(pts):
    return [(p[0], -p[1], p[2]) for p in pts]


# ------------------------------------------------------------------ rig helpers
def damped_track(ob, target, axis='TRACK_Y', name='Aim'):
    c = ob.constraints.new('DAMPED_TRACK')
    c.name = name
    c.target = target
    c.track_axis = axis
    return c


def locked_track(ob, target, track='TRACK_Y', lock='LOCK_X', name='Hinge'):
    c = ob.constraints.new('LOCKED_TRACK')
    c.name = name
    c.target = target
    c.track_axis = track
    c.lock_axis = lock
    return c


def copy_location(ob, target, name='Follow'):
    c = ob.constraints.new('COPY_LOCATION')
    c.name = name
    c.target = target
    return c


def stretch_to(ob, target, rest_length, name='Compress'):
    c = ob.constraints.new('STRETCH_TO')
    c.name = name
    c.target = target
    c.rest_length = rest_length
    c.volume = 'NO_VOLUME'
    c.keep_axis = 'SWING_Y'
    return c


def add_driver(idblock, path, index, expr, variables):
    """variables: name -> ('prop', id, data_path) | ('xf', obj, TYPE, SPACE)"""
    fc = idblock.driver_add(path, index) if index is not None else idblock.driver_add(path)
    for m in list(fc.modifiers):
        fc.modifiers.remove(m)
    d = fc.driver
    d.type = 'SCRIPTED'
    for name, spec in variables.items():
        v = d.variables.new()
        v.name = name
        if spec[0] == 'prop':
            v.type = 'SINGLE_PROP'
            v.targets[0].id = spec[1]
            v.targets[0].data_path = spec[2]
        else:
            v.type = 'TRANSFORMS'
            t = v.targets[0]
            t.id = spec[1]
            t.transform_type = spec[2]
            t.transform_space = spec[3]
    d.expression = expr
    return fc


def lock_all(ob, loc=(True, True, True), rot=(True, True, True), scale=True):
    ob.lock_location = loc
    ob.lock_rotation = rot
    ob.lock_scale = (scale, scale, scale)
