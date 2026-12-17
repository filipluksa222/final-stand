"""Elite Runner. Adapted limb landmarks and foot geometry from Ordinary Runner."""
from pathlib import Path
import sys
import math
import random

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent/'elite-tools')]
from sculpt import (skin, cloth, leather, enamel, wet, canvas, red, wine, scar, ash,
                    parts, mass, line, mirror, count, portrait, bind, bake, motion)
import stride

portrait(-19,161,1.02,1.04,.94,.18,-1)
# Short swept locks over a ragged scalp.
for i in range(-3,4):
    x = i*1.52
    z = 180.5-x*x*.11
    line('Hair',leather,[(x,-25,z-4,.92),(x,-20,z,1.35),(x-1,-12,z+1,1.5),
                         (x-2,-8+random.random()*4,z+random.uniform(-3,1.5),.08)])
head_end = len(parts)

mass('Torso',skin,[(96,0,4,13,9),(108,0,5,11,8),(117,0,5,10,8.5),
    (125,0,4,14,10),(134,0,2,17,11.5),(143,0,0,20,12),(149,0,0,18,11),
    (155,0,1,11,9),(158,0,0,6,6)],12)
mass('Neck',skin,[(146,0,0,12,10),(153,0,-5,8,8),(159,0,-11,6,7),
                   (165,0,-16,6.6,7)],10)
for s in [-1,1]:
    def trace(name,mat,path,tint=ash,n=4):
        line(name,mat,mirror(s,path),tint,n)
    trace('Neck',wet,[(2,-12,144,.3),(4,-12,152,1),(5,-16,157,1.3),(6,-18,163,.45)],scar)
    trace('Body',skin,[(0,-11.9,145,.5),(8,-11.5,148,1.2),(19,-5,148,.7)])
    mass('Chest', skin, [(134,s*8,-7,4,3),(137,s*8,-9,8,4),
                         (143,s*8,-9,9,4),(148,s*10,-6,6,3)],8)
    for i in range(4):
        trace('Body',skin,[(3+i,-7-i*.8,120+i*4,.2),(10+i,-4-i*.64,124+i*3.5,1.08),
                          (13+i,1,126+i*3.6,.65),(14+i,5,128+i*3.6,.12)])
    trace('Body',wet,[(3,-13,154,.08),(6,-12.1,148,.38),(11,-12.8,143,.55),
                        (7,-13.1,139,.32),(9,-10,135,.06)],red)
    # Displaced, overlapping scapulae pulled upwards by thick muscle cables.
    for j in range(2 if s<0 else 3):
        h = 158+j*3+4*s
        mass('Blade',skin,[(134,10*s,6,3,3),(143,(14+j*3)*s,6,6,7),
                           (h-6,(14+j*2)*s,10+j,5,5),(h,(13+j*3)*s,15+j,2.4,2.8),
                           (h+1,(12+j*3)*s,16+j,.7,1)],7,ash if j!=1 else scar)
        trace('Blade',wet,[(4,10,126,.25),(9+j*2,11,140,1.34),
                           (13+j*3,15+j,h-4,1.2),(12+j*3,16+j,h,.29)],scar if j else red)
    trace('Body',wet,[(7,-12,141,.2),(15,-8,147,1.54),(19,0,149,2.4),
                      (18,9,152,1.38),(16,14,157,.2)],wine,6)
for i in range(6):
    z = 129+i*5
    y = 14-i*.53
    mass('Spine',wet,[(z-4,0,y-3,1,2),(z,0,y,2,2.3),(z+3,0,y+1,1,1)],5,scar)

# Ragged jersey gathered at the waist, racing stripe down the exposed flank.
rust = (.7,.17,.065)
mass('Jersey',canvas,[(97,0,4,15,12),(108,0,5,14,11),(113,0,5,13,10)],12,rust,8)
for i in range(3):
    a = 1.36+i*.13
    line('Jersey',canvas if not i else enamel,[(math.sin(a)*w,y-math.cos(a)*w,z,r if not i else .32)
        for z,y,w,r in [(102,4,14,3),(117,5,12,3),(135,2,18.5,2.6),(145,0,20,2),
                         (151,1,19,.25)]],rust if not i else scar)
mass('Shorts',cloth,[(87,0,4,13,9),(97,0,4,16,11),(105,0,4,13,10)],10)
mass('Band',leather,[(99,0,4,16.3,12.4),(103,0,4,15,12.4)],10)
dark = leather
blood = tendon = wet
ivory = enamel
for s in [-1,1]:
    def limb(name,mat,path,n=4):
        trace(name,mat,path,red if mat==wet else ash,n)
    def section(name,mat,rows,n=8,torn=0):
        mass(name,mat,[(z,s*x,y,w,d) for z,x,y,w,d in rows],n,ash,torn)
    section('Sole',dark,[(0,12,-1,5.5,13.5),(2.3,12,-1,6,14)],10)
    section('Shoe',leather,[(2,12,-1,6,14),(6,12,-1,5.8,13.5),
                            (10,12,3,5,8),(14,12,4,4.9,6)],9)
    limb('Shoe',ivory,[(17.1,-4,4,.2),(17.65,1,6,.83),(16,7,9,.24)],4)
    section('Leg',skin,[(11,12,4,4,4),(20,12,4,3.6,4),(32,12,3,6.7,7.4),
            (39,12,.5,7.5,7.5),(45,12,-2,4.8,5.4),(51,12,-4,5.8,7.2),
            (57,11,-3,6,6.7),(67,10,0,7.4,8.4),(80,9,3,8.5,9),(94,8,4,8,9)],8)
    limb('Leg',tendon,[(13,0,13,.4),(15,-1,26,.78),(16,-3,37,1.5),(14,-7,48,.35)])
    limb('Leg',skin,[(11,7,16,.28),(11,8,26,1.2),(10,7,35,3.1),(10,4,43,.5)])
    limb('Leg',skin,[(14,-8,52,.35),(16,-6,62,2.1),(15,-3,74,2.6),(12,-2,82,.6)])
    limb('Leg',blood,[(11,-11,51,.1),(13,-9.6,48,.4),(12,-7,44,.3),(14,-5,39,.08)],4)

    section('Leg',cloth,[(78+5*s,9,2,10,11),(89,8,4,10,11),(98,7,4,9,11)],9,7)
    trace('Leg',wet,[(12,8,14,.36),(13,9,28,1.43),(13,10,36,2.43),(11,4,47,.3)],scar)
    trace('Leg',wet,[(15,-6,53,.28),(17,-3,64,2.2),(17,2,77,2.6),(14,3,85,.3)],scar)
    if s<0:
        mass('Leg',canvas,[(26,-12,4,6.4,7),(33,-12,3,7.3,8)],8,rust,3)
    section('Arm',skin,[(78,34,-17,3.2,3.4),(86,34,-14,3.7,4),
            (100,31,-5,5.6,5.6),(109,29,0,4.2,4.7),(118,27,1,4.6,5),
            (127,26,1,5.4,6.6),(135,24,1,5.1,6.4),(142,22,0,7.6,8.1),
            (148,21,0,6.6,7),(151,20,0,3,3)])
    limb('Arm',skin,[(29,-4,110,.4),(27,-4,119,2.7),(26,-5,127,3),(24,-4,137,.8)])
    limb('Arm',tendon,[(35,-19,76,.4),(36,-15,87,.9),(35,-8,99,2.3),(32,-2,109,.55)])
    limb('Arm',skin,[(32,-19,78,.4),(31,-15,88,1.4),(30,-10,100,2),(28,-4,108,.5)])
    limb('Arm',blood,[(27,-7,124,.1),(28,-6.8,118,.37),(30,-5,110,.22),
                      (31,-11,100,.42),(34,-14,93,.25),(33,-17,86,.07)],4)
    section('Palm',skin,[(68,35,-21,2.7,5),(75,35,-20,3.5,5.4),(81,34,-16,3,3.5)],7)
    for i in range(4):
        y = -26+i*3
        z = 57+abs(i-1)*1.75
        limb('Palm',skin,[(34,y+1,73,1.35),(36,y,68,1.27),
                          (36.5,y+(i-1)*1.5,z+4,1.05),(33,y+(i-1)*1.75,z,.45)],4)
        limb('Palm',tendon,[(36.6,y,69,.15),(38,-22+i*1.8,74,.38),(37,-17,79,.14)],3)
    limb('Palm',skin,[(34,-23,76,1.6),(31,-27,71,1.6),(29,-28,65,.66)])

    if s>0:
        trace('Arm',skin,[(36,-17,77,1.1),(38,-11,91,5.1),(36,-2,103,5.3),
                          (32,5,114,2.8),(31,6,117,.5)],scar,7)
        for j in range(3):
            trace('Arm',wet,[(36,-18,77,.18),(39+j,-14,90,1.2),
                             (39+j,-4,102,1.45),(32,4,114,.41)],red if j==1 else scar)
    else:
        mass('Arm',canvas,[(121,-27,1,6.7,7.6),(127,-26,1,6.5,7.2)],8,rust,4)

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



# Stain torn cotton and break up the warm fabric along its hem.
for obj in parts:
    if obj.data.materials[0] == canvas:
        for v in obj.data.vertices:
            fade = random.uniform(.26,.88) if v.co.z<1.05 else random.uniform(.48,1)
            obj.data.color_attributes.active_color.data[v.index].color = (*(c*fade for c in rust),1)

print('TRIANGLES',count())
rig, body = bind('EliteRunner',head_end,-19,161,1.04,weights)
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

bake(HERE,rig,body,stride)
