"""Run blender -b --factory-startup -P generate.py in a fresh process."""
import bpy
import math
import random
from pathlib import Path
from mathutils import Vector

out = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
random.seed(17)
parts = []


def finish(name, rgb, glow=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*rgb, 1)
    p.inputs['Roughness'].default_value = .73
    if glow:
        p.inputs['Emission Color'].default_value = (*rgb, 1)
        p.inputs['Emission Strength'].default_value = glow
    return m


skin = finish('Ash necrosis', (.099, .084, .081))
hide = finish('Calcified growth', (.044, .029, .028))
coal = finish('Cavities', (.006, .003, .005))
red = finish('Capillaries', (.34, .008, .006))
eye = finish('Retinal flare', (1, .003, .001), 9)
bone = finish('Dentine', (.42, .30, .19))
cloth = finish('Faded ochre canvas', (.29, .104, .022))
tape = finish('Dirty safety stripe', (.38, .32, .20))
pants = finish('Slate twill', (.034, .047, .052))
boot = finish('Boot leather', (.021, .016, .014))


def mesh(name, mat, vertices, faces, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata([Vector(v)*.01 for v in vertices], [], faces)
    assert not data.validate()
    data.materials.append(mat)
    for f in data.polygons:
        f.use_smooth = smooth and len(f.vertices) == 4
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    parts.append(obj)
    return obj


def loft(name, mat, rows, n=8, torn=0, smooth=True):
    # Horizontal sections in cm, from sole to crown. Front faces -Y.
    verts, faces = [], []
    for j, (z, x, y, w, d) in enumerate(rows):
        for i in range(n):
            a = math.tau*i/n
            dz = -random.uniform(2, torn) if torn and not j and i%2 else 0
            verts.append((x+w*math.sin(a), y-d*math.cos(a), z+dz))
            if j:
                k = (j-1)*n+i
                l = (j-1)*n+(i+1)%n
                faces.append((k,l,l+n,k+n))
    faces.extend([tuple(reversed(range(n))), tuple(range(len(verts)-n,len(verts)))])
    return mesh(name,mat,verts,faces,smooth)


def spur(name,mat,a,b,r,n=5):
    axis = (Vector(b)-Vector(a)).normalized()
    u = axis.orthogonal().normalized()*r
    v = axis.cross(u)
    ring = [Vector(a)+u*math.cos(math.tau*i/n)+v*math.sin(math.tau*i/n) for i in range(n)]
    mesh(name,mat,ring+[b],[(i,(i+1)%n,n) for i in range(n)]+[tuple(reversed(range(n)))])


def strip(name,mat,path):
    mesh(name,mat,[v for pair in path for v in pair],
         [(k,k+1,k+3,k+2) for k in range(0,2*len(path)-2,2)])


loft('Pelvis',pants,[(88,0,3,15,10),(98,0,4,19,13),(108,0,4,16,10)],12)
loft('Belt',boot,[(100,0,4,19,13),(105,0,4,18,12)],12)
loft('Thorax',skin,[(102,0,4,15,10),(119,0,5,16,12),(135,0,3,23,15),
                    (146,0,1,25,16),(152,0,2,20,14),(158,0,2,10,9)],14)
loft('Stooped neck',skin,[(148,0,0,14,12),(157,0,-5,9,10),(166,0,-12,7,8)],10)

# Split, ragged utility jacket. Continuous wrapping around the back.
rows = [(108,4,20,14,.32),(119,5,19,14,.24),(124,4,21,15,.26),
        (136,3,25,17,.34),(146,1,27,18,.40),(154,2,19,13,.63),(157,2,11,10,.88)]
def jacket(j,i):
    z,y,w,d,g = rows[j]
    a = g+(math.tau-2*g)*i/18
    return (w*math.sin(a),y-d*math.cos(a),z-(random.uniform(3,14) if not j and i%2 else 0))


grid = [[jacket(j,i) for i in range(19)] for j in range(len(rows))]
for j in range(len(rows)-1):
    strip('Jacket panel',tape if j==1 else cloth,list(zip(grid[j+1],grid[j])))
for i in [0,18]:
    strip('Frayed binding',boot,[(p[i],(p[i][0]*.78,p[i][1]-.3,p[i][2])) for p in grid])
for s in [-1,1]:
    def sections(name,mat,rows,*args):
        return loft(name,mat,[(z,s*x,y,w,d) for z,x,y,w,d in rows],*args)

    y = s*12
    sections('Combat sole',coal,[(0,20,y-5,7,15),(3,20,y-5,7.5,15)],10)
    sections('Boot',boot,[(3,20,y-5,7.5,15),(7,20,y-5,7,15),(11,20,y,6,9),
                          (21,19,y,6,7)],10)
    sections('Fatigues',pants,[(17,19,y,7,8),(21,19,y,8,9),(24,19,y,6,7),
             (35,18,y,8,9),(47,17,y-5,7,8),(51,17,y-6,9,10),(55,16,y-5,8,9),
             (71,14,y*.55,10,11),(88,10,4,11,12),(98,9,4,10,11)],9)
    sections('Cargo pocket',pants,[(62,21,y*.65,4,6),(75,19,y*.48,5,8),
                                   (78,19,y*.45,4,7)],5,0,False)
    h = 4 if s==1 else -3
    sections('Arm',skin,[(78+h,39,-17,4,4),(86+h,39,-14,5,5),(100+h,36,-5,7,7),
             (109+h,34,0,5,6),(122+h,31,1,8,8),(139+h,26,1,10,10),
             (146+h,24,1,9,9),(151+h,23,1,5,6)],9)
    if s<0:
        sections('Torn sleeve',cloth,[(128,29,1,10,10),(139,26,1,11,11),
                                     (147,23,1,8,9)],12,9)
    sections('Palm',skin,[(68+h,40,-21,3,5),(75+h,40,-20,4,6),(81+h,39,-16,4,4)],7)
    for i in range(4):
        t = -26+i*3
        z = 59+h+abs(i-1)*1.6
        sections('Finger',hide,[(z,39,t,1,1),(z+5,41,t,1.35,1.3),
                                (72+h,40,t+.8,1.45,1.5)],5)
        spur('Hook',coal,(39*s,t,z+1),(35*s,t-.6,z-3),1.2,4)
    spur('Thumb',hide,(38*s,-24,76+h),(33*s,-29,66+h),2.4)
    for x,z in [(0,0),(2,-9)]:
        spur('Ulna ridge',hide,((38+x)*s,-4,102+h+z),((45+x)*s,4,116+h+z),3)
    strip('Vein',red,[[(s*(x-w),a,b+h),(s*(x+w),a,b+h)] for x,a,b,w in
          [(34,-6.2,109,.12),(36,-12.2,100,.32),(35,-15,94,.22),(39,-19.2,86,.07)]])

# A single fan of mineralized lesions breaks the right shoulder line.
loft('Mantle',hide,[(137,26,2,9,10),(149,24,3,14,14),(157,22,4,10,10),
                    (161,21,5,5,6)],10,0,False)
for a,b,r in [((16,6,154),(16,14,172),5),((22,3,154),(29,9,177),6),
              ((29,4,150),(44,13,166),6),((32,2,146),(47,5,151),5),
              ((24,-6,148),(32,-9,162),4),((12,10,151),(18,26,164),5),
              ((6,11,151),(7,23,160),4)]:
    spur('Osteophyte',hide,a,b,r,6)
for s in [-1,1]:
    strip('Chest fissure',red,[[(s*(x-w),a,b),(s*(x+w),a,b)] for x,a,b,w in
          [(6,-14,149,.14),(3,-15.3,146,.37),(4,-14.5,143,.2),(1,-13.1,138,.06)]])

loft('Cranium',skin,[(156,0,-18,5,6),(160,0,-17,7,8),(166,0,-16,9,10),
        (171,0,-15,9.5,11),(177,0,-14,9,11),(182,0,-13,7,8),(184,0,-13,3,4)],14)
loft('Maw',coal,[(156,0,-23,4,2),(159,0,-24,5.6,2.4),(163,0,-24,5,2)],9)
loft('Jaw',skin,[(153,0,-21,4,4),(155,0,-21,6,5),(157,0,-21,6,5)],8)
loft('Nasal bridge',hide,[(163,0,-26,2,2),(165,0,-26,1.8,3),(171,0,-24,1,2)],6)
for s in [-1,1]:
    sections('Orbit',coal,[(166,4,-24,2,1.7),(169,4,-24,4.2,2.7),(172,4,-23,3,2)],8)
    sections('Eye',eye,[(168.1,3.8,-26.5,1,.6),(169,4,-26.4,2,1),
                        (169.8,4.4,-26.2,1.4,.7)],7)
    spur('Brow',skin,(6*s,-23.7,172),(0,-28,169.5),3.1,6)
    spur('Zygoma',skin,(7*s,-22,166),(3*s,-26,161),2.6,6)
    spur('Mandible',skin,(6*s,-19,162),(4*s,-24,154),3)
    for i in range(3):
        x = s*(.8+i*1.35)
        spur('Upper tooth',bone,(x,-26+i*.18,162),(x,-26.6+i*.18,160-i*.35),.78,4)
        spur('Lower tooth',bone,(x,-26+i*.18,156.4),(x,-26.4+i*.18,158+i*.3),.67,4)

triangles = sum(len(f.vertices)-2 for obj in parts for f in obj.data.polygons)
print('MODEL TRIANGLES',triangles,flush=True)
assert 1500 <= triangles <= 3000

# Join a disposable copy to batch the export by material.
bpy.ops.object.select_all(action='SELECT')
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.duplicate()
bpy.ops.object.join()
combined = bpy.context.object
combined.name = 'Elite Walker'
bpy.ops.export_scene.gltf(filepath=str(out/'walker.glb'), use_selection=True,
                          export_format='GLB', export_animations=False, export_tangents=False)
bpy.ops.object.delete()

scene.world = bpy.data.worlds.new('Studio')
scene.world.color = (.075,.09,.12)
bpy.ops.mesh.primitive_plane_add(size=200)
floor = bpy.context.object
floor.name = 'Preview floor'
floor.data.materials.append(finish('Concrete',(.072,.09,.107)))


def aim(obj,target):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()


def softbox(pos, watts, color, size):
    bpy.ops.object.light_add(type='AREA',location=pos)
    lamp = bpy.context.object
    lamp.data.energy = watts
    lamp.data.color = color
    lamp.data.shape = 'DISK'
    lamp.data.size = size
    aim(lamp,(0,0,1.1))


softbox((-1.7,-2.3,3.3),260,(1,.82,.67),1.6)
softbox((2,-1.7,1.7),105,(.64,.8,1),2)
softbox((.6,1.5,2.7),350,(.58,.79,1),1.2)
bpy.ops.object.camera_add()
cam = scene.camera = bpy.context.object
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 2.12
scene.render.engine = 'CYCLES'
scene.cycles.samples = 24
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = False
scene.render.resolution_x = 800
scene.render.resolution_y = 1080
scene.render.resolution_percentage = 100
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.use_nodes = True
tree = scene.node_tree
tree.nodes.clear()
source = tree.nodes.new('CompositorNodeRLayers')
glare = tree.nodes.new('CompositorNodeGlare')
glare.glare_type = 'FOG_GLOW'
glare.threshold = 2
glare.size = 6
tree.links.new(source.outputs[0],glare.inputs[0])
tree.links.new(glare.outputs[0],tree.nodes.new('CompositorNodeComposite').inputs[0])
bpy.ops.object.select_all(action='DESELECT')
for name, degrees in [('three-quarter',38),('front',0),('side',90)]:
    angle = math.radians(degrees)
    cam.location = (5*math.sin(angle),-5*math.cos(angle),1.36)
    aim(cam,(0,0,.92))
    scene.render.filepath = '//' + name + '.png'
    if degrees == 38:
        bpy.ops.wm.save_as_mainfile(filepath=str(out/'walker.blend'),compress=True)
    bpy.ops.render.render(write_still=True)
