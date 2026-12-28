#!/usr/bin/env blender --python
"""
Lighting Dash — AAA Procedural Vehicle GLB Generator
Run headless: blender --background --python gen_vehicles.py
Generates all 40 catalogue vehicles as license-cleared ORIGINAL procedural GLBs
into assets/vehicles/. Category-specific proportions + PBR materials
(clearcoat body, transmission glass, metallic rims, emissive lights).
"""
import bpy
import math
import os

ASSET_DIR = os.path.join(os.path.dirname(bpy.data.filepath) if bpy.data.filepath else os.getcwd(), "assets", "vehicles")
os.makedirs(ASSET_DIR, exist_ok=True)

CAT_DIMS = {
    "F1":        {"length": 5.3, "width": 2.0, "height": 1.0,  "wheelR": 0.34, "wheelW": 0.30, "chassisY": 0.42, "bike": False},
    "SUPERCAR":  {"length": 4.6, "width": 2.0, "height": 1.2,  "wheelR": 0.38, "wheelW": 0.28, "chassisY": 0.45, "bike": False},
    "SUPERBIKE": {"length": 2.1, "width": 0.85, "height": 1.15, "wheelR": 0.33, "wheelW": 0.14, "chassisY": 0.34, "bike": True},
    "MOTOGP":    {"length": 2.05, "width": 0.72, "height": 1.12, "wheelR": 0.32, "wheelW": 0.13, "chassisY": 0.33, "bike": True},
}

VEHICLES = [
    ("f1-mclaren-mcl39", "F1", "McLaren", "MCL39", 2025, "#ff8700", "#ffffff"),
    ("f1-ferrari-sf25", "F1", "Ferrari", "SF-25", 2025, "#dc0000", "#ffff00"),
    ("f1-redbull-rb21", "F1", "Red Bull", "RB21", 2025, "#0600ff", "#ffff00"),
    ("f1-mercedes-w16", "F1", "Mercedes", "W16", 2025, "#00d2be", "#ff0000"),
    ("f1-astonmartin-amr25", "F1", "Aston Martin", "AMR25", 2025, "#006f62", "#ffffff"),
    ("f1-alpine-a525", "F1", "Alpine", "A525", 2025, "#00d0ff", "#ff0000"),
    ("f1-williams-fw47", "F1", "Williams", "FW47", 2025, "#005aff", "#ffffff"),
    ("f1-haas-vf25", "F1", "Haas", "VF-25", 2025, "#ffffff", "#000000"),
    ("f1-racingbulls-vcarb02", "F1", "Racing Bulls", "VCARB 02", 2025, "#0600ff", "#ffff00"),
    ("f1-sauber-c45", "F1", "Sauber", "C45", 2025, "#00ff9f", "#000000"),
    ("sc-ferrari-sf90", "SUPERCAR", "Ferrari", "SF90 Stradale", 2020, "#dc0000", "#ffffff"),
    ("sc-lamborghini-revuelto", "SUPERCAR", "Lamborghini", "Revuelto", 2024, "#ff8c00", "#ffffff"),
    ("sc-mclaren-750s", "SUPERCAR", "McLaren", "750S", 2024, "#ff8700", "#ffffff"),
    ("sc-bugatti-chiron-ss", "SUPERCAR", "Bugatti", "Chiron Super Sport", 2022, "#0066cc", "#ffffff"),
    ("sc-koenigsegg-jesko-absolut", "SUPERCAR", "Koenigsegg", "Jesko Absolut", 2023, "#fdb913", "#000000"),
    ("sc-rimac-nevera", "SUPERCAR", "Rimac", "Nevera", 2023, "#000000", "#22e3ff"),
    ("sc-mercedes-amg-one", "SUPERCAR", "Mercedes-AMG", "One", 2023, "#00d2be", "#ff0000"),
    ("sc-astonmartin-valkyrie", "SUPERCAR", "Aston Martin", "Valkyrie", 2024, "#006f62", "#ffffff"),
    ("sc-porsche-911-gt2rs", "SUPERCAR", "Porsche", "911 GT2 RS", 2018, "#e24b0b", "#ffffff"),
    ("sc-ford-gt", "SUPERCAR", "Ford", "GT", 2017, "#006747", "#ffffff"),
    ("sb-ducati-panigale-v4r", "SUPERBIKE", "Ducati", "Panigale V4 R", 2024, "#cc0000", "#ffffff"),
    ("sb-bmw-m1000rr", "SUPERBIKE", "BMW", "M 1000 RR", 2024, "#0066a5", "#ffffff"),
    ("sb-kawasaki-ninja-h2r", "SUPERBIKE", "Kawasaki", "Ninja H2R", 2024, "#1e9b00", "#000000"),
    ("sb-aprilia-rsv4-factory", "SUPERBIKE", "Aprilia", "RSV4 Factory", 2024, "#0066cc", "#ff0000"),
    ("sb-honda-cbr1000rr-r", "SUPERBIKE", "Honda", "CBR1000RR-R Fireblade SP", 2024, "#cc0000", "#ffffff"),
    ("sb-yamaha-yzf-r1m", "SUPERBIKE", "Yamaha", "YZF-R1M", 2024, "#008000", "#ffffff"),
    ("sb-kawasaki-zx10rr", "SUPERBIKE", "Kawasaki", "ZX-10RR", 2024, "#1e9b00", "#000000"),
    ("sb-ducati-panigale-v4s", "SUPERBIKE", "Ducati", "Panigale V4 S", 2024, "#cc0000", "#ffffff"),
    ("sb-suzuki-hayabusa", "SUPERBIKE", "Suzuki", "Hayabusa", 2024, "#ffffff", "#cc0000"),
    ("sb-mvagusta-f4rc", "SUPERBIKE", "MV Agusta", "F4 RC", 2018, "#ff0000", "#ffffff"),
    ("mg-ducati-gp25", "MOTOGP", "Ducati", "Desmosedici GP25", 2025, "#cc0000", "#ffffff"),
    ("mg-ducati-gp24", "MOTOGP", "Ducati", "Desmosedici GP24", 2024, "#cc0000", "#ffffff"),
    ("mg-yamaha-yzrm1", "MOTOGP", "Yamaha", "YZR-M1", 2024, "#008000", "#ffffff"),
    ("mg-honda-rc213v", "MOTOGP", "Honda", "RC213V", 2024, "#cc0000", "#ffffff"),
    ("mg-ktm-rc16", "MOTOGP", "KTM", "RC16", 2024, "#ff7f00", "#ffffff"),
    ("mg-aprilia-rsgp", "MOTOGP", "Aprilia", "RS-GP", 2024, "#0066cc", "#ff0000"),
    ("mg-suzuki-gsxrr", "MOTOGP", "Suzuki", "GSX-RR", 2020, "#ffffff", "#cc0000"),
    ("mg-honda-rc211v", "MOTOGP", "Honda", "RC211V", 2002, "#cc0000", "#ffffff"),
    ("mg-ducati-gp7", "MOTOGP", "Ducati", "GP7", 2007, "#cc0000", "#ffffff"),
    ("mg-yamaha-m1-2004", "MOTOGP", "Yamaha", "M1 (2004)", 2004, "#008000", "#ffffff"),
]

MATERIALS = {}

def hex_to_rgb(hexstr):
    h = hexstr.lstrip("#")
    return tuple(int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4))

def _set_input(node, names, value):
    for n in names:
        if n in node.inputs:
            try:
                node.inputs[n].default_value = value
            except Exception:
                pass
            return

def get_material(name, base_color, roughness=0.22, metalness=0.7, clearcoat=1.0, transmission=0.0, ior=1.5, emission=0.0, emission_color=None):
    if name in MATERIALS:
        return MATERIALS[name]
    mat = bpy.data.materials.new(name=name)
    try:
        mat.use_nodes = True
    except Exception:
        pass
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    for n in list(nodes):
        nodes.remove(n)
    output = nodes.new(type="ShaderNodeOutputMaterial")
    output.location = (200, 0)
    bsdf = nodes.new(type="ShaderNodeBsdfPrincipled")
    bsdf.location = (-300, 0)
    _set_input(bsdf, ["Base Color"], (*base_color, 1.0))
    _set_input(bsdf, ["Roughness"], roughness)
    _set_input(bsdf, ["Metallic"], metalness)
    _set_input(bsdf, ["Clearcoat", "Coat Weight"], clearcoat)
    _set_input(bsdf, ["Clearcoat Roughness", "Coat Roughness"], 0.05)
    _set_input(bsdf, ["Transmission"], transmission)
    _set_input(bsdf, ["IOR"], ior)
    _set_input(bsdf, ["Specular IOR Level", "Specular"], 0.5)
    if emission:
        ec = emission_color if emission_color else base_color
        _set_input(bsdf, ["Emission Color", "Emission"], (*ec, 1.0) if len(ec) == 3 else ec)
        _set_input(bsdf, ["Emission Strength", "Emission"], emission)
    links.new(bsdf.outputs["BSDF"], output.inputs["Surface"])
    MATERIALS[name] = mat
    return mat

def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    MATERIALS.clear()

def add_cube(name, scale, loc, mat, parts):
    bpy.ops.mesh.primitive_cube_add(size=1)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.location = loc
    if mat:
        obj.data.materials.append(mat)
    parts.append(obj)
    return obj

def add_cyl(name, radius, depth, loc, mat, parts, rot=(math.radians(90), 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, vertices=20)
    obj = bpy.context.active_object
    obj.name = name
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    parts.append(obj)
    return obj

def build_wheels(vid, d, tire_mat, rim_mat, parts, wheel_y, positions):
    L, W = d["length"], d["width"]
    for side, x in positions:
        s = "L" if side < 0 else "R"
        # Front wheel
        add_cyl(f"wheel_front_{s}", d["wheelR"], d["wheelW"], (x, W * 0.5, wheel_y), tire_mat, parts)
        add_cyl(f"rim_front_{s}", d["wheelR"] * 0.62, d["wheelW"] + 0.01, (x, W * 0.5, wheel_y), rim_mat, parts)
        # Rear wheel
        add_cyl(f"wheel_rear_{s}", d["wheelR"], d["wheelW"], (x - L * 0.12, W * 0.5, wheel_y), tire_mat, parts)
        add_cyl(f"rim_rear_{s}", d["wheelR"] * 0.62, d["wheelW"] + 0.01, (x - L * 0.12, W * 0.5, wheel_y), rim_mat, parts)

def build_car(vid, category, make, model, year, primary, accent):
    d = CAT_DIMS[category]
    parts = []
    L, W, H = d["length"], d["width"], d["height"]
    chassisY = d["chassisY"]
    body_mat = get_material(f"{vid}_body", hex_to_rgb(primary), roughness=0.22, metalness=0.7, clearcoat=1.0)
    dark_mat = get_material(f"{vid}_dark", (0.08, 0.08, 0.1), roughness=0.5, metalness=0.4)
    glass_mat = get_material(f"{vid}_glass", (0.05, 0.07, 0.12), roughness=0.05, metalness=0.9, transmission=0.6, ior=1.45, emission=0.0)
    head_mat = get_material(f"{vid}_head", (1.0, 0.98, 0.9), roughness=0.08, metalness=0.0, emission=2.0, emission_color=(1.0, 0.95, 0.8))
    tail_mat = get_material(f"{vid}_tail", (0.86, 0.15, 0.15), roughness=0.08, metalness=0.0, emission=1.5, emission_color=(1.0, 0.1, 0.1))
    tire_mat = get_material(f"{vid}_tire", (0.04, 0.04, 0.04), roughness=0.9, metalness=0.05)
    rim_mat = get_material(f"{vid}_rim", (0.78, 0.83, 0.9), roughness=0.25, metalness=0.85, clearcoat=0.6)

    add_cube("body", (L * 0.45, W * 0.42, H * 0.35), (0, 0, chassisY), body_mat, parts)
    add_cube("windshield", (L * 0.32, W * 0.38, H * 0.28), (L * 0.12, 0, chassisY + H * 0.55), glass_mat, parts)
    add_cube("diffuser", (L * 0.6, W * 0.3, 0.08), (-L * 0.05, 0, chassisY - H * 0.15), dark_mat, parts)

    for side in (-1, 1):
        s = "L" if side < 0 else "R"
        add_cube(f"headlight_{s}", (0.12, W * 0.16, H * 0.09), (L * 0.46 * side, W * 0.44, chassisY + H * 0.15), head_mat, parts)
        add_cube(f"taillight_{s}", (0.10, W * 0.14, H * 0.07), (-L * 0.44 * side, W * 0.42, chassisY + H * 0.14), tail_mat, parts)

    build_wheels(vid, d, tire_mat, rim_mat, parts, chassisY - 0.02, [(-1, L * 0.36), (1, L * 0.36)])
    return parts

def build_bike(vid, category, make, model, year, primary, accent):
    d = CAT_DIMS[category]
    parts = []
    L, W, H = d["length"], d["width"], d["height"]
    chassisY = d["chassisY"]
    body_mat = get_material(f"{vid}_body", hex_to_rgb(primary), roughness=0.22, metalness=0.7, clearcoat=1.0)
    dark_mat = get_material(f"{vid}_dark", (0.08, 0.08, 0.1), roughness=0.5, metalness=0.4)
    glass_mat = get_material(f"{vid}_glass", (0.05, 0.07, 0.12), roughness=0.05, metalness=0.9, transmission=0.5, ior=1.45)
    head_mat = get_material(f"{vid}_head", (1.0, 0.98, 0.9), roughness=0.08, metalness=0.0, emission=2.0, emission_color=(1.0, 0.95, 0.8))
    tail_mat = get_material(f"{vid}_tail", (0.86, 0.15, 0.15), roughness=0.08, metalness=0.0, emission=1.5, emission_color=(1.0, 0.1, 0.1))
    tire_mat = get_material(f"{vid}_tire", (0.04, 0.04, 0.04), roughness=0.9, metalness=0.05)
    rim_mat = get_material(f"{vid}_rim", (0.78, 0.83, 0.9), roughness=0.25, metalness=0.85, clearcoat=0.6)

    add_cube("fairing", (L * 0.3, W * 0.28, H * 0.28), (L * 0.18, 0, chassisY + H * 0.2), body_mat, parts)
    add_cube("tank", (L * 0.16, W * 0.3, H * 0.22), (L * 0.02, 0, chassisY + H * 0.42), body_mat, parts)
    add_cube("seat", (L * 0.22, W * 0.26, 0.06), (-L * 0.12, 0, chassisY + H * 0.58), dark_mat, parts)
    add_cube("windshield", (L * 0.14, W * 0.34, H * 0.22), (L * 0.26, 0, chassisY + H * 0.52), glass_mat, parts)
    add_cube("frame", (L * 0.5, 0.04, 0.06), (-L * 0.05, 0, chassisY + H * 0.1), dark_mat, parts)
    add_cube("headlight", (0.08, W * 0.16, H * 0.08), (L * 0.34, W * 0.42, chassisY + H * 0.32), head_mat, parts)
    add_cube("taillight", (0.06, W * 0.12, H * 0.06), (-L * 0.3, W * 0.38, chassisY + H * 0.48), tail_mat, parts)

    build_wheels(vid, d, tire_mat, rim_mat, parts, chassisY - 0.01, [(-1, L * 0.28), (1, L * 0.28)])
    return parts

def export_glb(parts, filepath):
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.export_scene.gltf(filepath=filepath, export_format="GLB", use_selection=True,
                              export_materials="EXPORT", export_apply=True)

def ensure_gltf_exporter():
    try:
        bpy.ops.preferences.addon_enable(module="io_scene_gltf2")
    except Exception:
        pass
    try:
        bpy.ops.export_scene.gltf
        return True
    except Exception:
        return False

def main():
    if not ensure_gltf_exporter():
        print("ERROR: glTF exporter not available")
        return
    results = []
    for vid, category, make, model, year, primary, accent in VEHICLES:
        clear_scene()
        d = CAT_DIMS[category]
        if d["bike"]:
            parts = build_bike(vid, category, make, model, year, primary, accent)
        else:
            parts = build_car(vid, category, make, model, year, primary, accent)
        filepath = os.path.join(ASSET_DIR, f"{vid}.glb")
        export_glb(parts, filepath)
        print(f"EXPORTED {vid} ({category}) -> {filepath}")
        results.append((vid, category, make, model, year, primary, accent, f"{vid}.glb"))
    print(f"\nGenerated {len(results)} vehicle GLBs in {ASSET_DIR}")
    print("\n--- COPY INTO VehicleRegistry.js ---")
    for vid, category, make, model, year, primary, accent, asset in results:
        print(f"  {{ id: '{vid}', make: '{make}', model: '{model}', category: '{category}', year: {year}, available: true, asset: '{asset}', assetSource: 'procedural/original (Lighting Dash)', license: 'MIT (original procedural model, no manufacturer data)' }},")

if __name__ == "__main__":
    main()
