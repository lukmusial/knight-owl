"""Render a forest animal of Santa's village as isometric sprite frames.

    blender -b --python tools/christmas3d/animal_sprites.py -- <name> <frames_dir> [size] [--test]

The models (tools/christmas3d/animals/) come rigged and animated, so a clip is
the model's own action, sampled. Same camera and light as
tools/monsters3d/render_monster_iso.py; five facings, the other three are
mirrored at runtime. render_animals.sh renders them all and packs them into
one sheet. --test renders one frame of each clip and facing.
"""
import bpy, sys, os, json, math
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

argv = sys.argv[sys.argv.index('--') + 1:]
NAME, OUT = argv[0], argv[1]
SIZE = int(argv[2]) if len(argv) > 2 and argv[2].isdigit() else 128
TEST = '--test' in argv
HERE = os.path.dirname(os.path.abspath(__file__))
ALL = ['down', 'down_right', 'right', 'up_right', 'up']

# clip -> (action, frames, facings)
BIRD = {'idle': ('idle', 1, ALL), 'hop': ('hop', 5, ALL), 'peck': ('peck', 5, ALL), 'flap': ('flap', 6, ALL)}
ANIMALS = {
    'fox': {'idle': ('Idle', 6, ALL), 'walk': ('Walk', 8, ALL), 'run': ('Gallop', 8, ALL), 'sniff': ('Eating', 6, ALL)},
    'squirrel': {'idle': ('idle', 2, ALL), 'nibble': ('nibble', 6, ALL), 'run': ('run', 6, ALL)},
    'robin': BIRD,
    'jay': BIRD,
    'crow': dict(BIRD, hop=('walk', 8, ALL), caw=('caw', 6, ALL)),
}
TURN = {'down': 0.25, 'down_right': 0.5, 'right': 0.75, 'up_right': 1.0, 'up': 1.25}

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete()
bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, 'animals', NAME + '.glb'))
scene = bpy.context.scene
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
meshes = [o for o in bpy.data.objects if o.type == 'MESH' and o.find_armature()]
for o in bpy.data.objects:
    if o.type == 'MESH' and o not in meshes:
        o.hide_render = True                       # the importer's bone shapes
body = bpy.data.objects.new('body', None)
scene.collection.objects.link(body)
root = rig
while root.parent:
    root = root.parent
if root is not body:
    root.parent = body


def play(action, u):
    act = next(a for a in bpy.data.actions if a.name.split('|')[-1] == action)
    ad = rig.animation_data or rig.animation_data_create()
    for t in ad.nla_tracks:
        t.mute = True
    ad.action = act
    if hasattr(ad, 'action_slot') and act.slots:
        ad.action_slot = act.slots[0]
    first, last = act.frame_range
    at = first + (last - first) * u
    scene.frame_set(int(at), subframe=at - int(at))


def bounds():
    dg = bpy.context.evaluated_depsgraph_get()
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for o in meshes:
        e = o.evaluated_get(dg)
        me = e.to_mesh()
        for v in me.vertices:
            w = e.matrix_world @ v.co
            for k in range(3):
                lo[k] = min(lo[k], w[k])
                hi[k] = max(hi[k], w[k])
        e.to_mesh_clear()
    return lo, hi


CLIPS = ANIMALS[NAME]
play('Idle' if NAME == 'fox' else 'idle', 0)
bpy.context.view_layer.update()
lo, hi = bounds()
k = 1.0 / max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z)          # its longest side is the unit
root.location = root.location - Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
body.scale = (k, k, k)
print('bounds', [round(v, 2) for v in lo], [round(v, 2) for v in hi], flush=True)

for m in bpy.data.materials:
    if m.use_nodes:
        for b in m.node_tree.nodes:
            if b.type == 'BSDF_PRINCIPLED':
                b.inputs['Metallic'].default_value = 0.0
                b.inputs['Roughness'].default_value = 0.75

try:
    scene.render.engine = 'BLENDER_EEVEE'
except TypeError:
    scene.render.engine = 'BLENDER_EEVEE_NEXT'
scene.eevee.taa_render_samples = 32
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Standard'
scene.view_settings.exposure = 0.45
scene.render.resolution_x = scene.render.resolution_y = SIZE
world = bpy.data.worlds.new('w')
scene.world = world
world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
bg.inputs['Color'].default_value = (0.55, 0.6, 0.75, 1)
bg.inputs['Strength'].default_value = 0.5


def sun(direction, energy, color):
    light = bpy.data.lights.new('sun', 'SUN')
    light.energy, light.color, light.angle = energy, color, math.radians(14)
    obj = bpy.data.objects.new('sun', light)
    scene.collection.objects.link(obj)
    obj.rotation_euler = (-Vector(direction).normalized()).to_track_quat('-Z', 'Y').to_euler()


sun((-1.0, -1.6, 2.4), 3.2, (1, 0.97, 0.92))
sun((1.8, 0.5, 1.0), 1.1, (0.82, 0.88, 1.0))
sun((0.4, 1.6, 0.8), 1.6, (1.0, 0.8, 0.55))

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
scene.collection.objects.link(cam)
scene.camera = cam
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 1.9                         # wings spread, a gallop stretched out
elev = math.atan(0.5)
target = Vector((0, 0, 0.3))
cam.location = target + Vector((10 * math.cos(elev) / math.sqrt(2), -10 * math.cos(elev) / math.sqrt(2), 10 * math.sin(elev)))
cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
bpy.context.view_layer.update()
v = world_to_camera_view(scene, cam, Vector((0, 0, 0)))

os.makedirs(OUT, exist_ok=True)
for clip, spec in CLIPS.items():
    action, count, facings = spec
    for facing in facings:
        body.rotation_euler = (0, 0, math.pi * TURN[facing])
        for i in range(1 if TEST else count):
            play(action, i / float(count))
            bpy.context.view_layer.update()
            scene.render.filepath = os.path.join(OUT, '%s_%s_%d.png' % (facing, clip, i))
            bpy.ops.render.render(write_still=True)
json.dump({'size': SIZE, 'pivot': {'x': round(v.x, 4), 'y': round(1 - v.y, 4)}, 'clips': dict((c, s[1]) for c, s in CLIPS.items()), 'facings': ALL, 'unit': round(SIZE / 1.9, 2)},
          open(os.path.join(OUT, 'pivot.json'), 'w'))
print('wrote', OUT)
