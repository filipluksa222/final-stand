"""Blender 4.3: blender -b --python-exit-code 1 -P rig.py"""
from pathlib import Path
import math
import sys
import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from motion import animate, smooth

source = HERE.parent / 'elite-walker-v2' / 'walker.blend'
face = {'Facial planes','Ear','Concha','Socket','Lower lid','Ember','Brow',
        'Nostril','Nasolabial fold','Cheek tendon','Temporal vein','Incisor',
        'Lower teeth','Mouth'}
arm = {'Arm','Biceps','Extensor','Flexor','Cephalic vein','Branch','Torn sleeve'}
hand = {'Hand tendon','Thumb','Hook','Finger','Palm'}


def skeleton():
    data = bpy.data.armatures.new('Walker')
    rig = bpy.data.objects.new('Walker', data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    rig.show_in_front = True
    data.display_type = 'STICK'
    bpy.ops.object.mode_set(mode='EDIT')

    def bone(name, a, b, parent=None):
        joint = data.edit_bones.new(name)
        joint.head, joint.tail = a, b
        if parent:
            joint.parent = data.edit_bones[parent]

    bone('Hips', (0,.04,.96), (0,.04,1.1))
    bone('Spine', (0,.04,1.1), (0,.02,1.31), 'Hips')
    bone('Chest', (0,.02,1.31), (0,-.045,1.51), 'Spine')
    bone('Neck', (0,-.045,1.51), (0,-.14,1.62), 'Chest')
    bone('Head', (0,-.14,1.62), (0,-.14,1.82), 'Neck')
    for s, side in [(1,'.L'),(-1,'.R')]:
        h = .04 if s>0 else -.03
        shoulder = (.245*s,0,1.425+h)
        elbow = (.34*s,0,1.09+h)
        wrist = (.39*s,-.17,.78+h)
        hip = (.10*s,.04,.96)
        knee = (.17*s,.10*s-.06,.51)
        ankle = (.20*s,.10*s,.11)
        bone('Clavicle'+side,(.04*s,0,1.47),shoulder,'Chest')
        bone('UpperArm'+side,shoulder,elbow,'Clavicle'+side)
        bone('Forearm'+side,elbow,wrist,'UpperArm'+side)
        bone('Hand'+side,wrist,(.4*s,-.23,.63+h),'Forearm'+side)
        bone('Thigh'+side,hip,knee,'Hips')
        bone('Shin'+side,knee,ankle,'Thigh'+side)
        bone('Foot'+side,ankle,(.20*s,.10*s-.18,.04),'Shin'+side)
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig


def weights(name, s, p):
    x,y,z = p
    side = '.L' if s>0 else '.R'
    def blend(first, second, base, end):
        f = smooth((z-base)/(end-base))
        return {first:1-f, second:f}
    if name in face:
        return {'Head':1}
    if name in hand:
        return {'Hand'+side:1}
    if name in arm:
        z -= .04 if s>0 else -.03
        if z < .94:
            return blend('Hand'+side,'Forearm'+side,.74,.83)
        if z < 1.28:
            return blend('Forearm'+side,'UpperArm'+side,1.01,1.17)
        return blend('UpperArm'+side,'Clavicle'+side,1.38,1.54)
    if name in {'Lesion','Fibrosis','Inflamed vessel'}:
        f = smooth((x-.12)/.15)
        g = smooth((1.51-z)/.18)
        return {'Chest':1-f,'Clavicle.L':f*(1-g),'UpperArm.L':f*g}
    if name in {'Boot','Combat sole'}:
        return {'Foot'+side:1}
    if name in {'Fatigues','Cargo pocket'}:
        if z<.33:
            return blend('Foot'+side,'Shin'+side,.17,.27)
        if z<.75:
            return blend('Shin'+side,'Thigh'+side,.42,.60)
        return blend('Thigh'+side,'Hips',.86,1.0)
    if name in {'Neck','Sternomastoid'}:
        if z>1.56:
            return blend('Neck','Head',1.56,1.65)
        return blend('Chest','Neck',1.48,1.56)
    if z<1.17:
        return blend('Hips','Spine',1.02,1.16)
    return blend('Spine','Chest',1.17,1.36)


def build(variant):
    bpy.ops.wm.open_mainfile(filepath=str(source))
    bpy.context.preferences.filepaths.save_version = 0
    scene = bpy.context.scene
    bpy.ops.object.select_all(action='DESELECT')
    parts = []
    for obj in list(scene.objects):
        if obj.type!='MESH' or obj.name=='Preview floor':
            continue
        name = obj.name.split('.')[0]
        if variant=='ordinary':
            if name in {'Lesion','Fibrosis','Inflamed vessel','Hook'}:
                bpy.data.objects.remove(obj,do_unlink=True)
                continue
            if name=='Ember':
                obj.data.materials[0] = bpy.data.materials['Enamel']
        s = 1 if sum(v.co.x for v in obj.data.vertices)>0 else -1
        for v in obj.data.vertices:
            for joint, w in weights(name,s,v.co).items():
                if w>0:
                    g = obj.vertex_groups.get(joint) or obj.vertex_groups.new(name=joint)
                    g.add([v.index],w,'REPLACE')
        parts.append(obj)
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    body = bpy.context.object
    body.name = variant.title()
    body.data.name = body.name
    assert all(abs(sum(g.weight for g in v.groups)-1)<1e-5 for v in body.data.vertices)
    rig = skeleton()
    body.parent = rig
    body.modifiers.new('Skin','ARMATURE').object = rig
    if variant == 'elite':
        sys.path.insert(0, str(HERE.parent/'elite-tools'))
        from eyes import assign
        assign(body)
    animate(rig,body)
    scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/(variant+'.blend')),compress=True)
    bpy.ops.export_scene.gltf(filepath=str(HERE/(variant+'.glb')),use_selection=True,
        export_animation_mode='ACTIONS',export_frame_range=False,export_force_sampling=True,
        export_animations=True, export_optimize_animation_size=True,export_skins=True)


for variant in ['elite','ordinary']:
    build(variant)
