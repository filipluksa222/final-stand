"""In-place clips. Pose in world axes, then convert to parent-relative rest space."""
from math import sin, cos, pi, tau, atan2, acos, radians
from mathutils import Matrix, Vector
import bpy

FPS = 24
LENGTH = dict(Idle=72, Walk=20, Run=16, Attack=28, Hit=14, Stunned=48, Death=38)
LOOPS = {'Idle','Walk','Run','Stunned'}


def smooth(t):
    t = min(1,max(0,t))
    return t*t*(3-2*t)


def rot(x=0,y=0,z=0):
    return Matrix.Rotation(radians(z),4,'Z') @ Matrix.Rotation(radians(y),4,'Y') @ Matrix.Rotation(radians(x),4,'X')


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
    gait = clip in ('Walk','Run')
    run = clip=='Run'
    stun = clip=='Stunned'
    def ramp(a,b):
        return smooth((t-a)/(b-a))
    def pulse(a,b,c):
        return ramp(a,b)-ramp(b,c)
    wind = pulse(0,.29,.49) if clip=='Attack' else 0
    strike = pulse(.29,.49,.95) if clip=='Attack' else 0
    recoil = pulse(0,.21,.76) if clip=='Hit' else 0
    sag = pulse(.22,.58,1) if clip=='Hit' else 0
    dying = clip=='Death'
    fall = ramp(.24,.79) if dying else 0
    sink = ramp(.05,.81) if dying else 0
    buckle = pulse(.04,.31,.59) if dying else 0
    breath = wave if clip=='Idle' else 0
    sway = (8*wave if stun else 1.7*breath)
    lean = 1.6*breath + (16+4*sin(2*phase) if stun else 0)
    lean += -12*wind+24*strike-19*recoil+11*sag+14*buckle-109*fall
    twist = 3*breath+24*wind-27*strike+20*recoil-7*sag+7*buckle
    depth = -.011+.008*breath-.05*strike-.035*wind-.06*sag-(.095+.017*wave if stun else 0)
    back = .05*wind-.11*strike+.07*recoil
    if gait:
        lean += (12 if run else 4)+2*sin(2*phase)
        twist = (14 if run else 9)*cos(phase)
        sway = (4 if run else 3)*wave
        depth = (-.117 if run else -.067) + (.022 if run else .023)*sin(2*phase-(2.3 if run else 1.57))
    if dying:
        depth = -.767*sink-.095*buckle+.024*pulse(.81,.87,.96)
        back = .73*sink
    place('Hips',rot(),Vector((0,back,depth)))
    place('Spine',rot(.64*lean-60*fall,.5*sway,.42*twist))
    torso = rot(lean,sway,twist)
    place('Chest',torso)
    nod = 3*breath+14*stun+6*sag-16*recoil-11*strike-9*run
    if dying:
        nod = 13*buckle+14*pulse(.4,.68,.84)-33*fall
    place('Neck',torso @ rot(nod*.5,0,-.22*twist))
    place('Head',torso @ rot(nod,stun*9*cos(phase),-twist*.73+4*breath))
    for s,side in [(1,'.L'),(-1,'.R')]:
        swing = -4-3*breath
        bend = -4+3*breath
        spread = 1
        if gait:
            swing = -10+(38 if run else 24)*s*cos(phase-.22)
            bend = (-30 if run else -6)+9*s*cos(phase)
        if stun:
            swing = 12+7*s*sin(phase-.45)
            bend = -4-6*wave
        if s>0:
            swing += -62*wind-97*strike
            spread += 42*wind-18*strike
            bend += -42*wind+23*strike
        else:
            swing += -32*wind+20*strike
            spread += 10*strike
        swing += 23*recoil+9*sag-42*buckle+(35.3 if s<0 else 33.65)*fall
        spread += 26*recoil+29*fall
        bend += 24*fall-17*recoil
        clav = torso @ rot(0,0,-s*min(11,max(0,-swing*.12)))
        place('Clavicle'+side,clav)
        upper = clav @ rot(swing,s*spread)
        place('UpperArm'+side,upper)
        lower = upper @ rot(bend)
        place('Forearm'+side,lower)
        place('Hand'+side,lower @ rot(6*wave*(gait or stun)-17*wind+12*strike))

        # Stance travels backwards at constant speed. Swing uses a cubic return
        # with matched end velocities and a smooth lift through toe-off.
        ankle_y, lift, pitch = s*.10, 0, 0
        if gait:
            u = (t + (.5 if s<0 else 0))%1
            stance = .375 if run else .5
            distance = 2.0 if run else 1.5
            f = max(0,(u-stance)/(1-stance))
            ankle_y = .04+distance*(u-stance/2-smooth(f))
            lift = .245*sin(pi*f)**1.35 if run else .125*sin(pi*f)**2
            pitch = (32 if run else 16)*sin(tau*f)*sin(pi*f)
        if dying:
            pitch = -78*fall
            lift = .11*(cos(radians(pitch))-1)-.10*sin(radians(pitch))
            ankle_y += (.09-.1*s)*sink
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


def animate(rig,body):
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.frame_start,scene.frame_end = 1,LENGTH['Idle']+1
    anim = rig.animation_data_create()
    for name,frames in LENGTH.items():
        action = bpy.data.actions.new(name)
        action.use_fake_user = True
        anim.action = action
        previous = {}
        for i in range(frames+1):
            delta = pose(rig,name,i/frames)
            for p in rig.pose.bones:
                rest = p.bone.matrix_local
                move = delta[p.name]
                if p.parent:
                    move = delta[p.parent.name].inverted() @ move
                local = rest.inverted() @ move @ rest
                q = local.to_quaternion()
                if p.name in previous and previous[p.name].dot(q)<0:
                    q.negate()
                previous[p.name] = q.copy()
                p.rotation_quaternion = q
                p.keyframe_insert('rotation_quaternion',frame=i+1)
                if not p.parent:
                    p.location = local.to_translation()
                    p.keyframe_insert('location',frame=i+1)
        for curve in action.fcurves:
            for key in curve.keyframe_points:
                key.interpolation = 'LINEAR'
        if name in LOOPS:
            action.use_cyclic = True
    anim.action = bpy.data.actions['Idle']
