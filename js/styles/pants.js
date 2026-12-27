// Pants from the class notes (story 10.8): the pleated (baggy) pants block, the jeans style (skinny, for stretch
// fabric), and the styling (bootleg, low waist) with the jeans' pocket, facing and fly. Coordinates as the skirt
// block: inches, y up, the waist at 0, the crease line at x = 0, the inseam on the right and the outseam on the left
// (the notes' "label inseam on the right, outseam on the left"). Front and back are drafted on the same crease line,
// then laid out as two pieces.
import { P, dist, smooth } from './ops.js';
import { step, fmtIn, BACK, FRONT } from './skirts.js';
import { blockEdges, makePiece, dartVs, BODICE_ALLOWANCES } from './bodice.js';
import { band } from './bustier.js';
import { compute } from '../calc.js';

const A = (o) => Object.freeze(o);
/** The notes' allowances: pleated pants (and all pants) waist 2/8, inseam and outseam 4/8, hem 1 2/8; jeans waist 3/8. */
export const PANTS_ALLOWANCES = A({
  pants: A({ waist: 2 / 8, inseam: 4 / 8, outseam: 4 / 8, crotch: 4 / 8, hem: 10 / 8, side: 4 / 8 }),
  jeans: A({ waist: 3 / 8, inseam: 4 / 8, outseam: 4 / 8, crotch: 4 / 8, hem: 10 / 8, side: 4 / 8 }), // side: the pocket, facing and fly
});
/** The fields pants add to the skirt's measurements, with the notes' Size 8 values. */
export const PANTS_FIELDS = Object.freeze([
  ['riser', 'Riser (seated, waist to chair)', 10], ['waistKnee', 'Waist to knee', 22], ['waistHem', 'Waist to hem', 40],
  ['kneeCirc', 'Knee circumference', 14.5], ['hemCirc', 'Hem circumference (pleated pants)', 16], ['firstHip', '1st hip level below waist', 3.5],
]);
const val = (m, k) => m[k] ?? PANTS_FIELDS.find((f) => f[0] === k)[2];

/** A curve through points, as a smooth polyline (the French curve on paper). */
const curve = (...pts) => smooth(pts, 6);
/** A closed piece from runs [kind, points]: each run's edges carry its kind (the allowance it gets). */
function pieceOf(name, runs, cut, color) {
  const pts = [], kinds = [];
  for (const [kind, list] of runs) {
    for (const q of list) {
      if (pts.length && dist(pts[pts.length - 1], q) < 1e-9) { kinds[kinds.length - 1] = kind; continue; } // the edge leaving it is this run's
      pts.push(q); kinds.push(kind);
    }
  }
  if (dist(pts[0], pts[pts.length - 1]) < 1e-9) { pts.pop(); kinds.pop(); }
  return { name, pts, kinds, cut, color, darts: [], notches: [] };
}
/** The point at fraction t along the 45° line from the crotch corner `c` to the line a-b (the triangle's long side). */
function crotchGuide(c, a, b, t) {
  // the 45° line from c into the triangle (up and toward the inseam side), to where it meets a-b
  const dir = P(Math.sign(b.x - c.x) / Math.SQRT2, Math.sign(a.y - c.y) / Math.SQRT2);
  const ex = b.x - a.x, ey = b.y - a.y;
  const s = ((a.x - c.x) * ey - (a.y - c.y) * ex) / (dir.x * ey - dir.y * ex); // c + s·dir on line a-b
  return { guide: P(c.x + dir.x * s * t, c.y + dir.y * s * t), length: s };
}

/** The leg below the riser: knee and hem both sides of the crease, joined as the notes do. */
function leg(riserOut, riserIn, knee, hem, m) {
  const K = -val(m, 'waistKnee'), H = -val(m, 'waistHem');
  const kOut = P(-knee, K), kIn = P(knee, K), hOut = P(-hem, H), hIn = P(hem, H);
  // knee to riser outseam by curve (the hip curve, "9B"), knee to riser inseam by curve ("B"): eased into the knee
  const outRun = curve(kOut, P((kOut.x + riserOut.x) / 2 - 0.15, (K + riserOut.y) / 2), riserOut);
  const inRun = curve(riserIn, P((kIn.x + riserIn.x) / 2 + 0.1, (K + riserIn.y) / 2 + 0.6), kIn);
  return { inRun, outRun, kIn, kOut, hIn, hOut };
}

/** I. Pleated pants (baggy): the front, then the back drafted on it. */
export function pleatedPants(m) {
  const W = m.waist, hip = m.hip + 2.5, H2 = hip / 2, whl = m.waistHipLevel, R = val(m, 'riser') + 0.5;
  if (!(R > whl + 0.5)) throw new Error(`The riser (${fmtIn(R)}) must be below the hip level (${fmtIn(whl)}).`);
  if (!(val(m, 'waistKnee') > R + 2 && val(m, 'waistHem') > val(m, 'waistKnee') + 2)) throw new Error('Waist to knee and waist to hem must be below the riser, in that order.');
  const kneeF = (val(m, 'kneeCirc') + 6) / 4 - 3 / 8, hemF = val(m, 'hemCirc') / 4 - 3 / 8;
  // FRONT
  const riserIn = P(H2 / 3 - 6 / 8, -R), waistInX = H2 / 5, waistIn = P(waistInX - 4 / 8, 0), hipIn = P(waistInX, -whl);
  const corner = P(waistInX, -R), g = crotchGuide(corner, hipIn, riserIn, 1 / 3);
  const outX = -(H2 / 4 + 1), waistOutTop = P(outX + 4 / 8, 2 / 8), hipOut = P(outX, -whl), riserOut = P(outX, -R);
  const L = leg(riserOut, riserIn, kneeF, hemF, m);
  const front = pieceOf('Pants front', [
    ['waist', curve(waistOutTop, P(outX / 2, 0.06), P(0, 0)).concat([waistIn])],
    ['crotch', [waistIn, ...curve(hipIn, g.guide, riserIn)]],
    ['inseam', [...L.inRun, L.hIn]],
    ['hem', [L.hIn, L.hOut]],
    ['outseam', [L.hOut, ...L.outRun, hipOut, ...curve(hipOut, P(outX + 0.08, -whl / 2), waistOutTop).slice(1)]],
  ], 'Cut 2', FRONT);
  // BACK, on the front: riser inseam ½ hip / 3 + 1; waist inseam in 1; hip inseam in 1/8, extended 1 above the waist
  const bRiserIn = P(H2 / 3 + 1, -R), bWaistIn0 = P(waistIn.x - 1, 0), bHipIn = P(hipIn.x - 1 / 8, -whl);
  const ext = P(bWaistIn0.x + (bWaistIn0.x - bHipIn.x) / whl, 1); // the straight line through hip and waist, 1 above
  const bCorner = P(bHipIn.x, -R), bg = crotchGuide(bCorner, bHipIn, bRiserIn, 1 / 2);
  const bHipOut = P(outX - 3 / 8, -whl), bRiserOut = P(outX - 3 / 8, -R);
  const BL = leg(bRiserOut, bRiserIn, kneeF + 4 / 8, hemF + 4 / 8, m);
  const back = pieceOf('Pants back', [
    ['waist', curve(waistOutTop, P((waistOutTop.x + ext.x) / 2, 0.75), ext)],
    ['crotch', [ext, ...curve(bHipIn, bg.guide, bRiserIn)]],
    ['inseam', [...BL.inRun, BL.hIn]],
    ['hem', [BL.hIn, BL.hOut]],
    ['outseam', [BL.hOut, ...BL.outRun, bHipOut, ...curve(bHipOut, P(bHipOut.x + 0.1, -whl / 2), waistOutTop).slice(1)]],
  ], 'Cut 2', BACK);
  // back dart: halfway of the back waist, opening 6/8 (3/8 each side), depth 3
  const mid = P((waistOutTop.x + ext.x) / 2, 0.6);
  back.darts = [{ l: P(mid.x - 3 / 8, mid.y), apex: P(mid.x, mid.y - 3), r: P(mid.x + 3 / 8, mid.y) }];
  // front pleats: the front and back waists (back without its dart) less ½ actual waist
  const frontWaist = dist(waistOutTop, P(0, 0)) + waistIn.x, backWaist = dist(waistOutTop, ext) - 6 / 8;
  const pleats = frontWaist + backWaist - W / 2;
  const p1 = Math.min(1.25, pleats * 0.55), p2 = Math.max(0, pleats - p1);
  front.lines = [[P(0, 0), P(-p1, 0)], [P(outX / 2, 0.05), P(outX / 2 - p2, 0.05)]].filter(([a, b]) => dist(a, b) > 1e-6);
  front.notches = [P(0, 0), P(-p1, 0), P(outX / 2, 0.05), P(outX / 2 - p2, 0.05)];
  const steps = [
    step('P1', 'T-line', `Crease line ${fmtIn(val(m, 'waistHem'))} (waist to hem). Mark the hip ${fmtIn(whl)}, riser ${fmtIn(R)} (${fmtIn(val(m, 'riser'))} + 4/8), knee ${fmtIn(val(m, 'waistKnee'))} and hem down from the waist. Inseam on the right, outseam on the left.`),
    step('P2', 'Front riser inseam', `½ hip ÷ 3 − 6/8 = ${fmtIn(riserIn.x)} right of the crease at the riser (hip with ease ${fmtIn(hip)}).`),
    step('P3', 'Front waist inseam', `½ hip ÷ 5 = ${fmtIn(waistInX)} right at the waist, square down to the riser; mark in 4/8 and connect to the hip inseam.`),
    step('P4', 'Front crotch', 'Hip inseam to riser inseam straight; a 45° line in the triangle, divided in 3; the upper mark is the curve guide; curve.'),
    step('P5', 'Front waist outseam', `½ hip ÷ 4 + 1 = ${fmtIn(-outX)} left at the waist, down to the riser; mark in 4/8, square up 2/8; curve to the hip outseam and to the crease at the waist.`),
    step('P6', 'Knee and hem', `Knee = (knee + 6) ÷ 4 − 3/8 = ${fmtIn(kneeF)}; hem = hem ÷ 4 − 3/8 = ${fmtIn(hemF)}, both sides of the crease. Hem to knee straight; knee to riser by curve. Measure the inseam curve.`),
    step('P7', 'Back', `Riser inseam ½ hip ÷ 3 + 1 = ${fmtIn(bRiserIn.x)}. Waist inseam in 1 from the front; hip inseam in 1/8, connected and extended 1 above the waist; crotch through the 45° line's halfway. Outseam out 3/8 at hip and riser; knee and hem out 4/8 both sides; the back inseam curve as long as the front's.`),
    step('P8', 'Back dart', 'Halfway of the back waist; opening 6/8 (3/8 each side); depth 3.'),
    step('P9', 'Front pleats', `Front waist ${fmtIn(frontWaist)} + back waist without the dart ${fmtIn(backWaist)} − ½ waist ${fmtIn(W / 2)} = ${fmtIn(pleats)} for pleats: 1st pleat ${fmtIn(p1)} from the crease toward the outseam; 2nd ${fmtIn(p2)} halfway of crease and waist outseam.`),
  ];
  return { pieces: [back, front], steps, allowances: PANTS_ALLOWANCES.pants, numbers: { riserIn: riserIn.x, waistIn: waistInX, waistOut: -outX, knee: kneeF, hem: hemF, backRiserIn: bRiserIn.x, pleats } };
}

/** II. Jeans (skinny, stretch fabric). `opt.bootleg`: no ease at the knee and a wider hem; `opt.lowWaist`: 3 lower. */
export function jeans(m, opt = {}) {
  const W = m.waist, hip = m.hip, whl = m.waistHipLevel, R = val(m, 'riser') + 0.5, first = val(m, 'firstHip');
  if (!(R > whl + 0.5)) throw new Error(`The riser (${fmtIn(R)}) must be below the hip level (${fmtIn(whl)}).`);
  if (!(val(m, 'waistKnee') > R + 2 && val(m, 'waistHem') > val(m, 'waistKnee') + 2)) throw new Error('Waist to knee and waist to hem must be below the riser, in that order.');
  // the notes: knee (knee + 5) ÷ 4 − 3/8; hem (knee − 1, 13 4/8 at Size 8) ÷ 4 − 3/8; bootleg: no ease at the knee
  const kc = val(m, 'kneeCirc'), knee = (kc + (opt.bootleg ? 0 : 5)) / 4 - 3 / 8;
  const hem = opt.bootleg ? knee + 4 / 8 : (kc - 1) / 4 - 3 / 8;
  // FRONT
  const r = hip / 6.5, riserIn = P(r, -R), riserOut = P(-r, -R), hipOut = P(-r, -whl);
  const wIn = (W / 2 - 3 / 8) / 5, wOutLen = W / 4 + 3 / 8, waistIn = P(wIn, 0), waistOutTop = P(wIn - wOutLen, 2 / 8);
  const hipIn = P(hip / 10, -whl), corner = P(hipIn.x, -R), g = crotchGuide(corner, hipIn, riserIn, 1 / 2);
  const L = leg(riserOut, riserIn, knee, hem, m);
  let front = pieceOf('Jeans front', [
    ['waist', curve(waistOutTop, P(waistOutTop.x / 2, 0.05), P(0, 0)).concat([waistIn])],
    ['crotch', [waistIn, ...curve(hipIn, g.guide, riserIn)]],
    ['inseam', [...L.inRun, L.hIn]],
    ['hem', [L.hIn, L.hOut]],
    ['outseam', [L.hOut, ...L.outRun, hipOut, ...curve(hipOut, P(hipOut.x + 0.1, -whl / 2), waistOutTop).slice(1)]],
  ], 'Cut 2', FRONT);
  // BACK: riser inseam and outseam out 1; hip outseam out 1; hip inseam, 1st hip inseam and the waist on a straight
  // line extended 1 above the waist; waist outseam ¼ waist − 3/8, slanting down to 2/8 below the waist level
  const bRiserIn = P(r + 1, -R), bRiserOut = P(-r - 1, -R), bHipOut = P(-r - 1, -whl);
  // the notes' back hip inseam: the front's hip inseam less 7/8 (2 7/8 at Size 8; the written formula gives a
  // negative width, so the worked value is kept: standard practice)
  const bHipIn = P(hipIn.x - 7 / 8, -whl), firstIn = P(W / 2 / 10, -first);
  const slope = (bHipIn.x - firstIn.x) / (bHipIn.y - firstIn.y), atY = (y) => P(firstIn.x + slope * (y - firstIn.y), y);
  const bWaistIn = atY(1), bWaistOut = P(bWaistIn.x - (W / 4 - 3 / 8), -2 / 8);
  const bCorner = P(bHipIn.x, -R), bg = crotchGuide(bCorner, bHipIn, bRiserIn, 1 / 2);
  const BL = leg(bRiserOut, bRiserIn, knee + 4 / 8, hem + 4 / 8, m);
  let back = pieceOf('Jeans back', [
    ['waist', curve(bWaistOut, P((bWaistOut.x + bWaistIn.x) / 2, (bWaistOut.y + bWaistIn.y) / 2 + 0.15), bWaistIn)],
    ['crotch', [bWaistIn, firstIn, ...curve(bHipIn, bg.guide, bRiserIn)]],
    ['inseam', [...BL.inRun, BL.hIn]],
    ['hem', [BL.hIn, BL.hOut]],
    ['outseam', [BL.hOut, ...BL.outRun, bHipOut, ...curve(bHipOut, P(bHipOut.x + 0.1, -whl / 2), bWaistOut).slice(1)]],
  ], 'Cut 2', BACK);
  const steps = [
    step('J1', 'T-line', `Crease line ${fmtIn(val(m, 'waistHem'))}; hip ${fmtIn(whl)}, 1st hip ${fmtIn(first)}, riser ${fmtIn(R)}, knee ${fmtIn(val(m, 'waistKnee'))}. Inseam right, outseam left. Soak the fabric overnight, then hang, before cutting stretch denim.`),
    step('J2', 'Front riser', `Riser inseam and outseam: hip ÷ 6 4/8 = ${fmtIn(r)} each side of the crease; the hip outseam the same, squared down to the riser.`),
    step('J3', 'Front waist', `Waist inseam (½ waist − 3/8) ÷ 5 = ${fmtIn(wIn)} right; waist outseam ¼ waist + 3/8 = ${fmtIn(wOutLen)} from it, squared up 2/8, curved to the crease and to the hip outseam.`),
    step('J4', 'Front hip inseam and crotch', `Hip inseam hip ÷ 10 = ${fmtIn(hipIn.x)} right, straight to the waist inseam, squared down to the riser; crotch through the 45° line's halfway.`),
    step('J5', 'Knee and hem', opt.bootleg
      ? `Bootleg: knee = knee ÷ 4 − 3/8 = ${fmtIn(knee)} (no ease); the hem wider: ${fmtIn(hem)} (standard practice). The back out 4/8 from the front.`
      : `Knee (knee + 5) ÷ 4 − 3/8 = ${fmtIn(knee)}; hem (knee − 1) ÷ 4 − 3/8 = ${fmtIn(hem)}, both sides; hem to knee straight, knee to riser by curve.`),
    step('J6', 'Back', `Riser inseam, riser outseam and hip outseam out 1. Hip inseam ${fmtIn(bHipIn.x)}; 1st hip inseam ½ waist ÷ 10 = ${fmtIn(firstIn.x)} at the 1st hip; the waist inseam on that line, 1 above the waist. Waist outseam ¼ waist − 3/8 = ${fmtIn(W / 4 - 3 / 8)}, slanted, 2/8 below the waist level. Knee and hem out 4/8 both sides.`),
  ];
  if (opt.lowWaist) {
    const cut = 3; // the notes: 3 to 3 4/8 down from the waist
    const lower = (pc) => ({ ...pc, ...lowerTop(pc, -cut) });
    front = lower(front); back = lower(back);
    steps.push(step('J7', 'Low waist', `Mark down ${fmtIn(cut)} from the waist (3 to 3 4/8) and cut the top away; check the 1st hip still fits.`));
  }
  // the jeans' pieces: pocket bag with its facing, and the fly
  const pocketW = 5.5, pocketH = 8.5;
  const pocket = pieceOf('Pocket bag', [['side', [P(0, 0), P(pocketW, 0), P(pocketW, -pocketH)]], ['fold', [P(pocketW, -pocketH), P(0, -pocketH)]], ['side', [P(0, -pocketH), P(0, 0)]]], 'Cut 2 pocket fabric (on fold)', FRONT);
  const facing = pieceOf('Pocket facing', [['side', [P(0, 0), P(1.5, 0), P(1.5, -7), P(0, -7)]]], 'Cut 4 self fabric', FRONT);
  const fly = pieceOf('Fly', [['side', [P(0, 0), P(1.5, 0), P(1.5, -5), ...curve(P(1.5, -5), P(1.1, -5.8), P(0, -6)).slice(1)]]], 'Cut 2 (folded and single)', FRONT);
  for (const pc of [pocket, facing, fly]) pc.inner = true; // inside the jeans: not draped in 3D
  // belt loops, marked at the waist: front halfway of inseam and outseam, at the side seam, back 1 4/8 from the back inseam
  const drop = opt.lowWaist ? -3 : 0, tick = (q) => [P(q.x, q.y + drop), P(q.x, q.y + drop - 5 / 8)];
  const bl = dist(bWaistIn, bWaistOut), backLoop = P(bWaistIn.x + (bWaistOut.x - bWaistIn.x) * 1.5 / bl, bWaistIn.y + (bWaistOut.y - bWaistIn.y) * 1.5 / bl - 0.1);
  front.lines = [tick(P((waistIn.x + waistOutTop.x) / 2, 0)), tick(P(waistOutTop.x + 2 / 8, 0))];
  back.lines = [tick(backLoop)];
  steps.push(step('J8', 'Pocket, facing, fly, belt loops', 'Pocket: square riser outseam–crease by waist–hip level, the lower edge on the fold; entry A 1 in from the waist outseam, B 2 up from the hip outseam, straight or curved. Facing 1 4/8 × 7, self fabric. Fly 1 4/8 × 6. Belt loops: front halfway of inseam and outseam, at the side seam, back 1 4/8 from the back inseam.'));
  return { pieces: [back, front, pocket, facing, fly], steps, allowances: PANTS_ALLOWANCES.jeans, numbers: { riserIn: r, waistIn: wIn, waistOut: wOutLen, hipIn: hipIn.x, knee, hem, firstHipIn: firstIn.x, backWaistOut: W / 4 - 3 / 8 } };
}
/** A piece's points above y cut away at y (its top lowered), kinds kept. */
function lowerTop(pc, y) {
  const pts = [], kinds = [];
  const n = pc.pts.length;
  for (let i = 0; i < n; i++) {
    const a = pc.pts[i], b = pc.pts[(i + 1) % n], ka = a.y <= y, kb = b.y <= y;
    if (ka) { pts.push(a); kinds.push(pc.kinds[i]); }
    if (ka !== kb) { const t = (y - a.y) / (b.y - a.y); pts.push(P(a.x + (b.x - a.x) * t, y)); kinds.push(ka ? 'waist' : pc.kinds[i]); }
  }
  return { pts, kinds, darts: [], notches: [], lines: [] };
}

const fields = PANTS_FIELDS.map((f) => [...f]);
/**
 * Jumpsuit (the notes: base pleated pants): the basic bodice reaching 2 below the waist, the pants 2 shorter, the two
 * sewn at the bodice's lower edge (its "join"); side and centre seams adjusted to meet.
 */
export function jumpsuit(m) {
  const pants = pleatedPants({ ...m, waistHem: val(m, 'waistHem') - 2 });
  const c = compute(m, { pattern: 1 }), e = blockEdges(c), below = () => -2;
  const darts = (...k) => k.filter((n) => c.darts[n]).flatMap((n) => dartVs(c.darts[n])); // the block's waist darts (band keeps those above the join)
  const top = (pc) => { const b = band(pc, () => 1e9, below); return { ...b, kinds: b.kinds.map((k) => (k === 'hem' ? 'join' : k)) }; };
  const pieces = [top(makePiece('Jumpsuit bodice back', e.back, 'Cut 2', BACK, { darts: darts('back') })), top(makePiece('Jumpsuit bodice front', e.front, 'Cut 1 on fold', FRONT, { darts: darts('front1', 'front2') })), ...pants.pieces];
  const steps = [...pants.steps, step('P9', 'Jumpsuit', `On the basic bodice: extend 2 below the waist (the join). Pants: the length 2 shorter (${fmtIn(val(m, 'waistHem') - 2)}). Sew the bodice's join to the pants' waist; adjust the side and centre seams to meet.`)];
  return { pieces, steps, allowances: { ...BODICE_ALLOWANCES, ...PANTS_ALLOWANCES.pants, join: 4 / 8 }, numbers: pants.numbers };
}

export const PANTS_STYLES = Object.freeze([
  { id: 'pants-pleated', name: 'Pleated pants', base: 'skirt-basic', fromNotes: true, fields, make: (b, m) => pleatedPants(m) },
  { id: 'pants-jeans', name: 'Jeans (stretch)', base: 'skirt-basic', fromNotes: true, fields, make: (b, m) => jeans(m) },
  { id: 'pants-bootleg', name: 'Bootleg jeans', base: 'pants-jeans', fromNotes: true, fields, make: (b, m) => jeans(m, { bootleg: true }) },
  { id: 'pants-jumpsuit', name: 'Jumpsuit', base: 'pants-pleated', fromNotes: true, bodice: true, fields, make: (b, m) => jumpsuit(m) },
  { id: 'pants-low-waist', name: 'Low-waist jeans', base: 'pants-jeans', fromNotes: true, fields, make: (b, m) => jeans(m, { lowWaist: true }) },
]);
