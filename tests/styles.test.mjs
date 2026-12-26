// The style library: pattern operations, every skirt style from the class notes (checked against the notes' numbers),
// the registry, and that each style passes the geometry checks and exports. Size 8 sample measurements.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as O from '../js/styles/ops.js';
import { SKIRT_STYLES, draftSkirtStyle, blockPieces, oneDartFront, edgeKinds, allowanceOf, extractDarts, ALLOWANCES } from '../js/styles/skirts.js';
import { STYLES, FAMILIES, styleById, styleOr, styleFields, draftStyle as draftAsync, loadStyles } from '../js/styles/index.js';
import { layOut, draftStyle, STYLES as FULL } from '../js/styles/draft.js';
import { CATALOG } from '../js/styles/catalog.js';
import { checkPattern, cadPieces } from '../js/geometry.js';
import { toDXF, dxfPieces } from '../js/dxf.js';
import { buildOps, pieceOutlines } from '../js/draw.js';
import { DEFAULTS } from '../js/calc.js';

const M = { ...DEFAULTS };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const P = O.P;

test('ops: rotate, angles, spread, area, bounds, lengths, arcs', () => {
  const q = O.rotate(P(1, 0), P(0, 0), Math.PI / 2);
  assert.ok(near(q.x, 0) && near(q.y, 1));
  assert.ok(near(O.angleBetween(P(0, 0), P(1, 0), P(0, 1)), Math.PI / 2));
  assert.ok(near(O.angleBetween(P(0, 0), P(-1, 0.001), P(-1, -0.001)), 0.002, 1e-5), 'wraps across ±π');
  assert.ok(near(O.angleBetween(P(0, 0), P(-1, -0.001), P(-1, 0.001)), -0.002, 1e-5));
  assert.ok(near(O.spreadAngle(2, 1), Math.PI), 'clamped to a half turn');
  assert.ok(near(2 * 10 * Math.sin(O.spreadAngle(6, 10) / 2), 6), 'the opening at that distance');
  const sq = [P(0, 0), P(2, 0), P(2, 2), P(0, 2)];
  assert.equal(O.area(sq), 4);
  assert.deepEqual(O.bounds([sq]), { minX: 0, maxX: 2, minY: 0, maxY: 2 });
  assert.equal(O.polyLen([P(0, 0), P(3, 4), P(3, 5)]), 6);
  const a = O.arc(P(0, 0), 2, 0, Math.PI / 2, 4);
  assert.equal(a.length, 5); assert.ok(near(a[4].x, 0) && near(a[4].y, 2));
  assert.deepEqual(O.shift(sq, 1, 1)[0], P(1, 1));
  const mi = O.mirrorX(sq, 0);
  assert.ok(O.area(mi) > 0, 'a mirrored outline keeps its turning sense');
  assert.ok(near(O.dist(P(0, 0), P(3, 4)), 5));
});

test('ops: clip, split, dedupe, curve cut', () => {
  const sq = [P(0, 0), P(4, 0), P(4, 4), P(0, 4)];
  const [l, r] = O.splitAtX(sq, 1);
  assert.equal(O.area(l), 4); assert.equal(O.area(r), 12);
  assert.deepEqual(O.dedupe([P(0, 0), P(0, 0), P(1, 0), P(0, 0)]), [P(0, 0), P(1, 0)]);
  const f = (x) => 2 + 0 * x;
  const top = O.clip(sq, (q) => q.y >= f(q.x), O.atCurve(f));
  assert.ok(near(O.area(top), 8, 1e-6));
});

test('ops: pivot opens a slash; closeDart closes the dart and opens the hem by the same angle', () => {
  const rect = [P(0, 0), P(0, -10), P(4, -10), P(4, 0)]; // waist at y 0, hem at -10
  const opened = O.pivot(rect, P(2, 0), 'right', 0.1);
  assert.equal(opened.length, 6, 'the hem gains a point on each side of the slash');
  assert.ok(O.area(opened) < O.area(rect) - 0.5 || O.area(opened) > O.area(rect) + 0.5);
  const dart = { l: P(1.5, 0), apex: P(2, -4), r: P(2.5, 0) };
  const withDart = [P(0, 0), P(0, -10), P(4, -10), P(4, 0), dart.r, dart.apex, dart.l];
  const closed = O.closeDart(withDart, dart, 'right');
  assert.ok(!closed.some((q) => near(q.y, -4) && near(q.x, 2)), 'the apex is gone');
  const hem = closed.filter((q) => q.y < -9);
  const gap = Math.max(...hem.map((q) => q.x)) - 4;
  assert.ok(gap > 0.5, 'the side swings out at the hem');
  assert.deepEqual(O.closeDart(rect, { l: P(9, 9), apex: P(8, 8), r: P(7, 9) }, 'left').length, rect.length, 'a dart not in the outline: nothing to remove');
});

test('ops: hem run and trueHem', () => {
  const poly = [P(0, 0), P(0, -10), P(2, -10.4), P(4, -10), P(4, 0)];
  const idx = O.hemIndexes(poly, -9);
  assert.deepEqual(idx, [1, 2, 3]);
  const t = O.trueHem(poly, idx, 4);
  assert.ok(t.length > poly.length);
  assert.equal(O.trueHem(poly, [1, 2], 4), poly, 'two points: nothing to true');
});

test('every skirt style drafts, passes the geometry checks with and without allowances, and exports', () => {
  for (const s of SKIRT_STYLES) {
    for (const seam of [0, 0.5]) {
      const c = draftStyle(s.id, M, { seam });
      const failed = checkPattern(c).filter((x) => !x.ok);
      assert.deepEqual(failed, [], `${s.id} seam ${seam}: ${failed.map((x) => x.label).join('; ')}`);
      assert.equal(dxfPieces(c).length, c.pieces.length + 1, 'pieces and the waist band');
      assert.match(toDXF(c, { size: '8', style: s.name }), /Piece Name: /);
      assert.ok(buildOps(c, {}).some((o) => o.s === c.firstStyleStep), 'its pieces drawn from its first step');
      assert.equal(cadPieces(c).length, c.pieces.length + 1);
      assert.ok(c.steps.some((x) => x.style) && c.steps.at(-1).n === 'C', 'block steps, style steps, then cutting');
    }
  }
});

test('notes: remove the second front dart (FSS in 4/8, dart opening +1/8 a side, depth +1")', () => {
  const b = blockPieces(M);
  const { front, dart } = oneDartFront(b);
  assert.ok(near(dart.r.x - dart.l.x, 6 / 8 + 2 / 8), 'opening 1"');
  assert.ok(near(-dart.apex.y, 3.5 + 1), 'depth 4 4/8');
  const waistLeft = Math.min(...front.filter((q) => q.y > -0.5).map((q) => q.x));
  const fss0 = b.base.pts.FSSr.x - b.base.gap;
  assert.ok(near(waistLeft, fss0 + 0.5), 'FSS moved in 4/8');
  // the front waist without the dart is ¼ waist, as with two darts
  assert.ok(near((b.cfX - waistLeft) - (dart.r.x - dart.l.x), M.waist / 4), 'front waist = ¼ waist');
  const one = blockPieces(M, { pattern: 2 });
  assert.equal(oneDartFront(one).front, one.front, 'already one dart: unchanged');
});

test('notes: A-line series (semi closes the 2nd dart; medium spreads the back to 6"; full adds a 3" side flare)', () => {
  const back = (id) => draftSkirtStyle(id, M).pieces.find((p) => p.name === 'Skirt back');
  const hemW = (pc) => { const low = pc.pts.filter((q) => q.y < -M.skirtLength + 4); return Math.max(...low.map((q) => q.x)) - Math.min(...low.map((q) => q.x)); };
  const basic = blockPieces(M).base, block = basic.summary.qHip + 0.25;
  const semi = hemW(back('skirt-aline-semi')), med = hemW(back('skirt-aline-medium')), full = hemW(back('skirt-aline-full'));
  assert.ok(semi > block + 0.5 && med > semi && full > med, `${block} < ${semi} < ${med} < ${full}`);
  // medium: the back is spread by 6" on the dart line (hinged at the waist), after the dart is closed
  const mbk = draftSkirtStyle('skirt-aline-medium', M).pieces.find((p) => p.name === 'Skirt back').pts, db = blockPieces(M).darts.back;
  const hem = P(db.apex.x, -M.skirtLength), closed = O.rotate(hem, db.apex, O.angleBetween(db.apex, db.r, db.l));
  const hinge = P(db.apex.x, db.l.y), spread = O.rotate(closed, hinge, O.spreadAngle(6, M.skirtLength + db.l.y));
  assert.ok(mbk.some((q) => O.dist(q, spread) < 1e-6), 'the hem point turned by the dart and then by the spread');
  assert.ok(near(O.dist(hem, O.rotate(hem, hinge, O.spreadAngle(6, M.skirtLength + db.l.y))), 6, 1e-9), 'that turn opens the slash 6" at the hem');
  assert.ok(full > med + 2, `the side flare widens the hem (${(full - med).toFixed(2)})`);
  const fb = back('skirt-aline-full'), mb = back('skirt-aline-medium');
  const corner = (pc) => pc.pts.filter((q) => q.y < -M.skirtLength + 4).reduce((a, q) => (q.x > a.x ? q : a));
  assert.ok(fb.pts.some((q) => near(q.y, -3.5, 1e-6)), 'the flare meets the side seam at Hip1 (3 4/8)');
  assert.ok(near(O.dist(corner(fb), corner(mb)), 3, 0.35), `the hem corner moves about 3" (${O.dist(corner(fb), corner(mb)).toFixed(2)}, the hem trued after)`);
  const semiFront = draftSkirtStyle('skirt-aline-semi', M).pieces.find((p) => p.name === 'Skirt front');
  assert.equal(semiFront.darts.length, 1, 'semi: the 1st front dart stays');
  assert.equal(draftSkirtStyle('skirt-aline-medium', M).pieces.find((p) => p.name === 'Skirt front').darts.length, 0, 'medium: both front darts closed');
});

test('notes: pencil (side 6/8 in at the hem from 2" below the hip; CB 4/8 in from 4" below)', () => {
  const r = draftSkirtStyle('skirt-pencil', M), b = blockPieces(M);
  const back = r.pieces.find((p) => p.name === 'Skirt back'), front = r.pieces.find((p) => p.name === 'Skirt front');
  const hem = -M.skirtLength;
  const side0 = Math.max(...b.back.map((q) => q.x)), cb0 = Math.min(...b.back.map((q) => q.x));
  assert.ok(back.pts.some((q) => near(q.x, side0 - 6 / 8) && near(q.y, hem)), 'back side seam 6/8 in at the hem');
  assert.ok(back.pts.some((q) => near(q.x, side0) && near(q.y, b.hipY - 2)), 'the 2" mark below the hip');
  assert.ok(back.pts.some((q) => near(q.x, cb0 + 4 / 8) && near(q.y, hem)), 'CB 4/8 in at the hem');
  const sideF = Math.min(...b.front.map((q) => q.x));
  assert.ok(front.pts.some((q) => near(q.x, sideF + 6 / 8) && near(q.y, hem)), 'front side seam 6/8 in');
  assert.equal(r.allowances.hem, 10 / 8, 'hem 1 2/8');
});

test('notes: yoke (3 4/8 below the waist, darts closed in the yoke) and its allowances', () => {
  const r = draftSkirtStyle('skirt-yoke', M);
  assert.deepEqual(r.pieces.map((p) => p.name), ['Back yoke', 'Front yoke', 'Skirt back', 'Skirt front']);
  const fy = r.pieces[1];
  assert.ok(near(Math.min(...fy.pts.map((q) => q.y)), -3.5, 0.35), 'the yoke is 3 4/8 deep');
  assert.equal(fy.darts.length, 0, 'front darts closed in the yoke');
  assert.ok(r.pieces.every((p) => p.darts.length === 0), 'no dart left in any piece: closed permanently');
  assert.ok(r.pieces[0].kinds.includes('yoke') && r.pieces[2].kinds.includes('yoke'), 'yoke seams');
  assert.equal(r.allowances.yoke, 4 / 8);
});

test('notes: panel (CF, SF, SB, CB on the dart lines), godet (¼ circle, skirt length − notch), wrap (A and B)', () => {
  const pn = draftSkirtStyle('skirt-panel', M);
  assert.deepEqual(pn.pieces.map((p) => p.name), ['CB', 'SB', 'SF', 'CF']);
  assert.ok(pn.pieces.every((p) => p.kinds.includes('panel')), 'each piece has a panel seam');
  assert.equal(pn.pieces[3].cut, 'Cut 1 on fold');
  assert.ok(pn.pieces.every((p) => p.notches.length === 1 && near(p.notches[0].y, pn.pieces[0].notches[0].y) === (p.color === pn.pieces[0].color)), 'a panel notch at each dart tip');
  const g = draftSkirtStyle('skirt-godet', M), gp = g.pieces.at(-1);
  const r = Math.max(...gp.pts.map((q) => q.x)) - Math.min(...gp.pts.map((q) => q.x));
  assert.ok(near(r, M.skirtLength - 8.5, 1e-6), 'radius = skirt length − 8 4/8');
  assert.equal(g.godetStart, 8.5);
  const gn = g.pieces.slice(0, 4).map((p) => p.notches.filter((q) => near(q.y, -8.5)).length);
  assert.deepEqual(gn, [1, 2, 2, 1], 'a godet notch on each panel seam and side seam: 3 seams a half, 6 godets');
  assert.equal(gp.cut, 'Cut 6');
  assert.equal(draftSkirtStyle('skirt-godet', { ...M, godetStart: 10 }).godetStart, 10, 'the godet notch is the user\'s');
  assert.throws(() => draftSkirtStyle('skirt-godet', { ...M, godetStart: 40 }), /above the hem/);
  const w = draftSkirtStyle('skirt-wrap', M);
  assert.deepEqual(w.pieces.map((p) => p.name), ['Skirt back', 'Wrap A', 'Wrap B']);
  assert.ok(near(w.pieces[1].area, w.pieces[2].area, 1e-6), 'A and B mirror each other');
  assert.ok(w.pieces[1].area > blockPieces(M).front.length, 'wider than half a front');
  assert.ok(w.pieces[1].kinds.includes('front') && !w.pieces[1].kinds.includes('panel'), 'the open front edge is the front seam');
  assert.equal(w.allowances.front, 4 / 8);
});

test('edge kinds, allowances and dart extraction', () => {
  const poly = [P(0, 0), P(0, -10), P(5, -10), P(5, 0)];
  assert.deepEqual(edgeKinds(poly, { foldX: 0, hemY: -10 }), ['fold', 'hem', 'side', 'waist']);
  assert.deepEqual(edgeKinds(poly, { cbX: 0, hemY: -10, panels: [5] }), ['cb', 'hem', 'panel', 'waist']);
  assert.deepEqual(allowanceOf(['fold', 'hem', 'side', 'odd'], ALLOWANCES.basic), [0, 4 / 8, 4 / 8, 4 / 8]);
  const { pts, darts } = extractDarts([P(0, 0), P(0, -10), P(5, -10), P(5, 0), P(3, 0), P(2.5, -3), P(2, 0)]);
  assert.equal(darts.length, 1); assert.equal(pts.length, 6);
  assert.throws(() => draftSkirtStyle('nope', M), /Unknown skirt style/);
});

test('registry: families, lookups, fields, layout, blocks are not drafted as styles', () => {
  assert.deepEqual(FAMILIES.map(([k]) => k), ['bodice', 'skirt', 'blazer', 'sleeve', 'collar', 'pants', 'bustier', 'stretch', 'kids', 'neckline']);
  assert.ok(STYLES.length >= 11);
  assert.equal(styleById('skirt-panel').family, 'skirt');
  assert.equal(styleById('nope'), null);
  assert.equal(styleOr('nope', 'skirt').id, 'skirt-basic');
  assert.equal(styleOr('nope', 'bodice').id, 'bodice-basic');
  assert.deepEqual(styleFields('skirt-panel'), []);
  assert.deepEqual(styleFields('skirt-godet'), [['godetStart', 'Godet notch below waist', 8.5]]);
  assert.deepEqual(styleFields('nope'), []);
  const laid = layOut([{ pts: [P(5, 5), P(7, 5), P(7, 9)] }, { pts: [P(0, 0), P(1, 0), P(1, 1)], darts: [{ l: P(0, 0), apex: P(0.5, -1), r: P(1, 0) }] }], -10);
  assert.deepEqual(laid[0].pts[0], P(0, -14)); assert.equal(laid[1].pts[0].x, 4);
  assert.equal(laid[1].darts[0].apex.y, -12);
  assert.throws(() => draftStyle('skirt-basic', M), /Not a style/);
  assert.throws(() => draftStyle('nope', M), /Not a style/);
  const c = draftStyle('skirt-panel', M, { seam: 0.5 });
  const outl = pieceOutlines(c);
  assert.equal(outl.length, 5);
  assert.equal(outl[3].sa[outl[3].kinds.indexOf('fold')], 0, 'no allowance on the fold');
  assert.equal(dxfPieces(c)[3].qty, 1); assert.equal(dxfPieces(c)[0].qty, 2);
  assert.ok(dxfPieces(c)[3].fold, 'the fold line is marked');
  assert.match(toDXF(c), /\n8\n4\n/, 'notches on AAMA layer 4');
  assert.ok(buildOps(c, {}).some((o) => o.cut && o.d.length === 2 && Math.abs(o.d[1].L.x - o.d[0].M.x - 0.6) < 1e-9), 'notches drawn');
});

test('profiles: the style and its own measures are kept, and travel in share links', async () => {
  const { sanitize, encodeShare, decodeShare, cleanStyle, STYLE_KEYS } = await import('../js/profiles.js');
  assert.ok(STYLE_KEYS.includes('godetStart') && STYLE_KEYS.includes('ballGore') && STYLE_KEYS.includes('kneeRound'));
  assert.equal(cleanStyle('skirt-panel'), 'skirt-panel'); assert.equal(cleanStyle('<x>'), ''); assert.equal(cleanStyle(5), '');
  const d = sanitize({ v: 2, current: 'a', profiles: [{ id: 'a', name: 'A', m: { ...M, godetStart: 10, junk: 3 }, style: 'skirt-godet', garment: 'skirt' }] });
  const p = d.profiles[0];
  assert.equal(p.style, 'skirt-godet'); assert.equal(p.m.godetStart, 10); assert.equal(p.m.junk, undefined);
  const q = encodeShare(p);
  assert.match(q, /s=skirt-godet/); assert.match(q, /godetStart=10/);
  const back = decodeShare(`?${q}`).profile;
  assert.equal(back.style, 'skirt-godet'); assert.equal(back.m.godetStart, 10);
  const plain = decodeShare(`?${encodeShare({ ...p, style: '', m: { ...M } })}`).profile;
  assert.equal(plain.style, ''); assert.equal(plain.m.godetStart, undefined);
});

test('the picker list (catalog.js) is every style of the drafting code, without the code', () => {
  const plain = (s) => Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v !== 'function'));
  assert.deepEqual(CATALOG.map(plain), FULL.map(plain));
  assert.ok(CATALOG.every((s) => Object.values(s).every((v) => typeof v !== 'function')));
  assert.equal(STYLES, CATALOG);
});

test('the drafting code loads on first use: draftStyle waits for it; a failed load is tried again', async () => {
  const c = await draftAsync('skirt-aline-semi', { ...DEFAULTS }, {});
  assert.equal(c.style, 'skirt-aline-semi');
  await assert.rejects(draftAsync('skirt-basic', { ...DEFAULTS }), /Not a style/);
  assert.equal(await loadStyles(), await loadStyles()); // loaded once
});

test('a failed load of the drafting code (offline, never stored) is not kept: the next call loads again', async () => {
  const fresh = await import('../js/styles/index.js?retry');
  let n = 0;
  await assert.rejects(fresh.loadStyles(() => { n++; return Promise.reject(new Error('offline')); }), /offline/);
  await fresh.loadStyles(() => { n++; return Promise.resolve({ draftStyle: () => 'ok' }); });
  assert.equal(n, 2);
  assert.equal(await fresh.draftStyle('x', {}), 'ok');
});
