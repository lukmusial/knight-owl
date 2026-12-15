"""Model the elves' snow fort as kit pieces, for tools/iso/render_kit.py.

    blender -b --python tools/christmas3d/snow_fort.py -- --out /tmp/fort-kit

writes Models/GLB format/fort-wall-x.glb, fort-wall-y.glb and fort-tower.glb there: a crenellated
snow wall one tile long (running along world X, or Y), and a round snow tower
with battlements and a red flag, the castle of the snowball fight's picture
(assets/proto/iso/fights/fort.jpg) in the kit's chunky low-poly look. One unit
is one tile; the floor is z = 0 and each piece is centred on the origin. Then:

    blender -b --python tools/iso/render_kit.py -- --kit fort=/tmp/fort-kit \
        --manifest tools/iso/christmas_models.json --out www/assets/proto/iso/christmas \
        --index christmas.json --only fort_wall_x,fort_wall_y,fort_tower
"""
import bpy, sys, os, math

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[argv.index('--out') + 1] if '--out' in argv else '/tmp/fort-kit'

SNOW = (0.86, 0.91, 1.0, 1)
SHADE = (0.74, 0.81, 0.95, 1)        # the plinth, packed harder
FLAG = (0.78, 0.07, 0.07, 1)
POLE = (0.28, 0.22, 0.18, 1)
SLIT = (0.09, 0.11, 0.2, 1)

WALL_H = 0.5                          # the wall comes to an elf's chest
MERLON = (0.2, 0.15)                  # width, height
TOWER_R = 0.36
TOWER_H = 1.05


def material(name, colour):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = colour
    bsdf.inputs['Roughness'].default_value = 0.9
    return m


def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)


def bevelled(o, width):
    if width:
        mod = o.modifiers.new('bevel', 'BEVEL')
        mod.width = width
        mod.segments = 1
        bpy.ops.object.modifier_apply(modifier=mod.name)


def box(name, centre, size, mat, bevel=0.03, turn=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=centre, rotation=(0, 0, turn))
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    bevelled(o, bevel)
    o.data.materials.append(mat)
    return o


def cylinder(name, centre, r, h, mat, verts=14, bevel=0.03):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=centre)
    o = bpy.context.active_object
    o.name = name
    bevelled(o, bevel)
    o.data.materials.append(mat)
    return o


def save(name):
    folder = os.path.join(OUT, 'Models', 'GLB format')     # laid out like a Kenney kit, for render_kit.py
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=False)
    print('wrote', path, flush=True)


def wall(axis):
    """A tile of wall: a snow plinth, the wall, three merlons on top"""
    clear()
    snow, shade = material('snow', SNOW), material('packed', SHADE)

    def v(a, b, z):                     # a along the wall, b across it
        return (a, b, z) if axis == 'x' else (b, a, z)
    box('plinth', v(0, 0, 0.07), v(1.0, 0.52, 0.14), shade, 0.05)
    box('wall', v(0, 0, WALL_H / 2), v(1.0, 0.32, WALL_H), snow)
    for k in (-1, 0, 1):
        box('merlon%d' % (k + 1), v(k / 3, 0, WALL_H + MERLON[1] / 2 - 0.01), v(MERLON[0], 0.36, MERLON[1]), snow, 0.025)
    save('fort-wall-' + axis)


def tower():
    """A round tower: battlements on a wider ring, an arrow slit toward the camera, a red flag"""
    clear()
    snow, shade = material('snow', SNOW), material('packed', SHADE)
    cylinder('plinth', (0, 0, 0.07), TOWER_R + 0.1, 0.14, shade, 16, 0.05)
    cylinder('tower', (0, 0, TOWER_H / 2), TOWER_R, TOWER_H, snow, 16)
    cylinder('ring', (0, 0, TOWER_H + 0.04), TOWER_R + 0.07, 0.1, snow, 16)
    n = 8
    for k in range(n):
        a = (k + 0.5) / n * 2 * math.pi
        box('merlon%d' % k, (math.cos(a) * (TOWER_R + 0.02), math.sin(a) * (TOWER_R + 0.02), TOWER_H + 0.15),
            (0.1, 0.15, 0.14), snow, 0.02, a)
    face = math.radians(-45)            # the camera looks from +X, -Y: the slit faces it
    box('slit', (math.cos(face) * (TOWER_R - 0.01), math.sin(face) * (TOWER_R - 0.01), 0.62),
        (0.06, 0.07, 0.2), material('slit', SLIT), 0, face)
    cylinder('pole', (0, 0, TOWER_H + 0.4), 0.022, 0.62, material('pole', POLE), 6, 0)
    box('flag', (0.14, -0.05, TOWER_H + 0.6), (0.28, 0.015, 0.16), material('flag', FLAG), 0, math.radians(-20))
    save('fort-tower')


wall('x')
wall('y')
tower()
