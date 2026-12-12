"""Reusable bmesh geometry helpers for crisp, editable 3D mechanical & automotive parts."""

import math
import bpy
import bmesh
from mathutils import Matrix, Vector


def ensure_collection(name, parent=None):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        if parent is None:
            bpy.context.scene.collection.children.link(col)
        else:
            parent.children.link(col)
    return col


def link_to_collection(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def assign_material(obj, mat):
    if mat is None:
        return
    if len(obj.data.materials) == 0:
        obj.data.materials.append(mat)
    else:
        obj.data.materials[0] = mat


def set_smooth(mesh, smooth=True):
    mesh.polygons.foreach_set("use_smooth", [smooth] * len(mesh.polygons))
    mesh.update()


def add_edge_split(obj, angle_deg=35.0):
    mod = obj.modifiers.new("EdgeSplit", "EDGE_SPLIT")
    mod.split_angle = math.radians(angle_deg)
    mod.use_edge_angle = True
    return mod


def add_bevel(obj, width=0.004, segments=2):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(32.0)
    return mod


def mesh_from_bm(name, bm, col, mat=None, smooth=True, edge_split_deg=36.0, parent=None, location=(0, 0, 0)):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh, smooth)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    link_to_collection(obj, col)
    assign_material(obj, mat)
    if smooth and edge_split_deg is not None:
        add_edge_split(obj, edge_split_deg)
    if parent is not None:
        obj.parent = parent
    return obj


def bm_add_box(bm, center, size, rot_euler=None, bevel_width=0.0, bevel_segs=1):
    """Add an axis-aligned or rotated box into bm."""
    mat = Matrix.Translation(Vector(center))
    if rot_euler is not None:
        mat = mat @ rot_euler.to_matrix().to_4x4()
    scale_m = Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat @ scale_m)
    verts = ret["verts"]
    if bevel_width > 0.0:
        edges = list({e for v in verts for e in v.link_edges})
        bmesh.ops.bevel(
            bm,
            geom=edges,
            offset=bevel_width,
            segments=bevel_segs,
            affect="EDGES",
            clamp_overlap=True,
        )
    return verts


def bm_add_cylinder_between(bm, p0, p1, r0, r1=None, segments=20, cap_ends=True):
    """Add a cylinder/frustum connecting 3D points p0 and p1."""
    if r1 is None:
        r1 = r0
    v0 = Vector(p0)
    v1 = Vector(p1)
    delta = v1 - v0
    length = delta.length
    if length < 1e-6:
        return []
    mid = 0.5 * (v0 + v1)
    direction = delta.normalized()
    quat = direction.to_track_quat("Z", "Y")
    mat = Matrix.Translation(mid) @ quat.to_matrix().to_4x4()
    ret = bmesh.ops.create_cone(
        bm,
        cap_ends=cap_ends,
        cap_tris=False,
        segments=segments,
        radius1=r0,
        radius2=r1,
        depth=length,
        matrix=mat,
    )
    return ret["verts"]


def bm_add_tube_path(bm, points, radius, segments=16, cap_ends=True):
    """Sweep a circular cross-section cleanly along a polyline of 3D points."""
    pts = [Vector(p) for p in points]
    if len(pts) < 2:
        return []
    rings = []
    prev_n = None
    for i, p in enumerate(pts):
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == len(pts) - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t1 = (pts[i] - pts[i - 1]).normalized()
            t2 = (pts[i + 1] - pts[i]).normalized()
            t = t1 + t2
            if t.length < 1e-6:
                t = t1
            else:
                t.normalize()
        # Parallel transport frame to prevent twisting
        if prev_n is None:
            ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
            n = t.cross(ref).normalized()
        else:
            n = prev_n - t * prev_n.dot(t)
            if n.length < 1e-6:
                ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
                n = t.cross(ref).normalized()
            else:
                n.normalize()
        b = t.cross(n).normalized()
        prev_n = n

        r_here = radius[i] if isinstance(radius, (list, tuple)) else radius
        ring = []
        for s in range(segments):
            ang = 2.0 * math.pi * s / segments
            offset = (math.cos(ang) * n + math.sin(ang) * b) * r_here
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)

    for i in range(len(rings) - 1):
        rA = rings[i]
        rB = rings[i + 1]
        for s in range(segments):
            sn = (s + 1) % segments
            bm.faces.new((rA[s], rA[sn], rB[sn], rB[s]))

    if cap_ends:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    return rings


def bm_add_swept_rect_beam(bm, points, width, height, cap_ends=True):
    """Sweep a rectangular boxed cross-section (width along X, height along Z) along a 3D spine."""
    pts = [Vector(p) for p in points]
    rings = []
    hw = 0.5 * width
    hh = 0.5 * height
    # 8-point chamfered box profile for crisp mechanical edge highlights
    ch = min(hw, hh) * 0.16
    prof = [
        (-hw + ch, -hh),
        (hw - ch, -hh),
        (hw, -hh + ch),
        (hw, hh - ch),
        (hw - ch, hh),
        (-hw + ch, hh),
        (-hw, hh - ch),
        (-hw, -hh + ch),
    ]
    for i, p in enumerate(pts):
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == len(pts) - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = ((pts[i] - pts[i - 1]).normalized() + (pts[i + 1] - pts[i]).normalized()).normalized()
        # Keep horizontal side vector mostly aligned with world X
        side = Vector((1, 0, 0))
        side = (side - t * side.dot(t)).normalized()
        up = side.cross(t).normalized()
        if up.z < 0:
            up = -up
        ring = [bm.verts.new(p + side * px + up * pz) for (px, pz) in prof]
        rings.append(ring)

    n_p = len(prof)
    for i in range(len(rings) - 1):
        rA, rB = rings[i], rings[i + 1]
        for s in range(n_p):
            sn = (s + 1) % n_p
            bm.faces.new((rA[s], rA[sn], rB[sn], rB[s]))
    if cap_ends:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    return rings


def bm_add_hex_bolt(bm, center, axis=(0, 0, 1), head_r=0.011, head_h=0.008, shank_r=0.006, shank_l=0.025):
    """Add a 3D hexagonal bolt head + washer + shank."""
    c = Vector(center)
    d = Vector(axis).normalized()
    quat = d.to_track_quat("Z", "Y")
    m_head = Matrix.Translation(c + d * (0.5 * head_h)) @ quat.to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=6, radius1=head_r, radius2=head_r, depth=head_h, matrix=m_head)
    # Washer
    m_wash = Matrix.Translation(c - d * 0.0015) @ quat.to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=12, radius1=head_r * 1.22, radius2=head_r * 1.22, depth=0.003, matrix=m_wash)
    if shank_l > 0:
        m_sh = Matrix.Translation(c - d * (0.5 * shank_l)) @ quat.to_matrix().to_4x4()
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=10, radius1=shank_r, radius2=shank_r, depth=shank_l, matrix=m_sh)


def bm_add_revolved_profile(bm, profile_rz, segments=32, axis="X", center=(0, 0, 0), cap_ends=False):
    """
    Revolve a list of (radius, axial_pos) pairs around 'X', 'Y', or 'Z' axis.
    """
    c = Vector(center)
    rings = []
    for r, ax in profile_rz:
        ring = []
        for s in range(segments):
            ang = 2.0 * math.pi * s / segments
            ca, sa = math.cos(ang), math.sin(ang)
            if axis == "X":
                p = Vector((ax, r * ca, r * sa)) + c
            elif axis == "Y":
                p = Vector((r * ca, ax, r * sa)) + c
            else:
                p = Vector((r * ca, r * sa, ax)) + c
            ring.append(bm.verts.new(p))
        rings.append(ring)

    for i in range(len(rings) - 1):
        rA, rB = rings[i], rings[i + 1]
        for s in range(segments):
            sn = (s + 1) % segments
            bm.faces.new((rA[s], rA[sn], rB[sn], rB[s]))

    if cap_ends and len(rings) >= 2:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    return rings


def bm_add_u_joint_yoke(bm, center, axis_y=(0, 1, 0), radius=0.038, length=0.055):
    """Add a realistic mechanical U-joint yoke with cross spider and bearing caps."""
    c = Vector(center)
    d = Vector(axis_y).normalized()
    quat = d.to_track_quat("Z", "Y")
    rot = quat.to_matrix().to_4x4()

    # Cross spider cylinders (2 perpendicular pins)
    for ax_local in (Vector((1, 0, 0)), Vector((0, 1, 0))):
        ax_w = (rot.to_3x3() @ ax_local).normalized()
        bm_add_cylinder_between(bm, c - ax_w * radius, c + ax_w * radius, 0.011, 0.011, segments=12)
        # Bearing caps
        bm_add_cylinder_between(bm, c + ax_w * (radius * 0.72), c + ax_w * (radius * 1.08), 0.015, 0.015, segments=12)
        bm_add_cylinder_between(bm, c - ax_w * (radius * 0.72), c - ax_w * (radius * 1.08), 0.015, 0.015, segments=12)

    # Yoke ears on -d and +d sides
    ear_x = (rot.to_3x3() @ Vector((1, 0, 0))).normalized()
    ear_y = (rot.to_3x3() @ Vector((0, 1, 0))).normalized()
    for sign in (-1, 1):
        # Collar at end
        bm_add_cylinder_between(bm, c + d * (sign * length * 0.60), c + d * (sign * length * 0.95), radius * 0.72, radius * 0.72, segments=14)
        e_vec = ear_x if sign == 1 else ear_y
        for es in (-1, 1):
            p_base = c + d * (sign * length * 0.65) + e_vec * (es * radius * 0.68)
            p_tip = c + e_vec * (es * radius * 0.92)
            bm_add_cylinder_between(bm, p_base, p_tip, 0.011, 0.012, segments=10)
