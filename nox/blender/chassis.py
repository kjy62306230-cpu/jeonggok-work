# NOX skateboard chassis (X-ray section) — procedural Blender model → GLB
# run: /home/claude/bpyenv/bin/python chassis.py <out.glb>
import bpy, bmesh, math, sys
from mathutils import Vector

OUT = sys.argv[-1] if sys.argv[-1].endswith('.glb') else '/home/claude/nox/public/models/chassis.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene

def mat(name, col, metal=0.0, rough=0.5, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = 1.0
    return m

M = {
 'tray': mat('tray', (0.08, 0.085, 0.09), 0.8, 0.35),
 'module': mat('module', (0.12, 0.13, 0.14), 0.6, 0.4),
 'motor': mat('motor', (0.55, 0.56, 0.58), 1.0, 0.25),
 'cable': mat('cable', (0.9, 0.35, 0.08), 0.0, 0.5),
 'tire': mat('tire', (0.02, 0.02, 0.02), 0.0, 0.8),
 'rim': mat('rim', (0.3, 0.31, 0.33), 1.0, 0.3),
 'disc': mat('disc', (0.4, 0.4, 0.42), 1.0, 0.45),
 'caliper': mat('caliper', (0.72, 0.38, 0.2), 0.9, 0.35),
 'arm': mat('arm', (0.22, 0.23, 0.25), 0.9, 0.35),
}

def link(o, m, name):
    o.name = name; o.data.materials.clear(); o.data.materials.append(M[m]); return o

def bevel(o, w=0.01, seg=3):
    md = o.modifiers.new('bv', 'BEVEL'); md.width = w; md.segments = seg; md.limit_method = 'ANGLE'
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.modifier_apply(modifier='bv'); o.select_set(False)

def box(name, m, size, loc, bw=0.01):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object; o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bw: bevel(o, bw)
    bpy.ops.object.shade_smooth_by_angle()
    return link(o, m, name)

def cyl(name, m, r, depth, loc, rot=(0, 0, 0), verts=48, bw=0.004, fill='NGON'):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, location=loc, rotation=rot, vertices=verts, end_fill_type=fill)
    o = bpy.context.object
    if bw: bevel(o, bw, 2)
    bpy.ops.object.shade_smooth_by_angle()
    return link(o, m, name)

WB, TR = 2.95, 1.66      # wheelbase, track (m)
FZ, RZ = WB / 2, -WB / 2  # front/rear axle along +Z? use X forward
# coordinate: X forward, Y up, Z side (three.js friendly after export Y-up)
# Blender is Z-up; glTF exporter converts Z-up → Y-up. So build with X forward, Y side, Z up.
H = 0.34  # wheel centre height

def lathe_tire(name, loc):
    # rounded tire profile revolved around Y axis
    bm = bmesh.new(); R, r0, w = 0.36, 0.27, 0.14
    prof = []
    for k in range(25):
        a = -math.pi / 2 + math.pi * k / 24
        prof.append((r0 + (R - r0 - 0.05) + 0.05 * math.cos(a), w * math.sin(a)))
    prof = [(r0, -w)] + prof + [(r0, w)]
    vs = [bm.verts.new((px, py, 0)) for px, py in prof]
    for a, b in zip(vs, vs[1:]): bm.edges.new((a, b))
    bmesh.ops.spin(bm, geom=bm.verts[:] + bm.edges[:], angle=math.tau, steps=96, axis=(0, 1, 0), cent=(0, 0, 0))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); scn.collection.objects.link(o)
    o.location = loc
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.shade_smooth(); o.select_set(False)
    o.data.materials.append(M['tire']); return o

def rim(name, loc, side):
    parts = []
    parts.append(cyl(name + '_barrel', 'rim', 0.27, 0.24, loc, (math.pi / 2, 0, 0), 96, 0, 'NOTHING'))
    cyl(name + '_back', 'arm', 0.26, 0.01, (loc[0], loc[1] - side * 0.08, loc[2]), (math.pi / 2, 0, 0), 64, 0)
    hub = cyl(name + '_hub', 'rim', 0.06, 0.06, (loc[0], loc[1] + side * 0.1, loc[2]), (math.pi / 2, 0, 0), 32, 0.004)
    for k in range(10):
        a = math.tau * k / 10
        bpy.ops.mesh.primitive_cube_add(size=1, location=(loc[0] + math.cos(a) * 0.15, loc[1] + side * 0.1, loc[2] + math.sin(a) * 0.15))
        sp = bpy.context.object; sp.scale = (0.24, 0.025, 0.035); sp.rotation_euler = (0, -a + 0.35 * side, 0)
        bpy.ops.object.transform_apply(scale=True, rotation=True); bevel(sp, 0.006, 2)
        link(sp, 'rim', f'{name}_spoke{k}')

def fins(tag, ax):
    for k in range(9):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.135, minor_radius=0.008, location=(ax - math.copysign(0.05, ax), -0.16 + k * 0.04, H), rotation=(math.pi / 2, 0, 0))
        link(bpy.context.object, 'motor', f'fin_{tag}_{k}')

# battery tray + rails
box('tray', 'tray', (2.55, 1.46, 0.035), (0.0, 0, 0.17), 0.012)
for s in (-1, 1):
    box(f'rail_{s}', 'tray', (2.7, 0.06, 0.12), (0, s * 0.76, 0.22), 0.015)
for i in range(5):
    box(f'xbar_{i}', 'tray', (0.04, 1.46, 0.05), (-1.1 + i * 0.55, 0, 0.21), 0.008)
# 8 x 2 modules (cells are added in three.js as InstancedMesh on these)
mods = []
for i in range(8):
    for j in range(2):
        x = -1.12 + i * 0.32 + 0.16 - 0.16
        y = -0.355 + j * 0.71
        o = box(f'module_{i}_{j}', 'module', (0.29, 0.66, 0.1), (x + 0.0, y, 0.245), 0.008)
        mods.append(o)

# motors (front + rear) with inverters and half shafts
for tag, ax in (('front', FZ), ('rear', RZ)):
    cyl(f'motor_{tag}', 'motor', 0.13, 0.36, (ax - math.copysign(0.05, ax), 0, H), (math.pi / 2, 0, 0), 64, 0.01)
    for s in (-1, 1):
        cyl(f'motor_cap_{tag}_{s}', 'arm', 0.1, 0.04, (ax - math.copysign(0.05, ax), s * 0.2, H), (math.pi / 2, 0, 0), 48, 0.006)
        cyl(f'shaft_{tag}_{s}', 'arm', 0.022, 0.52, (ax, s * 0.47, H), (math.pi / 2, 0, 0), 24, 0)
    fins(tag, ax)
    box(f'inverter_{tag}', 'motor', (0.24, 0.3, 0.1), (ax - math.copysign(0.3, ax), 0, H + 0.12), 0.012)

# wheels, discs, calipers, suspension arms
for ax_name, ax in (('f', FZ), ('r', RZ)):
    for s in (-1, 1):
        y = s * TR / 2
        tire = lathe_tire(f'tire_{ax_name}{s}', (ax, y, H))
        rim(f'rim_{ax_name}{s}', (ax, y, H), s)
        cyl(f'disc_{ax_name}{s}', 'disc', 0.2, 0.03, (ax, y - s * 0.06, H), (math.pi / 2, 0, 0), 64, 0.003)
        box(f'caliper_{ax_name}{s}', 'caliper', (0.12, 0.06, 0.16), (ax - 0.12, y - s * 0.06, H + 0.12), 0.015)
        for k, dz in enumerate((-0.12, 0.14)):
            a = cyl(f'arm_{ax_name}{s}_{k}', 'arm', 0.018, 0.55, (ax, s * 0.55, H + dz), (math.pi / 2, 0, 0), 16, 0)
        cyl(f'damper_{ax_name}{s}', 'arm', 0.035, 0.42, (ax - math.copysign(0.05, ax), s * 0.58, H + 0.3), (0.35 * s, 0, 0), 24, 0.004)

# HV cables: battery → inverters (orange, beveled curves)
def cable(name, pts, r=0.018):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = p; bp.handle_left_type = bp.handle_right_type = 'AUTO'
    cu.bevel_depth = r; cu.bevel_resolution = 4; cu.resolution_u = 24
    o = bpy.data.objects.new(name, cu); scn.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.convert(target='MESH'); o.select_set(False)
    o.data.materials.append(M['cable']); return o

for s in (-1, 1):
    cable(f'hv_front_{s}', [(1.2, s * 0.12, 0.3), (1.32, s * 0.1, 0.42), (FZ - 0.3, s * 0.06, H + 0.12)])
    cable(f'hv_rear_{s}', [(-1.2, s * 0.12, 0.3), (-1.32, s * 0.1, 0.42), (RZ + 0.3, s * 0.06, H + 0.12)])

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True)
print('OK', OUT, len(bpy.data.objects), 'objects')
