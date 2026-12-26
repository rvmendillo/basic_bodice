// Story 10.5: the 52 ARKit face shapes made in Blender (scripts/arkit-shapes.py), the expressions and the kept controls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseShapes, parseAvatar, ARKIT, EXPRESSIONS } from '../js/avatar.js';
import { cleanLook } from '../js/look.js';

const buf = (f) => { const b = readFileSync(new URL(`../assets/${f}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };

test('assets/arkit.bin: all 52 ARKit shapes, each moving only head vertices by at most a few centimetres', () => {
  const shapes = parseShapes(buf('arkit.bin')), avatar = parseAvatar(buf('avatar.bin'));
  assert.deepEqual(shapes.map((s) => s.name).sort(), [...ARKIT].sort());
  const base = avatar.base.female, chinZ = Math.min(...[...shapes.find((s) => s.name === 'jawOpen').ids].map((v) => base[v * 3 + 2]));
  for (const s of shapes) {
    assert.equal(s.deltas.length, s.ids.length * 3, s.name);
    for (const v of s.ids) assert.ok(v < avatar.vertices && base[v * 3 + 2] >= chinZ - 1e-6, `${s.name}: a head vertex`);
    for (let i = 0; i < s.deltas.length; i += 3) assert.ok(Math.hypot(s.deltas[i], s.deltas[i + 1], s.deltas[i + 2]) < 0.03, s.name);
  }
  assert.equal(shapes.find((s) => s.name === 'tongueOut').ids.length, 0, 'no tongue mesh: it moves nothing');
  for (const n of ['jawOpen', 'mouthSmileLeft', 'eyeBlinkLeft', 'browInnerUp']) assert.ok(shapes.find((s) => s.name === n).ids.length > 20, n);
  // the two sides mirror each other
  const L = shapes.find((s) => s.name === 'mouthSmileLeft'), R = shapes.find((s) => s.name === 'mouthSmileRight');
  assert.ok(Math.abs(L.ids.length - R.ids.length) <= 3);
  const sumX = (s) => s.deltas.filter((_, i) => i % 3 === 0).reduce((a, b) => a + b, 0);
  assert.ok(sumX(L) > 0 && sumX(R) < 0, 'each corner moves out to its own side');
});

test('expressions use ARKit names only, weights 0..1; the face controls are kept per profile and cleaned', () => {
  for (const [name, w] of Object.entries(EXPRESSIONS)) for (const [k, v] of Object.entries(w)) assert.ok(ARKIT.includes(k) && v > 0 && v <= 1, `${name}.${k}`);
  assert.deepEqual(Object.keys(EXPRESSIONS), ['neutral', 'smile', 'laugh', 'surprised', 'frown', 'angry', 'wink', 'pout']);
  assert.deepEqual(cleanLook({ shape: { jawOpen: 0.333, mouthSmileLeft: 2, 'bad key!': 1, eyeBlinkLeft: -1, browInnerUp: NaN } }).shape, { jawOpen: 0.33, mouthSmileLeft: 1 });
  assert.equal(cleanLook({}).shape, undefined, 'none kept: no field');
});
