"""Studio render, step 2 (story 10.7): the person fitted by scripts/studio/fit.mjs, rendered in Blender's Cycles.

Reads <in>/scene.json, meshes.json and skin.png (fit.mjs) and the repository's own textures (assets/), and writes
<out>/front.png, three-quarter.png, side.png and turn.mp4 (a turntable). Nothing is logged but counts and times.
Runs under Blender (blender -b -P render.py -- <in> <out> [options]) or the bpy module (python render.py <in> <out>).
--seconds=N: how long it may take in all (story 10.15). The stills come first, at full size; the turn uses the time that
is left, and is left out when there is none. Each file is whole or not there. --quick: small and few samples, for the tests.
"""
import base64, json, math, os, shutil, struct, subprocess, sys, time

import bpy
import bmesh

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import plan  # noqa: E402 (beside this file)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
QUICK = '--quick' in args
SECONDS = float(next((a.split('=')[1] for a in args if a.startswith('--seconds=')), 1080))
args = [a for a in args if not a.startswith('--')]
if len(args) < 2:
    sys.exit('usage: render.py <in> <out> [--seconds=N] [--quick]')
IN, OUT = args[0], args[1]
os.makedirs(OUT, exist_ok=True)


def floats(s, fmt='f'):
    b = base64.b64decode(s)
    return struct.unpack('<%d%s' % (len(b) // 4, fmt), b)


def srgb(hexa):
    """'#rrggbb[aa]' as linear RGBA, as Blender wants a colour."""
    def lin(c):
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (*(lin(int(hexa[i:i + 2], 16)) for i in (1, 3, 5)), 1.0)


def image(path):
    img = bpy.data.images.load(path)
    return img


def material(name, tex=None, colour=(0.8, 0.8, 0.8, 1), rough=0.5, alpha=False, skin=False, hair=False):
    m = bpy.data.materials.new(name)
    if not m.node_tree: m.use_nodes = True  # Blender 5: materials have nodes already
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = rough
    if tex:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = image(tex)
        if colour != (0.8, 0.8, 0.8, 1):  # a tint over the texture (the hair's colour)
            mix = nt.nodes.new('ShaderNodeMix')
            mix.data_type = 'RGBA'
            mix.blend_type = 'MULTIPLY'
            mix.inputs['Factor'].default_value = 1
            nt.links.new(t.outputs['Color'], mix.inputs['A'])
            mix.inputs['B'].default_value = colour
            nt.links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
        else:
            nt.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
        if alpha:
            nt.links.new(t.outputs['Alpha'], bsdf.inputs['Alpha'])
            m.surface_render_method = 'DITHERED'
    else:
        bsdf.inputs['Base Color'].default_value = colour
    if skin:  # light through skin: subsurface, red reaching furthest; its shine soft and broken by pores
        bsdf.inputs['Subsurface Weight'].default_value = 0.25
        bsdf.inputs['Subsurface Radius'].default_value = (1.0, 0.35, 0.2)
        bsdf.inputs['Subsurface Scale'].default_value = 0.004
        bsdf.inputs['Specular IOR Level'].default_value = 0.35
        relief(nt, bsdf, noise(nt, 1100), 0.12, 0.0004)
    if hair:  # a soft shine of the hair's own colour, stretched across the strands (they run along v), which the texture's strands break up
        bsdf.inputs['Specular IOR Level'].default_value = 0.2
        bsdf.inputs['Specular Tint'].default_value = colour
        bsdf.inputs['Anisotropic'].default_value = 0.6
        bsdf.inputs['Anisotropic Rotation'].default_value = 0.25
        along = nt.nodes.new('ShaderNodeTangent')
        along.direction_type = 'UV_MAP'
        nt.links.new(along.outputs['Tangent'], bsdf.inputs['Tangent'])
        relief(nt, bsdf, t.outputs['Color'], 0.6, 0.002)
    return m


def noise(nt, scale):
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = scale
    at = nt.nodes.new('ShaderNodeTexCoord')
    nt.links.new(at.outputs['Object'], n.inputs['Vector'])
    return n.outputs[0]


def relief(nt, bsdf, height, strength, distance):
    """Small bumps from a grey value, `distance` metres high at most."""
    b = nt.nodes.new('ShaderNodeBump')
    b.inputs['Strength'].default_value = strength
    b.inputs['Distance'].default_value = distance
    nt.links.new(height, b.inputs['Height'])
    nt.links.new(b.outputs['Normal'], bsdf.inputs['Normal'])


def clear(name):
    """The cornea: seen through, with a wet shine."""
    m = bpy.data.materials.new(name)
    if not m.node_tree: m.use_nodes = True
    nt = m.node_tree
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    mix, through, shine, edge = (nt.nodes.new(k) for k in ('ShaderNodeMixShader', 'ShaderNodeBsdfTransparent', 'ShaderNodeBsdfGlossy', 'ShaderNodeFresnel'))
    shine.inputs['Roughness'].default_value = 0.03
    edge.inputs['IOR'].default_value = 1.38
    nt.links.new(edge.outputs[0], mix.inputs[0])
    nt.links.new(through.outputs[0], mix.inputs[1])
    nt.links.new(shine.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    return m


def mesh(name, pos, uv, tri, mat):
    me = bpy.data.meshes.new(name)
    n = len(pos) // 3
    verts = [(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) for i in range(n)]
    faces = [(tri[i], tri[i + 1], tri[i + 2]) for i in range(0, len(tri), 3)]
    me.from_pydata(verts, [], faces)
    layer = me.uv_layers.new(name='uv')
    for poly in me.polygons:
        for li in poly.loop_indices:
            v = me.loops[li].vertex_index
            layer.data[li].uv = (uv[v * 2], uv[v * 2 + 1])
    b = bmesh.new()  # the points the texture's seams split are joined again, so no seam shows in the light
    b.from_mesh(me)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-6)
    b.to_mesh(me)
    b.free()
    me.shade_smooth() if hasattr(me, 'shade_smooth') else [setattr(p, 'use_smooth', True) for p in me.polygons]
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if name in ('skin', 'hair'):  # rounder: the outline of the shoulders and the hair shows no corners
        d = ob.modifiers.new('round', 'SUBSURF')
        d.levels = d.render_levels = 0 if QUICK else 1
    return ob


t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
look = json.load(open(os.path.join(IN, 'scene.json')))['look']
meshes = json.load(open(os.path.join(IN, 'meshes.json')))
A = lambda f: os.path.join(ROOT, 'assets', f)
mats = {
    'skin': material('skin', os.path.join(IN, 'skin.png'), rough=0.45, skin=True),
    'eyes': material('eyes', A('eyes.webp'), rough=0.4),
    'cornea': clear('cornea'),
    'eyebrows': material('brows', A('eyebrows.webp'), colour=srgb(look.get('browColor') or look.get('hairColor') or '#3b2a20'), alpha=True, rough=0.6),
    'eyelashes': material('lashes', A('eyelashes.webp'), colour=srgb('#33241c'), alpha=True, rough=0.6),
    'teeth': material('teeth', colour=srgb('#e9e2d4'), rough=0.3),
    'tongue': material('tongue', colour=srgb('#b05a5a'), rough=0.4, skin=True),
}
if look.get('hair'):
    mats['hair'] = material('hair', A('hair-%s.webp' % look['hair']), colour=srgb(look.get('hairColor') or '#3b2a20'), alpha=True, rough=0.55, hair=True)
lo, hi = [1e9] * 3, [-1e9] * 3
for m in meshes:
    pos = floats(m['pos'])
    if m['name'] == 'skin':
        for i in range(0, len(pos), 3):
            for k in range(3):
                lo[k], hi[k] = min(lo[k], pos[i + k]), max(hi[k], pos[i + k])
    mesh(m['name'], pos, floats(m['uv']), floats(m['tri'], 'I'), mats.get(m['name'], mats['skin']))

# the head and shoulders: framed from the top of the body down a third of its height
top, height = hi[2], hi[2] - lo[2]
cx, cy, cz = (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, top - height * 0.11
pivot = bpy.data.objects.new('pivot', None)
scene.collection.objects.link(pivot)
pivot.location = (cx, cy, cz)
cam_data = bpy.data.cameras.new('cam')
cam_data.lens = 85
cam = bpy.data.objects.new('cam', cam_data)
scene.collection.objects.link(cam)
cam.parent = pivot
dist = height * 0.55
# the front of the body faces −y (the avatar's own convention)
cam.location = (0, -dist, 0)
cam.rotation_euler = (math.pi / 2, 0, 0)
scene.camera = cam

# light: a soft key, a fill and a rim, and a grey studio world
def light(name, kind, energy, at, size):
    d = bpy.data.lights.new(name, kind)
    d.energy = energy
    if kind == 'AREA':
        d.size = size
    ob = bpy.data.objects.new(name, d)
    ob.parent = pivot
    ob.location = at
    track = ob.constraints.new('TRACK_TO')
    track.target = pivot
    scene.collection.objects.link(ob)
    return ob

light('key', 'AREA', 75, (-0.8, -1.2, 0.7), 1.1)
light('fill', 'AREA', 20, (0.9, -0.8, 0.1), 1.2)
light('rim', 'AREA', 8, (0.5, 0.9, 0.5), 1.4)  # large and weak: a small strong one turns the hair's edge silver
world = bpy.data.worlds.new('studio')
if not world.node_tree: world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.18, 0.18, 0.19, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.6
scene.world = world

scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.use_denoising = True
scene.cycles.use_adaptive_sampling = True
scene.render.use_persistent_data = True  # the scene is prepared once, not again for each picture
scene.render.film_transparent = False
scene.render.image_settings.file_format = 'PNG'
scene.view_settings.view_transform = 'AgX'

# Time, on four cores: about 9.5 s for a frame of the turn at 720x900 and 16 samples (with the noise removed, 16 look like
# 32). A still at 1080x1350 would take about 150 s for its 128 samples: Cycles stops it at 120 s, which cannot be seen. In all
# about 16 minutes of the 18. plan.py shares out the time on a slower machine.
STILL, STILL_SAMPLES, TURN, TURN_SAMPLES, FRAMES = ((240, 300), 8, (240, 300), 4, 12) if QUICK else ((1080, 1350), 128, (720, 900), 16, 60)


def left():
    return SECONDS - (time.time() - t0)


def picture(path, turned, size, samples, seconds):
    """The person turned by `turned` radians, as a PNG at `path`, in about `seconds`."""
    pivot.rotation_euler = (0, 0, turned)
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.cycles.samples, scene.cycles.time_limit = samples, seconds
    part = os.path.join(OUT, 'part.png')
    scene.render.filepath = part
    bpy.ops.render.render(write_still=True)
    os.replace(part, path)


stills = [('front', 0), ('three-quarter', 35), ('side', 80)]
plan.stills(len(stills), SECONDS, left, lambda i, seconds: picture(os.path.join(OUT, stills[i][0] + '.png'), math.radians(stills[i][1]), STILL, STILL_SAMPLES, seconds))

# the turntable: once round in 3 seconds, 20 pictures a second (10 or 5 when time was short)
frames_dir = os.path.join(OUT, 'frames')
os.makedirs(frames_dir, exist_ok=True)
frame = lambda f: os.path.join(frames_dir, 'f%d.png' % f)
step = plan.turn(FRAMES, left, lambda f, seconds: picture(frame(f), 2 * math.pi * f / FRAMES, TURN, TURN_SAMPLES, seconds))
turn = range(0, FRAMES, step) if step else []
if turn:
    for i, f in enumerate(turn):
        os.rename(frame(f), os.path.join(frames_dir, 's%04d.png' % i))
    # frames to a clip with ffmpeg (Blender 5 writes video only through its media types; ffmpeg is on the runner)
    part = os.path.join(OUT, 'part.mp4')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-framerate', str(20 // step), '-i', os.path.join(frames_dir, 's%04d.png'),
                    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', part], check=True)
    os.replace(part, os.path.join(OUT, 'turn.mp4'))
shutil.rmtree(frames_dir)
print('studio render: %d stills and a %d-frame turn in %.0f s' % (len(stills), len(turn), time.time() - t0))
