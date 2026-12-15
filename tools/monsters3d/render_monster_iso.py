"""Render a prepared monster GLB as isometric sprite frames.

    blender -b --python render_monster_iso.py -- <id.glb> <out_dir>
        [--size 192] [--motion shamble] [--yaw 0] [--engine cycles|eevee]
        [--samples 32] [--clips idle,walk,attack,hit]
        [--facings down,down_right,right,up_right,up]
        [--elev 26.57] [--clip-facings idle:*,attack:down,hit:down,walk:up]
        [--exposure 0.35] [--contrast 0]

Same camera as tools/owl3d/render_iso.py (orthographic, 2:1 dimetric) so the
frames sit in the isometric view next to Mr Owl. The models have no rig, so
the life comes from object-level motion per character type: a zombie shambles,
a ghost floats, bats flap, a spider skitters, the reaper glides with a bend in
its robe. Attack leans and stretches without travelling (the game moves the
sprite toward Mr Owl itself); hit recoils and ends on the idle pose.

--elev tilts the camera: the isometric default (26.57 deg) for the map, a
shallower angle for the encounter card, where the figure stands in a painted
room seen almost head on. --clip-facings renders only the combinations a
sheet actually needs, which is what keeps the bigger card sheets affordable:
the card idles in every facing but only attacks and is hit facing the player,
and only walks away with its back turned.

A .blend instead of a .glb is a model with a skeleton (the husky,
tools/christmas3d/husky.py): an empty called `body` one unit tall, whose
`clip_<name>` properties say which action plays in which clip. The motion
tables then only add to what the skeleton does.

--smooth hides the facets of a generated mesh, --drop-loose N leaves out the
bits of it that are not joined to anything and have fewer than N vertices.

Three more clips can be asked for with --clips: cheer (two hops), sad (the
head goes down) and tug (leaning back on a strap), and run for a model with an
action for it.

Writes <facing>_<clip>_<n>.png plus pivot.json for tools/owl3d/pack_sprites.py.
Eight screen directions are covered by five rendered facings: down, down_right,
right, up_right and up. The other three are those mirrored at runtime.
"""
import bpy, sys, os, json, math
from mathutils import Matrix, Vector
from bpy_extras.object_utils import world_to_camera_view

argv = sys.argv[sys.argv.index('--') + 1:]
SRC = argv[0]
OUT = argv[1]


def opt(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default


SIZE = int(opt('--size', 192))
MOTION = opt('--motion', 'shamble')
YAW = math.radians(float(opt('--yaw', 0)))
ENGINE = opt('--engine', 'cycles')
SAMPLES = int(opt('--samples', 32))
ELEV = opt('--elev')
EXPOSURE = float(opt('--exposure', 0.35))
# extra key/rim strength for the encounter card, where the figure stands in a
# painted room and has to read against it rather than sit in a flat map tile
CONTRAST = float(opt('--contrast', 0))
CLIP_FACINGS = {}
if opt('--clip-facings'):
    for part in opt('--clip-facings').split(','):
        name, _, which = part.partition(':')
        CLIP_FACINGS[name] = None if which in ('', '*', 'all') else which.split('+')
CLIPS = {'idle': 6, 'walk': 8, 'attack': 6, 'hit': 4}
EXTRA_CLIPS = {'cheer': 8, 'sad': 4, 'tug': 6, 'run': 8}
only = opt('--clips')
if only:
    keep = only.split(',')
    CLIPS = dict((k, v) for k, v in list(CLIPS.items()) + list(EXTRA_CLIPS.items()) if k in keep)
SMOOTH = '--smooth' in argv
DROP_LOOSE = int(opt('--drop-loose', 0))
RIGGED = SRC.endswith('.blend')
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
if RIGGED:
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(SRC))
scene = bpy.context.scene


def clean(mesh):
    """The small repairs a generated mesh may need (--smooth, --drop-loose)"""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(mesh)
    # the importer splits vertices along texture seams: weld copies to see what is joined to what
    if DROP_LOOSE:
        weld = bmesh.ops.find_doubles(bm, verts=bm.verts, dist=1e-5)['targetmap']
        joined = {}
        for v in bm.verts:
            joined.setdefault(weld.get(v, v), []).append(v)
        left = set(bm.verts)
        for seed in list(bm.verts):
            if seed not in left:
                continue
            left.discard(seed)
            piece, todo = [seed], [seed]
            while todo:
                v = todo.pop()
                near = [e.other_vert(v) for e in v.link_edges] + joined[weld.get(v, v)]
                for w in near:
                    if w in left:
                        left.discard(w)
                        piece.append(w)
                        todo.append(w)
            if len(piece) < DROP_LOOSE:
                print('dropped a loose piece of %d vertices' % len(piece), flush=True)
                bmesh.ops.delete(bm, geom=piece, context='VERTS')
    bm.to_mesh(mesh)
    bm.free()
    if SMOOTH:
        for p in mesh.polygons:
            p.use_smooth = True
        if mesh.has_custom_normals:
            # averaged across the seams, so no line shows where the texture is cut
            at = {}
            for v in mesh.vertices:
                key = tuple(round(c, 5) for c in v.co)
                at[key] = at.get(key, Vector()) + v.normal
            mesh.normals_split_custom_set_from_vertices([at[tuple(round(c, 5) for c in v.co)].normalized() for v in mesh.vertices])


if RIGGED:
    body = bpy.data.objects['body']
    body.rotation_mode = 'XYZ'
else:
    # --- import and normalise: height 1, feet at z = 0, centred on the origin ---
    bpy.ops.import_scene.gltf(filepath=SRC)
    meshes = [o for o in bpy.context.view_layer.objects if o.type == 'MESH']
    for o in meshes:
        o.select_set(True)
    # what is joined keeps the texture mapping of the active one: not a plain-coloured part's, which has none
    bpy.context.view_layer.objects.active = next((m for m in meshes if m.data.uv_layers), meshes[0])
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.ops.object.join()
    body = bpy.context.view_layer.objects.active
    if SMOOTH or DROP_LOOSE:
        clean(body.data)
    # The glTF importer leaves objects in quaternion rotation mode, where writing
    # rotation_euler is silently ignored: every turn and lean below depends on this.
    body.rotation_mode = 'XYZ'
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for c in body.bound_box:
        w = body.matrix_world @ Vector(c)
        lo = Vector((min(lo.x, w.x), min(lo.y, w.y), min(lo.z, w.z)))
        hi = Vector((max(hi.x, w.x), max(hi.y, w.y), max(hi.z, w.z)))
    height = max(1e-4, hi.z - lo.z)
    k = 1.0 / height
    body.scale = (k, k, k)
    bpy.context.view_layer.update()
    bpy.ops.object.transform_apply(scale=True)
    lo2 = Vector((1e9, 1e9, 1e9))
    hi2 = Vector((-1e9, -1e9, -1e9))
    for c in body.bound_box:
        w = body.matrix_world @ Vector(c)
        lo2 = Vector((min(lo2.x, w.x), min(lo2.y, w.y), min(lo2.z, w.z)))
        hi2 = Vector((max(hi2.x, w.x), max(hi2.y, w.y), max(hi2.z, w.z)))
    body.location = (-(lo2.x + hi2.x) / 2, -(lo2.y + hi2.y) / 2, -lo2.z)
    bpy.context.view_layer.update()
    bpy.ops.object.transform_apply(location=True)


def play(clip):
    """A rigged model: the action that goes with a clip (its idle, when it has none of its own)"""
    name = body.get('clip_' + clip) or body['clip_idle']
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    act = bpy.data.actions[name]
    if rig.animation_data.action is not act:
        # an action only moves the bones it has keys for: put the rest back first
        for pb in rig.pose.bones:
            pb.matrix_basis = Matrix.Identity(4)
    rig.animation_data.action = act
    if hasattr(rig.animation_data, 'action_slot') and act.slots:
        rig.animation_data.action_slot = act.slots[0]
    return act.frame_range


# a soft bend for robes and tails (the reaper, the spectres)
bend = None
if MOTION in ('glide', 'hover') and not RIGGED:
    vg = body.vertex_groups.new(name='lower')
    idx = [v.index for v in body.data.vertices if v.co.z < 0.6]
    vg.add(idx, 1.0, 'REPLACE')
    bend = body.modifiers.new('bend', 'SIMPLE_DEFORM')
    bend.deform_method = 'BEND'
    bend.deform_axis = 'Y'
    bend.vertex_group = 'lower'
    bend.angle = 0

for m in ([] if RIGGED else body.data.materials):
    if m and m.use_nodes:
        b = m.node_tree.nodes.get('Principled BSDF')
        if b:
            b.inputs['Metallic'].default_value = 0.0
            b.inputs['Roughness'].default_value = 0.7

# --- render settings: the owl's look ---------------------------------------
if ENGINE == 'cycles':
    scene.render.engine = 'CYCLES'
else:
    try:
        scene.render.engine = 'BLENDER_EEVEE'           # Blender 5
    except TypeError:
        scene.render.engine = 'BLENDER_EEVEE_NEXT'      # Blender 4.2 to 4.5
if ENGINE == 'cycles':
    scene.cycles.device = 'CPU'
    scene.cycles.samples = SAMPLES
    scene.cycles.use_denoising = True
else:
    scene.eevee.taa_render_samples = max(16, SAMPLES)
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Standard'
scene.view_settings.exposure = EXPOSURE
scene.render.resolution_x = SIZE
scene.render.resolution_y = SIZE

world = bpy.data.worlds.new('w')
scene.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.55, 0.6, 0.75, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.35


def sun(name, direction, energy, color):
    light = bpy.data.lights.new(name, 'SUN')
    light.energy = energy
    light.color = color
    light.angle = math.radians(14)
    obj = bpy.data.objects.new(name, light)
    scene.collection.objects.link(obj)
    obj.rotation_euler = (-Vector(direction).normalized()).to_track_quat('-Z', 'Y').to_euler()


sun('key', (-1.0, -1.6, 2.4), 3.2 + 1.4 * CONTRAST, (1, 0.97, 0.92))
sun('fill', (1.8, 0.5, 1.0), 1.1 - 0.25 * CONTRAST, (0.82, 0.88, 1.0))
sun('rim', (0.4, 1.6, 0.8), 1.6 + 1.2 * CONTRAST, (1.0, 0.8, 0.55))

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
scene.collection.objects.link(cam)
scene.camera = cam
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 1.55
elev = math.radians(float(ELEV)) if ELEV else math.atan(0.5)
d = 10.0
target = Vector((0, 0, 0.45))
cam.location = target + Vector((d * math.cos(elev) / math.sqrt(2), -d * math.cos(elev) / math.sqrt(2), d * math.sin(elev)))
cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()

# Widen the view for a model that is wider than it is tall. Heights are
# normalised, so a dragon on its hoard, a spider's legs or a swarm of bats used
# to run off the sides of the frame and be rendered with their edges cut off.
# The figure simply comes out smaller in the sheet; the card sizes it by the
# figure height it measures (MonsterStage.stand), so nothing else changes.
bpy.context.view_layer.update()
lo3 = Vector((1e9, 1e9, 1e9))
hi3 = Vector((-1e9, -1e9, -1e9))
corners = [o.matrix_world @ Vector(c) for o in ([o for o in bpy.data.objects if o.type == 'MESH'] if RIGGED else [body]) for c in o.bound_box]
for w in corners:
    lo3 = Vector((min(lo3.x, w.x), min(lo3.y, w.y), min(lo3.z, w.z)))
    hi3 = Vector((max(hi3.x, w.x), max(hi3.y, w.y), max(hi3.z, w.z)))
radius = max(abs(lo3.x), abs(hi3.x), abs(lo3.y), abs(hi3.y))
used = 0.0
for sx in (-radius, radius):
    for sy in (-radius, radius):
        for sz in (lo3.z, hi3.z):
            v = world_to_camera_view(scene, cam, Vector((sx, sy, sz)))
            used = max(used, abs(v.x - 0.5) * 2, abs(v.y - 0.5) * 2)
MOTION_ROOM = 1.16      # the poses lean, hop and stretch beyond the still bounds
MAX_PX = 768            # the widest frame worth downloading
RENDER_PX = SIZE
if used * MOTION_ROOM > 1.0:
    widen = used * MOTION_ROOM
    cam.data.ortho_scale *= widen
    # the figure now covers less of the frame, so render more pixels to keep it
    # the same size on screen
    px = min(MAX_PX, int(round(SIZE * widen)))
    scene.render.resolution_x = scene.render.resolution_y = px
    RENDER_PX = px
    print('widened view to ortho %.2f, rendering %d px' % (cam.data.ortho_scale, px), flush=True)

# --- motion tables ----------------------------------------------------------
TAU = math.pi * 2


def count_of(clip):
    return CLIPS[clip]


def pose(motion, clip, u):
    """Object transform for one frame: (loc, rot, scale, bend angle)."""
    loc = [0.0, 0.0, 0.0]
    rot = [0.0, 0.0, 0.0]
    scl = [1.0, 1.0, 1.0]
    ang = 0.0
    walking = clip == 'walk'
    s = math.sin(TAU * u)
    s2 = math.sin(TAU * u * 2)

    if motion == 'hover' or motion == 'float':
        loc[2] = 0.05 + (0.06 if walking else 0.04) * s
        rot[1] = math.radians(5 if walking else 3) * math.sin(TAU * u * 0.5)
        scl[2] = 1 + 0.03 * s2
        ang = math.radians(6 if walking else 3) * s
        if walking:
            rot[0] = math.radians(-6)
    elif motion == 'flap':
        loc[2] = 0.05 + 0.05 * abs(math.sin(TAU * u * (3 if walking else 2)))
        rot[0] = math.radians(8) * s2
        rot[1] = math.radians(6 if walking else 3) * s
    elif motion == 'waddle':
        rot[1] = math.radians(8 if walking else 3) * s
        scl[1] = 1 - (0.04 if walking else 0.02) * abs(s)
        scl[0] = 1 + (0.03 if walking else 0.015) * abs(s)
        loc[2] = 0.02 * abs(s) if walking else 0
    elif motion == 'bounce':
        hop = abs(math.sin(TAU * u))
        loc[2] = (0.10 if walking else 0.02) * hop
        scl[2] = 1 + (0.08 if walking else 0.03) * hop
        scl[0] = scl[1] = 1 - (0.05 if walking else 0.02) * hop
    elif motion == 'skitter':
        loc[0] = (0.015 if walking else 0.005) * math.sin(TAU * u * 3)
        loc[2] = (0.012 if walking else 0.006) * abs(math.sin(TAU * u * 4))
        rot[2] = math.radians(4 if walking else 2) * s2
    elif motion == 'scurry':
        loc[2] = 0.03 * abs(math.sin(TAU * u * 3)) if walking else 0.01 * s
        rot[0] = math.radians(-8 if walking else -2)
        rot[1] = math.radians(3) * s2
    elif motion == 'glide':
        loc[2] = 0.03 + 0.02 * math.sin(TAU * u * 0.8)
        scl[0] = 1 + 0.02 * math.sin(TAU * u * 0.7)
        ang = math.radians(10 if walking else 6) * s
        if walking:
            rot[0] = math.radians(-3)
    elif motion == 'stand':
        # at ease: breathing, and the weight going slowly from foot to foot
        scl[2] = 1 + 0.014 * s
        scl[0] = scl[1] = 1 - 0.006 * s
        rot[1] = math.radians(1.6) * math.sin(TAU * u)
        if walking:
            rot[1] = math.radians(6) * s
            loc[2] = 0.025 * abs(s)
    elif motion == 'none':
        pass
    else:   # shamble
        rot[1] = math.radians(6 if walking else 2) * s
        rot[2] = math.radians(4) * s2 if walking else 0
        scl[2] = 1 + (0.03 if walking else 0.015) * s2
        loc[2] = 0.03 * abs(s) if walking else 0
        if walking:
            rot[0] = math.radians(-4)

    if clip == 'cheer':
        # two hops, each with a crouch before it and a squash on landing
        t = (u * 2) % 1.0
        up = math.sin(math.pi * min(1.0, max(0.0, (t - 0.2) / 0.6)))
        low = max(0.0, 1 - t / 0.2) if t < 0.2 else max(0.0, (t - 0.8) / 0.2)
        loc[2] = 0.16 * up
        scl[2] = 1 + 0.07 * up - 0.1 * low
        scl[0] = scl[1] = 1 - 0.035 * up + 0.05 * low
        rot = [0.0, math.radians(5) * math.sin(TAU * u), 0.0]
    elif clip == 'sad':
        # the head goes down, ending there (the game plays it backwards to come up again)
        t = u * count_of(clip) / max(1, count_of(clip) - 1)
        rot = [math.radians(-9) * t, 0.0, math.radians(4) * math.sin(TAU * t)]
        scl = [1 + 0.03 * t, 1 + 0.03 * t, 1 - 0.07 * t]
    elif clip == 'tug':
        # leaning back on the strap, with a jerk every turn of the loop
        jerk = max(0.0, math.sin(TAU * u)) ** 2
        rot = [math.radians(9 + 7 * jerk), math.radians(2.5) * math.sin(TAU * u * 2), 0.0]
        loc = [0.0, 0.05 * jerk, 0.0]
        scl = [1.0, 1.0, 1 - 0.04 * jerk]

    if clip in ('attack', 'hit'):
        # the robe sway is a sideways bend: during a reaction it made the
        # figure drift to one side of its frame instead of coming forward
        ang = 0.0
    if clip == 'attack':
        # wind up, snap forward, settle; the game supplies the travel
        if u < 0.34:
            t = u / 0.34
            rot[0] += math.radians(10) * t
            scl[2] *= 1 - 0.06 * t
        elif u < 0.67:
            t = (u - 0.34) / 0.33
            rot[0] += math.radians(10 - 28 * t)
            scl[2] *= 0.94 + 0.18 * t
            scl[0] *= 1 - 0.05 * t
            loc[2] += 0.05 * t
        else:
            t = (u - 0.67) / 0.33
            rot[0] += math.radians(-18 + 18 * t)
            scl[2] *= 1.12 - 0.12 * t
            loc[2] += 0.05 * (1 - t)
    elif clip == 'hit':
        # recoil and shiver, ending exactly on the idle pose
        t = min(1.0, u / 0.85)
        f = math.sin(math.pi * t)
        rot[0] += math.radians(12) * f
        rot[1] += math.radians(6) * math.sin(TAU * u * 3) * (1 - t)
        scl[2] *= 1 - 0.08 * f

    return loc, rot, scl, ang


# Screen-facing table. The model faces -Y at yaw 0, which the isometric camera
# shows as down-left, so every screen direction is that plus a turn. Only the
# five that cannot be mirrored are rendered; the game flips them horizontally
# for down_left, left and up_left.
ALL_FACINGS = {
    'down_left': 0.0,
    'down': math.pi * 0.25,
    'down_right': math.pi * 0.5,
    'right': math.pi * 0.75,
    'up_right': math.pi,
    'up': math.pi * 1.25,
    'up_left': math.pi * 1.5,
    'left': math.pi * 1.75,
}
DEFAULT_FACINGS = ['down', 'down_right', 'right', 'up_right', 'up']
want = opt('--facings')
names = want.split(',') if want else DEFAULT_FACINGS
FACINGS = dict((n, ALL_FACINGS[n]) for n in names)
pivot_world = Vector((0, 0, 0))
pivot = None

for facing, base in FACINGS.items():
    for clip, count in CLIPS.items():
        allowed = CLIP_FACINGS.get(clip, None)
        if allowed is not None and facing not in allowed:
            continue
        for i in range(count):
            u = i / float(count)
            if RIGGED:
                first, last = play(clip)
                at = first + (last - first) * u
                scene.frame_set(int(at), subframe=at - int(at))
            loc, rot, scl, ang = pose(MOTION, clip, u)
            turned = base + YAW + rot[2]
            # travel along the model's own axes, whichever way it faces
            body.location = Vector((loc[0] * math.cos(turned) - loc[1] * math.sin(turned), loc[0] * math.sin(turned) + loc[1] * math.cos(turned), loc[2]))
            body.rotation_euler = (rot[0], rot[1], turned)
            body.scale = Vector(scl)
            if bend:
                bend.angle = ang
            bpy.context.view_layer.update()
            scene.render.filepath = os.path.join(OUT, '%s_%s_%d.png' % (facing, clip, i))
            bpy.ops.render.render(write_still=True)
            if pivot is None:
                v = world_to_camera_view(scene, cam, pivot_world)
                pivot = {'x': round(v.x, 4), 'y': round(1 - v.y, 4)}
            print('  %s %s %d' % (facing, clip, i), flush=True)

json.dump({'size': RENDER_PX, 'pivot': pivot, 'clips': CLIPS, 'facings': list(FACINGS.keys()), 'motion': MOTION},
          open(os.path.join(OUT, 'pivot.json'), 'w'))
print('wrote', OUT)
