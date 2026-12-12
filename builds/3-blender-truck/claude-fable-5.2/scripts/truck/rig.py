"""Rig controls, helper empties, drivers and the baked ride animation."""
import math

import bpy
from bpy_extras import anim_utils
from mathutils import Matrix, Vector

from . import meshkit as K
from . import params as P

WHEELS = ('FL', 'FR', 'RL', 'RR')
WHEEL_POS = {
    'FL': (P.XF, P.HT), 'FR': (P.XF, -P.HT),
    'RL': (P.XR, P.HT), 'RR': (P.XR, -P.HT),
}
KPI = math.atan2(P.LBJ[1] - P.UBJ[1], P.UBJ[2] - P.LBJ[2])   # kingpin inclination

# ride model (see README): 3-DOF sprung body on four spring/damper corners
SIM = dict(ms=2500.0, Iy=5600.0, Ix=1300.0, kf=22e3, kr=20e3,
           c_bump=700.0, c_rebound=3000.0, k_arb=10e3, body_gain=0.5)


def _zero_with_delta(ob):
    """Move the rest offset into delta transforms so loc/rot read 0 at rest."""
    ob.delta_location = ob.location.copy()
    ob.location = (0, 0, 0)


def fcurves_of(idblock):
    ad = idblock.animation_data
    if ad is None or ad.action is None:
        return []
    cb = anim_utils.action_get_channelbag_for_slot(ad.action, ad.action_slot)
    return list(cb.fcurves) if cb else []


def build_controls():
    RIG = K.collection('RIG')
    R = {}
    root = K.empty('CTRL_VEHICLE_ROOT', (0, 0, 0), None, RIG, 1.4, 'ARROWS')
    K.lock_all(root, loc=(False, True, True))
    root['tire_radius'] = P.R_TIRE
    root['wheelbase'] = P.WHEELBASE
    root['half_track'] = P.HT
    root['speed_m_per_s'] = P.SPEED
    root['about'] = 'location X = forward travel (m). Wheel spin is driven from it.'
    R['root'] = root

    body = K.empty('CTRL_BODY', (0, 0, P.BODY_PIVOT_Z), root, RIG, 0.45, 'CUBE')
    _zero_with_delta(body)
    body.show_in_front = True
    K.lock_all(body, loc=(True, True, False), rot=(False, False, True))
    body['about'] = 'loc Z = heave (m), rot X = roll, rot Y = pitch (rad)'
    R['body'] = body

    steer = K.empty('CTRL_STEERING', (P.XF, 0, 1.55), root, RIG, 0.28, 'CIRCLE')
    _zero_with_delta(steer)
    steer.show_in_front = True
    K.lock_all(steer, rot=(True, True, False))
    lim = steer.constraints.new('LIMIT_ROTATION')
    lim.use_limit_z = True
    lim.min_z, lim.max_z = math.radians(-32), math.radians(32)
    lim.owner_space = 'LOCAL'
    steer['about'] = 'rot Z = road wheel steer angle (rad, +left), limited to +/-32 deg'
    R['steer'] = steer

    spin = K.empty('CTRL_WHEEL_SPIN', (0, 0, 2.15), root, RIG, 0.12, 'SPHERE')
    K.lock_all(spin)
    spin['auto_from_travel'] = 1.0
    spin['manual_spin_deg'] = 0.0
    spin['tire_radius'] = P.R_TIRE
    spin.id_properties_ui('auto_from_travel').update(min=0.0, max=1.0,
        description='1 = wheels roll exactly with CTRL_VEHICLE_ROOT travel')
    spin.id_properties_ui('manual_spin_deg').update(
        description='Extra wheel rotation in degrees added to all wheels')
    spin.id_properties_ui('tire_radius').update(min=0.1, max=1.0,
        description='Rolling radius used to convert travel to spin')
    R['spin'] = spin

    for w in WHEELS:
        x, y = WHEEL_POS[w]
        s = 1 if y > 0 else -1
        c = K.empty('CTRL_SUSP_' + w, (x, y + s * 0.42, P.ZW), root, RIG, 0.30,
                    'SINGLE_ARROW')
        _zero_with_delta(c)
        c.show_in_front = True
        K.lock_all(c, loc=(True, True, False))
        c['about'] = ('loc Z = wheel centre height above flat-road ride height (m). '
                      'Net spring deflection = this minus body motion; see RIG_DEFLECT_' + w)
        R['susp_' + w] = c
        ref = K.empty('RIG_BODYREF_' + w, (x, y + s * 0.42, P.ZW), body, RIG, 0.02)
        R['bodyref_' + w] = ref
        dfl = K.empty('RIG_DEFLECT_' + w, (x, y + s * 0.42, 0.0), root, RIG, 0.05, 'CIRCLE')
        _zero_with_delta(dfl)
        K.add_driver(dfl, 'location', 2, 'zc - zb', {
            'zc': ('xf', c, 'LOC_Z', 'WORLD_SPACE'),
            'zb': ('xf', ref, 'LOC_Z', 'WORLD_SPACE')})
        dfl['about'] = 'driven read-out: loc Z = net suspension deflection (m, + = compression)'
        R['deflect_' + w] = dfl

    spin_vars = lambda: {
        'travel': ('xf', root, 'LOC_X', 'WORLD_SPACE'),
        'auto': ('prop', spin, '["auto_from_travel"]'),
        'manual': ('prop', spin, '["manual_spin_deg"]'),
        'radius': ('prop', spin, '["tire_radius"]')}
    R['spin_vars'] = spin_vars
    R['spin_expr'] = 'auto*travel/radius + radians(manual)'

    # ---------------- front knuckles (origin on the lower ball joint) -----
    L2 = (P.LBJ[1] - P.LCA_PIVOT[1]) ** 2 + (P.LBJ[2] - P.LCA_PIVOT[2]) ** 2
    reach0 = P.LBJ[1] - P.LCA_PIVOT[1]
    for w in ('FL', 'FR'):
        s = 1 if w == 'FL' else -1
        piv = K.empty('RIG_LCA_PIVOT_' + w, (P.LCA_PIVOT[0], s * P.LCA_PIVOT[1], P.LCA_PIVOT[2]),
                      body, RIG, 0.02)
        R['lca_pivot_' + w] = piv
        tilt = Matrix.Rotation(s * KPI, 4, 'X')
        kw = Matrix.Translation((P.LBJ[0], s * P.LBJ[1], P.LBJ[2])) @ tilt
        kn = K.empty('RIG_KNUCKLE_' + w, kw, root, RIG, 0.06, 'ARROWS')
        kn.rotation_mode = 'ZYX'
        kn.delta_location = kn.location.copy()
        kn.location = (0, 0, 0)
        kn.delta_rotation_euler = kn.rotation_euler.copy()
        kn.rotation_euler = (0, 0, 0)
        ctrl = R['susp_' + w]
        K.add_driver(kn, 'location', 2, 'z', {'z': ('prop', ctrl, 'location[2]')})
        dz0 = P.LBJ[2] - P.ZW
        K.add_driver(kn, 'location', 1,
                     '(yp - (%.5f)) + (%d)*(sqrt(max(%.6f - (zc + (%.5f) - zp)*(zc + (%.5f) - zp), 0.0001)) - %.5f)'
                     % (s * P.LCA_PIVOT[1], s, L2, dz0, dz0, reach0), {
                         'zc': ('xf', ctrl, 'LOC_Z', 'WORLD_SPACE'),
                         'yp': ('xf', piv, 'LOC_Y', 'WORLD_SPACE'),
                         'zp': ('xf', piv, 'LOC_Z', 'WORLD_SPACE')})
        K.add_driver(kn, 'rotation_euler', 2, 's + (%d)*0.253*s*s' % s,
                     {'s': ('xf', R['steer'], 'ROT_Z', 'LOCAL_SPACE')})
        R['knuckle_' + w] = kn
        x, y = WHEEL_POS[w]
        sp = K.empty('RIG_SPIN_' + w, (x, y, P.ZW), kn, RIG, 0.05, 'CIRCLE')
        sp.rotation_mode = 'XYZ'
        _keep_rest_as_delta(sp)
        K.add_driver(sp, 'rotation_euler', 1, R['spin_expr'], spin_vars())
        R['spin_' + w] = sp

    # ---------------- rear solid axle -------------------------------------
    axle = K.empty('RIG_REAR_AXLE', (P.XR, 0, P.ZW), root, RIG, 0.10, 'ARROWS')
    _zero_with_delta(axle)
    zl = ('prop', R['susp_RL'], 'location[2]')
    zr = ('prop', R['susp_RR'], 'location[2]')
    K.add_driver(axle, 'location', 2, '(zl + zr)/2', {'zl': zl, 'zr': zr})
    K.add_driver(axle, 'rotation_euler', 0, 'asin((zl - zr)/%.4f)' % (2 * P.HT),
                 {'zl': zl, 'zr': zr})
    R['axle'] = axle
    for w in ('RL', 'RR'):
        x, y = WHEEL_POS[w]
        sp = K.empty('RIG_SPIN_' + w, (x, y, P.ZW), axle, RIG, 0.05, 'CIRCLE')
        K.add_driver(sp, 'rotation_euler', 1, R['spin_expr'], spin_vars())
        R['spin_' + w] = sp
    return R


def _keep_rest_as_delta(ob):
    """Move the full rest local transform into delta channels."""
    ob.delta_location = ob.location.copy()
    ob.location = (0, 0, 0)
    ob.delta_rotation_euler = ob.rotation_euler.copy()
    ob.rotation_euler = (0, 0, 0)


# ---------------------------------------------------------------------------
def simulate():
    """Returns {frame: (heave, pitch, roll, [wheel lift x4], [deflection x4])}."""
    S = SIM
    sub = 8
    dt = 1.0 / (P.FPS * sub)
    corners = [(WHEEL_POS[w][0], WHEEL_POS[w][1], S['kf'] if w[0] == 'F' else S['kr'])
               for w in WHEELS]
    f0 = P.F_START - 96
    f1 = P.F_END + 8
    nsteps = (f1 - f0) * sub
    lift = [[P.wheel_centre_lift(P.root_x(f0 + s / sub) + x, y, n=61)
             for s in range(nsteps + 1)] for (x, y, k) in corners]
    z = th = ph = vz = vth = vph = 0.0
    g = S['body_gain']
    out = {}
    for s in range(nsteps):
        F, defl = [], []
        for i, (x, y, k) in enumerate(corners):
            zw = lift[i][s]
            vw = (lift[i][s + 1] - lift[i][s]) / dt
            zb = z - x * th + y * ph
            vb = vz - x * vth + y * vph
            d, dv = zw - zb, vw - vb
            c = S['c_bump'] if dv > 0 else S['c_rebound']
            F.append(k * d + c * dv)
            defl.append(d)
        m_roll = sum(Fi * c[1] for Fi, c in zip(F, corners)) \
            + S['k_arb'] * (defl[0] - defl[1]) * P.HT
        az = sum(F) / S['ms']
        ath = sum(-c[0] * Fi for Fi, c in zip(F, corners)) / S['Iy']
        aph = m_roll / S['Ix']
        vz += az * dt
        vth += ath * dt
        vph += aph * dt
        z += vz * dt
        th += vth * dt
        ph += vph * dt
        if (s + 1) % sub == 0:
            f = f0 + (s + 1) // sub
            hz, pt, rl = z * g, th * g, ph * g
            lifts = [lift[i][s + 1] for i in range(4)]
            dfl = [lifts[i] - (hz - c[0] * pt + c[1] * rl) for i, c in enumerate(corners)]
            out[f] = (hz, pt, rl, lifts, dfl)
    return out


def animate(R):
    """Bake the ride onto the controls as clean per-frame keyframes."""
    sim = simulate()
    root, body = R['root'], R['body']
    fa, fb = P.F_START - 2, P.F_END + 2

    # forward travel: two linear keys + linear extrapolation = constant speed
    for f in (P.F_START, P.F_END):
        root.location.x = P.root_x(f)
        root.keyframe_insert('location', index=0, frame=f)
    for fc in fcurves_of(root):
        fc.extrapolation = 'LINEAR'
        for kp in fc.keyframe_points:
            kp.interpolation = 'LINEAR'
    root.location.x = 0.0

    steer = R['steer']
    for f in (P.F_START, P.F_END):
        steer.rotation_euler.z = 0.0
        steer.keyframe_insert('rotation_euler', index=2, frame=f)

    max_defl = 0.0
    for f in range(fa, fb + 1):
        hz, pt, rl, lifts, dfl = sim[f]
        body.location.z = hz
        body.rotation_euler.x = rl
        body.rotation_euler.y = pt
        body.keyframe_insert('location', index=2, frame=f)
        body.keyframe_insert('rotation_euler', index=0, frame=f)
        body.keyframe_insert('rotation_euler', index=1, frame=f)
        for i, w in enumerate(WHEELS):
            c = R['susp_' + w]
            c.location.z = lifts[i]
            c.keyframe_insert('location', index=2, frame=f)
            if P.F_START <= f <= P.F_END:
                max_defl = max(max_defl, abs(dfl[i]))
    body.location.z = 0.0
    body.rotation_euler = (0, 0, 0)
    for w in WHEELS:
        R['susp_' + w].location.z = 0.0
    R['sim'] = sim
    print('[rig] baked ride: max |suspension deflection| = %.1f mm (limit %.0f mm)'
          % (max_defl * 1000, P.TRAVEL * 1000))
    return sim
