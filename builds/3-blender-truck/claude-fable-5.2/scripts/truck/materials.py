"""Procedural Eevee materials (no image textures -> nothing external to pack)."""
import bpy

M = {}


def _nodes(mat):
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    out.location = (600, 0)
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.location = (300, 0)
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return nt, bsdf


def make(name, base, metallic=0.0, rough=0.5, coat=0.0, coat_rough=0.15,
         noise_scale=0.0, stretch=(1, 1, 1), rough_var=0.0, color_var=0.0,
         bump=0.0, dust=0.0, dust_color=(0.30, 0.27, 0.22), dust_z=None,
         dust_radial=None, emission=None, emission_strength=0.0, alpha=1.0,
         spec=0.5, ior=1.5):
    mat = bpy.data.materials.new(name)
    nt, bsdf = _nodes(mat)
    L = nt.links
    N = nt.nodes
    base4 = (base[0], base[1], base[2], 1.0)
    bsdf.inputs['Base Color'].default_value = base4
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Specular IOR Level'].default_value = spec
    bsdf.inputs['IOR'].default_value = ior
    bsdf.inputs['Coat Weight'].default_value = coat
    bsdf.inputs['Coat Roughness'].default_value = coat_rough
    bsdf.inputs['Alpha'].default_value = alpha
    if emission is not None:
        bsdf.inputs['Emission Color'].default_value = (*emission, 1.0)
        bsdf.inputs['Emission Strength'].default_value = emission_strength

    color_socket = None
    if noise_scale > 0 or dust > 0:
        tc = N.new('ShaderNodeTexCoord')
        tc.location = (-1100, 0)
        mp = N.new('ShaderNodeMapping')
        mp.location = (-900, 0)
        mp.inputs['Scale'].default_value = stretch
        L.new(tc.outputs['Object'], mp.inputs['Vector'])
        noise = N.new('ShaderNodeTexNoise')
        noise.location = (-700, 0)
        noise.inputs['Scale'].default_value = max(noise_scale, 1.0)
        noise.inputs['Detail'].default_value = 6.0
        noise.inputs['Roughness'].default_value = 0.6
        L.new(mp.outputs['Vector'], noise.inputs['Vector'])
        if rough_var > 0:
            mr = N.new('ShaderNodeMapRange')
            mr.location = (-400, -200)
            mr.inputs['To Min'].default_value = max(0.0, rough - rough_var / 2)
            mr.inputs['To Max'].default_value = min(1.0, rough + rough_var / 2)
            L.new(noise.outputs['Fac'], mr.inputs['Value'])
            L.new(mr.outputs['Result'], bsdf.inputs['Roughness'])
        if color_var > 0:
            mix = N.new('ShaderNodeMix')
            mix.data_type = 'RGBA'
            mix.location = (-400, 200)
            lo = tuple(max(0.0, c * (1 - color_var)) for c in base)
            hi = tuple(min(1.0, c * (1 + color_var)) for c in base)
            mix.inputs[6].default_value = (*lo, 1.0)
            mix.inputs[7].default_value = (*hi, 1.0)
            L.new(noise.outputs['Fac'], mix.inputs[0])
            color_socket = mix.outputs[2]
            L.new(color_socket, bsdf.inputs['Base Color'])
        if bump > 0:
            bp = N.new('ShaderNodeBump')
            bp.location = (0, -400)
            bp.inputs['Strength'].default_value = bump
            bp.inputs['Distance'].default_value = 0.002
            L.new(noise.outputs['Fac'], bp.inputs['Height'])
            L.new(bp.outputs['Normal'], bsdf.inputs['Normal'])
        if dust > 0:
            # large soft noise * optional height / radial gradient
            n2 = N.new('ShaderNodeTexNoise')
            n2.location = (-700, 400)
            n2.inputs['Scale'].default_value = 3.5
            n2.inputs['Detail'].default_value = 4.0
            L.new(tc.outputs['Object'], n2.inputs['Vector'])
            fac = N.new('ShaderNodeMath')
            fac.operation = 'MULTIPLY'
            fac.location = (-200, 400)
            fac.inputs[1].default_value = dust
            grad_out = None
            if dust_z is not None or dust_radial is not None:
                sep = N.new('ShaderNodeSeparateXYZ')
                sep.location = (-900, 600)
                L.new(tc.outputs['Object'], sep.inputs['Vector'])
                mr2 = N.new('ShaderNodeMapRange')
                mr2.location = (-500, 600)
                mr2.interpolation_type = 'SMOOTHSTEP'
                if dust_z is not None:
                    mr2.inputs['From Min'].default_value = dust_z[1]
                    mr2.inputs['From Max'].default_value = dust_z[0]
                    L.new(sep.outputs['Z'], mr2.inputs['Value'])
                else:
                    ln = N.new('ShaderNodeVectorMath')
                    ln.operation = 'LENGTH'
                    ln.location = (-700, 700)
                    cz = N.new('ShaderNodeCombineXYZ')
                    cz.location = (-800, 700)
                    L.new(sep.outputs['X'], cz.inputs['X'])
                    L.new(sep.outputs['Z'], cz.inputs['Z'])
                    L.new(cz.outputs['Vector'], ln.inputs['Vector'])
                    mr2.inputs['From Min'].default_value = dust_radial[0]
                    mr2.inputs['From Max'].default_value = dust_radial[1]
                    L.new(ln.outputs['Value'], mr2.inputs['Value'])
                mr2.inputs['To Min'].default_value = 0.15
                mr2.inputs['To Max'].default_value = 1.0
                grad = N.new('ShaderNodeMath')
                grad.operation = 'MULTIPLY'
                grad.location = (-350, 500)
                L.new(n2.outputs['Fac'], grad.inputs[0])
                L.new(mr2.outputs['Result'], grad.inputs[1])
                grad_out = grad.outputs['Value']
            L.new(grad_out or n2.outputs['Fac'], fac.inputs[0])
            dm = N.new('ShaderNodeMix')
            dm.data_type = 'RGBA'
            dm.location = (50, 300)
            if color_socket is not None:
                L.new(color_socket, dm.inputs[6])
            else:
                dm.inputs[6].default_value = base4
            dm.inputs[7].default_value = (*dust_color, 1.0)
            L.new(fac.outputs['Value'], dm.inputs[0])
            L.new(dm.outputs[2], bsdf.inputs['Base Color'])
    # viewport (solid mode) colour
    mat.diffuse_color = (*[min(1.0, c * 1.0) for c in base], alpha if alpha < 1 else 1.0)
    mat.metallic = metallic
    mat.roughness = rough
    if alpha < 1.0:
        mat.surface_render_method = 'BLENDED'
        mat.use_transparency_overlap = False
        mat.use_transparent_shadow = True
    M[name] = mat
    return mat


def build():
    # ---- body ----
    make('PAINT_FOREST_GREEN', (0.030, 0.085, 0.045), metallic=0.25, rough=0.42,
         coat=0.35, coat_rough=0.30, noise_scale=220, rough_var=0.05,
         dust=0.22, dust_z=(0.45, 1.00))
    make('TRIM_MATTE_BLACK', (0.018, 0.018, 0.019), rough=0.72, noise_scale=300,
         rough_var=0.10, dust=0.15, dust_z=(0.40, 0.90))
    make('TRIM_GLOSS_BLACK', (0.010, 0.010, 0.011), rough=0.18, coat=0.5)
    make('BEDLINER', (0.022, 0.022, 0.024), rough=0.85, noise_scale=900, bump=0.6,
         rough_var=0.1)
    make('GLASS', (0.05, 0.08, 0.075), rough=0.03, alpha=0.30, spec=0.9)
    make('LENS_CLEAR', (0.75, 0.80, 0.82), rough=0.04, alpha=0.22, spec=0.9)
    make('LENS_RED', (0.55, 0.01, 0.01), rough=0.08, alpha=0.80, spec=0.8,
         emission=(1.0, 0.02, 0.01), emission_strength=0.6)
    make('EMIT_HEADLIGHT', (1.0, 0.86, 0.66), rough=0.3,
         emission=(1.0, 0.80, 0.55), emission_strength=14.0)
    make('EMIT_DRL', (1.0, 0.90, 0.75), rough=0.3,
         emission=(1.0, 0.86, 0.66), emission_strength=7.0)
    make('EMIT_TAIL', (0.9, 0.02, 0.01), rough=0.3,
         emission=(1.0, 0.03, 0.01), emission_strength=6.0)
    make('EMIT_AMBER', (1.0, 0.45, 0.05), rough=0.3,
         emission=(1.0, 0.40, 0.03), emission_strength=1.5)
    make('REFLECTOR', (0.85, 0.85, 0.87), metallic=1.0, rough=0.12)
    make('MIRROR', (0.9, 0.9, 0.92), metallic=1.0, rough=0.02)
    # ---- metals / hardware ----
    make('BRUSHED_ALU', (0.72, 0.73, 0.74), metallic=1.0, rough=0.34,
         noise_scale=40, stretch=(1, 60, 60), rough_var=0.16, bump=0.08,
         dust=0.10)
    make('BRUSHED_STEEL', (0.50, 0.51, 0.53), metallic=1.0, rough=0.30,
         noise_scale=40, stretch=(60, 1, 60), rough_var=0.14, bump=0.06)
    make('BOLT_ZINC', (0.62, 0.62, 0.60), metallic=1.0, rough=0.38)
    make('CHROME', (0.88, 0.89, 0.90), metallic=1.0, rough=0.07)
    make('FRAME_BLACK', (0.028, 0.029, 0.032), metallic=0.3, rough=0.48,
         noise_scale=160, rough_var=0.14, dust=0.20, dust_color=(0.22, 0.20, 0.17))
    make('CHASSIS_GREY', (0.085, 0.088, 0.092), metallic=0.4, rough=0.5,
         noise_scale=160, rough_var=0.14, dust=0.15)
    make('CAST_ALU', (0.47, 0.48, 0.49), metallic=1.0, rough=0.55,
         noise_scale=500, bump=0.35, rough_var=0.12, dust=0.12)
    make('CAST_IRON', (0.10, 0.10, 0.105), metallic=0.85, rough=0.62,
         noise_scale=600, bump=0.45, rough_var=0.12, dust=0.14)
    make('AXLE_BLACK', (0.040, 0.041, 0.044), metallic=0.5, rough=0.42,
         noise_scale=300, rough_var=0.12, dust=0.16)
    make('SPRING_STEEL', (0.115, 0.118, 0.125), metallic=0.9, rough=0.40,
         noise_scale=90, stretch=(1, 30, 30), rough_var=0.16, dust=0.12)
    make('COIL_GRAPHITE', (0.06, 0.06, 0.065), metallic=0.6, rough=0.38)
    make('SHOCK_GOLD', (0.62, 0.42, 0.06), metallic=0.9, rough=0.32)
    make('SHOCK_BOOT', (0.02, 0.02, 0.02), rough=0.65)
    make('EXHAUST_STEEL', (0.42, 0.40, 0.37), metallic=1.0, rough=0.40,
         noise_scale=25, rough_var=0.20, color_var=0.25, dust=0.12)
    make('HEATSHIELD', (0.80, 0.80, 0.78), metallic=1.0, rough=0.28,
         noise_scale=260, bump=0.9, rough_var=0.10)
    make('TANK_PLASTIC', (0.045, 0.047, 0.050), rough=0.55, noise_scale=400,
         bump=0.25, dust=0.18)
    make('RUBBER_BLACK', (0.015, 0.015, 0.016), rough=0.70)
    make('BRAKE_DISC', (0.46, 0.46, 0.47), metallic=1.0, rough=0.26,
         noise_scale=30, stretch=(40, 1, 40), rough_var=0.12)
    make('CALIPER', (0.34, 0.035, 0.025), metallic=0.3, rough=0.45)
    make('COPPER_LINE', (0.55, 0.36, 0.22), metallic=1.0, rough=0.35)
    # ---- wheels ----
    make('TIRE_RUBBER', (0.020, 0.020, 0.021), rough=0.82, noise_scale=120,
         rough_var=0.12, bump=0.25, dust=0.55, dust_color=(0.20, 0.18, 0.15),
         dust_radial=(0.30, 0.40))
    make('ALLOY_WHEEL', (0.20, 0.205, 0.215), metallic=1.0, rough=0.30,
         noise_scale=200, rough_var=0.06, dust=0.10)
    make('ALLOY_MACHINED', (0.70, 0.71, 0.72), metallic=1.0, rough=0.22)
    # ---- interior ----
    make('INT_DARK', (0.030, 0.030, 0.033), rough=0.70, noise_scale=500, bump=0.2)
    make('INT_FABRIC', (0.075, 0.072, 0.068), rough=0.92, noise_scale=900, bump=0.5)
    make('INT_LEATHER', (0.21, 0.115, 0.055), rough=0.55, noise_scale=500, bump=0.25)
    make('INT_SCREEN', (0.01, 0.012, 0.015), rough=0.08,
         emission=(0.15, 0.45, 0.60), emission_strength=0.5)
    # ---- environment ----
    make('ROAD_ASPHALT', (0.060, 0.060, 0.062), rough=0.88, noise_scale=45,
         rough_var=0.10, color_var=0.22, bump=0.5)
    make('CONCRETE', (0.36, 0.355, 0.34), rough=0.90, noise_scale=6,
         rough_var=0.08, color_var=0.10, bump=0.25)
    make('TRENCH_CONCRETE', (0.30, 0.30, 0.295), rough=0.85, noise_scale=10,
         color_var=0.10, bump=0.2)
    make('PAINT_YELLOW', (0.80, 0.52, 0.02), rough=0.6)
    make('PAINT_WHITE', (0.80, 0.80, 0.78), rough=0.6)
    make('PAINT_RED', (0.55, 0.03, 0.02), rough=0.5)
    make('GALVANISED', (0.55, 0.56, 0.57), metallic=1.0, rough=0.45,
         noise_scale=30, color_var=0.12)
    make('BUILDING', (0.42, 0.44, 0.46), rough=0.8)
    make('EMIT_TRENCH', (1.0, 0.97, 0.90), rough=0.4,
         emission=(1.0, 0.96, 0.88), emission_strength=4.0)
    return M
