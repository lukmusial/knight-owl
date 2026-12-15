"""What the fight sheets of Santa's village share: the candy cane, the snowball, easing,
the side-on camera and the render loop. Used by fight_sprites.py (Trixie, the gang elf)
and owl_sprites.py --fight (Mr Owl)."""
import bpy, bmesh, json, math, os
from mathutils import Matrix, Vector
from bpy_extras.object_utils import world_to_camera_view

TAU = 2 * math.pi
ELEV = math.radians(9)


def ease(v, a=0.0, b=1.0):
    k = max(0.0, min(1.0, (v - a) / (b - a)))
    return k * k * (3 - 2 * k)


def keys(k, *points):
    """A value that goes smoothly through (time, value) points."""
    for (t0, v0), (t1, v1) in zip(points, points[1:]):
        if k <= t1:
            return v0 + (v1 - v0) * ease(k, t0, t1)
    return points[-1][1]


def material(name, colour, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = colour
    bsdf.inputs['Roughness'].default_value = rough
    return m


def candy_cane(length, thick, hook):
    """Striped, its straight end at the origin, pointing up +Z, the hook at the far end bending to +Y."""
    line = [Vector((0, 0, length * i / 40)) for i in range(41)]
    line += [Vector((0, hook * (1 - math.cos(a)), length + hook * math.sin(a))) for a in (math.pi * 1.12 * i / 26 for i in range(1, 27))]
    bm = bmesh.new()
    rings, run, along = [], 0.0, []
    SIDES = 24
    for i, p in enumerate(line):
        if i:
            run += (p - line[i - 1]).length
        along.append(run)
        t = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
        a = Vector((1, 0, 0))
        b = t.cross(a)
        end = min(i, len(line) - 1 - i)
        r = thick * (0.72 if end == 0 else 0.93 if end == 1 else 1)
        rings.append([bm.verts.new(p + a * r * math.cos(TAU * j / SIDES) + b * r * math.sin(TAU * j / SIDES)) for j in range(SIDES)])
    for i, (r0, r1) in enumerate(zip(rings, rings[1:])):
        for j in range(SIDES):
            f = bm.faces.new((r0[j], r0[(j + 1) % SIDES], r1[(j + 1) % SIDES], r1[j]))
            f.material_index = int(((along[i] / (thick * 5.2) + j / SIDES) % 1) < 0.46)      # the stripe winds round it
            f.smooth = True
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('cane')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(material('sugar', (0.94, 0.93, 0.92, 1), 0.35))
    me.materials.append(material('stripe', (0.72, 0.02, 0.04, 1), 0.35))
    o = bpy.data.objects.new('cane', me)
    bpy.context.scene.collection.objects.link(o)
    return o


def snowball(radius):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=radius)
    for f in bm.faces:
        f.smooth = True
    me = bpy.data.meshes.new('snowball')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(material('snow', (0.9, 0.94, 1, 1), 0.9))
    o = bpy.data.objects.new('snowball', me)
    bpy.context.scene.collection.objects.link(o)
    return o


def hold(o, rig, bone, at, turn):
    """Put a thing into a hand: it moves with the bone from where it is now (the rest pose)."""
    o.matrix_world = Matrix.Translation(at) @ turn
    c = o.constraints.new('CHILD_OF')
    c.target, c.subtarget = rig, bone
    c.inverse_matrix = (rig.matrix_world @ rig.data.bones[bone].matrix_local).inverted()


def stage(scene, view, target, size):
    """Seen from the side, a touch from above."""
    cam = scene.camera
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = view
    cam.location = target + 10 * Vector((0, -math.cos(ELEV), math.sin(ELEV)))
    cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.resolution_x = scene.render.resolution_y = size


def render(scene, rig, clips, turn, out, size, feet, show, only=None):
    """clips: name -> (pose function, frames). `show(clip, k)` switches what is in the hand."""
    os.makedirs(out, exist_ok=True)
    bpy.context.view_layer.update()
    at = world_to_camera_view(scene, scene.camera, Vector(feet))
    done = 0
    for clip, (fn, n) in clips.items():
        for i in range(n):
            if only and (clip, i) not in only:
                continue
            k = i / n if clip in LOOPS else i / max(1, n - 1)
            rig.rotation_euler = (0, 0, math.radians(turn))
            show(clip, k)
            fn(k)
            scene.render.filepath = os.path.join(out, 'side_%s_%d.png' % (clip, i))
            bpy.ops.render.render(write_still=True)
            done += 1
    with open(os.path.join(out, 'pivot.json'), 'w') as f:
        json.dump({'size': size, 'pivot': {'x': round(at.x, 4), 'y': round(1 - at.y, 4)},
                   'clips': {c: n for c, (_, n) in clips.items()}, 'facings': ['side']}, f)
    print('RENDERED', done, 'frames')


LOOPS = ('guard', 'stand', 'cheer')
