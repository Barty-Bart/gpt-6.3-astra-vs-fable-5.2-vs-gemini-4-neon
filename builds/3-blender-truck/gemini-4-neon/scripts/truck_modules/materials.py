"""Procedural PBR materials for the expedition pickup truck and test track."""

import bpy


def _clear_and_base(name):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (500, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (180, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat, nt, bsdf, out


def _add_noise_bump(nt, bsdf, scale=80.0, detail=6.0, roughness=0.55, strength=0.05, distance=0.002):
    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-680, -240)
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.location = (-440, -240)
    noise.inputs["Scale"].default_value = scale
    noise.inputs["Detail"].default_value = detail
    noise.inputs["Roughness"].default_value = roughness
    bump = nt.nodes.new("ShaderNodeBump")
    bump.location = (-140, -240)
    bump.inputs["Strength"].default_value = strength
    bump.inputs["Distance"].default_value = distance
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return tc, noise, bump


def create_all_materials():
    """Create and return a dictionary of all named PBR materials."""
    mats = {}

    # 1. Satin Forest-Green Body Paint (restrained metallic flake satin clearcoat)
    mat, nt, bsdf, _ = _clear_and_base("MAT_BODY_PAINT")
    bsdf.inputs["Base Color"].default_value = (0.018, 0.062, 0.030, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.28
    bsdf.inputs["Roughness"].default_value = 0.33
    bsdf.inputs["Specular IOR Level"].default_value = 0.55
    bsdf.inputs["Coat Weight"].default_value = 0.38
    bsdf.inputs["Coat Roughness"].default_value = 0.26
    _add_noise_bump(nt, bsdf, scale=420.0, detail=4.0, roughness=0.5, strength=0.012, distance=0.0004)
    mats["BODY_PAINT"] = mat

    # 2. Dark Matte Trim (fender flares, grille, mirrors, bumpers, rock sliders)
    mat, nt, bsdf, _ = _clear_and_base("MAT_TRIM_DARK")
    bsdf.inputs["Base Color"].default_value = (0.026, 0.028, 0.030, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.08
    bsdf.inputs["Roughness"].default_value = 0.62
    _add_noise_bump(nt, bsdf, scale=260.0, detail=5.0, roughness=0.6, strength=0.04, distance=0.001)
    mats["TRIM_DARK"] = mat

    # 3. Textured Spray-On Bed Liner
    mat, nt, bsdf, _ = _clear_and_base("MAT_BED_LINER")
    bsdf.inputs["Base Color"].default_value = (0.020, 0.021, 0.022, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.02
    bsdf.inputs["Roughness"].default_value = 0.78
    _add_noise_bump(nt, bsdf, scale=320.0, detail=8.0, roughness=0.72, strength=0.14, distance=0.002)
    mats["BED_LINER"] = mat

    # 4. Black Rubber (bushings, bump stops, CV boots, brake hoses, window seals)
    mat, nt, bsdf, _ = _clear_and_base("MAT_RUBBER_BLACK")
    bsdf.inputs["Base Color"].default_value = (0.018, 0.019, 0.020, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.72
    _add_noise_bump(nt, bsdf, scale=180.0, detail=4.0, roughness=0.5, strength=0.03, distance=0.001)
    mats["RUBBER_BLACK"] = mat

    # 5. Weathered All-Terrain Tire Rubber (restrained dust variation, crisp tread readability)
    mat, nt, bsdf, _ = _clear_and_base("MAT_TIRE_RUBBER")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-780, 100)
    noise_c = nt.nodes.new("ShaderNodeTexNoise")
    noise_c.location = (-520, 140)
    noise_c.inputs["Scale"].default_value = 18.0
    noise_c.inputs["Detail"].default_value = 6.0
    noise_c.inputs["Roughness"].default_value = 0.65
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.location = (-260, 140)
    ramp.color_ramp.elements[0].position = 0.35
    ramp.color_ramp.elements[0].color = (0.024, 0.025, 0.026, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (0.056, 0.052, 0.046, 1.0)
    nt.links.new(tc.outputs["Object"], noise_c.inputs["Vector"])
    nt.links.new(noise_c.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.74
    _add_noise_bump(nt, bsdf, scale=220.0, detail=6.0, roughness=0.6, strength=0.06, distance=0.0012)
    mats["TIRE_RUBBER"] = mat

    # 6. Chassis Boxed Steel (powder-coated dark charcoal-slate steel, readable underbody contrast)
    mat, nt, bsdf, _ = _clear_and_base("MAT_CHASSIS_STEEL")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-760, 120)
    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.location = (-500, 120)
    n1.inputs["Scale"].default_value = 10.0
    n1.inputs["Detail"].default_value = 5.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.location = (-240, 120)
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.045, 0.048, 0.054, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (0.082, 0.084, 0.088, 1.0)
    nt.links.new(tc.outputs["Object"], n1.inputs["Vector"])
    nt.links.new(n1.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = 0.58
    bsdf.inputs["Roughness"].default_value = 0.42
    _add_noise_bump(nt, bsdf, scale=90.0, detail=5.0, roughness=0.55, strength=0.035, distance=0.001)
    mats["CHASSIS_STEEL"] = mat

    # 7. Solid Axle & Differential Cast Iron (distinct charcoal-gunmetal iron)
    mat, nt, bsdf, _ = _clear_and_base("MAT_CAST_IRON")
    bsdf.inputs["Base Color"].default_value = (0.085, 0.088, 0.095, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.72
    bsdf.inputs["Roughness"].default_value = 0.46
    _add_noise_bump(nt, bsdf, scale=140.0, detail=7.0, roughness=0.65, strength=0.07, distance=0.0015)
    mats["CAST_IRON"] = mat

    # 8. Cast Aluminum Drivetrain (engine oil pan, trans, transfer case, knuckles)
    mat, nt, bsdf, _ = _clear_and_base("MAT_CAST_ALUMINUM")
    bsdf.inputs["Base Color"].default_value = (0.46, 0.48, 0.50, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.88
    bsdf.inputs["Roughness"].default_value = 0.36
    _add_noise_bump(nt, bsdf, scale=180.0, detail=7.0, roughness=0.6, strength=0.055, distance=0.0012)
    mats["CAST_ALUMINUM"] = mat

    # 9. Brushed Aluminum (skid plates, accents, wheel lips, shock collars)
    mat, nt, bsdf, _ = _clear_and_base("MAT_BRUSHED_ALUMINUM")
    bsdf.inputs["Base Color"].default_value = (0.68, 0.70, 0.72, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.94
    bsdf.inputs["Roughness"].default_value = 0.26
    _add_noise_bump(nt, bsdf, scale=120.0, detail=4.0, roughness=0.45, strength=0.025, distance=0.0008)
    mats["BRUSHED_ALUMINUM"] = mat

    # 10. Embossed Metallic Heat Shield (bright stamped aluminum)
    mat, nt, bsdf, _ = _clear_and_base("MAT_HEAT_SHIELD")
    bsdf.inputs["Base Color"].default_value = (0.74, 0.75, 0.74, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.96
    bsdf.inputs["Roughness"].default_value = 0.24
    _add_noise_bump(nt, bsdf, scale=85.0, detail=3.0, roughness=0.3, strength=0.10, distance=0.002)
    mats["HEAT_SHIELD"] = mat

    # 11. Exhaust Stainless Steel (subtle warm heat tint)
    mat, nt, bsdf, _ = _clear_and_base("MAT_EXHAUST_STEEL")
    bsdf.inputs["Base Color"].default_value = (0.50, 0.45, 0.39, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.90
    bsdf.inputs["Roughness"].default_value = 0.32
    _add_noise_bump(nt, bsdf, scale=65.0, detail=5.0, roughness=0.5, strength=0.03, distance=0.001)
    mats["EXHAUST_STEEL"] = mat

    # 12. Zinc-Plated Hardware (bolts, nuts, U-bolts, spring clamps, shackles)
    mat, nt, bsdf, _ = _clear_and_base("MAT_HARDWARE_ZINC")
    bsdf.inputs["Base Color"].default_value = (0.66, 0.65, 0.58, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.95
    bsdf.inputs["Roughness"].default_value = 0.22
    mats["HARDWARE_ZINC"] = mat

    # 13. Polished Chrome (shock absorber piston rods, driveshaft splines, mirror face)
    mat, nt, bsdf, _ = _clear_and_base("MAT_CHROME")
    bsdf.inputs["Base Color"].default_value = (0.90, 0.92, 0.94, 1.0)
    bsdf.inputs["Metallic"].default_value = 1.0
    bsdf.inputs["Roughness"].default_value = 0.05
    mats["CHROME"] = mat

    # 14. Leaf Spring Tempered Steel (gunmetal slate so individual blades read sharply)
    mat, nt, bsdf, _ = _clear_and_base("MAT_LEAF_SPRING")
    bsdf.inputs["Base Color"].default_value = (0.16, 0.18, 0.21, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.80
    bsdf.inputs["Roughness"].default_value = 0.34
    _add_noise_bump(nt, bsdf, scale=110.0, detail=4.0, roughness=0.5, strength=0.03, distance=0.001)
    mats["LEAF_SPRING"] = mat

    # 15. Shock Absorber Body (anodized steel-blue/slate expedition damper body)
    mat, nt, bsdf, _ = _clear_and_base("MAT_SHOCK_BODY")
    bsdf.inputs["Base Color"].default_value = (0.11, 0.19, 0.25, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.82
    bsdf.inputs["Roughness"].default_value = 0.28
    mats["SHOCK_BODY"] = mat

    # 16. Front Coil Spring (anodized expedition bronze-gunmetal)
    mat, nt, bsdf, _ = _clear_and_base("MAT_COIL_SPRING")
    bsdf.inputs["Base Color"].default_value = (0.34, 0.24, 0.12, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.65
    bsdf.inputs["Roughness"].default_value = 0.30
    mats["COIL_SPRING"] = mat

    # 17. Brake Rotor Disc (machined bright steel)
    mat, nt, bsdf, _ = _clear_and_base("MAT_BRAKE_DISC")
    bsdf.inputs["Base Color"].default_value = (0.56, 0.57, 0.59, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.94
    bsdf.inputs["Roughness"].default_value = 0.24
    _add_noise_bump(nt, bsdf, scale=280.0, detail=4.0, roughness=0.4, strength=0.02, distance=0.0005)
    mats["BRAKE_DISC"] = mat

    # 18. Brake Caliper (anodized dark titanium with subtle warm bronze cast)
    mat, nt, bsdf, _ = _clear_and_base("MAT_CALIPER")
    bsdf.inputs["Base Color"].default_value = (0.24, 0.22, 0.20, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.82
    bsdf.inputs["Roughness"].default_value = 0.30
    mats["CALIPER"] = mat

    # 19. Alloy Wheel (satin charcoal-gunmetal alloy)
    mat, nt, bsdf, _ = _clear_and_base("MAT_WHEEL_ALLOY")
    bsdf.inputs["Base Color"].default_value = (0.19, 0.21, 0.23, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.90
    bsdf.inputs["Roughness"].default_value = 0.24
    mats["WHEEL_ALLOY"] = mat

    # 20. Fuel Tank HDPE (molded ribbed matte dark polymer)
    mat, nt, bsdf, _ = _clear_and_base("MAT_FUEL_TANK")
    bsdf.inputs["Base Color"].default_value = (0.055, 0.058, 0.062, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.05
    bsdf.inputs["Roughness"].default_value = 0.58
    _add_noise_bump(nt, bsdf, scale=140.0, detail=4.0, roughness=0.5, strength=0.03, distance=0.001)
    mats["FUEL_TANK"] = mat

    # 21. Automotive Tinted Window Glass (crisp Eevee transparent glass so interior reads cleanly)
    mat, nt, bsdf, _ = _clear_and_base("MAT_GLASS")
    bsdf.inputs["Base Color"].default_value = (0.04, 0.07, 0.06, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.04
    bsdf.inputs["IOR"].default_value = 1.52
    bsdf.inputs["Specular IOR Level"].default_value = 0.85
    bsdf.inputs["Coat Weight"].default_value = 0.8
    bsdf.inputs["Coat Roughness"].default_value = 0.02
    bsdf.inputs["Alpha"].default_value = 0.30
    mats["GLASS"] = mat

    # 22. Clear Headlight / Taillight Outer Lens
    mat, nt, bsdf, _ = _clear_and_base("MAT_LENS_CLEAR")
    bsdf.inputs["Base Color"].default_value = (0.92, 0.95, 0.98, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.03
    bsdf.inputs["Specular IOR Level"].default_value = 0.9
    bsdf.inputs["Alpha"].default_value = 0.18
    mats["LENS_CLEAR"] = mat

    # 23. Warm LED Headlight
    mat, nt, bsdf, _ = _clear_and_base("MAT_LED_HEADLIGHT")
    bsdf.inputs["Base Color"].default_value = (1.0, 0.92, 0.78, 1.0)
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.88, 0.68, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 14.0
    bsdf.inputs["Roughness"].default_value = 0.15
    mats["LED_HEADLIGHT"] = mat

    # 24. Warm Amber DRL / Marker LED
    mat, nt, bsdf, _ = _clear_and_base("MAT_LED_AMBER")
    bsdf.inputs["Base Color"].default_value = (1.0, 0.50, 0.08, 1.0)
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.48, 0.06, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 7.0
    bsdf.inputs["Roughness"].default_value = 0.18
    mats["LED_AMBER"] = mat

    # 25. Red LED Taillight
    mat, nt, bsdf, _ = _clear_and_base("MAT_LED_TAILLIGHT")
    bsdf.inputs["Base Color"].default_value = (0.85, 0.03, 0.02, 1.0)
    bsdf.inputs["Emission Color"].default_value = (0.98, 0.05, 0.02, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 9.0
    bsdf.inputs["Roughness"].default_value = 0.15
    mats["LED_TAILLIGHT"] = mat

    # 26. Interior Seats (matte expedition dark olive-charcoal leather/canvas)
    mat, nt, bsdf, _ = _clear_and_base("MAT_INTERIOR_SEAT")
    bsdf.inputs["Base Color"].default_value = (0.065, 0.062, 0.054, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.72
    _add_noise_bump(nt, bsdf, scale=180.0, detail=5.0, roughness=0.6, strength=0.05, distance=0.001)
    mats["INTERIOR_SEAT"] = mat

    # 27. Interior Dashboard & Trim
    mat, nt, bsdf, _ = _clear_and_base("MAT_INTERIOR_DASH")
    bsdf.inputs["Base Color"].default_value = (0.036, 0.038, 0.040, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.58
    mats["INTERIOR_DASH"] = mat

    # 28. Industrial Test Road Surface (neutral concrete/asphalt aggregate)
    mat, nt, bsdf, _ = _clear_and_base("MAT_ROAD_SURFACE")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-820, 120)
    n_macro = nt.nodes.new("ShaderNodeTexNoise")
    n_macro.location = (-560, 180)
    n_macro.inputs["Scale"].default_value = 0.6
    n_macro.inputs["Detail"].default_value = 6.0
    n_macro.inputs["Roughness"].default_value = 0.65
    n_micro = nt.nodes.new("ShaderNodeTexNoise")
    n_micro.location = (-560, -40)
    n_micro.inputs["Scale"].default_value = 35.0
    n_micro.inputs["Detail"].default_value = 8.0
    n_micro.inputs["Roughness"].default_value = 0.72
    mix_f = nt.nodes.new("ShaderNodeMix")
    mix_f.data_type = "FLOAT"
    mix_f.location = (-340, 140)
    mix_f.inputs["Factor"].default_value = 0.35
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.location = (-160, 140)
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.14, 0.145, 0.15, 1.0)
    ramp.color_ramp.elements[1].position = 0.80
    ramp.color_ramp.elements[1].color = (0.24, 0.242, 0.24, 1.0)
    nt.links.new(tc.outputs["Object"], n_macro.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], n_micro.inputs["Vector"])
    nt.links.new(n_macro.outputs["Fac"], mix_f.inputs["A"])
    nt.links.new(n_micro.outputs["Fac"], mix_f.inputs["B"])
    nt.links.new(mix_f.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.86
    bump = nt.nodes.new("ShaderNodeBump")
    bump.location = (-100, -180)
    bump.inputs["Strength"].default_value = 0.12
    bump.inputs["Distance"].default_value = 0.004
    nt.links.new(n_micro.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    mats["ROAD_SURFACE"] = mat

    # 29. Industrial Concrete Apron / Curbs
    mat, nt, bsdf, _ = _clear_and_base("MAT_CONCRETE")
    bsdf.inputs["Base Color"].default_value = (0.32, 0.32, 0.31, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.88
    _add_noise_bump(nt, bsdf, scale=8.0, detail=6.0, roughness=0.6, strength=0.08, distance=0.005)
    mats["CONCRETE"] = mat

    # 30. Painted Road Lane / Distance Markers
    mat, nt, bsdf, _ = _clear_and_base("MAT_ROAD_PAINT")
    bsdf.inputs["Base Color"].default_value = (0.68, 0.67, 0.62, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.78
    mats["ROAD_PAINT"] = mat

    # 31. Test-Track Hero Bump Accent (restrained weathered proving-ground ochre-amber)
    mat, nt, bsdf, _ = _clear_and_base("MAT_HERO_BUMP")
    bsdf.inputs["Base Color"].default_value = (0.48, 0.34, 0.09, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.75
    _add_noise_bump(nt, bsdf, scale=28.0, detail=6.0, roughness=0.65, strength=0.08, distance=0.003)
    mats["HERO_BUMP"] = mat

    # 32. Subtle Dark Gap Backing (for door/hood/tailgate recessed panel gaps)
    mat, nt, bsdf, _ = _clear_and_base("MAT_GAP_SHADOW")
    bsdf.inputs["Base Color"].default_value = (0.008, 0.009, 0.010, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.90
    mats["GAP_SHADOW"] = mat

    return mats
