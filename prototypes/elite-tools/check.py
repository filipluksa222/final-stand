"""Reimport the GLB and measure deformed geometry at keys and half-frames."""
import json
import math
from pathlib import Path
import sys
import struct
import bpy
import numpy as np

def glb(path):
    data = path.read_bytes()
    magic, version, length, size = struct.unpack_from('<4sIII',data)
    assert (magic,version,length)==(b'glTF',2,len(data))
    return json.loads(data[20:20+size])


def skeleton(asset):
    nodes = asset['nodes']
    skin, = asset['skins']
    joints = skin['joints']
    return {nodes[i]['name']:[nodes[k]['name'] for k in nodes[i].get('children',[])]
            for i in joints}


def validate(HERE,kind,impact_frame,cooldown,roll,max_height,sac=False):
    sys.path[:0] = [str(HERE), str(HERE.parent/'walker-motion')]
    from stride import LENGTH, GAITS, BAKE
    from motion import LOOPS
    bpy.ops.wm.open_mainfile(filepath=str(HERE/'elite.blend'))
    source = bpy.data.objects[kind]
    assert source.find_armature().name == kind+'Rig'
    assert {a.name for a in bpy.data.actions} == set(LENGTH)
    assert source.find_armature().animation_data.action.name == 'Idle'
    source_count = sum(len(p.vertices)-2 for p in source.data.polygons)
    asset = glb(HERE/'elite.glb')
    binary = (HERE/'elite.glb').read_bytes()
    offset = 28+struct.unpack_from('<I',binary,12)[0]
    assert binary[offset-4:offset] == b'BIN\0'
    # Inspect the actual exported floats as well as accessor bounds.
    for accessor in asset['accessors']:
        if accessor['componentType']!=5126:
            continue
        view = asset['bufferViews'][accessor['bufferView']]
        size = dict(SCALAR=1,VEC2=2,VEC3=3,VEC4=4,MAT4=16)[accessor['type']]
        start = offset+view.get('byteOffset',0)+accessor.get('byteOffset',0)
        values = np.ndarray((accessor['count'],size),dtype='<f4',buffer=binary,
                            offset=start,strides=(view.get('byteStride',size*4),4))
        assert np.isfinite(values).all()
        if size==1:
            assert values[0,0]==0 and (np.diff(values[:,0])>0).all()
            assert abs(values[-1,0]-accessor['max'][0])<1e-6

    walker = glb(HERE.parent/'walker-motion'/'ordinary.glb')
    hierarchy = skeleton(walker)
    hierarchy["Head"].append("Jaw")
    hierarchy["Jaw"] = []
    if sac:
        hierarchy["Spine"].append("Sac")
        hierarchy["Sac"] = []
    assert skeleton(asset)==hierarchy
    assert {a['name'] for a in asset['animations']}==set(LENGTH)
    assert len(asset['meshes'])==len(asset['buffers'])==1
    assert all('bufferView' in img for img in asset['images'])
    assert len(asset['materials'])==len(asset['meshes'][0]['primitives'])==6
    for part in asset['meshes'][0]['primitives']:
        assert {'POSITION','NORMAL','TEXCOORD_0','WEIGHTS_0','JOINTS_0','COLOR_0'} <= part['attributes'].keys()
    for animation in asset['animations']:
        for sampler in animation['samplers']:
            times = asset['accessors'][sampler['input']]
            assert times['min']==[0]
            assert abs(times['max'][0]-LENGTH[animation['name']]/24)<1e-6
        for channel in animation['channels']:
            target = channel['target']
            if target['path']=='translation' and asset['nodes'][target['node']]['name']!='Hips':
                sampler = animation['samplers'][channel['sampler']]
                assert asset['accessors'][sampler['output']]['count']<=2

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 24*BAKE
    bpy.ops.import_scene.gltf(filepath=str(HERE/'elite.glb'))
    rig, = [o for o in scene.objects if o.type=='ARMATURE']
    bodies = [o for o in scene.objects if o.type=='MESH' and o.find_armature()==rig]
    assert len(rig.data.bones)==20+int(sac)
    assert len(bpy.data.actions)==7
    maps = {i.name:list(i.size) for i in bpy.data.images if i.packed_file}
    assert len(maps)==4 and all(size==[512,512] for size in maps.values())
    triangles = sum(len(o.data.polygons) for o in bodies)
    assert source_count == triangles <= 6000
    assert all(1<=len(v.groups)<=4 and abs(sum(g.weight for g in v.groups)-1)<1e-4
               for o in bodies for v in o.data.vertices)
    assert all(len(p.vertices)==3 for o in bodies for p in o.data.polygons)
    rig.animation_data.use_nla = False


    def vertices():
        graph = bpy.context.evaluated_depsgraph_get()
        points = []
        for obj in bodies:
            mesh = obj.evaluated_get(graph).data
            p = np.empty((len(mesh.vertices),3),dtype='f')
            mesh.vertices.foreach_get('co',p.ravel())
            points.append(p @ np.array(obj.matrix_world.to_3x3()).T + np.array(obj.matrix_world.translation))
        return np.concatenate(points)


    def rigid(joint, floor=False):
        indices = []
        offset = 0
        for obj in bodies:
            group = obj.vertex_groups[joint].index
            indices.extend(offset+v.index for v in obj.data.vertices if (not floor or v.co.z<.001) and
                           any(g.group==group and g.weight>.999 for g in v.groups))
            offset += len(obj.data.vertices)
        assert indices
        return indices


    feet = [rigid('Foot.L',True),rigid('Foot.R',True)]
    hand = rigid('Hand.L')
    back = rigid('Chest')
    # Include the weighted transition from the thorax into the lumbar spine.
    torso = [i for i,v in enumerate(bodies[0].data.vertices) if any(
        g.group==bodies[0].vertex_groups["Chest"].index and g.weight>.5 for g in v.groups)]
    assert len(bodies)==1 and torso
    weight_error = max(abs(sum(g.weight for g in v.groups)-1) for o in bodies for v in o.data.vertices)
    root = np.array(rig.matrix_world)
    report = dict(source_reopened=True,finite_geometry=True,triangles=triangles,materials=len(bpy.data.materials),
                  joints=len(rig.data.bones),fps=scene.render.fps,
                  files={p.name:p.stat().st_size for p in (HERE/'elite.glb',HERE/'elite.blend')},
                  images=maps, max_weight_error=weight_error,
                  max_influences=max(len(v.groups) for o in bodies for v in o.data.vertices),
                  samples_per_second=2*scene.render.fps,
                  palette_rows=sum(n+1 for n in LENGTH.values()),clips={})
    for action in bpy.data.actions:
        name = action.name.split('_')[0]
        rig.animation_data.action = action
        frames = round(action.frame_range[1]-action.frame_range[0])
        assert frames==LENGTH[name]*BAKE
        # Both feet have a known flat start, even if the second foot is
        # already on its toe at t=0. Sample its touchdown half a cycle later.
        planted = {}
        if name in GAITS:
            for side,indices in enumerate(feet):
                scene.frame_set(round(action.frame_range[0])+side*frames//2)
                planted[side] = vertices()[indices,:2]
        pressure = []
        jaw, extension, origin, heels = [], [], [], []
        ground, height, slide, contact = [], [], [0], [0]
        for j in range(2*frames+1):
            scene.frame_set(round(action.frame_range[0])+j//2,subframe=(j%2)*.5)
            p = vertices()
            assert np.isfinite(p).all()
            origin.append(np.max(abs(np.array(rig.matrix_world)-root)))
            jaw.append(math.degrees(rig.pose.bones['Jaw'].matrix_basis.to_quaternion().angle))
            if sac: pressure.append(min(rig.pose.bones['Sac'].scale))
            if name=='Attack' and j==2*impact_frame*BAKE:
                tip = p[hand][p[hand,1].argmin()]
            if name=='Death' and j==2*frames-6:
                resting = p
            extension.append(-p[hand,1].min())
            heels.append(max(abs(p[indices,2].min()) for indices in feet))
            ground.append(p[:,2].min())

            height.append(p[:,2].max())
            if j==0:
                initial = p
            for side,indices in enumerate(feet):
                speed,duration = GAITS.get(name,(0,frames))
                phase = (j/2+side*frames/2)%frames if speed else j/2
                if phase>duration*BAKE or name=='Death':
                    continue
                foot = p[indices]
                # The front vertex is the pivot during push-off.
                support = slice(None)
                if name in GAITS and phase>(duration-roll)*BAKE and (kind!='EliteRunner' or name=='Run'):
                    support = [planted[side][:,1].argmin()]
                contact.append(abs(foot[support,2]).max())
                if phase==0 or side not in planted:
                    planted[side] = foot[:,:2]-[0,speed*phase/scene.render.fps]
                expected = planted[side]+[0,speed*phase/scene.render.fps]
                slide.append(np.linalg.norm(foot[support,:2]-expected[support],axis=1).max())
        result = dict(start_s=0,frames=frames,min_z=min(ground),max_z=max(height),
                      end_z=height[-1],seconds=frames/scene.render.fps,
                      samples=2*frames+1,root_error=max(origin),
                      jaw_degrees=[min(jaw),max(jaw)])
        assert max(origin)<1e-6
        if name in GAITS:
            result.update(speed=GAITS[name][0],stride=GAITS[name][0]*result['seconds'])
        if name=='Attack':
            impact = impact_frame*2*BAKE
            result.update(impact_s=impact_frame/24,hand_forward_m=extension[impact],
                          hand_lateral_m=tip[0],hand_height_m=tip[2],
                          max_extension_s=float(np.argmax(extension))/(scene.render.fps*2))
            assert jaw[impact]>7 and abs(max(jaw)-jaw[impact])<.01
            assert 0<result['seconds']-result['impact_s']<cooldown
        if name=='Idle':
            assert max(jaw)<4 and max(jaw)-min(jaw)>1
        if name!='Death':
            result.update(stance_error=max(contact),stance_drift=max(slide))
        if name in LOOPS:
            result.update(loop_error=np.max(abs(p-initial)))
        print(name,result, "heels",max(heels),"back",p[back,2].min(),"head",p[rigid("Head"),2].min())
        assert min(ground)>-.001, (name,min(ground))
        assert max(contact)<.001 and max(slide)<.001, (name,max(contact),max(slide))
        assert result.get('loop_error',0)<1e-4
        if name=='Death':
            result.update(settled_error=np.max(abs(p-resting)))
            if sac:
                result.update(sac_min_scale=min(pressure))
                assert min(pressure)<.55
            assert result['settled_error']<.0001
            result.update(end_back_clearance=p[back,2].min(),foot_error=max(heels))
            result.update(end_torso_clearance=p[torso,2].min())
            assert min(p[torso,2].min(),p[rigid('Head'),2].min())<.002 and max(heels)<.001
            assert height[-1]<max_height and abs(ground[-1])<.001
        print(name,frames,'frames OK',flush=True)
        report['clips'][name]=result
    assert set(report['clips'])==set(LENGTH)
    (HERE/'validation.json').write_text(json.dumps(report,indent=2)+'\n')
