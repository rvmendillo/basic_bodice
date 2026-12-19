#!/usr/bin/env python3
"""Export the 3D view's avatar: a female body from Anny (NAVER LABS, Apache 2.0, built on MakeHuman/MPFB2 CC0 assets),
simplified, with morph targets for the measurements the app has, and those targets' effect on the measurements.

Writes assets/avatar.bin:
  uint32 header length, then a JSON header, padded to 4 bytes, then:
  positions  int16 x3 per vertex (quantized over the header's box; metres, Z up, front towards -Y)
  indices    uint16 x3 per triangle
  arm        uint8 per vertex: 1 where arm bones move it most (the cloth is placed around the torso without them)
  per target: uint16 vertex ids, then int16 x3 deltas (units of 0.1 mm), only the vertices it moves.
The header lists each target's name, count and its change to the body measurements (cm), so the app can solve for the
target weights that give a profile's bust, waist, hip and back waist length.

Needs: anny (pip install -e of github.com/naver/anny), torch (CPU), fast_simplification, trimesh, scipy, shapely.
  python scripts/avatar.py [faces=12000] [out=assets/avatar.bin]
"""
import json, math, struct, sys
import numpy as np
import torch, anny, trimesh, fast_simplification
from scipy.spatial import ConvexHull
from scipy.spatial import cKDTree

FACES = int(sys.argv[1]) if len(sys.argv) > 1 else 12000
OUT = sys.argv[2] if len(sys.argv) > 2 else 'assets/avatar.bin'

model = anny.Anny(local_changes="default").to(dtype=torch.float32)
POSE = torch.eye(4)[None, None].repeat(1, model.bone_count, 1, 1)  # Anny's rest pose is an A-pose: arms clear of the torso
BASE = {'gender': 1.0, 'age': 0.5, 'muscle': 0.5, 'weight': 0.5, 'height': 0.5, 'proportions': 0.5}
# The app's measurement -> Anny's local change that moves it (each at -1 and +1, so growing and shrinking are both exact).
TARGETS = {'bust': 'measure-bust-circ-incr', 'waist': 'measure-waist-circ-incr', 'hip': 'measure-hips-circ-incr',
           'backWaistLength': 'measure-napetowaist-dist-incr', 'weight': ('phenotype', 'weight')}

def body(local=None, value=0.0):
    if isinstance(local, tuple):  # a phenotype: -1..1 maps onto 0..1 around the base
        ph = dict(BASE); ph[local[1]] = BASE[local[1]] + value * 0.5
        out = model(pose_parameters=POSE, phenotype_kwargs=ph)
    else:
        out = model(pose_parameters=POSE, phenotype_kwargs=BASE, local_changes_kwargs={local: value} if local else None)
    return out['vertices'][0].detach().numpy().astype(np.float64)

faces = np.asarray(model.faces, dtype=np.int64)
# The torso for measuring: faces whose vertices all belong mostly to torso bones (the A-pose arms touch the chest).
W = model.vertex_bone_weights.detach().numpy()   # 9 weights per vertex ...
I = model.vertex_bone_indices.detach().numpy()   # ... and their bones
labels = list(model.bone_labels)
ARM = np.array([any(k in b for k in ('clavicle', 'shoulder', 'upperarm', 'lowerarm', 'wrist', 'hand', 'finger', 'metacarpal', 'thumb')) for b in labels])
arm_share = (W * ARM[I]).sum(1)

def girth(v, z):
    """Tape measure around the torso at height z: the convex hull of the slice, arm points left out."""
    sec = trimesh.Trimesh(v, faces, process=False).section(plane_origin=[0, 0, z], plane_normal=[0, 0, 1])
    pts = np.asarray(sec.vertices)
    _, near = cKDTree(v).query(pts)
    xy = pts[arm_share[near] < 0.5][:, :2]
    hull = xy[ConvexHull(xy).vertices]
    return float(np.sum(np.linalg.norm(hull - np.roll(hull, 1, axis=0), axis=1)))

def landmarks(v):
    """Heights of the waist (narrowest), bust (widest above it) and hip (widest below it), from the base body."""
    zmin, zmax = v[:, 2].min(), v[:, 2].max(); H = zmax - zmin
    zs = lambda a, b, n: np.linspace(zmin + a * H, zmin + b * H, n)
    waist = min(zs(0.58, 0.66, 17), key=lambda z: girth(v, z))
    bust = max(zs(0.68, 0.76, 17), key=lambda z: girth(v, z))
    hip = max(zs(0.47, 0.56, 19), key=lambda z: girth(v, z))
    return {'bust': bust, 'waist': waist, 'hip': hip, 'nape': zmin + 0.845 * H}

def measures(v, lm):
    cm = lambda m: m * 100
    return {'bust': cm(girth(v, lm['bust'])), 'waist': cm(girth(v, lm['waist'])), 'hip': cm(girth(v, lm['hip'])),
            'backWaistLength': cm(lm['nape'] - lm['waist'])}

base = body()
lm = landmarks(base)
m0 = measures(base, lm)
print('base (cm):', {k: round(x, 1) for k, x in m0.items()}, 'height', round((base[:, 2].max() - base[:, 2].min()) * 100, 1))

# Simplify once; replay the same collapses on every target, so all share one topology.
v_s, f_s, collapses = fast_simplification.simplify(base, faces, target_count=FACES, return_collapses=True)
def simplify(v):
    out, _f, _ = fast_simplification.replay_simplification(v, faces, collapses)
    return out
assert np.allclose(simplify(base), v_s)
f_s = f_s.astype(np.uint16) if len(v_s) < 65536 else None
assert f_s is not None, 'too many vertices for uint16 indices'

lo, hi = v_s.min(0), v_s.max(0)
q = np.round((v_s - lo) / (hi - lo) * 65534 - 32767).astype(np.int16)

targets, blobs = [], []
for key, local in TARGETS.items():
    for value in (-1.0, 1.0):
        full = body(local, value)
        lm_t = dict(lm)
        if key in ('backWaistLength', 'weight'):  # the waist moves with this change: measure from the target's own narrowest point
            lm_t = landmarks(full)
        d = simplify(full) - v_s
        moved = np.where(np.abs(d).max(1) > 1e-4)[0]
        dq = np.round(d[moved] * 10000).astype(np.int16)
        effect = {k: round(float(x - m0[k]), 3) for k, x in measures(full, lm_t).items()}
        targets.append({'name': f'{key}{"+" if value > 0 else "-"}', 'count': int(len(moved)), 'effect': effect})
        blobs.append(moved.astype(np.uint16).tobytes() + dq.tobytes())
        print(targets[-1]['name'], len(moved), effect)

header = {'v': 1, 'source': 'Anny (NAVER LABS, Apache-2.0), MakeHuman/MPFB2 assets (CC0)', 'units': 'm', 'up': 'z', 'front': '-y',
          'vertices': int(len(v_s)), 'triangles': int(len(f_s)), 'box': [lo.round(6).tolist(), hi.round(6).tolist()],
          'measures': {k: round(float(x), 3) for k, x in m0.items()}, 'landmarks': {k: round(float(z), 5) for k, z in lm.items()},
          'targets': targets}
h = json.dumps(header, separators=(',', ':')).encode()
h += b' ' * (-(len(h) + 4) % 4)
_, near = cKDTree(base).query(v_s)
arm = (arm_share[near] >= 0.5).astype(np.uint8)
body_bytes = q.tobytes() + f_s.tobytes()
body_bytes += b'\0' * (-len(body_bytes) % 4)
body_bytes += arm.tobytes() + b'\0' * (-len(arm) % 4)
with open(OUT, 'wb') as fh:
    fh.write(struct.pack('<I', len(h)) + h + body_bytes)
    for b in blobs: fh.write(b + b'\0' * (-len(b) % 4))
print(OUT, len(v_s), 'vertices', len(f_s), 'triangles')
