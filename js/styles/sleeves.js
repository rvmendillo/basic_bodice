// Sleeves from the class notes: the basic sleeve block (loose or fitted), the basic blazer sleeve (the same on the
// blazer's armhole) and the tailored two-piece sleeve. The armhole and its depth are measured on the drafted bodice or
// blazer. Sleeve coordinates: the top of the centre line at (W/2, 0), y up, the back (elbow) on the left.
import { armholePath } from '../draw.js';
import { exactLength } from '../geometry.js';
import { P, dist, smooth, runs, pointAlong, polyLen, squareOff } from './ops.js';
import { step, fmtIn } from './skirts.js';
import { makePiece } from './bodice.js';
import { BLAZER_FIELDS } from './blazer.js';

/** Standard practice values (the notes leave them to the student): sleeve length and cuff for Size 8. */
export const SLEEVE_LENGTH = 22.5;
export const CUFF = 10;
/** The notes' sleeve allowances: armhole 3/8, side 4/8, hem 1 2/8 with a vent or 4/8 ribbed or with a cuff. */
export const SLEEVE_ALLOWANCES = Object.freeze({ armhole: 3 / 8, side: 4 / 8, hem: 4 / 8 });
export const BLAZER_SLEEVE_ALLOWANCES = Object.freeze({ armhole: 3 / 8, side: 4 / 8, hem: 10 / 8 });

/** The armhole of a drafted bodice or blazer: front A (shoulder tip to chest), front B (chest to USL), back A and B, depth. */
export function armholeOf(c) {
  let front, back;
  const p = c.pts;
  if (c.arms) ({ front, back } = c.arms);
  else {
    const u = c.stages.frontUSL, k = c.curves.armTension;
    front = armholePath(p.FSP, p.frontShoulderGuide, p.FC, u.arm.mark, u.guide, u.top, k);
    back = armholePath(p.BSP, p.backShoulderGuide, p.BC, p.backArmMark, p.backUSLGuide, p.backUSLTop, k);
  }
  const split = (d) => [exactLength(d.slice(0, 3)), exactLength([{ M: d[2].C[2] }, ...d.slice(3)])];
  const [fA, fB] = split(front), [bA, bB] = split(back);
  const tip = (d) => d[0].M, usl = (d) => d[d.length - 1].L;
  const depth = (tip(front).y + tip(back).y) / 2 - (usl(front).y + usl(back).y) / 2;
  return { fA, fB, bA, bB, total: fA + fB + bA + bB, depth };
}

/** The crown from a crown point up to a 6/8 mark at the top, arriving level (a cubic, 12 spans). */
function crown(a, b) {
  const c1 = P(a.x + (b.x - a.x) * 0.25, a.y + (b.y - a.y) * 0.6), c2 = P(b.x - (b.x - a.x) * 0.45, b.y);
  return Array.from({ length: 13 }, (_, i) => {
    const t = i / 12, u = 1 - t;
    return P(u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x, u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y);
  });
}
/** The basic sleeve block on armhole `a`: width ¾ (loose) or 7/10 (fitted) of the armhole, AAHD 5/6 of its depth. */
export function sleeveBlock(a, m, fit = 'loose') {
  const L = m.sleeveLength ?? SLEEVE_LENGTH, cuff = m.cuff ?? CUFF;
  const W = (fit === 'fitted' ? 7 / 10 : 3 / 4) * a.total, A = (5 / 6) * a.depth;
  if (!(L > A)) throw new Error(`Sleeve Length (${fmtIn(L)}) must be longer than the armhole depth AAHD (${fmtIn(A)}).`);
  if (!(cuff < W)) throw new Error(`Cuff (${fmtIn(cuff)}) must be narrower than the sleeve width (${fmtIn(W)}).`);
  const q = W / 4;
  const GL = P(3 / 8, -A), GR = P(W - 3 / 8, -A), E = P(q, -A + (2 / 3) * A), B = P(3 * q, -A + A / 2);
  const below = (z, y0) => z.y < y0;
  const e = squareOff(GL, E, 3 / 8, (z) => below(z, GL.y + (E.y - GL.y) * (z.x - GL.x) / (E.x - GL.x)));
  const b = squareOff(B, GR, 6 / 8, (z) => below(z, B.y + (GR.y - B.y) * (z.x - B.x) / (GR.x - B.x)));
  const CL = P(2 * q - 6 / 8, 0), CT = P(2 * q, 0), CR = P(2 * q + 6 / 8, 0);
  const capL = smooth([GL, e, E]), capT = [...crown(E, CL), CT, ...crown(B, CR).reverse()], capR = smooth([B, b, GR]);
  const SL = P(0, -A), SR = P(W, -A), HL = P(2 * q - cuff / 2, -L), HR = P(2 * q + cuff / 2, -L);
  const cap = [SL, ...capL, ...capT.slice(1), ...capR.slice(1), SR]; // back side seam to front side seam over the crown
  // notches, measured along the cap from each side seam
  const back = cap, front = [...cap].reverse();
  const nF = pointAlong(front, a.fB + 2 / 8), nB = pointAlong(back, a.bB + 2 / 8);
  const c1 = polyLen(front) - (a.fA + a.fB + 2 / 8), c2 = a.bA + a.bB + 2 / 8; // both from the back side seam
  const nC = pointAlong(back, (c1 + c2) / 2);
  const poly = runs([[[HL, HR], 'hem'], [[HR, SR], 'side'], [[SR, ...front.slice(1)], 'armhole'], [[SL, HL], 'side']]);
  return { poly, W, A, L, cuff, q, cap, capT, capL, capR, E, B, CT, notches: [nF, nB, nC], fit };
}
const blockSteps = (a, s) => [
  step('V1', 'Total armhole', `Front A (shoulder tip to chest) ${fmtIn(a.fA)} + front B (chest to USL) ${fmtIn(a.fB)} + back A ${fmtIn(a.bA)} + back B ${fmtIn(a.bB)} = ${fmtIn(a.total)}, measured on the pattern.`),
  step('V2', 'Pattern armhole depth', `From the midpoint of the two shoulder tips to the midpoint of the two USLs: ${fmtIn(a.depth)}.`),
  step('V3', 'Width and AAHD', `${s.fit === 'fitted' ? 'Fitted: 7/10' : 'Loose: ¾'} of the armhole = ${fmtIn(s.W)}. AAHD = 5/6 of the armhole depth = ${fmtIn(s.A)}.`),
  step('V4', 'Square', `Lower left square: vertical the sleeve length (${fmtIn(s.L)}), horizontal the sleeve width. Divide it into 4: side seam, elbow line, centre line, armbend line, side seam.`),
  step('V5', 'AAHD', 'Mark the AAHD down from the top of the centre line; square left and right. Curve guide: mark in 3/8 from both side seams along it.'),
  step('V6', 'Elbow crown', `2/3 AAHD (${fmtIn((2 / 3) * s.A)}) up from AAHD along the elbow line. Connect to the 3/8 mark straight; at halfway square down 3/8; curve through the three points.`),
  step('V7', 'Armbend crown', `½ AAHD (${fmtIn(s.A / 2)}) up along the armbend line, the same way, squaring down 6/8.`),
  step('V8', 'Centre crown', 'Mark out 6/8 on both sides of the top of the centre line; connect to the crowns by curve.'),
  step('V9', 'Cuff', `Half the cuff (${fmtIn(s.cuff / 2)}) each side of the centre at the hem; connect to the AAHD at the side seams straight.`),
  step('V10', 'Notches', 'Front: front B + 2/8 from the side seam toward the armbend crown. Back: back B + 2/8 toward the elbow crown. Centre: front A + B + 2/8 from the front and back A + B + 2/8 from the back; the notch is halfway between the two marks.'),
];
const lines4 = (s) => [1, 2, 3].map((i) => [P(i * s.q, 0), P(i * s.q, -s.L)]);

function basicSleeve(c, m, fit, blazer) {
  const a = armholeOf(c), s = sleeveBlock(a, m, fit);
  const name = blazer ? 'Blazer sleeve' : 'Sleeve';
  return {
    pieces: [makePiece(name, s.poly, 'Cut 2', 'front', { notches: s.notches, lines: lines4(s) })],
    steps: [...blockSteps(a, s), step('V11', 'Allowances', `Armhole 3/8, side 4/8, hem ${blazer ? '1 2/8 (with a vent)' : '4/8 (ribbed or with a cuff)'}.`)],
    allowances: blazer ? BLAZER_SLEEVE_ALLOWANCES : SLEEVE_ALLOWANCES, armhole: a,
  };
}

/** Points of an open polyline (monotone in x) from x0 to x1, the ends cut in. */
function spanX(pts, x0, x1) {
  const at = (X) => {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if ((a.x - X) * (b.x - X) <= 0 && a.x !== b.x) return P(X, a.y + (b.y - a.y) * (X - a.x) / (b.x - a.x));
    }
    throw new Error('The sleeve crown is too narrow for the 6/8 marks: check the armhole.');
  };
  return [at(x0), ...pts.filter((q) => q.x > x0 && q.x < x1), at(x1)];
}
const mirror = (pts, X) => pts.map((q) => P(2 * X - q.x, q.y));

/** Tailored two-piece sleeve from the basic blazer sleeve: top sleeve and under sleeve. */
function tailored(c, m) {
  const a = armholeOf(c), s = sleeveBlock(a, m, 'loose'), q = s.q, W = s.W, L = s.L, el = 11;
  if (!(L > el + 1)) throw new Error(`Sleeve Length (${fmtIn(L)}) must be longer than the elbow level (11") + 1".`);
  // the crown traced with the elbow and armbend lines folded (side seams to the centre)
  const ext = 6 / 8;
  const topCap = spanX(s.cap, q - ext, 3 * q + ext); // the top sleeve: 6/8 past the elbow and armbend lines on the crown
  const under = [...mirror([P(0, -s.A), ...s.capL], q).reverse(), ...mirror([...s.capR, P(W, -s.A)], 3 * q).reverse()];
  const underCap = spanX(under.sort((u, v) => u.x - v.x), q + ext, 3 * q - ext);
  const A = P(q + 12 / 8, -L), Bk = P(q, -el), dir = P((Bk.x - A.x) / dist(A, Bk), (Bk.y - A.y) / dist(A, Bk)), right = P(dir.y, -dir.x);
  const cuff = s.cuff, C = P(A.x + right.x * cuff / 2, A.y + right.y * cuff / 2), D = P(3 * q - 4 / 8, -el);
  const t = P((C.x - A.x) / dist(A, C), (C.y - A.y) / dist(A, C)), o = (z, k) => P(z.x + t.x * k, z.y + t.y * k), h = (z, k) => P(z.x + k, z.y);
  const AL = o(A, -ext), AR = o(A, ext), CL = o(C, -ext), CR = o(C, ext), BL = h(Bk, -ext), BR = h(Bk, ext), DL = h(D, -ext), DR = h(D, ext);
  const seamTL = smooth([AL, BL, topCap[0]]), seamTR = smooth([CR, DR, topCap[topCap.length - 1]]);
  const seamUL = smooth([AR, BR, underCap[0]]), seamUR = smooth([CL, DL, underCap[underCap.length - 1]]);
  const topPoly = runs([[[AL, CR], 'hem'], [seamTR, 'side'], [[...topCap].reverse(), 'armhole'], [[...seamTL].reverse(), 'side']]);
  const underPoly = runs([[[AR, CL], 'hem'], [seamUR, 'side'], [[...underCap].reverse(), 'armhole'], [[...seamUL].reverse(), 'side']]);
  const steps = [
    ...blockSteps(a, s),
    step('W1', 'Trace the crown', 'Cut the whole sleeve but leave 2" at the hem. Fold the elbow and armbend lines so the side seams touch the centre; trace the crown.'),
    step('W2', 'Crown marks', 'Open; mark the topmost 6/8 on both sides of the armbend and elbow crowns.'),
    step('W3', 'Elbow level', 'Standard 11" down from the top of the centre line; square left and right.'),
    step('W4', 'Tilt', 'From the elbow line at the hem mark 1 4/8 toward the centre = A; connect A to the elbow level on the elbow line = B.'),
    step('W5', 'Cuff', `Standard 10" for a blazer (${fmtIn(cuff)} here): square right ½ cuff perpendicular to the slanted line from A = C. Square out at least 1" from A and C (the vent).`),
    step('W6', 'New armbend line', 'At the elbow level, 4/8 toward the centre = D; connect D–C.'),
    step('W7', 'Marks', 'Mark out 6/8 on both sides of A, B, C and D.'),
    step('W8', 'Top and under sleeve', 'Connect the 6/8 marks A–B and C–D straight, and B and D to the topmost 6/8 marks at the crown by curve: the top sleeve (outer marks) and the under sleeve (inner marks). Allowances: armhole 3/8, side 4/8, hem 1 2/8 (with a vent).'),
  ];
  return {
    pieces: [
      makePiece('Top sleeve', topPoly, 'Cut 2', 'front', { notches: [BL, DR] }),
      makePiece('Under sleeve', underPoly, 'Cut 2', 'back', { notches: [BR, DL] }),
    ],
    steps, allowances: BLAZER_SLEEVE_ALLOWANCES, armhole: a,
  };
}

export const SLEEVE_FIELDS = [['sleeveLength', 'Sleeve length', SLEEVE_LENGTH], ['cuff', 'Cuff', CUFF]];
export const SLEEVE_STYLES = Object.freeze([
  { id: 'sleeve-basic', name: 'Basic sleeve block (loose)', base: 'bodice-basic', fromNotes: true, make: (c, m) => basicSleeve(c, m, 'loose', false), fields: SLEEVE_FIELDS },
  { id: 'sleeve-basic-fitted', name: 'Basic sleeve block (fitted)', base: 'bodice-basic', fromNotes: true, make: (c, m) => basicSleeve(c, m, 'fitted', false), fields: SLEEVE_FIELDS },
  { id: 'sleeve-blazer', name: 'Basic blazer sleeve block', base: 'blazer-basic', fromNotes: true, blazer: true, make: (c, m) => basicSleeve(c, m, 'loose', true), fields: [...BLAZER_FIELDS, ...SLEEVE_FIELDS] },
  { id: 'sleeve-tailored', name: 'Tailored two-piece sleeve', base: 'sleeve-blazer', fromNotes: true, blazer: true, make: tailored, fields: [...BLAZER_FIELDS, ...SLEEVE_FIELDS] },
]);
export const _test = { spanX };
