"""Shared Elite sculpture tools, adapted from the prototype generators. All sculpture coordinates are centimeters, front -Y."""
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



def definitions(path, names):
    # The upstream programs write their own assets on import.
    tree = ast.parse(path.read_text())
    tree.body = [f for f in tree.body if isinstance(f, ast.FunctionDef) and f.name in names]
    assert len(tree.body) == len(names)
    exec(compile(tree, str(path), 'exec'), globals())


definitions(V2/'generate.py', {'mesh', 'loft', 'cord', 'strip', 'finish'})
definitions(WALKER/'rig.py', {'skeleton'})
bpy.ops.wm.open_mainfile(filepath=str(V2/'walker.blend'))
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
random.seed(95)
parts = []
skin, cloth, leather, enamel, wet = [
    bpy.data.materials[n] for n in ('Blighted skin', 'Weathered cotton', 'Waxed leather',
                                  'Enamel', 'Sinew')]
for obj in list(scene.objects):
    if obj.type == 'MESH' and obj.name != 'Preview floor':
        bpy.data.objects.remove(obj, do_unlink=True)

# Vertex pigments multiply the recycled tiling maps. One satin finish for
# exposed muscle, veins, lips, scars, recessed sockets and the throat.
def shader(mat):
    return mat.node_tree.nodes['Principled BSDF'].inputs


shader(wet)['Base Color'].default_value = (.31, .135, .12, 1)
shader(wet)['Roughness'].default_value = .77
shader(enamel)['Base Color'].default_value = (.53, .42, .27, 1)
# A soot-stained workwear dye shares the cotton weave normal.
canvas = finish('Distressed canvas', (.34,.24,.14))
tree = canvas.node_tree
normal = tree.nodes.new('ShaderNodeNormalMap')
normal.inputs['Strength'].default_value = .85
tex = tree.nodes.new('ShaderNodeTexImage')
tex.image = next(n.image for n in cloth.node_tree.nodes if n.type == 'TEX_IMAGE'
                 and n.image.colorspace_settings.name == 'Non-Color')
tex.location, normal.location = (-750, -300), (-460, -300)
tree.links.new(tex.outputs[0],normal.inputs['Color'])
tree.links.new(normal.outputs[0],shader(canvas)['Normal'])
ochre = (.26, .17, .08)
hem = (.51, .43, .29)
scar = (.67, .5, .42)
red = (.47, .12, .104)
wine = (.19, .035, .055)
black = (.024, .012, .018)
bone = (.54, .52, .45)
ash = (.94, .94, .83)
bruise = (.71, .47, .45)
white = (1, 1, 1)


# Omit buried end caps on tapered tendons and overlapping limb sections.
build_mesh = mesh
def mesh(name, mat, vertices, faces, smooth=False):
    if name in ('Arm','Leg','Body','Hand','Neck') and mat == skin and len(faces)>3:
        if len(faces[-1])>=7 or name=='Hand':
            return build_mesh(name,mat,vertices,faces,smooth)
        faces = faces[:-2]
    return build_mesh(name,mat,vertices,faces,smooth)


def paint(rgb):
    obj = parts[-1]
    colors = obj.data.color_attributes.new(name='Wear', type='BYTE_COLOR', domain='POINT')
    obj.data.color_attributes.active_color = colors
    for v in obj.data.vertices:
        value = rgb(v.index, v.co*100) if callable(rgb) else rgb
        colors.data[v.index].color = (*value, 1)


def mass(name, mat, rows, n=8, tint=white, torn=0):
    loft(name, mat, rows, n, torn)
    paint(tint)


def line(name, mat, path, tint=white, n=4):
    cord(name, mat, path, n)
    paint(tint)


def mirror(s, path):
    return [(s*x, y, z, r) for x, y, z, r in path]


def count():
    return sum(len(f.vertices)-2 for p in parts for f in p.data.polygons)


def portrait(y0, z0, width, scale, jaw_width, tilt, scar_side):
    """Human head. Center on the bite, with a swept cheek plane and inset orbits."""
    start = len(parts)
    rows = [(-4.6,-4.7,3.2,4.6),(-3.7,-3.3,4.9,7),(-1.9,-2.8,5.9,7.3),
            (-.65,-2,6.35,8.65),(.62,-1.7,6.6,9.1),(2.5,-1,6.9,9.6),
            (4.8,-.4,7.55,9.5),(6.7,0,7.3,9),(8.2,.1,7.5,10.15),
            (11.4,.4,7.9,10.1),(14.6,.8,7.3,9.4),(17,1,5.7,7.5),(18.3,1,3.2,4)]
    ring = 20
    verts, faces = [], []
    for j,(z,y,w,d) in enumerate(rows):
        for i in range(-10,10):
            a = math.tau*i/ring
            x = w*math.sin(a)*(jaw_width if j<4 else 1)
            depth = y-d*math.cos(a)
            h = z
            if j in (3,4) and abs(i)<=2:
                x = i*1.33
                depth = y-d+.17*i*i
                h = z*(1-.18*i*i)+.055*i
            if j in (2,5,6,7,8) and 1<=abs(i)<=3:
                depth -= (.65 if j!=7 else .33)*abs(i)
            if j==6:
                h -= .42*abs(i)
            if j>8:
                x += (j-8)*tilt
            verts.append((x,depth,h))
            if j and not (j==4 and -2<=i<2):
                k = (j-1)*ring+10+i
                l = (j-1)*ring+(11+i)%ring
                faces.append((k,l,l+ring,k+ring))
    faces.extend([tuple(reversed(range(ring))),tuple(range(len(verts)-ring,len(verts)))])
    mesh('Skull',skin,verts,faces,True)
    paint(lambda i,p: bruise if i//ring in (3,4,7) or p.x*scar_side>4 else ash)
    # Continuous returns from cut edges, following the Ordinary Brute cavity method.
    lower, upper = [verts[j*ring+8:j*ring+13] for j in (3,4)]
    walls, quads = [], []
    for j,(w,h,d) in enumerate([(1,1,0),(.96,.95,.8),(.91,1.08,2),(.68,.92,4),(.38,.6,6)]):
        for i,(x,y,z) in enumerate(lower+upper[::-1]):
            walls.append((x*w,y+d,z*h))
            if j:
                k,l = (j-1)*10+i,(j-1)*10+(i+1)%10
                quads.append((k,l,l+10,k+10))
    quads.extend((40+i,41+i,48-i,49-i) for i in range(4))
    mesh('Throat',wet,walls,quads,True)
    paint(lambda i,p: [wine,(.15,.016,.02),(.044,.005,.009),(.012,.002,.004),(.002,.001,.002)][i//10])
    for top,rim in enumerate((lower,upper)):
        name = 'Maxilla' if top else 'Mandible'
        sign = 1 if top else -1
        line(name,wet,[(x,y+.025,z+sign*.09,.065 if abs(x)>2 else .16)
                       for x,y,z in rim],(.23,.18,.17))
        line(name,wet,[(x*.93,y+.64,z+sign*.12,.21) for x,y,z in rim],(.34,.12,.12))
        for i in range(-3,4):
            if (top,i)==(0,scar_side*2):
                continue
            x = i*.675+.08*sign
            y = -10.26+.098*x*x+random.uniform(-.06,.08)+.24*(1-top)
            z = sign*(.63-.052*x*x)+.035*x
            tip = z-sign*random.uniform(.32,.68)*(1-.078*abs(i))
            levels = [(z+sign*.11,x,y,.36,.25),(tip,x+.047*i,y-.05,.275,.14)]
            mass(name,enamel,levels[::-1] if top else levels,4,
                 lambda k,p: bone if (k<4)==bool(top) else (.27,.21,.17))
    mass('Bridge',skin,[(1.94,0,-10.65,.53,.42),(2.55,-.15,-11.43,1.22,1.09),
                         (3.17,-.23,-11.4,.92,1.21),(5.7,0,-9.6,.75,1.06),
                         (8.3,0,-9.54,.87,.82)],7,ash)
    for s in (-1,1):
        wounded = s==scar_side
        def arc(mat,path,tint=ash,n=4):
            line('Features',mat,mirror(s,path),tint,n)
        arc(skin,[(.5,-11.35,2.4,.46),(1.21,-10.81,2.46,.63),(1.45,-10.44,2.88,.27)])
        arc(wet,[(.57,-11.83,2.22,.09),(1.06,-11.43,2.28,.23),(1.44,-11.26,2.35,.04)],black)
        arc(skin,[(1.55,-10.65,2.45,.17),(2.48,-10.4,1.47,.36),(3.1,-9.7,.3,.16)])
        arc(skin,[(2.15,-9.52,4.6,.41),(4.46,-9.04,4.72,.94),(6.46,-7.2,4.4,.62),
                  (5.5,-6.7,1.1,.16)],bruise,5)
        arc(wet,[(.86,-9.42,6.36,.48),(2.86,-9.61,6.31,1.32),
                 (4.48,-8.7,6.66,1.12),(5.83,-7.28,7,.2)],(.056,.05,.06),6)
        arc(enamel,[(1.84,-10.64,6.15,.06),(3.08,-10.81,6.44,.28 if wounded else .48),
                    (4.48,-9.79,6.86,.04)],(.83,.48,.21) if wounded else (.92,.87,.63),6)
        arc(wet,[(2.98,-11.23,6.25,.04),(3.05,-11.26,6.47,.16),(3.12,-11.23,6.79,.05)],black)
        arc(skin,[(1.03,-9.98,5.99,.16),(2.9,-10.53,5.63,.37),
                  (4.21,-9.7,5.84,.32),(5.4,-8.53,6.84,.22)],bruise)
        arc(skin,[(.31,-9.68,7.74,.51),(1.55,-10.33,7.28,1.02),
                  (4.21,-9.94,7.93,1.21),(6.62,-7.36,8.07,.42)],ash,6)
        arc(skin,[(7,-.81,3.34,.34),(7.94,-1.31,4.7,.87),(8.09,-.6,7.61,1),
                  (7.14,.32,7.48,.61)],bruise)
        arc(wet,[(8.4,-1.84,4.51,.14),(8.77,-1.17,6.14,.43),(8.7,-.89,7.38,.14)],wine)
        if wounded:
            arc(wet,[(1.4,-9.43,13.4,.03),(2.83,-9.46,10.3,.23),(3.58,-10.91,8,.35),
                     (4.28,-10.16,6.16,.19),(4.64,-9.58,4.54,.26),(5.1,-8.73,2.1,.04)],red)
            arc(wet,[(6.85,-5.24,6.38,.25),(5.38,-8.19,3.65,.7),(4.17,-8.74,.8,.44),
                     (4.78,-7.27,-1.74,.11)],(.45,.31,.26))
    for obj in parts[start:]:
        for v in obj.data.vertices:
            x,y,z = v.co*100
            v.co = Vector((x*width,y0+y*scale,z0+z*scale))*.01
    return len(parts)


def bind(kind,head_end,y0,z0,scale,weights):
    bpy.ops.object.select_all(action='DESELECT')
    for i,obj in enumerate(parts):
        name = obj.name.split('.')[0]
        side = '.L' if sum(v.co.x for v in obj.data.vertices)>0 else '.R'
        for v in obj.data.vertices:
            if i<head_end:
                jaw = float(name=='Mandible')
                if name=='Throat':
                    jaw = float(v.index%10<5)
                if name=='Skull':
                    jaw = float(v.index//20<=3)*motion.smooth((y0-v.co.y*100)/(8*scale))
                assignment = {'Head':1-jaw,'Jaw':jaw}
            else:
                assignment = weights(name,side,v.co.copy())
            for joint,w in assignment.items():
                if w > 0:
                    group = obj.vertex_groups.get(joint) or obj.vertex_groups.new(name=joint)
                    group.add([v.index],w,'REPLACE')
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    body = bpy.context.object
    body.name = body.data.name = kind
    assert all(abs(sum(g.weight for g in v.groups)-1)<1e-5 for v in body.data.vertices)
    rig = skeleton()
    rig.name = rig.data.name = kind+'Rig'
    bpy.ops.object.mode_set(mode='EDIT')
    joints = rig.data.edit_bones
    jaw = joints.new('Jaw')
    jaw.parent = joints['Head']
    jaw.head,jaw.tail = (0,y0*.01,(z0+3*scale)*.01),(0,(y0-9*scale)*.01,z0*.01)
    return rig,body


def bake(directory,rig,body,stride):
    bpy.ops.object.mode_set(mode='OBJECT')
    body.parent = rig
    body.modifiers.new('Skin','ARMATURE').object = rig
    motion.FPS = 24*stride.BAKE
    motion.LENGTH = {k: v*stride.BAKE for k,v in stride.LENGTH.items()}
    motion.pose = stride.pose
    motion.animate(rig,body)
    if hasattr(stride, "pressure"):
        stride.pressure(rig)
    scene.frame_set(1)
    scene.frame_end = motion.LENGTH['Idle']
    scene.render.filepath = '//elite-render.png'
    # Show pigment in Blender. Restore the original node links on export,
    # since glTF already multiplies the base color by COLOR_0.
    for mat in body.data.materials:
        tree = mat.node_tree
        node = tree.nodes.new('ShaderNodeVertexColor')
        node.layer_name = 'Wear'
        node.location = (-760,400)
        mix = tree.nodes.new('ShaderNodeMixRGB')
        mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 1
        mix.location = (-430,200)
        base = shader(mat)['Base Color']
        source = base.links[0].from_socket if base.links else None
        if source:
            tree.links.new(source,mix.inputs[1])
        else:
            mix.inputs[1].default_value = base.default_value
        tree.links.new(node.outputs[0],mix.inputs[2])
        tree.links.new(mix.outputs[0],base)
    bpy.ops.wm.save_as_mainfile(filepath=str(directory/'elite.blend'),compress=True)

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
        filepath=str(directory/'elite.glb'), use_selection=True,
        export_vertex_color='ACTIVE', export_all_vertex_colors=True,
        export_animation_mode='ACTIONS', export_anim_slide_to_zero=True,
        export_frame_range=False, export_force_sampling=True, export_animations=True,
        export_optimize_animation_size=True, export_skins=True)


