"""Reimport the GLB and measure deformed geometry at keys and half-frames."""
import json
from pathlib import Path
import sys
import struct
import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent/'walker-motion')]
from stride import LENGTH, GAITS, BAKE
from motion import LOOPS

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


asset = glb(HERE/'runner.glb')
walker = glb(HERE.parent/'walker-motion'/'ordinary.glb')
assert skeleton(asset)==skeleton(walker)
assert {a['name'] for a in asset['animations']}==set(LENGTH)
assert len(asset['meshes'])==len(asset['buffers'])==1
assert all('bufferView' in img for img in asset['images'])
assert len(asset['materials'])==len(asset['meshes'][0]['primitives'])==8
jersey, = [m for m in asset['materials'] if m['name']=='Faded track jersey']
assert 'baseColorFactor' in jersey['pbrMetallicRoughness']
for part in asset['meshes'][0]['primitives']:
    assert {'POSITION','NORMAL','TEXCOORD_0','WEIGHTS_0','JOINTS_0','COLOR_0'} <= part['attributes'].keys()
for animation in asset['animations']:
    for channel in animation['channels']:
        target = channel['target']
        if target['path']=='translation' and asset['nodes'][target['node']]['name']!='Hips':
            sampler = animation['samplers'][channel['sampler']]
            assert asset['accessors'][sampler['output']]['count']<=2

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24*BAKE
bpy.ops.import_scene.gltf(filepath=str(HERE/'runner.glb'))
rig, = [o for o in scene.objects if o.type=='ARMATURE']
bodies = [o for o in scene.objects if o.type=='MESH' and o.find_armature()==rig]
assert len(rig.data.bones)==19
assert len(bpy.data.actions)==7
assert sum(bool(i.packed_file) for i in bpy.data.images)==4
triangles = sum(len(o.data.polygons) for o in bodies)
assert 4800 <= triangles <= 6000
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


def sole(side):
    indices = []
    offset = 0
    for obj in bodies:
        group = obj.vertex_groups['Foot'+side].index
        indices.extend(offset+v.index for v in obj.data.vertices if v.co.z<.001 and
                       any(g.group==group and g.weight>.999 for g in v.groups))
        offset += len(obj.data.vertices)
    assert indices
    return indices


feet = [sole('.L'),sole('.R')]
report = dict(triangles=triangles,materials=len(bpy.data.materials),
              joints=len(rig.data.bones),fps=scene.render.fps,
              files={p.name:p.stat().st_size for p in (HERE/'runner.glb',HERE/'runner.blend')},
              clips={})
for action in bpy.data.actions:
    name = action.name.split('_')[0]
    rig.animation_data.action = action
    frames = round(action.frame_range[1]-action.frame_range[0])
    assert frames==LENGTH[name]*BAKE
    planted = {}
    ground, height, slide, contact = [], [], [0], [0]
    for j in range(2*frames+1):
        scene.frame_set(round(action.frame_range[0])+j//2,subframe=(j%2)*.5)
        p = vertices()
        assert np.isfinite(p).all()
        ground.append(p[:,2].min())
        if not j%2:
            assert ground[-1]>-.001, (name,j/2,ground[-1])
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
            if name=='Run' and phase>3*BAKE:
                support = [planted[side][:,1].argmin()]
            contact.append(abs(foot[support,2]).max())
            if phase==0 or side not in planted:
                planted[side] = foot[:,:2]-[0,speed*phase/scene.render.fps]
            expected = planted[side]+[0,speed*phase/scene.render.fps]
            slide.append(np.linalg.norm(foot[support,:2]-expected[support],axis=1).max())
    result = dict(frames=frames,min_z=min(ground),max_z=max(height),
                  end_z=height[-1])
    if name!='Death':
        result.update(stance_error=max(contact),stance_drift=max(slide))
    if name in LOOPS:
        result.update(loop_error=np.max(abs(p-initial)))
    assert min(ground)>-.001, (name,min(ground))
    assert max(contact)<.001 and max(slide)<.001, (name,contact,slide)
    assert result.get('loop_error',0)<1e-4
    if name=='Death':
        assert height[-1]<.55 and abs(ground[-1])<.001
    print(name,frames,'frames OK',flush=True)
    report['clips'][name]=result
assert set(report['clips'])==set(LENGTH)
(HERE/'validation.json').write_text(json.dumps(report,indent=2)+'\n')
