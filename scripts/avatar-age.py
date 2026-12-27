"""Children's bodies for the Kids styles (story 10.8 follow-up): Anny at a child's age, the same mesh and vertex order as
the adult bodies in assets/avatar.bin, added to it as extra bases. Run after scripts/avatar.py, with Anny installed:

    python scripts/avatar-age.py [assets]

Each child base is stored like the female base (int16 within the file's box) with its own measurements and landmarks.
Ages are chosen by stature (WHO girls' medians): about 0.86 m at 2 (toddler), 1.22 m at 7 (children), 1.51 m at 12 (junior).
"""
import json, os, struct, sys
import numpy as np
import torch, anny

OUT = sys.argv[1] if len(sys.argv) > 1 else 'assets'
PATH = os.path.join(OUT, 'avatar.bin')
GROUPS = {'toddler': (2, 0.86), 'children': (7, 1.22), 'junior': (12, 1.51)}  # years, stature (m)
BODIES = {'female': 1.0, 'male': 0.0}

def read(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; head = json.loads(b[4:4 + n]); at = 4 + n; chs = []
    for c in head['chunks']:
        dt = np.dtype(c['type']); size = c['count'] * dt.itemsize
        chs.append((c['name'], np.frombuffer(b[at:at + size], dtype=dt).copy())); at += size + (-size % 4)
    return head, chs

head, chunks = read(PATH)
chunks = [(n, a) for n, a in chunks if not n.startswith('kid.')]  # rebuilt each run
lo, hi = np.array(head['box'][0]), np.array(head['box'][1])
female = lo + (chunks[[n for n, _ in chunks].index('female')][1].reshape(-1, 3).astype(np.float64) + 32767) / 65534 * (hi - lo)

model = anny.Anny(local_changes='default').to(dtype=torch.float32)
POSE = torch.eye(4)[None, None].repeat(1, model.bone_count, 1, 1)
def body(g, age):
    out = model(pose_parameters=POSE, phenotype_kwargs={'gender': g, 'age': age, 'muscle': 0.5, 'weight': 0.5, 'height': 0.5, 'proportions': 0.5})
    return out['vertices'][0].detach().numpy().astype(np.float64)
adult = body(1.0, 0.5)
err = np.abs(adult - female).max()
assert err < 2e-3, f'Anny does not match avatar.bin (max {err:.4f} m): run scripts/avatar.py first'

def stature(v): return float(v[:, 2].max() - v[:, 2].min())
def age_for(g, h):  # Anny's age parameter for stature h (bisection; stature rises with age up to the adult)
    a, b = 0.0, 0.5
    for _ in range(30):
        m = (a + b) / 2
        if stature(body(g, m)) < h: a = m
        else: b = m
    return (a + b) / 2

sys.path.insert(0, os.path.dirname(__file__))
q = lambda v: np.round((np.clip(v, lo, hi) - lo) / (hi - lo) * 65534 - 32767).astype(np.int16)
head['kids'] = {}
for sex, g in BODIES.items():
    head['kids'][sex] = {}
    for group, (years, h) in GROUPS.items():
        a = age_for(g, h * (1 if sex == 'female' else 1.01)); v = body(g, a)
        z0 = v[:, 2].min(); H = stature(v)
        # landmarks by proportion of stature (a child's waist and hip sit lower on the body than an adult's)
        lm = {'nape': z0 + 0.82 * H, 'bust': z0 + 0.70 * H, 'waist': z0 + 0.60 * H, 'hip': z0 + 0.50 * H}
        head['kids'][sex][group] = {'years': years, 'age': round(a, 5), 'stature': round(H, 4), 'landmarks': {k: round(float(x), 5) for k, x in lm.items()}}
        chunks.append((f'kid.{sex}.{group}', q(v).reshape(-1)))
        print(sex, group, f'{years} y', f'{H:.3f} m', f'anny age {a:.3f}')

kid_chunks = [(n, a) for n, a in chunks if n.startswith('kid.')]
out = {'v': 1, 'source': head['source'], 'units': 'm', 'box': head['box'], 'vertices': head['vertices'], 'kids': head['kids'],
       'chunks': [{'name': n, 'type': str(a.dtype), 'count': int(a.size)} for n, a in kid_chunks]}
h = json.dumps(out, separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4)
KIDS = os.path.join(OUT, 'avatar-kids.bin')
with open(KIDS, 'wb') as fh:
    fh.write(struct.pack('<I', len(h)) + h)
    for _, a in kid_chunks:
        b = a.tobytes(); fh.write(b + b'\0' * (-len(b) % 4))
print(KIDS, os.path.getsize(KIDS) // 1024, 'KB')
