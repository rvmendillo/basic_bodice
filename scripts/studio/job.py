"""Studio render, the job (story 10.7; .github/workflows/studio.yml): every sealed request on the studio branch is
opened with the repository's studio key, fitted (fit.mjs) and rendered (render.py); the render is sealed to the
request's one-time key and left as results/<id>.json, and the request is deleted. Photos and renders live only in a
temporary folder of the runner, deleted at the end. Logs say counts and times, never what is in a photo.
Every request gets an answer, in time (story 10.15): the render, or a sentence that says what to do.
Usage: STUDIO_KEY=… python job.py <studio branch checkout> [--quick]
"""
import json, os, shutil, struct, subprocess, sys, tempfile, time

sys.path.insert(0, os.path.dirname(__file__))
from seal import seal, open_, unpack_request, private_from_b64, raw, url64  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
FILES = ['front.png', 'three-quarter.png', 'side.png', 'turn.mp4']

# Time, in seconds. The workflow stops the whole job at 60 minutes, about 2 of them for its tools: a job it stops leaves no answer.
ALL = 48 * 60     # every request of this run together
ONE = 18 * 60     # one render (js/studio.js USUAL says it to the person)
FIT = 4 * 60      # reading the photos (it takes about 10 s)
LEAST = 60        # with less than this left, a render is not begun
GRACE = 90        # a render that keeps to its time ends by itself; past this it is stopped

WRONG_KEY = 'the STUDIO_KEY secret is not the studio key in use. Tap Set up the studio, then send the photos again.'
OLD_KEY = 'the photos were sealed to an earlier studio key. Send them again.'
NO_FACE = 'no face could be read in those photos. Choose clear ones with one face in each, the first looking straight at the camera.'
NO_TIME = 'the studio ran out of time. Send the photos again.'


class Said(Exception):
    """What went wrong, in words for the person who sent the photos."""


def studio_key():
    """The secret as a key (None if it is not one), and whether it is the key in studio.pub, which the app seals to."""
    try:
        key = private_from_b64(os.environ['STUDIO_KEY'].strip())
    except Exception:
        return None, False
    try:
        pub = open(os.environ.get('STUDIO_PUB') or os.path.join(ROOT, 'studio.pub')).read().strip()
    except OSError:
        pub = ''
    return key, url64(raw(key.public_key())) == pub


def pack(folder):
    """The render's files as one blob: uint32 header length, JSON { files: [[name, size]] }, then the files."""
    parts = [(f, open(os.path.join(folder, f), 'rb').read()) for f in FILES if os.path.exists(os.path.join(folder, f))]
    head = json.dumps({'v': 1, 'files': [[f, len(b)] for f, b in parts]}).encode()
    return struct.pack('>I', len(head)) + head + b''.join(b for _, b in parts)


def one(path, key, current, seconds, quick, blender, fit_cmd, env):
    t0 = time.time()
    rid = os.path.basename(path)[:-5]
    try:
        look, reply, photos = unpack_request(open_(open(path).read(), key, 'request'))
    except Exception:
        raise Said(OLD_KEY if current else WRONG_KEY)
    if seconds < LEAST:
        raise Said(NO_TIME)
    work = tempfile.mkdtemp(prefix='studio-')
    try:
        pics, fit, out = (os.path.join(work, d) for d in ('photos', 'fit', 'out'))
        os.makedirs(pics)
        for i, p in enumerate(photos):
            open(os.path.join(pics, '%02d.jpg' % i), 'wb').write(p)
        json.dump({k: look[k] for k in ('sex', 'skin', 'eyes', 'hairColor', 'hair') if isinstance(look, dict) and k in look}, open(os.path.join(pics, 'look.json'), 'w'))
        try:
            subprocess.run(fit_cmd + [os.path.join(HERE, 'fit.mjs'), pics, fit], check=True, env=env, timeout=FIT)
        except subprocess.CalledProcessError as e:
            raise Said(NO_FACE) if e.returncode == 3 else e  # 3: fit.mjs found no photo with one face
        left = max(1, seconds - (time.time() - t0))
        try:
            subprocess.run(blender + [os.path.join(HERE, 'render.py'), '--', fit, out, '--seconds=%d' % left] + (['--quick'] if quick else []), check=True,
                           stdout=subprocess.DEVNULL, env=env, timeout=left + GRACE)
        except (subprocess.TimeoutExpired, subprocess.CalledProcessError):
            if not os.path.exists(os.path.join(out, 'front.png')):  # the stills that are done are sent without the rest
                raise
        return rid, seal(reply, pack(out), 'result')
    finally:
        shutil.rmtree(work, ignore_errors=True)


def main():
    branch = sys.argv[1]
    quick = '--quick' in sys.argv
    key, current = studio_key()
    blender = os.environ.get('BLENDER', '').split() or [sys.executable]
    fit_cmd = os.environ.get('FIT', '').split() or ['node']
    env = {k: v for k, v in os.environ.items() if k != 'STUDIO_KEY'}  # the fit and the render never see the secret
    req, res = os.path.join(branch, 'requests'), os.path.join(branch, 'results')
    os.makedirs(res, exist_ok=True)
    names = [n for n in sorted(os.listdir(req)) if n.endswith('.json')] if os.path.isdir(req) else []
    end = time.time() + ALL
    for i, name in enumerate(names):
        t0 = time.time()
        try:
            rid, sealed = one(os.path.join(req, name), key, current, min(ONE, (end - t0) / (len(names) - i)), quick, blender, fit_cmd, env)
        except Exception as e:  # say why without what is in it: our own words, or the kind of failure only
            why = str(e) if isinstance(e, Said) else NO_TIME if isinstance(e, subprocess.TimeoutExpired) else 'the render could not be made (%s). Send the photos again.' % type(e).__name__
            rid, sealed = name[:-5], json.dumps({'error': why})
        open(os.path.join(res, rid + '.json'), 'w').write(sealed)
        os.remove(os.path.join(req, name))
        print('studio: one request in %.0f s' % (time.time() - t0))
    # results not fetched within a day are deleted
    for name in os.listdir(res):
        p = os.path.join(res, name)
        ct = subprocess.run(['git', '-C', branch, 'log', '-1', '--format=%ct', '--', os.path.relpath(p, branch)], capture_output=True, text=True).stdout.strip()
        if ct and time.time() - int(ct) > 86400:
            os.remove(p)
    print('studio: %d request(s) done' % len(names))


if __name__ == '__main__':
    main()
