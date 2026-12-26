#!/usr/bin/env python3
"""The 3D person's extras (story 10.6), made with scripts/avatar.py's own fitting (its code runs first, into a scratch
folder, so assets/avatar.bin and the files it already made are left exactly as they are):

  hair-<id>.bin/.webp   every MakeHuman hairstyle in the given packs (CC0 and CC-BY), bound to the body like the others
  hair.json             the hairstyles: id, name, licence, author (CC-BY ones are credited in the app)
  face-extra.bin        every other Anny face change (the first 30 stay in avatar.bin for the photo fit), as sliders
  mouth.bin             MakeHuman's teeth and tongue, bound to the body (behind the lips; they follow the jaw shapes)
  teeth.webp, tongue.webp

  python scripts/avatar-extra.py <makehuman system assets> <out=assets> <hair pack dir> [<hair pack dir> …]
Each hair pack dir holds hair/<name>/<name>.mhclo (+ its .obj, .mhmat and textures), as the MakeHuman asset packs do.
"""
import os, sys, json, re, tempfile
import numpy as np

MH, REAL_OUT, PACKS = sys.argv[1], os.path.abspath(sys.argv[2]), sys.argv[3:]
scratch = tempfile.mkdtemp()
src = open(os.path.join(os.path.dirname(__file__), 'avatar.py')).read()
sys.argv = ['avatar.py', MH, scratch]
exec(compile(src, 'avatar.py', 'exec'))  # defines model, body, sparse, part, texture, write_file, groups, scored, ...
OUT = REAL_OUT  # avatar.py wrote its own files to the scratch folder; the extras go here

def part_with(objpath, mhclo):
    """part(), with the proxy's .mhclo given (a pack's may not be named after its .obj)."""
    vs, vts, fs = load_obj(objpath)
    vs = mhclo_fit(mhclo, len(vs))
    _, near = tree.query(vs); anchor = head_ids[near]
    offset = (s * (R @ (vs - src[anchor]).T)).T
    pairs, pmap, puv, ptri = {}, [], [], []
    for f in fs:
        for vi, ti in f:
            k = (vi, ti)
            if k not in pairs: pairs[k] = len(pmap); pmap.append(vi); puv.append(vts[ti])
            ptri.append(pairs[k])
    pm = np.asarray(pmap)
    return [('anchor', anchor[pm].astype(np.uint16)), ('offset', np.round(offset[pm] * 10000).astype(np.int16)),
            ('uv', np.round(np.clip(np.asarray(puv), 0, 1) * 65535).astype(np.uint16)), ('tri', np.asarray(ptri, np.uint32))]

# --- every other face change, for the sliders ---------------------------------------------------------------------
chunks2, face2 = [], []
for _, key, ls in sorted(scored, reverse=True)[30:]:
    d = (body(1.0, ls, 1.0) - body(1.0, ls, -1.0)) / 2
    ids, dq, sc = sparse(d, 3e-4, only=head_share > 0.3)
    if len(ids) == 0: continue
    chunks2 += [(f'face.{key}.ids', ids), (f'face.{key}.d', dq)]
    face2.append({'name': key, 'count': int(len(ids)), 'scale': sc})
write_file(os.path.join(OUT, 'face-extra.bin'), {'v': 2, 'face': face2}, chunks2)
print('extra face changes', len(face2))

# --- teeth and tongue ---------------------------------------------------------------------------------------------
mouth = []
for name, rel in [('teeth', 'teeth/teeth_base/teeth_base.obj'), ('tongue', 'tongue/tongue01/tongue01.obj')]:
    for n, a in part(os.path.join(MH, rel)): mouth.append((f'{name}.{n}', a))
write_file(os.path.join(OUT, 'mouth.bin'), {'v': 2, 'parts': ['teeth', 'tongue']}, mouth)
for name, folder in [('teeth', 'teeth/teeth_base'), ('tongue', 'tongue/tongue01')]:
    d = os.path.join(MH, folder)
    png = next((os.path.join(d, f) for f in sorted(os.listdir(d)) if f.endswith('.png') and 'normal' not in f.lower() and 'thumb' not in f), None)
    if png: texture(png, f'{name}.webp', 256, alpha=False)

# --- every hairstyle ----------------------------------------------------------------------------------------------
def licence_of(mhclo):
    t = open(mhclo, errors='ignore').read()
    lic = re.search(r'^\s*license\s+(.+)$', t, re.M | re.I)
    auth = re.search(r'^\s*author\s+(.+)$', t, re.M | re.I)
    name = re.search(r'^\s*name\s+(.+)$', t, re.M | re.I)
    return (lic.group(1).strip() if lic else 'CC0'), (auth.group(1).strip() if auth else 'MakeHuman'), (name.group(1).strip() if name else None)
def obj_of(folder, mhclo):
    t = open(mhclo, errors='ignore').read()
    m = re.search(r'^\s*obj_file\s+(\S+)', t, re.M)
    return os.path.join(folder, m.group(1)) if m else mhclo[:-6] + '.obj'
def png_of(folder):
    mat = next((os.path.join(folder, f) for f in os.listdir(folder) if f.endswith('.mhmat')), None)
    if mat:
        m = re.search(r'^\s*diffuseTexture\s+(\S+)', open(mat, errors='ignore').read(), re.M)
        if m and os.path.exists(os.path.join(folder, m.group(1))): return os.path.join(folder, m.group(1))
    pngs = [f for f in sorted(os.listdir(folder)) if f.lower().endswith('.png') and not re.search('normal|spec|thumb|bump|ao', f, re.I)]
    return os.path.join(folder, pngs[0]) if pngs else None

catalog = []
for root in [os.path.join(MH, 'hair')] + [os.path.join(p, 'hair') for p in PACKS]:
    for hid in sorted(os.listdir(root)):
        folder = os.path.join(root, hid)
        mhclo = next((os.path.join(folder, f) for f in os.listdir(folder) if f.endswith('.mhclo')), None) if os.path.isdir(folder) else None
        if not mhclo: continue
        lic, author, name = licence_of(mhclo)
        lic = 'CC-BY 4.0' if 'by' in lic.lower() else 'CC0'
        sid = re.sub(r'[^a-z0-9]', '', hid.lower())[:24]
        if any(c['id'] == sid for c in catalog): continue
        try:
            objpath = obj_of(folder, mhclo)
            # part() reads <obj>.mhclo next to the obj: the pack's .mhclo may be named otherwise
            data = part_with(objpath, mhclo)
        except Exception as e:
            print('skipped', hid, e); continue
        png = png_of(folder)
        if not png: print('skipped (no texture)', hid); continue
        try:
            texture(png, f'hair-{sid}.webp', 512, grey=True)
        except Exception as e:  # a damaged texture in the pack: the hairstyle is left out
            print('skipped (texture)', hid, e); continue
        write_file(os.path.join(OUT, f'hair-{sid}.bin'), {'v': 2, 'hair': sid}, data)
        pretty = (name or hid).replace('_', ' ').strip()
        catalog.append({'id': sid, 'name': pretty[:1].upper() + pretty[1:], 'licence': lic, 'author': author})
json.dump(catalog, open(os.path.join(OUT, 'hair.json'), 'w'), indent=0, ensure_ascii=False)
print('hairstyles', len(catalog))
