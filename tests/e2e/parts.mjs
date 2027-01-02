// The browser suite in parts: each part has its own process, browser and server, so they run side by side.
// npm run e2e            every part, up to E2E_JOBS at once (default: the machine's cores, at most 4)
// E2E_PART=notes,lock npm run e2e    only these parts, in this process
// npm run e2e:safari     in Safari's engine, every part that needs no Face ID (it has no stand-in for one)
import { spawn } from 'node:child_process';
import { availableParallelism, tmpdir } from 'node:os';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';

/** Safari's engine instead of Chromium (npm run e2e:safari). */
export const SAFARI = process.env.E2E_ENGINE === 'webkit';
const FACE = ['studiosync', 'organization', 'organizations', 'copies', 'devices', 'lock', 'restore', 'register', 'studioowner', 'codeserver'];
/** Every part of run.mjs, longest first (so the last ones to finish are short). */
export const PARTS = Object.freeze(['iphone', 'organization', 'organizations', 'studiosync', 'studio', 'studionav', 'studiomoney', 'studiolog', 'studiodraft', 'studiobooks', 'copies', 'devices', 'desktop', 'lock', 'restore', 'notes', 'register', 'dressmaker', 'studioowner', 'codeserver', 'update', 'designer', 'keys', 'tour', 'storage', 'artifact'].filter((p) => !SAFARI || !FACE.includes(p)));

/** Print these lines and wait until they are written: what is still on its way to a pipe is lost when the process exits. */
export const report = (lines) => new Promise((ok) => { process.stdout.write(`${lines.join('\n')}\n`, ok); });

/** ms: a part that is still running then hangs; it is stopped, and that is a failure. The longest takes about three minutes here, with coverage. */
const LIMIT = 600000;
/** Run a part in its own process: { part, lines (PASS and FAIL), seconds, crashed }. */
function runPart(part, env) {
  return new Promise((ok) => {
    const t0 = Date.now(), child = spawn(process.execPath, [new URL('run.mjs', import.meta.url).pathname], { env: { ...process.env, ...env, E2E_PART: part }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '', hung = false; const clock = setTimeout(() => { hung = true; child.kill('SIGKILL'); }, LIMIT);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('close', (code) => {
      clearTimeout(clock);
      const text = out.split('\n'), end = text.findIndex((l) => /^\d+ failed of \d+/.test(l)), done = end >= 0;
      ok({ part, lines: text.slice(0, done ? end : undefined).filter(Boolean), seconds: Math.round((Date.now() - t0) / 1000),
        crashed: done ? '' : `${hung ? `stopped after ${LIMIT / 60000} minutes` : `exit ${code}`}: ${(err || out).trim().split('\n').slice(-12).join(' / ')}` });
    });
  });
}

/** Run every part and print one report, as a single run would. Exits 1 when anything failed. */
export async function runAll() {
  const OUT = process.env.OUT || mkdtempSync(join(tmpdir(), 'bodice-e2e-')), jobs = Math.max(1, Number(process.env.E2E_JOBS) || Math.min(4, availableParallelism()));
  mkdirSync(OUT, { recursive: true });
  const queue = [...PARTS], results = new Map();
  await Promise.all(Array.from({ length: jobs }, async () => { for (let p = queue.shift(); p; p = queue.shift()) results.set(p, await runPart(p, { OUT })); }));
  let failed = 0, total = 0;
  const out = [];
  for (const p of PARTS) {
    const r = results.get(p), f = r.lines.filter((l) => l.startsWith('FAIL')).length;
    out.push(...r.lines);
    if (r.crashed) { out.push(`FAIL | part ${p} did not finish | ${r.crashed}`); failed++; total++; }
    failed += f; total += r.lines.filter((l) => /^(PASS|FAIL) \| /.test(l)).length;
  }
  await report([...out, PARTS.map((p) => `${p} ${results.get(p).seconds} s`).join(', '), `${failed} failed of ${total} (screenshots and files: ${OUT})`]);
  process.exit(failed ? 1 : 0);
}
