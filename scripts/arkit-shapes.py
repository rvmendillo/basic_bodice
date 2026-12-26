#!/usr/bin/env python3
"""The 52 ARKit face shapes (blendshapes) for the 3D person, made in Blender (story 10.5).

Blender (the bpy module, 5.x) loads the person's head from assets/avatar.bin, and for each ARKit shape places Hook
modifiers at face points (MediaPipe's landmarks, mapped onto the avatar by assets/face-landmarks.json), moves or turns
them, and applies them as a shape key ("Apply as Shape Key"), each with Blender's smooth falloff. The shape keys'
deltas are written to assets/arkit.bin in the avatar's own format (uint32 header length, JSON header, chunks):
  {name}.ids  uint16 vertex ids,  {name}.d  int8 x3 deltas times the shape's scale (metres).
The web app (js/avatar.js) and the native app (FaceKit) add them with weights 0..1, named as ARKit names them, which is
also how ARKit (ARFaceAnchor.blendShapes) and MediaPipe (face blendshapes) report a live face.

  python -m venv bl && bl/bin/pip install bpy numpy
  bl/bin/python scripts/arkit-shapes.py [out=assets/arkit.bin]
"""
import json, struct, sys, math
import numpy as np
import bpy
from mathutils import Vector, Matrix

ROOT = __file__.rsplit('/scripts/', 1)[0]
OUT = sys.argv[1] if len(sys.argv) > 1 else f'{ROOT}/assets/arkit.bin'


def read_avatar(path):
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[:4])[0]
    h = json.loads(b[4:4 + n])
    types = {'int8': 'b', 'uint8': 'B', 'int16': 'h', 'uint16': 'H', 'uint32': 'I'}
    at, ch = 4 + n, {}
    for c in h['chunks']:
        t = np.dtype(types[c['type']]).newbyteorder('<')
        size = c['count'] * t.itemsize
        ch[c['name']] = np.frombuffer(b, dtype=t, count=c['count'], offset=at)
        at += size + ((4 - size % 4) % 4)
    lo, hi = np.array(h['box'][0]), np.array(h['box'][1])
    q = ch['female'].astype(np.float64).reshape(-1, 3)
    pos = lo + (q + 32767) / 65534 * (hi - lo)
    tri = ch['map'][ch['tri']].reshape(-1, 3)
    return pos, tri


pos, tri = read_avatar(f'{ROOT}/assets/avatar.bin')
lm = json.load(open(f'{ROOT}/assets/face-landmarks.json'))['ids']  # MediaPipe landmark -> avatar vertex
P = lambda i: Vector(pos[lm[i]])

# The head only (above the chin, with room for the neck's fade), as one Blender mesh.
chin_z = pos[lm[152]][2]
head = np.where(pos[:, 2] > chin_z - 0.06)[0]
index = {int(v): k for k, v in enumerate(head)}
faces = [[index[int(a)], index[int(b)], index[int(c)]] for a, b, c in tri if a in index and b in index and c in index]
mesh = bpy.data.meshes.new('head')
mesh.from_pydata([tuple(pos[v]) for v in head], [], faces)
obj = bpy.data.objects.new('head', mesh)
bpy.context.scene.collection.objects.link(obj)
bpy.context.view_layer.objects.active = obj
obj.select_set(True)
obj.shape_key_add(name='Basis')

# The person's left is +X (front towards -Y, Z up). MediaPipe names sides from the camera: pick by x instead.
def side(a, b, left):
    return a if (P(a).x > P(b).x) == left else b

def pts(name, left=None):
    """Named face points: a pair resolved to the person's left or right side."""
    pairs = {'corner': (61, 291), 'lidUp': (159, 386), 'lidLow': (145, 374), 'eyeOut': (33, 263), 'eyeIn': (133, 362),
             'browIn': (55, 285), 'browMid': (105, 334), 'browOut': (46, 276), 'cheek': (50, 280), 'cheekLow': (205, 425),
             'nostril': (129, 358), 'lipUpSide': (37, 267), 'lipLowSide': (84, 314), 'jawSide': (172, 397)}
    one = {'lipUp': 0, 'lipUpIn': 13, 'lipLowIn': 14, 'lipLow': 17, 'chin': 152, 'noseTip': 1, 'noseBridge': 6}
    if name in one: return P(one[name])
    a, b = pairs[name]
    return P(side(a, b, left))

eye_h = (pts('lidUp', True) - pts('lidLow', True)).length  # the open eye's height
mouth_w = (pts('corner', True) - pts('corner', False)).length
U, F, X = Vector((0, 0, 1)), Vector((0, -1, 0)), Vector((1, 0, 0))  # up, forward (out of the face), towards the left


def hook(at, move=Vector(), radius=0.01, turn=None, pivot=None, group=None):
    """A Hook at `at` with Blender's smooth falloff, moved by `move` or turned by `turn` (axis, degrees) about `pivot`."""
    e = bpy.data.objects.new('h', None)
    bpy.context.scene.collection.objects.link(e)
    e.location = pivot or at
    m = obj.modifiers.new('hook', 'HOOK')
    m.object = e
    m.vertex_group = group or ALL  # a hook moves only the vertices given to it
    m.falloff_type = 'SMOOTH'
    m.falloff_radius = max(radius, 0.011)  # this head's mesh is a few millimetres apart around the lips
    m.center = at if pivot is None else pivot
    if pivot is not None: m.use_falloff_uniform = True
    bpy.context.view_layer.update()  # the empty's matrix, before the hook takes its inverse
    m.matrix_inverse = e.matrix_world.inverted()
    if turn:
        axis, deg = turn
        e.rotation_euler = (Matrix.Rotation(math.radians(deg), 4, axis)).to_euler()
    e.location = (pivot or at) + move
    return m


def group_below(name, z, fade):
    """A vertex group: weight 1 below height z, fading to 0 over `fade` metres above it (the jaw)."""
    g = obj.vertex_groups.new(name=name)
    for v in obj.data.vertices:
        w = min(1.0, max(0.0, (z - v.co.z) / fade + 1.0))
        if w > 0: g.add([v.index], w, 'REPLACE')
    return name


ALL = obj.vertex_groups.new(name='all').name
obj.vertex_groups['all'].add(list(range(len(obj.data.vertices))), 1.0, 'REPLACE')
jaw_pivot = (pts('jawSide', True) + pts('jawSide', False)) / 2 + Vector((0, 0.05, 0.02))  # behind the jaw, near the ears
JAW = group_below('jaw', (pts('lipUpIn').z + pts('lipLowIn').z) / 2, 0.008)  # the person's lips are joined: a soft fade, no tear


def shapes():
    """Each ARKit shape: its hooks, for weight 1. Sizes follow this face (eye height, mouth width)."""
    s = {}
    for L, n in ((True, 'Left'),):  # the Right shapes are these mirrored (see MIRROR), so both sides match exactly
        o = 1 if L else -1
        up, low = pts('lidUp', L), pts('lidLow', L)
        s[f'eyeBlink{n}'] = [dict(at=up, move=(low - up) * 0.95, radius=eye_h * 1.1), dict(at=low, move=(up - low) * 0.05, radius=eye_h * 0.6)]
        s[f'eyeWide{n}'] = [dict(at=up, move=U * eye_h * 0.35, radius=eye_h * 1.2)]
        s[f'eyeSquint{n}'] = [dict(at=low, move=U * eye_h * 0.3, radius=eye_h * 1.2), dict(at=pts('eyeOut', L), move=U * eye_h * 0.15, radius=eye_h)]
        s[f'eyeLookUp{n}'] = [dict(at=up, move=U * eye_h * 0.15, radius=eye_h)]
        s[f'eyeLookDown{n}'] = [dict(at=up, move=-U * eye_h * 0.2, radius=eye_h)]
        s[f'eyeLookIn{n}'] = [dict(at=(up + low) / 2, move=-X * o * eye_h * 0.08, radius=eye_h)]
        s[f'eyeLookOut{n}'] = [dict(at=(up + low) / 2, move=X * o * eye_h * 0.08, radius=eye_h)]
        s[f'browDown{n}'] = [dict(at=pts('browMid', L), move=-U * 0.006, radius=0.022), dict(at=pts('browIn', L), move=-U * 0.005 - X * o * 0.002, radius=0.015)]
        s[f'browOuterUp{n}'] = [dict(at=pts('browOut', L), move=U * 0.007, radius=0.02)]
        s[f'cheekSquint{n}'] = [dict(at=pts('cheek', L), move=U * 0.005 + F * 0.002, radius=0.02)]
        s[f'noseSneer{n}'] = [dict(at=pts('nostril', L), move=U * 0.004, radius=0.012)]
        c = pts('corner', L)
        s[f'mouthSmile{n}'] = [dict(at=c, move=U * 0.009 + X * o * 0.006 + F * -0.002, radius=mouth_w * 0.42)]
        s[f'mouthFrown{n}'] = [dict(at=c, move=-U * 0.007, radius=mouth_w * 0.4)]
        s[f'mouthDimple{n}'] = [dict(at=c, move=X * o * 0.004 - F * 0.003, radius=mouth_w * 0.5)]
        s[f'mouthStretch{n}'] = [dict(at=c, move=X * o * 0.007 - U * 0.004, radius=mouth_w * 0.4)]
        s[f'mouthPress{n}'] = [dict(at=pts('lipLowSide', L), move=U * 0.002, radius=mouth_w * 0.5)]
        s[f'mouthLowerDown{n}'] = [dict(at=pts('lipLowSide', L), move=-U * 0.006, radius=mouth_w * 0.5)]
        s[f'mouthUpperUp{n}'] = [dict(at=pts('lipUpSide', L), move=U * 0.005, radius=mouth_w * 0.5)]
    s['browInnerUp'] = [dict(at=pts('browIn', True), move=U * 0.008, radius=0.018), dict(at=pts('browIn', False), move=U * 0.008, radius=0.018)]
    s['cheekPuff'] = [dict(at=pts('cheekLow', True), move=X * 0.008 + F * 0.004, radius=0.028), dict(at=pts('cheekLow', False), move=-X * 0.008 + F * 0.004, radius=0.028)]
    s['jawOpen'] = [dict(at=pts('chin'), turn=(X, -16), pivot=jaw_pivot, radius=0.2, group=JAW)]
    s['jawForward'] = [dict(at=pts('chin'), move=F * 0.006, radius=0.2, group=JAW)]
    s['jawLeft'] = [dict(at=pts('chin'), move=X * 0.008, radius=0.2, group=JAW)]
    s['jawRight'] = [dict(at=pts('chin'), move=-X * 0.008, radius=0.2, group=JAW)]
    s['mouthClose'] = [dict(at=pts('lipLowIn'), move=U * 0.006, radius=mouth_w * 0.5)]
    s['mouthFunnel'] = [dict(at=pts('lipUp'), move=F * 0.006 + U * 0.002, radius=mouth_w * 0.55), dict(at=pts('lipLow'), move=F * 0.006 - U * 0.002, radius=mouth_w * 0.55)]
    s['mouthPucker'] = [dict(at=pts('corner', True), move=-X * 0.008 + F * 0.004, radius=mouth_w * 0.4), dict(at=pts('corner', False), move=X * 0.008 + F * 0.004, radius=mouth_w * 0.4)]
    s['mouthLeft'] = [dict(at=(pts('lipUp') + pts('lipLow')) / 2, move=X * 0.008, radius=mouth_w * 0.7)]
    s['mouthRight'] = [dict(at=(pts('lipUp') + pts('lipLow')) / 2, move=-X * 0.008, radius=mouth_w * 0.7)]
    s['mouthRollLower'] = [dict(at=pts('lipLow'), move=-F * 0.004 + U * 0.002, radius=mouth_w * 0.5)]
    s['mouthRollUpper'] = [dict(at=pts('lipUp'), move=-F * 0.004 - U * 0.002, radius=mouth_w * 0.5)]
    s['mouthShrugLower'] = [dict(at=pts('lipLow'), move=U * 0.004 + F * 0.002, radius=mouth_w * 0.45)]
    s['mouthShrugUpper'] = [dict(at=pts('lipUp'), move=U * 0.003, radius=mouth_w * 0.4)]
    s['tongueOut'] = []  # the person has no tongue mesh: kept so all 52 names are there (it moves nothing)
    return s


SHAPES = shapes()
SIDED = {k for k in SHAPES if k.endswith('Left') and k not in ('jawLeft', 'mouthLeft')}  # a side of the face, not a direction
RIGHT = [k.replace('Left', 'Right') for k in SIDED]
assert len(SHAPES) + len(RIGHT) == 52, len(SHAPES) + len(RIGHT)
# Each vertex's mirror across x = 0 (the nearest vertex to its mirrored position), for the Right shapes.
base = np.array([v.co[:] for v in obj.data.vertices])
MIRROR = np.array([int(np.argmin(((base - p) ** 2).sum(1))) for p in base * np.array([-1, 1, 1])])
header = {'v': 1, 'source': 'scripts/arkit-shapes.py (Blender %s, Hook modifiers applied as shape keys)' % bpy.app.version_string,
          'units': 'm', 'shapes': [], 'chunks': []}
blobs = []

def emit(name, moved):
    big = np.where(np.linalg.norm(moved, axis=1) > 2e-5)[0]
    d = moved[big]
    scale = float(np.abs(d).max() / 127) if len(big) else 1e-6
    ids = head[big].astype('<u2')
    dq = np.clip(np.round(d / scale), -127, 127).astype('i1').reshape(-1)
    header['shapes'].append({'name': name, 'count': int(len(ids)), 'scale': scale})
    header['chunks'] += [{'name': f'{name}.ids', 'type': 'uint16', 'count': int(len(ids))}, {'name': f'{name}.d', 'type': 'int8', 'count': int(len(dq))}]
    blobs.extend([ids.tobytes(), dq.tobytes()])
    print(f'{name:18s} {len(ids):5d} vertices, up to {np.linalg.norm(d, axis=1).max() * 1000 if len(big) else 0:5.1f} mm')


for name, hooks in SHAPES.items():
    for h in hooks: hook(**h)
    if hooks:
        for m in list(obj.modifiers):
            with bpy.context.temp_override(object=obj, active_object=obj):
                bpy.ops.object.modifier_apply_as_shapekey(keep_modifier=False, modifier=m.name)
        keys = obj.data.shape_keys.key_blocks[1:]
        moved = sum((np.array([v.co[:] for v in k.data]) - base) for k in keys)  # several hooks: their keys together
        for k in keys: obj.shape_key_remove(k)
        for e in [o for o in bpy.data.objects if o.type == 'EMPTY']: bpy.data.objects.remove(e)
    else:
        moved = np.zeros_like(base)
    emit(name, moved)
    if name in SIDED: emit(name.replace('Left', 'Right'), moved[MIRROR] * np.array([-1, 1, 1]))


h = json.dumps(header, separators=(',', ':')).encode()
h += b' ' * ((4 - (4 + len(h)) % 4) % 4)  # the header padded with spaces, inside its length (as js/avatar.js readChunks reads it)
with open(OUT, 'wb') as f:
    f.write(struct.pack('<I', len(h))); f.write(h)
    for blob in blobs: f.write(blob); f.write(b'\0' * ((4 - len(blob) % 4) % 4))
print('wrote', OUT)
