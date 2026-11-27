# HAEWOL tower — procedural model in Blender (bpy), exported as GLB for Three.js
import bpy, bmesh, math
bpy.ops.wm.read_factory_settings(use_empty=True)
FLOORS, FH = 60, 0.12
H = FLOORS * FH
def width(t):          # silhouette: gentle taper + rounded crown
    w = 1.0 - 0.10 * t * t
    if t > 0.92: w *= 1 - ((t - 0.92) / 0.08) ** 2 * 0.28
    return max(w, 0.25)
def ellipse_ring(name, rx, ry, z, thick, inner=0.0, seg=72):
    bm = bmesh.new()
    if inner <= 0:
        bmesh.ops.create_circle(bm, cap_ends=True, segments=seg, radius=1.0)
    else:
        bmesh.ops.create_circle(bm, cap_ends=False, segments=seg, radius=1.0)
    for v in bm.verts: v.co.x *= rx; v.co.y *= ry
    geom = bm.faces[:] if inner <= 0 else bm.edges[:]
    ext = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:]) if inner <= 0 else None
    if ext:
        for v in [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]: v.co.z += thick
    for v in bm.verts: v.co.z += z
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); return ob

def mat(name, color, emis=None, strength=0.0, metal=0.0, rough=0.5, alpha=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if emis:
        b.inputs['Emission Color'].default_value = (*emis, 1); b.inputs['Emission Strength'].default_value = strength
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha; m.surface_render_method = 'BLENDED'
    return m

M_SLAB = mat('slab', (0.85, 0.80, 0.72), emis=(1.0, 0.62, 0.25), strength=0.6, rough=0.4)
M_GLASS = mat('glass', (0.03, 0.05, 0.09), metal=0.3, rough=0.08, alpha=0.55)
M_FIN = mat('fin', (0.72, 0.66, 0.56), metal=0.85, rough=0.32)

RX, RY = 0.62, 0.40
# floor slabs (each its own object → per-floor highlight in Three.js)
for i in range(FLOORS):
    t = i / (FLOORS - 1); w = width(t)
    ob = ellipse_ring(f'floor_{i+1:02d}', RX * w * 1.04, RY * w * 1.04, i * FH, 0.018)
    ob.data.materials.append(M_SLAB)
# glass body: lofted ellipse rings
bm = bmesh.new(); rings = []; seg = 72
for i in range(FLOORS + 1):
    t = min(i / FLOORS, 1.0); w = width(t); ring = []
    for k in range(seg):
        a = k / seg * math.tau
        ring.append(bm.verts.new((math.cos(a) * RX * w, math.sin(a) * RY * w, i * FH)))
    rings.append(ring)
for i in range(FLOORS):
    for k in range(seg):
        a, b = rings[i][k], rings[i][(k + 1) % seg]
        c, d = rings[i + 1][(k + 1) % seg], rings[i + 1][k]
        bm.faces.new((a, b, c, d))
bm.faces.new(rings[-1][::-1])
me = bpy.data.meshes.new('glass'); bm.to_mesh(me); bm.free()
g = bpy.data.objects.new('glass', me); bpy.context.collection.objects.link(g); g.data.materials.append(M_GLASS)
# vertical fins following the silhouette
FINS = 40
for k in range(FINS):
    a = k / FINS * math.tau
    bm = bmesh.new(); prev = None
    for i in range(0, FLOORS + 1, 2):
        t = min(i / FLOORS, 1.0); w = width(t)
        x, y = math.cos(a) * RX * w * 1.07, math.sin(a) * RY * w * 1.07
        nx, ny = math.cos(a) * 0.035, math.sin(a) * 0.035
        v1 = bm.verts.new((x, y, i * FH)); v2 = bm.verts.new((x + nx, y + ny, i * FH))
        if prev: bm.faces.new((prev[0], prev[1], v2, v1))
        prev = (v1, v2)
    me = bpy.data.meshes.new(f'fin_{k}'); bm.to_mesh(me); bm.free()
    f = bpy.data.objects.new(f'fin_{k:02d}', me); bpy.context.collection.objects.link(f); f.data.materials.append(M_FIN)
# podium on a rock base
pod = ellipse_ring('podium', RX * 1.9, RY * 2.3, -0.30, 0.30); pod.data.materials.append(M_FIN)
# join fins into one mesh to keep draw calls low
bpy.ops.object.select_all(action='DESELECT')
fins = [o for o in bpy.data.objects if o.name.startswith('fin_')]
for o in fins: o.select_set(True)
bpy.context.view_layer.objects.active = fins[0]; bpy.ops.object.join(); fins[0].name = 'fins'
bpy.ops.export_scene.gltf(filepath='/home/claude/haewol/blender/tower.glb', export_format='GLB', export_apply=True, export_yup=True)
print('objects', len(bpy.data.objects), 'height', H)
