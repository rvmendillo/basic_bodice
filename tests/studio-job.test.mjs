// The Studio job's loop (scripts/studio/job.py, story 10.7), with stand-in fit and render steps: a request becomes a
// sealed result and is deleted; a request that cannot be opened becomes an error result; the secret is not passed on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeStudioKey, newKeyPair, seal, open, packRequest, unpackFiles } from '../js/studio.js';

test('job: a request becomes a sealed render, the request is deleted, the secret stays with the job', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-job-')), branch = join(dir, 'branch'), stand = join(dir, 'stand.py');
  mkdirSync(join(branch, 'requests'), { recursive: true });
  execFileSync('git', ['init', '-q', branch]);
  // the stand-in for fit and render: writes the render's files, and whether it could see the secret
  writeFileSync(stand, `import os, sys
args = [a for a in sys.argv[1:] if not a.startswith('--')]
out = args[-1]; os.makedirs(out, exist_ok=True)
open(os.path.join(out, 'front.png'), 'w').write('secret seen' if 'STUDIO_KEY' in os.environ else 'clean')
open(os.path.join(out, 'turn.mp4'), 'w').write('clip')
`);
  const k = await makeStudioKey(), reply = await newKeyPair();
  writeFileSync(join(branch, 'requests', 'r1.json'), await seal(k.publicRaw, packRequest([1, 2, 3].map((n) => new Uint8Array([0xff, 0xd8, n])), { sex: 'female' }, reply.publicRaw), 'request'));
  writeFileSync(join(branch, 'requests', 'r2.json'), '{"v":1,"epk":"AA","iv":"AA","ct":"AA"}'); // cannot be opened
  execFileSync('python3', ['scripts/studio/job.py', branch], { env: { ...process.env, STUDIO_KEY: k.secret, FIT: `python3 ${stand}`, BLENDER: `python3 ${stand}` }, stdio: 'pipe' });
  assert.deepEqual(readdirSync(join(branch, 'requests')), [], 'both requests deleted');
  const files = unpackFiles(await open(readFileSync(join(branch, 'results', 'r1.json'), 'utf8'), reply.privateKey, reply.publicRaw, 'result'));
  assert.equal(new TextDecoder().decode(files['front.png']), 'clean', 'the fit and render steps never see STUDIO_KEY');
  const err = JSON.parse(readFileSync(join(branch, 'results', 'r2.json'), 'utf8'));
  assert.match(err.error, /could not be made \(\w+\)/);
  assert.ok(!existsSync(join(branch, 'requests', 'r1.json')));
});
