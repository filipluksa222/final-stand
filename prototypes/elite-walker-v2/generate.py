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


import numpy as np

# Periodic noise fields baked directly to PNG pixels, including tangent normals.
rng = np.random.default_rng(42)
N = 512
Y,X = np.indices((N,N))
freq = np.fft.fftfreq(N)*N
radius = np.hypot(freq[:,None],freq)


def noise(scale):
    spectrum = np.fft.fft2(rng.standard_normal((N,N)))
    a = np.fft.ifft2(spectrum*np.exp(-.5*(radius/scale)**2)).real
    return a/a.std()


def bake(name, values, normal=False):
    image = bpy.data.images.new(name,N,N,alpha=False)
    if normal:
        image.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((N,N,4),dtype='f')
    rgba[:,:,:3] = np.clip(values,0,1)
    image.pixels.foreach_set(rgba.ravel())
    image.filepath_raw = str(out/(name+'.png'))
    image.file_format = 'PNG'
    image.save()
    image.pack()
    return image


def maps(name, base, relief):
    n = np.stack([np.roll(relief,1,1)-np.roll(relief,-1,1),
                  np.roll(relief,1,0)-np.roll(relief,-1,0),np.ones_like(relief)],2)
    n /= np.linalg.norm(n,axis=2,keepdims=True)
    return bake(name,base),bake(name+'-normal',.5+.5*n,True)


coarse, bruise, fine, pore = [noise(i) for i in (4,13,44,190)]
capillary = np.exp(-130*(noise(7)+.22*noise(22)+.04*fine)**2)
scab = np.clip(.85*bruise+.6*fine+.4*pore-.8,0,1)
tone = .101+.031*coarse+.024*bruise+.021*fine+.015*pore
dermis = maps('skin',np.maximum(.005,tone[:,:,None]*[.96,1,.92]
              +scab[:,:,None]*[.015,-.094,-.08]+capillary[:,:,None]*[-.018,-.055,-.05]),
              .15*pore+.33*fine+.26*scab+.55*bruise+.22*capillary)
weave = np.sin(math.tau*X/4)*np.cos(math.tau*Y/4)
dye = .029+.009*noise(5)+.008*fine+.006*pore+.008*weave
fabric = maps('cloth',np.maximum(.003,dye[:,:,None]*[.76,.94,1.05]
              +np.maximum(0,coarse-.6)[:,:,None]*[.032,.013,.005]),
              .12*weave+.09*pore+.4*noise(18))


def textured(name, pair, rough):
    m = finish(name,(1,1,1))
    nodes,link = m.node_tree.nodes,m.node_tree.links.new
    p = nodes.get('Principled BSDF')
    p.inputs['Roughness'].default_value = rough
    for i,img in enumerate(pair):
        t = nodes.new('ShaderNodeTexImage')
        t.image = img
        t.location = (-750,200-400*i)
        if i:
            normal = nodes.new('ShaderNodeNormalMap')
            normal.location = (-390,-200)
            normal.inputs['Strength'].default_value = .65
            link(t.outputs[0],normal.inputs['Color'])
            link(normal.outputs[0],p.inputs['Normal'])
        else:
            link(t.outputs[0],p.inputs['Base Color'])
    return m


skin = textured('Blighted skin',dermis,.64)
cloth = textured('Weathered cotton',fabric,.91)
pants = cloth
boot = finish('Waxed leather',(.019,.014,.011))
coal = finish('Occlusion',(.004,.001,.001))
red = finish('Coagulated blood',(.093,.009,.006))
hide = finish('Sinew',(.104,.052,.04))
bone = finish('Enamel',(.31,.225,.134))
eye = finish('Ember',(1,.002,.001),6)

def mesh(name, mat, vertices, faces, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata([Vector(v)*.01 for v in vertices], [], faces)
    assert not data.validate()
    data.materials.append(mat)
    data.update()
    uv = data.uv_layers.new()
    for face in data.polygons:
        axis = max(range(3),key=lambda i: abs(face.normal[i]))
        u,v = [(1,2),(0,2),(0,1)][axis]
        for k in face.loop_indices:
            co = data.vertices[data.loops[k].vertex_index].co
            uv.data[k].uv = (co[u]*3,co[v]*3)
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
def cord(name,mat,path,n=5):
    verts,faces = [],[]
    pts = [Vector(p[:3]) for p in path]
    for j,(p,row) in enumerate(zip(pts,path)):
        axis = (pts[min(j+1,len(pts)-1)]-pts[max(0,j-1)]).normalized()
        u = axis.orthogonal().normalized() if not j else (u-u.dot(axis)*axis).normalized()
        v = axis.cross(u)
        for i in range(n):
            angle = math.tau*i/n
            verts.append(p+row[3]*(u*math.cos(angle)+v*math.sin(angle)))
            if j:
                k = (j-1)*n+i
                l = (j-1)*n+(i+1)%n
                faces.append((k,l,l+n,k+n))
    faces.extend([tuple(reversed(range(n))),tuple(range(len(verts)-n,len(verts)))])
    mesh(name,mat,verts,faces,True)


loft('Trunk',skin,[(99,0,4,16,11),(112,0,5,16,11),(121,0,4,17,12),
    (132,0,2,21,14),(141,0,0,24,15),(148,0,0,24,14),(154,0,1,16,12),
    (159,0,1,8,7)],16)
loft('Neck',skin,[(146,0,0,15,12),(153,0,-5,10,10),(158,0,-10,8,8),
                  (165,0,-14,7,8)],12)
for s in (-1,1):
    cord('Clavicle',skin,[(0,-14,146,.6),(9*s,-13,149,1.35),(20*s,-7,150,.7)])
    cord('Sternomastoid',skin,[(2*s,-15,146,.35),(5*s,-15,153,1.4),(7*s,-16,164,.8)])
    loft('Pectoral',skin,[(132,10*s,-10,6,2),(135,10*s,-11,9,4),
            (141,10*s,-11,10,5),(147,10*s,-9,9,4),(150,12*s,-7,6,2)],9)

# The ripped shirt opens diagonally toward the infected shoulder.
bands = [(105,4,20,14,.18,.1),(113,5,19,14,.07,.08),(116,5,20,15,.24,.13),
         (122,4,19,15,.16,.22),(130,2,22,17,.39,.27),(136,1,24,20,.84,.21),
         (145,0,27,19,1.32,.39),(150,1,23,17,1.77,.52),(156,1,13,12,2.1,.92)]
grid = []
for j,(z,y,w,d,left,right) in enumerate(bands):
    ring=[]
    for i in range(25):
        a = left+(math.tau-left-right)*i/24
        fold = random.uniform(-.85,.85)
        dz = -random.uniform(3,14) if not j and i%2 else fold
        ring.append(((w+fold)*math.sin(a),y-(d+fold)*math.cos(a),z+dz))
    grid.append(ring)
for upper,lower in zip(grid[1:],grid):
    strip('Shredded shirt',cloth,list(zip(upper,lower)))
for i in [0,-1]:
    cord('Rolled seam',cloth,[(*row[i],.42) for row in grid],4)
for i in [1,6,19,24]:
    x,y,z = grid[0][i]
    strip('Fray',cloth,[(grid[0][i-1],(x,y,z)),((x-2,y,z-7),(x-1,y,z-10))])

for s in [-1,1]:
    def sections(name,mat,rows,*args):
        return loft(name,mat,[(z,s*x,y,w,d) for z,x,y,w,d in rows],*args)

    y = s*10
    sections('Combat sole',coal,[(0,20,y-5,7,15),(3,20,y-5,7.5,15)],10)
    sections('Boot',boot,[(3,20,y-5,7.5,15),(7,20,y-5,7,15),(11,20,y,6,9),
                          (21,19,y,6,7)],10)
    sections('Fatigues',pants,[(17,19,y,7,8),(21,19,y,8,9),(24,19,y,6,7),
             (28,18,y,7,8),(35,18,y,8,9),(42,17,y-2,7,8),(47,17,y-5,7,8),(51,17,y-6,9,10),(55,16,y-5,8,9),
             (59,16,y-4,9,10),(63,15,y-2,8,9),(71,14,y*.55,10,11),(88,10,4,11,12),(98,9,4,10,11)],9)
    sections('Cargo pocket',pants,[(62,21,y*.65,4,6),(75,19,y*.48,5,8),
                                   (78,19,y*.45,4,7)],5,0,False)
    h = 4 if s==1 else -3
    sections('Arm',skin,[(78+h,39,-17,4,4),(86+h,39,-14,5,5),(100+h,36,-5,7,7),
             (109+h,34,0,5,6),(115+h,32,1,6,6),(123+h,31,1,7,7),(131+h,29,1,7,8),(139+h,26,1,9,10),
             (146+h,24,1,9,9),(151+h,23,1,5,6)],9)
    if s<0:
        sections('Torn sleeve',cloth,[(128,29,1,10,10),(139,26,1,11,11),
                                     (147,23,1,8,9)],12,9)
    sections('Palm',skin,[(68+h,40,-21,3,5),(75+h,40,-20,4,6),(81+h,39,-16,4,4)],7)
    for i in range(4):
        t = -26+i*3
        z = 59+h+abs(i-1)*1.6
        sections('Finger',skin,[(z,39,t,1,1),(z+5,41,t,1.35,1.3),
                                (72+h,40,t+.8,1.45,1.5)],5)
        spur('Hook',coal,(39*s,t,z+1),(35*s,t-.6,z-3),1.2,4)
    spur('Thumb',hide,(38*s,-24,76+h),(33*s,-29,66+h),2.4)
    def arm(name,mat,path,n=5):
        cord(name,mat,[(x*s,y,z+h,r) for x,y,z,r in path],n)

    arm('Biceps',skin,[(34,-4,110,1),(31,-5,121,3.8),(29,-4,128,4),(27,-4,137,1)],7)
    arm('Extensor',skin,[(40,-19,76,.6),(41,-14,87,1.3),(40,-8,100,3),(37,-2,110,1)],6)
    arm('Flexor',skin,[(37,-18,79,.4),(36,-15,91,1.4),(34,-9,101,2.6),(32,-4,109,.7)])
    arm('Cephalic vein',red,[(32,-8,119,.09),(33,-6,111,.31),(35,-10,103,.42),
          (37,-12,99,.29),(36,-16,92,.24),(38,-17,87,.09)],4)
    arm('Branch',hide,[(37,-12,99,.27),(39,-13,95,.29),(41,-15,89,.06)],4)
    for i in range(3):
        arm('Hand tendon',skin,[(42,-24+i*3,70,.15),(43.6,-22+i*2,75,.39),(43,-16,82,.2)],4)

# Masses grow along the trapezius, with exposed roots following the chest.
for x,y,z,r in [(22,2,149,12),(16,5,155,8),(27,1,151,8),(30,-4,146,6),
                (21,-7,151,6),(25,-7,155,3.8),(17,-8,153,3),(30,-8,149,3),
                (23,-10,147,3.6),(26,-9,144,2.2),(32,-6,144,3),(21,-12,152,2)]:
    loft('Lesion',skin if r>4 or x%2 else hide,
         [(z+r*t,x+t,y,r*w,r*w*.93) for t,w in
          [(-.89,.5),(-.32,1),(.41,.94),(.86,.48),(1,.19)]],5)
for i in range(4):
    cord('Fibrosis',skin if i%2 else hide,[(30+i,-5,128+i, .13),
         (28+i,-8,139,1.1),(26+i,-10,145+i,1.35),(21+i,-12,149+i,.78),
         (16+i,-11,151+i,.17)],5)
cord('Inflamed vessel',red,[(25,-11,149,.4),(19,-12,145,.47),
     (14,-15.6,143,.32),(11,-16,139,.26),(5,-15,136,.06)],4)

# Facial cross sections. Each row describes the midline, inner canthus,
# orbit, cheek, temple and posterior skull. Depth is measured from -Y.
face = [
 (153,3.1,24,24,23,22,20,16),
 (154,4.6,26,26,25,23,19,15),
 (156,6,26.8,26.5,25.9,23,18,14),
 (157,6.4,26.2,26,25.6,23,17,13),
 (158,6.8,24.3,24.6,24.6,23.5,17,12),
 (160,7,24,24,24.4,23.8,17,10),
 (161,7.1,26.7,26.6,25.6,23.5,17,8),
 (162.4,7.4,27.1,26.9,25.5,23,17,7),
 (163.2,7.6,28,27.1,25.1,23.7,17,6),
 (164.5,8.2,30,27.9,25.4,24.5,17,5),
 (165.5,8.6,29.3,26.4,25.6,25,17,4),
 (166.6,8.7,28.5,25.7,24.9,24.7,17,4),
 (167.8,8.3,28,25.2,23.9,23.7,17,3.7),
 (169,8.2,27.5,25.1,23.3,23.2,17,3.6),
 (170,8.3,27.5,26.4,25,24,17,3.6),
 (171.3,8.7,27.2,27.6,27.4,25.7,17,3.7),
 (172.7,8.8,26.9,26.8,26.5,25.5,17,4),
 (175,8.9,26,26,25.7,24.1,16,4.8),
 (178,8.6,24.5,24.5,24,22.6,15,6),
 (180.5,7.2,22,22,21.5,20.2,15,8),
 (182.2,5,19.5,19.4,19,18.3,15,10.5),
 (183,2.3,17,17,16.9,16.5,15,13)]
verts,faces = [],[]
for j,(z,w,a,b,c,d,e,f) in enumerate(face):
    half=[(0,a),(.12*w,(a+b)*.5),(.22*w,b),(.39*w,c),(.54*w,(c+d)*.5),
          (.72*w,d),(.92*w,(d+e)*.5),(w,e),(.88*w,(e+f)*.5),(.54*w,f+1.6),(0,f)]
    ring=half+[(-x,y) for x,y in half[-2:0:-1]]
    for i,(x,y) in enumerate(ring):
        lift = (.19*abs(x) if 167<=z<=172 else 0)+.045*x
        verts.append((x,-y+random.uniform(-.13,.13),z+lift))
        if j:
            k=(j-1)*20+i
            l=(j-1)*20+(i+1)%20
            faces.append((k,l,l+20,k+20))
faces.extend([tuple(reversed(range(20))),tuple(range(len(verts)-20,len(verts)))])
mesh('Facial planes',skin,verts,faces,True)
for s in (-1,1):
    def facial(name,mat,path,n=5):
        cord(name,mat,[(s*x,-y,z+.045*x*s,r) for x,y,z,r in path],n)

    facial('Ear',skin,[(8,16,162,.5),(8.8,16,165,1.3),(9.2,15,168,1.4),(8.7,15,169,.6)])
    facial('Concha',hide,[(9,17,164,.23),(9.5,16.6,166,.63),(9.5,16,168,.32)])
    facial('Socket',coal,[(1.2,25,168.6,.24),(3.1,24.8,169,1.32),(5.9,23.9,169.8,.26)],7)
    facial('Lower lid',skin,[(1.6,25.6,168.5,.17),(3.4,25.6,167.9,.45),(6.2,24,169.6,.12)])
    facial('Ember',eye,[(2.15,25.93,168.9,.08),(3.24,26.12,169.15,.52),(4.59,25.65,169.55,.09)],7)
    facial('Brow',skin,[(.6,26.6,170,.45),(2.3,26.7,170.85,1.1),(4.7,26,171.6,1),(7,23,171,.27)],6)
    facial('Nostril',coal,[(.4,28.5,163.7,.1),(1.2,28.1,164,.51),(1.86,27.6,163.9,.13)])
    facial('Nasolabial fold',skin,[(1.8,27,164,.24),(3,26,162,.45),(4.5,24.7,159,.14)])
    facial('Cheek tendon',skin,[(4,24,158,.18),(6,23.2,162,.58),(7,22,165,.32)])
    facial('Temporal vein',red,[(5,24.8,173,.04),(5.9,24.6,175,.12),(5.5,23.6,177,.06)],4)
    for i in range(4):
        x=.54+i*1.03
        y=26.42-.092*x*x
        z=160.95+random.uniform(-.4,.15)
        facial('Incisor',bone,[(x,y,z+.38,.45),(x,y,z-.44,.51),(x+.08,y,z-1.08,.32)],4)
        if i!=2 or s<0:
            facial('Lower teeth',bone,[(x,y-.45,157,.41),(x,y-.37,158.15+random.random()*.6,.29)],4)
cord('Mouth',coal,[(-5,-23.4,159,.4),(-3,-24.4,159,1.57),(0,-25,159,1.93),
                   (3,-24.4,159,1.74),(5,-23.4,159.7,.44)],8)
triangles = sum(len(f.vertices)-2 for obj in parts for f in obj.data.polygons)
print('MODEL TRIANGLES',triangles,flush=True)
assert 4000 <= triangles <= 6000

# Join a disposable copy to batch the export by material.
bpy.ops.object.select_all(action='SELECT')
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.duplicate()
bpy.ops.object.join()
combined = bpy.context.object
combined.name = 'Elite Walker V2'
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


softbox((-1.7,-2.3,3.3),180,(1,.82,.67),1.6)
softbox((2,-1.7,1.7),65,(.64,.8,1),2)
softbox((.6,1.5,2.7),350,(.58,.79,1),1.2)
bpy.ops.object.camera_add()
cam = scene.camera = bpy.context.object
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 2.12
scene.render.engine = 'CYCLES'
scene.cycles.samples = 10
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
for name, degrees in [('three-quarter',38),('face',14),('front',0),('side',90),('distance',0)]:
    angle = math.radians(degrees)
    cam.location = (5*math.sin(angle),-5*math.cos(angle),1.36)
    aim(cam,(0,0,.92))
    cam.data.ortho_scale = 2.12
    scene.render.resolution_x,scene.render.resolution_y = 800,1080
    if name == 'face':
        cam.location = (.5,-2.2,1.68)
        aim(cam,(0,-.17,1.667))
        cam.data.ortho_scale = .374
        scene.render.resolution_x,scene.render.resolution_y = 960,960
    if name == 'distance':
        scene.render.resolution_x,scene.render.resolution_y = 1280,720
        cam.data.type = 'PERSP'
        cam.data.sensor_fit = 'VERTICAL'
        cam.data.lens = cam.data.sensor_height/(2*math.tan(math.radians(65/2)))
        cam.location = (.75,-8.35,1.77)
        aim(cam,(.75,0,1.77))
    scene.render.filepath = '//' + name + '.png'
    if degrees == 38:
        bpy.ops.wm.save_as_mainfile(filepath=str(out/'walker.blend'),compress=True)
    bpy.ops.render.render(write_still=True)

# Compare the two original renders at identical pixel scale.
original = out.parent/'elite-walker'/'three-quarter.png'
if original.exists():
    comparison = bpy.data.images.new('V1 left, V2 right',1600,1080,alpha=False)
    frames = []
    for path in [original,out/'three-quarter.png']:
        pixels = np.empty((1080,800,4),dtype='f')
        bpy.data.images.load(str(path)).pixels.foreach_get(pixels.ravel())
        frames.append(pixels)
    comparison.pixels.foreach_set(np.concatenate(frames,axis=1).ravel())
    comparison.filepath_raw = str(out/'comparison.png')
    comparison.file_format = 'PNG'
    comparison.save()
