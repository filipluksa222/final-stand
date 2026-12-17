"""Build the Ordinary Toxic. All sculpture coordinates are centimeters, front -Y."""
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

# Thin mottled membrane. Reuse the skin normal and carry uneven fluid
# color, inflamed edges and necrosis in the vertex channel.
sac = finish('Bile membrane', (.45,.394,.139))
shader(sac)['Roughness'].default_value = .46
tree = sac.node_tree
normal = tree.nodes.new('ShaderNodeNormalMap')
normal.inputs['Strength'].default_value = .36
tex = tree.nodes.new('ShaderNodeTexImage')
tex.image = next(n.image for n in skin.node_tree.nodes if n.type == 'TEX_IMAGE'
                 and n.image.colorspace_settings.name == 'Non-Color')
tex.location, normal.location = (-750, -300), (-460, -300)
tree.links.new(tex.outputs[0],normal.inputs['Color'])
tree.links.new(normal.outputs[0],shader(sac)['Normal'])
scar = (.67, .5, .42)
red = (.47, .12, .104)
wine = (.19, .035, .055)
black = (.024, .012, .018)
bone = (.51, .49, .38)
ash = (.87, .92, .57)
bruise = (.65, .42, .32)
white = (1, 1, 1)


# Omit buried end caps on tapered tendons and overlapping limb sections.
build_mesh = mesh
def mesh(name, mat, vertices, faces, smooth=False):
    if name in ('Arm','Leg','Body','Hand','Neck','Bursa','Feature','Split',
                'Ulcer','Mandible','Maxilla') and mat not in (sac,cloth) and len(faces)>3:
        if len(faces[-1])<=5 and mat!=enamel:
            faces = faces[:-2]
        elif name in ('Arm','Leg','Neck','Hand','Body','Bursa'):
            faces = faces[:-1]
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



def pigment(strength):
    return tuple(strength*c for c in (random.uniform(.63,.97),1,.38))


def blister(name, x, y, z, radius, length=1.12, n=6):
    # A skewed, pear-shaped dome with a cap of thin yellow tissue.
    if radius<5:
        n = 5
    profile = [(-.93,.44),(-.32,1),(.48,.84),(.94,.36)]
    if radius<3.6:
        profile = [(-.93,.36),(0,1),(.91,.42)]
    mass(name,sac,[(z+h*length*radius,x+h*radius*.18,y,w*radius,w*radius*.91)
                   for h,w in profile],n,
         lambda i,p: pigment([.032,.24,.63,.77][i//n]*random.uniform(.46,1)))


# Carve the Brute-style returning mouth into a narrower, canted skull.
rows = [
    (178, 2, -30, 4, 7), (182, 2, -30, 8, 12), (186, 1, -30, 12, 15),
    (189, .7, -29, 13, 16), (197, 0, -28, 12, 15), (201, 0, -26, 14, 15),
    (205, 0, -25, 13, 14), (209, -.4, -25, 14, 16), (215, -2, -24, 14, 15),
    (221, -3, -23, 11, 12), (224, -4, -23, 5, 6)]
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
            pz += (1.02 if j == 3 else -.52)*abs(i) + .65*i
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
for j,(width, height, depth) in enumerate([(1,1,0),(.91,.97,2),(.84,1.04,5),(.57,.84,8),(.29,.51,11)]):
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
        if (top,i) in [(0,3),(1,-2),(0,-4),(1,1)]: continue
        x = i*1.53 + (.1 if top else .79)
        t = i*1.53/3.45
        a = math.floor(t)+3
        _, y, z = Vector(rim[a]).lerp(Vector(rim[a+1]),t-math.floor(t))
        y += 1.15
        h = (3.15 if abs(i)==4 else random.uniform(1.65,2.77)) + .45*top
        levels = [(z+sign*.17,x,y,.95,.8),(z-sign*h,x+.09*i,y-.49,.47 if abs(i)!=4 else .18,.35)]
        mass(name,enamel,levels[::-1] if top else levels,4,
             lambda k,p: bone if (k<5)==bool(top) else (.25,.19,.12))
mass('Mandible',wet,[(187,1,-37,4,4),(189,1,-37,6,5),(191.4,1,-36,2,2.4)],8,(.21,.045,.066))
line('Mandible',wet,[(1,-41,189.5,.15),(1,-38,190.4,.28),(0,-34,190,.1)],wine)
# Sunken nostrils, cartilage and split brow. The right eye is nearly buried.
mass('Bridge',skin,[(198,0,-42,2,1.5),(199,-.5,-42,4,2.7),(202,-1,-41,2.5,4.2),
                    (208,0,-39,1.6,2)],7,bruise)
for s in [-1,1]:
    def face(path,mat=skin,tint=ash,n=4):
        line('Feature',mat,mirror(s,path),tint,n)
    face([(1.1,-43.9,199,.36),(2,-44,200,.79),(3.3,-43,199.5,.35)],wet,black)
    face([(1,-41,205,.6),(4,-39.4,205,3.54),(8,-37.4,205.6,3),(11,-34,206,.3)],wet,black,7)
    eye = 1.33 if s>0 else .36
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

for x,y,z,r in [(-9,-38,208,4.7),(-12,-34,213,3.8),(-12,-35,204,2.7),
                (-5,-41,205,1.8),(-8,-37,216,2),(-9,-39,201,1.1)]:
    blister('Orbit',x,y,z,r)
for k in range(3):
    line('Ulcer',wet,[(-4-k,-41,204,.14),(-8-k,-39,201,.68),
                     (-9-k,-38+k,198,.56),(-12,-32,193-k,.15)],red if k==1 else wine)
head_end = len(parts)
for obj in parts:
    for v in obj.data.vertices:
        x,y,z = v.co
        v.co = (.71*x+.024,.73*y-.006,1.68+.746*(z-1.93))
print('Head',count())

# Concave sternum slung over a pendulous, off-center fluid sac.
mass('Body',skin,[(96,0,4,14,10),(108,0,4,17,13),(119,-1,3,18,14),
     (130,-1,1,18,15),(142,0,1,22,15),(151,0,2,24,14),
     (157,-2,3,20,13),(163,-5,4,12,10)],12,ash)
mass('Neck',skin,[(146,0,-3,14,10),(154,0,-6,12,10),
                 (165,2,-11,8,7),(174,2,-16,7,6)],9,bruise)
for s in [-1,1]:
    line('Neck',skin,mirror(s,[(1,-13,144,.4),(6,-14,152,2.1),(8,-16,166,.9)]),ash,5)
    line('Body',skin,mirror(s,[(0,-13,146,.37),(12,-12,151,1.9),(23,-5,151,1)]),ash,5)
    line('Body',skin,mirror(s,[(1,15,134,.8),(11,14,147,4),(20,9,153,3)]),bruise)
    for i in range(3):
        line('Body',skin,mirror(s,[(3,-13,145-i*4,.23),(11,-12,144-i*4,1.75),
             (17,-8,142-i*4,1.8),(19,-4,139-i*4,.3)]),ash)

# Smooth radial sections, with dark blood vessels following the surface.
belly = [(95,3,-8,9,9),(99,4,-10,15,15),(107,5,-11,19,19),
         (115,5,-10,20,20),(124,4,-8,19,18),(132,3,-7,15,14),(139,1,-6,10,9)]
def membrane(i,p):
    band = i//14
    if band in (0,1,6) or i%14 in (7,8,9,10):
        return (.096,.037,.063)
    return pigment([0,0,.26,.45,.32,.12,0][band]*random.uniform(.34,1))
mass('Bursa',sac,belly,14,membrane)

def vessel(path, color):
    points = []
    for i,angle,width in path:
        z,x,y,w,d = belly[i]
        # Intersect radial ray with the polygonal section to seat each branch.
        half = math.pi/14
        r = math.cos(half)/math.cos(angle%(2*half)-half)
        points.append((x+w*r*math.sin(angle),y-d*r*math.cos(angle),z,width))
    line('Bursa',wet,points,color,4)

vessel([(6,-.38,1),(5,-.41,1.3),(4,-.14,.86),(3,-.24,.57),(2,-.68,.22),(1,-.77,.05)],wine)
vessel([(4,-.14,.63),(3,.13,.38),(2,.18,.1)],wine)
vessel([(5,-.41,.84),(4,-.82,.57),(3,-.88,.18)],red)
vessel([(1,.21,.9),(2,.51,.73),(3,.56,.52),(4,.94,.13)],wine)
vessel([(2,.51,.55),(3,.33,.15),(4,.42,.08)],wine)
vessel([(1,1.48,.5),(2,1.44,.36),(3,1.13,.6),(4,1.07,1.04),(5,.94,.5)],red)
vessel([(1,-1.23,.52),(2,-1.29,.93),(3,-1.04,.33),(4,-1.28,.13)],wine)
for b in [(13,-21,124,6),(20,-16,118,4.7),(18,-17,125,2.2),
          (10,-23,130,2.6),(14,-25,115,2),(4,-28,109,1.5)]:
    blister('Bursa',*b)

# Burst shoulder seam, tissue stretching over the scapula into the neck.
for b in [(-14,6,161,10.7),(-22,5,157,7),(-8,10,154,8),(-15,-4,159,5.6),
          (-11,-7,155,3),(-19,-8,154,3.8),(-13,15,147,4.6),
          (-18,13,150,2.3),(-7,16,139,3.2),(-5,15,133,1.8)]:
    blister('Body',*b)
for j in range(4):
    line('Body',wet,[(-4-j,-11,141,.2),(-11-j*2,-11,149,1.6),
          (-14-j*2,-9,155,1.08),(-15-j*2,-4,163,.22)], [wine,red,scar,wine][j])
line('Body',wet,[(-19,12,153,.5),(-15,16,160,.8),(-12,14,167,.52),
                 (-11,9,172,.2)],wine)
print('Trunk',count())

# Ripped blue-grey work shirt. The uneven panels gape around the abdomen.
dye = (.32,.85,.85)
grid = []
for j,(z,y,w,d,start,end) in enumerate([
        (94,3,23,17,1.41,1.06),(108,3,25,18,1.52,1.1),(123,2,25,18,1.48,1.04),
        (137,1,25,17,1.02,.92),(149,1,27,17,.42,1.48),
        (155,1,24,15,.53,1.94),(159,1,17,12,1.08,2.29)]):
    for i in range(17):
        a = start+(math.tau-start-end)*i/16
        f = random.uniform(-1.3,1.3)
        drop = random.uniform(4,17) if not j and i%2 else 0
        grid.append(((w+f)*math.sin(a),y-(d+f)*math.cos(a),z+f-drop))
mesh('Smock',cloth,grid,[(i,i+1,i+18,i+17) for i in range(102) if i%17!=16],True)
paint(lambda i,p: (.28,.18,.09) if i<17 or i%17 in (0,16) else dye)
for k in (0,1,16):
    line('Smock',enamel,[(*p,.34 if k==1 else .63) for p in grid[k::17]],
         (.46,.52,.41) if k==1 else (.12,.21,.23),3)
# Ragged, stained reflective tape across the back of the smock.
for j in [2,3]:
    strip = []
    for k in range(4,14):
        a,b = (Vector(grid[17*i+k]) for i in [j,j+1])
        for frac in (.46,.56):
            x,y,z = a.lerp(b,frac)
            strip.append((x*1.018,y*1.019,z))
    mesh('Tape',enamel,strip,[(i,i+2,i+3,i+1) for i in range(0,18,2)
                             if i!=12 and (j!=3 or i<10)])
    paint(lambda i,p: (.12,.17,.12) if i<9 else (.07,.05,.03))
mass('Pants',cloth,[(88,0,4,15,11),(97,0,4,19,14),(106,0,4,17,12)],10)
mass('Belt',leather,[(98,0,4,19,14),(103,0,4,18,14)],10)
for s in (-1,1):
    def section(name,mat,rows,n=8,torn=0):
        mass(name,mat,[(z,s*x,y,w,d) for z,x,y,w,d in rows],n,
             ash if mat==skin else white,torn)
    mass('Boot',wet,[(0,s*14,-1,6.6,15),(2.6,s*14,-1,7,15.4)],10,black)
    section('Boot',leather,[(2,14,-1,7,15.4),(7,14,-1,6.8,15),(12,14,3,6,9),
                            (19,14,4,6,7)],9)
    section('Boot',cloth,[(16,14,4,6.3,7.4),(19,14,4,6.4,7.6)])
    section('Leg',skin if s<0 else cloth,[(15,14,4,5,5),(26,14,3,5.6,6),
            (38,14,0,7,8),(47,14,-4,6,6.5),(54,14,-6,7.4,8.2),(61,13,-4,7,8),
            (75,12,0,10,11),(88,10,3,10.5,12),(101,9,4,10,11)],9)
    if s<0:
        section('Leg',cloth,[(59,13,-4,8.1,10),(74,12,0,11,12),
                             (88,10,3,11,13),(101,9,4,11,12)],10,11)
        line('Leg',skin,[(-16,-11,53,.3),(-18,-7,43,2),(-17,-5,34,2),(-15,0,18,.4)],ash)
        line('Leg',wet,[(-10,-12,55,.2),(-13,-12,48,.71),(-13,-8,39,.32),(-11,-4,29,.1)],wine)
    else:
        section('Leg',leather,[(44,14,-3,7,8),(50,14,-6,8,9)])
        mass('Leg',enamel,[(25,14,3,6,7),(28,14,3,6,7)],8,(.15,.18,.13))
    for i in range(3):
        line('Leg',cloth,mirror(s,[(4,-5,91-i*6,.3),(12,-10,86-i*6,1.45),
                                  (21,-4,81-i*6,.5)]),white,3)
    section('Arm',skin,[(81,36,-16,3.6,4),(92,35,-11,4.4,5),(104,34,-5,6.4,7.1),
            (114,32,0,5,5.4),(125,30,1,5.4,6.8),(136,28,1,6.2,7),
            (143,26,0,6.5,7.4),(150,24,0,8.2,9),(156,22,0,7.2,7.4),(159,21,0,4,4)])
    line('Arm',skin,mirror(s,[(29,-4,115,.4),(29,-5,127,3),(26,-5,136,3),(24,-5,145,.8)]),ash)
    line('Arm',skin,mirror(s,[(38,-18,81,.5),(39,-13,95,1.8),(39,-7,105,2.2),(36,-2,113,.3)]),ash)
    line('Arm',wet,mirror(s,[(29,-7,125,.2),(32,-5,114,.62),(33,-12,104,.87),
                           (36,-15,94,.48),(35,-19,84,.2)]),wine)
    if s>0:
        mass('Arm',cloth,[(130,29,1,8.5,10.5),(142,26,0,8,10),
                           (151,24,0,10,11),(159,20,1,6,7)],10,dye,10)
    else:
        for b in [(-27,-5,145,4),(-30,-6,140,2),(-33,-9,106,3.4),(-37,-11,101,2)]:
            blister('Arm',*b)
    section('Hand',skin,[(70,37,-21,3.2,5.5),(76,37,-20,4,6.1),(84,36,-15,3.4,4)],7)
    for i in range(4):
        y = -26+i*3.1
        z = 57+abs(i-1)*1.75
        line('Hand',skin,mirror(s,[(36,y+1,75,1.5),(38,y,69,1.49),
                           (39,y+(i-1)*1.5,z+4,1.15),(35,y+(i-1)*1.75,z,.51)]),bruise)
    line('Hand',skin,mirror(s,[(35,-23,78,1.8),(32,-27,73,1.9),(30,-28,67,.71)]),ash)
print('Total',count())


def weights(name, side, p):
    z = p.z
    def blend(a,b,low,high):
        f = motion.smooth((z-low)/(high-low))
        return {a:1-f, b:f}
    if name == 'Bursa':
        return {'Sac':1}
    if name == 'Hand':
        return {'Hand'+side:1}
    if name == 'Arm':
        if z < .96:
            return blend('Hand'+side,'Forearm'+side,.76,.88)
        if z < 1.37:
            return blend('Forearm'+side,'UpperArm'+side,1.04,1.26)
        return blend('UpperArm'+side,'Clavicle'+side,1.43,1.58)
    if name == 'Boot':
        return {'Foot'+side:1}
    if name == 'Leg':
        if z < .36:
            return blend('Foot'+side,'Shin'+side,.14,.23)
        if z < .82:
            return blend('Shin'+side,'Thigh'+side,.44,.63)
        return blend('Thigh'+side,'Hips',.86,1.02)
    if name == 'Neck':
        if z > 1.56:
            return blend('Neck','Head',1.56,1.68)
        return blend('Chest','Neck',1.45,1.56)
    if z < 1.23:
        return blend('Hips','Spine',1.01,1.19)
    return blend('Spine','Chest',1.23,1.42)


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
                jaw = float(v.index//N<=3)*motion.smooth((-v.co.y-.12)/.085)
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
body.name = body.data.name = 'Toxic'
assert all(abs(sum(g.weight for g in v.groups)-1)<1e-5 for v in body.data.vertices)
rig = skeleton()
rig.name = rig.data.name = 'ToxicRig'
bpy.ops.object.mode_set(mode='EDIT')
joints = rig.data.edit_bones

for name,a,b in [('Hips',(0,.04,1),(0,.04,1.14)),('Spine',(0,.04,1.14),(0,0,1.39)),
                 ('Chest',(0,0,1.39),(0,-.06,1.54)),('Neck',(0,-.06,1.54),(.024,-.17,1.69)),
                 ('Head',(.024,-.17,1.69),(.024,-.17,1.89))]:
    joints[name].head,joints[name].tail = a,b
jaw = joints.new('Jaw')
jaw.parent = joints['Head']
jaw.head,jaw.tail = (.024,-.20,1.71),(.024,-.31,1.63)
sac_joint = joints.new('Sac')
sac_joint.parent = joints['Spine']
sac_joint.head,sac_joint.tail = (0,0,1.19),(0,-.19,1.19)
for s,side in [(1,'.L'),(-1,'.R')]:
    shoulder = (.24*s,0,1.50)
    elbow = (.32*s,0,1.14)
    wrist = (.36*s,-.16,.81)
    hip = (.09*s,.04,1)
    knee = (.14*s,-.06,.54)
    ankle = (.14*s,.04,.12)
    for name,a,b in [('Clavicle',(.04*s,0,1.51),shoulder),('UpperArm',shoulder,elbow),
                     ('Forearm',elbow,wrist),('Hand',wrist,(.37*s,-.22,.66)),
                     ('Thigh',hip,knee),('Shin',knee,ankle),('Foot',ankle,(.14*s,-.16,.04))]:
        joint = joints[name+side]
        joint.head,joint.tail = a,b
bpy.ops.object.mode_set(mode='OBJECT')
body.parent = rig
body.modifiers.new('Skin','ARMATURE').object = rig
motion.FPS = 24*stride.BAKE
motion.LENGTH = {k: v*stride.BAKE for k,v in stride.LENGTH.items()}
motion.pose = stride.pose
motion.animate(rig,body)
stride.pressure(rig)
scene.frame_set(1)
scene.frame_end = motion.LENGTH['Idle']
scene.render.filepath = '//toxic-render.png'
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
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'toxic.blend'),compress=True)

# Export the saved source through the same path used after manual edits.
import export_toxic
export_toxic.write(HERE)
