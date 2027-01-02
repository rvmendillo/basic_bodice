// Styles in 3D (story 8.6): the blocks draped exactly as before, the children's bodies, the pieces' edges and tiers, and the
// worker. Every style draped: drape-every-1 to -4 (helpers/drape-every.mjs), four files that run at the same time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, compute } from '../js/calc.js';
import { computeSkirt } from '../js/skirt.js';
import { morph, bodyInfo } from '../js/avatar.js';
import { kidGroupOf } from '../js/styles/kids.js';
import { drape } from '../js/drape.js';
import { prepare, tiersOf } from '../js/drapestyle.js';
import { draftStyle } from '../js/styles/draft.js';
import { avatar, body } from './helpers/drape-every.mjs';

test('children\'s bodies (story 10.8): a girl and a boy at 2, 7 and 12, the size of a child', () => {
  const tall = (p) => { let lo = Infinity, hi = -Infinity; for (let i = 2; i < p.length; i += 3) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); } return hi - lo; };
  for (const sex of ['female', 'male']) {
    const h = ['toddler', 'children', 'junior'].map((g) => tall(morph(avatar, {}, { sex, kid: g })));
    assert.ok(Math.abs(h[0] - 0.86) < 0.03 && Math.abs(h[1] - 1.22) < 0.03 && Math.abs(h[2] - 1.51) < 0.03, `${sex}: ${h.map((x) => x.toFixed(2))}`);
    assert.ok(h[2] < tall(avatar.base[sex]), 'smaller than the adult');
  }
  assert.equal(bodyInfo(avatar, 'male', 'children').years, 7);
  assert.throws(() => morph(avatar, {}, { kid: 'baby' }), /No baby body/);
  assert.deepEqual(['kids-skirt-toddler', 'kids-pants', 'kids-skirt-junior', 'kids-bodice-junior-loose', 'kids-skirt-bubble', 'kids-sleeve'].map(kidGroupOf), ['toddler', 'toddler', 'junior', 'junior', 'children', 'children']);
});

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
    const bytes = (f) => { const b = readFileSync(new URL(`../assets/${f}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
    await globalThis.self.onmessage({ data: { body: { avatar: bytes('avatar.bin'), extra: bytes('face-extra.bin') } } });
    await globalThis.self.onmessage({ data: { garment: 'skirt', style: 'skirt-panel', m: { ...DEFAULTS }, opts: {}, steps: 30 } });
    assert.ok(sent.at(-1).garment.pieces.some((p) => p.name === 'SB'), 'the panel skirt, not the block'); assert.equal(sent.at(-1).garment.wears, 'woman');
    for (const sex of ['female', 'male']) { await globalThis.self.onmessage({ data: { garment: 'skirt', style: 'kids-skirt-children', m: { ...DEFAULTS }, opts: {}, steps: 4, sex } }); const r = sent.at(-1); assert.equal(r.garment?.wears ?? r.styleError, 'child', 'a children\'s style is on a child, who wears what covers the most'); }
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
