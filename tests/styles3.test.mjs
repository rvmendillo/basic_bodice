// Story 8.3: bodice styles 2–5, the blazer block and three-panel blazer, sleeves and collars. Checked against the
// notes' worked numbers at the Size 8 sample and drafted at small and large sizes.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as O from '../js/styles/ops.js';
import { STYLES, FAMILIES, garmentOf, styleFields } from '../js/styles/index.js';
import { draftStyle, STYLES as FULL } from '../js/styles/draft.js';
import { computeBlazer, BLAZER_LENGTH, BLAZER_ALLOWANCES, backNeckOf, _test as BT } from '../js/styles/blazer.js';
import { shoulderDart, BODICE_ALLOWANCES } from '../js/styles/bodice.js';
import { armholeOf, sleeveBlock, _test as ST } from '../js/styles/sleeves.js';
import { collarRaise, adjustedNeck, STAND, FALL, _circles } from '../js/styles/collars.js';
import { checkPattern, cadPieces, styleNames } from '../js/geometry.js';
import { toDXF, dxfPieces } from '../js/dxf.js';
import { buildOps, pieceOutlines } from '../js/draw.js';
import { DEFAULTS, compute } from '../js/calc.js';
import { STYLE_KEYS } from '../js/profiles.js';

const M = { ...DEFAULTS }, P = O.P;
const near = (a, b, e = 1 / 16) => Math.abs(a - b) <= e;
const SMALL = { ...M, bust: 30, waist: 23, hip: 32, frontWaistLength: 12, backWaistLength: 13.5, neckline: 13.5, bustPoint: 8.5, bustDistance: 6.5, shoulderLength: 4.25, frontChest: 11.5, backChest: 12.5, waistHipLevel: 7.5 };
const BIG = { ...M, bust: 48, waist: 42, hip: 52, frontWaistLength: 15.5, backWaistLength: 16, neckline: 18, bustPoint: 11.5, bustDistance: 9, shoulderLength: 5.25, frontChest: 16, backChest: 17, waistHipLevel: 9, blazerLength: 30 };
const NEW = STYLES.filter((s) => ['bodice', 'blazer', 'sleeve', 'collar'].includes(s.family) && !s.block && s.fromNotes !== false); // the 1.29 styles (the variations: tests/variations.test.mjs)

test('every new style drafts at Size 8 and at small and large sizes, passes every geometry check with and without allowances, and exports', () => {
  assert.equal(NEW.length, 17);
  for (const m of [M, SMALL, BIG]) {
    for (const s of NEW) {
      for (const seam of [0, 0.5]) {
        const c = draftStyle(s.id, m, { seam });
        const failed = checkPattern(c).filter((x) => !x.ok);
        assert.deepEqual(failed, [], `${s.id} seam ${seam}: ${failed.map((x) => `${x.label} ${x.detail}`).join('; ')}`);
        assert.equal(pieceOutlines(c).length, c.pieces.length, 'no waist band outside the skirts');
        assert.deepEqual(styleNames(c), c.pieces.map((p) => p.name));
        assert.equal(cadPieces(c).length, c.pieces.length);
        assert.equal(dxfPieces(c).length, c.pieces.length);
        assert.match(toDXF(c, { size: '8', style: s.name }), /Piece Name: /);
        assert.ok(buildOps(c, { lengths: true }).length > 10);
        assert.ok(c.steps.findIndex((x) => x.n === c.firstStyleStep) > 0 && c.steps.at(-1).n === 'C', `${s.id}: the block's steps, the style's, then cutting`);
        for (const st of c.steps) assert.ok(Array.isArray(buildOps(c, { upto: st.n })), `${s.id} step ${st.n}`);
      }
    }
  }
});

test('the picker families and the style fields', () => {
  assert.deepEqual(FAMILIES.map(([, n]) => n), ['Bodice', 'Skirt', 'Blazer', 'Sleeve', 'Collar', 'Pants', 'Bustier', 'Stretch', 'Kids', 'Neckline']);
  assert.equal(garmentOf('skirt'), 'skirt');
  for (const f of ['bodice', 'blazer', 'sleeve', 'collar', 'bustier', 'stretch', 'kids', 'neckline']) assert.equal(garmentOf(f), 'bodice');
  assert.equal(garmentOf('pants'), 'skirt');
  for (const s of STYLES) for (const [k] of styleFields(s.id)) assert.ok(STYLE_KEYS.includes(k), `${k} is kept with the profile`);
  for (const s of NEW) for (const [k] of styleFields(s.id)) assert.ok(STYLE_KEYS.includes(k), `${k} is kept with the profile`);
  assert.deepEqual(styleFields('blazer-basic'), [['blazerLength', 'Blazer length (side of neck to knuckle)', BLAZER_LENGTH]]);
});

test('notes: blazer block, Size 8 (FNW 3, FNH 2 5/8, FSL 1 1/8, BNW 3 2/8, BNH 1 5/8, BSL 4, USL 7, BSS 8 6/8, FSS 9)', () => {
  const b = computeBlazer(M), s = b.summary, t = b.table;
  const want = { fnw: 3, fnh: 2.625, fsl: 1.125, bnw: 3.25, bnh: 1.625, bsl: 4, usl: 7, bssDist: 8.75, fssDist: 9 };
  for (const [k, v] of Object.entries(want)) assert.equal(s[k], v, k);
  assert.deepEqual([t.bust.F, t.bust.B, t.waist.F, t.waist.B, t.hip.F, t.hip.B], [9.875, 9.375, 8, 7.5, 9.875, 10.375]);
  assert.equal(t.ease, 3);
  assert.equal(b.pts.BSS.x - b.pts.NCB.x, 8.75, 'BSS from NCB');
  assert.equal(b.pts.CFW.x - b.pts.FSS.x, 9, 'FSS from CF');
  assert.equal(b.darts.back.r.x - b.darts.back.l.x, 1.25, 'back dart opening 1 2/8');
  assert.equal(b.darts.front1.r.x - b.darts.front1.l.x, 1, 'front dart opening 1');
  assert.ok(near(b.pts.CFW.x - b.darts.front1.x, 3.75, 1e-9), 'front dart: ½ (bust distance + 4/8) from CF');
  assert.ok(near(b.pts.BP.y, b.summary.bustY, 1e-9) && near(b.darts.front1.apex.y, b.summary.bustY - 1, 1e-9), 'front dart 1" below the bust point');
  assert.equal(s.hemY, b.pts.FNH.y - BLAZER_LENGTH);
  const short = computeBlazer({ ...M, blazerLength: 10 });
  assert.equal(short.summary.hemY, -M.waistHipLevel, 'a blazer length shorter than the block hems at the hip line');
  assert.match(short.steps.find((x) => x.n === 'C').lines[0].extra, /the hem is at the hip line/);
  assert.equal(computeBlazer(M, { den: 16, seam: 0.5 }).seam, 0.5);
  assert.ok(near(backNeckOf(b), 3.9, 0.4), 'the back neckline, measured');
});

test('notes: blazer errors are worded like the blocks\'', () => {
  assert.throws(() => computeBlazer({ ...M, bust: -1 }), /Bust must be a positive number/);
  assert.throws(() => computeBlazer({ ...M, shoulderLength: 1 }), /Front shoulder: Shoulder Length \+ 2\/8/);
  assert.throws(() => computeBlazer({ ...M, shoulderLength: 1.4 }), /Back shoulder/);
  assert.throws(() => BT.armholeAtX([P(0, 0), P(1, 1)], 5, 10), /does not reach the armhole/);
  assert.throws(() => BT.armholeAtY([P(0, 0), P(1, 1)], 5, 0), /back panel seam does not reach the armhole/);
});

test('notes: three-panel blazer (A 2" above the bust line; B 6/8 and D 4/8 from BSG; F 1 4/8, H 2/8 from FSG)', () => {
  const c = draftStyle('blazer-three-panel', M), b = computeBlazer(M), BSG = b.pts.BC.x, FSG = b.pts.FC.x;
  assert.deepEqual(c.pieces.map((p) => p.name), ['Back', 'Side back', 'Side front', 'Front']);
  assert.ok(c.pieces.every((p) => p.kinds.includes('panel')));
  const raw = (id) => FULL.find((s) => s.id === id).make(b, M);
  const [bk, sb, sf, fr] = raw('blazer-three-panel').pieces;
  assert.ok(near(bk.notches[0].x, BSG - 6 / 8, 1e-9) && near(sb.notches[0].x, BSG + 4 / 8, 1e-9));
  assert.ok(near(sf.notches[0].x, FSG - 12 / 8, 1e-9) && near(fr.notches[0].x, FSG - 2 / 8, 1e-9));
  assert.equal(c.allowances, BLAZER_ALLOWANCES);
  assert.equal(BLAZER_ALLOWANCES.armhole, 3 / 8); assert.equal(BLAZER_ALLOWANCES.cb, 6 / 8); assert.equal(BLAZER_ALLOWANCES.hem, 10 / 8);
  const blk = raw('blazer-basic');
  assert.equal(blk.pieces[1].lines.length, 2, 'the CF facing line');
});

test('notes: style 2 shoulder dart opening = (35 4/8 ÷ 2) ÷ 9, 1" tip, armhole re-curved', () => {
  const c = compute(M, { pattern: 2 }), s = shoulderDart(c, M);
  assert.equal(s.w, Math.round(35.5 / 2 / 9 * 8) / 8);
  assert.ok(near(O.dist(s.M, s.M2), s.w, 0.01), 'the opening at the shoulder');
  assert.ok(near(O.dist(s.T, s.BP), 1, 1e-9), 'the tip 1" up from the bust point');
  assert.ok(near(O.dist(c.pts.FNH, s.M), M.shoulderLength / 2, 1e-9), 'the dart at halfway of the shoulder');
  const st3 = draftStyle('bodice-side-dart', M);
  assert.ok(st3.steps.some((x) => /1 2\/8 along USL/.test(x.text)));
  const p4 = draftStyle('bodice-princess-shoulder', M), p5 = draftStyle('bodice-princess-armhole', M);
  for (const c2 of [p4, p5]) {
    assert.deepEqual(c2.pieces.map((p) => p.name), ['CB', 'SB', 'SF', 'CF']);
    assert.equal(c2.allowances, BODICE_ALLOWANCES);
    assert.ok(c2.pieces.every((p) => p.kinds.includes('panel')) && c2.pieces[3].kinds.includes('fold'));
  }
  assert.deepEqual(Object.values(BODICE_ALLOWANCES), [2 / 8, 4 / 8, 4 / 8, 4 / 8, 4 / 8, 6 / 8, 10 / 8]);
});

test('notes: the sleeve measures the drafted armhole (width ¾ or 7/10, AAHD 5/6 of the depth, crowns 2/3 and ½ AAHD)', () => {
  const c = compute(M, { pattern: 2 }), a = armholeOf(c);
  assert.ok(near(a.fA + a.fB, cadPieces(c)[1].lengths[3], 1e-6) && near(a.bA + a.bB, cadPieces(c)[0].lengths[3], 1e-6), 'the sum of the drafted armhole curves');
  assert.ok(near(a.depth, (c.pts.FSP.y + c.pts.BSP.y) / 2 - (c.stages.frontUSL.top.y + c.pts.backUSLTop.y) / 2, 1e-9));
  const loose = sleeveBlock(a, M, 'loose'), fit = sleeveBlock(a, M, 'fitted');
  assert.ok(near(loose.W, 0.75 * a.total, 1e-9) && near(fit.W, 0.7 * a.total, 1e-9));
  assert.ok(near(loose.A, 5 / 6 * a.depth, 1e-9));
  assert.ok(near(loose.E.y, -loose.A + 2 / 3 * loose.A, 1e-9) && near(loose.B.y, -loose.A / 2, 1e-9), 'elbow crown 2/3 AAHD, armbend ½ AAHD');
  assert.equal(loose.notches.length, 3);
  const bz = armholeOf(computeBlazer(M));
  assert.ok(bz.total > a.total, 'the blazer sleeve measures the bigger blazer armhole');
  const t = draftStyle('sleeve-tailored', M);
  assert.deepEqual(t.pieces.map((p) => p.name), ['Top sleeve', 'Under sleeve']);
});

test('notes: sleeve errors (length below AAHD, cuff wider than the width) show like the blocks\'', () => {
  assert.throws(() => draftStyle('sleeve-basic', { ...M, sleeveLength: 3 }), /Sleeve Length \(3"\) must be longer than the armhole depth AAHD/);
  assert.throws(() => draftStyle('sleeve-basic', { ...M, cuff: 40 }), /Cuff \(40"\) must be narrower than the sleeve width/);
  assert.throws(() => draftStyle('sleeve-tailored', { ...M, sleeveLength: 11.5 }), /longer than the elbow level/);
  assert.throws(() => ST.spanX([P(0, 0), P(1, 0)], 5, 6), /too narrow/);
});

test('notes: collar raise ½ neck ÷ 15 (8 5/8 gives 5/8); stand 1 2/8, fall 1 4/8; neckline 4/8 lower at CF', () => {
  assert.equal(collarRaise(8 + 5 / 8), 5 / 8);
  assert.equal(STAND, 1.25); assert.equal(FALL, 1.5);
  const c = compute(M, { pattern: 2 }), n = adjustedNeck(c);
  assert.ok(near(n.half, n.front + n.back, 1e-9) && n.raise === collarRaise(n.half));
  const fr = n.pieces[1];
  assert.ok(fr.pts.some((q) => near(q.y, c.pts.FWL.y - 0.5, 1e-9) && near(q.x, c.pts.FWL.x, 1e-9)), 'CF neck 4/8 down');
  const st = draftStyle('collar-stand', M).pieces.at(-1);
  const ys = st.pts.filter((q) => q.x < 0.01 + Math.min(...st.pts.map((z) => z.x))).map((q) => q.y);
  assert.ok(near(Math.max(...ys) - Math.min(...ys), STAND, 1e-9), 'CB of the stand: 1 2/8 (2/8 down at top and bottom)');
  assert.ok(st.kinds.includes('fold'));
  for (const id of ['collar-fall', 'collar-trubenized', 'collar-sports', 'collar-shawl', 'collar-notch']) assert.ok(draftStyle(id, M).pieces.length >= 2);
  assert.throws(() => draftStyle('collar-notch', { ...M, buttonLevel: 1 }), /Top button \(1"\) must be between/);
  assert.equal(_circles(P(0, 0), 1, P(10, 0), 1), null);
  assert.ok(near(_circles(P(0, 0), 5, P(8, 0), 5).x, 4, 1e-9));
});

test('ops: tagged outlines, seams and lines', () => {
  const sq = O.runs([[[P(0, 0), P(4, 0)], 'hem'], [[P(4, 0), P(4, 4)], 'side'], [[P(4, 4), P(0, 4)], 'neck'], [[P(0, 4), P(0, 0)], 'cb']]);
  assert.deepEqual(sq.map((q) => q.k), ['hem', 'side', 'neck', 'cb']);
  assert.equal(O.withVertex(sq, P(0, 0)), sq, 'an existing vertex');
  assert.equal(O.withVertex(sq, P(2, 0)).length, 5);
  assert.throws(() => O.withVertex(sq, P(2, 2)), /not on the outline/);
  const left = O.sideOf(sq, P(2, 4), P(2, 0), P(0, 2), [P(2, 4), P(2, 2), P(2, 0)]);
  assert.deepEqual(O.untag(left).kinds, ['neck', 'cb', 'hem', 'panel', 'panel']);
  assert.equal(Math.abs(O.area(O.untag(left).pts)), 8);
  assert.equal(O.meet(P(0, 0), P(1, 0), P(0, 1), P(1, 1)), null);
  assert.deepEqual(O.meet(P(0, 0), P(2, 2), P(0, 2), P(2, 0)), P(1, 1));
  assert.equal(O.crossPolyline(P(0, 0), P(1, 0), [P(0, 1), P(1, 1)]), null);
  assert.equal(O.crossPolyline(P(0, 5), P(1, 5), [P(0, 0), P(1, 1)]), null);
  assert.deepEqual(O.crossPolyline(P(0, 0), P(2, 0), [P(1, -1), P(1, 1)]), P(1, 0));
  assert.deepEqual(O.pointAlong([P(0, 0), P(1, 0)], 5), P(1, 0));
  assert.deepEqual(O.toward(P(0, 0), P(0, 4), 1), P(0, 1));
  assert.deepEqual(O.squareOff(P(0, 0), P(2, 0), 1, (q) => q.y < 0), P(1, -1));
  assert.deepEqual(O.dedupeT([O.tag(P(0, 0), 'a'), O.tag(P(0, 0), 'b'), O.tag(P(1, 0), 'c')]).map((q) => q.k), ['b', 'c']);
  assert.deepEqual(O.turnT(O.tag(P(1, 0), 'x'), P(0, 0), Math.PI / 2).k, 'x');
});
