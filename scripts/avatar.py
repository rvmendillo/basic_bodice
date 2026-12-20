#!/usr/bin/env python3
"""Export the 3D view's person (format v2): Anny's female and male bodies (NAVER LABS, Apache 2.0, on MakeHuman/MPFB2
CC0 assets) at full resolution with their texture coordinates, shape targets for the measurements the app has (per body)
and for the face (shared), plus MakeHuman's CC0 eyes, eyebrows, eyelashes and hairstyles, bound to the body so they follow
every shape change, and their textures (WebP).

Writes, in assets/:
  avatar.bin      the bodies, UVs, triangles, arm mask, targets (see FORMAT below)
  parts.bin       eyes, eyebrows, eyelashes;  hair-<style>.bin  one per hairstyle
  skin-female.webp, skin-male.webp, eyes.webp, eyebrows.webp, eyelashes.webp, hair-<style>.webp

FORMAT (every file): uint32 header length, JSON header, padding to 4 bytes, then the chunks the header lists as
  {name, type, count} in order, each padded to 4 bytes. Positions are metres, Z up, front towards -Y.
  Targets: uint16 vertex ids, then int8 x3 deltas times the target's scale (metres; only the vertices it moves).
  Parts: each vertex is its anchor (a body vertex, uint16) plus an int16 x3 offset (0.1 mm); UVs uint16 x2 (0..65535).

Needs: anny, torch (CPU), trimesh, scipy, numpy, Pillow; the MakeHuman system assets (CC0) unzipped at MH.
  python scripts/avatar.py <makehuman system assets dir> [out=assets]
"""
import json, struct, sys, os
import numpy as np
import torch, anny, trimesh
from scipy.spatial import ConvexHull, cKDTree
from PIL import Image

MH = sys.argv[1]
OUT = sys.argv[2] if len(sys.argv) > 2 else 'assets'
ANNY_DATA = os.path.join(os.path.dirname(anny.__file__), 'data', 'mpfb2')

model = anny.Anny(local_changes="default").to(dtype=torch.float32)
POSE = torch.eye(4)[None, None].repeat(1, model.bone_count, 1, 1)  # Anny's rest pose: an A-pose
BODIES = {'female': 1.0, 'male': 0.0}
def phen(g, **k): return {'gender': g, 'age': 0.5, 'muscle': 0.5, 'weight': 0.5, 'height': 0.5, 'proportions': 0.5, **k}
MEASURE = {'bust': 'measure-bust-circ-incr', 'waist': 'measure-waist-circ-incr', 'hip': 'measure-hips-circ-incr',
           'backWaistLength': 'measure-napetowaist-dist-incr', 'weight': ('phenotype', 'weight')}

def body(g, local=None, value=0.0):
    if isinstance(local, tuple):
        out = model(pose_parameters=POSE, phenotype_kwargs=phen(g, **{local[1]: 0.5 + value * 0.5}))
    else:
        loc = None if local is None else ({l: value for l in local} if isinstance(local, list) else {local: value})
        out = model(pose_parameters=POSE, phenotype_kwargs=phen(g), local_changes_kwargs=loc)
    return out['vertices'][0].detach().numpy().astype(np.float64)

faces = np.asarray(model.faces, dtype=np.int64)
V = model.template_vertices.shape[0] if hasattr(model, 'template_vertices') else int(faces.max() + 1)
W = model.vertex_bone_weights.detach().numpy(); I = model.vertex_bone_indices.detach().numpy()
labels = list(model.bone_labels)
ARMB = np.array([any(k in b for k in ('clavicle', 'shoulder', 'upperarm', 'lowerarm', 'wrist', 'hand', 'finger', 'metacarpal', 'thumb')) for b in labels])
arm_share = (W * ARMB[I]).sum(1)
HEADB = np.array([any(k in b for k in ('head', 'neck', 'jaw', 'eye', 'tongue', 'teeth', 'lolid', 'uplid', 'ear')) for b in labels])
head_share = (W * HEADB[I]).sum(1)

# ---------- measuring (torso slices without the arms) ----------
def girth(v, z):
    sec = trimesh.Trimesh(v, faces, process=False).section(plane_origin=[0, 0, z], plane_normal=[0, 0, 1])
    pts = np.asarray(sec.vertices)
    _, near = cKDTree(v).query(pts)
    xy = pts[arm_share[near] < 0.5][:, :2]
    hull = xy[ConvexHull(xy).vertices]
    return float(np.sum(np.linalg.norm(hull - np.roll(hull, 1, axis=0), axis=1)))
def landmarks(v):
    zmin, zmax = v[:, 2].min(), v[:, 2].max(); H = zmax - zmin
    zs = lambda a, b, n: np.linspace(zmin + a * H, zmin + b * H, n)
    waist = min(zs(0.58, 0.66, 17), key=lambda z: girth(v, z))
    return {'bust': max(zs(0.68, 0.76, 17), key=lambda z: girth(v, z)), 'waist': waist,
            'hip': max(zs(0.47, 0.56, 19), key=lambda z: girth(v, z)), 'nape': zmin + 0.845 * H}
def measures(v, lm):
    return {'bust': girth(v, lm['bust']) * 100, 'waist': girth(v, lm['waist']) * 100, 'hip': girth(v, lm['hip']) * 100,
            'backWaistLength': (lm['nape'] - lm['waist']) * 100}

def sparse(d, tol=1e-3, only=None):
    """The vertices a target moves (over tol metres, within `only` if given), and their deltas as int8 with a scale."""
    moved = np.abs(d).max(1) > tol
    if only is not None: moved &= only
    ids = np.where(moved)[0]
    scale = float(np.abs(d[ids]).max() / 127) if len(ids) else 1e-6
    return ids.astype(np.uint16), np.round(d[ids] / scale).astype(np.int8), scale

chunks, header = [], {'v': 2, 'source': 'Anny (NAVER LABS, Apache-2.0), MakeHuman/MPFB2 assets (CC0)', 'units': 'm', 'up': 'z',
                      'front': '-y', 'bodies': {}, 'targets': [], 'face': []}
def chunk(name, arr):
    chunks.append((name, arr)); return name

base = {g: body(gv) for g, gv in BODIES.items()}
lo, hi = np.minimum(base['female'].min(0), base['male'].min(0)) - 0.05, np.maximum(base['female'].max(0), base['male'].max(0)) + 0.05
header['box'] = [lo.round(6).tolist(), hi.round(6).tolist()]
header['vertices'] = int(len(base['female']))
q = lambda v: np.round((v - lo) / (hi - lo) * 65534 - 32767).astype(np.int16)
chunk('female', q(base['female']))
ids, dq, sc = sparse(base['male'] - base['female'], 0)
chunk('male.ids', ids); chunk('male.d', dq); header['maleScale'] = sc
for g, gv in BODIES.items():
    lm = landmarks(base[g]); m0 = measures(base[g], lm)
    header['bodies'][g] = {'measures': {k: round(x, 3) for k, x in m0.items()}, 'landmarks': {k: round(float(z), 5) for k, z in lm.items()}}
    print(g, {k: round(x, 1) for k, x in m0.items()})
    for key, local in MEASURE.items():
        for value in (-1.0, 1.0):
            full = body(gv, local, value)
            lm_t = landmarks(full) if key in ('backWaistLength', 'weight') else lm
            effect = {k: round(float(x - m0[k]), 3) for k, x in measures(full, lm_t).items()}
            name = f'{g}.{key}{"+" if value > 0 else "-"}'
            ids, dq, sc = sparse(full - base[g])
            chunk(name + '.ids', ids); chunk(name + '.d', dq)
            header['targets'].append({'body': g, 'name': f'{key}{"+" if value > 0 else "-"}', 'count': int(len(ids)), 'scale': sc, 'effect': effect})

# Face targets (the same on both bodies): symmetric pairs (l-/r-) move together; the 30 that move the face most.
L = list(model.local_change_labels)
FACE_PREFIX = ('head', 'chin', 'cheek', 'nose', 'mouth', 'eyes', 'eyebrows', 'l-eye', 'r-eye', 'l-cheek', 'r-cheek')
groups = {}
for l in L:
    if not l.startswith(FACE_PREFIX) or 'age' in l or 'fat' in l: continue
    key = l[2:] if l[:2] in ('l-', 'r-') else l
    groups.setdefault(key, []).append(l)
fb = base['female']
scored = []
for key, ls in groups.items():
    d = body(1.0, ls, 1.0) - fb
    scored.append((float(np.linalg.norm(d[head_share > 0.5], axis=1).sum()), key, ls))
for score, key, ls in sorted(scored, reverse=True)[:30]:
    # one direction, half the change each way: the face fit uses signed weights (-1..1), as Anny does near its middle
    d = (body(1.0, ls, 1.0) - body(1.0, ls, -1.0)) / 2
    ids, dq, sc = sparse(d, 3e-4, only=head_share > 0.3)
    chunk(f'face.{key}.ids', ids); chunk(f'face.{key}.d', dq)
    header['face'].append({'name': key, 'count': int(len(ids)), 'scale': sc})
print('face targets', len(header['face']))

# ---------- texture coordinates: one render vertex per (position, uv) pair ----------
uvs = model.texture_coordinates.detach().numpy(); fuv = model.face_texture_coordinate_indices.detach().numpy()
pairs = {}
rmap, ruv, rtri = [], [], []
for f, t in zip(faces, fuv):
    for vi, ti in zip(f, t):
        k = (int(vi), int(ti))
        if k not in pairs: pairs[k] = len(rmap); rmap.append(vi); ruv.append(uvs[ti])
        rtri.append(pairs[k])
assert len(rmap) < 65536
header['render'] = {'vertices': len(rmap), 'triangles': len(rtri) // 3}
chunk('map', np.asarray(rmap, np.uint16)); chunk('uv', np.round(np.clip(np.asarray(ruv), 0, 1) * 65535).astype(np.uint16))
chunk('tri', np.asarray(rtri, np.uint16)); chunk('arm', (arm_share >= 0.5).astype(np.uint8))

def write_file(path, head, chs):
    head = dict(head); head['chunks'] = [{'name': n, 'type': str(a.dtype), 'count': int(a.size)} for n, a in chs]
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4)
    with open(path, 'wb') as fh:
        fh.write(struct.pack('<I', len(h)) + h)
        for _, a in chs:
            b = a.tobytes(); fh.write(b + b'\0' * (-len(b) % 4))
    print(path, os.path.getsize(path) // 1024, 'KB')
os.makedirs(OUT, exist_ok=True)
write_file(os.path.join(OUT, 'avatar.bin'), header, chunks)

# ---------- parts: MakeHuman proxies bound to the body ----------
# MakeHuman's base mesh with its helpers, read line by line (a mesh loader would split vertices at UV seams)
mhv = np.asarray([[float(x) for x in l.split()[1:4]] for l in open(os.path.join(ANNY_DATA, '3dobjs', 'base.obj')) if l.startswith('v ')])
hm = model.base_mesh_vertex_indices.detach().numpy()          # Anny vertex -> MakeHuman base vertex
src = mhv[hm]                                                   # MakeHuman (y up, decimetres) for the same vertices
dst = base['female']
mask = head_share > 0.5                                         # fit the frame on the head, where every part sits
def similarity(a, b):  # b ~ s R a + t
    ca, cb = a.mean(0), b.mean(0); A, B = a - ca, b - cb
    U, S, Vt = np.linalg.svd(B.T @ A); D = np.eye(3); D[2, 2] = np.sign(np.linalg.det(U @ Vt))
    R = U @ D @ Vt; s = (S * np.diag(D)).sum() / (A ** 2).sum()
    return s, R, cb - s * R @ ca
s, R, t = similarity(src[mask], dst[mask])
print('frame scale', round(s, 5), 'fit error mm', round(float(np.abs((s * (R @ src[mask].T)).T + t - dst[mask]).max() * 1000), 1))
tree = cKDTree(src[mask]); head_ids = np.where(mask)[0]

def load_obj(path):
    vs, vts, fs = [], [], []
    for line in open(path):
        p = line.split()
        if not p: continue
        if p[0] == 'v': vs.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': vts.append([float(x) for x in p[1:3]])
        elif p[0] == 'f':
            c = [tuple(int(x) - 1 for x in q.split('/')[:2]) for q in p[1:]]
            for i in range(1, len(c) - 1): fs.append([c[0], c[i], c[i + 1]])
    return np.asarray(vs), np.asarray(vts), fs
def mhclo_fit(path, n):
    """A proxy's vertices on MakeHuman's base mesh by its .mhclo rule: weighted reference vertices plus a scaled offset."""
    scale, rows, on = [1.0, 1.0, 1.0], [], False
    for line in open(path):
        p = line.split()
        if not p or p[0].startswith('#'): continue
        if p[0] in ('x_scale', 'y_scale', 'z_scale'):
            k = 'xyz'.index(p[0][0]); a, b, d = int(p[1]), int(p[2]), float(p[3]); scale[k] = abs(mhv[a, k] - mhv[b, k]) / d
        elif p[0] == 'verts': on = True
        elif p[0] in ('delete_verts', 'weights'): on = False
        elif on and len(p) == 9: rows.append(([int(x) for x in p[:3]], [float(x) for x in p[3:6]], [float(x) for x in p[6:9]]))
        elif on and len(p) == 1: rows.append(([int(p[0])] * 3, [1, 0, 0], [0, 0, 0]))
    assert len(rows) == n, (path, len(rows), n)
    return np.asarray([sum(w * mhv[v] for v, w in zip(vv, ww)) + np.asarray(d) * scale for vv, ww, d in rows])
def part(objpath):
    vs, vts, fs = load_obj(objpath)
    vs = mhclo_fit(objpath[:-4] + '.mhclo', len(vs))  # fitted to the base mesh, whatever frame the .obj was saved in
    _, near = tree.query(vs); anchor = head_ids[near]
    offset = (s * (R @ (vs - src[anchor]).T)).T                   # the offset, turned into Anny's frame
    pairs, pmap, puv, ptri = {}, [], [], []
    for f in fs:
        for vi, ti in f:
            k = (vi, ti)
            if k not in pairs: pairs[k] = len(pmap); pmap.append(vi); puv.append(vts[ti])
            ptri.append(pairs[k])
    pm = np.asarray(pmap)
    return [('anchor', anchor[pm].astype(np.uint16)), ('offset', np.round(offset[pm] * 10000).astype(np.int16)),
            ('uv', np.round(np.clip(np.asarray(puv), 0, 1) * 65535).astype(np.uint16)), ('tri', np.asarray(ptri, np.uint32))]
def texture(png, out, size, grey=False, alpha=True, tone=None):
    im = Image.open(png).convert('RGBA' if alpha else 'RGB')
    if grey:  # strands as light grey, so the colour picker tints them
        a = im.getchannel('A') if alpha else None
        g = im.convert('L').point(lambda x: min(255, int(90 + x * 0.75)))
        im = Image.merge('RGBA', (g, g, g, a)) if alpha else g.convert('RGB')
    if tone:  # skin: mostly luminance (tinted in the app), a little of its own colour kept for the lips and cheeks
        L = im.convert('L').convert('RGB'); im = Image.blend(L, im.convert('RGB'), tone)
        hist = np.asarray(im.convert('L')).astype(float); im = im.point(lambda x: min(255, int(x * 205 / max(1, np.median(hist[hist > 30])))))
    im = im.resize((size, size), Image.LANCZOS)
    im.save(os.path.join(OUT, out), 'WEBP', quality=82, method=6)
    print(out, os.path.getsize(os.path.join(OUT, out)) // 1024, 'KB')

parts = []
for name, rel in [('eyes', 'eyes/high-poly/high-poly.obj'), ('eyebrows', 'eyebrows/eyebrow001/eyebrow001.obj'), ('eyelashes', 'eyelashes/eyelashes01/eyelashes01.obj')]:
    for n, a in part(os.path.join(MH, rel)): parts.append((f'{name}.{n}', a))
write_file(os.path.join(OUT, 'parts.bin'), {'v': 2, 'parts': ['eyes', 'eyebrows', 'eyelashes']}, parts)
eyepng = next(os.path.join(dp, f) for dp, _, fs in os.walk(os.path.join(MH, 'eyes')) for f in fs if f.endswith('.png') and 'brown' in f)
texture(eyepng, 'eyes.webp', 512, alpha=False)
texture(os.path.join(MH, 'eyebrows/eyebrow001/eyebrow001.png'), 'eyebrows.webp', 256, grey=True)
texture(os.path.join(MH, 'eyelashes/eyelashes01/eyelashes01.png'), 'eyelashes.webp', 256, grey=True)
texture(os.path.join(MH, 'skins/young_asian_female/young_lightskinned_female_diffuse3.png'), 'skin-female.webp', 1024, alpha=False, tone=0.3)
male_png = next(os.path.join(MH, 'skins/young_caucasian_male', f) for f in os.listdir(os.path.join(MH, 'skins/young_caucasian_male')) if f.endswith('.png'))
texture(male_png, 'skin-male.webp', 1024, alpha=False, tone=0.3)
HAIR = ['bob01', 'bob02', 'ponytail01', 'long01', 'braid01', 'short01', 'short02', 'short03', 'short04']
for h in HAIR:
    write_file(os.path.join(OUT, f'hair-{h}.bin'), {'v': 2, 'hair': h}, part(os.path.join(MH, f'hair/{h}/{h}.obj')))
    png = next(os.path.join(MH, 'hair', h, f) for f in os.listdir(os.path.join(MH, 'hair', h)) if f.endswith('.png') and 'normal' not in f and 'thumb' not in f)
    texture(png, f'hair-{h}.webp', 512, grey=True)
