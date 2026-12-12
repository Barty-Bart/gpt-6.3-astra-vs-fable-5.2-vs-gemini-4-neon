"""
K3 Dial — Studio-Grade 15-Second Product Reveal (Blender 5.2 Python)
1920x1080 @ 30 fps (450 frames), Cycles Metal GPU + OpenImageDenoise.

Usage:
  blender --background --factory-startup --python scripts/build_scene.py -- --preview
  blender --background --factory-startup --python scripts/build_scene.py -- --render-all
  blender --background --factory-startup --python scripts/build_scene.py -- --start 1 --end 450
"""

import json
import math
import os
import sys
import time

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

FPS = 30
TOTAL_FRAMES = 450  # 15.00 seconds

# Exact physical dimensions (meters)
BODY_W = 0.132   # X: -0.066 .. +0.066
BODY_D = 0.052   # Y: -0.026 .. +0.026
BODY_H = 0.0165  # Z thickness of aluminum block
FOOT_H = 0.0012  # Architectural shadow gap off floor
BASE_Z = FOOT_H
TOP_Z = BASE_Z + BODY_H  # 0.0177 m

# Key positions (left zone)
KEY_X = [-0.0445, -0.0240, -0.0035]
KEY_Y = 0.0
KEY_PITCH = 0.0205
KEY_TRAVEL = 0.0036  # 3.6 mm physical switch travel

# Rotary encoder position (right zone)
DIAL_X = 0.0390
DIAL_Y = 0.0
DIAL_RADIUS = 0.0160      # 32 mm diameter solid brass knob
DIAL_HEIGHT = 0.0145      # protrudes cleanly above top deck
DIAL_BASE_Z = TOP_Z - 0.0018

# Rear USB-C port position (+Y rear wall)
USBC_X = -0.0240
USBC_Y = BODY_D / 2.0
USBC_Z = BASE_Z + BODY_H * 0.50

# Canonical event timeline (seconds) — exported to timing_manifest.json for audio & typography sync
TIMELINE = {
    "fps": FPS,
    "total_frames": TOTAL_FRAMES,
    "duration_sec": TOTAL_FRAMES / FPS,
    "shots": [
        {"id": 1, "name": "silhouette_reveal", "start_f": 1, "end_f": 78},
        {"id": 2, "name": "tactile_keys", "start_f": 79, "end_f": 186},
        {"id": 3, "name": "knurled_dial", "start_f": 187, "end_f": 288},
        {"id": 4, "name": "usbc_connect", "start_f": 289, "end_f": 354},
        {"id": 5, "name": "hero_lockup", "start_f": 355, "end_f": 450},
    ],
    "events": {
        "intro_sub_hit": 0.15,
        "intro_light_whoosh": 0.45,
        "cut_to_keys_whoosh": 2.55,
        "key_presses": [
            {"key": 0, "time": 3.15, "frame": 95},
            {"key": 1, "time": 3.65, "frame": 110},
            {"key": 2, "time": 4.15, "frame": 125},
            {"key": 0, "time": 4.85, "frame": 146},
            {"key": 2, "time": 5.20, "frame": 156},
        ],
        "cut_to_dial_whoosh": 6.15,
        "dial_detents": [
            {"step": 1, "time": 6.65, "frame": 200, "deg": -20.0},
            {"step": 2, "time": 6.95, "frame": 209, "deg": -40.0},
            {"step": 3, "time": 7.25, "frame": 218, "deg": -60.0},
            {"step": 4, "time": 7.55, "frame": 227, "deg": -80.0},
            {"step": 5, "time": 7.90, "frame": 237, "deg": -100.0},
            {"step": 6, "time": 8.25, "frame": 248, "deg": -120.0},
        ],
        "dial_push_click": {"time": 8.80, "frame": 264},
        "cut_to_usbc_whoosh": 9.55,
        "usbc_plug_snap": {"time": 10.70, "frame": 321},
        "cut_to_hero_whoosh": 11.75,
        "hero_sub_drop": 11.95,
    },
}


# ---------------------------------------------------------------------------
# Easing & Physical Dynamics Helpers
# ---------------------------------------------------------------------------
def clamp01(x):
    return max(0.0, min(1.0, x))


def ease_out_cubic(t):
    t = clamp01(t)
    return 1.0 - (1.0 - t) ** 3


def ease_in_out_cubic(t):
    t = clamp01(t)
    return 4 * t * t * t if t < 0.5 else 1 - ((-2 * t + 2) ** 3) / 2


def ease_out_expo(t):
    t = clamp01(t)
    return 1.0 if t >= 1.0 else 1.0 - (2.0 ** (-10.0 * t))


def ease_out_quart(t):
    t = clamp01(t)
    return 1.0 - (1.0 - t) ** 4


def ease_in_out_quint(t):
    t = clamp01(t)
    return 16 * t**5 if t < 0.5 else 1 - ((-2 * t + 2) ** 5) / 2


def spring_detent(t):
    """Magnetic/mechanical encoder detent step with subtle crisp overshoot & fast settle."""
    t = clamp01(t)
    if t <= 0.0:
        return 0.0
    if t >= 1.0:
        return 1.0
    # Underdamped harmonic oscillator tuned for ~7% crisp mechanical overshoot
    omega = 15.5
    zeta = 0.58
    val = 1.0 - math.exp(-zeta * omega * t) * (
        math.cos(omega * math.sqrt(1 - zeta * zeta) * t)
        + (zeta / math.sqrt(1 - zeta * zeta))
        * math.sin(omega * math.sqrt(1 - zeta * zeta) * t)
    )
    # Normalize endpoint smoothly
    return val


def key_press_profile(t_since_press):
    """
    Physical mechanical switch actuation displacement (0..1 where 1 = full 3.6mm travel).
    t_since_press = 0.0 is the moment of bottom-out impact (synced to click audio!).
    Starts moving down at -0.055s, hits bottom at 0.0s, holds 0.025s, rebounds smoothly in 0.14s.
    """
    if t_since_press < -0.055 or t_since_press > 0.22:
        return 0.0
    if t_since_press < 0.0:
        # Fast tactile snap down (ease-in-quad into bottom-out)
        u = (t_since_press + 0.055) / 0.055
        return u * u
    if t_since_press < 0.028:
        # Crisp tactile bottom-out dwell
        return 1.0
    # Damped spring return with tiny 2% settle
    u = (t_since_press - 0.028) / 0.155
    if u >= 1.0:
        return 0.0
    return (1.0 - ease_out_cubic(u)) * (1.0 - 0.05 * math.sin(u * math.pi * 2.0) * (1.0 - u))


def dial_push_profile(t_since_press):
    """Axial rotary encoder push-click (1.6mm solid metallic press)."""
    if t_since_press < -0.05 or t_since_press > 0.26:
        return 0.0
    if t_since_press < 0.0:
        u = (t_since_press + 0.05) / 0.05
        return u * u
    if t_since_press < 0.045:
        return 1.0
    u = (t_since_press - 0.045) / 0.18
    return max(0.0, 1.0 - ease_out_cubic(u))


def lerp(a, b, t):
    return a + (b - a) * t


def lerp_vec(v1, v2, t):
    return Vector((lerp(v1[0], v2[0], t), lerp(v1[1], v2[1], t), lerp(v1[2], v2[2], t)))


# ---------------------------------------------------------------------------
# Scene Reset & Collection Helpers
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_smooth_with_bevel_normals(obj):
    for poly in obj.data.polygons:
        poly.use_smooth = True


def apply_boolean(target, cutter, operation="DIFFERENCE"):
    mod = target.modifiers.new(name=f"Bool_{cutter.name}", type="BOOLEAN")
    mod.operation = operation
    mod.solver = "EXACT"
    mod.object = cutter
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter, do_unlink=True)


def create_rounded_box_mesh(name, sx, sy, sz, corner_r=0.004, top_chamfer=0.0018, bot_chamfer=0.0014, segs=12):
    """
    Clean manifold CNC aluminum slab with true rounded vertical corners and 45-deg top/bottom chamfers.
    Origin at bottom center (Z from 0 to sz).
    """
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()

    hx = sx / 2.0
    hy = sy / 2.0
    r = min(corner_r, hx * 0.45, hy * 0.45)

    # Generate 2D rounded rectangle outline (CCW)
    def outline_pts(inset=0.0):
        ri = max(0.0004, r - inset)
        cx_max = hx - r
        cy_max = hy - r
        pts = []
        corners = [
            (cx_max, cy_max, 0.0, math.pi * 0.5),
            (-cx_max, cy_max, math.pi * 0.5, math.pi),
            (-cx_max, -cy_max, math.pi, math.pi * 1.5),
            (cx_max, -cy_max, math.pi * 1.5, math.pi * 2.0),
        ]
        for cx, cy, a0, a1 in corners:
            for i in range(segs + 1):
                a = lerp(a0, a1, i / segs)
                pts.append((cx + math.cos(a) * ri, cy + math.sin(a) * ri))
        return pts

    # Z profile rings: bottom inset -> bottom edge -> top edge -> top chamfer inner
    z_rings = [
        (0.0, bot_chamfer),
        (bot_chamfer, 0.0),
        (sz - top_chamfer, 0.0),
        (sz - top_chamfer * 0.12, top_chamfer * 0.88),
        (sz, top_chamfer),
    ]

    ring_verts = []
    for z, inset in z_rings:
        pts = outline_pts(inset)
        verts = [bm.verts.new((px, py, z)) for (px, py) in pts]
        ring_verts.append(verts)

    n = len(ring_verts[0])
    for r_idx in range(len(ring_verts) - 1):
        r0 = ring_verts[r_idx]
        r1 = ring_verts[r_idx + 1]
        for i in range(n):
            ni = (i + 1) % n
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

    # Cap bottom and top
    bm.faces.new(list(reversed(ring_verts[0])))
    bm.faces.new(ring_verts[-1])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def create_stadium_prism(name, width, height, depth, segs=16):
    """Stadium/pill prism extruded along Y (centered at origin), used for USB-C cutouts and plugs."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    r = height / 2.0
    straight = max(0.0001, width - height)
    hx = straight / 2.0

    pts = []
    for i in range(segs + 1):
        a = lerp(-math.pi / 2, math.pi / 2, i / segs)
        pts.append((hx + math.cos(a) * r, math.sin(a) * r))
    for i in range(segs + 1):
        a = lerp(math.pi / 2, 3 * math.pi / 2, i / segs)
        pts.append((-hx + math.cos(a) * r, math.sin(a) * r))

    hy = depth / 2.0
    front = [bm.verts.new((px, -hy, pz)) for (px, pz) in pts]
    back = [bm.verts.new((px, hy, pz)) for (px, pz) in pts]
    n = len(pts)
    for i in range(n):
        ni = (i + 1) % n
        bm.faces.new((front[i], front[ni], back[ni], back[i]))
    bm.faces.new(list(reversed(front)))
    bm.faces.new(back)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


# ---------------------------------------------------------------------------
# Physically-Based Studio Materials
# ---------------------------------------------------------------------------
def build_materials():
    mats = {}

    # 1. CNC 6063 Bead-Blasted Anodized Aluminum (Space Gray / Satin Titanium)
    m = bpy.data.materials.new("Anodized_Aluminum")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.17, 0.185, 0.205, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.94
    bsdf.inputs["Roughness"].default_value = 0.26
    bsdf.inputs["Specular IOR Level"].default_value = 0.55
    bsdf.inputs["Coat Weight"].default_value = 0.06
    bsdf.inputs["Coat Roughness"].default_value = 0.16

    # Fine 220-grit bead-blasted micro-grain roughness + ultra-fine micro-bump
    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 4200.0
    noise.inputs["Detail"].default_value = 8.0
    noise.inputs["Roughness"].default_value = 0.65

    ramp = nt.nodes.new("ShaderNodeMapRange")
    ramp.inputs["From Min"].default_value = 0.3
    ramp.inputs["From Max"].default_value = 0.7
    ramp.inputs["To Min"].default_value = 0.24
    ramp.inputs["To Max"].default_value = 0.29

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.006
    bump.inputs["Distance"].default_value = 0.00008

    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Value"])
    nt.links.new(ramp.outputs["Result"], bsdf.inputs["Roughness"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    mats["aluminum"] = m

    # 2. Machined Diamond-Cut Aluminum Chamfer (Brighter bare-chamfer glint option)
    m = bpy.data.materials.new("Aluminum_Plate_Dark")
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.025, 0.027, 0.032, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.80
    bsdf.inputs["Roughness"].default_value = 0.38
    mats["switch_plate"] = m

    # 3. Solid Machined C360 Brass (Warm Rich Gold-Brass for Knurled Rotary Encoder)
    m = bpy.data.materials.new("Machined_Brass")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.76, 0.53, 0.19, 1.0)
    bsdf.inputs["Metallic"].default_value = 1.0
    bsdf.inputs["Roughness"].default_value = 0.21
    bsdf.inputs["Anisotropic"].default_value = 0.35

    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 420.0
    noise.inputs["Detail"].default_value = 6.0
    ramp = nt.nodes.new("ShaderNodeMapRange")
    ramp.inputs["From Min"].default_value = 0.35
    ramp.inputs["From Max"].default_value = 0.65
    ramp.inputs["To Min"].default_value = 0.17
    ramp.inputs["To Max"].default_value = 0.27

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.012
    bump.inputs["Distance"].default_value = 0.00015

    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Value"])
    nt.links.new(ramp.outputs["Result"], bsdf.inputs["Roughness"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    mats["brass"] = m

    # 4. Lathe-Turned Concentric Brushed Brass (Top face of the Rotary Encoder)
    m = bpy.data.materials.new("Brushed_Brass_Top")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.74, 0.50, 0.17, 1.0)
    bsdf.inputs["Metallic"].default_value = 1.0
    bsdf.inputs["Anisotropic"].default_value = 0.55

    tc = nt.nodes.new("ShaderNodeTexCoord")
    # Radial distance from object center -> concentric lathe grooves!
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "RINGS"
    wave.rings_direction = "Z"
    wave.inputs["Scale"].default_value = 300.0
    wave.inputs["Distortion"].default_value = 0.6
    wave.inputs["Detail"].default_value = 4.0

    ramp = nt.nodes.new("ShaderNodeMapRange")
    ramp.inputs["From Min"].default_value = 0.0
    ramp.inputs["From Max"].default_value = 1.0
    ramp.inputs["To Min"].default_value = 0.20
    ramp.inputs["To Max"].default_value = 0.33

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.022
    bump.inputs["Distance"].default_value = 0.0001

    nt.links.new(tc.outputs["Object"], wave.inputs["Vector"])
    nt.links.new(wave.outputs["Fac"], ramp.inputs["Value"])
    nt.links.new(ramp.outputs["Result"], bsdf.inputs["Roughness"])
    nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    mats["brass_top"] = m

    # 5. Matte Charcoal-Obsidian PBT Keycap Material
    m = bpy.data.materials.new("PBT_Keycap")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.018, 0.020, 0.024, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Specular IOR Level"].default_value = 0.38
    bsdf.inputs["Coat Weight"].default_value = 0.02
    bsdf.inputs["Coat Roughness"].default_value = 0.40

    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 950.0
    noise.inputs["Detail"].default_value = 8.0
    ramp = nt.nodes.new("ShaderNodeMapRange")
    ramp.inputs["From Min"].default_value = 0.3
    ramp.inputs["From Max"].default_value = 0.7
    ramp.inputs["To Min"].default_value = 0.42
    ramp.inputs["To Max"].default_value = 0.54
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.024
    bump.inputs["Distance"].default_value = 0.00014

    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Value"])
    nt.links.new(ramp.outputs["Result"], bsdf.inputs["Roughness"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    mats["pbt_key"] = m

    # 6. Keycap Legend (Subtle Warm-Brass/Silver Laser-Etched Inlay)
    m = bpy.data.materials.new("Key_Legend")
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.76, 0.73, 0.66, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.2
    bsdf.inputs["Roughness"].default_value = 0.35
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.85, 0.65, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 0.08
    mats["legend"] = m

    # 7. Matte Obsidian Inlay (Dial index marker, silicone feet, cable jacket)
    m = bpy.data.materials.new("Matte_Obsidian")
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.015, 0.016, 0.019, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.62
    mats["obsidian"] = m

    # 8. Stainless Steel (USB-C Shield & Plug Collar)
    m = bpy.data.materials.new("Stainless_Steel")
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.74, 0.76, 0.79, 1.0)
    bsdf.inputs["Metallic"].default_value = 1.0
    bsdf.inputs["Roughness"].default_value = 0.16
    mats["steel"] = m

    # 9. Gold Contact Pins (USB-C internal pins)
    m = bpy.data.materials.new("Gold_Pins")
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.95, 0.72, 0.22, 1.0)
    bsdf.inputs["Metallic"].default_value = 1.0
    bsdf.inputs["Roughness"].default_value = 0.12
    mats["gold"] = m

    # 10. Translucent Switch Housing & Warm Amber LED Underglow (per-key animatable!)
    for idx in range(3):
        m = bpy.data.materials.new(f"Key_LED_{idx}")
        m.use_nodes = True
        bsdf = m.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = (0.95, 0.62, 0.22, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.25
        bsdf.inputs["Emission Color"].default_value = (1.0, 0.56, 0.16, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 0.25
        mats[f"key_led_{idx}"] = m

    # 11. Dial Base Amber Halo Ring (animatable!)
    m = bpy.data.materials.new("Dial_LED_Ring")
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (1.0, 0.62, 0.20, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.2
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.58, 0.18, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 0.6
    mats["dial_led"] = m

    # 12. Subtle CNC Top Deck Etching (dot indicators / subtle badge)
    m = bpy.data.materials.new("CNC_Etch")
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.34, 0.36, 0.40, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.75
    bsdf.inputs["Roughness"].default_value = 0.42
    mats["etch"] = m

    # 13. Studio Dark Anodized Slate Infinity Stage (silky smooth matte-satin architectural floor)
    m = bpy.data.materials.new("Studio_Floor")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.0055, 0.0062, 0.0078, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.14
    bsdf.inputs["Specular IOR Level"].default_value = 0.42

    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 900.0
    noise.inputs["Detail"].default_value = 5.0
    ramp = nt.nodes.new("ShaderNodeMapRange")
    ramp.inputs["From Min"].default_value = 0.3
    ramp.inputs["From Max"].default_value = 0.7
    ramp.inputs["To Min"].default_value = 0.28
    ramp.inputs["To Max"].default_value = 0.38

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.004
    bump.inputs["Distance"].default_value = 0.00015

    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Value"])
    nt.links.new(ramp.outputs["Result"], bsdf.inputs["Roughness"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    mats["studio_floor"] = m

    return mats


# ---------------------------------------------------------------------------
# K3 Dial Precision 3D Geometry
# ---------------------------------------------------------------------------
def build_chassis(mats):
    # Main CNC slab
    chassis = create_rounded_box_mesh(
        "K3_Chassis",
        sx=BODY_W,
        sy=BODY_D,
        sz=BODY_H,
        corner_r=0.0055,
        top_chamfer=0.0020,
        bot_chamfer=0.0016,
        segs=16,
    )
    chassis.location = (0.0, 0.0, BASE_Z)

    # Boolean 1: Recessed Switch Pocket (65.5mm x 22.8mm x 4.6mm deep)
    pocket = create_rounded_box_mesh(
        "Cutter_SwitchPocket",
        sx=0.0655,
        sy=0.0228,
        sz=0.0080,
        corner_r=0.0026,
        top_chamfer=0.0004,
        bot_chamfer=0.0004,
        segs=10,
    )
    pocket.location = (-0.0240, 0.0, TOP_Z - 0.0046)
    apply_boolean(chassis, pocket, "DIFFERENCE")

    # Boolean 2: Recessed Circular Rotary Encoder Well (diameter 35.2mm, 2.4mm deep)
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=72, radius=DIAL_RADIUS + 0.0016, depth=0.008, location=(DIAL_X, DIAL_Y, TOP_Z - 0.0024 + 0.004)
    )
    well_cutter = bpy.context.active_object
    well_cutter.name = "Cutter_DialWell"
    apply_boolean(chassis, well_cutter, "DIFFERENCE")

    # Boolean 3: Rear USB-C Stadium Cutout on +Y wall
    usbc_cut = create_stadium_prism("Cutter_USBC", width=0.0096, height=0.0038, depth=0.012, segs=16)
    usbc_cut.location = (USBC_X, USBC_Y - 0.0015, USBC_Z)
    apply_boolean(chassis, usbc_cut, "DIFFERENCE")

    # Clear any empty None material slots created by EXACT booleans and assign real anodized aluminum to every face!
    chassis.data.materials.clear()
    chassis.data.materials.append(mats["aluminum"])
    mesh = chassis.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    for f in bm.faces:
        f.smooth = True
        f.material_index = 0
    bm.to_mesh(mesh)
    bm.free()
    # Add Edge Split modifier at 32 degrees so machined 45° chamfers and pockets have razor-sharp CNC crispness!
    es = chassis.modifiers.new("CNC_SharpEdges", "EDGE_SPLIT")
    es.split_angle = math.radians(34.0)

    # Dark anodized switch plate floor inside pocket
    plate = create_rounded_box_mesh(
        "K3_SwitchPlate", sx=0.0648, sy=0.0222, sz=0.0014, corner_r=0.0024, top_chamfer=0.0001, bot_chamfer=0.0001, segs=8
    )
    plate.location = (-0.0240, 0.0, TOP_Z - 0.0048)
    plate.data.materials.append(mats["switch_plate"])

    # 4 recessed matte silicone feet
    foot_coords = [
        (-BODY_W / 2 + 0.014, -BODY_D / 2 + 0.010),
        (BODY_W / 2 - 0.014, -BODY_D / 2 + 0.010),
        (-BODY_W / 2 + 0.014, BODY_D / 2 - 0.010),
        (BODY_W / 2 - 0.014, BODY_D / 2 - 0.010),
    ]
    for i, (fx, fy) in enumerate(foot_coords):
        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.0055, depth=FOOT_H + 0.0008, location=(fx, fy, (FOOT_H + 0.0008) / 2))
        foot = bpy.context.active_object
        foot.name = f"K3_Foot_{i}"
        foot.data.materials.append(mats["obsidian"])

    # Minimalist machined alignment dots etched cleanly above the 3 keys (1 dot, 2 dots, 3 dots)
    for k_idx, kx in enumerate(KEY_X):
        n_dots = k_idx + 1
        spacing = 0.0018
        for d in range(n_dots):
            dx = kx + (d - (n_dots - 1) / 2.0) * spacing
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=20, radius=0.00048, depth=0.00018, location=(dx, 0.0165, TOP_Z + 0.00004)
            )
            dot = bpy.context.active_object
            dot.name = f"K3_Dot_{k_idx}_{d}"
            dot.data.materials.append(mats["etch"])

    # Subtle CNC micro-engraved wordmark "K3 DIAL" on the lower front top-deck bezel (right of keys)
    font_curve = bpy.data.curves.new(name="K3_BadgeCurve", type="FONT")
    font_curve.body = "K3 DIAL"
    font_curve.size = 0.0026
    font_curve.space_character = 1.32
    font_curve.extrude = 0.00008
    font_curve.align_x = "CENTER"
    font_curve.align_y = "CENTER"
    try:
        font_curve.font = bpy.data.fonts.load("/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf")
    except Exception:
        pass
    badge = bpy.data.objects.new("K3_DeckBadge", font_curve)
    badge.location = (-0.0240, -0.0178, TOP_Z + 0.00002)
    badge.data.materials.append(mats["etch"])
    bpy.context.collection.objects.link(badge)

    return chassis


def create_sculpted_keycap_mesh(name, base_w=0.0182, top_w=0.0136, height=0.0076, dish_depth=0.00085):
    """
    True sculpted spherical-dish PBT mechanical keycap (DSA/industrial profile).
    Smooth rounded corners, tapered walls, subtle ergonomic concave dish on top!
    """
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()

    nx = 18
    ny = 18
    nz = 8

    # Build grid on top surface + skirt walls smoothly via parametric superellipse profile
    def superellipse_pt(u, v, half_size, p=4.5):
        # Map square [-1,1]^2 smoothly onto superellipse perimeter/interior
        if abs(u) < 1e-6 and abs(v) < 1e-6:
            return 0.0, 0.0
        r_inf = max(abs(u), abs(v))
        r_p = (abs(u) ** p + abs(v) ** p) ** (1.0 / p)
        scale = r_inf / r_p if r_p > 1e-8 else 1.0
        return u * scale * half_size, v * scale * half_size

    # Create vertical wall rings from z=0 to z=height
    perim_samples = 64
    rings = []
    z_levels = [
        (0.0000, base_w * 0.500, 4.8),
        (0.0005, base_w * 0.495, 4.8),
        (0.0025, lerp(base_w, top_w, 0.28) * 0.5, 4.4),
        (0.0052, lerp(base_w, top_w, 0.68) * 0.5, 4.0),
        (0.0067, lerp(base_w, top_w, 0.90) * 0.5, 3.6),
        (0.0073, top_w * 0.515, 3.3),
        (0.0076, top_w * 0.485, 3.2),
    ]

    for z, hs, p in z_levels:
        ring = []
        for i in range(perim_samples):
            ang = (i / perim_samples) * 2.0 * math.pi
            ca, sa = math.cos(ang), math.sin(ang)
            # Superellipse perimeter
            denom = (abs(ca) ** p + abs(sa) ** p) ** (1.0 / p)
            px = (ca / denom) * hs
            py = (sa / denom) * hs
            # Slight lip rounding on top ring
            z_mod = z
            if z >= 0.0075:
                r2 = (px * px + py * py) / ((top_w * 0.5) ** 2)
                z_mod -= dish_depth * max(0.0, 1.0 - r2) * 0.22
            ring.append(bm.verts.new((px, py, z_mod)))
        rings.append(ring)

    for r_i in range(len(rings) - 1):
        r0, r1 = rings[r_i], rings[r_i + 1]
        for i in range(perim_samples):
            ni = (i + 1) % perim_samples
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

    # Smooth spherical concave dish cap (6 concentric inner rings down to center)
    inner_rings = [rings[-1]]
    dish_steps = 6
    for s in range(1, dish_steps):
        frac = 1.0 - s / dish_steps
        hs = top_w * 0.485 * frac
        p = lerp(2.0, 3.2, frac)
        ring = []
        for i in range(perim_samples):
            ang = (i / perim_samples) * 2.0 * math.pi
            ca, sa = math.cos(ang), math.sin(ang)
            denom = (abs(ca) ** p + abs(sa) ** p) ** (1.0 / p)
            px = (ca / denom) * hs
            py = (sa / denom) * hs
            r2 = (px * px + py * py) / ((top_w * 0.485) ** 2)
            pz = height - dish_depth * (1.0 - min(1.0, r2))
            ring.append(bm.verts.new((px, py, pz)))
        inner_rings.append(ring)

    for r_i in range(len(inner_rings) - 1):
        r0, r1 = inner_rings[r_i], inner_rings[r_i + 1]
        for i in range(perim_samples):
            ni = (i + 1) % perim_samples
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

    # Center vertex of dish
    center_v = bm.verts.new((0.0, 0.0, height - dish_depth))
    last_r = inner_rings[-1]
    for i in range(perim_samples):
        ni = (i + 1) % perim_samples
        bm.faces.new((last_r[i], last_r[ni], center_v))

    # Bottom cap
    bm.faces.new(list(reversed(rings[0])))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def build_keys(mats):
    key_roots = []
    legends = ["01", "02", "03"]
    key_rest_z = TOP_Z - 0.0012  # Keycap base slightly recessed inside CNC switch well

    for idx, kx in enumerate(KEY_X):
        # Static switch housing + warm amber LED diffuser underneath
        sw_base = create_rounded_box_mesh(
            f"SwitchHousing_{idx}", sx=0.0142, sy=0.0142, sz=0.0042, corner_r=0.0012, top_chamfer=0.0003, bot_chamfer=0.0002, segs=6
        )
        sw_base.location = (kx, KEY_Y, TOP_Z - 0.0046)
        sw_base.data.materials.append(mats[f"key_led_{idx}"])

        # Animatable key root empty
        root = bpy.data.objects.new(f"KeyRoot_{idx}", None)
        root.location = (kx, KEY_Y, key_rest_z)
        bpy.context.collection.objects.link(root)

        # Tactile mechanical stem beneath keycap (visible in macro close-ups during travel!)
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, -0.0018))
        stem = bpy.context.active_object
        stem.name = f"KeyStem_{idx}"
        stem.scale = (0.0068, 0.0068, 0.0038)
        bpy.ops.object.transform_apply(scale=True)
        stem.data.materials.append(mats["brass"])
        stem.parent = root

        # Sculpted PBT keycap
        cap = create_sculpted_keycap_mesh(f"Keycap_{idx}")
        cap.data.materials.append(mats["pbt_key"])
        cap.parent = root

        # Crisp minimalist top legend ("01", "02", "03") sitting flush inside concave dish
        fc = bpy.data.curves.new(name=f"KeyLegendCurve_{idx}", type="FONT")
        fc.body = legends[idx]
        fc.size = 0.0036
        fc.space_character = 1.12
        fc.extrude = 0.00009
        fc.align_x = "CENTER"
        fc.align_y = "CENTER"
        try:
            fc.font = bpy.data.fonts.load("/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf")
        except Exception:
            pass
        leg = bpy.data.objects.new(f"KeyLegend_{idx}", fc)
        leg.location = (0.0, 0.0, 0.0076 - 0.00083)
        leg.data.materials.append(mats["legend"])
        leg.parent = root
        bpy.context.collection.objects.link(leg)

        # Hairline horizontal front accent bar on keycap front-top corner
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, -0.0042, 0.0076 - 0.00052))
        bar = bpy.context.active_object
        bar.name = f"KeyAccent_{idx}"
        bar.scale = (0.0038, 0.00045, 0.00012)
        bpy.ops.object.transform_apply(scale=True)
        bar.data.materials.append(mats["legend"])
        bar.parent = root

        key_roots.append(root)

    return key_roots


def build_knurled_brass_dial(mats):
    """
    True 3D diamond-knurled solid brass rotary encoder!
    Every diamond pyramid on the grip cylinder is genuine 3D geometry so studio light glints physically.
    """
    dial_root = bpy.data.objects.new("DialRoot", None)
    dial_root.location = (DIAL_X, DIAL_Y, DIAL_BASE_Z)
    bpy.context.collection.objects.link(dial_root)

    # Static glowing hairline amber LED halo ring inside the recessed circular dial well
    bpy.ops.mesh.primitive_torus_add(
        major_segments=96,
        minor_segments=16,
        major_radius=DIAL_RADIUS + 0.0009,
        minor_radius=0.00042,
        location=(DIAL_X, DIAL_Y, TOP_Z - 0.0019),
    )
    halo = bpy.context.active_object
    halo.name = "Dial_AmberHalo"
    halo.data.materials.append(mats["dial_led"])

    # Main 3D diamond-knurled brass cylinder
    mesh = bpy.data.meshes.new("Brass_Dial_Mesh")
    bm = bmesh.new()

    n_theta = 192       # High angular resolution for razor-sharp diamond knurling!
    knurl_freq = 48     # 48 crisp diamonds around circumference
    knurl_amp = 0.00046 # 0.46 mm real 3D tooth depth
    r_base = DIAL_RADIUS - knurl_amp * 0.5
    h_tot = DIAL_HEIGHT

    # Vertical profile stations (z, base_radius_offset, knurl_weight)
    z_profile = [
        (0.0000, -0.0012, 0.0),  # bottom recessed skirt
        (0.0018, -0.0012, 0.0),
        (0.0024, -0.0003, 0.0),  # lower smooth brass collar chamfer
        (0.0032, 0.0000, 0.0),
    ]
    # 24 dense vertical rings across the diamond-knurled grip band (z = 0.0036 .. 0.0124)
    k_rings = 24
    z_k0, z_k1 = 0.0035, 0.0124
    for j in range(k_rings + 1):
        u = j / k_rings
        z = lerp(z_k0, z_k1, u)
        # Smooth ramp in/out at very top and bottom of knurl band
        edge_fade = min(1.0, u / 0.08, (1.0 - u) / 0.08)
        z_profile.append((z, 0.0, edge_fade))

    # Top machined chamfer & rim lip
    z_profile.extend(
        [
            (0.0129, 0.0000, 0.0),
            (0.0138, -0.0009, 0.0),
            (0.0145, -0.0016, 0.0),  # outer edge of brushed top face
        ]
    )

    rings = []
    for z, r_off, kw in z_profile:
        ring = []
        # Helical phase proportional to z for crisp 45-deg diamond intersections
        z_phase = ((z - z_k0) / (z_k1 - z_k0)) * 5.0 * 2.0 * math.pi
        for i in range(n_theta):
            theta = (i / n_theta) * 2.0 * math.pi
            if kw > 0.0:
                # True crisscross diamond pyramid knurling (triangle wave product -> crisp ridges!)
                h1 = abs(((theta * knurl_freq + z_phase) / math.pi) % 2.0 - 1.0)
                h2 = abs(((theta * knurl_freq - z_phase) / math.pi) % 2.0 - 1.0)
                # Sharp diamond pyramid height
                tooth = min(h1, h2)
                dr = (tooth - 0.5) * 2.0 * knurl_amp * kw
            else:
                dr = 0.0
            rad = r_base + r_off + dr
            ring.append(bm.verts.new((math.cos(theta) * rad, math.sin(theta) * rad, z)))
        rings.append(ring)

    # Connect side faces (material index 0 = machined brass)
    for r_i in range(len(rings) - 1):
        r0, r1 = rings[r_i], rings[r_i + 1]
        is_knurl = (z_profile[r_i][2] > 0.05 or z_profile[r_i + 1][2] > 0.05)
        for i in range(n_theta):
            ni = (i + 1) % n_theta
            f = bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
            f.material_index = 0
            # Keep knurled diamond facets flat-shaded for sparkling razor-sharp metallic glint!
            f.smooth = not is_knurl

    # Cap bottom
    fb = bm.faces.new(list(reversed(rings[0])))
    fb.material_index = 0

    # Concentric slightly-dished lathe-turned top face (material index 1 = brushed brass top)
    top_outer = rings[-1]
    top_r = r_base - 0.0016
    top_rings = [top_outer]
    for s in range(1, 7):
        frac = 1.0 - s / 7.0
        rad = top_r * frac
        # Subtle 0.45 mm machined dish in top face
        z = h_tot - 0.00045 * (1.0 - frac * frac)
        r_v = [bm.verts.new((math.cos(i / n_theta * 2 * math.pi) * rad, math.sin(i / n_theta * 2 * math.pi) * rad, z)) for i in range(n_theta)]
        top_rings.append(r_v)

    for r_i in range(len(top_rings) - 1):
        r0, r1 = top_rings[r_i], top_rings[r_i + 1]
        for i in range(n_theta):
            ni = (i + 1) % n_theta
            f = bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
            f.material_index = 1
            f.smooth = True

    c_top = bm.verts.new((0.0, 0.0, h_tot - 0.00045))
    last_t = top_rings[-1]
    for i in range(n_theta):
        ni = (i + 1) % n_theta
        f = bm.faces.new((last_t[i], last_t[ni], c_top))
        f.material_index = 1
        f.smooth = True

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    dial_obj = bpy.data.objects.new("K3_BrassDial", mesh)
    dial_obj.data.materials.append(mats["brass"])
    dial_obj.data.materials.append(mats["brass_top"])
    dial_obj.parent = dial_root
    bpy.context.collection.objects.link(dial_obj)

    # Flush CNC-milled matte-obsidian index groove inlaid into the concentric brass top dish
    marker = create_rounded_box_mesh(
        "Dial_IndexMarker", sx=0.00125, sy=0.0044, sz=0.00024, corner_r=0.00055, top_chamfer=0.00008, bot_chamfer=0.00004, segs=8
    )
    marker.location = (0.0, 0.0093, h_tot - 0.00044)
    marker.data.materials.append(mats["obsidian"])
    marker.parent = dial_root

    return dial_root


def build_usbc_and_cable(mats):
    """
    Precision recessed USB-C receptacle (stainless collar + dark polymer tongue + gold contact pins)
    plus an animated minimalist machined USB-C connector plug and matte cable!
    """
    # 1. Receptacle internal stainless collar (hollow shell via outer - inner)
    outer_col = create_stadium_prism("USBC_Collar", width=0.0086, height=0.0029, depth=0.0075, segs=14)
    outer_col.location = (USBC_X, USBC_Y - 0.0040, USBC_Z)
    inner_cut = create_stadium_prism("USBC_CollarHole", width=0.0078, height=0.0021, depth=0.0090, segs=14)
    inner_cut.location = (USBC_X, USBC_Y - 0.0036, USBC_Z)
    apply_boolean(outer_col, inner_cut, "DIFFERENCE")
    outer_col.data.materials.clear()
    outer_col.data.materials.append(mats["steel"])
    for p in outer_col.data.polygons:
        p.material_index = 0

    # Back wall dark interior cavity behind port
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(USBC_X, USBC_Y - 0.0078, USBC_Z))
    cavity = bpy.context.active_object
    cavity.name = "USBC_CavityBack"
    cavity.scale = (0.0092, 0.0008, 0.0034)
    bpy.ops.object.transform_apply(scale=True)
    cavity.data.materials.append(mats["obsidian"])

    # Center polymer tongue
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(USBC_X, USBC_Y - 0.0042, USBC_Z))
    tongue = bpy.context.active_object
    tongue.name = "USBC_Tongue"
    tongue.scale = (0.0066, 0.0060, 0.00065)
    bpy.ops.object.transform_apply(scale=True)
    tongue.data.materials.append(mats["obsidian"])

    # 8 Tiny metallic gold contact pins on top & bottom of tongue
    for i in range(8):
        px = USBC_X + lerp(-0.0024, 0.0024, i / 7.0)
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(px, USBC_Y - 0.0034, USBC_Z + 0.00036))
        pin = bpy.context.active_object
        pin.name = f"USBC_Pin_{i}"
        pin.scale = (0.00032, 0.0042, 0.00010)
        bpy.ops.object.transform_apply(scale=True)
        pin.data.materials.append(mats["gold"])

    # 2. Animated USB-C Plug + Braided Matte Cable
    plug_root = bpy.data.objects.new("USBC_PlugRoot", None)
    # Rest seated position: plug shoulder flush against +Y rear wall
    plug_root.location = (USBC_X, USBC_Y, USBC_Z)
    bpy.context.collection.objects.link(plug_root)

    # Metallic Type-C connector tongue (protrudes -Y into port)
    tip = create_stadium_prism("USBC_PlugTip", width=0.0081, height=0.0024, depth=0.0068, segs=14)
    tip.location = (0.0, -0.0030, 0.0)
    tip.data.materials.append(mats["steel"])
    tip.parent = plug_root

    # Machined anodized aluminum plug housing
    housing = create_stadium_prism("USBC_PlugHousing", width=0.0114, height=0.0062, depth=0.0195, segs=16)
    housing.location = (0.0, 0.0098, 0.0)
    housing.data.materials.append(mats["aluminum"])
    housing.parent = plug_root

    # Subtle brass collar accent ring on the USB-C plug housing (cohesive industrial detail!)
    brass_ring = create_stadium_prism("USBC_PlugBrassRing", width=0.0116, height=0.0064, depth=0.0014, segs=16)
    brass_ring.location = (0.0, 0.0022, 0.0)
    brass_ring.data.materials.append(mats["brass"])
    brass_ring.parent = plug_root

    # Strain relief sleeve
    strain = create_stadium_prism("USBC_StrainRelief", width=0.0068, height=0.0046, depth=0.0075, segs=14)
    strain.location = (0.0, 0.0225, 0.0)
    strain.data.materials.append(mats["obsidian"])
    strain.parent = plug_root

    # Curved matte braided cable sweeping back along +Y and resting smoothly on the studio stage
    curve_data = bpy.data.curves.new("USBC_CableCurve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = 0.0021
    curve_data.bevel_resolution = 8
    spline = curve_data.splines.new("BEZIER")
    pts = [
        (0.0, 0.025, 0.0),
        (0.0, 0.065, -0.002),
        (-0.015, 0.140, -USBC_Z + 0.0022),
        (-0.045, 0.280, -USBC_Z + 0.0022),
    ]
    spline.bezier_points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        bp = spline.bezier_points[i]
        bp.co = p
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
    cable = bpy.data.objects.new("USBC_Cable", curve_data)
    cable.data.materials.append(mats["obsidian"])
    cable.parent = plug_root
    bpy.context.collection.objects.link(cable)

    return plug_root


# ---------------------------------------------------------------------------
# Studio Stage & Sculpted Commercial Lighting
# ---------------------------------------------------------------------------
def build_studio_stage_and_lights(mats):
    # Large matte-gloss dark slate studio floor plane (no horizon seam!)
    bpy.ops.mesh.primitive_plane_add(size=2.4, location=(0.0, 0.0, 0.0))
    floor = bpy.context.active_object
    floor.name = "Studio_Floor"
    floor.data.materials.append(mats["studio_floor"])

    # Pitch-dark studio environment with ultra-subtle ambient fill so deep shadows stay rich
    world = bpy.data.worlds.new("StudioWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.008, 0.010, 0.014, 1.0)
    bg.inputs["Strength"].default_value = 0.08

    def add_area(name, loc, rot_deg, energy, color, size_x, size_y, spread_deg=65):
        ld = bpy.data.lights.new(name=name, type="AREA")
        ld.shape = "RECTANGLE"
        ld.size = size_x
        ld.size_y = size_y
        ld.energy = energy
        ld.color = color
        if hasattr(ld, "spread"):
            ld.spread = math.radians(spread_deg)
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        lo.rotation_euler = tuple(math.radians(a) for a in rot_deg)
        bpy.context.collection.objects.link(lo)
        return lo

    # Physically accurate moody studio softboxes (calibrated for rich gunmetal + sparkling brass, zero white clipping!)
    # 1. Overhead Sweeping Studio Softbox Strip (tilted slightly so it paints a gradient highlight across brass & chamfers)
    strip = add_area(
        "Light_OverheadStrip",
        loc=(0.0, 0.05, 0.24),
        rot_deg=(18.0, 0.0, 0.0),
        energy=0.22,
        color=(0.94, 0.96, 1.0),
        size_x=0.34,
        size_y=0.020,
        spread_deg=44,
    )

    # 2. Cool-White Sculpting Key Softbox (front-left high)
    key_light = add_area(
        "Light_KeySoftbox",
        loc=(-0.26, -0.24, 0.25),
        rot_deg=(46.0, 0.0, -45.0),
        energy=0.36,
        color=(0.88, 0.93, 1.0),
        size_x=0.18,
        size_y=0.10,
        spread_deg=55,
    )

    # 3. Warm Brass Accent Rim Light (right-rear, makes diamond-knurled brass gleam gold!)
    brass_rim = add_area(
        "Light_BrassRim",
        loc=(0.25, 0.14, 0.14),
        rot_deg=(64.0, 0.0, 122.0),
        energy=0.38,
        color=(1.0, 0.80, 0.50),
        size_x=0.14,
        size_y=0.045,
        spread_deg=52,
    )

    # 4. Crisp Architectural Rear Hairline Rim (separates gunmetal silhouette from obsidian void)
    rear_rim = add_area(
        "Light_RearHairline",
        loc=(-0.03, 0.26, 0.11),
        rot_deg=(70.0, 0.0, 180.0),
        energy=0.26,
        color=(0.80, 0.89, 1.0),
        size_x=0.28,
        size_y=0.022,
        spread_deg=44,
    )

    # 5. Subtle Front Fill Bounce (keeps matte obsidian PBT keycap faces legible)
    front_fill = add_area(
        "Light_FrontFill",
        loc=(0.02, -0.30, 0.09),
        rot_deg=(74.0, 0.0, 0.0),
        energy=0.08,
        color=(0.88, 0.92, 1.0),
        size_x=0.22,
        size_y=0.045,
        spread_deg=78,
    )

    return {
        "strip": strip,
        "key": key_light,
        "brass_rim": brass_rim,
        "rear_rim": rear_rim,
        "front_fill": front_fill,
    }


# ---------------------------------------------------------------------------
# Camera Rig & Per-Frame Physical Choreography
# ---------------------------------------------------------------------------
def build_camera():
    cam_data = bpy.data.cameras.new("StudioCamera")
    cam_data.clip_start = 0.005
    cam_data.clip_end = 10.0
    cam_data.sensor_width = 36.0
    cam_data.dof.use_dof = True
    cam_data.dof.aperture_fstop = 3.2
    cam_data.dof.aperture_blades = 7

    cam_obj = bpy.data.objects.new("StudioCamera", cam_data)
    bpy.context.collection.objects.link(cam_obj)

    target = bpy.data.objects.new("CameraTarget", None)
    bpy.context.collection.objects.link(target)

    # Track-To constraint guarantees smooth, horizon-level architectural framing
    tt = cam_obj.constraints.new(type="TRACK_TO")
    tt.target = target
    tt.track_axis = "TRACK_NEGATIVE_Z"
    tt.up_axis = "UP_Y"

    cam_data.dof.focus_object = target
    bpy.context.scene.camera = cam_obj
    return cam_obj, target


def evaluate_camera_and_lights(frame, cam, target, lights):
    """
    Evaluates exact physically-eased camera position, target, focal length, DOF, and studio lights
    for every frame 1..450 across all 5 studio shots.
    """
    t_sec = (frame - 1) / FPS

    # Default moody-studio calibrated light energies & positions (zero white clipping, rich metallic contrast!)
    e_strip = 0.20
    e_key = 0.34
    e_brass = 0.34
    e_rear = 0.26
    e_fill = 0.08
    strip_y = 0.04
    strip_z = 0.23
    brass_loc = Vector((0.25, 0.14, 0.14))
    brass_rot = (math.radians(64.0), 0.0, math.radians(122.0))

    # Subtle natural micro-float (0.3mm amplitude — feels like a real motorized cinema slider)
    breath = Vector((math.sin(t_sec * 1.1) * 0.0003, math.cos(t_sec * 0.85) * 0.0003, math.sin(t_sec * 0.7) * 0.0002))

    if 1 <= frame <= 78:
        # SHOT 1: Dark Rim-Light Silhouette Reveal (0.0s - 2.6s)
        u = (frame - 1) / 77.0
        eu = ease_in_out_cubic(u)
        e_in = ease_out_cubic(u)

        # Low dramatic telephoto slider moving right-to-left & rising slightly
        # Full K3 Dial silhouette (both keys AND entire knurled brass dial!) gleams in lower-right while title breathes upper-left!
        p0 = Vector((0.185, -0.275, 0.068))
        p1 = Vector((0.095, -0.248, 0.104))
        t0 = Vector((-0.004, 0.006, 0.022))
        t1 = Vector((-0.006, 0.008, 0.024))

        cam.location = lerp_vec(p0, p1, eu) + breath
        target.location = lerp_vec(t0, t1, eu)
        cam.data.lens = lerp(66.0, 62.0, eu)
        cam.data.dof.aperture_fstop = 6.4

        # Overhead light bar sweeps smoothly from rear to front across the aluminum chamfer & brass rim!
        strip_y = lerp(0.18, -0.02, ease_in_out_cubic(clamp01((u - 0.05) / 0.85)))
        strip_z = 0.21
        e_strip = lerp(0.06, 0.34, ease_out_cubic(clamp01(u / 0.45)))
        e_key = lerp(0.02, 0.28, ease_in_out_cubic(clamp01((u - 0.22) / 0.70)))
        e_brass = lerp(0.08, 0.42, ease_out_cubic(clamp01(u / 0.55)))
        e_rear = lerp(0.08, 0.34, ease_out_cubic(clamp01(u / 0.35)))
        e_fill = lerp(0.01, 0.06, e_in)

    elif 79 <= frame <= 186:
        # SHOT 2: Tactile Key Action Macro (2.6s - 6.2s)
        u = (frame - 79) / 107.0
        eu = ease_in_out_cubic(u)

        # Intimate 3/4 macro tracking cleanly across keys 01 -> 02 -> 03 with deep crisp macro focus (f/5.6)
        # Target tracks directly from Key 01 (-0.041) -> Key 03 (-0.007) so EVERY pressing key is tack-sharp!
        p0 = Vector((-0.142, -0.146, 0.098))
        p1 = Vector((-0.072, -0.154, 0.106))
        t0 = Vector((-0.040, 0.006, 0.022))
        t1 = Vector((-0.008, 0.008, 0.022))

        cam.location = lerp_vec(p0, p1, eu) + breath
        target.location = lerp_vec(t0, t1, eu)
        cam.data.lens = lerp(72.0, 68.0, eu)
        cam.data.dof.aperture_fstop = 5.6

        strip_y = 0.04
        e_strip = 0.22
        e_key = 0.38
        e_brass = 0.28
        e_rear = 0.26
        e_fill = 0.09

    elif 187 <= frame <= 288:
        # SHOT 3: Knurled Brass Rotary Encoder Hero Macro (6.2s - 9.6s)
        u = (frame - 187) / 101.0
        eu = ease_in_out_cubic(u)

        # Elevated heroic orbital arc so concentric lathe-turned brass top & flush index groove
        # read crisply from frame 187..288 with ZERO white specular blowout!
        ang0 = math.radians(-48.0)
        ang1 = math.radians(-14.0)
        ang = lerp(ang0, ang1, eu)
        rad = lerp(0.142, 0.130, eu)
        cz = lerp(0.094, 0.104, eu)

        # Center dial slightly right-of-center & lower so upper-left typography sits cleanly
        t_dial = Vector((DIAL_X - 0.017, DIAL_Y + 0.004, TOP_Z + 0.009))
        cam.location = Vector((DIAL_X + math.sin(ang) * rad, DIAL_Y - math.cos(ang) * rad, cz)) + breath
        target.location = t_dial
        cam.data.lens = lerp(82.0, 88.0, eu)
        cam.data.dof.aperture_fstop = 4.5

        # Lower & graze Light_BrassRim horizontally onto the 3D diamond-knurled cylinder wall
        # (completely off the top-face mirror reflection vector so lathe rings NEVER blow out white!)
        brass_loc = Vector((0.27, 0.02, 0.052))
        brass_rot = (math.radians(82.0), 0.0, math.radians(96.0))
        strip_y = lerp(-0.14, -0.08, eu)
        e_strip = 0.045
        e_key = 0.26
        e_brass = 0.44
        e_rear = 0.20
        e_fill = 0.06

    elif 289 <= frame <= 354:
        # SHOT 4: Rear USB-C & Chamfer Profile Sweep (9.6s - 11.8s)
        u = (frame - 289) / 65.0
        eu = ease_in_out_cubic(u)

        # Sleek low-angle rear orbital glide focused tack-sharp on recessed USB-C port, stainless lip & gold pins!
        p0 = Vector((-0.106, 0.158, 0.038))
        p1 = Vector((0.022, 0.168, 0.044))
        t0 = Vector((USBC_X, USBC_Y, USBC_Z + 0.009))
        t1 = Vector((USBC_X + 0.005, USBC_Y, USBC_Z + 0.009))

        cam.location = lerp_vec(p0, p1, eu) + breath
        target.location = lerp_vec(t0, t1, eu)
        cam.data.lens = lerp(66.0, 62.0, eu)
        cam.data.dof.aperture_fstop = 5.0

        # Warm rear key light reveals machined stainless collar & gold pins cleanly!
        strip_y = 0.08
        e_strip = 0.24
        e_key = 0.16
        e_brass = 0.30
        e_rear = 0.46
        e_fill = 0.06

    else:
        # SHOT 5: Hero Three-Quarter Lockup & End Card (11.8s - 15.0s, frames 355..450)
        u = (frame - 355) / 95.0
        eu = ease_out_quart(u)

        # Authoritative slow pull-out to golden-ratio 3/4 product beauty pose
        # Centered cleanly between top K3 DIAL lockup and bottom micro footer (generous obsidian margins above & below!)
        p0 = Vector((-0.140, -0.228, 0.155))
        p1 = Vector((-0.175, -0.295, 0.192))
        t0 = Vector((0.000, 0.014, 0.022))
        t1 = Vector((0.000, 0.016, 0.024))

        cam.location = lerp_vec(p0, p1, eu) + breath * (1.0 - 0.6 * eu)
        target.location = lerp_vec(t0, t1, eu)
        cam.data.lens = lerp(56.0, 50.0, eu)
        cam.data.dof.aperture_fstop = 5.6

        strip_y = lerp(0.07, 0.02, eu)
        e_strip = 0.22
        e_key = 0.36
        e_brass = 0.38
        e_rear = 0.28
        e_fill = 0.09

    lights["strip"].location.y = strip_y
    lights["strip"].location.z = strip_z
    lights["brass_rim"].location = brass_loc
    lights["brass_rim"].rotation_euler = brass_rot
    lights["strip"].data.energy = e_strip
    lights["key"].data.energy = e_key
    lights["brass_rim"].data.energy = e_brass
    lights["rear_rim"].data.energy = e_rear
    lights["front_fill"].data.energy = e_fill


def bake_all_animations(cam, target, lights, key_roots, dial_root, plug_root, mats):
    """Bakes clean per-frame keyframes for exact physical easing & Cycles motion blur support."""
    key_rest_z = TOP_Z - 0.0012
    ev = TIMELINE["events"]

    for frame in range(1, TOTAL_FRAMES + 1):
        t = (frame - 1) / FPS

        # 1. Camera & Lights
        evaluate_camera_and_lights(frame, cam, target, lights)
        cam.keyframe_insert("location", frame=frame)
        cam.data.keyframe_insert("lens", frame=frame)
        cam.data.dof.keyframe_insert("aperture_fstop", frame=frame)
        target.keyframe_insert("location", frame=frame)
        for l_obj in lights.values():
            l_obj.keyframe_insert("location", frame=frame)
            l_obj.keyframe_insert("rotation_euler", frame=frame)
            l_obj.data.keyframe_insert("energy", frame=frame)

        # 2. Tactile Keys + Warm Amber Underglow LED Pulses
        # Power-on sweep after USB-C connects at t = 10.70s!
        usbc_t = ev["usbc_plug_snap"]["time"]
        for k_idx, kroot in enumerate(key_roots):
            disp = 0.0
            glow = 0.20  # Subtle ambient standby glow

            for kp in ev["key_presses"]:
                if kp["key"] == k_idx:
                    dt = t - kp["time"]
                    d = key_press_profile(dt)
                    if d > disp:
                        disp = d
                    # Warm LED flare on press, decaying gracefully
                    if -0.02 <= dt <= 0.45:
                        pulse = math.exp(-max(0.0, dt) * 7.0) * clamp01((dt + 0.02) / 0.03)
                        glow = max(glow, 0.20 + 6.5 * pulse)

            # Power-on sequential wave across keys 1->2->3 when USB-C snaps in!
            wave_t = t - (usbc_t + 0.08 + k_idx * 0.11)
            if 0.0 <= wave_t <= 0.85:
                w_pulse = math.sin(min(1.0, wave_t / 0.25) * math.pi * 0.5) * math.exp(-max(0.0, wave_t - 0.12) * 3.2)
                glow = max(glow, 0.35 + 5.5 * w_pulse)
            elif t > usbc_t + 0.6:
                glow = max(glow, 0.65)  # Warm powered-on ambient glow for final hero beauty shot!

            kroot.location.z = key_rest_z - disp * KEY_TRAVEL
            kroot.keyframe_insert("location", index=2, frame=frame)

            led_bsdf = mats[f"key_led_{k_idx}"].node_tree.nodes["Principled BSDF"]
            led_bsdf.inputs["Emission Strength"].default_value = glow
            led_bsdf.inputs["Emission Strength"].keyframe_insert("default_value", frame=frame)

        # 3. Knurled Brass Rotary Encoder (6 crisp physical detents + axial push-click!)
        dial_deg = 12.0  # Initial resting angle so index marker is clearly visible
        prev_deg = 12.0
        for det in ev["dial_detents"]:
            dt = t - det["time"]
            step_delta = det["deg"] - (prev_deg - 12.0)
            if dt >= 0.0:
                frac = spring_detent(dt / 0.20)
                dial_deg += step_delta * frac
            prev_deg = 12.0 + det["deg"]

        dial_push_t = t - ev["dial_push_click"]["time"]
        push_disp = dial_push_profile(dial_push_t)

        dial_root.rotation_euler = (0.0, 0.0, math.radians(dial_deg))
        dial_root.location.z = DIAL_BASE_Z - push_disp * 0.0017
        dial_root.keyframe_insert("rotation_euler", index=2, frame=frame)
        dial_root.keyframe_insert("location", index=2, frame=frame)

        # Dial base amber halo pulse on each detent + strong bright flash on push-click + USB-C power-on
        dial_glow = 0.45
        for det in ev["dial_detents"]:
            dt = t - det["time"]
            if 0.0 <= dt <= 0.25:
                dial_glow = max(dial_glow, 0.45 + 2.2 * math.exp(-dt * 12.0))
        if -0.01 <= dial_push_t <= 0.65:
            dial_glow = max(dial_glow, 0.45 + 9.0 * math.exp(-max(0.0, dial_push_t) * 5.5))
        if t >= usbc_t + 0.35:
            wt = t - (usbc_t + 0.35)
            dial_glow = max(dial_glow, 1.1 + 5.0 * math.exp(-wt * 3.5))

        d_bsdf = mats["dial_led"].node_tree.nodes["Principled BSDF"]
        d_bsdf.inputs["Emission Strength"].default_value = dial_glow
        d_bsdf.inputs["Emission Strength"].keyframe_insert("default_value", frame=frame)

        # 4. USB-C Plug Physical Insertion (Shot 4: shows empty recessed port first 9.60s-10.05s, then glides in & seats crisply at t=10.70s!)
        # Before Shot 4 (t < 9.45s), hide cable neatly far out of frame so Shots 1-3 are minimalist cordless beauty!
        if t < 9.45:
            plug_y = USBC_Y + 0.60  # Completely out of view
        elif t < 10.05:
            # Hold plug slightly back so viewer clearly admires the recessed stainless USB-C port & gold pins!
            u_pre = clamp01((t - 9.60) / 0.45)
            plug_y = USBC_Y + lerp(0.058, 0.044, ease_out_cubic(u_pre))
        elif t < usbc_t:
            # Decisive physical glide-in & crisp final click-in seat at t=10.70s!
            u = clamp01((t - 10.05) / (usbc_t - 10.05))
            approach = 1.0 - ease_in_out_cubic(u)
            plug_y = USBC_Y + 0.044 * approach
        else:
            # Tiny 0.25mm seated recoil settle after click-in, then locked solidly in place for Hero Shot 5!
            dt = t - usbc_t
            recoil = 0.0003 * math.sin(min(1.0, dt / 0.08) * math.pi) * math.exp(-dt * 20.0)
            plug_y = USBC_Y + recoil

        plug_root.location.y = plug_y
        plug_root.keyframe_insert("location", index=1, frame=frame)


# ---------------------------------------------------------------------------
# Render Settings (Cycles Metal GPU + AgX + Subtle Bloom Glare)
# ---------------------------------------------------------------------------
def configure_render(samples=48):
    s = bpy.context.scene
    s.frame_start = 1
    s.frame_end = TOTAL_FRAMES
    s.render.fps = FPS
    s.render.resolution_x = 1920
    s.render.resolution_y = 1080
    s.render.resolution_percentage = 100
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGB"
    s.render.image_settings.color_depth = "8"
    s.render.image_settings.compression = 15

    # Cycles Metal GPU on Apple M5 Max
    s.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.refresh_devices()
    for d in prefs.devices:
        d.use = (d.type == "METAL")
    s.cycles.device = "GPU"
    s.cycles.samples = samples
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = 0.025
    s.cycles.use_denoising = True
    s.cycles.denoiser = "OPENIMAGEDENOISE"
    s.cycles.denoising_use_gpu = True
    s.cycles.max_bounces = 6
    s.cycles.diffuse_bounces = 2
    s.cycles.glossy_bounces = 4
    s.cycles.transmission_bounces = 4
    s.cycles.transparent_max_bounces = 4
    s.cycles.sample_clamp_indirect = 8.0
    s.render.use_persistent_data = True

    # Subtle physical motion blur (keeps cuts crisp while smoothing key press / dial rotation!)
    s.render.use_motion_blur = True
    s.render.motion_blur_shutter = 0.30

    # AgX Cinema Color Management
    s.view_settings.view_transform = "AgX"
    try:
        s.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        s.view_settings.look = "None"
    s.view_settings.exposure = -0.55


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    mode_preview = "--preview" in argv
    mode_all = "--render-all" in argv
    samples = 48
    if "--samples" in argv:
        samples = int(argv[argv.index("--samples") + 1])

    out_dir = os.path.abspath("render/frames_3d")
    os.makedirs(out_dir, exist_ok=True)
    os.makedirs("render/preview", exist_ok=True)

    # Export canonical timing manifest for audio + typography sync
    with open("timing_manifest.json", "w") as f:
        json.dump(TIMELINE, f, indent=2)

    print("[K3 Dial] Building studio 3D scene...")
    clear_scene()
    mats = build_materials()
    build_chassis(mats)
    key_roots = build_keys(mats)
    dial_root = build_knurled_brass_dial(mats)
    plug_root = build_usbc_and_cable(mats)
    lights = build_studio_stage_and_lights(mats)
    cam, target = build_camera()
    bake_all_animations(cam, target, lights, key_roots, dial_root, plug_root, mats)
    configure_render(samples=samples)

    # Save .blend file for reproducibility & fast re-renders
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath("render/k3_dial_studio.blend"))
    print("[K3 Dial] Saved render/k3_dial_studio.blend")

    s = bpy.context.scene
    if mode_preview:
        # Render key audit frames across the refined shots for instant verification
        preview_frames = [18, 95, 195, 248, 430]
        s.render.use_motion_blur = False
        t0 = time.time()
        for f in preview_frames:
            tf = time.time()
            s.frame_set(f)
            s.render.filepath = os.path.abspath(f"render/preview/frame_{f:04d}.png")
            bpy.ops.render.render(write_still=True)
            print(f"[Preview] frame {f}: {time.time() - tf:.2f}s", flush=True)
        print(f"[K3 Dial] Preview frames rendered in {time.time() - t0:.1f}s")
    elif mode_all or ("--start" in argv):
        start_f = int(argv[argv.index("--start") + 1]) if "--start" in argv else 1
        end_f = int(argv[argv.index("--end") + 1]) if "--end" in argv else TOTAL_FRAMES
        # Disable motion blur on the 1-frame shot-cut boundary frames to avoid inter-shot camera streak!
        cut_frames = {78, 79, 186, 187, 288, 289, 354, 355}
        t0 = time.time()
        for f in range(start_f, end_f + 1):
            s.render.use_motion_blur = (f not in cut_frames)
            s.frame_set(f)
            s.render.filepath = os.path.join(out_dir, f"frame_{f:04d}.png")
            bpy.ops.render.render(write_still=True)
            if f in (start_f, start_f + 1, start_f + 2) or f % 30 == 0 or f == end_f:
                elapsed = time.time() - t0
                done = f - start_f + 1
                eta = (elapsed / done) * (end_f - f)
                print(f"[K3 Dial] Frame {f}/{end_f} ({elapsed:.1f}s elapsed, {elapsed/done:.2f}s/f, ETA {eta:.1f}s)", flush=True)


if __name__ == "__main__":
    main()
