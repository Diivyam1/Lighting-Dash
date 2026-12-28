"""Blender --background --python blender/export_garage.py -- <3D models directory> [indexes...]"""
import bpy, bmesh, csv, json, sys
from pathlib import Path
from mathutils import Matrix, Vector

game = Path(__file__).resolve().parents[1]
args = sys.argv[sys.argv.index('--')+1:]
root = Path(args[0]).resolve()
catalogue = list(csv.DictReader((root / 'catalog.csv').open(encoding='utf8')))
vehicles = json.loads((game/'data/vehicles/catalogue.json').read_text(encoding='utf8'))['vehicles']
assert len(catalogue) == len(vehicles) == 40

def export(index):
    item = vehicles[index]
    assert str(item['modelYear']) in catalogue[index]['Vehicle']
    assert item['make'].split('-')[0] in catalogue[index]['Vehicle']
    bpy.ops.wm.open_mainfile(filepath=str(root/catalogue[index]['Scene']), load_ui=False, use_scripts=False)
    ctx = bpy.context
    bpy.ops.object.select_all(action='DESELECT')
    collections = [c for c in ctx.scene.collection.children if c.name != 'Studio']
    for col in collections:
        for o in col.objects:
            if o.type == 'CURVE':
                o.data.bevel_resolution = 0
                o.data.resolution_u = 4
            for mod in o.modifiers:
                if mod.type == 'BEVEL':
                    mod.segments = 2
    dg = ctx.evaluated_depsgraph_get()
    # Batch draw calls by material, preserving each wheel's hub as a separate pivot.
    for col in collections:
        parts, mats = bmesh.new(), []
        hub = next((o for o in col.objects if o.name.startswith('Tyre')), None)
        center = sum((Vector(v) for v in hub.bound_box),Vector())/8 if hub else Vector()
        label = 'Body'
        if hub:
            label = ('Front' if center.x < 0 else 'Rear') + ('L' if center.y > 0 else 'R')
        for o in col.objects:
            if o.type not in ('MESH','CURVE') or o.name.startswith('Drilling'):
                continue
            evaluated = o.evaluated_get(dg)
            mesh = evaluated.to_mesh()
            material = o.active_material
            if material not in mats:
                mats.append(material)
            mesh.transform(Matrix.Translation(-center) @ o.matrix_world)
            mesh.polygons.foreach_set('material_index', [mats.index(material)]*len(mesh.polygons))
            parts.from_mesh(mesh)
            evaluated.to_mesh_clear()
        data = bpy.data.meshes.new(label)
        for m in mats:
            data.materials.append(m)
        parts.to_mesh(data)
        parts.free()
        ob = bpy.data.objects.new(label, data)
        ctx.scene.collection.objects.link(ob)
        ob.location = center
        ob.select_set(True)
        reduction = ob.modifiers.new('Game resolution', 'DECIMATE')
        reduction.ratio = min(1.0,(4000 if hub else 21000)/max(1,len(data.polygons)*2))
    bpy.ops.export_scene.gltf(filepath=str(game/item['asset']['glb']), use_selection=True,
        export_format='GLB', export_apply=True, export_texcoords=False,
        export_animations=False, export_yup=True, export_cameras=False, export_lights=False)

for i in (map(int,args[1:]) if len(args)>1 else range(40)):
    export(i)
