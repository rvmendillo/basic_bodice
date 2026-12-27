// Every style draped on its body (story 8.6), shared out over a few test files so that the processor's cores work together.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS } from '../../js/calc.js';
import { parseAvatar, solveWeights, morph, bodyInfo, addKids } from '../../js/avatar.js';
import { kidGroupOf } from '../../js/styles/kids.js';
import { bodyField } from '../../js/drape.js';
import { drapeStyle } from '../../js/drapestyle.js';
import { STYLES } from '../../js/styles/index.js';
import { draftStyle } from '../../js/styles/draft.js';

const bin = (f) => { const b = readFileSync(new URL(`../../assets/${f}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
export const avatar = parseAvatar(bin('avatar.bin'));
assert.equal(avatar.kids, null, 'the children are not in the adult file');
addKids(avatar, bin('avatar-kids.bin'));
const placed = (positions, landmarks) => ({ positions, indices: avatar.indices, arm: avatar.arm, landmarks });
export const body = placed(morph(avatar, solveWeights(avatar, { ...DEFAULTS })), bodyInfo(avatar).landmarks);
const STEPS = 60; // fewer than the app's 220, so every style runs quickly; the checks hold at both

/** Drape and check every `of`-th style from number `part` on: `of` files with each part once check them all. */
export function drapeEvery(part, of) {
  const mine = STYLES.filter((x) => !x.block).filter((_, i) => i % of === part), passed = [], bodies = {};
  const on = (kid) => (bodies[kid ?? 'adult'] ??= (() => { const b = kid ? placed(morph(avatar, {}, { kid }), bodyInfo(avatar, 'female', kid).landmarks) : body; return { b, field: bodyField(b.positions, b.indices) }; })());
  for (const s of mine) {
    test(`3D, ${s.family} · ${s.name}: no NaN, seams closed within 1 cm, the cloth outside the body, seams drawn`, () => {
      const { b, field } = on(s.family === 'kids' ? kidGroupOf(s.id) : null); // a Kids style on a child of its size's age, as the app drapes it
      const r = drapeStyle(draftStyle(s.id, { ...DEFAULTS }, {}), b, { steps: STEPS });
      assert.ok(r.positions.every(Number.isFinite), 'no NaN');
      assert.ok(r.stats.seamGap < 0.01, `sewn points ${r.stats.seamGap} m apart`);
      let gap = 0; // the drawn seam lines: each joins two sewn points
      for (let k = 0; k < r.seams.length; k += 6) gap = Math.max(gap, Math.hypot(r.seams[k] - r.seams[k + 3], r.seams[k + 1] - r.seams[k + 4], r.seams[k + 2] - r.seams[k + 5]));
      assert.ok(r.seams.length > 0 && gap < 0.01, `seam lines ${gap} m open`);
      const d = [];
      for (let v = 0; v < r.positions.length; v += 3) d.push(field.sdf(r.positions[v], r.positions[v + 1], r.positions[v + 2]));
      d.sort((x, y) => x - y);
      assert.ok(d[d.length >> 1] >= 0, `median distance from the body ${d[d.length >> 1]}`);
      assert.equal(r.normals.length, r.positions.length);
      assert.ok(r.pieces.length > 0 && r.pieces.every((p) => p.count > 0));
      passed.push(s.id);
    });
  }
  test(`every style passed (part ${part + 1} of ${of})`, () => { assert.ok(mine.length > 0); assert.deepEqual(passed, mine.map((s) => s.id)); });
}
