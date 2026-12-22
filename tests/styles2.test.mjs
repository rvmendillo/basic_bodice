// Skirt styles II from the class notes: ball, trumpet, serpentina, mermaid, culottes, circle skirts, pleats, and the
// circle variations (standard practice). Checked against the notes' numbers at the Size 8 sample.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as O from '../js/styles/ops.js';
import { SKIRT_STYLES_2, CIRCLES, FLOOR_DEFAULT, styleMeasures, ALLOWANCES_2 } from '../js/styles/skirts2.js';
import { draftSkirtStyle } from '../js/styles/skirts.js';
import { styleById } from '../js/styles/index.js';
import { draftStyle } from '../js/styles/draft.js';
import { checkPattern } from '../js/geometry.js';
import { toDXF, dxfPieces } from '../js/dxf.js';
import { buildOps } from '../js/draw.js';
import { DEFAULTS } from '../js/calc.js';

const M = { ...DEFAULTS }, P = O.P;
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const d2 = (id, m = M, opt = {}) => draftSkirtStyle(id, m, opt, SKIRT_STYLES_2);

test('every skirts II style drafts, passes the geometry checks with and without allowances, and exports', () => {
  assert.equal(SKIRT_STYLES_2.length, 20);
  for (const s of SKIRT_STYLES_2) {
    for (const seam of [0, 0.5]) {
      const c = draftStyle(s.id, M, { seam });
      const failed = checkPattern(c).filter((x) => !x.ok);
      assert.deepEqual(failed, [], `${s.id} seam ${seam}: ${failed.map((x) => `${x.label} ${x.detail}`).join('; ')}`);
      assert.match(toDXF(c, { size: '8', style: s.name }), /Piece Name: /);
      assert.ok(buildOps(c, {}).length > 10);
    }
    if (s.fromNotes === 'standard') assert.ok(d2(s.id).steps.some((x) => /Standard practice/.test(x.text)), `${s.id} says it is standard practice`);
  }
});

test('floor-length styles draft the block at the floor length', () => {
  assert.equal(styleMeasures(styleById('skirt-ball'), M).skirtLength, FLOOR_DEFAULT);
  assert.equal(styleMeasures(styleById('skirt-ball'), { ...M, floorLength: 42 }).skirtLength, 42);
  assert.equal(styleMeasures(styleById('skirt-trumpet'), M), M);
  const c = draftStyle('skirt-ball', { ...M, floorLength: 42 });
  assert.ok(near(Math.max(...c.pieces[0].pts.map((q) => q.y)) - Math.min(...c.pieces[0].pts.map((q) => q.y)), 42 + 0.25, 0.6), 'the pieces are floor length');
});

test('notes: ball skirt gores (gore width at the hem from the 1st hip level, 3 4/8 below the waist)', () => {
  const r = d2('skirt-ball', { ...M, ballGore: 10 }), hemY = -FLOOR_DEFAULT;
  const cf = r.pieces.find((p) => p.name === 'CF');
  const fold = Math.max(...cf.pts.map((q) => q.x));
  const g = cf.pts.find((q) => near(q.y, -3.5) && q.x < fold - 0.1), corner = cf.pts.reduce((a, q) => (q.x < a.x ? q : a));
  assert.ok(g, 'the gore starts at the 1st hip level on the panel seam');
  const u = P((corner.x - g.x) / O.dist(g, corner), (corner.y - g.y) / O.dist(g, corner)), end = P(corner.x + u.x * 0.5, corner.y + u.y * 0.5);
  const seamHem = Math.min(...draftSkirtStyle('skirt-panel', { ...M, skirtLength: FLOOR_DEFAULT }).pieces.find((p) => p.name === 'CF').pts.map((q) => q.x));
  assert.ok(near(end.y, hemY, 1e-6) && near(seamHem - end.x, 10, 1e-6), `the gore line reaches 10" out at the hem; the corner is 4/8 up it (${(seamHem - end.x).toFixed(3)})`);
  assert.ok(cf.pts.every((q) => q.y >= hemY - 1), 'the hem is curved, not lower than the floor');
  assert.equal(r.allowances, ALLOWANCES_2.ball);
  assert.ok(['CB', 'SB', 'SF'].every((n) => { const p = r.pieces.find((x) => x.name === n); const xs = p.pts.filter((q) => q.y < hemY + 2).map((q) => q.x); return Math.max(...xs) - Math.min(...xs) > 20; }), 'gores on both sides of SF, SB and CB');
});

test('notes: serpentina (6" gore from the 16" level) and trumpet (1" spread at the 16" gore line)', () => {
  const s = d2('skirt-serpentina');
  assert.ok(s.pieces.every((p) => p.pts.some((q) => near(q.y, -16))), 'gores start at 16"');
  const t = d2('skirt-trumpet'), cf = t.pieces.find((p) => p.name === 'CF');
  const right = cf.pts.filter((q) => q.x > Math.max(...cf.pts.map((z) => z.x)) - 1.2 && q.y < -14 && q.y > -18);
  assert.ok(right.some((a) => right.some((b) => near(O.dist(a, b), 1, 1e-6))), 'the CF gore line opens 1"');
  assert.equal(cf.cut, 'Cut 2'); assert.ok(cf.kinds.includes('front'), 'CF has a front seam (4/8)');
  assert.equal(t.allowances.front, 4 / 8);
});

test('notes: mermaid (16" line opened 1" at CF and CB; strips fanned) and culottes (riser + 1, + 6/8; ¼ Hip / 3, / 2)', () => {
  const mm = d2('skirt-mermaid');
  assert.deepEqual(mm.pieces.map((p) => p.name), ['Skirt back', 'Skirt front']);
  const hemW = (p) => { const xs = p.pts.filter((q) => q.y < -30).map((q) => q.x); return Math.max(...xs) - Math.min(...xs); };
  assert.ok(mm.pieces.every((p) => hemW(p) > 12), 'the hem fans out');
  assert.ok(mm.pieces[1].kinds.includes('front') && mm.pieces[0].kinds.includes('cb'));
  const cu = d2('skirt-culottes', { ...M, riser: 10 }), q = M.hip / 4; // ¼ Hip
  const [bk, fr] = cu.pieces;
  const fCentre = fr.pts.find((z) => near(z.y, -8.5)).x, bCentre = bk.pts.find((z) => near(z.y, -10.75 + 2.5)).x; // the crotch curve starts on the centre line
  assert.ok(fr.pts.some((z) => near(z.y, -11) && near(z.x, fCentre + q / 3, 1e-6)), 'front: A = riser + 1; extension ¼ Hip / 3');
  assert.ok(bk.pts.some((z) => near(z.y, -10.75) && near(z.x, bCentre - q / 2, 1e-6)), 'back: B = riser + 6/8; extension ¼ Hip / 2');
  assert.ok(fr.kinds.includes('inseam') && fr.kinds.includes('crotch'));
  assert.equal(cu.allowances.inseam, 6 / 8); assert.equal(cu.allowances.crotch, 6 / 8);
  assert.match(d2('skirt-culottes').steps.find((x) => x.n === 'U1').text, /11 4\/8/, 'the default riser (10 4/8) + 1');
  assert.ok(d2('skirt-ball').pieces.every((p) => p.notches.some((q) => near(q.y, -3.5))), 'the gore points are notched');
});

test('notes: circle skirts (radius = 2W/π, W/π, W/2π, W/4π; waist curve = waist, ½, ¼, ⅛)', () => {
  const r = { quarter: 2 * M.waist / Math.PI, half: M.waist / Math.PI, full: M.waist / (2 * Math.PI), double: M.waist / (4 * Math.PI) };
  for (const [k, c] of Object.entries(CIRCLES)) {
    const d = d2(`skirt-circle-${k}`), pc = d.pieces[0];
    const waist = pc.pts.filter((_, i) => pc.kinds[i] === 'waist' || pc.kinds[(i - 1 + pc.pts.length) % pc.pts.length] === 'waist');
    assert.ok(near(O.polyLen(waist), M.waist * c.arc, 0.01), `${k}: waist curve ${O.polyLen(waist).toFixed(3)}`);
    assert.ok(pc.pts.some((q) => near(Math.hypot(q.x, q.y), r[k], 1e-9)), `${k}: radius`);
    assert.ok(pc.pts.some((q) => near(Math.hypot(q.x, q.y), r[k] + M.skirtLength, 1e-9)), `${k}: hem at the skirt length`);
  }
  assert.match(d2('skirt-circle-full').steps.find((x) => x.n === 'K4').text, /5 to 6 yards/);
  assert.ok(d2('skirt-circle-quarter').pieces[0].kinds.includes('cb'), 'the ¼ circle is one piece with a CB seam');
});

test('pleats (fabric = waist × 2 half, × 3 full; folds and notches) and the variations', () => {
  for (const [k, mult] of [['half-knife', 2], ['full-knife', 3], ['half-box', 2], ['full-box', 3]]) {
    const pc = d2(`skirt-pleat-${k}`).pieces[0];
    assert.ok(near(Math.max(...pc.pts.map((q) => q.x)), M.waist * mult), k);
    assert.equal(pc.lines.length * 2, pc.notches.length);
    assert.equal(pc.lines.length, 2 * Math.round(M.waist / 1.5) - (k.endsWith('knife') ? 1 : 0), 'two lines a pleat: knife fold and placement (none on the seam); box both folds');
    assert.ok(pc.lines.every(([a]) => a.x < M.waist * mult - 1e-6), 'no fold line on the seam');
  }
  const c = draftStyle('skirt-pleat-half-knife', M);
  assert.match(toDXF(c), /\n8\n8\n/, 'fold lines on AAMA layer 8');
  assert.ok(dxfPieces(c)[0].lines.length > 0);
  assert.equal(d2('skirt-var-bubble').pieces.length, 2);
  const [mb, mf] = d2('skirt-var-mullet').pieces, rr = M.waist / (2 * Math.PI), L = M.skirtLength;
  const radAt = (pc, edge) => Math.hypot(...[pc.pts.filter((q) => (edge === 'x' ? Math.abs(q.y) < 1e-9 : Math.abs(q.x) < 1e-9)).reduce((a, q) => (Math.hypot(q.x, q.y) > Math.hypot(a.x, a.y) ? q : a))].map((q) => [q.x, q.y]).flat());
  assert.ok(near(radAt(mb, 'x'), rr + L, 1e-6) && near(radAt(mb, 'y'), rr + 0.75 * L, 1e-6), 'back: full length at CB, ¾ at the side');
  assert.ok(near(radAt(mf, 'x'), rr + 0.75 * L, 1e-6) && near(radAt(mf, 'y'), rr + 0.5 * L, 1e-6), 'front: ¾ at the side (matching), half at CF');
  assert.ok(near(Math.max(...d2('skirt-var-handkerchief').pieces[0].pts.map((q) => q.x)), M.waist / (2 * Math.PI) + M.skirtLength), 'handkerchief: a square');
  assert.ok(d2('skirt-var-peplum', { ...M, peplumLength: 6 }).pieces[0].pts.some((q) => near(Math.hypot(q.x, q.y), M.waist / (2 * Math.PI) + 6, 1e-9)));
  for (const [id, n] of [['skirt-var-trumpet-knee', 2], ['skirt-var-mermaid-knee', 4]]) {
    const pcs = d2(id, { ...M, kneeRound: 15 }).pieces, fl = pcs.at(-1);
    assert.equal(fl.cut, `Cut ${n}`);
    const inner = fl.pts.filter((_, i) => fl.kinds[i] === 'waist' || fl.kinds[(i - 1 + fl.pts.length) % fl.pts.length] === 'waist');
    assert.ok(near(O.polyLen(inner) * n, 15, 0.01), `${id}: the flounce's inner curve, all pieces, is the knee round (${(O.polyLen(inner) * n).toFixed(3)})`);
    assert.deepEqual(pcs.slice(0, 2).map((p) => p.name), ['Skirt back to knee', 'Skirt front to knee']);
    assert.ok(near(Math.min(...pcs[0].pts.map((q) => q.y)), -22, 1e-6), 'the fitted skirt is cut at the knee');
  }
  assert.equal(d2('skirt-var-swirl').pieces[0].cut, 'Cut 8 on bias');
});

test('guards and notes: floor length not measured, knee too low', () => {
  assert.equal(d2('skirt-ball').steps[0].n, 'FL');
  assert.notEqual(d2('skirt-ball', { ...M, floorLength: 41 }).steps[0].n, 'FL');
  assert.throws(() => d2('skirt-var-mermaid-knee', { ...M, floorLength: 30, kneeLevel: 28 }), /at least 4/);
  const mb = d2('skirt-var-mullet').pieces[0];
  assert.ok(mb.kinds.includes('cb'), 'the mullet back quarter has its CB seam');
});

test('ops: pathBetween, smooth', () => {
  const sq = [P(0, 0), P(4, 0), P(4, -4), P(0, -4)];
  assert.equal(O.pathBetween(sq, P(0, 0), P(4, 0)).length, 4, 'the long way round');
  assert.throws(() => O.pathBetween(sq, P(9, 9), P(0, 0)), /not on the outline/);
  assert.equal(O.smooth([P(0, 0), P(1, 1)]).length, 2);
  assert.ok(O.smooth([P(0, 0), P(1, 1), P(2, 0)], 4).length === 9);

});
