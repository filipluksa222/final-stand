"""Elite Runner choreography for the Walker action baker. Units are meters and degrees."""
from math import sin, cos, pi, tau, atan2, acos, radians
from mathutils import Matrix, Vector
from motion import rot, smooth

BAKE = 4  # keys per 24 Hz crowd sample
LENGTH = dict(Idle=44, Walk=22, Run=14, Attack=19, Hit=11, Stunned=34, Death=32)
# (speed in m/s, planted intervals)
GAITS = {'Walk':(1.65,11), 'Run':(4.5,4)}


def step(clip,u):
    speed, planted = GAITS[clip]
    frames = LENGTH[clip]
    distance = speed*frames/24
    stance = planted/frames
    f = max(0,(u-stance)/(1-stance))
    # Smooth return has the same belt velocity at both ends. The trailing
    # heel rises early while the knee drives forward under a tucked shin.
    y = .04+distance*(u-stance/2-smooth(f))
    if clip == 'Run':
        lift = sin(pi*f)**1.55*(.31+.14*sin(tau*f))
        # Roll over the leading edge of the sole for the final stance
        # interval. Hold that point on the moving ground through release.
        roll = smooth(u*frames-3)*(1-smooth(f/.4))
        pitch = 23*roll+sin(pi*f)*(34+43*sin(tau*f))*smooth((1-f)/.22)
        a = radians(23*roll)
        y -= .185*(1-cos(a))+.11*sin(a)
        lift += .185*sin(a)+.11*(cos(a)-1)
    else:
        lift = .115*sin(pi*f)**2
        pitch = 16*sin(tau*f)*sin(pi*f)
    return y,lift,pitch


def pose(rig, clip, t):
    bones = rig.data.bones
    delta = {}

    def place(name, rotation, shift=None):
        b = bones[name]
        parent = delta[b.parent.name] if b.parent else Matrix.Identity(4)
        head = b.head_local
        origin = parent @ head if shift is None else head+shift
        delta[name] = Matrix.Translation(origin) @ rotation @ Matrix.Translation(-head)

    phase = tau*t
    wave = sin(phase)
    gait = clip in GAITS
    run = clip=='Run'
    stun = clip=='Stunned'
    def ramp(a,b):
        return smooth((t-a)/(b-a))
    def pulse(a,b,c):
        return ramp(a,b)-ramp(b,c)
    wind = pulse(0,.20,7/19) if clip=='Attack' else 0
    strike = pulse(.20,7/19,.72) if clip=='Attack' else 0
    recoil = pulse(0,.18,.64) if clip=='Hit' else 0
    sag = pulse(.22,.58,1) if clip=='Hit' else 0
    dying = clip=='Death'
    fall = ramp(.24,.79) if dying else 0
    sink = ramp(.05,.81) if dying else 0
    buckle = pulse(.04,.31,.59) if dying else 0
    breath = (.72*wave+.28*sin(phase*3)) if clip=='Idle' else 0
    sway = (14*wave+4*sin(phase*3) if stun else 2*breath)
    lean = 30+4*breath + (19+5*sin(2*phase) if stun else 0)
    lean += -16*wind+12*strike-33*recoil+15*sag+12*buckle-121*fall
    twist = 9+4*breath+22*wind-16*strike+20*recoil-7*sag+7*buckle-9*fall
    depth = -.114+.013*breath-.063*strike-.045*wind-.08*sag-(.085+.018*wave if stun else 0)
    back = .05*wind+.023*strike+.07*recoil
    if gait:
        beat = cos(2*phase-tau*(4/14 if run else .5))
        lean = (41 if run else 32)+2.5*beat
        twist = (17 if run else 11)*cos(phase+.25)
        sway = (4 if run else 3)*wave
        depth = (-.172 if run else -.114) - (.045 if run else -.018)*beat
    if dying:
        depth = -.114-.7414*sink-.095*buckle+.024*pulse(.81,.87,.95)
        back = .73*sink
    place('Hips',rot(),Vector((0,back,depth)))
    place('Spine',rot(.64*lean-54.52*fall,.5*sway,.42*twist))
    torso = rot(lean,sway,twist)
    place('Chest',torso)
    nod = -lean*.80-6*run+3*breath+25*stun+9*sag-15*recoil
    if dying:
        nod = -24*(1-fall)+20*buckle+14*pulse(.4,.68,.84)-60*fall
    place('Neck',torso @ rot(nod*.5,0,-.22*twist))
    head = torso @ rot(nod,stun*17*cos(phase)+4*(1-fall),-twist*.73+6*breath)
    place('Head',head)
    place('Jaw',head @ rot(1.2+breath+10*strike+3*run+4*recoil+3*stun+2*fall))
    for s,side in [(1,'.L'),(-1,'.R')]:
        swing = -27+s*24-8*breath+(-17+s*15+27-s*24)*fall
        bend = -24+9*breath+5*fall
        spread = -15+7*fall
        if gait:
            drive = s*cos(phase+.51)
            swing = (-30 if run else -22)+(64 if run else 37)*drive
            bend = (-35 if run else -17)+(18 if run else 9)*drive
            spread = -9-6*drive
        if stun:
            swing = -18+9*s*sin(phase-.45)
            bend = -3-9*wave
        if s>0:
            swing += -54*wind-122*strike
            spread += -36*wind+5*strike
            bend += -42*wind+42*strike
        else:
            swing += -32*wind+47*strike
            spread -= 10*strike
        swing += 23*recoil+9*sag-42*buckle+(28.8-15*s)*fall
        spread += -24*recoil+6*fall
        bend += 39*fall-17*recoil
        clav = torso @ rot(0,0,-s*min(11,max(0,-swing*.12)))
        place('Clavicle'+side,clav)
        upper = clav @ rot(swing,s*spread)
        place('UpperArm'+side,upper)
        lower = upper @ rot(bend)
        place('Forearm'+side,lower)
        place('Hand'+side,lower @ rot(10*wave*(gait or stun)-17*wind+12*strike,-s*12))

        ankle_y, lift, pitch = -.15*s+.04, 0, 0
        if gait:
            ankle_y,lift,pitch = step(clip,(t+(.5 if s<0 else 0))%1)
        if dying:
            pitch = -78*fall
            lift = .11*(cos(radians(pitch))-1)-.085*sin(radians(pitch))
            ankle_y += (.11+.20*s)*sink
        # Solve the two rigid segments in the sagittal plane, retaining
        # the lateral offsets of the approved mesh.
        a = bones['Thigh'+side].head_local
        b = bones['Shin'+side].head_local
        c = bones['Foot'+side].head_local
        def length(v):
            return (v.y*v.y+v.z*v.z)**.5
        def angle(v):
            return atan2(v.y,-v.z)
        target = Vector((c.x,ankle_y,.11+lift)) - delta['Hips'] @ a
        l,m,d = length(b-a),length(c-b),length(target)
        def cosine(x):
            return acos(max(-1,min(1,x)))
        thigh = angle(target)-cosine((l*l+d*d-m*m)/(2*l*d))
        shin = angle(target)+cosine((m*m+d*d-l*l)/(2*m*d))
        place('Thigh'+side,Matrix.Rotation(thigh-angle(b-a),4,'X'))
        place('Shin'+side,Matrix.Rotation(shin-angle(c-b),4,'X'))
        place('Foot'+side,rot(pitch))
    return delta
