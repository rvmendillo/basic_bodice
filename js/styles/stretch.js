// Stretch fabrics from the class notes (story 10.8): I. the bias bodice block (exact measurements, no allowance for
// movement), II. the fitted sleeve block, III. the one-piece swimsuit on the bias block (full, cheeky and Brazilian
// backs), and the butterfly (Filipiniana) sleeve. Coordinates: inches, y up, the waist at 0. The bias block is drafted
// as its own two pieces: the back with CB at x = 0 and the front with CF at x = 0, the side seams toward +x.
import { P, dist, smooth, untag } from './ops.js';
import { step, fmtIn, BACK, FRONT } from './skirts.js';
import { sleeveBlock } from './sleeves.js';
import { compute } from '../calc.js';

const A = (o) => Object.freeze(o);
export const STRETCH_ALLOWANCES = A({
  bodice: A({ neck: 2 / 8, shoulder: 4 / 8, armhole: 3 / 8, side: 4 / 8, cb: 4 / 8, hem: 4 / 8, leg: 4 / 8, crotch: 4 / 8 }),
  sleeve: A({ armhole: 3 / 8, side: 4 / 8, hem: 4 / 8 }),
  butterfly: A({ armhole: 4 / 8, side: 4 / 8, hem: 10 / 8 }),
});

const curve = (...pts) => smooth(pts, 6);
function pieceOf(name, runs, cut, color) {
  const pts = [], kinds = [];
  for (const [kind, list] of runs) for (const q of list) { if (pts.length && dist(pts[pts.length - 1], q) < 1e-9) { kinds[kinds.length - 1] = kind; continue; } pts.push(q); kinds.push(kind); } // a shared point: the edge leaving it is this run's
  if (dist(pts[0], pts[pts.length - 1]) < 1e-9) { pts.pop(); kinds.pop(); }
  return { name, pts, kinds, cut, color, darts: [], notches: [], lines: [] };
}

/** The notes' adjustments of the exact measurements for a bias (stretch) bodice. */
export function biasMeasures(m) {
  return {
    fwl: m.frontWaistLength - 1, bwl: m.backWaistLength - 4 / 8, neck: m.neckline - 4 / 8, bp: m.bustPoint - 2 / 8, whl: m.waistHipLevel - 4 / 8,
    frontBust: m.bust / 4 + 2 / 8, backBust: m.bust / 4 - 2 / 8, frontWaist: m.waist / 4 + 2 / 8, backWaist: m.waist / 4 - 2 / 8,
    frontHip: m.hip / 4 - 2 / 8, backHip: m.hip / 4 + 2 / 8,
    frontChest: m.frontChest, backChest: m.backChest, bustDistance: m.bustDistance, shoulder: m.shoulderLength,
  };
}

/** I. The bias bodice block: the back and front lines, from the waist down to the hip. `side`: the side seams in by. */
export function biasBlock(m, side = 0) {
  const b = biasMeasures(m), usl = 7.5;
  if (!(b.fwl > usl && b.bwl > usl)) throw new Error('The waist lengths must be longer than the underarm side length.');
  // FRONT (CF at x = 0)
  const fTop = b.fwl, fnw = 2 + 7 / 8, fnh = 2 + 4 / 8, neckF = P(fnw, fTop), cfNeck = P(0, fTop - fnh);
  const fShoulderY = fTop - 1, fTip = P(fnw + Math.sqrt(Math.max(0, b.shoulder ** 2 - 1)), fShoulderY);
  // the bust line where the block puts it for these (adjusted) lengths; the chest line halfway up to the FWL
  const bustY = compute({ ...m, frontWaistLength: b.fwl, backWaistLength: b.bwl, bustPoint: b.bp, neckline: b.neck }, { pattern: 1 }).summary.bustY;
  const chestY = (fTop + bustY) / 2;
  const fBust = P(b.frontBust - side, bustY), fWaist = P(b.frontWaist - side, 0), fHip = P(b.frontHip - side, -b.whl);
  const fUSL = P(b.frontBust - side, usl), fChest = P(b.frontChest / 2, chestY);
  const front = { neck: curve(neckF, P(fnw * 0.55, fTop - fnh * 0.55), cfNeck), tip: fTip, usl: fUSL, chest: fChest, bust: fBust, waist: fWaist, hip: fHip, top: fTop, cf: cfNeck, neckPt: neckF, bustY, chestY, bp: P(b.bustDistance / 2, bustY) };
  // BACK (CB at x = 0)
  const bTop = b.bwl, bnw = 3 + 1 / 8, bnh = 1 + 5 / 8, neckB = P(bnw, bTop), cbNeck = P(0, bTop - bnh);
  const bChestY = (bTop + bustY) / 2, bTipY = Math.min(bTop - 0.5, bChestY + 3 + 7 / 8);
  const bTip = P(bnw + Math.sqrt(Math.max(0, b.shoulder ** 2 - (bTop - bTipY) ** 2)), bTipY);
  const back = { neck: curve(neckB, P(bnw * 0.6, bTop - bnh * 0.3), cbNeck), tip: bTip, usl: P(b.backBust - side, usl), chest: P(b.backChest / 2, bChestY), bust: P(b.backBust - side, bustY), waist: P(b.backWaist - side, 0), hip: P(b.backHip - side, -b.whl), top: bTop, cb: cbNeck, neckPt: neckB };
  return { b, front, back, usl };
}
/** The armhole: shoulder tip, chest mark and USL by curve (angular above the bust, 3/8 guide). */
const armhole = (h) => curve(h.tip, h.chest, P(h.chest.x + (h.usl.x - h.chest.x) * 0.55, h.usl.y + (h.chest.y - h.usl.y) * 0.3), h.usl);
/** The side seam: the USL straight to the bust line, then in to the waist and out to the hip by curve. */
const side = (h, end = h.hip) => [h.usl, ...curve(h.bust, h.waist, end)];

function biasPieces(m) {
  const k = biasBlock(m), f = k.front, bk = k.back;
  const back = pieceOf('Bias back', [
    ['cb', [P(0, bk.hip.y), bk.cb]], ['neck', [...bk.neck].reverse()], ['shoulder', [bk.neckPt, bk.tip]],
    ['armhole', armhole(bk)], ['side', side(bk)], ['hem', [bk.hip, P(0, bk.hip.y)]],
  ], 'Cut 2 (bias)', BACK);
  const front = pieceOf('Bias front', [
    ['fold', [P(0, f.hip.y), f.cf]], ['neck', [...f.neck].reverse()], ['shoulder', [f.neckPt, f.tip]],
    ['armhole', armhole(f)], ['side', side(f)], ['hem', [f.hip, P(0, f.hip.y)]],
  ], 'Cut 1 on fold (bias)', FRONT);
  front.notches = [f.bp];
  const b = k.b;
  const steps = [
    step('S1', 'Measurements for stretch', `Exact measurements, no allowance for movement. FWL ${fmtIn(b.fwl)} (−1), BWL ${fmtIn(b.bwl)} (−4/8), neckline ${fmtIn(b.neck)} (−4/8), bust point ${fmtIn(b.bp)} (−2/8), waist–hip level ${fmtIn(b.whl)} (−4/8).`),
    step('S2', 'Quarters', `Bust: front ${fmtIn(b.frontBust)} (¼ + 2/8), back ${fmtIn(b.backBust)} (¼ − 2/8). Waist: front ${fmtIn(b.frontWaist)}, back ${fmtIn(b.backWaist)}. Hip: front ${fmtIn(b.frontHip)} (¼ − 2/8), back ${fmtIn(b.backHip)} (¼ + 2/8).`),
    step('S3', 'Hip, waist, BWL and FWL', 'Draw the hip line, the waist line above it at the waist–hip level, and the BWL and FWL up from the waist.'),
    step('S4', 'Front neckline and shoulder', 'Front neckline width 2 7/8, height 2 4/8, curved with a 3/8 guide. Front shoulder level 1 below the neck point; shoulder length 4 6/8, 3/8 guide.'),
    step('S5', 'Bust line', `½ bust distance ${fmtIn(b.bustDistance / 2)}, bust point ${fmtIn(b.bp)} down; back bust ${fmtIn(b.backBust)}, front bust ${fmtIn(b.frontBust)}.`),
    step('S6', 'Back neckline, chest and shoulder', `Back neckline width 3 1/8, height 1 5/8. Chest line halfway between the BWL and the bust line: ½ back chest ${fmtIn(b.backChest / 2)}, ½ front chest ${fmtIn(b.frontChest / 2)}. Back shoulder level 3 7/8 above the back chest; shoulder 4 6/8.`),
    step('S7', 'Underarm side length, waist and armhole', 'USL 7 4/8 up from the waist (angular above the bust, 3/8 guide). Reshape the waist. Armhole: shoulder, chest mark and USL by curve.'),
  ];
  return { pieces: [back, front], steps, allowances: STRETCH_ALLOWANCES.bodice, block: k };
}

/** II. The fitted sleeve: armhole 15, AAHD 6 at Size 8, width 7/10 of the armhole, long sleeve 22, cuff 6 4/8. */
function fittedSleeve(m) {
  const total = m.armhole ?? 15, aahd = m.aahd ?? 6;
  const half = total / 4, a = { fA: half, fB: half, bA: half, bB: half, total, depth: aahd / (5 / 6) };
  const s = sleeveBlock(a, { sleeveLength: m.sleeveLength ?? 22, cuff: m.cuff ?? 6.5 }, 'fitted');
  const pc = { name: 'Stretch sleeve', ...untag(s.poly), cut: 'Cut 2', color: FRONT, darts: [], notches: s.notches, lines: [] };
  const steps = [
    step('T1', 'Sleeve measures', `Armhole ${fmtIn(total)}, AAHD ${fmtIn(aahd)}; width 7/10 × armhole = ${fmtIn(s.W)}; long sleeve ${fmtIn(s.L)}.`),
    step('T2', 'Square and crowns', 'Square divided in 4 (side seam, elbow, centre, armbend, side seam); 3/8 in at the side seams along AAHD. Elbow crown ⅔ AAHD, halfway 3/8 square; armbend crown ½ AAHD, halfway 4/8; centre crown 6/8 both sides.'),
    step('T3', 'Cuff', `Cuff ${fmtIn(s.cuff)}, half each side of the centre at the hem, joined to the AAHD. Or a zipper at the cuff.`),
  ];
  return { pieces: [pc], steps, allowances: STRETCH_ALLOWANCES.sleeve };
}

/** III. The one-piece swimsuit on the bias block; `cut`: 'full' | 'cheeky' | 'brazilian' (the back). */
export const SWIM_CUTS = A({ full: A({ line: 4, F: 1 + 6 / 8, B: 1 + 2 / 8 }), cheeky: A({ line: 3, F: 1, B: 6 / 8 }), brazilian: A({ line: 3, F: 3 / 8, B: 5 / 8 }) });
function swimsuit(m, cut = 'full') {
  const k = biasBlock(m, 4 / 8), f = k.front, bk = k.back, X = -(m.crotchLength ?? 9.5);
  const fh = m.swimFrontHip ?? 8 + 1 / 8, bh = m.swimBackHip ?? 9 + 1 / 8, cw = 1 + 2 / 8, c = SWIM_CUTS[cut];
  const sideCut = (h) => P(h.waist.x, -c.line); // the leg's cut line on the side seam
  // FRONT: X the crotch length down CF; Y ¼ new front hip below; A the crotch width; C up 2 from the hip, ½ front hip
  // in; D ¼ front hip from CF at the hip. A–D straight; cut line, C, D by curve.
  const Y = P(0, X - fh / 4), Af = P(cw, Y.y), C = P(fh / 2, -k.b.whl + 2), D = P(fh / 4, -k.b.whl);
  const front = pieceOf('Swimsuit front', [
    ['fold', [Y, f.cf]], ['neck', [...f.neck].reverse()], ['shoulder', [f.neckPt, f.tip]], ['armhole', armhole(f)],
    ['side', side(f, sideCut(f))], ['hem', curve(sideCut(f), C, D).concat([Af])], ['crotch', [Af, Y]],
  ], 'Cut 1 on fold', FRONT);
  // BACK: B ½ back hip below X; E ½ back hip from CB at the hip; F the back cut line. B–F straight; cut line, E, F curved.
  const Bb = P(0, X - bh / 2), Bw = P(c.B, Bb.y), E = P(bh / 2, -k.b.whl), F = P(c.F, (Bb.y + E.y) / 2);
  const back = pieceOf('Swimsuit back', [
    ['cb', [Bb, bk.cb]], ['neck', [...bk.neck].reverse()], ['shoulder', [bk.neckPt, bk.tip]], ['armhole', armhole(bk)],
    ['side', side(bk, sideCut(bk))], ['hem', curve(sideCut(bk), E, F).concat([Bw])], ['crotch', [Bw, Bb]],
  ], 'Cut 2', BACK);
  const steps = [
    step('W1', 'Side seams', 'On the bias block, mark in 4/8 at the side seams and redraft the USL and the side hip.'),
    step('W2', 'Cut line and crotch', `Cut line ${fmtIn(c.line)} from the side seam at the waist. Crotch length ${fmtIn(-X)} from the centre at the waist (X). New front hip ${fmtIn(fh)}, new back hip ${fmtIn(bh)}.`),
    step('W3', 'Front leg', `Front crotch ¼ new front hip (${fmtIn(fh / 4)}) down from X (Y); crotch width ${fmtIn(cw)} (A). C: up 2 from the centre at the hip, ½ front hip (${fmtIn(fh / 2)}) in. D: ¼ front hip from CF at the hip. A–D straight; cut line, C and D by curve.`),
    step('W4', 'Back leg', `Back crotch ½ new back hip (${fmtIn(bh / 2)}) below X (B). E: ½ back hip from CB at the hip. Back cut line F ${fmtIn(c.F)}; B ${fmtIn(c.B)}. B–F straight; cut line, E and F curved. ${cut === 'full' ? 'Full coverage.' : cut === 'cheeky' ? 'Cheeky: the cut line 3, F 1, B 6/8.' : 'Brazilian: F 2/8–4/8, B 4/8–6/8.'}`),
  ];
  return { pieces: [back, front], steps, allowances: STRETCH_ALLOWANCES.bodice };
}

/** The butterfly (Filipiniana) sleeve: an oval on paper folded in 4; armhole above 16 (Size 8); height 3. */
function butterfly(m) {
  const arm = Math.max(16, m.armhole ?? 16.5), h = 3, below = 2.5, more = 3, w = arm / 2;
  const top = Array.from({ length: 25 }, (_, i) => { const t = Math.PI - (i / 24) * Math.PI; return P(w * Math.cos(t), h * Math.sin(t)); });
  const hemY = -(below + more);
  const pc = pieceOf('Butterfly sleeve', [['armhole', top], ['side', [P(w, 0), P(w + 1, -below), P(w + 1, hemY)]], ['hem', curve(P(w + 1, hemY), P(0, hemY - 0.6), P(-w - 1, hemY))], ['side', [P(-w - 1, hemY), P(-w - 1, -below), P(-w, 0)]]], 'Cut 2 self, 2 lining (optional), 2 fuse, 1 canamaso', FRONT);
  const steps = [
    step('F1', 'Oval', 'Draw an oval 7 cm × 6 cm on paper folded in 4 (the sleeve\'s plan). The armhole must measure more than 16 at Size 8.'),
    step('F2', 'Sleeve', `Sleeve height ${fmtIn(h)} over the armhole (${fmtIn(arm)}); ${fmtIn(below)} below the armhole, then another ${fmtIn(more)}, squared down to the hem.`),
    step('F3', 'Allowances and cutting', 'Armhole and crown 4/8, side 4/8, hem 1 2/8. Cut 2 self, 2 lining (optional), 2 fuse, 1 canamaso.'),
  ];
  return { pieces: [pc], steps, allowances: STRETCH_ALLOWANCES.butterfly };
}

const SLEEVE_FIELDS = Object.freeze([['armhole', 'Armhole', 15], ['aahd', 'Actual armhole depth (AAHD)', 6], ['sleeveLength', 'Sleeve length', 22], ['cuff', 'Cuff', 6.5]]);
export const STRETCH_STYLES = Object.freeze([
  { id: 'stretch-bias-bodice', name: 'Bias bodice block (stretch)', base: 'bodice-basic', fromNotes: true, make: (c, m) => biasPieces(m) },
  { id: 'stretch-fitted-sleeve', name: 'Fitted sleeve block (stretch)', base: 'stretch-bias-bodice', fromNotes: true, fields: SLEEVE_FIELDS.map((f) => [...f]), make: (c, m) => fittedSleeve(m) },
  { id: 'stretch-swimsuit', name: 'One-piece swimsuit (full)', base: 'stretch-bias-bodice', fromNotes: true, fields: [['crotchLength', 'Crotch length (waist to crotch)', 9.5]], make: (c, m) => swimsuit(m, 'full') },
  { id: 'stretch-swimsuit-cheeky', name: 'One-piece swimsuit (cheeky)', base: 'stretch-swimsuit', fromNotes: true, fields: [['crotchLength', 'Crotch length (waist to crotch)', 9.5]], make: (c, m) => swimsuit(m, 'cheeky') },
  { id: 'stretch-swimsuit-brazilian', name: 'One-piece swimsuit (Brazilian)', base: 'stretch-swimsuit', fromNotes: true, fields: [['crotchLength', 'Crotch length (waist to crotch)', 9.5]], make: (c, m) => swimsuit(m, 'brazilian') },
  { id: 'stretch-butterfly-sleeve', name: 'Butterfly sleeve (Filipiniana)', base: 'bodice-basic', fromNotes: true, fields: [['armhole', 'Armhole', 16.5]], make: (c, m) => butterfly(m) },
]);
