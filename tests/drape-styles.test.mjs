// Every style in 3D (story 8.6): each style's own pieces sewn by their edge kinds and draped at Size 8, and the blocks
// draped exactly as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, compute } from '../js/calc.js';
import { computeSkirt } from '../js/skirt.js';
import { parseAvatar, solveWeights, morph, bodyInfo } from '../js/avatar.js';
import { drape, bodyField } from '../js/drape.js';
import { drapeStyle, prepare, tiersOf } from '../js/drapestyle.js';
import { STYLES } from '../js/styles/index.js';
import { draftStyle } from '../js/styles/draft.js';

const file = readFileSync(new URL('../assets/avatar.bin', import.meta.url));
const avatar = parseAvatar(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
const body = { positions: morph(avatar, solveWeights(avatar, { ...DEFAULTS })), indices: avatar.indices, arm: avatar.arm, landmarks: bodyInfo(avatar).landmarks };
const field = bodyField(body.positions, body.indices);
const STEPS = 60; // fewer than the app's 220, so every style runs quickly; the checks hold at both

test('the blocks drape exactly as before: same vertices, triangles and seams in the same places', () => {
  const was = [[908, 1986, 136, 53.9131], [1069, 2326, 130, -7.8236]]; // drape(…, { steps: 1 }) before story 8.6
  [compute({ ...DEFAULTS }, {}), computeSkirt({ ...DEFAULTS }, {})].forEach((c, i) => {
    const r = drape(c, body, { steps: 1 });
    const sum = r.seams.reduce((s, x) => s + x, 0);
    assert.deepEqual([r.stats.vertices, r.stats.triangles, r.seams.length / 6], was[i].slice(0, 3));
    assert.ok(Math.abs(sum - was[i][3]) < 1e-3, `seams moved: ${sum}`);
  });
  // settled (40 steps: sewing and hanging): the cloth ends where it did before the solver was shared (js/drape.js settle)
  const settled = [[182.6428, 1509.5729], [-138.8711, 1571.5359]];
  [compute({ ...DEFAULTS }, {}), computeSkirt({ ...DEFAULTS }, {})].forEach((c, i) => {
    let s = 0, a = 0;
    drape(c, body, { steps: 40 }).positions.forEach((x, k) => { s += x; a += Math.abs(x) * ((k % 7) + 1); });
    assert.ok(Math.abs(s - settled[i][0]) < 1e-2 && Math.abs(a - settled[i][1]) < 1e-2, `the block settles elsewhere: ${s}, ${a}`);
  });
});

const passed = [];
// story 10.8: pants, stretch, bustier and children's styles are drafted but not yet draped (the app says so)
for (const s of STYLES.filter((x) => x.no3d)) test(`3D, ${s.family} · ${s.name}: not draped yet, marked so`, () => assert.ok(['pants', 'stretch', 'bustier', 'kids'].includes(s.family)));
for (const s of STYLES.filter((x) => !x.block && !x.no3d)) {
  test(`3D, ${s.family} · ${s.name}: no NaN, seams closed within 1 cm, the cloth outside the body, seams drawn`, () => {
    const r = drapeStyle(draftStyle(s.id, { ...DEFAULTS }, {}), body, { steps: STEPS });
    assert.ok(r.positions.every(Number.isFinite), 'no NaN');
    assert.ok(r.stats.seamGap < 0.01, `sewn points ${r.stats.seamGap} m apart`);
    let gap = 0; // the drawn seam lines: each joins two sewn points
    for (let k = 0; k < r.seams.length; k += 6) gap = Math.max(gap, Math.hypot(r.seams[k] - r.seams[k + 3], r.seams[k + 1] - r.seams[k + 4], r.seams[k + 2] - r.seams[k + 5]));
    assert.ok(r.seams.length > 0 && gap < 0.01, `seam lines ${gap} m open`);
    const d = [];
    for (let v = 0; v < r.positions.length; v += 3) d.push(field.sdf(r.positions[v], r.positions[v + 1], r.positions[v + 2]));
    d.sort((a, b) => a - b);
    assert.ok(d[d.length >> 1] >= 0, `median distance from the body ${d[d.length >> 1]}`);
    assert.equal(r.normals.length, r.positions.length);
    assert.ok(r.pieces.length > 0 && r.pieces.every((p) => p.count > 0));
    passed.push(s.id);
  });
}
test('every style passed', () => assert.equal(passed.length, STYLES.filter((x) => !x.block && !x.no3d).length));

test('pieces: dart mouths, short seams in a waist, godet legs; tiers; a piece with no place is refused', () => {
  const yoke = draftStyle('skirt-yoke', { ...DEFAULTS }, {}).pieces.map((p) => prepare(p));
  const groups = (k) => k.filter((x, i) => x !== k.at(i - 1));
  assert.deepEqual(groups(yoke[0].kinds).filter((k) => k === 'side').length, 2, 'the back yoke: a side seam each end, the dart remnant in the waist joins the waist');
  const dart = prepare(draftStyle('skirt-one-dart', { ...DEFAULTS }, {}).pieces[0]);
  assert.ok(dart.kinds.includes('mouth') && dart.holes.length === 1);
  const godet = prepare(draftStyle('skirt-godet', { ...DEFAULTS }, {}).pieces.at(-1));
  assert.ok(godet.kinds.includes('godet') && godet.kinds.includes('godet2'));
  const tiers = tiersOf(draftStyle('skirt-var-mermaid-knee', { ...DEFAULTS }, {}).pieces.map((p) => prepare(p)), 'skirt', 14);
  assert.deepEqual(tiers.map((t) => t.type), ['waist', 'attach'], 'the flounce hangs from the skirt hem');
  const bubble = tiersOf(draftStyle('skirt-var-bubble', { ...DEFAULTS }, {}).pieces.map((p) => prepare(p)), 'skirt', 14);
  assert.deepEqual(bubble.map((t) => [t.type, t.layer]), [['waist', 0], ['waist', 1]], 'the lining: a second layer at the waist');
  const odd = { name: 'Pocket', cut: 'Cut 2', pts: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }], kinds: ['hem', 'side', 'hem', 'side'], darts: [] };
  assert.throws(() => tiersOf([prepare(odd)], 'skirt', 14), /Pocket: no place on the body/);
});

test('the worker: a style drapes from its own pieces; a style that cannot is said, not shown', async () => {
  const sent = [];
  globalThis.self = { postMessage: (m) => sent.push(m) };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u) => new Response(readFileSync(new URL(u)));
  try {
    const { styleProblem } = await import('../js/drapeworker.js');
    await globalThis.self.onmessage({ data: { garment: 'skirt', style: 'skirt-panel', m: { ...DEFAULTS }, opts: {}, steps: 30 } });
    assert.ok(sent.at(-1).garment.pieces.some((p) => p.name === 'SB'), 'the panel skirt, not the block');
    await globalThis.self.onmessage({ data: { garment: 'bodice', style: 'sleeve-basic', m: { ...DEFAULTS }, opts: {} } });
    assert.ok(sent.at(-1).garment.pieces.some((p) => p.name === 'Sleeve'), 'the sleeve on the basic bodice, at the app\'s steps');
    await globalThis.self.onmessage({ data: { garment: 'skirt', style: 'skirt-panel', m: { ...DEFAULTS, waist: 'x' }, opts: {} } });
    assert.equal(sent.at(-1).styleError, 'Waist must be a positive number.');
    await globalThis.self.onmessage({ data: { garment: 'skirt', style: 'skirt-basic', m: { ...DEFAULTS }, opts: {} } });
    assert.ok(sent.at(-1).garment.positions.length > 0, 'a block: as before');
    const ok = { positions: new Float32Array([0, 0, 0]), stats: { seamGap: 0, median: 0.01 }, seams: new Float32Array(6) };
    assert.equal(styleProblem(ok), '');
    assert.match(styleProblem({ ...ok, positions: new Float32Array([NaN]) }), /could not be settled/);
    assert.match(styleProblem({ ...ok, stats: { seamGap: 0.02, median: 0 } }), /a seam stays 2\.0 cm open/);
    assert.match(styleProblem({ ...ok, stats: { seamGap: 0, median: -0.01 } }), /inside the body/);
    assert.match(styleProblem({ ...ok, seams: new Float32Array(0) }), /no seams/);
    // a check that fails: posted as a style error
    const realEvery = Float32Array.prototype.every;
    Float32Array.prototype.every = function every() { return false; };
    try { await globalThis.self.onmessage({ data: { garment: 'skirt', style: 'skirt-pencil', m: { ...DEFAULTS }, opts: {}, steps: 2 } }); } finally { Float32Array.prototype.every = realEvery; }
    assert.match(sent.at(-1).styleError, /could not be settled/);
  } finally { globalThis.fetch = realFetch; delete globalThis.self; }
});
