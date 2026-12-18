"""Owner-requested eye material for the four animated Elite sources."""
import bpy


def crimson(material):
    inputs = material.node_tree.nodes['Principled BSDF'].inputs
    inputs['Base Color'].default_value = (.31, .001, .002, 1)
    if inputs['Base Color'].links:
        mix = inputs['Base Color'].links[0].from_node
        assert mix.type == 'MIX_RGB'
        mix.inputs[1].default_value = inputs['Base Color'].default_value
    inputs['Emission Color'].default_value = (1, .001, .003, 1)
    inputs['Emission Strength'].default_value = 8
    inputs['Roughness'].default_value = .79


def assign(body):
    materials = body.data.materials
    if body.name == 'Elite':
        crimson(materials['Ember'])
        return
    # The only enamel above the mouth is the pair of eye strips.
    cutoff = {'EliteRunner': 1.65, 'EliteBrute': 1.99, 'EliteToxic': 1.71}[body.name]
    if 'Ember' not in materials and 'Ember' in bpy.data.materials:
        bpy.data.materials['Ember'].name = 'Unused V2 Ember'
    if 'Ember' not in materials:
        eye = materials['Enamel'].copy()
        eye.name = 'Ember'
        materials.append(eye)
        for face in body.data.polygons:
            if materials[face.material_index].name == 'Enamel' and face.center.z > cutoff:
                face.material_index = len(materials)-1
    eyes = [f for f in body.data.polygons if materials[f.material_index].name == 'Ember']
    assert len(eyes) == 28 and all(f.center.z > cutoff for f in eyes), len(eyes)
    crimson(materials['Ember'])


def export(body, directory):
    rig = body.find_armature()
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig

    # glTF already applies COLOR_0. Bypass the Blender preview multiply
    # without changing the saved file. Preserve the underlying map or tint.
    if body.name == 'Elite':
        bpy.ops.export_scene.gltf(filepath=str(directory/'elite.glb'), use_selection=True,
            export_animation_mode='ACTIONS', export_frame_range=False, export_force_sampling=True,
            export_animations=True, export_optimize_animation_size=True, export_skins=True)
        return
    for mat in body.data.materials:
        tree = mat.node_tree
        base = tree.nodes['Principled BSDF'].inputs['Base Color']
        mix = base.links[0].from_node
        assert mix.type == 'MIX_RGB' and mix.blend_type == 'MULTIPLY'
        tree.links.remove(base.links[0])
        if mix.inputs[1].links:
            tree.links.new(mix.inputs[1].links[0].from_socket,base)
        else:
            base.default_value = mix.inputs[1].default_value
    # Blender actions start on frame 1. Three.js measures duration from zero.
    bpy.ops.export_scene.gltf(
        filepath=str(directory/'elite.glb'), use_selection=True,
        export_vertex_color='ACTIVE', export_all_vertex_colors=True,
        export_animation_mode='ACTIONS', export_anim_slide_to_zero=True,
        export_frame_range=False, export_force_sampling=True, export_animations=True,
        export_optimize_animation_size=True, export_skins=True)


if __name__ == '__main__':
    from pathlib import Path
    directory = Path(bpy.data.filepath).parent
    assert directory.name in ('walker-motion', 'elite-runner', 'elite-brute', 'elite-toxic')
    assert Path(bpy.data.filepath).name == 'elite.blend'
    body, = [o for o in bpy.context.scene.objects if o.type=='MESH' and o.find_armature()]
    assign(body)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath, compress=True)
    export(body, directory)
