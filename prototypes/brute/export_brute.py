"""Re-export the selected Brute from the saved scene in a fresh Blender process."""
from pathlib import Path
import bpy


def write(directory):
    body = bpy.data.objects['Brute']
    rig = body.find_armature()
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig

    # glTF already applies COLOR_0. Bypass the Blender preview multiply
    # without changing the saved file. Preserve the underlying map or tint.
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
        filepath=str(directory/'brute.glb'), use_selection=True,
        export_vertex_color='ACTIVE', export_all_vertex_colors=True,
        export_animation_mode='ACTIONS', export_anim_slide_to_zero=True,
        export_frame_range=False, export_force_sampling=True, export_animations=True,
        export_optimize_animation_size=True, export_skins=True)


if __name__ == '__main__':
    write(Path(__file__).resolve().parent)
