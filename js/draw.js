// Turns computed geometry into a list of drawing ops (inches, y-up),
// rendered to SVG (screen/PNG/SVG export) and to PDF (vector, true scale).
//
// Every op is tagged with the step that draws it (`s`) and, when a later step
// replaces it, the step that removes it (`u`). buildOps(c, {upto}) therefore
// shows the draft as it stands after any step, with that step highlighted.

import { fmt } from './calc.js';

export const COLORS = { BACK: '#0a84ff', FRONT: '#ff375f', GUIDE: '#8e8e93', HIGHLIGHT: '#ff9500', INK: '#3a3a3c', LENGTH: '#248a3d' };
const { BACK, FRONT, GUIDE, HIGHLIGHT, INK, LENGTH } = COLORS;
/** Font of every drawing; the app measures label widths in it on screen. */
export const FONT_STACK = "-apple-system, 'Helvetica Neue', Helvetica, Arial, sans-serif";

const unit = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; return { x: dx / l, y: dy / l }; };

/** Neckline from the neck-height point to the 3/8 marking, arriving square (horizontal) to CF/CB:
 *  a quarter-ellipse inside the box whose corner is the neckline-width point. Returns [c1, c2, to]. */
export function neckCurve(from, to, k = 0.552) {
  const corner = { x: from.x, y: to.y };
  return [
    { x: from.x + (corner.x - from.x) * k, y: from.y + (corner.y - from.y) * k },
    { x: to.x + (corner.x - to.x) * k, y: to.y + (corner.y - to.y) * k },
    to,
  ];
}

/** Reverse a cubic [c1, c2, end] that starts at `start`: the same curve from `end` back to `start`. */
function reverseCurve(start, seg) {
  return [seg[1], seg[0], start];
}

/** Waist-to-hip curve that arrives vertically at the hip. Returns [c1, c2, hipPt]. */
export function hipCurve(waistPt, hipPt, h = 0.45) {
  const L = waistPt.y - hipPt.y;
  return [
    { x: waistPt.x + (hipPt.x - waistPt.x) * 0.7, y: waistPt.y - L * 0.3 },
    { x: hipPt.x, y: hipPt.y + L * h },
    hipPt,
  ];
}

/**
 * Armhole (step 20): "Connect 3/8 marking at shoulder, chest (FC/BC), and 3/8 marking at USL by curve."
 * Path: shoulder point -> its 3/8 perpendicular marking (straight) -> curve through the chest point
 * and the 45° armhole mark -> the USL 3/8 marking -> straight back to the top of the USL. The curve leaves and arrives along
 * the 3/8 guides, so the armhole meets the shoulder and the side seam square.
 */
export function armholePath(tip, tipGuide, chest, mark, uslGuide, uslTop, k = 1 / 3) {
  const t0 = unit(tip, tipGuide);
  const tc = unit(tipGuide, mark);
  const tm = unit(chest, uslGuide);
  const t2 = unit(uslGuide, uslTop);
  const seg = (a, ta, b, tb) => {
    const h = Math.hypot(b.x - a.x, b.y - a.y) * k;
    return [{ x: a.x + ta.x * h, y: a.y + ta.y * h }, { x: b.x - tb.x * h, y: b.y - tb.y * h }, b];
  };
  return [{ M: tip }, { L: tipGuide }, { C: seg(tipGuide, t0, chest, tc) }, { C: seg(chest, tc, mark, tm) },
    { C: seg(mark, tm, uslGuide, t2) }, { L: uslTop }];
}

// Label placement: [text-anchor, dx, dy], offsets in em (multiples of the label text height).
// The "2" positions sit a little further out, for crowded points where every near side crosses a line.
const POS = {
  r: ['start', 0.45, -0.35], l: ['end', -0.45, -0.35],
  a: ['middle', 0, 0.55], b: ['middle', 0, -1.3],
  ar: ['start', 0.3, 0.45], al: ['end', -0.3, 0.45],
  br: ['start', 0.3, -1.25], bl: ['end', -0.3, -1.25],
  r2: ['start', 0.95, -0.35], l2: ['end', -0.95, -0.35],
  a2: ['middle', 0, 1.0], b2: ['middle', 0, -1.75],
  ar2: ['start', 0.7, 0.8], al2: ['end', -0.7, 0.8],
  br2: ['start', 0.7, -1.6], bl2: ['end', -0.7, -1.6],
  r3: ['start', 1.6, -0.35], l3: ['end', -1.6, -0.35], // a third ring, for crowded corners (USL, bust, shoulder)
  a3: ['middle', 0, 1.6], b3: ['middle', 0, -2.4],
  ar3: ['start', 1.2, 1.3], al3: ['end', -1.2, 1.3],
  br3: ['start', 1.2, -2.2], bl3: ['end', -1.2, -2.2],
};

/**
 * @param c result of compute()
 * @param opts {
 *   labels: boolean (default true)
 *   upto: step key, or null for the finished pattern
 *   guides: construction guides and the labels that name them (default true); false = outline view
 *   all: every mark any step ever draws (including ones later steps replace), no highlight;
 *        used to lay labels out once so they stay put while stepping through the draft
 * }
 */
export function buildOps(c, opts = {}) {
  const { pts: p, darts, stages: st } = c;
  const order = c.steps.map((s) => s.n);
  const idx = (k) => order.indexOf(k);
  const stepping = !opts.all && opts.upto != null && idx(opts.upto) >= 0;
  const lim = stepping ? idx(opts.upto) : order.length - 1;
  const labels = opts.labels !== false;
  const guides = opts.guides !== false;
  const ops = [];

  const push = (op, s, u) => {
    if (!guides && (op.dash || GUIDE_LABELS.has(op.text))) return;
    const si = idx(s);
    if (si < 0) throw new Error(`unknown step ${s}`);
    const ui = opts.all || u == null || idx(u) < 0 ? Infinity : idx(u);
    if (si > lim || ui <= lim) return;
    op.s = s;
    if (stepping && si === lim) {
      op.hl = true;
      if (op.t === 'path') { op.stroke = HIGHLIGHT; op.width = Math.max(op.width, 1.1) * 1.8; }
      else op.color = HIGHLIGHT;
    }
    ops.push(op);
  };
  const path = (d, style, s, u) => push({ t: 'path', d, ...style }, s, u);
  const line = (a, b, style, s, u) => path([{ M: a }, { L: b }], style, s, u);
  const poly = (arr, style, s, u) => path([{ M: arr[0] }, ...arr.slice(1).map((q) => ({ L: q }))], style, s, u);
  const curve = (a, seg, style, s, u) => path([{ M: a }, { C: seg }], style, s, u);
  const dot = (pt, s, u, color = INK) => push({ t: 'dot', x: pt.x, y: pt.y, color }, s, u);
  const label = (pt, text, pos, s, u, color = INK, bold = false, fixed = false) => {
    if (!labels) return;
    const [anchor, dx, dy] = POS[pos];
    push({ t: 'text', x: pt.x, y: pt.y, pos, dx, dy, text, anchor, color, bold, fixed }, s, u);
  };
  const point = (pt, text, pos, s, u) => { dot(pt, s, u); label(pt, text, pos, s, u); };

  const guide = { stroke: GUIDE, width: 0.6, dash: true };
  const back = { stroke: BACK, width: 1.4 };
  const front = { stroke: FRONT, width: 1.4 };
  const backDart = { stroke: BACK, width: 1, dart: true };
  const frontDart = { stroke: FRONT, width: 1, dart: true };
  const R = c.removeSecondDart ? 'R' : null; // the step that replaces the two-dart front, if any
  const dartV = (d) => [d.l, d.apex, d.r];
  const cv = c.curves;
  // 45° armhole guide: corner square (chest vertical, USL level) and the diagonal to the mark
  const arm45 = (chest, corner, mark, uslGuide, s, u) => {
    poly([chest, corner, uslGuide], guide, s, u);
    line(corner, mark, guide, s, u);
    dot(mark, s, u);
  };

  if (c.garment === 'blazer') {
    blazerOps(c, { line, poly, path, dot, label, point, guide, back, front, backDart, frontDart });
    styleOps(c, { poly, label, back, front });
    if (opts.lengths) addLengths(ops, c);
    return ops;
  }
  if (c.garment === 'skirt') {
    skirtOps(c, { path, line, poly, curve, dot, label, point, guide, back, front, backDart, frontDart, dartV });
    if (c.pieces) styleOps(c, { poly, label, back, front });
    if (opts.lengths) addLengths(ops, c);
    return ops;
  }

  // 1. Waist-Hip square and hip marks
  poly([p.CBH, p.CFH, p.CFW, p.CBW, p.CBH], guide, '1');
  line(p.CBH, p.sideHip, back, '1');
  line(p.sideHipF, p.CFH, front, '1');
  line(p.CFH, p.CFW, front, '1');
  point(p.CBW, 'CB-Waist', 'l', '1'); point(p.CFW, 'CF-Waist', 'r', '1');
  point(p.CBH, 'CB-Hip', 'l', '1'); point(p.CFH, 'CF-Hip', 'r', '1');
  point(p.sideHip, 'Side Hip', 'b', '1');
  point(p.sideHipF, 'Side Hip', 'b', '1');
  // Below the waist, between the side seam and the dart nearest to it, so no dart line crosses them.
  const pieceY = Math.max(p.CBH.y + 1.6, -2);
  const backX = (darts.back.r.x + Math.min(p.BSS.x, p.BSSlow.x)) / 2;
  const frontX = (Math.max(p.FSS.x, p.FSSlow.x) + (darts.front2 ?? darts.front1).l.x) / 2;
  label({ x: backX, y: pieceY }, 'BACK', 'a', '1', null, BACK, true, true);
  label({ x: frontX, y: pieceY }, 'FRONT', 'a', '1', null, FRONT, true, true);

  // 2. New center back
  curve(p.NCB, hipCurve(p.NCB, p.CBH, cv.hip), back, '2');
  point(p.NCB, 'NCB', 'br', '2');

  // 3. Back side seam and back dart (first depth)
  line(p.NCB, p.BSS, back, '3');
  curve(p.BSS, hipCurve(p.BSS, p.sideHip, cv.hip), back, '3', '21');
  point(p.BSS, 'BSS', 'bl', '3');
  poly(dartV(st.backDart3), backDart, '3', '17');

  // 4. Front side seam and front darts (first depth)
  line(st.FSS0, p.CFW, front, '4', R);
  curve(st.FSS0, hipCurve(st.FSS0, p.sideHipF, cv.hip), front, '4', R || '21');
  point(st.FSS0, 'FSS', 'br', '4', R);
  poly(dartV(st.front1_4a), frontDart, '4a', '17');
  poly(dartV(st.front2_4b), frontDart, '4b', '17');

  // 5-9. Front waist length, front neckline, front shoulder
  line(p.CFW, p.FWL, front, '5');
  point(p.FWL, 'FWL', 'r', '5');
  line(p.FWL, p.FNW, guide, '6');
  point(p.FNW, 'FNW', 'br', '6');
  dot(p.frontNeckMark, '6');
  line(p.FNW, p.FNH, guide, '7');
  path([{ M: p.FWL }, { L: p.frontNeckMark }, { C: reverseCurve(p.FNH, neckCurve(p.FNH, p.frontNeckMark, cv.neck)) }], front, '7');
  point(p.FNH, 'FNH', 'a', '7');
  line(p.fslLeft, p.fslRight, guide, '8');
  label(p.fslLeft, 'FSL', 'l', '8');
  line(p.FNH, p.FSP, front, '9');
  line(p.FSP, p.frontShoulderGuide, guide, '9');
  point(p.FSP, 'Shoulder', 'al', '9');

  // 10. Bust point and bust level
  line({ x: darts.front1.x, y: 0 }, p.dart1Top, guide, '10');
  line(p.CBBust, p.CFBust, guide, '10');
  point(p.BustPt, 'Bust Point', 'ar', '10');
  label(p.CBBust, 'CB-Bust', 'l', '10'); label(p.CFBust, 'CF-Bust', 'r', '10');

  // 11-13. Back waist length and back neckline
  line(p.CBW, p.BWL, back, '11', '17');
  point(p.BWL, 'BWL', 'l', '11');
  line(p.BWL, p.BNW, guide, '12');
  point(p.BNW, 'BNW', 'br', '12');
  dot(p.backNeckMark, '12');
  line(p.BNW, p.BNH, guide, '13');
  path([{ M: p.BWL }, { L: p.backNeckMark }, { C: reverseCurve(p.BNH, neckCurve(p.BNH, p.backNeckMark, cv.neck)) }], back, '13');
  point(p.BNH, 'BNH', 'a', '13');

  // 14. Chest level
  line(p.CBChest, p.CFChest, guide, '14');
  label(p.CBChest, 'CB-Chest', 'l', '14'); label(p.CFChest, 'CF-Chest', 'r', '14');
  point(p.FC, 'FC', 'ar', '14'); point(p.BC, 'BC', 'al', '14');

  // 15-16. Back shoulder level and back shoulder
  line(p.BC, p.bslLeft, guide, '15');
  line(p.bslLeft, p.bslRight, guide, '15');
  label(p.bslRight, 'BSL', 'r', '15');
  line(p.BNH, p.BSP, back, '16');
  // Shoulder lands left of BC: extend the BSL line to the left so the shoulder point sits on it.
  if (p.BSP.x < p.bslLeft.x) line({ x: p.BSP.x - 0.5, y: p.bslLeft.y }, p.bslLeft, guide, '16');
  line(p.BSP, p.backShoulderGuide, guide, '16');
  point(p.BSP, 'Shoulder', 'ar', '16');

  // 17. Back bodice and waist darts finishing
  line(p.CBW, p.CBChest, guide, '17');
  line(p.CBChest, p.BWL, back, '17');
  line(p.NCB, p.CBChest, back, '17');
  line(p.backShoulderMid, p.backDartLoc, guide, '17');
  dot(p.backShoulderMid, '17');
  poly(dartV(darts.back), backDart, '17');
  poly(dartV(st.front1_17), frontDart, '17', R);
  poly(dartV(st.front2_17), frontDart, '17', R);

  // 18. Bust level marks
  point(p.frontBustMark, 'Front Bust', 'br', '18');
  point(p.backBustMark, 'Back Bust', 'bl', '18');

  // 19. Underarm side length
  line(p.BSS, p.backUSLTop, back, '19');
  line(p.backUSLTop, p.backUSLGuide, guide, '19');
  point(p.backUSLTop, 'Back USL', 'al', '19');
  line(st.FSS0, st.frontUSL0.top, front, '19', R);
  line(st.frontUSL0.top, st.frontUSL0.guide, guide, '19', R);
  point(st.frontUSL0.top, 'Front USL', 'ar', '19', R);

  // 20. Armholes
  arm45(p.BC, p.backArmCorner, p.backArmMark, p.backUSLGuide, '20');
  path(armholePath(p.BSP, p.backShoulderGuide, p.BC, p.backArmMark, p.backUSLGuide, p.backUSLTop, cv.armTension), back, '20');
  arm45(p.FC, st.frontUSL0.arm.corner, st.frontUSL0.arm.mark, st.frontUSL0.guide, '20', R);
  path(armholePath(p.FSP, p.frontShoulderGuide, p.FC, st.frontUSL0.arm.mark, st.frontUSL0.guide, st.frontUSL0.top, cv.armTension), front, '20', R);

  // R. Remove the second front dart
  if (R) {
    const fss = p.FSS, u = st.frontUSL;
    line(fss, p.CFW, front, 'R');
    curve(fss, hipCurve(fss, p.sideHipF, cv.hip), front, 'R', '21');
    point(fss, 'FSS', 'br', 'R');
    line(fss, u.top, front, 'R');
    line(u.top, u.guide, guide, 'R');
    point(u.top, 'Front USL', 'ar', 'R');
    arm45(p.FC, u.arm.corner, u.arm.mark, u.guide, 'R');
    path(armholePath(p.FSP, p.frontShoulderGuide, p.FC, u.arm.mark, u.guide, u.top, cv.armTension), front, 'R');
    poly([st.front1_R.l, st.front1_R.base, st.front1_R.r], guide, 'R');
    poly(dartV(st.front1_R), frontDart, 'R');
  }

  // 21. Darts below the waistline
  for (const ld of [darts.back.lower, darts.back.lower2]) if (ld) path(ld.d, backDart, '21');
  for (const d of [darts.front1, darts.front2]) if (d?.lower) path(d.lower.d, frontDart, '21');
  // side seam below the waist starts at the moved point
  line(p.BSS, p.BSSlow, back, '21');
  curve(p.BSSlow, hipCurve(p.BSSlow, p.sideHip, cv.hip), back, '21');
  line(p.FSS, p.FSSlow, front, '21');
  curve(p.FSSlow, hipCurve(p.FSSlow, p.sideHipF, cv.hip), front, '21');

  // 22. Gap between front and back
  const gy = p.CBH.y / 2 - 0.6;
  line({ x: p.sideHip.x, y: gy }, { x: p.sideHipF.x, y: gy }, guide, '22');
  label({ x: (p.sideHip.x + p.sideHipF.x) / 2, y: gy }, `${c.gap}" gap`, 'a', '22', null, INK, false, true);

  // C. Cutting layout: seam allowance, grainlines, cut counts
  const cut = { stroke: INK, width: 0.9, cut: true };
  for (const piece of pieceOutlines(c)) {
    if (c.seam) poly(offsetOutline(piece, c.seam), cut, 'C');
  }
  const grainY0 = p.CBH.y + 1.2, grainY1 = p.CBChest.y - 1;
  const grain = (x) => {
    const a = { x, y: grainY0 }, b = { x, y: grainY1 }, h = 0.35;
    line(a, b, cut, 'C');
    poly([{ x: x - h * 0.5, y: b.y - h }, b, { x: x + h * 0.5, y: b.y - h }], cut, 'C');
    poly([{ x: x - h * 0.5, y: a.y + h }, a, { x: x + h * 0.5, y: a.y + h }], cut, 'C');
  };
  grain((p.NCB.x + darts.back.l.x) / 2);
  grain((darts.front1.r.x + p.CFW.x) / 2);
  const cutY = pieceY - 0.9;
  label({ x: backX, y: cutY }, 'Cut 2', 'a', 'C', null, BACK, false, true);
  label({ x: frontX, y: cutY }, 'Cut 1 on fold', 'a', 'C', null, FRONT, false, true);
  if (c.pieces) styleOps(c, { poly, label, back, front });

  if (opts.lengths) addLengths(ops, c);
  return ops;
}

/** Skirt waist curve from `a` to `b`, leaving `a` square (horizontal). Returns [c1, c2, b]. */
function waistCurve(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  return [{ x: a.x + dx / 3, y: a.y }, { x: a.x + dx * 2 / 3, y: a.y + dy * 2 / 3 }, b];
}
/** Finished skirt waist paths: back from raised BSS to lowered NCB, front from raised FSS to CF. */
function skirtWaists(c) {
  const { pts: p, darts: d } = c;
  const backW = [{ M: p.BSSr }, { C: waistCurve(p.BSSr, d.back.r) }, { L: d.back.l }, { C: reverseCurve(p.NCBl, waistCurve(p.NCBl, d.back.l)) }];
  const first = d.front2 ?? d.front1;
  const frontW = [{ M: p.FSSr }, { C: waistCurve(p.FSSr, first.l) }, { L: first.r },
    ...(d.front2 ? [{ L: d.front1.l }, { L: d.front1.r }] : []), { L: p.CFW }];
  return { backW, frontW };
}

/** Skirt block and waist band, steps 1-12, WB1-WB3 and C (helpers from buildOps). */
function skirtOps(c, h) {
  const { path, line, poly, curve, dot, label, point, guide, back, front, backDart, frontDart, dartV } = h;
  const { pts: p, darts: d, band: b, curves: cv } = c;
  const R = c.removeSecondDart;
  const pieceY = (p.CBH.y + p.CBHem.y) / 2;
  const backX = p.sideHip.x / 2, frontX = (p.sideHipF.x + p.CFW.x) / 2;

  // 1. Square
  poly([p.CBHem, p.CFHem, p.CFW, p.CBW, p.CBHem], guide, '1');
  line(p.CBW, p.CBHem, back, '1', '10');
  line(p.CFW, p.CFHem, front, '1');
  point(p.CBW, 'CB-Waist', 'l', '1'); point(p.CFW, 'CF-Waist', 'r', '1');
  point(p.CBHem, 'CB-Hem', 'l', '1', '10'); point(p.CFHem, 'CF-Hem', 'r', '1');
  label({ x: p.CFW.x, y: (p.CFW.y + p.CFHem.y) / 2 }, 'CF (fold)', 'r', '1');
  label({ x: backX, y: pieceY }, 'BACK', 'a', '1', null, back.stroke, true, true);
  label({ x: frontX, y: pieceY }, 'FRONT', 'a', '1', null, front.stroke, true, true);

  // 2. Hip line
  line(p.CBH, p.CFH, guide, '2');
  point(p.CBH, 'CB-Hip', 'l', '2', '10'); point(p.CFH, 'CF-Hip', 'r', '2');

  // 3. Side seam (back and its copy on the front piece)
  line(p.sideHip, p.sideHem, back, '3');
  line(p.sideHipF0, p.sideHemF0, front, '3', '9');
  point(p.sideHip, 'Side Hip', 'b', '3');

  // 4. NCB
  point(p.NCB, 'NCB', 'br', '4', '10');

  // 5. Back side seam
  dot(p.BSS, '5');
  line(p.BSS, p.BSSr, guide, '5');
  curve(p.BSSr, hipCurve(p.BSSr, p.sideHip, cv.hip), back, '5');
  point(p.BSSr, 'BSS', 'bl', '5');

  // 6. Back dart (on the straight waist)
  poly(dartV(d.back0), backDart, '6', '12');

  // 7. Front side seam
  point(p.FSS, 'FSS', 'b', '7', '9');

  // 8. Front darts (on the straight waist)
  poly(dartV(d.front1_0), frontDart, '8', '11');
  if (!R) poly(dartV(d.front2_0), frontDart, '8', '11');

  // 9. Front side seam 2/8 toward CF, rising 2/8 at FSS
  dot(p.FSS, '9');
  line(p.FSS, p.FSSr, guide, '9');
  line(p.sideHipF, p.sideHemF, front, '9');
  curve(p.FSSr, hipCurve(p.FSSr, p.sideHipF, cv.hip), front, '9');
  line(p.sideHemF, p.CFHem, front, '9');
  point(p.FSSr, 'FSS', 'br', '9');
  point(p.sideHipF, 'Side Hip', 'b', '9');

  // 10. Back CB 2/8 out, NCB lowered 2/8
  line(p.CBHn, p.CBHemN, back, '10');
  curve(p.NCBl, hipCurve(p.NCBl, p.CBHn, cv.hip), back, '10');
  line(p.CBHemN, p.sideHem, back, '10');
  point(p.NCBl, 'NCB', 'br', '10');
  point(p.CBHn, 'CB-Hip', 'l', '10');
  point(p.CBHemN, 'CB-Hem', 'l', '10');

  // 11-12. Waist curves and the darts on them
  const { backW, frontW } = skirtWaists(c);
  path(frontW, front, '11');
  poly(dartV(d.front1), frontDart, '11');
  if (d.front2) poly(dartV(d.front2), frontDart, '11');
  path(backW, back, '12');
  poly(dartV(d.back), backDart, '12');

  // WB1-WB3. Waist band, below the hem
  const band = { stroke: INK, width: 1.4 };
  line(p.bandTL, p.bandTR, band, 'WB1');
  label({ x: b.len / 2, y: p.bandTL.y - b.w / 2 }, 'WAIST BAND', 'a', 'WB1', null, INK, true, true);
  line(p.bandTR, p.bandBR, band, 'WB2'); line(p.bandBR, p.bandBL, band, 'WB2'); line(p.bandBL, p.bandTL, band, 'WB2');
  const yIn = (dy) => [{ x: 0, y: p.bandTL.y - dy }, { x: b.len, y: p.bandTL.y - dy }];
  line(...yIn(0.25), guide, 'WB3');
  line(...yIn(b.w - 0.25), guide, 'WB3');
  line(...yIn(b.w / 2), guide, 'WB3');
  const notch = { stroke: INK, width: 0.9, cut: true };
  for (const x of b.notches) {
    line({ x, y: p.bandTL.y + 0.2 }, { x, y: p.bandTL.y - 0.25 }, notch, 'WB3');
    line({ x, y: p.bandBL.y - 0.2 }, { x, y: p.bandBL.y + 0.25 }, notch, 'WB3');
  }

  // C. Cutting: seam allowance, grainlines, cut counts
  const cut = { stroke: INK, width: 0.9, cut: true };
  for (const piece of pieceOutlines(c)) if (c.seam && piece.sa.some((a) => a > 0)) poly(offsetOutline(piece, c.seam), cut, 'C');
  const arrow = (a, z) => {
    const ux = Math.sign(z.x - a.x), uy = Math.sign(z.y - a.y), hh = 0.35;
    line(a, z, cut, 'C');
    for (const [e, s] of [[z, 1], [a, -1]]) {
      const bx = e.x - s * ux * hh, by = e.y - s * uy * hh;
      poly([{ x: bx - uy * hh * 0.5, y: by - ux * hh * 0.5 }, e, { x: bx + uy * hh * 0.5, y: by + ux * hh * 0.5 }], cut, 'C');
    }
  };
  const gy0 = p.CBHem.y + 1.2, gy1 = p.CBH.y + 2;
  arrow({ x: (p.NCB.x + d.back.l.x) / 2, y: gy0 }, { x: (p.NCB.x + d.back.l.x) / 2, y: gy1 });
  arrow({ x: (d.front1.r.x + p.CFW.x) / 2, y: gy0 }, { x: (d.front1.r.x + p.CFW.x) / 2, y: gy1 });
  const by = p.bandTL.y - b.w * 0.75;
  arrow({ x: b.len * 0.6, y: by }, { x: b.len * 0.9, y: by });
  label({ x: backX, y: pieceY - 0.9 }, 'Cut 2', 'a', 'C', null, back.stroke, false, true);
  label({ x: frontX, y: pieceY - 0.9 }, 'Cut 1 on fold', 'a', 'C', null, front.stroke, false, true);
  label({ x: b.len / 2, y: p.bandTL.y - b.w / 2 - 0.9 }, 'Cut 1', 'a', 'C', null, INK, false, true);
}

/** Line lengths: every pattern line (outline and darts, not guides), labelled at its middle. */
/**
 * "For sale" print: only the lines (outline, darts, seam allowance, grainlines) and one size line,
 * e.g. "Size 8, B-35.5 W-26 H-38", centred under the pattern.
 */
export function saleOps(c, sizeText) {
  const ops = buildOps(c, { labels: false, guides: false, lengths: false }).filter((o) => o.t === 'path');
  let minX = Infinity, maxX = -Infinity, minY = Infinity;
  for (const o of ops) for (const q of flatten(o.d)) { minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x); minY = Math.min(minY, q.y); }
  const [anchor, dx, dy] = POS.a;
  ops.push({ t: 'text', x: (minX + maxX) / 2, y: minY - 0.8, pos: 'a', dx, dy, text: sizeText, anchor, color: INK, bold: true, fixed: true, s: c.steps[c.steps.length - 1].n });
  return ops;
}
/** "Size 8, B-35.5 W-26 H-38" (skirt: no B): decimal inches, no trailing zeros. */
export function saleSizeLine(size, m, garment = 'bodice') {
  const d = (v) => String(Math.round(v * 100) / 100);
  const bust = garment === 'skirt' ? '' : `B-${d(m.bust)} `; // the skirt has no bust measurement
  return `${String(size || '').trim() || 'Size'}, ${bust}W-${d(m.waist)} H-${d(m.hip)}`;
}

function addLengths(ops, c) {
  for (const op of ops.slice()) {
    if (op.t !== 'path' || op.dash || op.cut || op.width < 1) continue;
    const pts = flatten(op.d);
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    // darts (thin lines) are two legs of equal length: show one leg, at the dart point
    const dart = !!op.dart;
    if (dart) len /= 2;
    if (len < 0.4) continue;
    let acc = 0, mid = pts[0];
    if (dart) {
      let far = pts[0], best = -1, fi = 0;
      pts.forEach((q, i) => { const dd = Math.min(Math.hypot(q.x - pts[0].x, q.y - pts[0].y), Math.hypot(q.x - pts[pts.length - 1].x, q.y - pts[pts.length - 1].y)); if (dd > best) { best = dd; far = q; fi = i; } });
      // legs may differ: show the longer one, measured along the path
      let a = 0;
      for (let i = 1; i <= fi; i++) a += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      len = Math.max(a, len * 2 - a);
      const [anchor, dx, dy] = POS.r;
      ops.push({ t: 'text', x: far.x, y: far.y, pos: 'r', dx, dy, text: `${fmt(len, c.den)}"`, anchor, color: LENGTH, bold: false, fixed: false, s: op.s, len: true });
      continue;
    }
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      if (acc + l >= len / 2) { const t = (len / 2 - acc) / (l || 1); mid = { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t }; break; }
      acc += l;
    }
    const [anchor, dx, dy] = POS.r;
    ops.push({ t: 'text', x: mid.x, y: mid.y, pos: 'r', dx, dy, text: `${fmt(len, c.den)}"`, anchor, color: LENGTH, bold: false, fixed: false, s: op.s, len: true });
  }
}

// ---------------- pieces and seam allowance ----------------
const bez = (a, c1, c2, b, t) => {
  const u = 1 - t;
  return { x: u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x,
    y: u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y };
};
/** Path ops -> points, curves sampled in 16 pieces. Returns [{ x, y }] without the start point repeated. */
export function flatten(d) {
  const out = [];
  let cur = null;
  for (const s of d) {
    if (s.M) { cur = s.M; if (!out.length) out.push(cur); } else if (s.L) { out.push(s.L); cur = s.L; } else {
      const [c1, c2, b] = s.C;
      for (let i = 1; i <= 16; i++) out.push(bez(cur, c1, c2, b, i / 16));
      cur = b;
    }
  }
  return out;
}
const reversePath = (d) => {
  // only M/L/C paths; returns the same path walked backwards
  const pts = [];
  let cur = null;
  for (const s of d) {
    if (s.M) cur = s.M;
    else if (s.L) { pts.push({ from: cur, L: s.L }); cur = s.L; } else { pts.push({ from: cur, C: s.C }); cur = s.C[2]; }
  }
  const out = [{ M: cur }];
  for (let i = pts.length - 1; i >= 0; i--) {
    const q = pts[i];
    out.push(q.L ? { L: q.from } : { C: [q.C[1], q.C[0], q.from] });
  }
  return out;
};
/** A small drawing of a draft's pieces, as an SVG: in the style picker, and beside a client in the Studio. */
export function smallDrawing(c) {
  const all = pieceOutlines(c), pcs = c.pieces ? (c.garment === 'skirt' ? all.slice(0, -1) : all) : all.filter((pc) => pc.pts.length > 4); // no waist band
  const pts = pcs.flatMap((pc) => pc.pts), x0 = Math.min(...pts.map((q) => q.x)), x1 = Math.max(...pts.map((q) => q.x));
  const y0 = Math.min(...pts.map((q) => q.y)), y1 = Math.max(...pts.map((q) => q.y)), w = x1 - x0, h = y1 - y0;
  const colour = (pc, i) => (pc.kinds ? (c.pieces[i]?.color === 'back' ? 'var(--back, #0a84ff)' : 'var(--front, #ff375f)') : i === 0 ? '#0a84ff' : '#ff375f');
  const paths = pcs.map((pc, i) => `<path d="M${pc.pts.map((q) => `${(q.x - x0).toFixed(2)} ${(y1 - q.y).toFixed(2)}`).join('L')}Z" fill="none" stroke="${colour(pc, i)}" stroke-width="${(Math.max(w, h) / 90).toFixed(3)}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-0.5 -0.5 ${(w + 1).toFixed(2)} ${(h + 1).toFixed(2)}" aria-hidden="true">${paths}</svg>`;
}
/**
 * Closed outline of each finished piece as points with the seam allowance of the edge leaving each point
 * (0 on the front fold at CF). Back: hip line, side seam, armhole, shoulder, neck, CB. Front likewise, CF on fold.
 */
export function pieceOutlines(c) {
  if (c.pieces) return styleOutlines(c);
  if (c.garment === 'skirt') return skirtOutlines(c);
  const { pts: p, curves: cv } = c;
  const u = c.stages.frontUSL;
  const edges = (list) => {
    const pts = [], sa = [], paths = list.map(([d]) => d), starts = []; // paths: each edge's exact path data; starts: its first point
    for (const [d, a] of list) {
      starts.push(Math.max(0, pts.length - 1));
      const f = flatten(d);
      const start = pts.length ? 1 : 0; // shared joint
      if (start) sa[sa.length - 1] = a; // the joint's leaving segment belongs to this edge
      for (let i = start; i < f.length; i++) {
        const q = pts[pts.length - 1];
        if (q && Math.hypot(f[i].x - q.x, f[i].y - q.y) < 1e-9) { sa[sa.length - 1] = a; continue; } // zero-length edge
        pts.push(f[i]); sa.push(a);
      }
    }
    pts.pop(); sa.pop(); // closed: the last point is the first
    return { pts, sa, paths, starts };
  };
  const S = c.seam;
  const back = edges([
    [[{ M: p.CBH }, { L: p.sideHip }], S],
    [reversePath([{ M: p.BSS }, { L: p.BSSlow }, { C: hipCurve(p.BSSlow, p.sideHip, cv.hip) }]), S],
    [[{ M: p.BSS }, { L: p.backUSLTop }], S],
    [reversePath(armholePath(p.BSP, p.backShoulderGuide, p.BC, p.backArmMark, p.backUSLGuide, p.backUSLTop, cv.armTension)), S],
    [[{ M: p.BSP }, { L: p.BNH }], S],
    [[{ M: p.BNH }, { C: neckCurve(p.BNH, p.backNeckMark, cv.neck) }, { L: p.BWL }], S],
    [[{ M: p.BWL }, { L: p.CBChest }, { L: p.NCB }], S],
    [[{ M: p.NCB }, { C: hipCurve(p.NCB, p.CBH, cv.hip) }], S],
  ]);
  const front = edges([
    [[{ M: p.CFH }, { L: p.FWL }], 0],
    [[{ M: p.FWL }, { L: p.frontNeckMark }, { C: reverseCurve(p.FNH, neckCurve(p.FNH, p.frontNeckMark, cv.neck)) }], S],
    [[{ M: p.FNH }, { L: p.FSP }], S],
    [armholePath(p.FSP, p.frontShoulderGuide, p.FC, u.arm.mark, u.guide, u.top, cv.armTension), S],
    [[{ M: u.top }, { L: p.FSS }], S],
    [[{ M: p.FSS }, { L: p.FSSlow }, { C: hipCurve(p.FSSlow, p.sideHipF, cv.hip) }], S],
    [[{ M: p.sideHipF }, { L: p.CFH }], S],
  ]);
  return [back, front];
}
/** The blazer block (js/styles/blazer.js), step by step: its marks, then the outlines at the armhole step. */
function blazerOps(c, h) {
  const { pts: p, darts: d } = c;
  const { line, poly, dot, label, point, guide, back, front, backDart, frontDart } = h;
  poly([p.CBH, p.CFH, p.CFW, p.CBW, p.CBH], guide, '1');
  point(p.CBW, 'CB-Waist', 'l', '1'); point(p.CFW, 'CF-Waist', 'r', '1'); point(p.CBH, 'CB-Hip', 'l', '1'); point(p.CFH, 'CF-Hip', 'r', '1');
  point(p.sideHip, 'Side Hip', 'b', '1'); point(p.sideHipF, 'Side Hip', 'b', '1');
  point(p.NCB, 'NCB', 'a', '2');
  point(p.BSS, 'BSS', 'a', '3'); poly([d.back.l, { x: d.back.x, y: 5.75 }, d.back.r], backDart, '3', '10');
  point(p.FSS, 'FSS', 'a', '4'); poly([d.front1.l, { x: d.front1.x, y: 4.5 }, d.front1.r], frontDart, '4', '10');
  point(p.FWL, 'FWL', 'r', '5'); point(p.FNW, 'FNW', 'bl', '5'); point(p.FNH, 'FNH', 'a', '5');
  line({ x: p.FSP.x - 0.5, y: p.fslY }, { x: p.FNW.x, y: p.fslY }, guide, '5'); label({ x: p.FSP.x - 0.5, y: p.fslY }, 'FSL', 'l', '5');
  line(p.FNH, p.FSP, front, '5'); dot(p.frontShoulderGuide, '5');
  line(p.dartTop, p.BP, guide, '6'); point(p.BP, 'Bust Point', 'r', '6');
  line(p.CBBust, p.CFBust, guide, '6'); point(p.frontBustMark, 'Front Bust', 'b', '6');
  point(p.BWL, 'BWL', 'l', '7'); point(p.BNW, 'BNW', 'br', '7'); point(p.BNH, 'BNH', 'a', '7');
  line(p.CBChest, p.CFChest, guide, '8'); point(p.FC, 'FC', 'r', '8'); point(p.BC, 'BC', 'l', '8');
  line(p.BC, { x: p.BC.x, y: p.bslY }, guide, '9'); line({ x: p.BC.x, y: p.bslY }, { x: Math.max(p.BC.x + 2, p.BSP.x + 0.5), y: p.bslY }, guide, '9');
  label({ x: p.BC.x, y: p.bslY }, 'BSL', 'l', '9'); line(p.BSP, p.BNH, back, '9'); dot(p.backShoulderGuide, '9');
  line(p.backShoulderMid, { x: d.back.x, y: 0 }, guide, '10');
  for (const v of [[d.back, backDart], [d.front1, frontDart]]) {
    poly([v[0].l, v[0].apex, v[0].r], v[1], '10');
    if (v[0].lower) poly([v[0].lower.l, v[0].lower.tip, v[0].lower.r], v[1], '10');
  }
  point(p.backBustMark, 'Back Bust', 'b', '11');
  line(p.BSS, p.bUSLTop, back, '12'); line(p.FSS, p.fUSLTop, front, '12');
  point(p.bUSLTop, 'Back USL', 'l', '12'); point(p.fUSLTop, 'Front USL', 'r', '12');
  for (const [side, st] of [['back', back], ['front', front]]) {
    for (const [pts] of c.edges[side]) poly(pts, st, '13');
  }
  if (c.seam) for (const pc of pieceOutlines(c)) poly(offsetOutline(pc), { stroke: INK, width: 0.9, cut: true }, 'C');
}
/** A style's pieces (js/styles) drawn from its first step: outline in the piece's colour, its name and cut count. */
function styleOps(c, h) {
  const s = c.firstStyleStep;
  for (const pc of c.pieces) {
    const st = pc.color === 'back' ? h.back : h.front;
    h.poly([...pc.pts, pc.pts[0]], st, s);
    for (const d of pc.darts ?? []) h.poly([d.l, d.apex, d.r], { stroke: st.stroke, width: 1, dart: true }, s);
    for (const [a, z] of pc.lines ?? []) h.poly([a, z], { stroke: st.stroke, width: 0.7, dash: true, fold: true }, s); // pleat fold lines
    for (const q of pc.notches ?? []) h.poly([{ x: q.x - 0.3, y: q.y }, { x: q.x + 0.3, y: q.y }], { stroke: INK, width: 0.9, cut: true }, s); // notch
    const xs = pc.pts.map((q) => q.x), ys = pc.pts.map((q) => q.y);
    const mid = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
    h.label(mid, pc.name.toUpperCase(), 'a', s, null, st.stroke, true, true);
    h.label({ x: mid.x, y: mid.y - 1.2 }, pc.cut, 'a', s, null, st.stroke, false, true);
  }
}
/** A style's pieces as outlines: each edge one segment, with its own allowance (0 on a fold); then the waist band. */
function styleOutlines(c) {
  const out = c.pieces.map((pc) => {
    const n = pc.pts.length, sa = pc.kinds.map((k) => (!c.seam || k === 'fold' ? 0 : c.allowances[k] ?? c.allowances.side));
    return { pts: pc.pts, sa, paths: pc.pts.map((q, i) => [{ M: q }, { L: pc.pts[(i + 1) % n] }]), starts: pc.pts.map((_, i) => i), name: pc.name, cut: pc.cut, kinds: pc.kinds };
  });
  return c.garment === 'skirt' ? [...out, skirtOutlines(c)[2]] : out; // a skirt style keeps the block's waist band
}
/** Skirt pieces: back (all edges seamed), front (CF on fold), waist band (its 2/8 lines are already in its width). */
function skirtOutlines(c) {
  const { pts: p, curves: cv } = c;
  const S = c.seam;
  const { backW, frontW } = skirtWaists(c);
  const edges = (list) => {
    const pts = [], sa = [], paths = list.map(([d]) => d), starts = []; // paths: each edge's exact path data; starts: its first point
    for (const [d, a] of list) {
      starts.push(Math.max(0, pts.length - 1));
      const f = flatten(d);
      const start = pts.length ? 1 : 0;
      if (start) sa[sa.length - 1] = a;
      for (let i = start; i < f.length; i++) {
        const q = pts[pts.length - 1];
        if (q && Math.hypot(f[i].x - q.x, f[i].y - q.y) < 1e-9) { sa[sa.length - 1] = a; continue; } // zero-length edge
        pts.push(f[i]); sa.push(a);
      }
    }
    pts.pop(); sa.pop();
    return { pts, sa, paths, starts };
  };
  const back = edges([
    [[{ M: p.CBHemN }, { L: p.sideHem }], S],
    [[{ M: p.sideHem }, { L: p.sideHip }], S],
    [reversePath([{ M: p.BSSr }, { C: hipCurve(p.BSSr, p.sideHip, cv.hip) }]), S],
    [backW, S],
    [[{ M: p.NCBl }, { C: hipCurve(p.NCBl, p.CBHn, cv.hip) }, { L: p.CBHemN }], S],
  ]);
  const front = edges([
    [[{ M: p.CFW }, { L: p.CFHem }], 0],
    [[{ M: p.CFHem }, { L: p.sideHemF }], S],
    [[{ M: p.sideHemF }, { L: p.sideHipF }], S],
    [reversePath([{ M: p.FSSr }, { C: hipCurve(p.FSSr, p.sideHipF, cv.hip) }]), S],
    [frontW, S],
  ]);
  const bp = [p.bandTL, p.bandTR, p.bandBR, p.bandBL];
  const band = { pts: bp, sa: [0, 0, 0, 0], paths: bp.map((q, i) => [{ M: q }, { L: bp[(i + 1) % 4] }]), starts: [0, 1, 2, 3] };
  return [back, front, band];
}
/** Offset a closed outline outward, each edge by its own allowance; corners mitred (limited to 3x). */
export function offsetOutline({ pts, sa }) {
  const n = pts.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a.x * b.y - b.x * a.y; }
  const sgn = area > 0 ? 1 : -1; // counter-clockwise: outward normal is to the right
  const lines = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
    const nx = (sgn * dy) / l, ny = (-sgn * dx) / l, d = sa[i];
    lines.push({ a: { x: a.x + nx * d, y: a.y + ny * d }, b: { x: b.x + nx * d, y: b.y + ny * d }, d });
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const L1 = lines[(i - 1 + n) % n], L2 = lines[i];
    const r = { x: L1.b.x - L1.a.x, y: L1.b.y - L1.a.y }, s2 = { x: L2.b.x - L2.a.x, y: L2.b.y - L2.a.y };
    const den = r.x * s2.y - r.y * s2.x;
    let q = null;
    if (Math.abs(den) > 1e-9) {
      const t = ((L2.a.x - L1.a.x) * s2.y - (L2.a.y - L1.a.y) * s2.x) / den;
      const cand = { x: L1.a.x + r.x * t, y: L1.a.y + r.y * t };
      const lim = 3 * Math.max(L1.d, L2.d, 1e-9);
      if (Math.hypot(cand.x - pts[i].x, cand.y - pts[i].y) <= lim) q = cand;
    }
    // mitre too long (sharp corner): bevel, ending one edge's offset and starting the next, so the line never cuts the piece
    if (q) out.push(q); else out.push(L1.b, L2.a);
  }
  return removeLoops(out);
}
/** Cut out small self-intersection loops (inner corners, short steps) from a closed offset outline. */
function removeLoops(pts) {
  const n = pts.length, W = 60;
  const hit = (a, b, c, d) => {
    const r = { x: b.x - a.x, y: b.y - a.y }, q = { x: d.x - c.x, y: d.y - c.y };
    const den = r.x * q.y - r.y * q.x;
    if (Math.abs(den) < 1e-12) return null;
    const t = ((c.x - a.x) * q.y - (c.y - a.y) * q.x) / den, u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
    return t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9 ? { x: a.x + r.x * t, y: a.y + r.y * t } : null;
  };
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(pts[i]);
    const a = pts[i], b = pts[(i + 1) % n];
    for (let k = Math.min(W, n - 3); k >= 2; k--) {
      const j = i + k;
      if (j + 1 > n) continue;
      const x = hit(a, b, pts[j % n], pts[(j + 1) % n]);
      if (x) { out.push(x); i = j; break; }
    }
  }
  out.push(out[0]);
  return out;
}

// ---------------- label layout ----------------
// Labels are placed in priority order; each tries its preferred side first, then the others,
// and takes the side that crosses the fewest lines and no other label.
// Labels that name a guide line rather than a point: hidden with the guides.
const GUIDE_LABELS = new Set(['FSL', 'BSL', 'CB-Chest', 'CF-Chest', 'CB-Bust', 'CF-Bust']);
const PRIORITY = ['CB-Waist', 'CF-Waist', 'CB-Hip', 'CF-Hip', 'Side Hip', 'NCB', 'BSS', 'FSS', 'FWL', 'BWL', 'FNW', 'FNH',
  'BNW', 'BNH', 'Bust Point', 'FC', 'BC', 'Front USL', 'Back USL', 'Front Bust', 'Back Bust', 'FSL', 'BSL', 'Shoulder',
  'CB-Chest', 'CF-Chest', 'CB-Bust', 'CF-Bust', 'BACK', 'FRONT', '3" gap', 'Cut 2', 'Cut 1 on fold',
  'CB-Hem', 'CF-Hem', 'CF (fold)', 'WAIST BAND', 'Cut 1'];
const NEAR = ['r', 'l', 'a', 'b', 'ar', 'al', 'br', 'bl'];
const FAR = [...NEAR.map((p) => `${p}2`), ...NEAR.map((p) => `${p}3`)];
export const labelKey = (op) => `${op.text}|${op.x.toFixed(4)}|${op.y.toFixed(4)}`;

function labelBox(op, pos, textIn, measure = helveticaEm) {
  const [anchor, dx, dy] = POS[pos];
  const w = measure(op.text, op.bold) * textIn;
  const x = op.x + dx * textIn, y = op.y + dy * textIn;
  const x0 = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x;
  return { x0, x1: x0 + w, y0: y - 0.25 * textIn, y1: y + 0.8 * textIn };
}
const overlaps = (a, b, gap = 0) => a.x0 - gap < b.x1 && b.x0 - gap < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Points along every path (and the point markers), weighted: outline 1, guides 0.3, markers 3. */
function obstacles(ops, step) {
  const pts = [];
  for (const op of ops) {
    if (op.t === 'dot') { pts.push({ x: op.x, y: op.y, w: 3 }); continue; }
    if (op.t !== 'path') continue;
    const w = op.dash ? 0.3 : 1;
    let prev = null;
    for (const sg of op.d) {
      if (sg.M) { prev = sg.M; continue; }
      if (sg.L) {
        const n = Math.max(1, Math.ceil(Math.hypot(sg.L.x - prev.x, sg.L.y - prev.y) / step));
        for (let i = 1; i <= n; i++) pts.push({ x: prev.x + (sg.L.x - prev.x) * i / n, y: prev.y + (sg.L.y - prev.y) * i / n, w });
        prev = sg.L;
      } else {
        const [c1, c2, e] = sg.C;
        const L = Math.hypot(c1.x - prev.x, c1.y - prev.y) + Math.hypot(c2.x - c1.x, c2.y - c1.y) + Math.hypot(e.x - c2.x, e.y - c2.y);
        const n = Math.max(2, Math.ceil(L / step));
        for (let i = 1; i <= n; i++) {
          const t = i / n, u = 1 - t;
          pts.push({
            x: u * u * u * prev.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * e.x,
            y: u * u * u * prev.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * e.y, w,
          });
        }
        prev = e;
      }
    }
  }
  return pts;
}

/**
 * Choose a side for every label. Returns Map(labelKey -> pos), with null for a label dropped
 * because every side collides with a label already placed (only when `drop` is set).
 * measure(text, bold) -> width in em; Helvetica metrics unless the caller measures its own font.
 */
export function placeLabels(ops, textIn, { drop = false, measure = helveticaEm } = {}) {
  // Line samples, bucketed by inch so each candidate box only looks at its neighbourhood.
  const grid = new Map();
  for (const o of obstacles(ops, Math.max(0.02, textIn * 0.25))) {
    const k = `${Math.floor(o.x)},${Math.floor(o.y)}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(o);
  }
  const rank = (o) => (o.hl ? -1000 : 0) + (PRIORITY.includes(o.text) ? PRIORITY.indexOf(o.text) : PRIORITY.length);
  const texts = ops.filter((o) => o.t === 'text').sort((a, b) => rank(a) - rank(b));
  const placed = [];
  const out = new Map();
  const near = 0.35 * textIn;
  const gap = 0.15 * textIn; // labels keep at least this much space between them
  for (const t of texts) {
    // Preferred side first, then the other near sides, then the far ones (a label further from its point costs more).
    const cands = t.fixed ? [t.pos] : [t.pos, ...NEAR.filter((p) => p !== t.pos), ...FAR];
    let best = null;
    cands.forEach((pos, i) => {
      const b = labelBox(t, pos, textIn, measure);
      let score = i < 8 ? i * 0.6 : i < 16 ? 3 + (i - 8) * 0.4 : 7 + (i - 16) * 0.4; // further rings cost more
      for (const q of placed) if (overlaps(b, q, gap)) score += 1000;
      for (let gx = Math.floor(b.x0); gx <= Math.floor(b.x1); gx++) {
        for (let gy = Math.floor(b.y0); gy <= Math.floor(b.y1); gy++) {
          for (const o of grid.get(`${gx},${gy}`) || []) {
            if (o.x > b.x0 && o.x < b.x1 && o.y > b.y0 && o.y < b.y1 && Math.hypot(o.x - t.x, o.y - t.y) > near) score += o.w;
          }
        }
      }
      if (!best || score < best.score) best = { pos, score, b };
    });
    if (drop && best.score >= 1000) { out.set(labelKey(t), null); continue; }
    placed.push(best.b);
    out.set(labelKey(t), best.pos);
  }
  return out;
}

/** Apply a placement: move labels to their chosen side, drop the ones placed as null. */
export function applyPlacement(ops, placement) {
  const res = [];
  for (const op of ops) {
    if (op.t !== 'text') { res.push(op); continue; }
    const k = labelKey(op);
    if (placement.has(k) && placement.get(k) === null) continue;
    const pos = placement.get(k) || op.pos;
    const [anchor, dx, dy] = POS[pos];
    res.push({ ...op, pos, anchor, dx, dy });
  }
  return res;
}

/** Lay out the labels of `ops` (all kept) at text height textIn. */
export const withLabelsPlaced = (ops, textIn, measure = helveticaEm) => applyPlacement(ops, placeLabels(ops, textIn, { measure }));

/** Label boxes of the text ops, in pattern inches (for tests and checks). */
export function labelBoxes(ops, textIn, measure = helveticaEm) {
  return ops.filter((o) => o.t === 'text').map((o) => ({ text: o.text, ...labelBox(o, o.pos, textIn, measure) }));
}

// Advance widths of Helvetica and Helvetica-Bold (1/1000 em) for ASCII 32-126, from the standard AFM metrics.
// The PDFs are set in these fonts, so PDF layout is exact; on screen the app measures with the browser.
const HELV = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const HELV_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];

// Past ASCII those fonts have the letters of western Europe (Peña, Renée) and these marks and signs (WinAnsi): [the signs, their
// width, and in bold]. A letter with an accent is as wide as the letter.
const SIGNS = [['‚‘’', 222, 278], ['„“”', 333, 500], ['…‰Œ—™Æ', 1000, 1000], ['ˆ‹˜›¡¨¯²³´¸¹\u00ad', 333, 333], ['•', 350, 350], ['€ƒ†‡–¢£¤¥§«»', 556, 556], ['œ', 944, 944], ['æ', 889, 889], ['·\u00a0', 278, 278], ['¼½¾', 834, 834],
  ['©®', 737, 737], ['°', 400, 400], ['¬±×÷', 584, 584], ['ª', 370, 370], ['º', 365, 365], ['¦', 260, 280], ['¶', 537, 556], ['µðþ', 556, 611], ['¿ßø', 611, 611], ['Ð', 722, 722], ['Ø', 778, 778], ['Þ', 667, 667]];
const SIGN = new Map(SIGNS.flatMap(([all, ...w]) => [...all].map((ch) => [ch, w])));
const HIGH = new Map([...'€ ‚ƒ„…†‡ˆ‰Š‹Œ Ž  ‘’“”•–—˜™š›œ žŸ'].map((ch, i) => [ch, 0x80 + i]).filter(([ch]) => ch !== ' '));
/** The code of a letter in the PDF's fonts, or null when they do not have it. */
export const winCode = (ch) => { const c = ch.codePointAt(0); return (c > 31 && c < 127) || (c > 159 && c < 256) ? c : HIGH.get(ch) ?? null; };
/** `s` as the PDFs print it: a letter their fonts do not have loses its accent, or is written another way, or is a "?". */
export const printable = (s) => (/^[\x20-\x7e]*$/.test(s) ? String(s) : [...String(s).normalize('NFC')].map((ch) => {
  if (winCode(ch) !== null) return ch;
  const bare = ch.normalize('NFD').replace(/\p{M}/gu, '');
  return bare !== ch && bare && [...bare].every((x) => winCode(x) !== null) ? bare : toAscii(ch);
}).join(''));
// Another way to write what the fonts do not have (anything else prints as '?').
const ASCII_MAP = { '½': '1/2', '¼': '1/4', '¾': '3/4', '×': 'x', '−': '-', '—': '-', '–': '-', '→': '->', '“': '"', '”': '"', '″': '"', '’': "'", '‘': "'", '•': '-', '°': ' deg' };
export const toAscii = (s) => String(s).replace(/[½¼¾×−—–→“”″’‘•°]/g, (ch) => ASCII_MAP[ch]).replace(/[^\x20-\x7e]/gu, '?');

/** Width of `text` in em, as Helvetica (Bold) prints it. */
export function helveticaEm(text, bold = false) {
  const t = bold ? HELV_BOLD : HELV;
  let w = 0;
  for (const ch of printable(text)) w += SIGN.get(ch)?.[bold ? 1 : 0] ?? t[(ch < '\x7f' ? ch : ch.normalize('NFD')).charCodeAt(0) - 32];
  return w / 1000;
}

/** Width of `text` at font size `size` (any unit), as Helvetica (Bold) prints it. */
export function textWidth(text, size, bold = false) {
  return helveticaEm(text, bold) * size;
}

/** Bounding box of the ops in pattern inches, with labels measured at text height textIn. */
export function contentBounds(ops, textIn, pad = 0.3, measure = helveticaEm) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const add = (x, y) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); };
  for (const op of ops) {
    if (op.t === 'path') {
      for (const s of op.d) (s.M ? [s.M] : s.L ? [s.L] : s.C).forEach((q) => add(q.x, q.y));
    } else if (op.t === 'dot') {
      add(op.x, op.y);
    } else if (op.t === 'text') {
      const w = measure(op.text, op.bold) * textIn;
      const x = op.x + op.dx * textIn, y = op.y + op.dy * textIn;
      const x0 = op.anchor === 'end' ? x - w : op.anchor === 'middle' ? x - w / 2 : x;
      add(x0, y - 0.25 * textIn); add(x0 + w, y + 0.8 * textIn);
    }
  }
  return { minX: minX - pad, maxX: maxX + pad, minY: minY - pad, maxY: maxY + pad };
}

// ---------------- SVG ----------------
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

/**
 * @param ops drawing ops
 * @param bounds {minX,maxX,minY,maxY} in inches (see contentBounds)
 * @param o {
 *   pxPerIn: px per inch (default 40)
 *   textIn: label height in inches (default 0.26)
 *   strokeScale: px per stroke-width unit (default pxPerIn/40)
 *   grid: 1" grid (default true)
 *   title: header line (adds a band above the pattern)
 *   testSquare: 1" test square (adds a band below the pattern)
 *   physical: size the document in inches (true scale in any viewer) instead of CSS px
 *   background
 * }
 */
export function toSVG(ops, bounds, o = {}) {
  const S = o.pxPerIn || 40;
  const textIn = o.textIn || 0.26;
  const fs = textIn * S;
  const sw = o.strokeScale || S / 40;
  const head = o.title ? 0.9 * S : 0;
  const foot = o.testSquare ? 1.7 * S : 0;
  const PW = (bounds.maxX - bounds.minX) * S;
  const PH = (bounds.maxY - bounds.minY) * S;
  const W = PW, H = PH + head + foot;
  const X = (x) => ((x - bounds.minX) * S).toFixed(2);
  const Y = (y) => (head + (bounds.maxY - y) * S).toFixed(2);
  const lw = (w) => (w * sw).toFixed(2);
  const out = [];
  // Unitless width/height are CSS px (96 per inch), so a file drawn at 72 units per inch would show at 75%.
  const size = o.physical
    ? `width="${(W / S).toFixed(4)}in" height="${(H / S).toFixed(4)}in"`
    : `width="${W.toFixed(1)}" height="${H.toFixed(1)}"`;
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="0 0 ${W.toFixed(1)} ${H.toFixed(1)}" font-family="${FONT_STACK.replace(/"/g, "'")}">`);
  out.push(`<rect width="100%" height="100%" fill="${o.background || '#ffffff'}"/>`);
  if (o.grid !== false) {
    out.push(`<g stroke="#e5e5ea" stroke-width="${Math.max(0.5, 0.5 * sw).toFixed(2)}">`);
    for (let x = Math.ceil(bounds.minX); x <= bounds.maxX; x++) out.push(`<line x1="${X(x)}" y1="${head.toFixed(1)}" x2="${X(x)}" y2="${(head + PH).toFixed(1)}"/>`);
    for (let y = Math.ceil(bounds.minY); y <= bounds.maxY; y++) out.push(`<line x1="0" y1="${Y(y)}" x2="${W.toFixed(1)}" y2="${Y(y)}"/>`);
    out.push('</g>');
  }
  // Highlighted ops last, so the current step sits on top.
  const sorted = [...ops.filter((op) => !op.hl), ...ops.filter((op) => op.hl)];
  for (const op of sorted) {
    if (op.t === 'path') {
      const d = op.d.map((s) => s.M ? `M${X(s.M.x)} ${Y(s.M.y)}` : s.L ? `L${X(s.L.x)} ${Y(s.L.y)}`
        : `C${s.C.map((q) => `${X(q.x)} ${Y(q.y)}`).join(' ')}`).join(' ');
      out.push(`<path d="${d}" fill="none" stroke="${op.stroke}" stroke-width="${lw(op.width)}" stroke-linecap="round" stroke-linejoin="round"${op.dash ? ` stroke-dasharray="${lw(4)} ${lw(3)}"` : ''}/>`);
    } else if (op.t === 'dot') {
      out.push(`<circle cx="${X(op.x)}" cy="${Y(op.y)}" r="${lw(op.hl ? 3 : 2.2)}" fill="${op.color}"/>`);
    } else if (op.t === 'text') {
      const x = op.x + op.dx * textIn, y = op.y + op.dy * textIn;
      out.push(`<text x="${X(x)}" y="${Y(y)}" fill="${op.color}" font-size="${fs.toFixed(1)}" text-anchor="${op.anchor}"${op.bold ? ' font-weight="700"' : ''}>${esc(op.text)}</text>`);
    }
  }
  if (o.title && o.logo) {
    const ls = S * 0.5;
    out.push(`<g transform="translate(${(S * 0.3).toFixed(1)} ${(S * 0.2).toFixed(1)}) scale(${(ls / 100).toFixed(4)})">${o.logo}</g>`);
  }
  if (o.title) out.push(`<text x="${(S * (o.logo ? 0.95 : 0.3)).toFixed(1)}" y="${(S * 0.55).toFixed(1)}" font-size="${(S * 0.3).toFixed(1)}" font-weight="600" fill="#1c1c1e">${esc(o.title)}</text>`);
  if (o.testSquare) {
    const x0 = S * 0.3, y0 = head + PH + S * 0.35;
    out.push(`<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${S}" height="${S}" fill="none" stroke="#000" stroke-width="${Math.max(1, sw).toFixed(2)}"/>`);
    out.push(`<text x="${(x0 + S * 1.2).toFixed(1)}" y="${(y0 + S * 0.45).toFixed(1)}" font-size="${(S * 0.22).toFixed(1)}" fill="#000">1 inch test square</text>`);
    out.push(`<text x="${(x0 + S * 1.2).toFixed(1)}" y="${(y0 + S * 0.8).toFixed(1)}" font-size="${(S * 0.18).toFixed(1)}" fill="#555">Grid lines are 1 inch apart.</text>`);
  }
  out.push('</svg>');
  return out.join('');
}
