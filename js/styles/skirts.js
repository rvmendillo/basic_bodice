// Skirt styles from the class notes, made from the Basic Skirt Block (js/skirt.js) as a pattern maker does on paper:
// close darts, slash and spread, cut panels, taper, add gores. Coordinates as the block: inches, y up, Waist at 0.
// Each style returns pieces (closed outlines with the kind of each edge, for the sewing allowances) and its steps.
import { computeSkirt } from '../skirt.js';
import { fmt } from '../calc.js';
import { P, dist, spreadAngle, pivot, closeDart, splitAtX, clip, atCurve, trueHem, hemIndexes, dedupe, polyLen, area } from './ops.js';

const bez = (p0, c1, c2, p3, n = 12) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, u = 1 - t;
  return P(u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p3.x, u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p3.y);
});
/** The side seam from the waist (raised) to the hip: leaves the waist square, meets the hip line vertically. */
const hipCurve = (w, h) => bez(w, P(w.x, w.y - (w.y - h.y) * 0.45), P(h.x, h.y + (w.y - h.y) * 0.45), h);
/** A waist curve from a raised side point to a dart leg, leaving the side square to the seam. */
const waistCurve = (a, b) => bez(a, P(a.x + (b.x - a.x) * 0.35, a.y), P(a.x + (b.x - a.x) * 0.7, b.y), b);

/** The two halves of the basic skirt (net, before the gap), with their darts: { back, front, darts, base }. */
export function blockPieces(m, opt = {}) {
  const c = computeSkirt(m, { ...opt, pattern: opt.pattern ?? 1 });
  const p = c.pts, d = c.darts, GAP = c.gap;
  const un = (q) => P(q.x - GAP, q.y); // the front without the drawing gap
  const backDart = { l: d.back.l, apex: d.back.apex, r: d.back.r };
  const back = dedupe([
    p.CBHemN, p.sideHem, p.sideHip,
    ...hipCurve(p.BSSr, p.sideHip).reverse().slice(1),
    ...waistCurve(p.BSSr, d.back.r).slice(1), d.back.apex, d.back.l,
    ...waistCurve(p.NCBl, d.back.l).reverse().slice(1),
    ...hipCurve(p.NCBl, p.CBHn).slice(1),
  ]);
  const f1 = { l: un(d.front1.l), apex: un(d.front1.apex), r: un(d.front1.r) };
  const f2 = d.front2 ? { l: un(d.front2.l), apex: un(d.front2.apex), r: un(d.front2.r) } : null;
  const first = f2 ?? f1;
  const front = dedupe([
    un(p.CFW), un(p.CFHem), un(p.sideHemF), un(p.sideHipF),
    ...hipCurve(un(p.FSSr), un(p.sideHipF)).reverse().slice(1),
    ...waistCurve(un(p.FSSr), first.l).slice(1), first.apex, first.r,
    ...(f2 ? [f1.l, f1.apex, f1.r] : []),
  ]);
  return { back, front, darts: { back: backDart, front1: f1, front2: f2 }, base: c, cfX: un(p.CFW).x, hipY: p.CBH.y, hemY: p.CBHem.y, waistHipLevel: m.waistHipLevel };
}

// ---- edge kinds and allowances ----
/** Kind of each edge (from point i to i+1) of a skirt piece: 'waist', 'hem', 'fold', 'cb', 'side', 'panel', 'yoke'. */
export function edgeKinds(poly, { cbX = null, foldX = null, hemY, panels = [], yoke = null } = {}) {
  return poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length], e = 1e-4;
    if (foldX != null && Math.abs(a.x - foldX) < e && Math.abs(b.x - foldX) < e) return 'fold';
    if (cbX != null && Math.abs(a.x - cbX) < 0.3 && Math.abs(b.x - cbX) < 0.3 && Math.abs(a.y - b.y) > 0.5) return 'cb';
    if (panels.some((x) => Math.abs(a.x - x) < e && Math.abs(b.x - x) < e)) return 'panel';
    if (yoke && a.y < 0 && b.y < 0 && yoke(a) && yoke(b)) return 'yoke';
    if (a.y >= -0.8 && b.y >= -0.8 && Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) * 0.25) return 'waist';
    if (a.y <= hemY + 2.5 && b.y <= hemY + 2.5 && Math.abs(b.x - a.x) > Math.abs(b.y - a.y)) return 'hem';
    return 'side';
  });
}
/** Sewing allowance of each edge from the style's table (inches); folds and unknown kinds get 0. */
export const allowanceOf = (kinds, table) => kinds.map((k) => (k === 'fold' ? 0 : table[k] ?? table.side ?? 0));

const A = (o) => Object.freeze(o);
/** The allowances on the notes' pages (inches). */
export const ALLOWANCES = A({
  basic: A({ waist: 2 / 8, side: 4 / 8, cb: 6 / 8, hem: 4 / 8 }),
  aline: A({ waist: 2 / 8, side: 4 / 8, cb: 6 / 8, hem: 4 / 8 }),
  pencil: A({ waist: 2 / 8, side: 4 / 8, cb: 6 / 8, hem: 10 / 8 }),
  yoke: A({ waist: 2 / 8, side: 4 / 8, cb: 6 / 8, hem: 10 / 8, yoke: 4 / 8 }),
  panel: A({ waist: 2 / 8, side: 4 / 8, cb: 6 / 8, hem: 10 / 8, panel: 4 / 8 }),
  godet: A({ waist: 2 / 8, side: 4 / 8, cb: 6 / 8, hem: 2 / 8, panel: 4 / 8, godet: 4 / 8 }),
  wrap: A({ waist: 2 / 8, side: 4 / 8, cb: 6 / 8, hem: 10 / 8, front: 4 / 8 }),
});

// ---- the styles ----
/**
 * Darts still open in an outline are V-notches at the waist: [l, apex, r] with the apex well below both legs' tops.
 * They come out of the cutting outline (the waist runs straight across l-r, as the block draws it) and are kept as
 * inner lines, so the sewing allowance follows the waist and not the dart legs.
 */
export function extractDarts(pts) {
  const darts = [], keep = [];
  pts.forEach((q, i) => {
    const a = pts[(i - 1 + pts.length) % pts.length], c = pts[(i + 1) % pts.length];
    const isDart = q.y < a.y - 1 && q.y < c.y - 1 && a.y > -1.2 && c.y > -1.2 && dist(a, c) < 2.5;
    if (isDart) darts.push({ l: a, apex: q, r: c }); else keep.push(q);
  });
  return { pts: keep, darts };
}
export const piece = (name, pts0, opts, cut, color) => {
  const { pts, darts } = extractDarts(pts0);
  const kinds = edgeKinds(pts, opts);
  return { name, pts, kinds, cut, color, darts, notches: [] };
};
export const BACK = 'back', FRONT = 'front';

/** Remove the second front dart (notes: FSS in 4/8 and curve to hip; 1st dart opening +1/8 each side; depth +1"). */
export function oneDartFront(b) {
  const { front, darts: { front1: d1, front2: d2 } } = b;
  if (!d2) return { front, dart: d1 };
  const c = b.base.pts, GAP = b.base.gap;
  const FSSr = P(c.FSSr.x - GAP + 0.5, c.FSSr.y), hip = P(c.sideHipF.x - GAP, c.sideHipF.y);
  const dart = { l: P(d1.l.x - 1 / 8, d1.l.y), apex: P(d1.apex.x, d1.apex.y - 1), r: P(d1.r.x + 1 / 8, d1.r.y) };
  const pts = dedupe([
    P(b.cfX, 0), P(b.cfX, b.hemY), P(c.sideHemF.x - GAP, b.hemY), hip,
    ...hipCurve(FSSr, hip).reverse().slice(1),
    ...waistCurve(FSSr, dart.l).slice(1), dart.apex, dart.r,
  ]);
  return { front: pts, dart };
}

export const step = (n, title, text) => ({ n, title, text, lines: [] });

/** A-line series: 'semi', 'medium', 'full' (notes, A-LINE SERIES). */
export function aline(b, kind) {
  const steps = [];
  let back = b.back, front = b.front;
  const { front1: d1, front2: d2, back: db } = b.darts;
  const sideBack = 'right', sideFront = 'left'; // the side seam is right of the back's dart, left of the front's
  if (kind === 'semi') {
    front = closeDart(front, d2 ?? d1, sideFront);
    back = closeDart(back, db, sideBack);
    steps.push(step('A1', 'Front', 'Extend the 2nd front dart location to the hem. Close the 2nd front dart permanently and cut the vertical line from the hem up to the dart tip: the hem opens.'),
      step('A2', 'Back', 'Extend the back dart location to the hem. Close the back dart permanently and cut the vertical line from the hem up to the dart tip.'));
  } else {
    // both front darts closed (the outer one first, so the inner one keeps its place)
    if (d2) front = closeDart(front, d2, sideFront);
    front = closeDart(front, d1, sideFront);
    back = closeDart(back, db, sideBack);
    // back: cut the dart line from the hem up to, not through, the waist and spread it by 6" at the hem
    const hinge = P(db.apex.x, db.l.y), len = Math.abs(b.hemY - hinge.y);
    back = pivot(back, hinge, sideBack, spreadAngle(6, len)); // counter-clockwise: the side swings out
    steps.push(step('A1', 'Front', 'Extend the 1st and 2nd front dart locations to the hem. Close both darts permanently; cut the vertical lines from the hem up to the dart tips.'),
      step('A2', 'Back', 'Extend the back dart location to the hem and close the back dart permanently. Cut the drawn line from the hem up to, but not through, the waist and spread the back skirt by 6".'));
    if (kind === 'full') {
      const fh = 3.5; // Hip1 level: 3 4/8 below the waist
      const fronts = flare(front, 'front', fh), backs = flare(back, 'back', fh);
      front = fronts; back = backs;
      steps.push(step('A3', 'Side flare', 'From FSS-Hem and BSS-Hem, square out 3" perpendicular to the side seam and connect the 3" mark to Hip1 (3 4/8 below the waist).'));
    }
  }
  front = trueHem(front, hemRun(front, b.hemY));
  back = trueHem(back, hemRun(back, b.hemY));
  steps.push(step('A4', 'Hem', 'Finish the hem of the skirt with the fashion form or the radius method (a smooth curve meeting the seams square).'));
  return { pieces: [piece('Skirt back', back, { cbX: -0.25, hemY: b.hemY }, 'Cut 2', BACK), piece('Skirt front', front, { foldX: b.cfX, hemY: b.hemY }, 'Cut 1 on fold', FRONT)], steps, allowances: ALLOWANCES.aline };
}
/** Indexes of the hem run (the lowest band), in outline order, starting after the outline's turn. */
function hemRun(poly, hemY) {
  const idx = hemIndexes(poly, hemY + 3);
  if (idx.length < 3) return idx;
  // make the run contiguous in outline order (it may wrap around the start)
  const n = poly.length, set = new Set(idx);
  let start = idx.find((i) => !set.has((i - 1 + n) % n));
  if (start == null) start = idx[0];
  const run = [];
  for (let k = 0, i = start; k < n && set.has(i); k++, i = (i + 1) % n) run.push(i);
  return run[0] <= run[run.length - 1] ? run : idx; // a wrapped run is left as it is (trueHem needs a slice)
}
/**
 * Full A-line side flare (notes): from the side hem, square out 3" perpendicular to the side seam, and connect the mark
 * straight to Hip1 on the side seam. The side seam below Hip1 becomes that straight line.
 */
function flare(poly, which, hip1) {
  const n = poly.length, lowY = Math.min(...poly.map((q) => q.y));
  // the hem corner at the side: the lowest-band point furthest toward the side (back: right, front: left)
  const low = poly.map((q, i) => [q, i]).filter(([q]) => q.y < lowY + 3);
  const [corner, k] = low.reduce((a, b) => ((which === 'back' ? b[0].x > a[0].x : b[0].x < a[0].x) ? b : a));
  // walk from the corner up the side seam to Hip1 (outline order: the side follows the hem corner)
  let j = k, prev = corner;
  const run = [];
  for (let t = 0; t < n; t++) {
    const q = poly[(j + 1) % n];
    if (q.y >= -hip1) { const hip = P(prev.x + (q.x - prev.x) * (-hip1 - prev.y) / (q.y - prev.y), -hip1); run.push(hip); break; }
    run.push(q); prev = q; j = (j + 1) % n;
  }
  const hip = run[run.length - 1];
  const dx = corner.x - hip.x, dy = corner.y - hip.y, L = Math.hypot(dx, dy);
  const out = which === 'back' ? P(-dy / L, dx / L) : P(dy / L, -dx / L); // perpendicular, away from the piece
  const mark = P(corner.x + 3 * out.x, corner.y + 3 * out.y);
  const drop = new Set(Array.from({ length: run.length - 1 }, (_, t) => (k + 1 + t) % n)); // the old side seam below Hip1
  const res = [];
  poly.forEach((q, i) => {
    if (drop.has(i)) return;
    if (i === k) { res.push(q, mark, hip); return; }
    res.push(q);
  });
  return dedupe(res);
}

/** Pencil skirt (notes): side seams tapered 6/8 at the hem from 2" below the hip; CB 4/8 from 4" below the hip. */
function pencil(b) {
  // the straight seam at sideX gets a point `from` (the mark below the hip); below it, the seam runs to `inBy` in at the hem
  const taper = (poly, sideX, from, inBy, toward) => {
    const out = [];
    poly.forEach((q, i) => {
      const r = poly[(i + 1) % poly.length];
      out.push(q);
      const straight = Math.abs(q.x - sideX) < 1e-6 && Math.abs(r.x - sideX) < 1e-6;
      if (straight && (q.y - from) * (r.y - from) < 0) out.push(P(sideX, from));
    });
    return out.map((q) => (Math.abs(q.x - sideX) > 1e-6 || q.y >= from ? q : P(q.x + toward * inBy * (from - q.y) / (from - b.hemY), q.y)));
  };
  const sideB = Math.max(...b.back.map((q) => q.x)), sideF = Math.min(...b.front.map((q) => q.x));
  let back = taper(b.back, sideB, b.hipY - 2, 6 / 8, -1);
  back = taper(back, Math.min(...b.back.map((q) => q.x)), b.hipY - 4, 4 / 8, +1);
  const front = taper(b.front, sideF, b.hipY - 2, 6 / 8, +1);
  const steps = [
    step('P1', 'Side seams', 'Front and back: from the side seam at hip mark down 2". From the side seam at the hem mark in 6/8 and connect to the 2" mark by a line.'),
    step('P2', 'CB', 'From CB-Hip mark down 4". Mark in 4/8 from CB-Hem and connect to the 4" mark by a line.'),
    step('P3', 'Hem', 'Hem allowance 1 2/8: fold the hem allowance before cutting the pattern.'),
  ];
  return { pieces: [piece('Skirt back', back, { cbX: -0.25, hemY: b.hemY }, 'Cut 2', BACK), piece('Skirt front', front, { foldX: b.cfX, hemY: b.hemY }, 'Cut 1 on fold', FRONT)], steps, allowances: ALLOWANCES.pencil };
}

/**
 * Yoke skirt (notes): yoke seam 3 4/8 below the waist following its shape; the darts closed permanently, then the
 * yoke seam cut, so neither the yoke nor the skirt below keeps a dart.
 */
function yoke(b) {
  const depth = 3.5;
  const yokeLine = (poly) => {
    const top = poly.filter((q) => q.y > -0.6).sort((a, c) => a.x - c.x);
    return (x) => {
      let i = top.findIndex((q) => q.x >= x);
      if (i < 1) i = i === 0 ? 1 : top.length - 1;
      const a = top[i - 1], c = top[i];
      const y = c.x === a.x ? a.y : a.y + (c.y - a.y) * (x - a.x) / (c.x - a.x);
      return Math.max(-0.3, Math.min(y, 0.25)) - depth;
    };
  };
  const make = (poly, darts, side) => {
    let closed = poly;
    for (const d of darts) closed = closeDart(closed, d, side);
    const fu = yokeLine(closed), fl = fu; // one yoke line on the dart-closed piece: the darts are closed in both parts
    return { yoke: clip(closed, (q) => q.y >= fu(q.x), atCurve(fu)), lower: clip(closed, (q) => q.y <= fl(q.x), atCurve(fl)), fu, fl };
  };
  const bk = make(b.back, [b.darts.back], 'right');
  const fr = make(b.front, [b.darts.front2, b.darts.front1].filter(Boolean), 'left');
  const on = (f) => (q) => Math.abs(q.y - f(q.x)) < 0.05;
  const steps = [
    step('Y1', 'Yoke seam', 'Mark down 3 4/8 from the waist level, following the shape of the waist, on both patterns.'),
    step('Y2', 'Darts', 'Close the front and back darts permanently.'),
    step('Y3', 'Cut', 'Cut the yoke seam. Place the pieces on new paper and add the sewing allowances.'),
  ];
  return {
    pieces: [
      piece('Back yoke', bk.yoke, { cbX: -0.25, hemY: b.hemY, yoke: on(bk.fu) }, 'Cut 2', BACK),
      piece('Front yoke', fr.yoke, { foldX: b.cfX, hemY: b.hemY, yoke: on(fr.fu) }, 'Cut 1 on fold', FRONT),
      piece('Skirt back', bk.lower, { cbX: -0.25, hemY: b.hemY, yoke: on(bk.fl) }, 'Cut 2', BACK),
      piece('Skirt front', fr.lower, { foldX: b.cfX, hemY: b.hemY, yoke: on(fr.fl) }, 'Cut 1 on fold', FRONT),
    ],
    steps, allowances: ALLOWANCES.yoke,
  };
}

/** Panel skirt (notes): from the 1-dart skirt, panel seams on the dart lines to the hem; CF, SF, SB, CB. */
export function panels(b) {
  const one = oneDartFront(b);
  const db = b.darts.back, df = one.dart;
  const [cb, sb] = splitAtX(b.back, db.apex.x), [sf, cf] = splitAtX(one.front, df.apex.x);
  const tip = (pc, d) => ({ ...pc, notches: [d.apex] }); // the panel notch: at the dart tip, on the panel seam
  const pieces = [
    piece('CB', cb, { cbX: -0.25, hemY: b.hemY, panels: [db.apex.x] }, 'Cut 2', BACK),
    piece('SB', sb, { hemY: b.hemY, panels: [db.apex.x] }, 'Cut 2', BACK),
    piece('SF', sf, { hemY: b.hemY, panels: [df.apex.x] }, 'Cut 2', FRONT),
    piece('CF', cf, { foldX: b.cfX, hemY: b.hemY, panels: [df.apex.x] }, 'Cut 1 on fold', FRONT),
  ].map((pc, i) => tip(pc, i < 2 ? db : df));
  const steps = [
    step('R', 'Remove the second front dart', 'From FSS-Waist mark in 4/8 and connect to FSS-Hip by curve. Add 1/8 on both sides of the 1st front dart opening. Extend the dart depth by 1". Cross out the 2nd front dart.'),
    step('N1', 'Panel seam', 'Extend the front and back dart locations until the hem.'),
    step('N2', 'Panel notch', 'Draw a short horizontal line on both dart tips (perpendicular to the dart location).'),
    step('N3', 'Cut', 'Cut the pattern, including both dart openings. Add the sewing allowance and label the pattern: CF, SF (side front), SB (side back) and CB.'),
  ];
  return { pieces, steps, allowances: ALLOWANCES.panel };
}

/** Godet skirt (notes): panel skirt with a ¼-circle godet in every panel seam from the godet notch. */
function godet(b, m) {
  const pn = panels(b);
  const start = m.godetStart ?? 8.5, len = -b.hemY - start;
  if (!(len > 0)) throw new Error('The godet must start above the hem.');
  // a quarter circle: its point at the godet notch, radius the godet length; both straight edges are sewn to a panel seam
  const gp = [P(0, 0), ...Array.from({ length: 17 }, (_, i) => { const t = Math.PI / 2 * i / 16; return P(len * Math.sin(t), -len * Math.cos(t)); })];
  const godetPiece = { name: 'Godet', pts: gp, kinds: gp.map((_, i) => (i === 0 || i === gp.length - 1 ? 'godet' : 'hem')), cut: 'Cut 6', color: FRONT, darts: [], notches: [] };
  // the godet notch where each panel seam and each side seam crosses the notch level: 2 panel + 1 side seam a half, 6 godets
  const at = (pc) => pc.pts.flatMap((q, i) => {
    const r = pc.pts[(i + 1) % pc.pts.length];
    if (!['panel', 'side'].includes(pc.kinds[i]) || q.y === r.y || !((q.y + start) * (r.y + start) < 0 || q.y === -start)) return []; // a vertex on the level counts once
    return [P(q.x + (r.x - q.x) * (-start - q.y) / (r.y - q.y), -start)];
  });
  const pieces = pn.pieces.map((pc) => ({ ...pc, notches: [...pc.notches, ...at(pc)] }));
  const steps = [...pn.steps,
    step('G1', 'Godet notch', `Decide where the godet panels start (${fmtIn(start)} from the waist). This mark is the godet notch.`),
    step('G2', 'Godet length', `Skirt length minus the godet notch: ${fmtIn(-b.hemY)} − ${fmtIn(start)} = ${fmtIn(len)}.`),
    step('G3', 'Godet', 'Create a ¼ circle pattern with the godet length as radius. It is sewn into all the panel seams and the side seams (6 godets).'),
  ];
  return { pieces: [...pieces, godetPiece], steps, allowances: ALLOWANCES.godet, godetStart: start };
}

/** The wrap's open front edge (cut up the dart line) is its front seam. */
const asFront = (pc) => ({ ...pc, kinds: pc.kinds.map((k) => (k === 'panel' ? 'front' : k)) });
/** Wrap skirt (notes): two copies of the full-front 1-dart skirt, A and B, cut from the hem up to the dart. */
function wrap(b) {
  const one = oneDartFront(b), d = one.dart;
  const open = one.front.slice(1); // from CF-Hem round to the waist beside CF (CF-Waist left out: CF is not a seam here)
  const whole = dedupe([...open, ...open.map((q) => P(2 * b.cfX - q.x, q.y)).reverse()]);
  const mirrorDart = { l: P(2 * b.cfX - d.r.x, d.r.y), apex: P(2 * b.cfX - d.apex.x, d.apex.y), r: P(2 * b.cfX - d.l.x, d.l.y) };
  // Skirt A: cut up from the hem to the right dart, through its opening: keep the left part with the right dart side
  const [aLeft] = splitAtX(whole, mirrorDart.apex.x);
  const [, bRight] = splitAtX(whole, d.apex.x);
  const steps = [
    step('R', 'One front dart', 'Base pattern: two copies of the full front basic skirt with 1 front dart.'),
    step('W1', 'Skirt A', 'Square up from the hem to the front dart on the right side. Cut along the lines, including the dart opening.'),
    step('W2', 'Skirt B', 'Square up from the hem to the front dart on the left side. Cut along the lines, including the dart opening.'),
    step('W3', 'Overlapping', 'When sewing, overlap A and B at the front, aligning all darts as a guide.'),
  ];
  return {
    pieces: [
      piece('Skirt back', b.back, { cbX: -0.25, hemY: b.hemY }, 'Cut 2', BACK),
      asFront(piece('Wrap A', aLeft, { hemY: b.hemY, panels: [mirrorDart.apex.x] }, 'Cut 1', FRONT)),
      asFront(piece('Wrap B', bRight, { hemY: b.hemY, panels: [d.apex.x] }, 'Cut 1', FRONT)),
    ],
    steps, allowances: ALLOWANCES.wrap,
  };
}
/** Inches in eighths, as the notes write them (10 4/8"). */
export const fmtIn = (v) => `${fmt(v, 8)}"`;

export const SKIRT_STYLES = Object.freeze([
  { id: 'skirt-one-dart', name: 'Skirt with 1 front dart', base: 'skirt-basic', fromNotes: true, make: (b) => { const o = oneDartFront(b); return { pieces: [piece('Skirt back', b.back, { cbX: -0.25, hemY: b.hemY }, 'Cut 2', BACK), piece('Skirt front', o.front, { foldX: b.cfX, hemY: b.hemY }, 'Cut 1 on fold', FRONT)], steps: [panels(b).steps[0]], allowances: ALLOWANCES.basic }; } },
  { id: 'skirt-aline-semi', name: 'Semi A-line', base: 'skirt-basic', fromNotes: true, make: (b) => aline(b, 'semi') },
  { id: 'skirt-aline-medium', name: 'Medium A-line', base: 'skirt-basic', fromNotes: true, make: (b) => aline(b, 'medium') },
  { id: 'skirt-aline-full', name: 'Full A-line', base: 'skirt-basic', fromNotes: true, make: (b) => aline(b, 'full') },
  { id: 'skirt-pencil', name: 'Pencil skirt', base: 'skirt-basic', fromNotes: true, make: pencil },
  { id: 'skirt-yoke', name: 'Yoke skirt', base: 'skirt-basic', fromNotes: true, make: yoke },
  { id: 'skirt-panel', name: 'Panel skirt', base: 'skirt-one-dart', fromNotes: true, make: panels },
  { id: 'skirt-godet', name: 'Godet skirt', base: 'skirt-panel', fromNotes: true, make: godet, fields: [['godetStart', 'Godet notch below waist', 8.5]] },
  { id: 'skirt-wrap', name: 'Wrap skirt', base: 'skirt-one-dart', fromNotes: true, make: wrap },
]);

/** Draft a skirt style: the block, then the style's moves. Pieces carry their allowances. */
/** Waist to floor for Size 8 when not measured (standard practice). */
export const FLOOR_DEFAULT = 40;
/** The measurements a style drafts with: a floor-length style uses the floor length as its skirt length. */
export const styleMeasures = (s, m) => (s.floor ? { ...m, skirtLength: m.floorLength ?? FLOOR_DEFAULT } : m);
export function draftSkirtStyle(id, m, opt = {}, list = SKIRT_STYLES) {
  const s = list.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown skirt style: ${id}`);
  const mm = styleMeasures(s, m);
  const b = blockPieces(mm, opt);
  const r = s.make(b, mm);
  if (s.floor && m.floorLength == null) r.steps = [step('FL', 'Floor length', `Floor length not measured: ${FLOOR_DEFAULT}" (Size 8) is used. Enter yours on Measure.`), ...r.steps];
  const pieces = r.pieces.map((pc) => ({ ...pc, sa: (opt.seam ? pc.kinds.map((k) => (k === 'fold' ? 0 : r.allowances[k] ?? r.allowances.side)) : pc.kinds.map(() => 0)), area: Math.abs(area(pc.pts)) }));
  return { style: s.id, name: s.name, fromNotes: s.fromNotes, base: b.base, pieces, steps: r.steps, allowances: r.allowances, hemY: b.hemY, ...(r.godetStart ? { godetStart: r.godetStart } : {}) };
}
export { polyLen };
