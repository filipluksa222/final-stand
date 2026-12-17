"""Build the Ordinary Brute. All sculpture coordinates are centimeters, front -Y."""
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
    # The upstream programs write their own assets on import.
    tree = ast.parse(path.read_text())
    tree.body = [f for f in tree.body if isinstance(f, ast.FunctionDef) and f.name in names]
    assert len(tree.body) == len(names)
    exec(compile(tree, str(path), 'exec'), globals())


definitions(V2/'generate.py', {'mesh', 'loft', 'cord', 'finish'})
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
canvas = finish('Quarry canvas', (.21,.096,.029))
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


# Square cranium, a scooped nasal bridge and a heavy underbite. Remove
# the front band entirely between rows 3 and 4. Keep the actual boundary
# for a continuous return into the palate, cheek walls and floor.
rows = [
    (181, 1, -30, 6, 8), (183, 1, -30, 10, 13), (186, 1, -30, 12, 15),
    (189, .7, -29, 13, 16), (197, 0, -28, 12, 15), (201, 0, -26, 14, 15),
    (205, 0, -25, 13, 14), (209, -.4, -25, 14, 16), (215, -.7, -24, 14, 15),
    (220, -1, -23, 11, 12), (223, -2, -23, 6, 7)]
verts, faces = [], []
N = 16
for j, (z, x, y, w, d) in enumerate(rows):
    for i in range(-8, 8):
        a = i*math.tau/N
        px = x+w*math.sin(a)
        py = y-d*math.cos(a)
        pz = z
        if abs(i) <= 3 and j in (3, 4):
            px = x+3.45*i
            py -= abs(i)**2*.36
            pz += (1.3 if j == 3 else -.65)*abs(i) + .43*i
        verts.append((px, py, pz))
        if j and not (j == 4 and -3 <= i < 3):
            k = (j-1)*N+8+i
            l = (j-1)*N+(9+i)%N
            faces.append((k,l,l+N,k+N))
faces += [tuple(reversed(range(N))),tuple(range(len(verts)-N,len(verts)))]
mesh('Skull', skin, verts, faces, True)
paint(lambda i,p: bruise if i//N in (3,4,6) or p.x>5 and p.z>209 else ash)

lower = verts[3*N+5:3*N+12]
upper = verts[4*N+5:4*N+12]
border = lower + upper[::-1]
walls, quads = [], []
for j,(width, height, depth) in enumerate([(1,1,0),(.93,.88,2),(.84,1.04,5),(.57,.84,8),(.29,.51,11)]):
    for i,(x,y,z) in enumerate(border):
        walls.append((x*width,y+depth+(abs(x)/10)**2*j*.45,193+(z-193)*height))
        if j:
            k = (j-1)*14+i
            l = (j-1)*14+(i+1)%14
            quads.append((k,l,l+14,k+14))
for i in range(6):
    quads.append((56+i,57+i,68-i,69-i))
mesh('Mucosa',wet,walls,quads,True)
paint(lambda i,p: [wine,red,(.21,.04,.05),(.068,.01,.024),(.009,.002,.006)][i//14])
for top, rim in enumerate([lower,upper]):
    name = 'Maxilla' if top else 'Mandible'
    sign = 1 if top else -1
    line(name,wet,[(x,y-.05,z+sign*.45,.45 if abs(x)>9 else .91) for x,y,z in rim],
         (.29,.09,.11),5)
    line(name,wet,[(x*.94,y+1.46,z-sign*.42,1.17) for x,y,z in rim],(.61,.21,.23),5)
    # Broken, blunted teeth follow the forward curve of the jaw.
    for i in range(-5,6):
        if (top,i) in [(0,3),(1,-2)]: continue
        x = i*1.53 + (.1 if top else .79)
        t = i*1.53/3.45
        a = math.floor(t)+3
        _, y, z = Vector(rim[a]).lerp(Vector(rim[a+1]),t-math.floor(t))
        y += 1.15
        h = (3.15 if abs(i)==4 else random.uniform(1.65,2.77)) + .45*top
        levels = [(z+sign*.17,x,y,.95,.8),(z-sign*h,x+.09*i,y-.49,.47 if abs(i)!=4 else .18,.35)]
        mass(name,enamel,levels[::-1] if top else levels,4,
             lambda k,p: bone if (k<5)==bool(top) else (.36,.29,.21))
mass('Mandible',wet,[(187,1,-37,4,4),(189,1,-37,6,5),(190.8,1,-36,4,4)],8,(.29,.075,.088))
line('Mandible',wet,[(1,-41,189.5,.15),(1,-38,190.4,.28),(0,-34,190,.1)],wine)
# Sunken nostrils, cartilage and split brow. The right eye is nearly buried.
mass('Bridge',skin,[(198,0,-42,2,1.5),(199,-.5,-42,4,2.7),(202,-1,-41,2.5,4.2),
                    (208,0,-39,1.6,2)],7,bruise)
for s in [-1,1]:
    def face(path,mat=skin,tint=ash,n=4):
        line('Feature',mat,mirror(s,path),tint,n)
    face([(1.1,-43.9,199,.36),(2,-44,200,.79),(3.3,-43,199.5,.35)],wet,black)
    face([(1,-41,205,.6),(4,-39.4,205,3.54),(8,-37.4,205.6,3),(11,-34,206,.3)],wet,black,7)
    eye = 1.06 if s>0 else .69
    face([(2.6,-42.5,204.6,.09),(5.5,-42.15,205,eye),(7.7,-40.7,205.8,.23)],
         enamel,white if s>0 else (.65,.45,.32),6)
    if s>0:
        face([(5,-43.11,204.5,.21),(5.3,-43.22,205,.46),(5.5,-43.1,205.5,.22)],wet,black)
    face([(1,-42,205.7,1),(4,-41,208,2.76),(9,-38,210,3.65 if s<0 else 2.45),
          (13,-31,209,1.4)],skin,ash,7)
    face([(2,-42,204,.42),(5,-42,203.65,.88),(9,-38.9,205,.69),(11,-35,207,.21)],skin,bruise,5)
    face([(4,-40,201,.59),(9,-37,202,2.47),(12,-32,202,2),(12,-26,200,.6)],skin,ash,6)
    face([(3,-43,200,.39),(6,-40.7,199,1.08),(10,-36,196,1.15),(11,-34,191,.2)])
    face([(10,-37,194,.47),(12,-33,191,1.18),(13,-28,198,1.6),(13,-26,202,.29)],wet,red)
    face([(14,-25,196,1),(15,-25,201,2.3),(14,-25,205,1.2)],skin,bruise,5)
    face([(14,-27,199,.32),(15,-27,202,1),(14,-26,204,.23)],wet,wine)
    face([(1,-41,207,.35),(2,-40,211,.92),(3,-37.4,215,.15)])
line('Split',wet,[(-4,-32,219,.1),(-6,-37.5,214,.73),(-7,-41,209,1.1),
                  (-6,-42,206,.48),(-8,-40,203,.32),(-11,-37,201,.12)],wine)
for i in range(3):
    face([(-8,-40+i*.33,211+i,.1),(-6,-41+i*.65,210+i,.42),(-5,-41+i*.61,209+i,.1)],wet,scar,3)
# Raised scar tissue around the split temple.
for j in range(3):
    line("Split",skin,[(-9-j,-33,209,.17),(-10-j,-34+j,213,1.12),
                      (-7-j,-33+j,218,1.26),(-5-j,-29,221,.23)],bruise,3)
head_end = len(parts)
print('Head',count())

# Barrel rib cage and an overgrown left trapezius that buries the neck.
mass('Body',skin,[(103,0,4,22,17),(119,0,4,24,19),(130,0,2,27,21),
     (141,0,1,29,21),(155,0,0,37,23),(166,0,0,42,24),(177,2,1,40,22),
     (185,4,4,32,19),(193,6,6,23,14),(198,8,7,13,9)],12,ash)
mass('Neck',skin,[(169,1,-7,23,15),(180,0,-10,19,12),
                  (194,0,-14,14,10),(204,0,-18,10,8)],10,bruise)
for s in [-1,1]:
    def muscle(path,tint=ash,n=5,mat=skin):
        line('Body',mat,mirror(s,path),tint,n)
    mass('Body',skin,[(150,s*14,-15,8,5),(154,s*15,-18,14,8),(161,s*16,-19,16,10),
        (169,s*17,-16,16,10),(178+4*s,s*20,-8,13,8)],8,ash if s<0 else bruise)
    for i in range(2):
        mass('Body',skin,[(127+i*11,s*7,-15-i,6,3),(133+i*11,s*7,-17-i,8,5),
                           (140+i*11,s*7,-16-i,7,4)],6,ash)
    muscle([(1,-22,171,1),(14,-21,174,3),(25,-15,177+3*s,4),(40,-4,175+4*s,2)])
    muscle([(2,17,139,1),(13,19,158,7),(23,16,173,9),(34,9,175+4*s,3)])
    muscle([(2,22,165,1),(10,22,178,5),(17,14,191+4*s,7),(13,5,195+s*2,2)])
    line('Neck',skin,mirror(s,[(3,-24,172,1),(10,-24,181,3.8),(13,-23,196,2)]),ash,5)
    muscle([(3,-23,164,.17),(10,-29,161,.63),(17,-28,165,.81),(23,-25,163,.22)],wine,3,wet)
    muscle([(9,-14,125,.4),(21,-15,137,3),(27,-14,149,2.4),(28,-9,156,.21)])
for i in range(6):
    z = 152+i*7
    y = 22+2*math.sin(i*.86)-max(0,i-3)*2
    mass('Body',skin,[(z-4,0,y-1,2,2),(z,0,y,3.5,4),(z+4,0,y-1,2,2)],4,bruise)
# Denuded pectoral fascia, fanning up into the deltoid.
for i in range(6):
    line('Body',wet,[(8+i*2,-24,157-i*.5,.16),(16+i*1.6,-28+i*.8,165-i*.6,1.52),
          (23+i,-23+i*.9,173-i*.55,1.89),(35+i,-10,182-i,.35)],
         [scar,wine,red,red,wine,scar][i],4)
for i in range(3):
    line('Body',wet,[(-24,-19,171-i*4,.08),(-15,-28,166-i*4,.61),
          (-6,-26,159-i*4,.47),(-1,-23,153-i*4,.14)],scar if i==1 else wine,3)
print('Torso',count())

# Clenched palms with curled, individually tapered fingers. Scale only the
# infected side about its wrist. Arms use a different rest height per side.
for s in [-1,1]:
    h = 4*s
    r = 1.18 if s>0 else .92
    def arm(rows, mat=skin, tint=ash, n=8, torn=0):
        mass('Arm',mat,[(z+h,s*x,y,w*r,d*r) for z,x,y,w,d in rows],n,tint,torn)
    def vein(path,mat=skin,tint=ash,n=4):
        line('Arm',mat,[(s*x,y,z+h,w*r) for x,y,z,w in path],tint,n)
    arm([(85,54,-20,8,8),(95,54,-16,9,10),(110,53,-9,12,15),(119,52,-4,11,14),
         (128,51,0,9,10),(139,49,1,12,15),(149,46,1,13,16),
         (158,44,0,12,15),(168,42,-1,16,17),(177,40,-1,16,16),
         (185,38,0,12,12),(189,36,0,6,6)],tint=bruise if s>0 else ash)
    vein([(49,-7,127,2),(48,-12,138,6),(45,-12,149,7),(42,-10,162,2)],n=6)
    vein([(47,8,129,1),(47,13,143,6),(44,12,158,5),(40,8,173,2)],n=5)
    vein([(54,-26,86,1),(54,-21,99,4),(51,-18,115,5),(50,-10,124,1)],n=5)
    vein([(61,-23,86,.74),(63,-16,103,4),(63,-6,115,4),(58,0,126,.66)])
    vein([(49,-14*r,149,.14),(48,-17*r,140,.9),(50,-8*r,129,.64),
          (54,-18*r,114,.93),(57,-22*r,106,.62),(56,-23,93,.19)],wet,wine)
    if s>0:
        for i in range(4):
            vein([(31+4*i,-5,183,.55),(42+4*i,-14+i,180,3.8),
                 (46+i*3,-18+2*i,171,3.1),(49+i*2,-13,155+i,.34)],
                 wet if i in (0,1) else skin,red if i<2 else ash,5)
        for i in range(3):
            vein([(45+i*3,-5,185,.15),(49+i*3,-15+i,180,1.1),
                  (54+i*3,-15+i*3,170,.92),(56+i,-8,155,.1)],wet,scar if i==1 else wine)
    else:
        arm([(93,54,-17,11,12),(104,53,-12,14,16),(115,52,-6,13,16)],canvas,lambda i,p: (.28,.22,.21) if i<10 else ash,10,7)
        arm([(104,53,-12,14.4,16.3),(108,53,-10,14.65,16.85)],enamel,hem)
    def fist(x,y,z):
        return (s*(54+x*r), -20+y*r, 85+h+z*r)
    mass('Hand',skin,[(pz,px,py,w*r,d*r) for x,y,z,w,d in [
        (0,-8,-16,7,10),(0,-7,-12,9,12),(0,-5,-5,9,11),(0,0,3,7,8)]
        for px,py,pz in [fist(x,y,z)]],8,bruise)
    def digit(path,mat=skin,tint=ash,n=4):
        line('Hand',mat,[(*fist(x,y,z),w*r) for x,y,z,w in path],tint,n)
    for i in range(4):
        y = -16+i*5.45
        z = -21+1.6*abs(i-1)
        digit([(5,y+2,-9,2.6),(6,y,-15,3.42),(3,y,z,3.1),(-4,y,z,2.94),(-6,y,z+5,2.4)])
        digit([(6,y,-16,.25),(9,y,-13,1.14),(8,y*.56,-6,.73),(5,y*.35,1,.28)],
              wet,scar if i%2 else red,3)
    digit([(-3,-13,-2,3.8),(-7,-17,-8,4.1),(-9,-15,-14,3.5),(-9,-8,-17,2.3)],n=6)
print('Arms',count())

# Shredded industrial coveralls rolled down to the belt.
mass('Pants',cloth,[(94,0,4,23,16),(108,0,4,29,20),(121,0,4,25,19)],12)
mass('Belt',leather,[(113,0,4,29,21),(120,0,4,27,21)],12)
mass('Belt',enamel,[(114,-4,-17,6,2),(119,-4,-17,6,2)],6,(.37,.31,.23))
# An uneven, open hem. Pull the tears into the waist, leaving
# the dirty inner belt visible in the gaps.
rag = []
for j,(z,w,d) in enumerate([(119,31,24),(124,29,23),(128,29,23)]):
    for i in range(24):
        a = i*math.tau/24
        fold = random.uniform(-1.5,1.5)
        drop = [0,4,5,16,2,1,7,0,4,2,15,9,3,4,0,7,1,2,12,16,7,2,4,0][i]
        rag.append(((w+fold)*math.sin(a),3-(d+fold)*math.cos(a),z+fold-(drop if j==0 else 0)))
mesh('Rags',canvas,rag,[(i,i//24*24+(i+1)%24,i//24*24+(i+1)%24+24,i+24)
                        for i in range(48)])
paint(lambda i,p: tuple(v*random.uniform(.52,1) for v in
                        ((.31,.24,.21) if i<24 else ash)))
for s in [-1,1]:
    def leg(rows,mat=cloth,n=8,tint=white,torn=0):
        mass('Leg',mat,[(z,s*x,y,w,d) for z,x,y,w,d in rows],n,tint,torn)
    def shoe(rows,mat=leather,n=10,tint=white):
        mass('Boot',mat,[(z,s*23,y,w,d) for z,y,w,d in rows],n,tint)
    shoe([(0,-3,10,19),(4,-3,10.5,19.5)],wet,10,black)
    shoe([(3,-3,10.4,19.5),(10,-3,10,19),(15,1,9.3,14),(18,4,9,10),(24,4,9,10)])
    shoe([(18,4,9.7,11),(22,4,10,11)],cloth)
    leg([(18,23,4,8,9),(31,23,2,10,11),(44,23,1,11,13),
         (53,22,-6,9,11),(60,22,-8,11,13),(69,21,-7,12,12),
         (80,19,-2,14,16),(92,17,1,16,18),(105,15,4,15,18),(113,14,4,13,16)],
        skin if s>0 else cloth)
    if s>0:
        leg([(73,20,-5,15,16),(87,18,0,16,18),(102,15,4,17,19),(113,14,4,14,17)],cloth,10,white,16)
        line('Leg',wet,[(19,-20,63,.3),(22,-21,58,1.3),(25,-17,52,1.7),(25,-12,40,.1)],red)
        line('Leg',skin,[(27,-17,62,.4),(29,-12,50,2),(29,-9,40,2.8),(26,-6,22,.58)],ash)
    else:
        leg([(34,23,2,10.7,12.7),(38,23,1,11,13.2)],enamel,10,ochre)
        leg([(50,22,-6,10,13),(55,22,-8,12,14),(61,22,-8,12,14)],leather)
    for i in range(3):
        line('Leg',cloth,mirror(s,[(6,-8,102-i*6,1),(17,-16,97-i*6,2),
                                  (28,-7,92-i*6,1)]),white,3)
print('Total',count())


def weights(name, side, p):
    z = p.z
    def blend(a,b,low,high):
        f = motion.smooth((z-low)/(high-low))
        return {a:1-f, b:f}
    if name == 'Hand':
        return {'Hand'+side:1}
    if name == 'Arm':
        z -= .04 if side=='.L' else -.04
        if z < 1:
            return blend('Hand'+side,'Forearm'+side,.81,.94)
        if z < 1.53:
            return blend('Forearm'+side,'UpperArm'+side,1.18,1.39)
        return blend('UpperArm'+side,'Clavicle'+side,1.62,1.85)
    if name == 'Boot':
        return {'Foot'+side:1}
    if name == 'Leg':
        if z < .36:
            return blend('Foot'+side,'Shin'+side,.15,.27)
        if z < .82:
            return blend('Shin'+side,'Thigh'+side,.48,.69)
        return blend('Thigh'+side,'Hips',.94,1.14)
    if name == 'Neck':
        if z > 1.85:
            return blend('Neck','Head',1.85,2.01)
        return blend('Chest','Neck',1.72,1.85)
    if z < 1.33:
        return blend('Hips','Spine',1.13,1.31)
    return blend('Spine','Chest',1.33,1.56)


bpy.ops.object.select_all(action='DESELECT')
for i,obj in enumerate(parts):
    name = obj.name.split('.')[0]
    side = '.L' if sum(v.co.x for v in obj.data.vertices)>0 else '.R'
    for v in obj.data.vertices:
        if i<head_end:
            # The throat stretches across the bite. Both rims follow the
            # same rigid transforms as their respective gum and teeth.
            jaw = float(name=='Mandible')
            if name=='Mucosa':
                jaw = float(v.index%14<7)
            if name=='Skull':
                jaw = float(v.index//N<=3)*motion.smooth((-v.co.y-.16)/.12)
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
body.name = body.data.name = 'Brute'
assert all(abs(sum(g.weight for g in v.groups)-1)<1e-5 for v in body.data.vertices)
rig = skeleton()
rig.name = rig.data.name = 'BruteRig'
bpy.ops.object.mode_set(mode='EDIT')
joints = rig.data.edit_bones
for name,a,b in [('Hips',(0,.04,1.10),(0,.04,1.26)),('Spine',(0,.04,1.26),(0,0,1.53)),
                 ('Chest',(0,0,1.53),(0,-.09,1.80)),('Neck',(0,-.09,1.80),(0,-.23,1.95)),
                 ('Head',(0,-.23,1.95),(0,-.23,2.20))]:
    joints[name].head,joints[name].tail = a,b
jaw = joints.new('Jaw')
jaw.parent = joints['Head']
jaw.head,jaw.tail = (0,-.265,1.97),(0,-.42,1.86)
for s,side in [(1,'.L'),(-1,'.R')]:
    shoulder = (.41*s,0,1.73+.04*s)
    elbow = (.51*s,0,1.28+.04*s)
    wrist = (.54*s,-.20,.85+.04*s)
    hip = (.15*s,.04,1.10)
    knee = (.22*s,-.08,.59)
    ankle = (.23*s,.04,.14)
    for name,a,b in [('Clavicle',(.06*s,0,1.76),shoulder),('UpperArm',shoulder,elbow),
                     ('Forearm',elbow,wrist),('Hand',wrist,(.54*s,-.29,.68+.04*s)),
                     ('Thigh',hip,knee),('Shin',knee,ankle),('Foot',ankle,(.23*s,-.22,.04))]:
        joint = joints[name+side]
        joint.head,joint.tail = a,b
bpy.ops.object.mode_set(mode='OBJECT')
body.parent = rig
body.modifiers.new('Skin','ARMATURE').object = rig
motion.FPS = 24*stride.BAKE
motion.LENGTH = {k: v*stride.BAKE for k,v in stride.LENGTH.items()}
motion.pose = stride.pose
motion.animate(rig,body)
scene.frame_set(1)
scene.frame_end = motion.LENGTH['Idle']
scene.render.filepath = '//brute-render.png'
# Show pigment in Blender. Restore the original node links on export,
# since glTF already multiplies the base color by COLOR_0.
restore = []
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
    restore.append((tree,base,source))
    if source:
        tree.links.new(source,mix.inputs[1])
    else:
        mix.inputs[1].default_value = base.default_value
    tree.links.new(node.outputs[0],mix.inputs[2])
    tree.links.new(mix.outputs[0],base)
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'brute.blend'),compress=True)
for tree,base,source in restore:
    tree.links.remove(base.links[0])
    if source:
        tree.links.new(source,base)
bpy.ops.export_scene.gltf(filepath=str(HERE/'brute.glb'), use_selection=True,
    export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_animation_mode='ACTIONS',
    export_frame_range=False, export_force_sampling=True, export_animations=True,
    export_optimize_animation_size=True,export_skins=True)
