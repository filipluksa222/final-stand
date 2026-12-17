"""Elite Toxic choreography for the Walker action baker. Units are meters and degrees."""
from math import sin, cos, pi, tau, atan2, acos, radians
from mathutils import Matrix, Vector
from motion import rot, smooth

BAKE = 3  # keys per 24 Hz crowd sample
LENGTH = dict(Idle=70, Walk=20, Run=16, Attack=36, Hit=19, Stunned=51, Death=47)
# The server has a single chase speed. Vary cadence and suspension, not velocity.
GAITS = {'Walk':(2.2,11), 'Run':(2.2,7)}


def step(clip,u):
    speed, planted = GAITS[clip]
    frames = LENGTH[clip]
    distance = speed*frames/24
    stance = planted/frames
    f = max(0,(u-stance)/(1-stance))
    y = .04+distance*(u-stance/2-smooth(f))
    run = clip=='Run'
    # Roll onto the front tip over the last two contact frames, then
    # keep the trailing heel up as the shin clears the ground.
    roll = smooth((u*frames-planted+2)/2)*(1-smooth(f/.62))
    pitch = (27 if run else 16)*roll
    lift = (.206 if run else .109)*sin(pi*f)**2
    a = radians(pitch)
    y -= .20*(1-cos(a))+.12*sin(a)
    lift += .20*sin(a)+.12*(cos(a)-1)
    return y,lift,pitch+sin(pi*f)**2*(10 if run else 6)*sin(tau*f)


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

    impact = 12/LENGTH['Attack']
    wind = pulse(0,.198,impact) if clip=='Attack' else 0
    strike = pulse(.198,impact,.91) if clip=='Attack' else 0
    follow = pulse(impact,.46,.79) if clip=='Attack' else 0
    recoil = pulse(0,.21,.71) if clip=='Hit' else 0
    sag = pulse(.19,.57,1) if clip=='Hit' else 0
    dying = clip=='Death'
    fall = ramp(.29,.77) if dying else 0
    sink = ramp(.09,.74) if dying else 0
    buckle = pulse(.02,.31,.59) if dying else 0
    bounce = pulse(.77,.83,.94) if dying else 0
    # Double catch in the breath. The infected side twitches before the head.
    catch = (pulse(.22,.28,.34)+.59*pulse(.41,.45,.51)) if clip=='Idle' else 0
    if stun:
        catch = pulse(.1,.14,.22)+pulse(.53,.58,.67)+.7*pulse(.73,.76,.81)
    breath = .76*wave+.24*sin(phase*3)**3 if clip=='Idle' else 0
    sway = (12*wave if stun else 3*breath)
    sway += 7*catch+9*(1-fall-strike)+4*stun*sin(phase*4)
    lean = 17-4*breath+(17+6*sin(2*phase) if stun else 0)
    lean += -22*wind+7*strike+10*follow-26*recoil+13*sag+29*buckle-103*fall+4*bounce
    twist = -4+3*breath+35*wind-7.6*strike-7*follow+29*recoil-9*sag+10*buckle+4*fall
    depth = -.066+.019*breath-.056*strike-.045*wind-.09*sag-(.12+.03*wave if stun else 0)
    back = .08*wind-.05345*strike+.07*recoil
    if gait:
        back = 0 if run else -.039
        beat = cos(2*phase-.97)
        lean = (31 if run else 19)+3*beat
        twist = (16 if run else 12)*cos(phase-.11)
        sway = 7+(8 if run else 10)*wave-4*cos(phase*2)
        depth = (-.132 if run else -.149) - (.048 if run else .031)*beat
    if dying:
        depth = -.066-.7341*sink-.127*buckle+.025*bounce+.028*pulse(.48,.65,.77)
        back = .81*sink
    place('Hips',rot(-81*fall),Vector((0,back,depth)))
    place('Spine',rot(.64*lean-39.4*fall,.5*sway,.42*twist))
    place("Sac",delta["Spine"].to_3x3().to_4x4())
    torso = rot(lean,sway,twist)
    place('Chest',torso)
    nod = 7*catch-lean*.85-6*run+2*breath+20*stun+10*sag-10*recoil
    if dying:
        nod = -14.45*(1-fall)+15*buckle+16*pulse(.4,.68,.84)-86*fall
    place('Neck',torso @ rot(nod*.5,0,-.22*twist))
    head = torso @ rot(nod,stun*13*cos(phase)+8*(1-fall)-10*catch+7*recoil,-twist*.79+3*breath-14*fall)
    place('Head',head)
    jaw = 1.32+1.12*breath+10*strike+5*recoil+5*stun+3*run+4*fall+.85*catch+5*buckle
    place('Jaw',head @ rot(jaw))
    for s,side in [(1,'.L'),(-1,'.R')]:
        swing = -4+s*5-6*breath+12*s*catch-17*(s<0)*(1-fall)
        bend = -6+4*breath-14*catch
        spread = -2-11*(1-strike-fall)
        if gait:
            drive = s*cos(phase+.12)
            swing = (-27 if run else -13)+(39 if run else 18)*drive
            bend = (-25 if run else -9)+(13 if run else 6)*drive
            spread = -14-4*drive
            if s<0:
                bend -= 13+6*sin(phase*2)
                swing *= .76
        if stun:
            swing = -13+11*s*sin(phase-.45)
            bend = -5-7*wave
        if s<0:
            bend -= 31*recoil-11*sag
            swing -= 33*buckle
        if s>0:
            swing += -51*wind-103*strike+15*follow
            spread += -43*wind+8*strike
            bend += -55*wind+21*strike
        else:
            swing += -34*wind+39*strike
            spread -= 12*strike
        swing += 23*recoil+12*sag-33*buckle+(14.5-5.06*s)*fall-2*bounce
        spread += -29*recoil-12*fall
        bend += 22*fall-17*recoil
        clav = torso @ rot(0,0,-s*min(11,max(0,-swing*.12)))
        place('Clavicle'+side,clav)
        upper = clav @ rot(swing,s*spread)
        place('UpperArm'+side,upper)
        lower = upper @ rot(bend)
        place('Forearm'+side,lower)
        place('Hand'+side,lower @ rot(6*wave*(gait or stun)-13*wind+9*strike,-s*7))

        ankle_y, lift, pitch = -.13*s+.04, 0, 0
        if gait:
            ankle_y,lift,pitch = step(clip,(t+(.5 if s<0 else 0))%1)
        if dying:
            pitch = -78*fall
            lift = .12*(cos(radians(pitch))-1)-.10*sin(radians(pitch))
            ankle_y += (-.006+.135*s)*sink
        # Solve the two rigid segments in the sagittal plane, retaining
        # the lateral offsets of the rest pose.
        a = bones['Thigh'+side].head_local
        b = bones['Shin'+side].head_local
        c = bones['Foot'+side].head_local
        def length(v):
            return (v.y*v.y+v.z*v.z)**.5
        def angle(v):
            return atan2(v.y,-v.z)
        target = Vector((c.x,ankle_y,.12+lift)) - delta['Hips'] @ a
        l,m,d = length(b-a),length(c-b),length(target)
        def cosine(x):
            return acos(max(-1,min(1,x)))
        thigh = angle(target)-cosine((l*l+d*d-m*m)/(2*l*d))
        shin = angle(target)+cosine((m*m+d*d-l*l)/(2*m*d))
        place('Thigh'+side,Matrix.Rotation(thigh-angle(b-a),4,'X'))
        place('Shin'+side,Matrix.Rotation(shin-angle(c-b),4,'X'))
        place('Foot'+side,rot(pitch))
    return delta


def pressure(rig):
    import bpy
    sac = rig.pose.bones['Sac']
    for clip, frames in LENGTH.items():
        action = bpy.data.actions[clip]
        rig.animation_data.action = action
        for i in range(frames+1):
            t = i/frames
            wave = sin(t*tau)
            if clip=='Death':
                d = .17*smooth(t/.21)-.79*smooth((t-.21)/.25)
            elif clip=='Hit':
                d = -.23*sin(t*tau*1.9)*(1-t)**1.4
            elif clip=='Attack':
                d = .11*sin(t*tau*2)*sin(t*pi)
            else:
                d = (.082*wave+.046*sin(t*tau*3) if clip=='Idle' else (.093*sin(t*tau*4) if clip=="Stunned" else .053*sin(t*tau*2)))
            sac.scale = (1+.72*d,1+d,1+.51*d)
            sac.keyframe_insert('scale',frame=i*BAKE+1)
        for curve in action.fcurves:
            if curve.data_path.endswith('.scale'):
                for key in curve.keyframe_points:
                    key.interpolation = 'LINEAR'
    rig.animation_data.action = bpy.data.actions['Idle']
