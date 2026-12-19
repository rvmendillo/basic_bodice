// The 3D view's maths: the body file, shaping it to measurements, meshing the pieces, and the drape itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, compute } from '../js/calc.js';
import { computeSkirt } from '../js/skirt.js';
import { parseAvatar, solveWeights, measuresWith, morph, normals, SHAPED } from '../js/avatar.js';
import { drape, meshPiece, delaunay, resample, polyLength, inside, garmentOf, bodyField } from '../js/drape.js';

const file = readFileSync(new URL('../assets/avatar.bin', import.meta.url));
const avatar = parseAvatar(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
const FIGURES = {
  petite: { ...DEFAULTS, bust: 31, waist: 24, hip: 33, backWaistLength: 13.5, frontWaistLength: 12 },
  size8: { ...DEFAULTS },
  plus: { ...DEFAULTS, bust: 46, waist: 39, hip: 50, backWaistLength: 15 },
};

test('the body file: one topology, ten shape targets, arms marked', () => {
  assert.equal(avatar.positions.length / 3, avatar.header.vertices);
  assert.equal(avatar.indices.length / 3, avatar.header.triangles);
  assert.ok(Math.max(...avatar.indices) < avatar.header.vertices);
  assert.deepEqual(avatar.targets.map((t) => t.name), ['bust-', 'bust+', 'waist-', 'waist+', 'hip-', 'hip+', 'backWaistLength-', 'backWaistLength+', 'weight-', 'weight+']);
  const arms = avatar.arm.reduce((n, a) => n + a, 0);
  assert.ok(arms > 1000 && arms < 3000, `${arms} arm vertices`);
  const h = avatar.positions.filter((_, i) => i % 3 === 2), tall = Math.max(...h) - Math.min(...h);
  assert.ok(tall > 1.5 && tall < 1.65, `height ${tall}`);
  assert.match(avatar.header.source, /Anny .*Apache-2\.0.*CC0/);
});

test('the body is shaped to each figure: bust, waist, hip and back waist length within 1/4"', () => {
  for (const [name, m] of Object.entries(FIGURES)) {
    const w = solveWeights(avatar, m), got = measuresWith(avatar, w);
    for (const k of SHAPED) assert.ok(Math.abs(got[k] / 2.54 - m[k]) < 0.25, `${name} ${k}: ${(got[k] / 2.54).toFixed(2)} vs ${m[k]}`);
    const pos = morph(avatar, w);
    assert.equal(pos.length, avatar.positions.length);
    assert.ok(pos.every(Number.isFinite));
  }
  assert.deepEqual(morph(avatar, {}), avatar.positions, 'no weights: the base body');
  const n = normals(avatar.positions, avatar.indices);
  for (let i = 0; i < n.length; i += 3) assert.ok(Math.abs(Math.hypot(n[i], n[i + 1], n[i + 2]) - 1) < 1e-3);
});

test('2D helpers: resampling, length, inside, Delaunay', () => {
  const sq = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }];
  assert.equal(polyLength(sq), 12);
  assert.deepEqual(resample([{ x: 0, y: 0 }, { x: 4, y: 0 }], 4).map((q) => q.x), [0, 1, 2, 3, 4]);
  assert.ok(inside(sq, { x: 2, y: 2 }) && !inside(sq, { x: 5, y: 2 }));
  const tris = delaunay([...sq, { x: 2, y: 2 }]);
  assert.equal(tris.length, 4);
  const area = tris.reduce((s, [a, b, c]) => { const P = [...sq, { x: 2, y: 2 }]; return s + Math.abs((P[b].x - P[a].x) * (P[c].y - P[a].y) - (P[c].x - P[a].x) * (P[b].y - P[a].y)) / 2; }, 0);
  assert.equal(area, 16, 'the triangles tile the square');
});

test('every piece meshes with no flipped or missing triangles, darts left open to be sewn', () => {
  for (const c of [compute({ ...DEFAULTS }, {}), compute({ ...DEFAULTS }, { removeSecondDart: false }), computeSkirt({ ...DEFAULTS }, {})]) {
    for (const p of garmentOf(c).pieces) {
      const m = meshPiece(p.outline, p.runs.map((edges) => ({ edges, n: 12 })), p.holes);
      const signs = new Set(m.tris.map(([a, b, cc]) => Math.sign((m.uv[b].x - m.uv[a].x) * (m.uv[cc].y - m.uv[a].y) - (m.uv[cc].x - m.uv[a].x) * (m.uv[b].y - m.uv[a].y))));
      assert.equal(signs.size, 1, `${p.name}: all triangles wound the same way`);
      assert.ok(m.tris.length > 100, p.name);
      assert.equal(m.legs.length, p.holes.reduce((n, h) => n + h.legs.length, 0));
      for (const h of p.holes) {
        const g = h.poly.reduce((s, q) => ({ x: s.x + q.x / h.poly.length, y: s.y + q.y / h.poly.length }), { x: 0, y: 0 });
        assert.ok(!m.tris.some((t) => { const [a, b, cc] = t.map((i) => m.uv[i]); return inside([a, b, cc], g); }), `${p.name}: the dart is open`);
      }
    }
  }
});

test('the body field: negative inside, positive outside, gradients point out', () => {
  const f = bodyField(avatar.positions, avatar.indices);
  assert.ok(f.sdf(0, -0.03, 0.1) < 0 && f.sdf(0, -0.3, 0.1) > 0 && f.sdf(0, 0, 3) === 1);
  const [, gy] = f.grad(0, -0.18, 0.1);
  assert.ok(gy < -0.5, 'in front of the body, out is towards the front');
});

for (const [name, m] of Object.entries(FIGURES)) {
  test(`drape, ${name}: bodice on the shoulders and skirt at the waist, seams closed, nothing inside the body`, () => {
    const body = { ...avatar, positions: morph(avatar, solveWeights(avatar, m)) };
    const feet = Math.min(...body.positions.filter((_, i) => i % 3 === 2));
    for (const c of [compute(m, {}), computeSkirt(m, {})]) {
      const t = performance.now(), r = drape(c, body);
      const ms = performance.now() - t, z = r.positions.filter((_, i) => i % 3 === 2);
      assert.equal(r.stats.inside, 0, `${c.garment}: cloth inside the body`);
      assert.ok(r.stats.seamGap < 0.06, `${c.garment}: seam gap ${r.stats.seamGap}`);
      assert.ok(r.positions.every(Number.isFinite));
      if (c.garment === 'skirt') {
        assert.ok(Math.max(...z) > body.header.landmarks.waist, 'the band at the waist');
        assert.ok(Math.min(...z) > feet + 0.2, 'the hem well above the feet');
      } else {
        assert.ok(Math.max(...z) > body.header.landmarks.nape - 0.05, `the neckline near the nape: ${Math.max(...z)}`);
        assert.equal(r.stats.away, 0, 'the bodice touches the body everywhere');
      }
      assert.equal(r.normals.length, r.positions.length);
      assert.ok(r.seams.length > 0 && r.indices.length > r.stats.vertices);
      assert.ok(ms < 15000, `${c.garment} took ${ms.toFixed(0)} ms`);
    }
  });
}

test('the worker: reads the body once, drapes, and reports an error instead of throwing', async () => {
  const sent = [];
  globalThis.self = { postMessage: (m) => sent.push(m) };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u) => new Response(readFileSync(new URL(u)));
  try {
    await import('../js/drapeworker.js');
    await globalThis.self.onmessage({ data: { garment: 'bodice', m: { ...DEFAULTS }, opts: {} } });
    assert.ok(sent[0].body.positions.length > 0 && sent[0].garment.positions.length > 0 && 'bust' in sent[0].weights);
    await globalThis.self.onmessage({ data: { garment: 'skirt', m: { ...DEFAULTS, waist: 'x' }, opts: {} } });
    assert.ok(sent.at(-1).error);
  } finally { globalThis.fetch = realFetch; delete globalThis.self; }
});

test('the body file is the reviewed export (scripts/avatar.py), with its licence', async () => {
  const { createHash } = await import('node:crypto');
  assert.equal(createHash('sha256').update(file).digest('hex'), '400eeafca9d65975569250043fa836f6d2e175ffff912688c48573aa14d2dc0f');
  assert.match(readFileSync(new URL('../assets/avatar.LICENSE', import.meta.url), 'utf8'), /Apache License, Version 2\.0[\s\S]*CC0/);
});
