"""Elite Brute. Adapted limb landmarks and foot geometry from Ordinary Brute."""
from pathlib import Path
import sys
import math
import random

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent/'elite-tools')]
from sculpt import (skin, cloth, leather, enamel, wet, canvas, red, wine, scar, ash,
                    parts, white, black, bruise, ochre, hem, mesh, paint, mass, line, mirror, count, portrait, bind, bake, motion)
import stride


# Broad ramus, receded hairline and scarred left orbit.
portrait(-27,193,1.51,1.32,1.12,-.22,1)
for s in (-1,1):
    line('Temple',skin,mirror(s,[(7,-36,199,1),(10,-32,204,2.1),
                                (9,-30,210,1.2),(6,-30,214,.14)]),bruise,5)
    line('Ear',wet,mirror(s,[(10,-31,202,.21),(11,-29,200,.91),
                             (10,-30,197,.76),(8,-33,195,.21)]),wine)
head_end = len(parts)
print('Head',count())

# Raised shoulder girdle, hypertrophied pectorals and a split sternum.
mass('Body',skin,[(103,0,4,22,17),(119,0,4,25,19),(130,0,2,28,21),
     (141,0,1,32,21),(155,0,0,42,23),(166,0,0,46,24),(177,2,1,44,22),
     (187,4,4,36,19),(197,8,6,26,14),(205,13,7,17,8)],12,ash)
mass('Neck',skin,[(169,1,-7,26,17),(180,0,-12,21,15),
                  (194,0,-17,15,12),(201,0,-22,8,7)],10,bruise)
for s in [-1,1]:
    def muscle(path,tint=ash,n=5,mat=skin):
        line('Body',mat,mirror(s,path),tint,n)
    mass('Body',skin,[(146,s*16,-15,9,6),(151,s*17,-20,16,10),(161,s*18,-21,18,12),
        (171,s*19,-17,18,12),(179+4*s,s*23,-9,16,10)],9,ash if s<0 else bruise)
    for i in range(2):
        mass('Body',skin,[(123+i*11,s*8,-15-i,7,5),(129+i*11,s*8,-17-i,9,7),
                           (137+i*11,s*8,-16-i,8,4)],6,ash)
    muscle([(1,-22,171,1),(14,-25,176,4),(25,-18,179+3*s,5),(40,-4,175+4*s,2)])
    muscle([(2,17,139,1),(13,19,158,7),(23,16,173,9),(34,9,175+4*s,3)])
    muscle([(2,22,165,1),(10,22,178,5),(17,14,191+4*s,7),(13,5,195+s*2,2)])
    line('Neck',wet,mirror(s,[(3,-27,172,1),(10,-25,181,2.52),(8,-21,196,.68)]),scar,5)
    muscle([(9,-14,125,.4),(21,-15,137,3),(27,-14,149,2.4),(28,-9,156,.21)])
    for i in range(3):
        muscle([(3,-23,153+i*3,.2),(13,-32,155+i*4,1.3),(25,-30,162+i*4,1.62),
                (36,-16,179+i*2,.24)],wine if i==1 else red,4,wet)
    muscle([(2,-21,143,.22),(4,-26,154,1),(3,-26,166,1.6),(6,-26,179,.4)],scar,4,wet)

# A bank of ridged dermal plates caps the left trapezius, sloping to one elbow.
def callus(i,p):
    return [(.26,.17,.14),(.48,.35,.29),(.85,.76,.62),(.96,.93,.84)][i//8]
for i,(x,y,z,r) in enumerate([(18,4,199,15),(32,1,195,18),(46,0,185,18),(55,0,174,14)]):
    mass('Body' if i<2 else 'Arm',skin,[(z-16,x-5,y,r,r*.94),(z-5,x,y,r*1.1,r*1.24),
                  (z+6,x+2,y,r*.92,r),(z+11,x+1,y,r*.44,r*.61)],8,callus)
    line('Body' if i<2 else 'Arm',wet,[(x-6,y-r*.8,z-10,.35),(x-2,y-r*1.21,z-4,2.1),
         (x+7,y-r,z+1,1.3),(x+9,y-r*.48,z+3,.16)],scar if i%2 else red)
for i in range(4):
    mass('Body',skin,[(147+11*i,0,21,3,2),(152+11*i,0,22,5,5),(158+11*i,0,19,3,3)],5,scar)
print('Torso',count())

# Clenched palms with curled, individually tapered fingers. Scale only the
# infected side about its wrist. Arms use a different rest height per side.
for s in [-1,1]:
    h = 4*s
    r = 1.34 if s>0 else 1.14
    def arm(rows, mat=skin, tint=ash, n=7, torn=0):
        mass('Arm',mat,[(z+h,s*x,y,w*r,d*r) for z,x,y,w,d in rows],n,tint,torn)
    def vein(path,mat=skin,tint=ash,n=4):
        line('Arm',mat,[(s*x,y,z+h,w*r) for x,y,z,w in path],tint,n)
    arm([(85,54,-20,8,8),(95,54,-16,9,10),(110,53,-9,12,15),(119,52,-4,11,14),
         (128,51,0,9,10),(139,49,1,12,15),(149,46,1,13,16),
         (158,44,0,12,15),(168,42,-1,16,17),(177,40,-1,16,16),
         (185,38,0,12,12),(189,36,0,6,6)],tint=bruise if s>0 else ash)
    vein([(49,-7,127,2),(48,-12,138,6),(45,-12,149,7),(42,-10,162,2)],n=6)
    vein([(49,-14*r,149,.14),(48,-17*r,140,.9),(50,-8*r,129,.64),
          (54,-18*r,114,.93),(57,-22*r,106,.62),(56,-23,93,.19)],wet,wine)

    # Double bellies of the extensors, compressed by the tattered cuff.
    arm([(85,57,-19,7,8),(98,59,-14,13,13),(113,58,-6,14,15),
         (124,56,1,11,11),(131,55,4,6,7)],tint=scar if s<0 else bruise)
    for j in range(2):
        vein([(56+j*3,-28,88,.43),(59+j*4,-28+j*2,102,2.2),
              (59+j*4,-23+j*2,115,2.35),(55+j*4,-10,126,.36)],wet,scar if j!=1 else red)
    if s<0:
        arm([(139,49,1,14,17),(150,46,1,15,18),(160,44,0,14,17)],canvas,
             lambda i,p: (.21,.12,.08) if i<10 else (.43,.25,.13),10,9)
        arm([(148,47,1,15.2,18.3),(152,46,0,15.3,18.4)],enamel,hem)
    else:
        for i in range(2):
            arm([(89+10*i,64,-15+5*i,7,9),(98+10*i,67,-12+5*i,9,10),
                 (104+10*i,69,-8+5*i,6,8),(108+10*i,68,-7+5*i,3,4)],skin,callus,8)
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
mass('Belt',enamel,[(114,-4,-17,6,2),(119,-4,-17,6,2)],5,(.37,.31,.23))

# Shredded bib hanging from the unmutated shoulder.
for j in range(2):
    line('Body',canvas,[(-29+j*5,9,177,3),(-31+j*5,-3,183,4),
         (-30+j*5,-22,174,3.6),(-25+j*5,-32,161,4.1),(-23+j*5,-23,146,3.4),
         (-20+j*5,-17,120,4)],(.39,.21,.095) if j==0 else (.25,.16,.085),5)
mass('Rags',canvas,[(94,0,4,32,23),(105,0,4,33,23),(114,0,4,30,22)],14,
     lambda i,p: (.13,.07,.05) if i<14 else (.29,.16,.075),17)
for s in [-1,1]:
    def leg(rows,mat=cloth,n=8,tint=white,torn=0):
        mass('Leg',mat,[(z,s*x,y,w*1.13,d*1.08) for z,x,y,w,d in rows],n,tint,torn)
    def shoe(rows,mat=leather,n=8,tint=white):
        mass('Boot',mat,[(z,s*23,y,w,d) for z,y,w,d in rows],n,tint)
    shoe([(0,-3,10,19),(4,-3,10.5,19.5)],wet,10,black)
    shoe([(3,-3,10.4,19.5),(10,-3,10,19),(15,1,9.3,14),(18,4,9,10),(24,4,9,10)])
    shoe([(18,4,9.7,11),(22,4,10,11)],cloth)
    leg([(18,23,4,8,9),(31,23,2,10,11),(44,23,1,11,13),
         (53,22,-6,9,11),(60,22,-8,11,13),(69,21,-7,12,12),
         (80,19,-2,14,16),(92,17,1,16,18),(105,15,4,15,18),(113,14,4,13,16)],
        skin if s>0 else cloth)
    if s>0:
        leg([(73,20,-5,15,16),(87,18,0,16,18),(102,15,4,17,19),(113,14,4,14,17)],cloth,8,white,16)
        line('Leg',wet,[(19,-20,63,.3),(22,-21,58,1.3),(25,-17,52,1.7),(25,-12,40,.1)],red)
        line('Leg',skin,[(27,-17,62,.4),(29,-12,50,2),(29,-9,40,2.8),(26,-6,22,.58)],ash)
    else:
        leg([(34,23,2,10.7,12.7),(38,23,1,11,13.2)],enamel,8,ochre)
        leg([(50,22,-6,10,13),(55,22,-8,12,14),(61,22,-8,12,14)],leather)
print('TRIANGLES',count())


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


rig,body = bind('EliteBrute',head_end,-27,193,1.32,weights)
joints = rig.data.edit_bones
for name,a,b in [('Hips',(0,.04,1.10),(0,.04,1.26)),('Spine',(0,.04,1.26),(0,0,1.53)),
                 ('Chest',(0,0,1.53),(0,-.09,1.80)),('Neck',(0,-.09,1.80),(0,-.23,1.95)),
                 ('Head',(0,-.23,1.95),(0,-.23,2.20))]:
    joints[name].head,joints[name].tail = a,b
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
bake(HERE,rig,body,stride)
