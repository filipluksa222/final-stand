"""Reimport each GLB and check the skinned mesh at every authored frame."""
from pathlib import Path
import bpy
import numpy as np

for variant, count in [('elite',5892),('ordinary',5072)]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 24
    bpy.ops.import_scene.gltf(filepath=str(Path(__file__).with_name(variant+'.glb')))
    rig, = [o for o in scene.objects if o.type=='ARMATURE']
    assert len(rig.data.bones)==19
    bodies = [o for o in scene.objects if o.type=='MESH' and o.find_armature()]
    assert sum(len(o.data.polygons) for o in bodies)==count
    assert len(bpy.data.actions)==7
    assert ('Ember' in bpy.data.materials)==(variant=='elite')
    assert sum(bool(i.packed_file) for i in bpy.data.images)==4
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
    seen = set()
    for action in bpy.data.actions:
        name = action.name.split('_')[0]
        seen.add(name)
        rig.animation_data.action = action
        frames = round(action.frame_range[1]-action.frame_range[0])
        for i in range(frames+1):
            scene.frame_set(round(action.frame_range[0])+i)
            p = vertices()
            assert np.isfinite(p).all()
            assert p[:,2].min()>-.001, (name,i,p[:,2].min())
            if i==0:
                initial = p
            if name in ('Walk','Run'):
                for side in [1,-1]:
                    phase = (i/frames + (.5 if side<0 else 0))%1
                    if phase <= (.5 if name=='Walk' else .375):
                        foot = p[(p[:,0]*side>.1)&(p[:,2]<.15)]
                        assert abs(foot[:,2].min())<.001, (name,i,side,foot[:,2].min())
        if name in ('Idle','Walk','Run','Stunned'):
            assert np.max(abs(p-initial))<1e-4
        if name=='Death':
            assert p[:,2].max()<.6
        print(variant,name,frames,'frames OK')
    assert seen=={'Idle','Walk','Run','Attack','Hit','Stunned','Death'},seen
