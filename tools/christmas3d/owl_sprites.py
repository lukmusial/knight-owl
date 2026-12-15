"""Rig Mr Owl for Santa's village (plush, no armour, Santa hat) and render his sprite frames.

    blender -b --python tools/christmas3d/owl_sprites.py -- tools/christmas3d/owl.glb <frames_dir> [size] [--test] [--portrait out.png] [--sleigh sleigh.glb] [--fight duel|snow]

The mesh is TRELLIS's (from owl_in.png, the real toy redrawn standing up); it
faces -Y, one unit tall, feet at z = -0.5. TRELLIS made the beak a ball on a
stem, so a plump one is built over it here, and so is the hat, small enough to
sit between his ears, which are pulled out bigger than TRELLIS made them. Each frame's pose is a function of the phase
of its clip, so no actions are keyed: the same script renders a clip of any
length. Five facings, as in tools/owl3d/render_iso.py; pack the frames with
tools/owl3d/pack_sprites.py. --test renders four frames only. --portrait renders
only his head and shoulders, for the HUD. --sleigh renders him sitting on the dog
sleigh, and the sleigh empty, in nine headings a sixteenth of a turn apart (the
game mirrors the other seven); give it a size SLEIGH_VIEW / VIEW times the one his
own sheet was made with, so both are drawn at one scale. --fight renders what he does in
the duel (with a candy cane) or the snowball fight, from the side and facing right, as
fight_sprites.py does his opponents. Blender 5.x.
"""
import bpy, bmesh, json, math, os, sys
from mathutils import Matrix, Quaternion, Vector, noise
from bpy_extras.object_utils import world_to_camera_view

argv = sys.argv[sys.argv.index('--') + 1:]
TEST = '--test' in argv
PORTRAIT = argv[argv.index('--portrait') + 1] if '--portrait' in argv else None
if PORTRAIT:
    argv = argv[:argv.index('--portrait')]
SLEIGH = argv[argv.index('--sleigh') + 1] if '--sleigh' in argv else None
if SLEIGH:
    argv = argv[:argv.index('--sleigh')]
FIGHT = argv[argv.index('--fight') + 1] if '--fight' in argv else None
if FIGHT:
    argv = argv[:argv.index('--fight')]
argv = [a for a in argv if a != '--test']
SRC, OUT = argv[0], argv[1]
SIZE = int(argv[2]) if len(argv) > 2 else 224
# colours read off the photo of the toy, under the light of this scene
FUR = (0.80, 0.755, 0.67, 1)            # ivory
ROOTS = (0.34, 0.25, 0.19, 1)           # what shows between the tufts
ORANGE = (0.80, 0.27, 0.02, 1)          # his felt feet and beak
TAU = 2 * math.pi
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=SRC)
owl = next(o for o in scene.objects if o.type == 'MESH')
owl.data.transform(owl.matrix_world)
owl.parent = None
owl.matrix_world = Matrix()
for p in owl.data.polygons:
    p.use_smooth = True


def ramp(v, a, b):
    k = max(0.0, min(1.0, (v - a) / (b - a)))
    return k * k * (3 - 2 * k)


# ears: the toy's are the big blunt corners of its head, and a hat has to leave them standing
for v in owl.data.vertices:
    x, y, z = v.co
    k = ramp(abs(x), 0.09, 0.20) * ramp(z, 0.34, 0.48)
    out = abs(x) - 0.19
    v.co = (math.copysign(0.205 + out * 1.4, x) * k + x * (1 - k), y + (y + 0.03) * 0.6 * k, z + 0.06 * k)


# the beak TRELLIS made is a white ball on a stem standing out of his face
# (to y -0.278 where the face is at -0.205); press it back into the face, so
# only the orange beak built below stands out of it
FACE_Y = -0.205
for v in owl.data.vertices:
    x, y, z = v.co
    if y >= FACE_Y:
        continue
    d = math.sqrt((x / 0.085) ** 2 + ((z - 0.175) / 0.095) ** 2)
    w = 1 - ramp(d, 0.65, 1.0)
    v.co.y = y + (FACE_Y - y) * 0.85 * w

def node(tree, kind):
    return next(n for n in tree.nodes if n.type == kind)


def material(name, colour, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = node(m.node_tree, 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = colour
    bsdf.inputs['Roughness'].default_value = rough
    return m


def felt_colours(tree, texture, out):
    """The model's own colours, with whatever is orange brought to the toy's felt and the rest to its fur."""
    add_node = tree.nodes.new
    hsv = add_node('ShaderNodeSeparateColor')
    hsv.mode = 'HSV'
    tree.links.new(texture, hsv.inputs[0])
    orange = add_node('ShaderNodeMapRange')             # how orange a texel is, by its saturation
    for k, v in ((1, 0.35), (2, 0.6), (3, 0), (4, 1)):
        orange.inputs[k].default_value = v
    tree.links.new(hsv.outputs[1], orange.inputs[0])

    def mix(blend, a, b, factor=1):
        n = add_node('ShaderNodeMix')
        n.data_type, n.blend_type = 'RGBA', blend
        colours = [s for s in n.inputs if s.type == 'RGBA']
        for socket, v in ((n.inputs[0], factor), (colours[0], a), (colours[1], b)):
            if hasattr(v, 'node'):
                tree.links.new(v, socket)
            else:
                socket.default_value = v
        return next(s for s in n.outputs if s.type == 'RGBA')

    # TRELLIS's own colour only says what is dark (the eyes) and what is orange: the fur is ivory on
    # its tufts and brown between them, and the face is smooth and stays white
    dark = add_node('ShaderNodeMapRange')
    for k, v in ((1, 0.12), (2, 0.3), (3, 0), (4, 1)):
        dark.inputs[k].default_value = v
    tree.links.new(hsv.outputs[2], dark.inputs[0])
    hollow = add_node('ShaderNodeMapRange')
    for k, v in ((1, 0.43), (2, 0.515), (3, 0), (4, 1)):
        hollow.inputs[k].default_value = v
    tree.links.new(add_node('ShaderNodeNewGeometry').outputs['Pointiness'], hollow.inputs[0])
    face = add_node('ShaderNodeAttribute')
    face.attribute_name = 'face'
    coat = mix('MIX', mix('MIX', ROOTS, FUR, hollow.outputs[0]), (0.90, 0.89, 0.90, 1), face.outputs['Fac'])
    coat = mix('MIX', (0.01, 0.01, 0.012, 1), coat, dark.outputs[0])
    tree.links.new(mix('MIX', coat, ORANGE, orange.outputs[0]), out)


# the face: the smooth plate between the fur of the crown and the chin
plate = owl.data.attributes.new('face', 'FLOAT', 'POINT')
for v in owl.data.vertices:
    x, y, z = v.co
    far = math.hypot(x / 0.185, (z - 0.2) / 0.14)
    plate.data[v.index].value = 1 - ramp(far, 0.92, 1.04) if y < -0.1 else 0


for m in owl.data.materials:
    tree = m.node_tree
    bsdf = node(tree, 'BSDF_PRINCIPLED')
    bsdf.inputs['Metallic'].default_value = 0
    for link in list(tree.links):
        if link.to_socket == bsdf.inputs['Metallic']:
            tree.links.remove(link)
    bsdf.inputs['Roughness'].default_value = 0.85
    base = bsdf.inputs['Base Color']
    if base.is_linked:
        felt_colours(tree, base.links[0].from_socket, base)

# --- hat: a tube along a curve that rises, tips over to his left and hangs ------
HAT_AT = Vector((0, -0.05, 0.48))
TILT = Matrix.Rotation(math.radians(-7), 3, 'X')
SPINE = [(0, 0, 0), (-0.005, 0.01, 0.10), (0.01, 0.02, 0.20), (0.075, 0.03, 0.27), (0.165, 0.035, 0.245), (0.225, 0.035, 0.15)]
RADII = [0.125, 0.12, 0.10, 0.078, 0.048, 0.024]
POM = 0.065
RING = 40


def smooth_curve(points, radii, steps=8):
    pts = [Vector(p) for p in points]
    out = []
    for i in range(len(pts) - 1):
        a, b, c, d = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
        for s in range(steps):
            u = s / steps
            p = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3)
            out.append((p, radii[i] + (radii[i + 1] - radii[i]) * u, (i + u) / (len(pts) - 1)))
    out.append((pts[-1], radii[-1], 1.0))
    return out


def add(name, bm, mat, along):
    """A hat piece; `along` is how far up the hat each of its vertices belongs (0 brim, 1 tip)."""
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    return o, along


curve = smooth_curve(SPINE, RADII)
bm = bmesh.new()
rings, along = [], []
for i, (p, radius, k) in enumerate(curve):
    t = (curve[min(i + 1, len(curve) - 1)][0] - curve[max(i - 1, 0)][0]).normalized()
    a = (Vector(Y) - t * t.y).normalized()
    b = t.cross(a)
    ring = []
    for j in range(RING):
        th = TAU * j / RING
        r = radius * (1 + 0.02 * math.sin(3 * th + i * 0.5))
        ring.append(bm.verts.new(HAT_AT + TILT @ (p + a * r * math.cos(th) + b * r * math.sin(th))))
        along.append(k)
    rings.append(ring)
for r0, r1 in zip(rings, rings[1:]):
    for j in range(RING):
        bm.faces.new((r0[j], r0[(j + 1) % RING], r1[(j + 1) % RING], r1[j]))
bm.faces.new(rings[-1])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
RED = material('hat', (0.60, 0.02, 0.03, 1), 0.85)
WOOL = material('fur', (0.93, 0.93, 0.92, 1), 0.95)
hat = add('hat', bm, RED, along)


def fluff(bm, amount, scale):
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * amount * noise.noise(v.co * scale)


bpy.ops.mesh.primitive_torus_add(major_radius=0.125, minor_radius=0.034, major_segments=64, minor_segments=16)
torus = bpy.context.object
bm = bmesh.new()
bm.from_mesh(torus.data)
bpy.data.objects.remove(torus)
bm.transform(Matrix.Translation(HAT_AT) @ TILT.to_4x4())
fluff(bm, 0.014, 46)
brim = add('brim', bm, WOOL, [0.0] * len(bm.verts))
pom_at = HAT_AT + TILT @ (Vector(SPINE[-1]) + (Vector(SPINE[-1]) - Vector(SPINE[-2])).normalized() * POM * 0.7)
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=4, radius=POM, matrix=Matrix.Translation(pom_at))
fluff(bm, 0.009, 52)
pom = add('pom', bm, WOOL, [2.0] * len(bm.verts))

# --- beak: plump, pointing down a little, over the ball TRELLIS made ----------------
# BEAK scales it about where it meets his face (0.7 since 2026-12-15: it was too big)
BEAK = 0.7
BEAK_ROOT = Vector((0, -0.17, 0.183))
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1)
for v in bm.verts:
    x, y, z = v.co
    narrow = 1 - 0.42 * max(0, -z) ** 1.5
    p = Vector((0.062 * x * narrow, -0.232 + 0.062 * y - 0.016 * max(0, -z), 0.183 + 0.05 * z - 0.012 * max(0, -y)))
    v.co = BEAK_ROOT + (p - BEAK_ROOT) * BEAK
beak = add('beak', bm, material('beak', ORANGE, 0.9), [])[0]

# --- skates: a blade under each foot, shown only on the ice ------------------------------
BLADE = 0.05
blades = []
for side in (-1, 1):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0.15 * side, -0.05, -0.5 - BLADE / 2)) @ Matrix.Diagonal((0.026, 0.34, BLADE, 1)))
    for v in bm.verts:
        if v.co.y < -0.1:
            v.co.y -= 0.05 * (v.co.z > -0.5 - BLADE / 2)       # the toe curves up and forward
    blades.append(add('blade', bm, material('steel', (0.45, 0.52, 0.62, 1), 0.3), [])[0])

# --- skeleton ---------------------------------------------------------------------
def on_hat(p):
    return tuple(HAT_AT + TILT @ Vector(p))


BONES = {   # name: (head, tail, parent)
    'root': ((0, 0, -0.5), (0, 0, -0.4), None),
    'body': ((0, 0, -0.38), (0, 0, 0.0), 'root'),
    'head': ((0, -0.04, 0.02), (0, -0.04, 0.4), 'body'),
    'leg.R': ((-0.15, 0, -0.34), (-0.15, 0, -0.48), 'body'),
    'leg.L': ((0.15, 0, -0.34), (0.15, 0, -0.48), 'body'),
    'arm.R': ((-0.22, 0, 0.0), (-0.42, 0, -0.17), 'body'),
    'arm.L': ((0.22, 0, 0.0), (0.42, 0, -0.17), 'body'),
    'tail': ((0, 0.2, -0.34), (0, 0.28, -0.36), 'body'),
    'hat.1': (on_hat(SPINE[1]), on_hat(SPINE[2]), 'head'),
    'hat.2': (on_hat(SPINE[2]), on_hat(SPINE[4]), 'hat.1'),
    'pom': (on_hat(SPINE[4]), tuple(pom_at), 'hat.2'),
}
BONES['grip'] = ((-0.41, 0, -0.155), (-0.41, -0.06, -0.155), 'arm.R')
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


def body_weights(p):
    """Which bones move a point of the owl: everything starts on the body and is handed over in soft bands."""
    x, y, z = p
    w = {}
    left = 1.0
    side = 'R' if x < 0 else 'L'
    for name, share in (
            ('head', ramp(z, 0.02, 0.08) * (1 - ramp(abs(x), 0.2, 0.24) * ramp(-z, -0.1, -0.06))),
            ('arm.' + side, ramp(abs(x), 0.215 + 0.035 * ramp(-z, 0, 0.12), 0.29) * ramp(z, -0.28, -0.24)),
            ('leg.' + side, ramp(-z, 0.36, 0.43) * ramp(abs(x), 0.02, 0.06))):
        w[name] = share * left
        left -= w[name]
    w['body'] = left
    return w


def hat_weights(k):
    if k > 1:
        return {'pom': 1}
    a, b, c = ramp(k, 0.15, 0.45), ramp(k, 0.4, 0.7), ramp(k, 0.75, 1)
    return {'head': 1 - a, 'hat.1': a * (1 - b), 'hat.2': a * b * (1 - c), 'pom': a * b * c}


def skin(o, weights):
    groups = {n: o.vertex_groups.new(name=n) for n in BONES}
    for v, w in zip(o.data.vertices, weights):
        for n, share in w.items():
            if share > 0.001:
                groups[n].add([v.index], share, 'REPLACE')
    o.parent = rig
    o.modifiers.new('rig', 'ARMATURE').object = rig


skin(owl, [body_weights(v.co) for v in owl.data.vertices])
for o, bone in zip(blades, ('leg.R', 'leg.L')):
    skin(o, [{bone: 1}] * len(o.data.vertices))
skin(beak, [{'head': 1}] * len(beak.data.vertices))
for o, k in (hat, brim, pom):
    skin(o, [hat_weights(v) for v in k])

# --- the sleigh: its rope end goes first ------------------------------------------------
SEAT = 0.2                        # how far sitting on it lifts him
sleigh = None
if SLEIGH:
    bpy.ops.import_scene.gltf(filepath=SLEIGH)
    sleigh = next(o for o in bpy.context.selected_objects if o.type == 'MESH')
    sleigh.data.transform(sleigh.matrix_world)
    sleigh.parent = None
    low = min(v.co.z for v in sleigh.data.vertices)
    sleigh.data.transform(Matrix.Translation((0, 0, -0.5)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z')
                          @ Matrix.Diagonal((1.6, 1.75, 1.05, 1)) @ Matrix.Translation((0, 0, -low)))
    sleigh.matrix_world = Matrix()
    for p in sleigh.data.polygons:
        p.use_smooth = True
    for m in sleigh.data.materials:
        node(m.node_tree, 'BSDF_PRINCIPLED').inputs['Roughness'].default_value = 0.8
    sleigh.parent = rig

# --- what he fights with, in his right wing ------------------------------------------------
cane = ball = None
if FIGHT:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import fight_kit as kit
    from fight_kit import keys
    WING = Vector(BONES['grip'][0])
    cane = kit.candy_cane(0.42, 0.021, 0.062)
    kit.hold(cane, rig, 'grip', WING + Vector((0.02, 0.05, 0)), Matrix.Rotation(math.radians(90), 4, 'X'))
    ball = kit.snowball(0.055)
    kit.hold(ball, rig, 'grip', WING + Vector((-0.02, -0.02, 0.03)), Matrix())

# --- poses --------------------------------------------------------------------------
def pose(turns, moves):
    """turns: bone -> [(world axis, degrees)]; moves: bone -> world offset."""
    for b in rig.pose.bones:
        b.rotation_mode = 'QUATERNION'
        rest = arm.bones[b.name].matrix_local.to_3x3().inverted()
        q = Quaternion()
        for axis, deg in turns.get(b.name, []):
            q = q @ Quaternion((rest @ Vector(axis)).normalized(), math.radians(deg))
        b.rotation_quaternion = q
        b.location = rest @ Vector(moves.get(b.name, (0, 0, 0)))


def walk(k):
    """One stride. He bobs twice in it; the hat's tip and the pompom follow a beat late, the pompom farthest."""
    ph = k * TAU
    s, c = math.sin(ph), math.cos(ph)
    tip, ball = math.sin(2 * ph - 1.3), math.sin(2 * ph - 2.2)
    pose({
        'leg.R': [(X, -30 * s)], 'leg.L': [(X, 30 * s)],
        'body': [(Y, 6 * s), (Z, -4 * s), (X, 3)],
        'head': [(Y, -4 * s), (Z, 3 * s)],
        'arm.R': [(Y, 9 + 9 * abs(c)), (X, 16 * s)], 'arm.L': [(Y, -9 - 9 * abs(c)), (X, -16 * s)],
        'tail': [(Z, -12 * s)],
        'hat.1': [(Y, 7 * tip)], 'hat.2': [(Y, 17 * tip), (X, 8 * math.sin(ph - 1))],
        'pom': [(Y, 34 * ball), (X, 14 * math.sin(ph - 1.8))],
    }, {'body': (0, 0, 0.03 * abs(c) - 0.008), 'leg.R': (0, 0, 0.045 * max(0, c)), 'leg.L': (0, 0, 0.045 * max(0, -c))})


def idle(k):
    ph = k * TAU
    s = math.sin(ph)
    pose({
        'body': [(X, 1.5 * s)], 'head': [(Y, 3 * s), (X, -1.5 * abs(s))],
        'arm.R': [(Y, 3 * s)], 'arm.L': [(Y, -3 * s)], 'tail': [(Z, 6 * s)],
        'hat.2': [(Y, 4 * math.sin(ph - 0.8))], 'pom': [(Y, 8 * math.sin(ph - 1.5))],
    }, {'body': (0, 0, 0.006 * s)})


def skate(k):
    """Two long strokes: he leans over the skate that carries him and trails the other out behind, wings wide."""
    ph = k * TAU
    s = math.sin(ph)
    right, left = max(0, s), max(0, -s)
    pose({
        'leg.R': [(X, -34 * right), (Y, 22 * right)], 'leg.L': [(X, -34 * left), (Y, -22 * left)],
        'body': [(X, 11), (Y, -9 * s), (Z, 6 * s)],
        'head': [(X, -7), (Y, 6 * s)],
        'arm.R': [(Y, 34 + 14 * s)], 'arm.L': [(Y, -34 + 14 * s)],
        'hat.1': [(X, -8)], 'hat.2': [(X, -14), (Y, 10 * math.sin(ph - 0.9))],
        'pom': [(X, -22), (Y, 20 * math.sin(ph - 1.6))],
    }, {'root': (0, 0, BLADE), 'body': (0.05 * s, 0, 0), 'leg.R': (0, 0, 0.03 * right), 'leg.L': (0, 0, 0.03 * left)})


def glide(k):
    pose({
        'body': [(X, 7)], 'head': [(X, -5)],
        'leg.R': [(X, 6)], 'leg.L': [(X, -8)],
        'arm.R': [(Y, 30)], 'arm.L': [(Y, -30)],
        'hat.2': [(X, -10)], 'pom': [(X, -18)],
    }, {'root': (0, 0, BLADE)})


def ride(k):
    """Sitting on the sleigh, feet out in front, wings on the edge of it, the hat blown back."""
    ph = k * TAU
    s, late = math.sin(ph), math.sin(ph - 1.2)
    pose({
        'body': [(X, -5 + 2 * s)], 'head': [(X, 5 - 2 * s), (Y, 2 * late)],
        'leg.R': [(X, -62)], 'leg.L': [(X, -62)],
        'arm.R': [(Y, 16 + 3 * s), (X, -22)], 'arm.L': [(Y, -16 - 3 * s), (X, -22)],
        'hat.1': [(X, -9)], 'hat.2': [(X, -20 + 5 * late), (Y, 6 * s)], 'pom': [(X, -24 + 9 * math.sin(ph - 2))],
    }, {'root': (0, 0.14, SEAT + 0.012 * s), 'leg.R': (0, -0.05, 0.03), 'leg.L': (0, -0.05, 0.03)})


def turned(steps):
    q = Quaternion()
    for axis, deg in steps:
        q = q @ Quaternion(axis, math.radians(deg))
    return q


def fight_pose(point, turns, moves=None):
    """A pose with the cane pointing `point` degrees over the level, whatever the wing that holds it does."""
    held = turned(turns.get('root', [])) @ turned(turns.get('body', [])) @ turned(turns.get('arm.R', []))
    axis, angle = (held.inverted() @ Quaternion(X, math.radians(-point))).to_axis_angle()
    turns['grip'] = [(axis, math.degrees(angle))]
    pose(turns, moves or {})


def fencer(wing, lift, lean, point, spread=1.0, hat=0.0, twist=0.0, drop=0.0):
    """Right foot and right wing forward; `wing` is how far round to the front it is, `lift` how high."""
    fight_pose(point, {
        'leg.R': [(X, -20 * spread)], 'leg.L': [(X, 20 * spread)],
        'body': [(X, lean), (Z, 12 + twist)], 'head': [(Z, -10 - twist), (X, -lean * 0.6)],
        'arm.R': [(Z, wing), (Y, lift)], 'arm.L': [(Y, -46), (Z, 20)],
        'hat.1': [(X, -hat)], 'hat.2': [(X, -2 * hat)], 'pom': [(X, -3 * hat)], 'tail': [(X, 6)],
    }, {'root': (0, 0, -drop)})


def guard(k):
    s = math.sin(k * TAU)
    fencer(62, 28 + 4 * s, 3, 30 + 5 * s, 1 + 0.1 * s, 2 * math.sin(k * TAU - 1), 0, 0.006 * s)


def thrust(k):
    go = keys(k, (0, 0), (0.22, -0.35), (0.5, 1), (0.72, 1), (1, 0))
    f, b = max(0, go), min(0, go)
    fencer(62 + 18 * f + 40 * b, 28 + 10 * f, 3 + 17 * go, 30 - 28 * f - 30 * b, 1 + 0.7 * f, 5 * go, 18 * go, 0.02 * f)


def parry(k):
    up = keys(k, (0, 0), (0.35, 1), (0.6, 1), (1, 0))
    fencer(62 + 8 * up, 28 + 26 * up, 3 - 13 * up, 30 + 66 * up, 1 - 0.2 * up, -4 * up, -10 * up)


def hurt(k):
    b = keys(k, (0, 0), (0.3, 1), (0.65, 0.8), (1, 0))
    fencer(62 - 50 * b, 28 + 26 * b, 3 - 21 * b, 30 + 80 * b, 1 - 0.3 * b, -7 * b, -14 * b)


def cheer(k):
    """Hopping, both wings up."""
    s, f = math.sin(k * TAU), math.sin(2 * k * TAU)
    hop = max(0, f)
    fight_pose(70 + 22 * s, {
        'leg.R': [(X, 12 * hop)], 'leg.L': [(X, 12 * hop)], 'body': [(X, -4 + 4 * f), (Z, 10)], 'head': [(X, -7 + 3 * f), (Z, -8)],
        'arm.R': [(Z, 26), (Y, 82 + 9 * f)], 'arm.L': [(Y, -82 - 9 * f)],
        'hat.1': [(X, 5 * f)], 'hat.2': [(X, 12 * math.sin(2 * k * TAU - 0.8))], 'pom': [(X, 20 * math.sin(2 * k * TAU - 1.6))],
    }, {'root': (0, 0, 0.07 * hop)})


def ready(k):
    s = math.sin(k * TAU)
    fight_pose(0, {'body': [(X, 2 * s), (Z, 10)], 'head': [(Z, -8 + 3 * s)], 'arm.R': [(Z, 44), (Y, 44 + 4 * s)], 'arm.L': [(Y, -14 - 3 * s)],
                   'hat.2': [(Y, 5 * math.sin(k * TAU - 1))], 'pom': [(Y, 9 * math.sin(k * TAU - 1.7))]}, {'root': (0, 0, 0.006 * s)})


def throw(k):
    """Wind up, over the top; the ball leaves the wing at 0.5."""
    wing = keys(k, (0, 44), (0.33, -38), (0.55, 84), (0.75, 100), (1, 44))
    lift = keys(k, (0, 44), (0.33, 84), (0.5, 66), (0.75, -6), (1, 44))
    lean = keys(k, (0, 0), (0.33, -13), (0.6, 18), (1, 0))
    fight_pose(0, {'body': [(X, lean), (Z, 10 + lean * 1.3)], 'head': [(Z, -8 - lean), (X, -lean * 0.5)], 'leg.R': [(X, -max(0, lean) * 1.2)], 'leg.L': [(X, max(0, lean) * 1.2)],
                   'arm.R': [(Z, wing), (Y, lift)], 'arm.L': [(Y, -30 - lean), (Z, -14)], 'hat.1': [(X, -lean * 0.3)], 'hat.2': [(X, -lean)], 'pom': [(X, -lean * 1.5)]})


def splat(k):
    """A snowball in the face."""
    b = keys(k, (0, 0), (0.3, 1), (0.7, 0.85), (1, 0))
    fight_pose(0, {'body': [(X, -20 * b), (Z, 10)], 'head': [(X, -12 * b), (Z, -8)], 'leg.R': [(X, -16 * b)], 'arm.R': [(Z, 44 - 30 * b), (Y, 44 + 34 * b)], 'arm.L': [(Y, -14 - 60 * b)],
                   'hat.1': [(X, -10 * b)], 'hat.2': [(X, -24 * b)], 'pom': [(X, -30 * b)]})


CLIPS = {'walk': (walk, 8), 'idle': (idle, 6), 'skate': (skate, 8), 'glide': (glide, 1)}

# --- camera, light, render -------------------------------------------------------------
scene.render.engine = 'CYCLES'
scene.cycles.samples = 48
scene.cycles.use_denoising = True
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    scene.cycles.device = 'GPU'
except Exception as e:
    print('rendering on the CPU:', e)
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = SIZE
scene.view_settings.view_transform = 'Standard'
world = bpy.data.worlds.new('w')
scene.world = world
world.use_nodes = True
bg = node(world.node_tree, 'BACKGROUND')
bg.inputs[0].default_value = (0.86, 0.91, 1, 1)
bg.inputs[1].default_value = 0.65
for energy, at, colour in ((2.6, (-1.0, -1.6, 2.6), (1, 0.97, 0.92)), (0.9, (1.8, 0.4, 1.2), (0.85, 0.9, 1)), (0.7, (0.5, 2, 1.5), (0.8, 0.88, 1))):
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.color, sun.data.angle = energy, colour, 0.2
    sun.rotation_euler = (-Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(sun)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
scene.collection.objects.link(cam)
scene.camera = cam
cam.data.type = 'ORTHO'
VIEW, SLEIGH_VIEW = 1.6, 2.2
cam.data.ortho_scale = SLEIGH_VIEW if SLEIGH else VIEW
elev = math.asin(0.5)
target = Vector((0, 0, 0.08))
cam.location = target + 10 * Vector((math.cos(elev) / math.sqrt(2), -math.cos(elev) / math.sqrt(2), math.sin(elev)))
cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()

# at rotation 0 he looks down-left on screen; the game mirrors the three facings not rendered
FACINGS = {'down': 45, 'down_right': 90, 'right': 135, 'up_right': 180, 'up': 225}
os.makedirs(OUT, exist_ok=True)
bpy.context.view_layer.update()
feet = world_to_camera_view(scene, cam, Vector((0, 0 if SLEIGH else -0.04, -0.5)))
if PORTRAIT:
    for o in blades:
        o.hide_render = True
    idle(0)
    cam.data.ortho_scale = 1.08
    at = Vector((0, 0, 0.33))
    cam.location = at + Vector((1.2, -10, 1.6))
    cam.rotation_euler = (at - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.abspath(PORTRAIT)
    bpy.ops.render.render(write_still=True)
    sys.exit()
if FIGHT:
    kit.stage(scene, 1.9, Vector((0, 0, 0.1)), SIZE)
    for o in blades:
        o.hide_render = True

    def show(clip, k):
        cane.hide_render = FIGHT != 'duel'
        ball.hide_render = not (clip == 'stand' or clip == 'throw' and k < 0.5)

    kit.render(scene, rig, {'guard': (guard, 6), 'thrust': (thrust, 8), 'parry': (parry, 6), 'hurt': (hurt, 6), 'cheer': (cheer, 8)} if FIGHT == 'duel'
               else {'stand': (ready, 6), 'throw': (throw, 8), 'hurt': (splat, 6), 'cheer': (cheer, 8)}, 56, OUT, SIZE, (0, 0, -0.5), show,
               ([('guard', 0), ('thrust', 1), ('thrust', 4), ('parry', 2), ('hurt', 2), ('cheer', 1)] if FIGHT == 'duel'
                else [('stand', 0), ('throw', 2), ('throw', 3), ('throw', 5), ('hurt', 2), ('cheer', 1)]) if TEST else None)
    sys.exit()
if SLEIGH:
    FACINGS = {'h%d' % k: 45 + 22.5 * k for k in range(9)}
    CLIPS = {'ride': (ride, 4), 'parked': (idle, 1)}
jobs = [(f, c, i) for f in FACINGS for c in CLIPS for i in range(CLIPS[c][1])]
if TEST:
    jobs = [('h0', 'ride', 0), ('h2', 'ride', 1), ('h4', 'ride', 2), ('h6', 'ride', 0), ('h8', 'ride', 1), ('h3', 'parked', 0)] if SLEIGH else [('down', 'glide', 0), ('down_right', 'skate', 2), ('right', 'skate', 6), ('up', 'skate', 2)]
for facing, clip, i in jobs:
    rig.rotation_euler = (0, 0, math.radians(FACINGS[facing]))
    for o in blades:
        o.hide_render = clip not in ('skate', 'glide')
    for o in (owl, beak, hat[0], brim[0], pom[0]):
        o.hide_render = clip == 'parked'
    CLIPS[clip][0](i / CLIPS[clip][1])
    scene.render.filepath = os.path.join(OUT, '%s_%s_%d.png' % (facing, clip, i))
    bpy.ops.render.render(write_still=True)
with open(os.path.join(OUT, 'pivot.json'), 'w') as f:
    json.dump({'size': SIZE, 'pivot': {'x': round(feet.x, 4), 'y': round(1 - feet.y, 4)},
               'clips': {c: n for c, (_, n) in CLIPS.items()}, 'facings': list(FACINGS)}, f)
print('RENDERED', len(jobs), 'frames')
