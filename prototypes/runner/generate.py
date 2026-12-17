"""Build only runner.blend and runner.glb with Blender 4.3.2."""
import ast
import math
from pathlib import Path
import random
import sys
import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
V2 = HERE.parent / 'elite-walker-v2'
WALKER = HERE.parent / 'walker-motion'
sys.path[:0] = [str(HERE), str(WALKER)]
import motion
import stride


def definitions(path, names):
    # Both upstream scripts build and overwrite their own assets on import.
    # Load only the named helpers, never their top-level statements.
    tree = ast.parse(path.read_text())
    tree.body = [f for f in tree.body if isinstance(f, ast.FunctionDef) and f.name in names]
    assert len(tree.body) == len(names)
    exec(compile(tree, str(path), 'exec'), globals())


definitions(V2/'generate.py', {'mesh', 'loft', 'cord', 'spur', 'strip', 'finish'})
definitions(WALKER/'rig.py', {'skeleton'})
bpy.ops.wm.open_mainfile(filepath=str(V2/'walker.blend'))
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
random.seed(95)
parts = []
skin, cloth, leather, dark, blood, tendon, ivory = [
    bpy.data.materials[n] for n in ('Blighted skin', 'Weathered cotton', 'Waxed leather',
                                  'Occlusion', 'Coagulated blood', 'Sinew', 'Enamel')]
rust = finish('Faded track jersey', (.234, .048, .014))
normal = rust.node_tree.nodes.new('ShaderNodeNormalMap')
normal.inputs['Strength'].default_value = .65
tex = rust.node_tree.nodes.new('ShaderNodeTexImage')
tex.image = next(n.image for n in cloth.node_tree.nodes if n.type == 'TEX_IMAGE'
                 and n.image.colorspace_settings.name == 'Non-Color')
tex.location, normal.location = (-750, -300), (-460, -300)
rust.node_tree.links.new(tex.outputs[0], normal.inputs['Color'])
rust.node_tree.links.new(normal.outputs[0], rust.node_tree.nodes['Principled BSDF'].inputs['Normal'])

# The V2 skull is the family resemblance. Narrow the temples, drop the mandible
# about its hinge and widen the corners of the mouth into a torn snarl.
keep = {'Facial planes','Ear','Concha','Socket','Lower lid','Ember','Brow',
        'Nostril','Nasolabial fold','Cheek tendon','Temporal vein','Incisor',
        'Lower teeth','Mouth'}
for obj in list(scene.objects):
    if obj.type != 'MESH' or obj.name == 'Preview floor':
        continue
    name = obj.name.split('.')[0]
    if name not in keep:
        bpy.data.objects.remove(obj, do_unlink=True)
        continue
    parts.append(obj)
    if name == 'Ember':
        obj.data.materials[0] = ivory
    for v in obj.data.vertices:
        x,y,z = v.co*100
        jaw = motion.smooth((161-z)/4)*motion.smooth((-y-12)/12)
        if name == 'Lower teeth':
            y -= 1.08
            z += .32-.28*math.sin(5*x)
            x += .12*math.sin(2.4*z+x)
        if name == 'Mouth':
            jaw = (161-z)/4
            x *= 1.13
        v.co = Vector((x*.92, y-1.6+jaw*.85, z-2.85*jaw))*.01

for s in [-1, 1]:
    cord('Gum', blood, [(s*x,y,z,r) for x,y,z,r in [
        (0,-27,154.6,.47),(3,-26.4,155,.53),(5,-24.95,159,.38),(6.1,-24.5,162,.09)]])
    cord('Jaw', tendon, [(s*2,-25.5,152,.15),(s*5.2,-23.9,156,.64),
                          (s*6.8,-22,164,.75),(s*7,-21,166,.18)])
    cord('Scar', blood, [(s*2,-27.1,168,.08),(s*3,-27,166,.22),
                        (s*4.8,-26,164,.17),(s*5,-25,160,.06)],4)
# Asymmetric broken hairline swept back over the occiput.
for i in range(-4,5):
    x = i*1.23
    z = 182.25-.157*x*x+random.uniform(-.6,.6)
    cord('Hair', leather if i%3 else dark, [
        (x,-24+abs(i)*.45,z-4,1.1),(x-.4,-20,z,1.35),
        (x+.5,-14,z+random.uniform(.9,3.4),1.15),
        (x+random.uniform(0,3),-5+random.uniform(0,6),z+random.uniform(-4,2),.08)],4)
for s in [-1,1]:
    # Clotted hair at the temples and a ragged line of distressed gum.
    for j in range(3):
        cord('Hair',dark,[(s*(4+j),-21+j,179-j*2,.3),(s*(5+j),-17,180-j*1.6,.9),
                         (s*(6+j),-12,180-j*1.7,.74),(s*7,-6+j,177-j*2,.02)],3)
    cord('Gum',blood,[(0,-28.3,161.45,.16),(s*2,-28,161.2,.37),
                     (s*4,-26.6,160.8,.4),(s*5,-25,159.4,.15)],4)
head_end = len(parts)

loft('Torso',skin,[(96,0,4,13,9),(107,0,5,11,8),(115,0,5,11.8,8.5),
    (123,0,4,14,10),(132,0,2,17,11.5),(141,0,0,20,12),(147,0,0,20,11),
    (153,0,1,13,10),(158,0,0,6,6)],12)
loft('Neck',skin,[(146,0,0,12,10),(153,0,-5,8,8),(159,0,-11,6,7),
                   (165,0,-16,6.6,7)],10)
for s in [-1,1]:
    def line(name, mat, path, n=4):
        cord(name,mat,[(s*x,y,z,r) for x,y,z,r in path],n)
    line('Neck',tendon,[(2,-12,144,.3),(4,-12,152,1),(5,-16,157,1.3),(6,-18,163,.45)])
    line('Neck',skin,[(.8,-12,144,.15),(2,-13,153,.86),(4,-18,161,.28)])
    line('Collar',skin,[(0,-11.9,145,.5),(8,-11.5,148,1.2),(19,-5,148,.7)])
    line('Blade',skin,[(5,11,130,.4),(9,10,140,3.2),(15,7,148,2),(18,3,149,.4)])
    loft('Chest', skin, [(134,s*8,-7,4,3),(137,s*8,-9,8,4),
                         (143,s*8,-9,9,4),(148,s*10,-6,6,3)],8)
    for i in range(4):
        line('Rib',skin,[(3+i,-7-i*.8,120+i*4,.2),(10+i,-4-i*.64,124+i*3.5,1.08),
                          (13+i,1,126+i*3.6,.65),(14+i,5,128+i*3.6,.12)],4)
    line('Oblique',tendon,[(4,-3,102,.2),(9,-2,111,.83),(12,0,121,.27)],3)
    line('Vessel',blood,[(3,-13,154,.08),(6,-12.1,148,.38),(11,-12.8,143,.55),
                        (7,-13.1,139,.32),(9,-10,135,.06)],4)
for i in range(4):
    z = 134+i*4.6
    y = 13.4-i*.64
    loft('Spine',skin,[(z-2,0,y-1,1,1),(z,0,y,1.6,1.65),(z+2,0,y-1,1,1)],5)

# A ripped singlet hanging from just one shoulder, with worn twin piping.
rows = [(108,5,14,11,-.72,3.7),(114,5,14,11,-1.2,3.88),
        (121,4,16,12,-.66,4.0),(129,2,18.6,14,-.12,3.77),
        (136,1,20,16,.21,3.7),(144,0,22,17,.51,3.38),
        (150,0,19,14,.68,2.88),(155,0,14,11,1.1,2.43)]
grid = []
for j,(z,y,w,d,a,b) in enumerate(rows):
    ring=[]
    for i in range(13):
        theta = a+(b-a)*i/12
        fold = random.uniform(-.45,.65)
        drop = random.uniform(3,14) if not j and i%2 else 0
        ring.append(((w+fold)*math.sin(theta),y-(d+fold)*math.cos(theta),z+fold-drop))
    grid.append(ring)
for row,prev in zip(grid[1:],grid):
    strip('Jersey',rust,list(zip(row,prev)))
for i in (0,-1):
    cord('Seam',rust,[(*p[i],.51) for p in grid],4)
for i in (3,4):
    cord('Stripe',ivory,[(x*1.014,y*1.025,z,.42 if i==3 else .22)
                         for x,y,z in [p[i] for p in grid]],4)
loft('Shorts',cloth,[(87,0,4,13,9),(97,0,4,16,11),(105,0,4,13,10)],10)
loft('Band',leather,[(100,0,4,15.2,11),(104,0,4,14,10.5)],10)
for s in [-1,1]:
    def section(name,mat,rows,n=8,torn=0):
        loft(name,mat,[(z,s*x,y,w,d) for z,x,y,w,d in rows],n,torn)
    section('Sole',dark,[(0,12,-1,5.5,13.5),(2.3,12,-1,6,14)],10)
    section('Shoe',leather,[(2,12,-1,6,14),(6,12,-1,5.8,13.5),
                            (10,12,3,5,8),(14,12,4,4.9,6)],9)
    line('Shoe',ivory,[(17.1,-4,4,.2),(17.65,1,6,.83),(16,7,9,.24)],4)
    section('Leg',skin,[(11,12,4,4,4),(20,12,4,3.6,4),(32,12,3,5.8,6.3),
            (39,12,.5,6.2,6.5),(45,12,-2,4.8,5.4),(51,12,-4,5.8,7.2),
            (57,11,-3,6,6.7),(67,10,0,7.4,8.4),(80,9,3,8.5,9),(94,8,4,8,9)],8)
    line('Leg',tendon,[(13,0,13,.4),(15,-1,26,.78),(16,-3,37,1.5),(14,-7,48,.35)])
    line('Leg',skin,[(11,7,16,.28),(11,8,26,1.2),(10,7,35,3.1),(10,4,43,.5)])
    line('Leg',skin,[(14,-8,52,.35),(16,-6,62,2.1),(15,-3,74,2.6),(12,-2,82,.6)])
    line('Leg',blood,[(11,-11,51,.1),(13,-9.6,48,.4),(12,-7,44,.3),(14,-5,39,.08)],4)
    z = 72 if s>0 else 61
    section('Leg',cloth,[(z,10,1,9.5,10.6),(79,9,3,10,11),
                         (90,8,4,10,11),(99,7,4,8.5,10)],10,8)
    if s<0:
        section('Leg',rust,[(37,12,1,6.6,7.1),(41,12,0,6.7,7.3)],8,4)
    section('Arm',skin,[(78,34,-17,3.2,3.4),(86,34,-14,3.7,4),
            (100,31,-5,5.6,5.6),(109,29,0,4.2,4.7),(118,27,1,4.6,5),
            (127,26,1,5.4,6.6),(135,24,1,5.1,6.4),(142,22,0,7.6,8.1),
            (148,21,0,6.6,7),(151,20,0,3,3)])
    line('Arm',skin,[(29,-4,110,.4),(27,-4,119,2.7),(26,-5,127,3),(24,-4,137,.8)])
    line('Arm',tendon,[(35,-19,76,.4),(36,-15,87,.9),(35,-8,99,2.3),(32,-2,109,.55)])
    line('Arm',skin,[(32,-19,78,.4),(31,-15,88,1.4),(30,-10,100,2),(28,-4,108,.5)])
    line('Arm',blood,[(27,-7,124,.1),(28,-6.8,118,.37),(30,-5,110,.22),
                      (31,-11,100,.42),(34,-14,93,.25),(33,-17,86,.07)],4)
    section('Palm',skin,[(68,35,-21,2.7,5),(75,35,-20,3.5,5.4),(81,34,-16,3,3.5)],7)
    for i in range(4):
        y = -26+i*3
        z = 57+abs(i-1)*1.75
        line('Palm',skin,[(34,y+1,73,1.35),(36,y,68,1.27),
                          (36.5,y+(i-1)*1.5,z+4,1.05),(33,y+(i-1)*1.75,z,.45)],4)
        line('Palm',tendon,[(36.6,y,69,.15),(38,-22+i*1.8,74,.38),(37,-17,79,.14)],3)
    line('Palm',skin,[(34,-23,76,1.6),(31,-27,71,1.6),(29,-28,65,.66)])
    if s>0:
        section('Arm',cloth,[(88,34,-13,5,5.8),(91,33,-11,5.3,6),
                            (96,32,-8,6.1,6.6)],9,5)


def weights(name, side, p):
    z = p.z
    def blend(a,b,low,high):
        f = motion.smooth((z-low)/(high-low))
        return {a:1-f, b:f}
    if name == 'Palm':
        return {'Hand'+side:1}
    if name == 'Arm':
        if z < .94:
            return blend('Hand'+side,'Forearm'+side,.74,.83)
        if z < 1.28:
            return blend('Forearm'+side,'UpperArm'+side,1.02,1.16)
        return blend('UpperArm'+side,'Clavicle'+side,1.38,1.51)
    if name in ('Shoe','Sole'):
        return {'Foot'+side:1}
    if name == 'Leg':
        if z < .32:
            return blend('Foot'+side,'Shin'+side,.105,.18)
        if z < .76:
            return blend('Shin'+side,'Thigh'+side,.44,.58)
        return blend('Thigh'+side,'Hips',.86,1)
    if name == 'Neck':
        if z > 1.56:
            return blend('Neck','Head',1.56,1.65)
        return blend('Chest','Neck',1.48,1.56)
    if z < 1.17:
        return blend('Hips','Spine',1.02,1.16)
    return blend('Spine','Chest',1.17,1.36)


bpy.ops.object.select_all(action='DESELECT')
for i,obj in enumerate(parts):
    name = obj.name.split('.')[0]
    side = '.L' if sum(v.co.x for v in obj.data.vertices)>0 else '.R'
    for v in obj.data.vertices:
        assignment = {'Head':1} if i<head_end else weights(name,side,v.co)
        for joint,w in assignment.items():
            if w > 0:
                group = obj.vertex_groups.get(joint) or obj.vertex_groups.new(name=joint)
                group.add([v.index],w,'REPLACE')
    obj.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
body = bpy.context.object
body.name = body.data.name = 'Runner'
assert all(abs(sum(g.weight for g in v.groups)-1)<1e-5 for v in body.data.vertices)
print('TRIANGLES',sum(len(p.vertices)-2 for p in body.data.polygons))
# Stain torn edges and the injured shoulder without a new texture.
# Keep color neutral everywhere else, including the shared Walker maps.
colors = body.data.color_attributes.new(name='Wear', type='BYTE_COLOR', domain='POINT')
body.data.color_attributes.active_color = colors
for v in body.data.vertices:
    colors.data[v.index].color = (1,1,1,1)
for face in body.data.polygons:
    if body.data.materials[face.material_index] != rust:
        continue
    for i in face.vertices:
        x,y,z = body.data.vertices[i].co
        edge = motion.smooth((1.16-z)/.16) if z>.7 else .35
        wound = motion.smooth((z-1.29)/.22)*motion.smooth((x+.05)/.18)
        stain = min(.91, .55*edge+.7*wound+random.uniform(-.2,.43))
        colors.data[i].color = tuple(min(1,1-stain*k) for k in (.9,1.06,1.03))+(1,)
rig = skeleton()
rig.name = rig.data.name = 'RunnerRig'
bpy.ops.object.mode_set(mode='EDIT')
for s,side in [(1,'.L'),(-1,'.R')]:
    shoulder = (.21*s,0,1.43)
    elbow = (.29*s,0,1.09)
    wrist = (.34*s,-.17,.78)
    hip = (.085*s,.04,.96)
    knee = (.12*s,-.04,.51)
    ankle = (.12*s,.04,.11)
    for name,a,b in [('Clavicle',(.04*s,0,1.47),shoulder),('UpperArm',shoulder,elbow),
                     ('Forearm',elbow,wrist),('Hand',wrist,(.35*s,-.23,.63)),
                     ('Thigh',hip,knee),('Shin',knee,ankle),('Foot',ankle,(.12*s,-.13,.04))]:
        joint = rig.data.edit_bones[name+side]
        joint.head,joint.tail = a,b
bpy.ops.object.mode_set(mode='OBJECT')
body.parent = rig
body.modifiers.new('Skin','ARMATURE').object = rig
# Use the Walker quaternion baker in this isolated Blender process.
motion.FPS = 24*stride.BAKE
motion.LENGTH = {k: v*stride.BAKE for k,v in stride.LENGTH.items()}
motion.pose = stride.pose
motion.animate(rig,body)
scene.frame_set(1)
scene.frame_end = motion.LENGTH['Idle']
scene.render.filepath = '//runner-render.png'
# Show the same vertex stains in the editable scene as in GLB viewers.
node = rust.node_tree.nodes.new('ShaderNodeVertexColor')
node.layer_name = 'Wear'
node.location = (-760,200)
mix = rust.node_tree.nodes.new('ShaderNodeMixRGB')
mix.blend_type = 'MULTIPLY'
mix.inputs[0].default_value = 1
mix.location = (-430,200)
base = rust.node_tree.nodes['Principled BSDF'].inputs['Base Color']
mix.inputs[1].default_value = base.default_value
rust.node_tree.links.new(node.outputs[0],mix.inputs[2])
rust.node_tree.links.new(mix.outputs[0],base)
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'runner.blend'),compress=True)
# glTF multiplies COLOR_0 automatically. Keep the constant base factor.
rust.node_tree.links.remove(base.links[0])
bpy.ops.export_scene.gltf(filepath=str(HERE/'runner.glb'), use_selection=True,
    export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_animation_mode='ACTIONS', export_frame_range=False, export_force_sampling=True,
    export_animations=True, export_optimize_animation_size=True,export_skins=True)
