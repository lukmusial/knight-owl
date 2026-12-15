"""Make the sleigh husky out of the free one.

    blender -b --python tools/christmas3d/husky.py -- tools/christmas3d/husky_free.glb tools/christmas3d/husky.blend

The free husky (Quaternius, CC0, from Poly Pizza) is thin and realistic, with
good walk, gallop and idle animations. This keeps its skeleton and gives it a
bigger head, pricked ears, a bushy tail, rounder legs, clearer coat colours
and a red harness. The result is stood up like the generated characters: one
tile unit tall, feet on the ground, facing -Y, everything hanging off an
empty called `body`, for tools/monsters3d/render_monster_iso.py to pose.
"""
import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
BONE_SCALE = {'Neck3': (1.42, 1.42, 1.42), 'Tail1': (2.0, 0.85, 2.0), 'Torso3': (1.12, 1, 1.12),
              'Ear1.L': (1.25, 1.2, 0.9), 'Ear1.R': (1.25, 1.2, 0.9)}
COAT = {'Material': (0.085, 0.1, 0.135), 'Material.001': (0.74, 0.78, 0.85), 'Material.003': (0.9, 0.92, 0.95),
        'Material.006': (0.02, 0.02, 0.025), 'Material.002': (0.01, 0.01, 0.012)}
CLIPS = {'idle': 'Idle', 'walk': 'Walk', 'run': 'Gallop'}
HARNESS = (0.72, 0.03, 0.035)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
mesh = next(o for o in bpy.data.objects if o.type == 'MESH' and o.vertex_groups)
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o is not mesh:
        bpy.data.objects.remove(o)

# --- the clips, each with the new proportions keyed into it ---
for name in list(CLIPS.values()):
    act = bpy.data.actions[name]
    act.use_fake_user = True
for act in list(bpy.data.actions):
    if act.name not in CLIPS.values():
        bpy.data.actions.remove(act)


def play(act):
    # an action only moves the bones it has keys for: put the rest back first
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    arm.animation_data_create()
    for t in arm.animation_data.nla_tracks:
        t.mute = True
    arm.animation_data.action = act
    if hasattr(arm.animation_data, 'action_slot') and act.slots:
        arm.animation_data.action_slot = act.slots[0]


for name in CLIPS.values():
    act = bpy.data.actions[name]
    play(act)
    f0, f1 = (int(v) for v in act.frame_range)
    for f in range(f0, f1 + 1):
        bpy.context.scene.frame_set(f)
        for bone, scale in BONE_SCALE.items():
            pb = arm.pose.bones[bone]
            pb.scale = scale
            pb.keyframe_insert('scale', frame=f)

# --- softer, rounder, and in clearer colours ---
for m in mesh.data.materials:
    key = m.name
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = COAT.get(key, (0.5, 0.5, 0.5)) + (1,)
    b.inputs['Roughness'].default_value = 0.75
    b.inputs['Metallic'].default_value = 0.0
size = max(abs(c) for v in mesh.data.vertices for c in v.co)
bm = bmesh.new()
bm.from_mesh(mesh.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=size * 1e-4)
# the tips of the ears keep their points: a crease on every edge that meets there
crease = bm.edges.layers.float.get('crease_edge') or bm.edges.layers.float.new('crease_edge')
ears = [g.index for g in mesh.vertex_groups if g.name.startswith('Ear')]
deform = bm.verts.layers.deform.active
for e in bm.edges:
    if all(any(v[deform].get(g, 0) > 0.5 for g in ears) for v in e.verts):
        e[crease] = 0.75
bm.to_mesh(mesh.data)
bm.free()
for p in mesh.data.polygons:
    p.use_smooth = True
if mesh.data.has_custom_normals:
    mesh.data.normals_split_custom_set([(0, 0, 0)] * len(mesh.data.loops))
plump = mesh.vertex_groups.new(name='plump')
for v in mesh.data.vertices:
    in_ear = any(g.group in ears and g.weight > 0.3 for g in v.groups)
    plump.add([v.index], 0.05 if in_ear else 1.0, 'REPLACE')
d = mesh.modifiers.new('plump', 'DISPLACE')
d.strength = 0.042 * size
d.mid_level = 0
d.vertex_group = 'plump'
s = mesh.modifiers.new('round', 'SUBSURF')
s.levels = s.render_levels = 2

# --- the harness: a collar and a girth strap, shrunk onto the coat ---
play(bpy.data.actions['Idle'])
bpy.context.scene.frame_set(0)
bpy.context.view_layer.update()
red = bpy.data.materials.new('harness')
red.use_nodes = True
rb = next(n for n in red.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
rb.inputs['Base Color'].default_value = HARNESS + (1,)
rb.inputs['Roughness'].default_value = 0.5
gold = bpy.data.materials.new('bell')
gold.use_nodes = True
gb = next(n for n in gold.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
gb.inputs['Base Color'].default_value = (0.9, 0.58, 0.1, 1)
gb.inputs['Roughness'].default_value = 0.35


def coat_at():
    """The dog as it stands, in world space, to lay straps on"""
    dg = bpy.context.evaluated_depsgraph_get()
    ev = mesh.evaluated_get(dg)
    me = ev.to_mesh()
    pts = [ev.matrix_world @ v.co for v in me.vertices]
    ev.to_mesh_clear()
    return pts


coat = coat_at()


def strap(name, bone, centre, normal, reach, width, thick, spare=1.0):
    """A band round the body in the plane at `centre`, following the coat there"""
    n = Vector(normal).normalized()
    u = Vector((1, 0, 0))
    v = n.cross(u).normalized()
    near = [p - centre for p in coat if abs((p - centre).dot(n)) < width * 1.2 and (p - centre).length < reach]
    STEPS = 28
    verts, faces = [], []
    radii = []
    for i in range(STEPS):
        a = i / STEPS * math.tau
        dirn = u * math.cos(a) + v * math.sin(a)
        best = 0.0
        for p in near:
            flat = p - n * p.dot(n)
            if flat.length > 1e-6 and flat.normalized().dot(dirn) > math.cos(math.tau / STEPS * 0.9):
                best = max(best, flat.length)
        radii.append(best)
    known = [r for r in radii if r > 0]
    radii = [r or sum(known) / len(known) for r in radii]
    radii = [(radii[i - 1] + 2 * radii[i] + radii[(i + 1) % STEPS]) / 4 * spare for i in range(STEPS)]
    for i in range(STEPS):
        a = i / STEPS * math.tau
        dirn = u * math.cos(a) + v * math.sin(a)
        for side, out in ((-1, 0), (-1, 1), (1, 1), (1, 0)):
            verts.append(centre + dirn * (radii[i] + thick * (out * 1.5 - 0.5)) + n * side * width / 2)
    for i in range(STEPS):
        j = (i + 1) % STEPS
        for k in range(4):
            faces.append((i * 4 + k, i * 4 + (k + 1) % 4, j * 4 + (k + 1) % 4, j * 4 + k))
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in verts], [], faces)
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(red)
    for p in me.polygons:
        p.use_smooth = True
    bv = o.modifiers.new('soft', 'BEVEL')
    bv.width = thick * 0.4
    bv.segments = 2
    hang(o, bone)
    return radii, v


def hang(o, bone):
    """Parent to a bone where it stands now"""
    w = o.matrix_world.copy()
    o.parent = arm
    o.parent_type = 'BONE'
    o.parent_bone = bone
    bpy.context.view_layer.update()
    o.matrix_world = w


def head_of(bone):
    return arm.matrix_world @ arm.pose.bones[bone].head


tall = max(p.z for p in coat) - min(p.z for p in coat)
neck = (head_of('Neck1') + head_of('Neck2')) / 2
along = head_of('Neck2') - head_of('Neck1')
radii, down = strap('collar', 'Neck1', neck, along, tall * 0.34, tall * 0.055, tall * 0.014, 1.02)
chest = head_of('Torso2') * 0.55 + head_of('Torso') * 0.45
strap('girth', 'Torso2', chest, (0, 1, 0.0), tall * 0.42, tall * 0.05, tall * 0.012, 1.0)
bpy.ops.mesh.primitive_uv_sphere_add(radius=tall * 0.036, segments=16, ring_count=10)
bell = bpy.context.active_object
bell.data.materials.append(gold)
for p in bell.data.polygons:
    p.use_smooth = True
# the bell hangs where the collar is lowest and farthest forward
side = [(neck + down * radii[7], 7), (neck - down * radii[21], 21)]
bell.location = min(side, key=lambda s: s[0].z)[0] + Vector((0, -tall * 0.03, -tall * 0.02))
bpy.context.view_layer.update()
hang(bell, 'Neck1')

# --- stand it up like the others: 1 tall, feet on the ground ---
pts = coat_at()
lo = Vector([min(p[i] for p in pts) for i in range(3)])
hi = Vector([max(p[i] for p in pts) for i in range(3)])
body = bpy.data.objects.new('body', None)
bpy.context.scene.collection.objects.link(body)
k = 1.0 / (hi.z - lo.z)
for o in [o for o in bpy.data.objects if o.parent is None and o is not body]:
    o.matrix_world = Matrix.Scale(k, 4) @ Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)) @ o.matrix_world
    o.parent = body
for clip, action in CLIPS.items():
    body['clip_' + clip] = action
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True)
print('HUSKY', OUT, 'length', round((hi.y - lo.y) * k, 2))
