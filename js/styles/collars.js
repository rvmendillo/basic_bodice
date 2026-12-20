// Collars from the class notes: the neckline adjustment, the collar stand, the basic collar fall, the trubenized and
// sports collars (on the bodice block), and the shawl and tailored notch collars (on the blazer block). A collar is
// drafted flat: CB on the left (on the fold), CF on the right, the neck edge below.
import { roundTo } from '../calc.js';
import { flatten, neckCurve } from '../draw.js';
import { exactLength } from '../geometry.js';
import { P, dist, rotate, spreadAngle, smooth, runs, meet, crossPolyline, toward, midP } from './ops.js';
import { step, fmtIn } from './skirts.js';
import { makePiece, blockEdges, dartVs, BODICE_ALLOWANCES } from './bodice.js';
import { blazerOutlines, backNeckOf, BLAZER_ALLOWANCES, BLAZER_FIELDS } from './blazer.js';

export const STAND = 10 / 8;
export const FALL = STAND + 2 / 8;
/** Collar raise = ½ neck ÷ 15, to the eighth. */
export const collarRaise = (halfNeck) => roundTo(halfNeck / 15, 8);
/** Collar allowances: standard practice (the notes give none): 2/8 on every edge, as the neckline; none on the CB fold. */
export const COLLAR_ALLOWANCES = Object.freeze({ ...BODICE_ALLOWANCES, collar: 2 / 8 });
/** Topmost button for the blazer collars: down from the CF neck, Size 8 at the waist (standard practice). */
export const BUTTON_LEVEL = 13.5;
export const LAPEL_WIDTH = 2.5;

/** The neckline adjusted for a collar (4/8 down at CF) and ½ neck = CF neck + CB neck. */
export function adjustedNeck(c) {
  const p = c.pts, k = c.curves.neck, e = blockEdges(c);
  const FWL2 = P(p.FWL.x, p.FWL.y - 4 / 8), mark2 = P(p.frontNeckMark.x, FWL2.y), s = neckCurve(p.FNH, mark2, k);
  const frontD = [{ M: FWL2 }, { L: mark2 }, { C: [s[1], s[0], p.FNH] }], backD = [{ M: p.BNH }, { C: neckCurve(p.BNH, p.backNeckMark, k) }, { L: p.BWL }];
  const front = exactLength(frontD), back = exactLength(backD), half = front + back;
  const f = e.frontEdges, fr = runs([[[f[0][0], FWL2], 'fold'], [flatten(frontD), 'neck'], ...f.slice(2).map((x, i) => [x, ['shoulder', 'armhole', 'side', 'side', 'hem'][i]])]);
  return { front, back, half, raise: collarRaise(half), pieces: [makePiece('Bodice back', e.back, 'Cut 2', 'back', { darts: dartVs(c.darts.back) }), makePiece('Bodice front', fr, 'Cut 1 on fold', 'front', { darts: dartVs(c.darts.front1) })] };
}
const neckSteps = (n) => [
  step('N1', 'Adjust the neckline', `Mark 4/8 down from CF-neck and reshape the front neckline. Measure CF neck (${fmtIn(n.front)}) + CB neck (${fmtIn(n.back)}) = ½ neck ${fmtIn(n.half)}.`),
  step('N2', 'Collar raise', `½ neck ÷ 15 = ${fmtIn(n.half)} ÷ 15 = ${fmtIn(n.raise)}. Stand 1 2/8; fall = stand + 2/8 = 1 4/8.`),
];

/** The lower and upper edges of a collar of height `h` on ½ neck `N`, shoulder line at `xs`, raised `raise` at CF. */
function collarEdges(N, xs, raise, h) {
  const lower = smooth([P(0, -2 / 8), P(xs, 0), P(N, raise)]), n1 = lower.length - 1;
  const t = P((lower[n1].x - lower[n1 - 1].x) / dist(lower[n1], lower[n1 - 1]), (lower[n1].y - lower[n1 - 1].y) / dist(lower[n1], lower[n1 - 1]));
  const T = P(N - t.y * h, raise + t.x * h); // squared up from the raise, perpendicular to the curve
  return { lower, upper: smooth([P(0, h - 2 / 8), P(xs, h), T]), t, T, H: P(xs, 0) };
}
/** Stand: the square, the curves, and the placket (CF extended 6/8). */
function standPiece(n) {
  const { lower, upper, t, T } = collarEdges(n.half, n.back, n.raise, STAND), end = lower[lower.length - 1];
  const Le = P(end.x + t.x * 6 / 8, end.y + t.y * 6 / 8), Ue = P(T.x + t.x * 6 / 8, T.y + t.y * 6 / 8);
  const poly = runs([[lower, 'neck'], [[end, Le, Ue, T], 'collar'], [[...upper].reverse(), 'collar'], [[upper[0], lower[0]], 'fold']]);
  return makePiece('Collar stand', poly, 'Cut 2 on fold', 'front', { notches: [P(n.back, 0), end] });
}
/** Fall: as the stand at the fall height, slashed up the shoulder line and spread 2/8 at the top edge. */
function fallParts(n, h = FALL) {
  const { lower, upper, H } = collarEdges(n.half, n.back, n.raise, h);
  const ang = -spreadAngle(2 / 8, h), turn = (q) => rotate(q, H, ang);
  const L1 = lower.filter((q) => q.x <= H.x + 1e-9), L2 = lower.filter((q) => q.x >= H.x - 1e-9).map(turn);
  const U1 = upper.filter((q) => q.x <= H.x + 1e-9), U2 = upper.filter((q) => q.x >= H.x - 1e-9).map(turn);
  return { L1, L2, U1, U2, H };
}
function fallPiece(n) {
  const { L1, L2, U1, U2 } = fallParts(n);
  const poly = runs([[[...L1, ...L2.slice(1)], 'neck'], [[L2[L2.length - 1], U2[U2.length - 1]], 'collar'], [[...U2].reverse(), 'collar'], [[U2[0], ...[...U1].reverse()], 'collar'], [[U1[0], L1[0]], 'fold']]);
  return makePiece('Collar fall', poly, 'Cut 2 on fold', 'front', { notches: [L1[L1.length - 1]] });
}
/** Trubenized: the fall's CF corner drawn out to a tip (4/8 right and 6/8 down from its lower right). */
function trubenizedPiece(n) {
  const { L1, L2, U1, U2, H } = fallParts(n), X = L2[L2.length - 1], Ut = U2[U2.length - 1];
  const tip = meet(Ut, P(X.x + 4 / 8, X.y), H, P(X.x, X.y - 6 / 8));
  const poly = runs([[L1, 'neck'], [[H, tip], 'collar'], [[tip, Ut], 'collar'], [[...U2].reverse(), 'collar'], [[U2[0], ...[...U1].reverse()], 'collar'], [[U1[0], L1[0]], 'fold']]);
  return makePiece('Trubenized collar', poly, 'Cut 2 on fold', 'front', { notches: [H] });
}
/** Sports collar: a square (stand + fall high) slashed down at half the back neck and at the shoulder, spread 2/8 each. */
function sportsPiece(n) {
  const N = n.half, xs = n.back, hc = STAND + FALL, ang = -spreadAngle(2 / 8, hc);
  const h1 = P(xs / 2, 0), t1 = (q) => rotate(q, h1, ang), h2 = t1(P(xs, 0)), t2 = (q) => rotate(t1(q), h2, ang);
  const lowCF = t2(P(N, 0)), X = t2(P(N, hc)), top3 = t2(P(xs, hc));
  const tip = meet(lowCF, P(X.x + 4 / 8, X.y), top3, P(X.x, X.y + 6 / 8));
  const poly = runs([[[P(0, 0), h1, h2, lowCF], 'neck'], [[lowCF, tip, top3, t1(P(xs, hc)), t1(P(xs / 2, hc)), P(xs / 2, hc), P(0, hc)], 'collar'], [[P(0, hc), P(0, 0)], 'fold']]);
  return makePiece('Sports collar', poly, 'Cut 2 on fold', 'front', { notches: [h2] });
}
const bodiceCollar = (piece, extra) => (c) => {
  const n = adjustedNeck(c);
  return { pieces: [...n.pieces, ...(piece ? [piece(n)] : [])], steps: [...neckSteps(n), ...extra(n)], allowances: COLLAR_ALLOWANCES, neck: n };
};
const standSteps = () => [
  step('T1', 'Square', 'Vertical: the stand (1 2/8). Horizontal: ½ neckline. CB on the left (on the fold), CF on the right; the shoulder line divides them at the CB neck.'),
  step('T2', 'Lower edge', 'Mark 2/8 down at the upper and lower left (CB). At the lower right (CF) mark up the raise. Curve the lower 2/8, the shoulder line and the raise.'),
  step('T3', 'Upper edge', 'Square up 1 2/8 from the raise, perpendicular to the curve. Curve the upper 2/8, the shoulder line and the stand top.'),
  step('T4', 'Placket', 'Extend CF by 6/8. Standard practice: collar allowances 2/8 on every edge except the CB fold (the notes give none).'),
];
const fallSteps = () => [
  step('L1', 'Fall', 'Draft as the stand with the fall height (1 4/8), without the placket.'),
  step('L2', 'Spread', 'Cut; slash the shoulder line upward and spread at least 2/8 at the top edge. Allowances on all sides except CB (standard practice 2/8).'),
];

// ---- blazer collars ----
function blazerFront(c, m) {
  const p = c.pts, CF = p.FWL.x, ext = 1, b = m.buttonLevel ?? BUTTON_LEVEL, btnY = p.FWL.y - b;
  if (!(btnY > p.CFHem.y + 1 && btnY < p.FWL.y - 1)) throw new Error(`Top button (${fmtIn(b)}) must be between 1" below the CF neck and 1" above the hem.`);
  return { p, CF, ext, btnY, hemExt: P(CF + ext, p.CFHem.y), e: c.edges.front };
}
const frontRest = (e) => e.slice(2); // shoulder to hem
function shawl(c, m) {
  const { p, CF, ext, btnY, hemExt, e } = blazerFront(c, m), nb = backNeckOf(c);
  const u = P((p.FNH.x - p.FSP.x) / dist(p.FSP, p.FNH), (p.FNH.y - p.FSP.y) / dist(p.FSP, p.FNH));
  const A = P(p.FNH.x + u.x * STAND, p.FNH.y + u.y * STAND), B = P(A.x + u.x * FALL, A.y + u.y * FALL), C = P(CF + ext, btnY + 3 / 8);
  const D = toward(A, P(2 * A.x - C.x, 2 * A.y - C.y), nb), r = P((A.x - C.x) / dist(A, C), (A.y - C.y) / dist(A, C));
  const left = P(-r.y, r.x).x < 0 ? P(-r.y, r.x) : P(r.y, -r.x), xP = P(D.x + left.x * 4 / 8, D.y + left.y * 4 / 8);
  const E = P(xP.x + left.x * STAND, xP.y + left.y * STAND), F = P(xP.x - left.x * FALL, xP.y - left.y * FALL);
  const front = runs([[[hemExt, C], 'cf'], [smooth([C, B, F]), 'lapel'], [[F, xP, E], 'collar'], [[E, p.FNH], 'neck'], ...frontRest(e), [[e[7][0][1], hemExt], 'hem']]);
  const o = blazerOutlines(c);
  return {
    pieces: [makePiece('Blazer back', o.back, 'Cut 2', 'back', { darts: dartVs(c.darts.back) }), makePiece('Front with shawl collar', front, 'Cut 2', 'front', { darts: dartVs(c.darts.front1), notches: [C, p.FNH], lines: [[C, D]] })],
    steps: [
      step('H1', 'CF extension', 'Extend CF by 1" (6/8 or 1"; 3" double-breasted). Extend the shoulder line from the shoulder-neck point.'),
      step('H2', 'Stand and fall', 'From the shoulder-neck point, 1 2/8 along the extended shoulder = A (stand); from A, 1 4/8 = B (fall).'),
      step('H3', 'Break point', `The topmost button on CF (${fmtIn(m.buttonLevel ?? BUTTON_LEVEL)} below the CF neck); 3/8 up, square right to the extension = C.`),
      step('H4', 'Back neckline', `Measure the CB neckline: ${fmtIn(nb)}.`),
      step('H5', 'Roll line', 'Roll line A–C, extended at A by the back neckline = D.'),
      step('H6', 'Tilt', 'Square left 4/8 from D, perpendicular to the roll line = x; connect x–A.'),
      step('H7', 'Collar CB', 'From x square left 1 2/8 = E; connect E to the shoulder-neck point. From x square right 1 4/8 = F.'),
      step('H8', 'Collar edge', 'Curve F, B and C. Standard practice: collar edges 2/8.'),
    ],
    allowances: BLAZER_ALLOWANCES,
  };
}
function notch(c, m) {
  const { p, CF, ext, btnY, hemExt, e } = blazerFront(c, m), nb = backNeckOf(c), w = m.lapelWidth ?? LAPEL_WIDTH, sl = c.x.sl;
  const X = P(CF + ext, btnY + 3 / 8);
  const dy = p.FNH.y - c.pts.fslY, A = P(p.FNH.x + Math.sqrt(sl * sl - dy * dy), c.pts.fslY);
  const S = toward(p.FNH, A, STAND), neck = e[1][0];
  const Nr = crossPolyline(X, S, neck) ?? S, Y = toward(Nr, X, 1);
  const d = P((X.x - Y.x) / dist(X, Y), (X.y - Y.y) / dist(X, Y)), l = P(d.y, -d.x).x < 0 ? P(d.y, -d.x) : P(-d.y, d.x);
  const Z = P(Y.x + d.x * 12 / 8 + l.x * w, Y.y + d.y * 12 / 8 + l.y * w), Zp = P(Y.x + d.x * 12 / 8 - l.x * w, Y.y + d.y * 12 / 8 - l.y * w);
  const a12 = toward(Y, P(2 * Y.x - Zp.x, 2 * Y.y - Zp.y), 10 / 8), b12 = toward(Y, P(2 * Y.x - Z.x, 2 * Y.y - Z.y), 10 / 8), Bp = midP(a12, b12);
  const newNeck = nb + dist(p.FNH, a12), Cp = P(Bp.x - d.x * newNeck, Bp.y - d.y * newNeck), Dp = P(Cp.x - l.x * STAND, Cp.y - l.y * STAND);
  const diff = 3 / 8; // collar edge − old CB neckline: the ease (standard practice reading of steps 17–18)
  const E = circles(b12, newNeck, Dp, diff) ?? toward(b12, Dp, newNeck);
  const v = P((E.x - b12.x) / dist(b12, E), (E.y - b12.y) / dist(b12, E)), n = P(-v.y, v.x).x < 0 ? P(-v.y, v.x) : P(v.y, -v.x);
  const F = P(E.x + n.x * (STAND + FALL), E.y + n.y * (STAND + FALL)), G = P(b12.x + n.x * w, b12.y + n.y * w);
  const front = runs([[[hemExt, X], 'cf'], [[X, Zp, a12], 'lapel'], [[a12, p.FNH], 'neck'], ...frontRest(e), [[e[7][0][1], hemExt], 'hem']]);
  const collar = runs([[[b12, E], 'neck'], [[E, F], 'fold'], [[F, G, b12], 'collar']]);
  const o = blazerOutlines(c);
  return {
    pieces: [
      makePiece('Blazer back', o.back, 'Cut 2', 'back', { darts: dartVs(c.darts.back) }),
      makePiece('Front with lapel', front, 'Cut 2', 'front', { darts: dartVs(c.darts.front1), notches: [X, a12], lines: [[X, Y]] }),
      makePiece('Notch collar', collar, 'Cut 2 on fold', 'back', { notches: [b12] }),
    ],
    steps: [
      step('O1', 'CF extension', 'Extend CF by 1".'),
      step('O2', 'Top button', `The topmost button, ${fmtIn(m.buttonLevel ?? BUTTON_LEVEL)} below the CF neck.`),
      step('O3', 'Break point', '3/8 up from the button, square to the extension = X.'),
      step('O4', 'Shoulder line', `Extend FSL toward CF. From FNH square down the shoulder length (${fmtIn(sl)}) until it touches it = A.`),
      step('O5', 'CB', 'Square down CB on the traced upper back.'),
      step('O6', 'Stand, fall, ease', 'Stand 1 2/8 from the neck point toward A; fall 1 4/8; ease 3/8.'),
      step('O7', 'Roll line', 'Roll line from X to the stand.'),
      step('O8', 'Lapel', `Topmost lapel point 1" down from where the roll line meets the neckline = Y. Lapel width: 1 4/8 down from Y, square left ${fmtIn(w)} perpendicular to the roll line = Z. Z–X straight; Y–Z straight.`),
      step('O9', 'Copy the lapel', 'Copy the lapel across the roll line.'),
      step('O10', 'Lapel extension', 'Extend both topmost lapel points by 1 2/8 following the slant: 12a (left; connect to the shoulder-neck point) and 12b. 12a–12b meets the roll line at B.'),
      step('O11', 'Collar neckline', `New neckline: CB-neck to 12a = ${fmtIn(newNeck)}. From B extend the roll line by it = C; from C square right 1 2/8 = D.`),
      step('O12', 'Tilt', 'Collar edge − old CB neckline = the difference (the 3/8 ease, standard practice). Arc from D with that radius; from 12b square up the new neckline until the arc = E.'),
      step('O13', 'Collar', 'Arc from E with radius stand + fall (2 6/8) = F; connect E–F (CB, on the fold). The collar runs from the collar edge to the lapel width (standard practice: the lapel width at 12b). Pattern correction: slash and spread the back neck by 2/8 if the curve is not smooth.'),
    ],
    allowances: BLAZER_ALLOWANCES,
  };
}
/** Where circle (a, ra) meets circle (b, rb), the meeting point farther right (null if they do not meet). */
function circles(a, ra, b, rb) {
  const d = dist(a, b);
  if (d > ra + rb || d < Math.abs(ra - rb)) return null;
  const k = (ra * ra - rb * rb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, ra * ra - k * k));
  const m0 = P(a.x + (b.x - a.x) * k / d, a.y + (b.y - a.y) * k / d), o = P(-(b.y - a.y) / d * h, (b.x - a.x) / d * h);
  const p1 = P(m0.x + o.x, m0.y + o.y), p2 = P(m0.x - o.x, m0.y - o.y);
  return p1.x >= p2.x ? p1 : p2;
}

const [BLAZER_LEN] = BLAZER_FIELDS;
export const COLLAR_STYLES = Object.freeze([
  { id: 'collar-neckline', name: 'Neckline adjustment', base: 'bodice-basic', fromNotes: true, make: bodiceCollar(null, () => []) },
  { id: 'collar-stand', name: 'Collar stand', base: 'collar-neckline', fromNotes: true, make: bodiceCollar(standPiece, standSteps) },
  { id: 'collar-fall', name: 'Basic collar fall', base: 'collar-stand', fromNotes: true, make: bodiceCollar(fallPiece, () => [...standSteps().slice(0, 3), ...fallSteps()]) },
  { id: 'collar-trubenized', name: 'Trubenized collar', base: 'collar-fall', fromNotes: true, make: bodiceCollar(trubenizedPiece, () => [...standSteps().slice(0, 3), ...fallSteps(), step('U1', 'Tip', 'Lower right = X; from X square right 4/8 and down 6/8. The tip: the topmost CF collar through the 4/8 mark, extended; the slashed shoulder line through the 6/8 mark, extended. Pair it with a stand.')]) },
  { id: 'collar-sports', name: 'Sports collar', base: 'collar-neckline', fromNotes: true, make: bodiceCollar(sportsPiece, () => [
    step('R1', 'Square', 'Vertical: the collar (standard practice: stand + fall, 2 6/8). Horizontal: ½ neckline.'),
    step('R2', 'Spread', 'Divide CB-neck to the shoulder in 2 and square up; cut; slash the dividing and shoulder lines downward and spread at least 2/8.'),
    step('R3', 'Tip', 'Upper right = X; from X square right 4/8 and up 6/8. The tip: the lower CF collar through 4/8, the slashed shoulder line through 6/8.'),
  ]) },
  { id: 'collar-shawl', name: 'Shawl collar', base: 'blazer-basic', fromNotes: true, blazer: true, make: shawl, fields: [BLAZER_LEN, ['buttonLevel', 'Top button below CF neck', BUTTON_LEVEL]] },
  { id: 'collar-notch', name: 'Tailored notch collar', base: 'blazer-basic', fromNotes: true, blazer: true, make: notch, fields: [BLAZER_LEN, ['buttonLevel', 'Top button below CF neck', BUTTON_LEVEL], ['lapelWidth', 'Lapel width', LAPEL_WIDTH]] },
]);
export { circles as _circles };
