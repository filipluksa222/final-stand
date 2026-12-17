"""Elite Toxic. Adapted limb landmarks and foot geometry from Ordinary Toxic."""
from pathlib import Path
import sys
import math
import random

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent/'elite-tools')]
from sculpt import (skin, cloth, leather, enamel, wet, red, wine, scar, shader, finish,
                    parts, white, black, mesh, paint, mass, line, mirror, count, portrait, bind, bake, motion)
import stride
from mathutils import Vector


# Thin mottled membrane. Reuse the skin normal and carry uneven fluid
# color, inflamed edges and necrosis in the vertex channel.
sac = finish('Bile membrane', (.33,.31,.095))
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

ash = (.79,.83,.57)
bruise = (.58,.44,.28)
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



# Skewed narrow cranium. Keep the lesions above the cheek and clear of the bite.
portrait(-19,166,1.08,1.16,.96,-.24,1)
for b in [(-6,-26,178,3.54),(-8,-23,174,2.1),(-5,-27,181,1.7),(-8,-25,177,1.3)]:
    blister('Orbit',*b)
line('Lesion',wet,[(-4,-29,178,.15),(-5,-29,175,.42),(-7,-27,171,.6),
                   (-6,-28,169,.16)],wine)
head_end=len(parts)
print('Head',count())
# Concave sternum slung over a split abdominal wall.
mass('Body',skin,[(96,0,4,14,10),(108,0,4,17,13),(119,-1,3,18,14),
     (130,-1,1,18,15),(142,0,1,22,15),(151,0,2,24,14),
     (157,-2,3,20,13),(165,-6,4,12,10)],12,ash)
mass('Neck',skin,[(146,0,-3,14,10),(154,0,-6,12,10),
                 (165,2,-11,8,7),(174,2,-16,7,6)],9,bruise)
for s in [-1,1]:
    line('Neck',skin,mirror(s,[(1,-13,144,.4),(6,-14,152,2.1),(8,-16,166,.9)]),ash,5)
    line('Body',skin,mirror(s,[(0,-13,146,.37),(12,-12,151,1.9),(23,-5,151,1)]),ash,5)
    line('Body',skin,mirror(s,[(1,15,134,.8),(11,14,147,4),(20,9,153,3)]),bruise)
    for i in range(3):
        line('Body',skin,mirror(s,[(3,-13,145-i*4,.23),(11,-12,144-i*4,1.75),
             (17,-8,142-i*4,1.8),(19,-4,139-i*4,.3)]),ash)


# Two unequal vessels descend diagonally from the ribs. Follow the exact
# polygon boundary with branched cords so pressure moves vein and skin together.
def chamber(rows,n,phase):
    def membrane(i,p):
        band=i//n
        wear=.82+.17*math.sin(phase+i*1.7)
        if band in (0,6):
            return (.15,.069,.056)
        return pigment([0,.17,.43,.57,.45,.2,0][band]*wear)
    mass('Bursa',sac,rows,n,membrane)
    def branch(path,tint):
        pts=[]
        for j,a,r in path:
            z,x,y,w,d=rows[j]
            a+=phase
            half=math.pi/n
            ray=math.cos(half)/math.cos(a%(2*half)-half)
            pts.append((x+w*ray*math.sin(a),y-d*ray*math.cos(a),z,r))
        line('Bursa',wet,pts,tint)
    branch([(6,0,.7),(5,.1,1.02),(4,.28,.67),(3,.13,.41),(2,.32,.25),(1,.57,.06)],wine)
    branch([(4,.28,.48),(3,.54,.33),(2,.73,.11)],red)
    branch([(0,-.4,.15),(1,-.52,.62),(2,-.81,.32),(3,-.74,.22),(4,-.92,.1)],wine)
    branch([(5,.1,.56),(4,-.26,.39),(3,-.32,.08)],wine)
chamber([(90,9,-11,5,5),(95,11,-14,11,10),(105,12,-16,15,14),
         (114,12,-15,16,16),(124,11,-12,14,14),(132,8,-9,11,10),
         (141,4,-7,6,6)],12,.15)
chamber([(105,-8,-10,5,4),(109,-12,-12,9,10),(118,-14,-13,12,13),
         (129,-13,-13,13,13),(137,-11,-11,11,11),(143,-9,-9,7,8),
         (148,-8,-7,3,4)],10,-.27)
for b in [(-2,-22,115,5.1),(-5,-23,123,3.6),(14,-25,124,3.1),(21,-24,119,4.7),
          (23,-21,112,3.4),(-16,-23,132,3.5)]:
    blister('Bursa',*b)
# Stretched fascia crosses the cleft and branches into each abdominal lobe.
for j in range(3):
    line('Bursa',wet,[(-14,-24,133+j,.18),(-9,-25,126+j,1.05),
                      (-3,-23,120+j,1.25),(4,-28.5,114+j,.91),
                      (9,-29,107+j,.14)],(wine,scar,red)[j])
line('Bursa',wet,[(21,-19,101,.18),(19,-27,107,.67),(14,-31,114,.47),
                  (11,-30,119,.18)],wine)
# A burst shoulder seam exposes a high, backward-folded chain of lobes.
for b in [(-12,7,160,14,1.48),(-23,6,157,11,1.23),(-30,4,150,8),
          (-16,-3,161,9),(-21,-7,156,6),(-16,-9,150,4.2),
          (-5,14,154,10),(-1,17,142,8),(5,18,135,5),(-15,18,166,6.2)]:
    blister('Body',*b)
for j in range(3):
    line('Body',wet,[(-6-j,-11,139,.2),(-12-j*3,-12,151,1.4),
          (-15-j*3,-11,160,1.28),(-16-j*3,-5,168,.32)], [wine,red,scar][j])
line('Body',wet,[(-7,19,147,.15),(-10,22,157,1.3),(-16,23,165,.88),
                 (-14,18,171,.65),(-12,12,178,.21)],wine)
print('Trunk',count())

# Ripped blue-grey work shirt. The uneven panels gape around the abdomen.
dye = (.44,.62,.48)
grid = []
for j,(z,y,w,d,start,end) in enumerate([
        (83,3,24,17,1.62,1.34),(108,3,25,18,1.65,1.48),(123,2,25,18,1.46,1.59),
        (137,1,25,17,1.31,1.31),(149,1,27,17,.81,1.64),
        (155,1,24,15,.53,1.94),(159,1,17,12,1.08,2.29)]):
    for i in range(17):
        a = start+(math.tau-start-end)*i/16
        f = random.uniform(-1.3,1.3)
        drop = random.uniform(4,17) if not j and i%2 else 0
        grid.append(((w+f)*math.sin(a),y-(d+f)*math.cos(a),z+f-drop))
mesh('Smock',cloth,grid,[(i,i+1,i+18,i+17) for i in range(102) if i%17!=16],True)
paint(lambda i,p: (.28,.18,.09) if i<17 or i%17 in (0,16) else
      (.41,.33,.06) if (p.z>110 and abs(p.x+5)<9+4*math.sin(i)) else dye)
for k in (0,1,16):
    line('Smock',enamel,[(*p,.34 if k==1 else .63) for p in grid[k::17]],
         (.46,.52,.41) if k==1 else (.12,.21,.23),3)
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
    for i in range(1):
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
        for b in [(-30,-5,143,6),(-32,-6,137,3),(-36,-9,106,6.4),(-40,-11,101,4)]:
            blister('Arm',*b)
    section('Hand',skin,[(70,37,-21,3.2,5.5),(76,37,-20,4,6.1),(84,36,-15,3.4,4)],7)
    for i in range(4):
        y = -26+i*3.1
        z = 57+abs(i-1)*1.75
        line('Hand',skin,mirror(s,[(36,y+1,75,1.5),(38,y,69,1.49),
                           (39,y+(i-1)*1.5,z+4,1.15),(35,y+(i-1)*1.75,z,.51)]),bruise)
    line('Hand',skin,mirror(s,[(35,-23,78,1.8),(32,-27,73,1.9),(30,-28,67,.71)]),ash)
print('TRIANGLES',count())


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


rig,body = bind('EliteToxic',head_end,-19,166,1.16,weights)
joints = rig.data.edit_bones

for name,a,b in [('Hips',(0,.04,1),(0,.04,1.14)),('Spine',(0,.04,1.14),(0,0,1.39)),
                 ('Chest',(0,0,1.39),(0,-.06,1.54)),('Neck',(0,-.06,1.54),(0,-.17,1.69)),
                 ('Head',(0,-.17,1.69),(0,-.17,1.89))]:
    joints[name].head,joints[name].tail = a,b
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
bake(HERE,rig,body,stride)
