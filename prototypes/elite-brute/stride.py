"""Elite Brute choreography for the Walker action baker. Units are meters and degrees."""
from math import sin, cos, pi, tau, atan2, acos, radians
from mathutils import Matrix, Vector
from motion import rot, smooth

BAKE = 3  # keys per 24 Hz crowd sample
LENGTH = dict(Idle=96, Walk=28, Run=20, Attack=50, Hit=23, Stunned=64, Death=53)
# The server has a single chase speed. Vary cadence and suspension, not velocity.
GAITS = {'Walk':(1.5,16), 'Run':(1.5,9)}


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
    y -= .26*(1-cos(a))+.14*sin(a)
    lift += .26*sin(a)+.14*(cos(a)-1)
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

    impact = 18/LENGTH['Attack']
    wind = pulse(0,.235,impact) if clip=='Attack' else 0
    strike = pulse(.235,impact,.88) if clip=='Attack' else 0
    follow = pulse(impact,.47,.74) if clip=='Attack' else 0
    recoil = pulse(0,.22,.73) if clip=='Hit' else 0
    sag = pulse(.19,.57,1) if clip=='Hit' else 0
    dying = clip=='Death'
    fall = ramp(.36,.77) if dying else 0
    sink = ramp(.09,.74) if dying else 0
    buckle = pulse(.02,.31,.59) if dying else 0
    bounce = pulse(.77,.83,.94) if dying else 0
    breath = .8*wave+.2*sin(2*phase) if clip=='Idle' else 0
    sway = (10*wave-3*sin(2*phase) if stun else 3*breath)
    lean = 16-5*breath+(17+6*sin(2*phase) if stun else 0)
    lean += -24*wind+8*strike+14*follow-17*recoil+13*sag+20*buckle-109*fall+4*bounce
    twist = -4+3*breath+46*wind-9.7*strike-7*follow+13*recoil-9*sag+10*buckle+4*fall
    depth = -.094+.028*breath-.056*strike-.045*wind-.09*sag-(.12+.03*wave if stun else 0)
    back = .08*wind+.0333*strike+.085*follow+.07*recoil
    if gait:
        beat = cos(2*phase-.97)
        lean = (29 if run else 18)+3*beat
        twist = (16 if run else 12)*cos(phase-.11)
        sway = (8 if run else 5)*wave
        depth = (-.17 if run else -.135) - (.064 if run else .036)*beat
    if dying:
        depth = -.094-.7366*sink-.135*buckle+.017*bounce+.025*pulse(.51,.68,.77)
        back = .89*sink
    place('Hips',rot(-81*fall),Vector((0,back,depth)))
    place('Spine',rot(.64*lean-42.12*fall,.5*sway,.42*twist))
    torso = rot(lean,sway,twist)
    place('Chest',torso)
    nod = -lean*.85-6*run+2*breath+20*stun+10*sag-10*recoil
    if dying:
        nod = -13.6*(1-fall)+15*buckle+16*pulse(.4,.68,.84)-82*fall
    place('Neck',torso @ rot(nod*.5,0,-.22*twist))
    head = torso @ rot(nod,stun*13*cos(phase)+3*(1-fall),-twist*.79+3*breath-14*fall)
    place('Head',head)
    jaw = 1.6+1.35*breath+9*strike+5*recoil+5*stun+3*run+4*fall
    place('Jaw',head @ rot(jaw))
    for s,side in [(1,'.L'),(-1,'.R')]:
        swing = -10+s*5-6*breath+6*strike+6*fall
        bend = -6+4*breath
        spread = -9.7*strike+8*fall
        if gait:
            drive = s*cos(phase+.12)
            swing = (-27 if run else -14)+(40 if run else 24)*drive
            bend = (-25 if run else -9)+(13 if run else 6)*drive
            spread = -12-4*drive
        if stun:
            swing = -13+11*s*sin(phase-.45)
            bend = -5-7*wave
        if s>0:
            swing += -68*wind-109*strike+23*follow
            spread += -43*wind+8*strike
            bend += -55*wind+30*strike
        else:
            swing += -34*wind+39*strike
            spread -= 12*strike
        swing += 23*recoil+12*sag-33*buckle+(16.45-6.02*s)*fall-2*bounce
        spread += -13*recoil-12*fall
        bend += 26*fall-17*recoil
        clav = torso @ rot(0,0,-s*min(11,max(0,-swing*.12)))
        place('Clavicle'+side,clav)
        upper = clav @ rot(swing,s*spread)
        place('UpperArm'+side,upper)
        lower = upper @ rot(bend)
        place('Forearm'+side,lower)
        place('Hand'+side,lower @ rot(6*wave*(gait or stun)-13*wind+9*strike,-s*7))

        ankle_y, lift, pitch = -.17*s+.04, 0, 0
        if gait:
            ankle_y,lift,pitch = step(clip,(t+(.5 if s<0 else 0))%1)
        if dying:
            pitch = -78*fall
            lift = .14*(cos(radians(pitch))-1)-.12*sin(radians(pitch))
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
        target = Vector((c.x,ankle_y,.14+lift)) - delta['Hips'] @ a
        l,m,d = length(b-a),length(c-b),length(target)
        def cosine(x):
            return acos(max(-1,min(1,x)))
        thigh = angle(target)-cosine((l*l+d*d-m*m)/(2*l*d))
        shin = angle(target)+cosine((m*m+d*d-l*l)/(2*m*d))
        place('Thigh'+side,Matrix.Rotation(thigh-angle(b-a),4,'X'))
        place('Shin'+side,Matrix.Rotation(shin-angle(c-b),4,'X'))
        place('Foot'+side,rot(pitch))
    return delta
