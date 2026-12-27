// The Studio job's loop (scripts/studio/job.py, stories 10.7 and 10.15), with stand-ins for the fit and the render: every
// request is answered in time, with a sealed render or a sentence that says what to do, and is deleted; the secret is not
// passed on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeStudioKey, newKeyPair, seal, open, packRequest, unpackFiles, url64 } from '../js/studio.js';

const run = promisify(execFile), text = (b) => new TextDecoder().decode(b);
const K = await makeStudioKey(), OTHER = await makeStudioKey(), REPLY = await newKeyPair();
const request = (to = K) => seal(to.publicRaw, packRequest([1, 2, 3].map((n) => new Uint8Array([0xff, 0xd8, n])), { sex: 'female' }, REPLY.publicRaw), 'request');
const FIT = 'open(os.path.join(out, "scene.json"), "w").write("{}")';
const RENDER = 'open(os.path.join(out, "front.png"), "w").write("front"); open(os.path.join(out, "turn.mp4"), "w").write("clip")';

/** Run the job on `requests` ({ name: text }), with stand-ins for the fit and the render (Python: `out`, `args`), its times in seconds, and the key in studio.pub. */
async function job(requests, { fit = FIT, render = RENDER, times = {}, secret = K.secret, pub = K } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'studio-job-')), branch = join(dir, 'branch'), stand = (name, body) => {
    writeFileSync(join(dir, name), `import os, sys, time\nargs = sys.argv[1:]\nout = [a for a in args if not a.startswith('--')][-1]; os.makedirs(out, exist_ok=True)\n${body}\n`);
    return `python3 ${join(dir, name)}`;
  };
  mkdirSync(branch); await run('git', ['init', '-q', branch]);
  if (requests) { mkdirSync(join(branch, 'requests')); for (const [name, body] of Object.entries(requests)) writeFileSync(join(branch, 'requests', `${name}.json`), body); }
  writeFileSync(join(dir, 'studio.pub'), pub ? `${url64(pub.publicRaw)}\n` : '');
  const set = Object.entries(times).map(([k, v]) => `job.${k} = ${v}`).join('; ') || 'pass';
  const { stdout } = await run('python3', ['-c', `import sys; sys.path.insert(0, 'scripts/studio'); import job\n${set}\nsys.argv = ['job.py', ${JSON.stringify(branch)}]; job.main()`],
    { env: { ...process.env, STUDIO_KEY: secret, STUDIO_PUB: join(dir, 'studio.pub'), FIT: stand('fit.py', fit), BLENDER: stand('render.py', render) } });
  const answers = {};
  for (const f of readdirSync(join(branch, 'results'))) {
    const t = readFileSync(join(branch, 'results', f), 'utf8');
    answers[f.slice(0, -5)] = t.startsWith('{"error"') ? JSON.parse(t).error : unpackFiles(await open(t, REPLY.privateKey, REPLY.publicRaw, 'result'));
  }
  assert.deepEqual(existsSync(join(branch, 'requests')) ? readdirSync(join(branch, 'requests')).filter((n) => n.endsWith('.json')) : [], [], 'every request is deleted');
  return { answers, stdout };
}

test('job: a request becomes a sealed render; the fit and the render never see the secret, and know their time', async () => {
  const seen = 'open(os.path.join(out, "front.png"), "w").write(("secret seen " if "STUDIO_KEY" in os.environ else "clean ") + " ".join(a for a in args if a.startswith("--seconds"))); open(os.path.join(out, "turn.mp4"), "w").write("clip")';
  const { answers, stdout } = await job({ r1: await request(), 'not-a-request': '{"v":1,"epk":"AA","iv":"AA","ct":"AA"}' }, { render: seen });
  const [, seconds] = /^clean --seconds=(\d+)$/.exec(text(answers.r1['front.png']));
  assert.ok(seconds > 1000 && seconds <= 18 * 60, `18 minutes at most for one render (${seconds} s)`);
  assert.equal(text(answers.r1['turn.mp4']), 'clip');
  assert.match(answers['not-a-request'], /sealed to an earlier studio key/);
  assert.match(stdout, /studio: 2 request\(s\) done/); assert.doesNotMatch(stdout, new RegExp(K.secret), 'the log says counts and times');
  assert.deepEqual((await job(null)).answers, {}, 'nothing to do');
});

test('job: many at once share the time of the one job', async () => {
  const seconds = 'open(os.path.join(out, "front.png"), "w").write([a for a in args if a.startswith("--seconds")][0][10:])';
  const { answers } = await job(Object.fromEntries(await Promise.all([1, 2, 3, 4].map(async (n) => [`r${n}`, await request()]))), { render: seconds });
  const given = Object.values(answers).map((f) => Number(text(f['front.png'])));
  assert.equal(given.length, 4); assert.ok(given[0] <= 12 * 60 && given[0] > 11 * 60, `the first of four has a quarter of 48 minutes: ${given}`); assert.ok(given.every((s) => s <= 18 * 60));
});

test('job: says which key is wrong', async () => {
  const [wrong, earlier, none, unknown] = await Promise.all([
    job({ r: await request(OTHER) }, { pub: OTHER }), // the photos are sealed to the key in use, and the secret is another
    job({ r: await request(OTHER) }), // the secret is the key in use, and the photos are sealed to another
    job({ r: await request() }, { secret: 'not a key' }),
    job({ r: await request() }, { pub: null }), // studio.pub cannot be read: the secret still opens the photos
  ]);
  assert.match(wrong.answers.r, /the STUDIO_KEY secret is not the studio key in use\. Tap Set up the studio/);
  assert.match(earlier.answers.r, /sealed to an earlier studio key\. Send them again/);
  assert.match(none.answers.r, /the STUDIO_KEY secret is not the studio key in use/);
  assert.equal(text(unknown.answers.r['front.png']), 'front');
});

test('job: no face, a broken step and no time are said in words', async () => {
  const [noFace, broken, noRender, slowFit, slow, late] = await Promise.all([
    job({ r: await request() }, { fit: 'sys.exit(3)' }),
    job({ r: await request() }, { fit: 'sys.exit(1)' }),
    job({ r: await request() }, { render: 'sys.exit(1)' }),
    job({ r: await request() }, { fit: 'time.sleep(20)', times: { FIT: 1 } }),
    job({ r: await request() }, { render: 'time.sleep(20)', times: { ONE: 1, LEAST: 0, GRACE: 1 } }),
    job({ r1: await request(), r2: await request() }, { times: { ALL: 0 } }), // the job's time is used up
  ]);
  assert.match(noFace.answers.r, /no face could be read in those photos/);
  for (const x of [broken, noRender]) assert.match(x.answers.r, /could not be made \(CalledProcessError\)\. Send the photos again/);
  for (const x of [slowFit.answers.r, slow.answers.r, late.answers.r1, late.answers.r2]) assert.match(x, /ran out of time\. Send the photos again/);
});

test('job: the pictures that are done are sent when the turn fails or takes too long', async () => {
  const stills = 'for f in ("front", "three-quarter", "side"): open(os.path.join(out, f + ".png"), "w").write(f)\n';
  const [slow, broken] = await Promise.all([
    job({ r: await request() }, { render: `${stills}time.sleep(20)`, times: { ONE: 1, LEAST: 0, GRACE: 1 } }),
    job({ r: await request() }, { render: `${stills}sys.exit(1)` }),
  ]);
  for (const x of [slow, broken]) assert.deepEqual(Object.keys(x.answers.r), ['front.png', 'three-quarter.png', 'side.png']);
});

test('plan: on any machine the render ends in its time, with the three stills and, unless there is hardly any time, a whole turn', async () => {
  const code = `
import json, sys
sys.path.insert(0, 'scripts/studio')
import plan
out = []
for total, slow in ((1080, 0.5), (1080, 1), (1080, 2), (1080, 4), (1080, 8), (540, 1), (540, 3), (240, 1), (60, 1)):
    now = [12 * slow]  # preparing the scene
    left, made = lambda: total - now[0], []
    def make(need, around):  # a picture that needs so many seconds, and takes some more around them
        def one(i, seconds):
            made.append(i); now[0] += min(need * slow, seconds) + around
        return one
    plan.stills(3, total, left, make(100, 8 * slow)); stills, made[:] = len(made), []
    step = plan.turn(60, left, make(8, 1.5 * slow), lambda: now[0])
    out.append(dict(total=total, slow=slow, stills=stills, frames=len(made), step=step, took=now[0] + plan.SAVING))
print(json.dumps(out))`;
  const all = JSON.parse((await run('python3', ['-c', code])).stdout);
  for (const r of all) { assert.equal(r.stills, 3); assert.ok(r.took <= r.total + 5, `${r.total} s, ${r.slow} times slower: ${r.took.toFixed(0)} s`); }
  assert.deepEqual(all.map((r) => r.step), [1, 1, 1, 1, 2, 1, 2, 4, null], JSON.stringify(all));
});
