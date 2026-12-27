// Children's wear from the class notes (story 10.8), drafted in centimetres: the basic skirt block for toddlers (2–4),
// children (5–9) and junior girls (10–18) with the skirt variations (gathered, prairie, circle, bubble); the junior
// girls' bodice block; the basic pants block (Size 2); the basic sleeve block (all sizes); and the bodice enlargement
// table (close, loose, jacket fit). Each style carries its own measurements as fields in cm, with the notes' size as the
// default. The pattern is drawn in inches as every other (cm ÷ 2.54); the steps give the notes' centimetres.
import { P, dist, smooth, arc } from './ops.js';
import { step, BACK, FRONT } from './skirts.js';

const IN = (cm) => cm / 2.54, cmF = (v) => `${Math.round(v * 100) / 100} cm`;
const curve = (...pts) => smooth(pts, 6);
function pieceOf(name, runs, cut, color) {
  const pts = [], kinds = [];
  for (const [kind, list] of runs) for (const q of list) { if (pts.length && dist(pts[pts.length - 1], q) < 1e-9) { kinds[kinds.length - 1] = kind; continue; } pts.push(q); kinds.push(kind); } // a shared point: the edge leaving it is this run's
  if (dist(pts[0], pts[pts.length - 1]) < 1e-9) { pts.pop(); kinds.pop(); }
  return { name, pts, kinds, cut, color, darts: [], notches: [], lines: [] };
}
/** A piece drawn in cm, turned to inches. */
const inches = (pc) => ({ ...pc, pts: pc.pts.map((q) => P(IN(q.x), IN(q.y))), darts: pc.darts.map((d) => ({ l: P(IN(d.l.x), IN(d.l.y)), apex: P(IN(d.apex.x), IN(d.apex.y)), r: P(IN(d.r.x), IN(d.r.y)) })), lines: pc.lines.map(([a, b]) => [P(IN(a.x), IN(a.y)), P(IN(b.x), IN(b.y))]), notches: pc.notches.map((q) => P(IN(q.x), IN(q.y))) });
/** The notes' children's allowances (cm, given here in inches): waist 1, side 1.5, hem 1.5. */
export const KIDS_ALLOWANCES = Object.freeze({ waist: IN(1), side: IN(1.5), hem: IN(1.5), cb: IN(1.5), panel: IN(1.5), neck: IN(1), shoulder: IN(1.5), armhole: IN(1), inseam: IN(1.5), outseam: IN(1.5), crotch: IN(1), dart: 0 });

/** The age groups' standard sizes (cm), as the notes give them. */
export const KID_SIZES = Object.freeze({
  toddler: Object.freeze({ size: 2, waist: 48, hip: 58, waistHip: 9, length: 29, ease: 1, hipEase: 1, rise: 1, dart: 0 }),
  children: Object.freeze({ size: 5, waist: 53, hip: 64, waistHip: 12, length: 37, ease: 1, hipEase: 1, rise: 1, dart: 0 }),
  junior: Object.freeze({ size: 10, waist: 58, hip: 76, waistHip: 17, length: 47, ease: 1.5, hipEase: 2.5, rise: 1.5, dart: 1 }),
});
const skirtFields = (g) => [['kWaist', 'Waist (cm)', KID_SIZES[g].waist], ['kHip', 'Hip (cm)', KID_SIZES[g].hip], ['kWaistHip', 'Waist–hip level (cm)', KID_SIZES[g].waistHip], ['kLength', 'Skirt length (cm)', KID_SIZES[g].length]];
const kv = (m, k, d) => (m[k] ?? d);

/**
 * The basic skirt block, one quarter (front = back; cut each on the fold), in cm: CF/CB at x = 0, the waist at 0. The
 * upper right-hand square: down the skirt length, across ¼ waist + ease (+ the dart for juniors); the hip ¼ hip + ease.
 */
export function kidSkirt(group, m) {
  const g = KID_SIZES[group], W = kv(m, 'kWaist', g.waist), H = kv(m, 'kHip', g.hip), whl = kv(m, 'kWaistHip', g.waistHip), L = kv(m, 'kLength', g.length);
  if (!(L > whl + 3)) throw new Error('The skirt length must reach well below the hip level.');
  const waistW = W / 4 + g.ease + g.dart, hipW = H / 4 + g.hipEase, hemW = hipW + 2;
  const sideTop = P(waistW, g.rise), hip = P(hipW, -whl), midW = P(waistW / 2, 0);
  const bulge = P((sideTop.x + hip.x) / 2 + 0.5, (sideTop.y + hip.y) / 2); // halfway, squared out 0.5
  // the side hem: the skirt length measured from the raised side waist down the side seam
  const dir = P(hemW - hip.x, -(L - whl)), k = (L - dist(sideTop, hip)) / Math.hypot(dir.x, dir.y);
  const sideHem = P(hip.x + dir.x * k, hip.y + dir.y * k), hemMid = P(hemW / 2, -L);
  const pc = pieceOf(`Skirt front (${group})`, [
    ['fold', [P(0, -L), P(0, 0)]], ['waist', [P(0, 0), ...curve(midW, P((midW.x + sideTop.x) / 2, 0.25 * g.rise), sideTop)]],
    ['side', curve(sideTop, bulge, hip).concat([sideHem])], ['hem', curve(sideHem, P((sideHem.x + hemMid.x) / 2, (sideHem.y + hemMid.y) / 2 - 0.3), hemMid).concat([P(0, -L)])],
  ], 'Cut 1 on fold', FRONT);
  if (g.dart) {
    const dx = waistW / 2;
    pc.darts = [{ l: P(dx - 0.5, 0.02), apex: P(dx, -9), r: P(dx + 0.5, 0.02) }];
  }
  const steps = [
    step('K1', 'Square', `Upper right-hand square: down the skirt length ${cmF(L)} (CF/CB); across ¼ waist + ${cmF(g.ease)} ease${g.dart ? ` + ${cmF(g.dart)} dart` : ''} = ${cmF(waistW)} (waist).`),
    step('K2', 'Hip', `Waist–hip level ${cmF(whl)} down CF/CB; ¼ hip + ${cmF(g.hipEase)} ease = ${cmF(hipW)} squared left.`),
    step('K3', 'Waist and side seam', `Square up ${cmF(g.rise)} at the side waist; halfway of the waist curved to it; the side waist to the hip, its halfway squared out 0.5 cm, by curve.${g.dart ? ' Waist dart: halfway of the waist, 0.5 cm each side, 9 cm deep.' : ''}`),
    step('K4', 'Hem', `Hem: hip + 2 = ${cmF(hemW)}, squared left from the hem, joined to the hip at the side seam; its halfway marked. The skirt length from the raised side waist down to the hem, curved to the halfway mark.`),
  ];
  // the back is the front's twin (the notes: one block for both, each cut on the fold)
  const back = { ...pc, name: `Skirt back (${group})`, color: BACK, darts: pc.darts.map((d) => ({ ...d })) };
  return { pieces: [inches(back), inches(pc)], steps, allowances: KIDS_ALLOWANCES, cm: { waistW, hipW, hemW } };
}

/** Grading one size up (notes): the guidelines' cm moves on the skirt block, by age group. */
export const SKIRT_GRADING = Object.freeze({
  toddler: Object.freeze({ hem: 2, waistUp: 1, waist: 0.4, hip: 0.5, hemIn: 0.4 }),
  children: Object.freeze({ hem: 1, waistUp: 1, waist: 0.3, hip: 0.5, hemIn: 0.3 }),
  junior: Object.freeze({ hem: 1, waistUp: 1, waist: 0.3, hip: 0.5, hemIn: 0.3 }),
});
/** The block one size up: the hem down, the waist raised and the waist and hip widened, as the guidelines say. */
function gradedSkirt(group, m) {
  const gr = SKIRT_GRADING[group], g = KID_SIZES[group];
  const r = kidSkirt(group, { ...m, kWaist: kv(m, 'kWaist', g.waist) + 4 * gr.waist, kHip: kv(m, 'kHip', g.hip) + 4 * gr.hip, kLength: kv(m, 'kLength', g.length) + gr.hem + gr.waistUp, kWaistHip: kv(m, 'kWaistHip', g.waistHip) + gr.waistUp });
  r.steps.push(step('K5', 'Graded one size up', `Reference lines: CF/CB and the hip line. Hem down ${cmF(gr.hem)}; waist raised ${cmF(gr.waistUp)}; waist ${cmF(gr.waist)} and hip ${cmF(gr.hip)} wider per quarter; hem ${cmF(gr.hemIn)}.`));
  r.pieces[0].name = `Skirt back (${group}, graded up)`; r.pieces[1].name = `Skirt front (${group}, graded up)`;
  return r;
}

/** Skirt variations (children): gathered and prairie (slash and spread), circle (¼, ½, full) and bubble. */
function gathered(group, m) {
  const r = kidSkirt(group, m), b = r.pieces[1], L = IN(kv(m, 'kLength', KID_SIZES[group].length)), spread = IN(25);
  const w = Math.max(...b.pts.map((q) => q.x)), W = w + 2 * spread;
  const pc = pieceOf('Gathered skirt front', [['fold', [P(0, -L), P(0, 0)]], ['waist', [P(0, 0), P(W, 0)]], ['side', [P(W, 0), P(W + 0.5, -L)]], ['hem', [P(W + 0.5, -L), P(0, -L)]]], 'Cut 1 on fold', FRONT);
  return { pieces: [{ ...pc, name: 'Gathered skirt back', color: BACK }, pc], steps: [...r.steps, step('K6', 'Gathered skirt', 'Divide the block in 3; slash and spread 25 cm between the parts; gather the waist to exactly half the waist measurement.')], allowances: KIDS_ALLOWANCES };
}
function prairie(group, m) {
  const g = KID_SIZES[group], W = kv(m, 'kWaist', g.waist), floor = kv(m, 'kFloor', 60), tier = floor / 3;
  const widths = [W / 2 * 1.5, W / 2 * 2.25, W / 2 * 3.375];
  const pieces = widths.map((w, i) => pieceOf(`Tier ${i + 1}`, [['waist', [P(0, 0), P(IN(w), 0)]], ['side', [P(IN(w), 0), P(IN(w), -IN(tier))]], ['hem', [P(IN(w), -IN(tier)), P(0, -IN(tier))]], ['side', [P(0, -IN(tier)), P(0, 0)]]], 'Cut 2', i % 2 ? BACK : FRONT));
  return { pieces, steps: [step('K7', 'Prairie skirt', `Floor length ${cmF(floor)} in 3 tiers of ${cmF(tier)}; each tier slashed and spread, its upper seam gathered to the width of the tier above (${widths.map(cmF).join(', ')}).`)], allowances: KIDS_ALLOWANCES };
}
/** The circle skirts' waist radius: ¼ circle waist × 2 / 3.14, ½ circle waist / 3.14, full circle ½ waist / 3.14. */
export const circleRadius = (kind, W) => ({ quarter: (W * 2) / 3.14, half: W / 3.14, full: W / 2 / 3.14 }[kind]);
function circle(group, m, kind, name = 'Circle skirt') {
  const g = KID_SIZES[group], W = kv(m, 'kWaist', g.waist), L = kv(m, 'kLength', g.length), r = circleRadius(kind, W), R = r + L;
  const sweep = kind === 'quarter' ? Math.PI / 2 : Math.PI / 2; // drafted as a quarter: ¼ whole, ½ cut 2, full cut 4 (on folds)
  const inner = arc(P(0, 0), IN(r), -sweep, 0), outer = arc(P(0, 0), IN(R), 0, -sweep);
  const seam = kind === 'quarter' ? 'cb' : 'side'; // a ¼ circle goes round the whole waist: its straight edges meet at CB
  const pc = pieceOf(name, [['waist', inner], [seam, [P(IN(r), 0), P(IN(R), 0)]], ['hem', outer], [seam, [P(0, -IN(R)), P(0, -IN(r))]]], kind === 'quarter' ? 'Cut 1' : kind === 'half' ? 'Cut 2' : 'Cut 4', FRONT);
  return { pieces: [pc], steps: [step('K8', name, `Waist radius ${kind === 'quarter' ? 'waist × 2 ÷ 3.14' : kind === 'half' ? 'waist ÷ 3.14' : '½ waist ÷ 3.14'} = ${cmF(r)}; the skirt length ${cmF(L)} beyond it.`)], allowances: KIDS_ALLOWANCES, r };
}
function bubble(group, m) {
  const self = circle(group, m, 'half', 'Bubble skirt (self)'), lining = circle(group, m, 'quarter', 'Bubble skirt (lining)');
  const inner = lining.pieces.map((pc) => ({ ...pc, cut: 'Cut 1 lining' })); // the lining: a second layer at the waist
  return { pieces: [...self.pieces, ...inner], steps: [step('K9', 'Bubble skirt with gathers', 'Self fabric: 2 cuts of a ½ circle skirt; lining: 1 cut of a ¼ circle skirt, the same length. Gather the self waist to the exact waist; gather the self hem to the lining hem\'s length.')], allowances: KIDS_ALLOWANCES };
}

/** The side seam from the USL down through the bust mark (when the USL is above it: an enlarged fit lowers the
 * underarm past the bust line), in to the waist and out to the hip. */
const sideSeam = (usl, bust, waist, hip) => (bust.y < usl.y - 0.5 ? [usl, ...curve(bust, waist, hip)] : curve(usl, waist, hip));

/** The junior girls' bodice block (Size 10), in cm: front and back from the hip up, as the notes' 25 steps. */
export const JUNIOR_BODICE = Object.freeze({ bust: 70, waist: 58, hip: 76, waistHip: 17, fwl: 30, bwl: 34, bustDistance: 16, shoulder: 10.9, neckline: 31.7, frontChest: 27, backChest: 28 });
export function juniorBodice(m, fit = null) {
  const v = Object.fromEntries(Object.entries(JUNIOR_BODICE).map(([k, d]) => [k, kv(m, `j${k[0].toUpperCase()}${k.slice(1)}`, d)]));
  const e = fit ? ENLARGEMENT.junior[fit] : null, add = (k) => (e ? e[k] : 0);
  const fnw = v.neckline / 2 / 3 + 1, fnh = v.neckline / 2 / 3, bnw = fnw, bnh = bnw / 3;
  const usl = (v.fwl + v.bwl) / 4 - add('underarm'), bustY = v.fwl / 2, chestY = (v.fwl + bustY) / 2;
  const fBust = v.bust / 4 + 1 + add('bust'), bBust = v.bust / 4 - 1 + add('bust'), fWaist = v.waist / 4 + 2.5 + add('waist'), bWaist = fWaist;
  const fHip = v.hip / 4 - 1 + add('waist'), bHip = v.hip / 4 + 1 + add('waist');
  // FRONT (CF at x = 0)
  const fTop = v.fwl, fNeck = P(fnw + add('neckOut'), fTop), cfNeck = P(0, fTop - fnh - add('neckLower'));
  const fsl = fTop - fnh / 4, sh = v.shoulder + add('shoulder'), fTip = P(fNeck.x + Math.sqrt(Math.max(0, sh ** 2 - (fTop - fsl) ** 2)), fsl);
  const fChest = P(v.frontChest / 2 + add('chest'), chestY), fUSL = P(fBust, usl), fWaistP = P(fWaist, 0), fHipP = P(fHip, -v.waistHip);
  const front = pieceOf('Junior bodice front', [
    ['fold', [P(0, -v.waistHip), cfNeck]], ['neck', curve(cfNeck, P(fNeck.x * 0.6, cfNeck.y + fnh * 0.45), fNeck)],
    ['shoulder', [fNeck, fTip]], ['armhole', curve(fTip, fChest, P((fChest.x + fUSL.x) / 2 + 0.3, usl + 1.2), fUSL)],
    ['side', sideSeam(fUSL, P(fBust, bustY), fWaistP, fHipP)], ['hem', [fHipP, P(0, -v.waistHip)]],
  ], 'Cut 1 on fold', FRONT);
  front.darts = [{ l: P(v.bustDistance / 2 - 1.25, 0), apex: P(v.bustDistance / 2, bustY - 2), r: P(v.bustDistance / 2 + 1.25, 0) }];
  // BACK (NCB 1 in from CB at the waist)
  const bTop = v.bwl, bNeck = P(bnw + add('neckOut'), bTop), cbNeck = P(0, bTop - bnh - add('backLower')), bsl = bTop - bnh - 4 + 1.5;
  const bTip = P(bNeck.x + Math.sqrt(Math.max(0, sh ** 2 - (bTop - bsl) ** 2)), bsl), bChest = P(v.backChest / 2 + add('chest'), chestY);
  const bUSL = P(bBust, usl), bWaistP = P(bWaist + 1, 0), bHipP = P(bHip, -v.waistHip);
  const back = pieceOf('Junior bodice back', [
    ['cb', [P(0, -v.waistHip), P(1, 0), P(0, chestY), cbNeck]], ['neck', curve(cbNeck, P(bNeck.x * 0.6, cbNeck.y + bnh * 0.2), bNeck)],
    ['shoulder', [bNeck, bTip]], ['armhole', curve(bTip, bChest, P((bChest.x + bUSL.x) / 2 + 0.3, usl + 1.2), bUSL)],
    ['side', sideSeam(bUSL, P(bBust, bustY), bWaistP, bHipP)], ['hem', [bHipP, P(0, -v.waistHip)]],
  ], 'Cut 2', BACK);
  const dX = (1 + bWaist + 1) / 2;
  back.darts = [{ l: P(dX - 1.25, 0), apex: P(dX, 10), r: P(dX + 1.25, 0) }];
  const steps = [
    step('G1', 'Square', `Lower left-hand square: up the waist–hip level ${cmF(v.waistHip)}, across ½ hip ${cmF(v.hip / 2)}; label CB, CF, waist, hip.`),
    step('G2', 'Hip and waist', `Back hip ¼ hip + 1 = ${cmF(v.hip / 4 + 1)}; front hip ¼ hip − 1 = ${cmF(v.hip / 4 - 1)}. NCB 1 cm in from CB at the waist. BSS and FSS ¼ waist + 2.5 cm dart intake = ${cmF(fWaist)}. Darts: back halfway of NCB and BSS, front at ½ bust distance (${cmF(v.bustDistance / 2)}); opening 2.5 cm, depth 10 cm.`),
    step('G3', 'Front neck and shoulder', `FWL ${cmF(v.fwl)}. FNW ½ neckline ÷ 3 + 1 = ${cmF(fnw)}, in 1 cm from CF; FNH ½ neckline ÷ 3 = ${cmF(fnh)}, curved. FSL at the lower ¼ of FNH; shoulder ${cmF(sh)}.`),
    step('G4', 'Bust and chest', `Bust level halfway of FWL and CF waist. Front bust ¼ bust + 1 = ${cmF(v.bust / 4 + 1)}; the front dart tip 2 cm below the bust line. Chest halfway of FWL and bust: ½ front chest ${cmF(v.frontChest / 2)}, ½ back chest ${cmF(v.backChest / 2)}.`),
    step('G5', 'Back', `BWL ${cmF(v.bwl)}. BNW = FNW (${cmF(bnw)}), in 1 cm from CB; BNH BNW ÷ 3 = ${cmF(bnh)}. BSL BNH + 4 cm, squared up from BC; shoulder ${cmF(sh)}. Back dart from halfway of the back shoulder; back bust ¼ bust − 1 = ${cmF(v.bust / 4 - 1)} skipping the dart.`),
    step('G6', 'USL and armhole', `USL (FWL + BWL) ÷ 4 = ${cmF((v.fwl + v.bwl) / 4)} up from FSS/BSS through the bust marks, squared in 1 cm. Armhole: shoulder, chest mark and USL by curve.`),
  ];
  if (e) steps.push(step('G7', `Enlarged: ${fit} fit`, `From the enlargement table (junior teens): neck lowered ${cmF(e.neckLower)}, out ${cmF(e.neckOut)}; shoulder ${cmF(e.shoulder)} longer; chest out ${cmF(e.chest)}; underarm lowered ${cmF(e.underarm)}; bust out ${cmF(e.bust)}; waist out ${cmF(e.waist)}. Retrace the front waist curve.`));
  return { pieces: [inches(back), inches(front)], steps, allowances: KIDS_ALLOWANCES, cm: { fnw, fnh, bnh, frontBust: v.bust / 4 + 1, backBust: v.bust / 4 - 1, usl: (v.fwl + v.bwl) / 4, side: fWaist } };
}

/** The bodice enlargement table (cm) per age group: close / loose / jacket-coat fit. */
const row = (neckLower, neckOut, backLower, shoulder, chest, underarm, bust, waist) => Object.freeze({ neckLower, neckOut, backLower, shoulder, chest, underarm, bust, waist });
export const ENLARGEMENT = Object.freeze({
  infant: Object.freeze({ close: row(0.75, 0.25, 0.10, 0.30, 0.60, 1, 1, 0.75), loose: row(1, 0.25, 0.10, 0.80, 1.5, 2, 2, 2), jacket: row(0.5, 0.75, 0.50, 2.5, 3, 5, 4.5, 4.25) }),
  toddler: Object.freeze({ close: row(0.75, 0.25, 0.10, 0.25, 0.75, 1.5, 1.5, 1), loose: row(0.75, 0.25, 0.10, 0.75, 1.25, 2.5, 2.5, 2.5), jacket: row(0.5, 0.75, 0.50, 1.75, 2.5, 5, 4.5, 4.25) }),
  children: Object.freeze({ close: row(0.75, 0.25, 0.10, 0.75, 0.75, 1.5, 1.75, 1.5), loose: row(0.75, 0.25, 0.10, 0.75, 1.25, 3.25, 2.75, 2.5), jacket: row(0.5, 0.75, 0.50, 2, 2.5, 4.5, 4.75, 4.75) }),
  junior: Object.freeze({ close: row(0.75, 0.25, 0.20, 0.50, 1, 2, 2, 1), loose: row(0.75, 0.25, 0.20, 0.80, 1.5, 3.75, 3, 1.5), jacket: row(1, 1, 0.50, 1, 3, 5.5, 5.75, 5.75) }),
});

/** The basic pants block (Size 2), in cm: back then front on shared horizontals (the notes' 28 steps). */
export const KID_PANTS = Object.freeze({ waist: 48, hip: 58, riser: 15, waistHip: 9, waistKnee: 29, waistHem: 53.5, knee: 28, hem: 22, ease: 6 });
export function kidPants(m) {
  const v = Object.fromEntries(Object.entries(KID_PANTS).map(([k, d]) => [k, kv(m, `p${k[0].toUpperCase()}${k.slice(1)}`, d)]));
  const q = v.hip / 4, R = -v.riser, Hh = -v.waistHip, K = -v.waistKnee, Hm = -v.waistHem;
  // BACK: riser inseam ¼ hip ÷ 2 from the left; riser outseam ¼ hip + 1 from it; crease halfway
  const bIn = P(q / 2 * 0 + 0, R), bOutX = q / 2 + q + 1, crease = (0 + bOutX) / 2, bOut = P(bOutX, R);
  const bWaistIn = P(crease - 1 + (q / 2 - crease) * 0, 2); // waist inseam: up 2 from the crease at the waist, left 1
  const diag = [P(bIn.x, R - 1), bWaistIn], dl = dist(diag[0], diag[1]);
  const low = P(diag[0].x + (diag[1].x - diag[0].x) / 4, diag[0].y + (diag[1].y - diag[0].y) / 4);
  const nrm = P(-(diag[1].y - diag[0].y) / dl, (diag[1].x - diag[0].x) / dl), guide = P(low.x + nrm.x * dl / 6, low.y + nrm.y * dl / 6);
  const bHipIn = P(bWaistIn.x + (Hh - 2) / (R - 1 - 2) * (diag[0].x - bWaistIn.x), Hh);
  const bHipOut = P(bHipIn.x + q + 1, Hh), bWaistOut = P(bWaistIn.x + v.waist / 4 + 1, 0);
  const kneeB = (v.knee + 2 + v.ease) / 4, hemB = (v.hem + 2) / 4;
  const back = pieceOf('Pants back (Size 2)', [
    ['waist', [bWaistOut, bWaistIn]], ['crotch', curve(bWaistIn, guide, P(bIn.x, R - 1))],
    ['inseam', curve(P(bIn.x, R - 1), P(crease - kneeB - 0.5, (R + K) / 2), P(crease - kneeB, K)).concat([P(crease - hemB, Hm)])], ['hem', [P(crease - hemB, Hm), P(crease + hemB, Hm)]],
    ['outseam', [P(crease + hemB, Hm), P(crease + kneeB, K), bOut, bHipOut, ...curve(bHipOut, P(bWaistOut.x + 0.3, Hh / 2), bWaistOut).slice(1)]],
  ], 'Cut 2', BACK);
  // FRONT, on the same horizontals, 5 cm right of the back
  const x0 = bOut.x + 5, fOut = P(x0, R), fIn = P(x0 + q + 1 + q / 4, R), fCrease = (fOut.x + fIn.x) / 2;
  const cfX = fIn.x - q / 4, fWaistIn = P(cfX - 1, -0.5), fHipIn = P(cfX - 0.3, Hh), fHipOut = P(fHipIn.x - (q + 1), Hh), fWaistOut = P(fWaistIn.x - (v.waist / 4 + 1), 0);
  const kneeF = (v.knee - 2 + v.ease) / 4, hemF = (v.hem - 2) / 4, corner = P(cfX, R), up = P(cfX, R + q / 4);
  const g45 = P(corner.x + (fIn.x - corner.x) / 3 * 0.5, corner.y + (up.y - corner.y) / 3 * 0.5);
  const front = pieceOf('Pants front (Size 2)', [
    ['waist', [fWaistOut, fWaistIn]], ['crotch', [fWaistIn, fHipIn, ...curve(up, g45, fIn)]],
    ['inseam', [fIn, P(fCrease + kneeF, K), P(fCrease + hemF, Hm)]], ['hem', [P(fCrease + hemF, Hm), P(fCrease - hemF, Hm)]],
    ['outseam', [P(fCrease - hemF, Hm), P(fCrease - kneeF, K), fOut, fHipOut, ...curve(fHipOut, P(fWaistOut.x - 0.3, Hh / 2), fWaistOut).slice(1)]],
  ], 'Cut 2', FRONT);
  const steps = [
    step('N1', 'Horizontals', `Waist; waist–hip ${cmF(v.waistHip)}; riser ${cmF(v.riser)} (seated); knee ${cmF(v.waistKnee)}; hem ${cmF(v.waistHem)} down from the waist.`),
    step('N2', 'Back riser and crease', `Riser inseam ¼ hip ÷ 2 = ${cmF(q / 2)}; riser outseam ¼ hip + 1 = ${cmF(q + 1)} from it; the crease halfway.`),
    step('N3', 'Back crotch', `Waist inseam: up 2 cm from the crease at the waist, left 1 cm. Square down 1 cm from the riser inseam; diagonal to the waist inseam (${cmF(dl)}); its lower ¼, the curve guide ⅙ of it squared down; shallow curve, then curve.`),
    step('N4', 'Back hip, waist, knee and hem', `Hip outseam ¼ hip + 1 = ${cmF(q + 1)} from the hip inseam; waist outseam ¼ waist + 1 = ${cmF(v.waist / 4 + 1)}. Knee (knee + 2 + ease ${cmF(v.ease)}) ÷ 4 = ${cmF(kneeB)}; hem (hem + 2) ÷ 4 = ${cmF(hemB)}. Ease: toddler 6, children 8, juniors 10 cm.`),
    step('N5', 'Front', `Riser outseam ¼ hip + 1 at least 5 cm from the back; riser inseam ¼ hip ÷ 4 = ${cmF(q / 4)}; crotch: up ${cmF(q / 4)}, a triangle, its 45° line's upper ⅓. Waist inseam 0.5 cm down at CF, left 1 cm. Knee (knee − 2 + ease) ÷ 4 = ${cmF(kneeF)}; hem (hem − 2) ÷ 4 = ${cmF(hemF)}.`),
  ];
  return { pieces: [inches(back), inches(front)], steps, allowances: KIDS_ALLOWANCES, cm: { riserIn: q / 2, riserOut: q + 1, kneeB, hemB, kneeF, hemF, frontRiserIn: q / 4 } };
}

/** The basic sleeve block (all sizes), in cm: width and cap height ⅘ of the armhole and of the pattern armhole depth. */
export function kidSleeve(m) {
  const arm = kv(m, 'sArmhole', 37.6) + 1, pahd = kv(m, 'sPahd', 16.1), L = kv(m, 'sLength', 48.5), cuff = kv(m, 'sCuff', 15), drop = kv(m, 'sDrop', 1);
  const A = (4 / 5) * pahd, Wd = (4 / 5) * arm, q = Wd / 4;
  if (!(L > A + 5)) throw new Error('The sleeve length must be longer than the cap height.');
  const GL = P(1, -A), GR = P(Wd - 1, -A), E = P(q, -A + A / 3), Bn = P(3 * q, -A + A / 2);
  const mid = (a, b) => P((a.x + b.x) / 2, (a.y + b.y) / 2);
  const capPts = [P(0, -A), GL, P(mid(GL, E).x, mid(GL, E).y - drop), E, P(2 * q - 1, 0), P(2 * q, 0), P(2 * q + 1, 0), Bn, P(mid(Bn, GR).x, mid(Bn, GR).y - drop), GR, P(Wd, -A)];
  const pc = pieceOf('Sleeve (all sizes)', [['armhole', curve(...capPts)], ['side', [P(Wd, -A), P(2 * q + cuff / 2 + 1, -L)]], ['hem', [P(2 * q + cuff / 2 + 1, -L), P(2 * q - cuff / 2 - 1, -L)]], ['side', [P(2 * q - cuff / 2 - 1, -L), P(0, -A)]]], 'Cut 2', FRONT);
  const steps = [
    step('L1', 'Armhole and depth', `Total armhole + 1 cm easing = ${cmF(arm)}. Pattern armhole depth (between the halfway points of the shoulder tips and the underarms) ${cmF(pahd)}; actual armhole depth (cap height) ⅘ × PAHD = ${cmF(A)}.`),
    step('L2', 'Width and square', `Sleeve width ⅘ × armhole = ${cmF(Wd)}. Lower left square: the sleeve length ${cmF(L)} by the width, divided in 4.`),
    step('L3', 'Crowns', `AAHD down from the top of the centre line, in 1 cm at both side seams. Elbow crown upper ⅓ of AAHD; armbend crown ½ AAHD; their halfways squared down ${cmF(drop)} (1 cm children and juniors, 0.75 cm infants and toddlers); centre crown out 1 cm both sides.`),
    step('L4', 'Cuff', `Cuff ${cmF(cuff)}: half each side of the centre at the hem, + 1 cm both sides, connected to the side seams at AAHD.`),
  ];
  return { pieces: [inches(pc)], steps, allowances: KIDS_ALLOWANCES, cm: { arm, A, Wd } };
}

/** The measurements' names as Measure shows them. */
const LABELS = Object.freeze({ bust: 'Bust', waist: 'Waist', hip: 'Hip', waistHip: 'Waist–hip level', fwl: 'Front waist length', bwl: 'Back waist length', bustDistance: 'Bust distance', shoulder: 'Shoulder length', neckline: 'Neckline', frontChest: 'Front chest', backChest: 'Back chest', riser: 'Riser (seated)', waistKnee: 'Waist to knee', waistHem: 'Waist to hem', knee: 'Knee circumference', hem: 'Hem circumference', ease: 'Knee ease' });
const G = (g) => skirtFields(g);
const enlarge = (fit) => (c, m) => juniorBodice(m, fit);
export const KIDS_STYLES = Object.freeze([
  { id: 'kids-skirt-toddler', name: 'Skirt block: toddler (2–4)', base: 'skirt-basic', fromNotes: true, units: 'cm', fields: G('toddler'), make: (c, m) => kidSkirt('toddler', m) },
  { id: 'kids-skirt-children', name: 'Skirt block: children (5–9)', base: 'skirt-basic', fromNotes: true, units: 'cm', fields: G('children'), make: (c, m) => kidSkirt('children', m) },
  { id: 'kids-skirt-junior', name: 'Skirt block: junior girls (10–18)', base: 'skirt-basic', fromNotes: true, units: 'cm', fields: G('junior'), make: (c, m) => kidSkirt('junior', m) },
  { id: 'kids-skirt-toddler-graded', name: 'Skirt block: toddler, graded up', base: 'kids-skirt-toddler', fromNotes: true, units: 'cm', fields: G('toddler'), make: (c, m) => gradedSkirt('toddler', m) },
  { id: 'kids-skirt-junior-graded', name: 'Skirt block: junior girls, graded up', base: 'kids-skirt-junior', fromNotes: true, units: 'cm', fields: G('junior'), make: (c, m) => gradedSkirt('junior', m) },
  { id: 'kids-skirt-gathered', name: 'Gathered skirt (children)', base: 'kids-skirt-children', fromNotes: true, units: 'cm', fields: G('children'), make: (c, m) => gathered('children', m) },
  { id: 'kids-skirt-prairie', name: 'Prairie skirt (children)', base: 'kids-skirt-children', fromNotes: true, units: 'cm', fields: [...G('children'), ['kFloor', 'Floor length (cm)', 60]], make: (c, m) => prairie('children', m) },
  { id: 'kids-skirt-circle-quarter', name: '¼ circle skirt (children)', base: 'kids-skirt-children', fromNotes: true, units: 'cm', fields: G('children'), make: (c, m) => circle('children', m, 'quarter') },
  { id: 'kids-skirt-circle-half', name: '½ circle skirt (children)', base: 'kids-skirt-children', fromNotes: true, units: 'cm', fields: G('children'), make: (c, m) => circle('children', m, 'half') },
  { id: 'kids-skirt-circle-full', name: 'Full circle skirt (children)', base: 'kids-skirt-children', fromNotes: true, units: 'cm', fields: G('children'), make: (c, m) => circle('children', m, 'full') },
  { id: 'kids-skirt-bubble', name: 'Bubble skirt with gathers (children)', base: 'kids-skirt-children', fromNotes: true, units: 'cm', fields: G('children'), make: (c, m) => bubble('children', m) },
  { id: 'kids-bodice-junior', name: 'Bodice block: junior girls (Size 10)', base: 'bodice-basic', fromNotes: true, units: 'cm', fields: Object.entries(JUNIOR_BODICE).map(([k, d]) => [`j${k[0].toUpperCase()}${k.slice(1)}`, `${LABELS[k]} (cm)`, d]), make: (c, m) => juniorBodice(m) },
  { id: 'kids-bodice-junior-loose', name: 'Junior bodice: loose fit', base: 'kids-bodice-junior', fromNotes: true, units: 'cm', make: enlarge('loose') },
  { id: 'kids-bodice-junior-jacket', name: 'Junior bodice: jacket/coat fit', base: 'kids-bodice-junior', fromNotes: true, units: 'cm', make: enlarge('jacket') },
  { id: 'kids-pants', name: 'Pants block: Size 2', base: 'skirt-basic', fromNotes: true, units: 'cm', fields: Object.entries(KID_PANTS).map(([k, d]) => [`p${k[0].toUpperCase()}${k.slice(1)}`, `${LABELS[k]} (cm)`, d]), make: (c, m) => kidPants(m) },
  { id: 'kids-sleeve', name: 'Sleeve block: all sizes', base: 'kids-bodice-junior', fromNotes: true, units: 'cm', fields: [['sArmhole', 'Total armhole (cm)', 37.6], ['sPahd', 'Pattern armhole depth (cm)', 16.1], ['sLength', 'Sleeve length (cm)', 48.5], ['sCuff', 'Cuff (cm)', 15], ['sDrop', 'Crown halfway drop (cm)', 1]], make: (c, m) => kidSleeve(m) },
]);

/** The child a Kids style is made for (its 3D body): toddler (2), children (5–9) or junior (10–18). */
export function kidGroupOf(id) {
  if (/toddler|kids-pants/.test(id)) return 'toddler'; // the pants block is the notes' Size 2
  if (/junior/.test(id)) return 'junior';
  return 'children';
}
