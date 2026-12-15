"""Rig Trixie or the gang elf (TRELLIS meshes, standing with their arms down) and render what
they do in the two fights, seen from the side and facing left.

    blender -b --python tools/christmas3d/fight_sprites.py -- trixie|elf <frames_dir> [size] [--test] [--glb out.glb]

The mesh faces -Y, one unit tall, feet at z = -0.5. An arm is whatever lies near its hand when
you walk over the surface, so a hand beside the skirt never takes the skirt with it. --glb
writes the figure with the cane in its hand, standing at ease, for the map and card sheets
(render_villagers.sh). Blender 5.x.
"""
import bpy, bmesh, heapq, math, os, sys
from mathutils import Matrix, Quaternion, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fight_kit as kit
from fight_kit import TAU, ease, keys

argv = sys.argv[sys.argv.index('--') + 1:]
TEST = '--test' in argv
GLB = argv[argv.index('--glb') + 1] if '--glb' in argv else None
WHO, OUT = argv[0], argv[1]
SIZE = int(argv[2]) if len(argv) > 2 and argv[2].isdigit() else 420
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
TRIXIE = WHO == 'trixie'

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, WHO + '.glb'))
elf = next(o for o in scene.objects if o.type == 'MESH')
elf.data.transform(elf.matrix_world)
elf.parent = None
elf.matrix_world = Matrix()
legs = [v.co.x for v in elf.data.vertices if -0.42 < v.co.z < -0.32]
elf.data.transform(Matrix.Translation((-(min(legs) + max(legs)) / 2, 0, 0)))          # the cane put her off the middle
for m in elf.data.materials:
    tree = m.node_tree
    bsdf = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    for link in list(tree.links):
        if link.to_socket == bsdf.inputs['Metallic']:
            tree.links.remove(link)
    bsdf.inputs['Metallic'].default_value = 0
    bsdf.inputs['Roughness'].default_value = 0.75

# --- the surface as a graph: the importer splits vertices along the seams, so copies are joined -------
bm = bmesh.new()
bm.from_mesh(elf.data)
bm.verts.ensure_lookup_table()
spots, ids, where = {}, [], []
for v in bm.verts:
    key = tuple(round(c, 5) for c in v.co)
    if key not in spots:
        spots[key] = len(where)
        where.append(v.co.copy())
    ids.append(spots[key])
near = [set() for _ in where]
for e in bm.edges:
    a, b = ids[e.verts[0].index], ids[e.verts[1].index]
    if a != b:
        near[a].add(b)
        near[b].add(a)


def walk_from(starts, limit=9.0):
    """Distance over the surface from some points to every other one."""
    far = [limit] * len(where)
    todo = []
    for s in starts:
        far[s] = 0.0
        todo.append((0.0, s))
    heapq.heapify(todo)
    while todo:
        d, a = heapq.heappop(todo)
        if d > far[a]:
            continue
        for b in near[a]:
            nd = d + (where[a] - where[b]).length
            if nd < far[b]:
                far[b] = nd
                heapq.heappush(todo, (nd, b))
    return far


# the body is what hangs together with the hat's tip; the cane TRELLIS gave Trixie floats behind her
top = max(range(len(where)), key=lambda i: where[i].z)
joined = walk_from([top], 99.0)
loose = [v for v in bm.verts if joined[ids[v.index]] >= 99]
print('dropped', len(loose), 'loose vertices')

ARM = 0.215 if TRIXIE else 0.235          # over the surface from the fingertips to the shoulder
arms = {}
for side, sign in (('R', -1), ('L', 1)):
    def tip(i):
        p = where[i]
        return joined[i] < 99 and p.x * sign > 0.09 and -0.3 < p.z < -0.1 and p.y < 0.06
    hand = min((i for i in range(len(where)) if tip(i)), key=lambda i: where[i].z - 0.4 * abs(where[i].x))
    far = walk_from([hand])
    tips = [i for i in range(len(where)) if far[i] < 0.03]
    reach = [i for i in range(len(where)) if abs(far[i] - ARM) < 0.012]
    arms[side] = {'far': far, 'hand': sum((where[i] for i in tips), Vector()) / len(tips),
                  'shoulder': sum((where[i] for i in reach), Vector()) / max(1, len(reach))}
    print(side, 'hand', [round(c, 3) for c in where[hand]], 'shoulder', [round(c, 3) for c in arms[side]['shoulder']], len(reach))

# hair belongs to the head wherever it hangs: told by its colour
image = next((n.image for m in elf.data.materials for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image), None)
px = list(image.pixels) if image else []
hair = [0.0] * len(where)
uv = bm.loops.layers.uv.active
if image and TRIXIE:
    W, H = image.size
    import colorsys
    for f in bm.faces:
        for l in f.loops:
            u, v = l[uv].uv
            at = (int(v * H) % H * W + int(u * W) % W) * 4
            h, s, val = colorsys.rgb_to_hsv(*px[at:at + 3])
            i = ids[l.vert.index]
            if 0.03 < h < 0.105 and s > 0.68 and val > 0.55 and where[i].z > -0.14 and abs(where[i].x) > 0.06 and where[i].y > -0.02:
                hair[i] = 1.0

BONES = {
    'root': ((0, 0, -0.5), (0, 0, -0.4), None),
    'hips': ((0, 0, -0.26), (0, 0, -0.16), 'root'),
    'body': ((0, 0, -0.16), (0, 0, 0.0), 'hips'),
    'head': ((0, 0, 0.0), (0, 0, 0.2), 'body'),
    'hat': ((0, 0.02, 0.26), (0.02, 0.05, 0.45), 'head'),
}
for side, sign in (('R', -1), ('L', 1)):
    a = arms[side]
    elbow = a['shoulder'].lerp(a['hand'], 0.5)
    BONES['arm.' + side] = (tuple(a['shoulder']), tuple(elbow), 'body')
    BONES['fore.' + side] = (tuple(elbow), tuple(a['hand']), 'arm.' + side)
    BONES['leg.' + side] = ((0.035 * sign, 0, -0.25), (0.035 * sign, 0, -0.36), 'hips')
    BONES['shin.' + side] = ((0.035 * sign, 0, -0.36), (0.035 * sign, 0, -0.47), 'leg.' + side)

BONES['grip'] = (tuple(arms['L']['hand']), tuple(arms['L']['hand'] + Vector((0, -0.06, 0))), 'fore.L')

arm = bpy.data.armatures.new('rig')
rig = bpy.data.objects.new('rig', arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
for name, (h, t, parent) in BONES.items():
    b = arm.edit_bones.new(name)
    b.head, b.tail = h, t
    if parent:
        b.parent = arm.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')


def weights(i):
    p, w, left = where[i], {}, 1.0

    def give(bone, share):
        nonlocal left
        w[bone] = w.get(bone, 0) + share * left
        left *= 1 - share
    if hair[i]:
        hang = ease(0.06 - p.z, 0, 0.2) * 0.35          # the ends of the plaits lag a little
        return {'head': 1 - hang, 'body': hang}
    side = 'R' if p.x < 0 else 'L'
    far = arms[side]['far'][i]
    inside = 1 - ease(far, ARM - 0.035, ARM + 0.015)
    if inside > 0 and p.z < 0.02:
        give('fore.' + side, inside * (1 - ease(far, ARM * 0.45, ARM * 0.66)))
        give('arm.' + side, inside)
    give('hat', ease(p.z, 0.27, 0.42))
    give('head', ease(p.z, -0.015, 0.035))
    give('shin.' + side, ease(-p.z, 0.335, 0.385))
    give('leg.' + side, ease(-p.z, 0.27, 0.31))
    give('hips', ease(-p.z, 0.12, 0.22))
    w['body'] = w.get('body', 0) + left
    return w


each = [weights(i) for i in range(len(where))]
bm.free()
groups = {n: elf.vertex_groups.new(name=n) for n in BONES}
for v in elf.data.vertices:
    for n, share in each[ids[v.index]].items():
        if share > 0.001:
            groups[n].add([v.index], share, 'REPLACE')
bm = bmesh.new()
bm.from_mesh(elf.data)
bm.verts.ensure_lookup_table()
bmesh.ops.delete(bm, geom=[v for v in bm.verts if joined[ids[v.index]] >= 99], context='VERTS')
bm.to_mesh(elf.data)
bm.free()
for p in elf.data.polygons:
    p.use_smooth = True
elf.parent = rig
elf.modifiers.new('rig', 'ARMATURE').object = rig

# --- what she holds, in the hand nearer to us ------------------------------------------------------
HAND = arms['L']['hand']
cane = kit.candy_cane(0.34, 0.0165, 0.05)
# in the rest pose it points straight forward; `grip` turns it in the hand
kit.hold(cane, rig, 'grip', HAND + Vector((0.004, 0.035, 0.012)), Matrix.Rotation(math.radians(90), 4, 'X'))
ball = kit.snowball(0.034)
kit.hold(ball, rig, 'fore.L', HAND + Vector((0, -0.02, -0.02)), Matrix())


def pose(turns, moves=None):
    moves = moves or {}
    for b in rig.pose.bones:
        b.rotation_mode = 'QUATERNION'
        rest = arm.bones[b.name].matrix_local.to_3x3().inverted()
        q = Quaternion()
        for axis, deg in turns.get(b.name, []):
            q = q @ Quaternion((rest @ Vector(axis)).normalized(), math.radians(deg))
        b.rotation_quaternion = q
        b.location = rest @ Vector(moves.get(b.name, (0, 0, 0)))


# Turning about +X by a negative angle swings what hangs forward (-Y).
def grip(point, *above):
    """Turn the cane in the hand until it points `point` degrees over the level, whatever the arm above it does."""
    return [(X, -point - sum(above))]


def stance(spread, drop, lean, sword, back, sway=0.0, fore=-20, twist=0, point=30):
    """A fencer's stand: the left foot forward, the right one behind, the free hand up at the back."""
    pose({
        'leg.L': [(X, -spread)], 'shin.L': [(X, spread * 0.75)], 'leg.R': [(X, spread * 1.05)], 'shin.R': [(X, -spread * 0.1)],
        'body': [(X, lean), (Z, -18 + twist)], 'head': [(Z, 14 - twist), (X, -lean * 0.7 + sway)], 'hat': [(X, 4 - sway * 3)],
        'arm.L': [(X, sword)], 'fore.L': [(X, fore)], 'grip': grip(point, lean, sword, fore),
        'arm.R': [(Y, 40), (X, back)], 'fore.R': [(X, -62)],
    }, {'root': (0, 0, -drop)})


def guard(k):
    s = math.sin(k * TAU)
    stance(21 + 2 * s, 0.018 + 0.006 * s, 3, -50 + 3 * s, 42, 1.5 * math.sin(k * TAU - 0.8), -26 + 3 * s, 0, 30 + 5 * s)


def thrust(k):
    go = keys(k, (0, 0), (0.22, -0.35), (0.5, 1), (0.72, 1), (1, 0))
    f = max(0, go)
    stance(21 + 20 * f, 0.018 + 0.05 * f, 3 + 15 * go, -50 - 34 * f + 46 * min(0, go), 42 + 22 * f, -4 * go, -26 + 23 * f + 60 * min(0, go), 16 * f, 30 - 28 * f - 30 * min(0, go))


def parry(k):
    up = keys(k, (0, 0), (0.35, 1), (0.6, 1), (1, 0))
    stance(21 - 4 * up, 0.018, 3 - 13 * up, -50 - 46 * up, 42, 6 * up, -26 - 42 * up, -10 * up, 30 + 68 * up)


def hurt(k):
    b = keys(k, (0, 0), (0.3, 1), (0.65, 0.8), (1, 0))
    stance(21 - 6 * b, 0.018 - 0.012 * b, 3 - 22 * b, -50 + 78 * b, 42 - 70 * b, -12 * b, -26 + 14 * b, -14 * b, 30 + 85 * b)


def beaten(k):
    """Sits down in the snow with a bump."""
    d = keys(k, (0, 0), (0.5, 1.06), (0.7, 0.96), (1, 1))
    pose({
        'root': [(X, -8 * d)], 'leg.L': [(X, -21 - 62 * d)], 'leg.R': [(X, 22 - 98 * d)], 'shin.L': [(X, 15 + 8 * d)], 'shin.R': [(X, 10 * d)],
        'body': [(X, 3 - 2 * d), (Z, -18)], 'head': [(X, 14 * d), (Z, 14)], 'hat': [(X, 14 * d)],
        'arm.L': [(X, -50 + 70 * d)], 'fore.L': [(X, -26 + 10 * d)], 'grip': grip(30 - 22 * d, 3 - 10 * d, -50 + 70 * d, -26 + 10 * d), 'arm.R': [(Y, 40 - 20 * d), (X, 42 - 10 * d)], 'fore.R': [(X, -62 + 50 * d)],
    }, {'root': (0, 0.03 * d, -0.2 * d)})


def cheer(k):
    """Laughing: the shoulders shake, the cane is waved about."""
    s, f = math.sin(k * TAU), math.sin(2 * k * TAU)
    pose({
        'leg.L': [(X, -6)], 'leg.R': [(X, 6)], 'body': [(X, -7 + 3 * f), (Z, -18)], 'head': [(X, -9 + 5 * f), (Z, 12)], 'hat': [(X, -8 + 8 * f)],
        'arm.L': [(X, -128 + 16 * s)], 'fore.L': [(X, -30 - 12 * f)], 'grip': grip(78 + 26 * s, -7, -128 + 16 * s, -30 - 12 * f), 'arm.R': [(Y, 34 + 6 * f), (X, -18)], 'fore.R': [(X, -70)],
    }, {'root': (0, 0, 0.018 * max(0, f))})


def stand(k):
    s = math.sin(k * TAU)
    pose({'body': [(X, 2 * s), (Z, -14)], 'head': [(Z, 10 + 4 * s), (X, 2 * s)], 'hat': [(X, 5 * math.sin(k * TAU - 1))],
          'arm.L': [(X, -78 + 3 * s)], 'fore.L': [(X, -64)], 'arm.R': [(X, -30), (Y, 12)], 'fore.R': [(X, -30)]}, {'root': (0, 0, 0.01 * s)})


def throw(k):
    """Back over the shoulder, then over the top: the ball leaves the hand at 0.5."""
    arm_at = keys(k, (0, -78), (0.35, -225), (0.55, -78), (0.72, -34), (1, -78))
    fore = keys(k, (0, -64), (0.35, -58), (0.55, -8), (0.72, -20), (1, -64))
    lean = keys(k, (0, 0), (0.35, -15), (0.6, 19), (1, 0))
    pose({'body': [(X, lean), (Z, -14 - lean)], 'head': [(Z, 10 + lean * 0.7), (X, -lean * 0.5)], 'hat': [(X, -lean * 0.8)],
          'leg.L': [(X, -max(0, lean))], 'leg.R': [(X, max(0, lean))],
          'arm.L': [(X, arm_at)], 'fore.L': [(X, fore)], 'arm.R': [(X, -62 + lean * 3), (Y, 16)], 'fore.R': [(X, -24)]})


def splat(k):
    """Hit by a snowball: thrown back, both arms up."""
    b = keys(k, (0, 0), (0.35, 1), (1, 0.85))
    pose({'body': [(X, -24 * b), (Z, -14)], 'head': [(X, -20 * b), (Z, 10)], 'hat': [(X, -22 * b)],
          'arm.L': [(X, -78 - 68 * b), (Y, -24 * b)], 'fore.L': [(X, -64 + 40 * b)], 'arm.R': [(X, -30 - 100 * b), (Y, 12 + 26 * b)], 'fore.R': [(X, -30)]},
         {'root': (0, 0.02 * b, -0.01 * b)})


def ease_stand(_):
    """At ease with the cane over the shoulder, for the map and the cards."""
    pose({'arm.L': [(X, -38)], 'fore.L': [(X, -78)], 'grip': grip(112, -38, -78), 'arm.R': [(Y, 10)]})


cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
scene.collection.objects.link(cam)
scene.camera = cam

if GLB:
    rig.rotation_euler = (0, 0, 0)
    ease_stand(0)
    ball.hide_render = True
    bpy.data.objects.remove(ball)
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    for o in (elf, cane):
        me = bpy.data.meshes.new_from_object(o.evaluated_get(deps))
        me.transform(o.evaluated_get(deps).matrix_world)
        n = bpy.data.objects.new(o.name + '_still', me)
        scene.collection.objects.link(n)
        n.select_set(True)
    for o in (elf, cane, rig):
        o.select_set(False)
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(GLB), use_selection=True, export_format='GLB')
    print('WROTE', GLB)
    sys.exit()

# --- light and camera as for the cards -------------------------------------------------------------
scene.render.engine = 'BLENDER_EEVEE'
scene.eevee.taa_render_samples = 32
scene.render.film_transparent = True
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Standard'
scene.view_settings.exposure = 0.3
world = bpy.data.worlds.new('w')
scene.world = world
world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
bg.inputs[0].default_value, bg.inputs[1].default_value = (0.62, 0.68, 0.85, 1), 0.45
for energy, at, colour in ((3.2, (-0.6, -2.0, 1.8), (1, 0.97, 0.92)), (1.0, (1.6, -0.6, 1.0), (0.8, 0.87, 1)), (2.0, (0.8, 1.6, 1.2), (1, 0.85, 0.65))):
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.color, sun.data.angle = energy, colour, 0.25
    sun.rotation_euler = (-Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(sun)
kit.stage(scene, 1.6, Vector((0, 0, 0.02)), SIZE)

FENCE = {'guard': (guard, 6), 'thrust': (thrust, 8), 'parry': (parry, 6), 'hurt': (hurt, 6), 'beaten': (beaten, 6), 'cheer': (cheer, 8)}
SNOW = {'stand': (stand, 6), 'throw': (throw, 8), 'hurt': (splat, 5), 'cheer': (cheer, 8)}


def show(clip, k):
    cane.hide_render = not TRIXIE
    ball.hide_render = TRIXIE or not (clip == 'stand' or clip == 'throw' and k < 0.5)


only = [('guard', 0), ('thrust', 1), ('thrust', 4), ('parry', 2), ('hurt', 2), ('beaten', 5), ('cheer', 1), ('cheer', 3)] if TRIXIE else [('stand', 0), ('throw', 0), ('throw', 2), ('throw', 3), ('throw', 5), ('hurt', 2), ('cheer', 1), ('cheer', 3)]
# facing left on screen, and a little toward us
kit.render(scene, rig, FENCE if TRIXIE else SNOW, -54, OUT, SIZE, (0, 0, -0.5), show, only if TEST else None)
