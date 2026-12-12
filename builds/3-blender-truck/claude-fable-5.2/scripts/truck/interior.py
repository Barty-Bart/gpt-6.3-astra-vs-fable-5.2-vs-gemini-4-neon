"""Visible interior: seats, dashboard, steering wheel, console, door cards."""
import math

from mathutils import Matrix, Vector

from . import meshkit as K
from . import params as P
from .materials import M
from .body import side_y


def _seat(mb, x, y, width, floor_z):
    ry = lambda d: Matrix.Rotation(math.radians(d), 3, 'Y')
    top = floor_z + 0.30
    mb.box((x, y, floor_z + 0.095), (0.42, width - 0.06, 0.17), ch=0.02, mat=1)       # base (carries the cushion)
    for s in (1, -1):                                                                 # floor rails
        mb.box((x, y + s * (width / 2 - 0.10), floor_z + 0.004), (0.50, 0.035, 0.024), ch=0.004, mat=1)
    mb.box((x + 0.02, y, top - 0.06), (0.50, width, 0.13), ch=0.035, rot=ry(-7), mat=0)
    mb.box((x - 0.275, y, top + 0.285), (0.12, width - 0.02, 0.62), ch=0.035, rot=ry(-14), mat=0)
    for s in (1, -1):                                                                 # bolsters
        mb.box((x + 0.02, y + s * (width / 2 - 0.035), top - 0.025), (0.46, 0.07, 0.10),
               ch=0.03, rot=ry(-7), mat=2)
        mb.box((x - 0.255, y + s * (width / 2 - 0.04), top + 0.25), (0.10, 0.07, 0.48),
               ch=0.03, rot=ry(-14), mat=2)
    return top


def build(R):
    INT = K.collection('INTERIOR')
    body = R['body']
    fab, dark, lea = M['INT_FABRIC'], M['INT_DARK'], M['INT_LEATHER']

    # ---- front seats ----
    for s, tag in ((1, 'L'), (-1, 'R')):
        mb = K.MB()
        top = _seat(mb, 0.10, s * 0.42, 0.50, 0.66)
        mb.box((-0.335, s * 0.42, top + 0.685), (0.10, 0.26, 0.19), ch=0.035, mat=0)   # head rest
        for yy in (-0.06, 0.06):                                                       # posts into the backrest
            mb.cyl((-0.262, s * 0.42 + yy, top + 0.50), (-0.330, s * 0.42 + yy, top + 0.64), 0.006, n=8, mat=1)
        mb.to_object('INT_SEAT_FRONT_' + tag, INT, [fab, dark, lea], parent=body)

    # ---- rear bench ----
    mb = K.MB()
    ry = lambda d: Matrix.Rotation(math.radians(d), 3, 'Y')
    mb.box((-0.56, 0, 0.865), (0.44, 1.44, 0.13), ch=0.035, rot=ry(-6), mat=0)
    mb.box((-0.815, 0, 1.19), (0.11, 1.44, 0.58), ch=0.035, rot=ry(-8), mat=0)
    for y in (-0.48, 0.0, 0.48):
        mb.box((-0.848, y, 1.555), (0.09, 0.24, 0.16), ch=0.03, mat=0)
        mb.box((-0.56, y, 0.94), (0.40, 0.03, 0.012), ch=0.004, rot=ry(-6), mat=2)
    mb.to_object('INT_SEAT_REAR', INT, [fab, dark, lea], parent=body)

    # ---- dashboard ----
    mb = K.MB()
    dash = [(0.985, 0.90), (0.985, 1.165), (0.66, 1.19), (0.545, 1.14), (0.56, 1.00), (0.70, 0.90)]
    mb.prism(dash, -0.80, 0.80, plane='XZ', mat=0)
    mb.box((0.62, 0.42, 1.21), (0.20, 0.36, 0.05), ch=0.02, mat=0)                 # binnacle
    mb.box((0.548, 0.42, 1.155), (0.012, 0.26, 0.085), ch=0.004, mat=2)            # cluster
    mb.box((0.535, 0.0, 1.13), (0.016, 0.32, 0.17), ch=0.004, mat=2)               # centre screen
    mb.box((0.556, 0.0, 1.10), (0.04, 0.12, 0.07), ch=0.006, mat=3)                # screen mount
    for y in (-0.70, -0.24, 0.24, 0.70):                                           # vents
        mb.box((0.548, y, 1.10), (0.02, 0.11, 0.05), ch=0.004, mat=3)
    mb.box((0.55, -0.42, 1.03), (0.02, 0.36, 0.11), ch=0.01, mat=1)                # glove box
    # centre console on the tunnel
    mb.box2((-0.34, -0.13, 0.80), (0.62, 0.13, 0.97), ch=0.02, mat=0)
    mb.box((0.02, 0.0, 0.985), (0.30, 0.20, 0.035), ch=0.012, mat=1)               # armrest
    mb.cyl((0.36, 0.03, 0.97), (0.36, 0.03, 1.04), 0.011, n=10, mat=3)
    mb.sphere((0.36, 0.03, 1.055), 0.026, mat=3)
    mb.cyl((0.24, -0.05, 0.97), (0.24, -0.05, 0.985), 0.03, n=16, mat=3)           # drive selector
    # rear view mirror
    mb.box((0.36, 0.0, 1.66), (0.02, 0.22, 0.06), ch=0.01, mat=3)
    mb.cyl((0.36, 0, 1.69), (0.34, 0, 1.74), 0.006, n=8, mat=3)
    mb.to_object('INT_DASHBOARD', INT, [dark, lea, M['INT_SCREEN'], M['TRIM_GLOSS_BLACK']],
                 parent=body)

    # ---- door cards ----
    mb = K.MB()
    for s in (1, -1):
        for (x0, x1) in ((-0.03, 0.93), (-0.93, -0.10)):
            y = side_y(0.3, 1.0) - 0.075
            mb.box2((x0, s * (y - 0.03), 0.68), (x1, s * y, 1.215), ch=0.012, mat=0)
            mb.box2((x0 + 0.12, s * (y - 0.075), 0.98), (x1 - 0.12, s * (y - 0.02), 1.03), ch=0.012, mat=1)
    mb.to_object('INT_DOOR_CARDS', INT, [dark, lea], parent=body)

    # ---- steering wheel (rotates with CTRL_STEERING) ----
    hub = Vector((0.445, 0.42, 1.165))
    axis = Vector((-0.90, 0.0, 0.42)).normalized()          # towards the driver
    world = K.orient_y(hub, axis, up=(0, 0, 1))
    mb = K.MB()
    mb.torus((0, 0, 0), (0, 1, 0), 0.185, 0.0155, n=40, m=10, mat=0)
    mb.cyl((0, -0.05, 0), (0, 0.012, 0), 0.055, n=20, mat=1)
    for a in (90, 210, 330):
        d = Vector((math.cos(math.radians(a)), 0, math.sin(math.radians(a))))
        mb.box(d * 0.115 + Vector((0, -0.01, 0)), (0.15, 0.016, 0.034), ch=0.006,
               rot=Matrix.Rotation(-math.radians(a), 3, 'Y'), mat=1)
    sw = mb.to_object('INT_STEERING_WHEEL', INT, [lea, M['TRIM_GLOSS_BLACK']], parent=body,
                      world=world)
    sw.delta_location = sw.location.copy()
    sw.location = (0, 0, 0)
    sw.delta_rotation_euler = sw.rotation_euler.copy()
    sw.rotation_euler = (0, 0, 0)
    K.add_driver(sw, 'rotation_euler', 1, 's*%.2f' % P.STEER_RATIO,
                 {'s': ('xf', R['steer'], 'ROT_Z', 'LOCAL_SPACE')})
    mb = K.MB()
    mb.cyl(hub - axis * 0.05, hub - axis * 0.26, 0.028, n=14)
    mb.box(tuple(hub - axis * 0.12 + Vector((0, 0.07, -0.01))), (0.03, 0.12, 0.016), ch=0.005)
    mb.to_object('INT_STEERING_COLUMN', INT, [dark], parent=body)
