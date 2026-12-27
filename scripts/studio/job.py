"""Studio render, the job (story 10.7; .github/workflows/studio.yml): every sealed request on the studio branch is
opened with the repository's studio key, fitted (fit.mjs) and rendered (render.py); the render is sealed to the
request's one-time key and left as results/<id>.json, and the request is deleted. Photos and renders live only in a
temporary folder of the runner, deleted at the end. Logs say counts and times, never what is in a photo.
Usage: STUDIO_KEY=… python job.py <studio branch checkout> [--quick]
"""
import json, os, shutil, struct, subprocess, sys, tempfile, time

sys.path.insert(0, os.path.dirname(__file__))
from seal import seal, open_, unpack_request, private_from_b64  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
FILES = ['front.png', 'three-quarter.png', 'side.png', 'turn.mp4']


def pack(folder):
    """The render's files as one blob: uint32 header length, JSON { files: [[name, size]] }, then the files."""
    parts = [(f, open(os.path.join(folder, f), 'rb').read()) for f in FILES if os.path.exists(os.path.join(folder, f))]
    head = json.dumps({'v': 1, 'files': [[f, len(b)] for f, b in parts]}).encode()
    return struct.pack('>I', len(head)) + head + b''.join(b for _, b in parts)


def one(path, key, quick, blender, fit_cmd, env):
    rid = os.path.basename(path)[:-5]
    look, reply, photos = unpack_request(open_(open(path).read(), key, 'request'))
    work = tempfile.mkdtemp(prefix='studio-')
    try:
        pics, fit, out = (os.path.join(work, d) for d in ('photos', 'fit', 'out'))
        os.makedirs(pics)
        for i, p in enumerate(photos):
            open(os.path.join(pics, '%02d.jpg' % i), 'wb').write(p)
        json.dump({k: look[k] for k in ('sex', 'skin', 'eyes', 'hairColor', 'hair') if isinstance(look, dict) and k in look}, open(os.path.join(pics, 'look.json'), 'w'))
        subprocess.run(fit_cmd + [os.path.join(HERE, 'fit.mjs'), pics, fit], check=True, env=env)
        subprocess.run(blender + [os.path.join(HERE, 'render.py'), '--', fit, out] + (['--quick'] if quick else []), check=True,
                       stdout=subprocess.DEVNULL, env=env)
        return rid, seal(reply, pack(out), 'result')
    finally:
        shutil.rmtree(work, ignore_errors=True)


def main():
    branch = sys.argv[1]
    quick = '--quick' in sys.argv
    key = private_from_b64(os.environ['STUDIO_KEY'].strip())
    blender = os.environ.get('BLENDER', '').split() or [sys.executable]
    fit_cmd = os.environ.get('FIT', '').split() or ['node']
    env = {k: v for k, v in os.environ.items() if k != 'STUDIO_KEY'}  # the fit and the render never see the secret
    req, res = os.path.join(branch, 'requests'), os.path.join(branch, 'results')
    os.makedirs(res, exist_ok=True)
    done = 0
    for name in sorted(os.listdir(req)) if os.path.isdir(req) else []:
        if not name.endswith('.json'):
            continue
        t0 = time.time()
        try:
            rid, sealed = one(os.path.join(req, name), key, quick, blender, fit_cmd, env)
        except Exception as e:  # say why without what is in it: the kind of failure only
            rid, sealed = name[:-5], json.dumps({'error': 'the render could not be made (%s)' % type(e).__name__})
        open(os.path.join(res, rid + '.json'), 'w').write(sealed)
        os.remove(os.path.join(req, name))
        done += 1
        print('studio: one render in %.0f s' % (time.time() - t0))
    # results not fetched within a day are deleted
    for name in os.listdir(res):
        p = os.path.join(res, name)
        ct = subprocess.run(['git', '-C', branch, 'log', '-1', '--format=%ct', '--', os.path.relpath(p, branch)], capture_output=True, text=True).stdout.strip()
        if ct and time.time() - int(ct) > 86400:
            os.remove(p)
    print('studio: %d request(s) done' % done)


if __name__ == '__main__':
    main()
