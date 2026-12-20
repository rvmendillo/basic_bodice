// The Basic Blazer Block from the class notes (its own table: +3 ease; bigger allowances) and the classic three-panel
// blazer made from it. Coordinates as the bodice block: inches, y up, Waist at 0, CB at x = 0, the front drawn GAP to
// the right of the back.
import { fmt, roundTo, BODICE_FIELDS, GAP, SEAMS, armholeMark, dartChartRow, cleanCurves } from '../calc.js';
import { armholePath, flatten, neckCurve, hipCurve } from '../draw.js';
import { P, dist, smooth, runs, sideOf, midP } from './ops.js';
import { step, fmtIn } from './skirts.js';
import { makePiece, dartVs, shoulderGuide } from './bodice.js';

/** The blazer's ease on bust, waist and hip (notes: +3). */
export const BLAZER_EASE = 3;
/** Side of the neck to the knuckle for Size 8 when not measured (standard practice). */
export const BLAZER_LENGTH = 26;
/** The notes' allowances for the blazer (inches); CF 4/8 for an open front (6/8 with a zipper). */
export const BLAZER_ALLOWANCES = Object.freeze({ neck: 2 / 8, shoulder: 4 / 8, side: 4 / 8, panel: 4 / 8, armhole: 3 / 8, cb: 6 / 8, cf: 4 / 8, hem: 10 / 8, lapel: 4 / 8, collar: 2 / 8 });
const r8 = (v) => roundTo(v, 8);
const up8 = (v) => Math.ceil(v * 8 - 1e-9) / 8; // FSL: the notes' 1 1/8 is 2/5 of 2 5/8 (1.05) rounded up to the eighth
const down8 = (v) => Math.floor(v * 8 + 1e-9) / 8; // USL: the notes' 7 is (13 4/8 + 14 6/8) / 4 (7.0625) rounded down to the eighth

function landOnLevel(from, yv, L, dir, why) {
  const dy = from.y - yv;
  if (Math.abs(dy) > L) throw new Error(why);
  return P(from.x + dir * Math.sqrt(L * L - dy * dy), yv);
}
/** USL from a side seam point through the bust mark, and its 3/8 guide squared toward `sign` (+1 right, -1 left). */
function uslFrom(ss, through, len, sign) {
  const d = dist(ss, through), u = P((through.x - ss.x) / d, (through.y - ss.y) / d), top = P(ss.x + u.x * len, ss.y + u.y * len);
  let n = P(-u.y, u.x);
  if (Math.sign(n.x) !== sign) n = P(-n.x, -n.y);
  return { top, guide: P(top.x + n.x * 3 / 8, top.y + n.y * 3 / 8) };
}

/** The Basic Blazer Block: the shape of compute() (garment 'blazer'), with its back and front as edges for the styles. */
export function computeBlazer(m, opt = {}) {
  const den = opt.den || 8, f = (v) => fmt(v, den);
  for (const [k, label] of BODICE_FIELDS) {
    if (!(Number.isFinite(m[k]) && m[k] > 0)) throw new Error(`${label} must be a positive number.`);
  }
  const row = (exact, s) => { const plus1 = exact + BLAZER_EASE, half = plus1 / 2, quarter = plus1 / 4; return { exact, plus1, half, quarter, F: quarter + s * 0.25, B: quarter - s * 0.25 }; };
  const table = { bust: row(m.bust, +1), waist: row(m.waist, +1), hip: row(m.hip, -1), ease: BLAZER_EASE };
  const x = { fwl: m.frontWaistLength + 0.5, bwl: m.backWaistLength + 0.5, neck: m.neckline + 0.5, bd: m.bustDistance + 0.5, bp: m.bustPoint + 0.25, sl: m.shoulderLength + 0.25, fc: m.frontChest + 1, bc: m.backChest + 1, whl: m.waistHipLevel };
  const steps = [];
  const line = (label, formula, value, extra) => ({ label, formula, value, display: value == null ? '' : f(value), extra });
  const add = (n, title, text, lines = []) => steps.push({ n, title, text, lines });
  add('0', 'Blazer measurements', 'Bust, waist and hip + 3, then ½ and ¼: front bust and waist ¼ + 2/8, back ¼ − 2/8; front hip ¼ − 2/8, back hip ¼ + 2/8. FWL, BWL, neckline and bust distance + 4/8; bust point and shoulder length + 2/8; front and back chest + 1; waist-hip level as measured.', [
    line('Front / back bust', `¼ (${f(m.bust)} + 3) ± 2/8`, table.bust.F, `back ${f(table.bust.B)}`),
    line('Front / back waist', `¼ (${f(m.waist)} + 3) ± 2/8`, table.waist.F, `back ${f(table.waist.B)}`),
    line('Front / back hip', `¼ (${f(m.hip)} + 3) ∓ 2/8`, table.hip.F, `back ${f(table.hip.B)}`),
    line('FWL / BWL', '+ 4/8', x.fwl, `BWL ${f(x.bwl)}`), line('Neckline', '+ 4/8', x.neck), line('Bust distance', '+ 4/8', x.bd),
    line('Bust point', '+ 2/8', x.bp), line('Shoulder length', '+ 2/8', x.sl), line('Front / back chest', '+ 1', x.fc, `back ${f(x.bc)}`),
  ]);
  // 1. square
  const half = table.hip.half, CF = half;
  const CBW = P(0, 0), CBH = P(0, -x.whl), CFW = P(CF, 0), CFH = P(CF, -x.whl), sideHip = P(table.hip.B, -x.whl);
  add('1', 'Waist-Hip square', 'Lower left square: vertical the waist-hip level, horizontal ½ hip (with ease). Label CB, CF, Hip and Waist. Mark the back hip from CB and the front hip to CF.', [
    line('Vertical: waist-hip level', 'as measured', x.whl), line('Horizontal: ½ hip', `(${f(m.hip)} + 3) / 2`, half),
    line('Back hip', '¼ + 2/8', table.hip.B), line('Front hip', '¼ − 2/8', table.hip.F),
  ]);
  const NCB = P(0.5, 0);
  add('2', 'New Center Back', 'Mark in 4/8 from CB-Waist (NCB) and curve to CB-Hip.', [line('NCB', '4/8', 0.5)]);
  const bssDist = table.waist.B + 1.25, BSS = P(NCB.x + bssDist, 0), bdx = (NCB.x + BSS.x) / 2;
  add('3', 'Back Side Seam', 'BSS = back waist + 1 2/8 (dart opening) from NCB; connect to the side hip by curve. Back dart: halfway of NCB and BSS, opening 1 2/8 (5/8 each side), depth 5 6/8.', [
    line('BSS from NCB', `${f(table.waist.B)} + 1 2/8`, bssDist), line('Back dart from NCB', `${f(bssDist)} / 2`, bssDist / 2), line('Depth', '5 6/8', 5.75),
  ]);
  const fssDist = table.waist.F + 1, FSS = P(CF - fssDist, 0), fdx = CF - x.bd / 2;
  add('4', 'Front Side Seam', 'FSS = front waist + 1 (dart opening) from CF-Waist; connect to the side hip by curve. Front dart: ½ bust distance from CF-Waist, opening 1 (4/8 each side), depth 4 4/8.', [
    line('FSS from CF', `${f(table.waist.F)} + 1`, fssDist), line('Front dart from CF', `${f(x.bd)} / 2`, x.bd / 2), line('Depth', '4 4/8', 4.5),
  ]);
  // 5. front neck and shoulder
  const FWL = P(CF, x.fwl), fnwX = x.neck / 2 / 3 + 3 / 8, fnw = r8(fnwX), FNW = P(CF - fnw, x.fwl), frontNeckMark = P(CF - 3 / 8, x.fwl);
  const fnhX = x.neck / 2 / 3, fnh = r8(fnhX), FNH = P(FNW.x, FNW.y + fnh), fsl = up8(2 / 5 * fnh), fslY = FNW.y + fsl;
  const FSP = landOnLevel(FNH, fslY, x.sl, -1, `Front shoulder: Shoulder Length + 2/8 (${f(x.sl)}) is shorter than the drop from FNH to FSL (${f(fsl)}).`);
  const frontShoulderGuide = shoulderGuide(FSP, FNH);
  add('5', 'Front neck and shoulder', 'FWL up from CF-Waist. FNW = ½ neckline ÷ 3 + 3/8, square left from FWL; mark in 3/8 for the curve guide. FNH = ½ neckline ÷ 3, square up; curve the neckline. FSL = 2/5 FNH: square up from FNW along FNH, then square left. Shoulder length from FNH down to FSL; mark down 3/8 perpendicular to it.', [
    line('FWL', 'Front Waist Length + 4/8', x.fwl), line('FNW', `${f(x.neck)} / 2 / 3 + 3/8 = ${fnwX.toFixed(4)}`, fnw),
    line('FNH', `${f(x.neck)} / 2 / 3 = ${fnhX.toFixed(4)}`, fnh), line('FSL', `2/5 × ${f(fnh)}, to the eighth above`, fsl), line('Shoulder length', 'Shoulder Length + 2/8', x.sl),
  ]);
  const dartTop = P(fdx, FNH.y + (FSP.y - FNH.y) * (fdx - FNH.x) / (FSP.x - FNH.x)), bustY = dartTop.y - x.bp, BP = P(fdx, bustY);
  const frontBustMark = P(CF - table.bust.F, bustY);
  add('6', 'Bust point', 'Square up the front dart location until the shoulder length; from the shoulder along it, square down the bust point length. Square left and right: the bust line. Mark the front bust from CF-Bust.', [
    line('Bust point', 'Bust Point + 2/8', x.bp), line('Bust level above waist', 'computed', bustY), line('Front bust', '¼ + 2/8', table.bust.F),
  ]);
  const BWL = P(0, x.bwl), bnw = fnw + 2 / 8, BNW = P(bnw, x.bwl), backNeckMark = P(3 / 8, x.bwl), bnh = r8(bnw / 2), BNH = P(bnw, x.bwl + bnh);
  add('7', 'Back neck', 'BWL up from CB-Waist. BNW = FNW + 2/8, square right from BWL; mark right 3/8. BNH = BNW ÷ 2, square up; curve the neckline.', [
    line('BWL', 'Back Waist Length + 4/8', x.bwl), line('BNW', `${f(fnw)} + 2/8`, bnw), line('BNH', `${f(bnw)} / 2`, bnh),
  ]);
  const chestY = (x.bwl + bustY) / 2, fcDist = r8(x.fc / 2), bcDist = r8(x.bc / 2), FC = P(CF - fcDist, chestY), BC = P(bcDist, chestY);
  add('8', 'Chest level', 'Halfway between BWL and the bust line, square to CF. Front chest = ½ front chest from CF-Chest; back chest = ½ back chest from CB-Chest.', [
    line('Chest level above waist', 'halfway', chestY), line('Front chest', `${f(x.fc)} / 2`, fcDist), line('Back chest', `${f(x.bc)} / 2`, bcDist),
  ]);
  const bsl = bnw + 6 / 8, bslY = chestY + bsl;
  const BSP = landOnLevel(BNH, bslY, x.sl, +1, `Back shoulder: Shoulder Length + 2/8 (${f(x.sl)}) is shorter than the drop from BNH to BSL. Check Bust Point, the waist lengths and Neckline.`);
  const backShoulderGuide = shoulderGuide(BSP, BNH);
  add('9', 'Back shoulder', 'BSL = BNW + 6/8: square up from ½ back chest, then square right. Shoulder length from BNH down to BSL; mark down 3/8 perpendicular to it.', [
    line('BSL', `${f(bnw)} + 6/8`, bsl), line('Shoulder length', 'Shoulder Length + 2/8', x.sl),
  ]);
  const backShoulderMid = midP(BNH, BSP), bLoc = P(bdx, 0), dd = dist(bLoc, backShoulderMid);
  const crossChest = P(backShoulderMid.x + (bLoc.x - backShoulderMid.x) * (backShoulderMid.y - chestY) / backShoulderMid.y, chestY);
  const backApex = P(crossChest.x + (bLoc.x - backShoulderMid.x) / dd, crossChest.y + (bLoc.y - backShoulderMid.y) / dd), frontApex = P(fdx, bustY - 1);
  const CBChest = P(0, chestY);
  // below the waist (standard practice: the notes' blazer darts stop at the waist; the bodice block's Waist Dart Intake Chart is used)
  const dRow = dartChartRow(m.hip - m.waist), room = x.whl - 1;
  const lower = (cx, open, leg) => (leg ? { l: P(cx - open, 0), r: P(cx + open, 0), tip: P(cx, -Math.min(leg, room)) } : null);
  const backDart = { l: P(bdx - 5 / 8, 0), r: P(bdx + 5 / 8, 0), apex: backApex, x: bdx, lower: lower(bdx, 5 / 8, dRow.back[0]?.leg) };
  const frontDart = { l: P(fdx - 0.5, 0), r: P(fdx + 0.5, 0), apex: frontApex, x: fdx, lower: lower(fdx, 0.5, dRow.front[0]?.leg) };
  add('10', 'Darts', 'Front: 1" down from the bust point, connect to the opening. Back: from halfway of the back shoulder length to the back dart location; along it, 1" down from the chest line, connect to the opening. Connect NCB and CB-Chest. Standard practice: below the waist each dart follows the Waist Dart Intake Chart, as on the bodice block.', [
    line('Front dart tip above waist', 'Bust − 1', frontApex.y), line('Back dart tip above waist', '1" below chest along the line', backApex.y),
  ]);
  const ncbAtBust = P(NCB.x * (chestY - bustY) / chestY, bustY);
  const dw = backApex.y > bustY ? (2 * 5 / 8) * (backApex.y - bustY) / backApex.y : 0;
  const backBustMark = P(ncbAtBust.x + table.bust.B + dw, bustY);
  add('11', 'Back bust', 'Mark the back bust from CB-Bust, skipping the back dart and CB.', [line('Back bust', '¼ − 2/8', table.bust.B), line('Back dart skipped', 'measured', dw)]);
  const uslX = (x.fwl + x.bwl) / 4, usl = down8(uslX), fU = uslFrom(FSS, frontBustMark, usl, +1), bU = uslFrom(BSS, backBustMark, usl, -1);
  add('12', 'Underarm Side Length (USL)', 'USL = (FWL + BWL) ÷ 4: square up from FSS through the front bust, then square in 3/8 perpendicular to the USL. The same for BSS.', [
    line('USL', `(${f(x.fwl)} + ${f(x.bwl)}) / 4 = ${uslX.toFixed(4)}, to the eighth below`, usl),
  ]);
  const cv = cleanCurves(opt.curves), fArm = armholeMark(FC, fU.guide, cv.armFront), bArm = armholeMark(BC, bU.guide, cv.armBack);
  add('13', 'Armhole', 'Connect the shoulder length, the chest and the USL by curve.');
  // blazer length: side of the neck to the knuckle
  const L = m.blazerLength ?? BLAZER_LENGTH, hemY = Math.min(FNH.y - L, -x.whl), short = FNH.y - L > -x.whl;
  add('C', 'Cutting Layout', 'Trace each piece. Grainline parallel to CB and CF. Allowances: neckline 2/8, shoulder 4/8, side and panel 4/8, armhole 3/8, CB 6/8, CF 4/8 (open front; 6/8 with a zipper), hem 1 2/8.', [
    line('Blazer length (side of the neck to the knuckle)', m.blazerLength == null ? `${f(BLAZER_LENGTH)} (Size 8, standard practice)` : 'as measured', L,
      short ? `shorter than the block (${f(FNH.y + x.whl)} to the hip line): the hem is at the hip line` : undefined),
  ]);

  // the front, GAP to the right
  const sh = (q) => P(q.x + GAP, q.y);
  const fp = { CFW, CFH, FSS, FWL, FNW, frontNeckMark, FNH, FSP, frontShoulderGuide, dartTop, BP, FC, frontBustMark, CFChest: P(CF, chestY), CFBust: P(CF, bustY), sideHipF: sideHip, fUSLTop: fU.top, fUSLGuide: fU.guide, fArmMark: fArm.mark };
  for (const k of Object.keys(fp)) fp[k] = sh(fp[k]);
  for (const k of ['l', 'r', 'apex']) frontDart[k] = sh(frontDart[k]);
  frontDart.x += GAP;
  if (frontDart.lower) frontDart.lower = { l: sh(frontDart.lower.l), r: sh(frontDart.lower.r), tip: sh(frontDart.lower.tip) };
  const pts = {
    CBW, CBH, sideHip, NCB, BSS, BWL, BNW, backNeckMark, BNH, BSP, backShoulderGuide, BC, CBChest, CBBust: P(0, bustY), backBustMark, backShoulderMid,
    bUSLTop: bU.top, bUSLGuide: bU.guide, bArmMark: bArm.mark, fslY, bslY, CBHem: P(0, hemY), sideHem: P(sideHip.x, hemY), ...fp,
    sideHemF: P(fp.sideHipF.x, hemY), CFHem: P(fp.CFW.x, hemY),
  };
  const p = pts;
  const arms = {
    front: armholePath(p.FSP, p.frontShoulderGuide, p.FC, p.fArmMark, p.fUSLGuide, p.fUSLTop, cv.armTension),
    back: armholePath(p.BSP, p.backShoulderGuide, p.BC, p.bArmMark, p.bUSLGuide, p.bUSLTop, cv.armTension),
  };
  const fl = (d) => flatten(d);
  const neckB = fl([{ M: p.BNH }, { C: neckCurve(p.BNH, p.backNeckMark, cv.neck) }, { L: p.BWL }]);
  const neckF = fl([{ M: p.FWL }, { L: p.frontNeckMark }, { C: (() => { const s = neckCurve(p.FNH, p.frontNeckMark, cv.neck); return [s[1], s[0], p.FNH]; })() }]);
  const edges = {
    back: [
      [[p.CBHem, p.sideHem], 'hem'], [[p.sideHem, p.sideHip], 'side'], [fl([{ M: p.BSS }, { C: hipCurve(p.BSS, p.sideHip, cv.hip) }]).reverse(), 'side'],
      [[p.BSS, p.bUSLTop], 'side'], [fl(arms.back).reverse(), 'armhole'], [[p.BSP, p.BNH], 'shoulder'], [neckB, 'neck'],
      [[p.BWL, p.CBChest, p.NCB], 'cb'], [fl([{ M: p.NCB }, { C: hipCurve(p.NCB, p.CBH, cv.hip) }]), 'cb'], [[p.CBH, p.CBHem], 'cb'],
    ],
    front: [
      [[p.CFHem, p.FWL], 'cf'], [neckF, 'neck'], [[p.FNH, p.FSP], 'shoulder'], [fl(arms.front), 'armhole'], [[p.fUSLTop, p.FSS], 'side'],
      [fl([{ M: p.FSS }, { C: hipCurve(p.FSS, p.sideHipF, cv.hip) }]), 'side'], [[p.sideHipF, p.sideHemF], 'side'], [[p.sideHemF, p.CFHem], 'hem'],
    ],
  };
  const summary = {
    halfHip: half, backHip: table.hip.B, frontHip: table.hip.F, backWaist: table.waist.B, frontWaist: table.waist.F, bssDist, fssDist,
    fnw, fnh, fsl, bnw, bnh, bsl, fcDist, bcDist, frontBust: table.bust.F, backBust: table.bust.B, usl, bustY, chestY, gap: GAP, hemY, length: L,
  };
  return {
    garment: 'blazer', table, steps, pts, darts: { back: backDart, front1: frontDart }, arms, edges, summary, den, curves: cv, seam: SEAMS.includes(opt.seam) ? opt.seam : 0,
    gap: GAP, width: half + GAP, top: Math.max(FNH.y, BNH.y), bottom: hemY, x,
  };
}

/** The blazer's back and front as tagged outlines. */
export const blazerOutlines = (c) => ({ back: runs(c.edges.back), front: runs(c.edges.front) });
/** The back neckline's length (CB to the shoulder), measured on the drafted block. */
export const backNeckOf = (c) => c.edges.back[6][0].slice(1).reduce((s, q, i) => s + dist(c.edges.back[6][0][i], q), 0);

function blazerBlock(c) {
  const o = blazerOutlines(c), p = c.pts, sm = midP(p.FNH, p.FSP);
  const facing = [[sm, p.BP], [p.BP, P(p.BP.x, p.CFHem.y)]];
  return {
    pieces: [
      makePiece('Blazer back', o.back, 'Cut 2', 'back', { darts: dartVs(c.darts.back) }),
      makePiece('Blazer front', o.front, 'Cut 2', 'front', { darts: dartVs(c.darts.front1), lines: facing }),
    ],
    steps: [
      step('K1', 'CF facing', 'From halfway of the front shoulder to the bust point, then down to the hem (the dashed line): the facing, cut from the front.'),
      step('K2', 'Lining', 'Cut the lining from the other panels; add a vent or a folded pleat at CB.'),
      step('K3', 'Interfacing', 'Fusible interfacing (haircloth) on the front and the facing.'),
      step('K4', 'Blazer length', `Side of the neck to the knuckle: ${fmtIn(c.summary.length)}.`),
      step('K5', 'Shoulder pads', 'Add 4/8 at the shoulder tip for shoulder pads.'),
    ],
    allowances: BLAZER_ALLOWANCES,
  };
}

/** Where the horizontal y = Y crosses a flattened armhole (the crossing nearest `x0`); it must cross. */
function armholeAtY(arm, Y, x0) {
  let best = null;
  for (let i = 1; i < arm.length; i++) {
    const a = arm[i - 1], b = arm[i];
    if ((a.y - Y) * (b.y - Y) > 0 || a.y === b.y) continue;
    const q = P(a.x + (b.x - a.x) * (Y - a.y) / (b.y - a.y), Y);
    if (!best || Math.abs(q.x - x0) < Math.abs(best.x - x0)) best = q;
  }
  if (!best) throw new Error('The back panel seam does not reach the armhole: check Back Chest and Bust Point.');
  return best;
}
/** Where the vertical x = X crosses a flattened armhole below `yMax`. */
function armholeAtX(arm, X, yMax) {
  for (let i = 1; i < arm.length; i++) {
    const a = arm[i - 1], b = arm[i];
    if ((a.x - X) * (b.x - X) > 0 || a.x === b.x) continue;
    const q = P(X, a.y + (b.y - a.y) * (X - a.x) / (b.x - a.x));
    if (q.y <= yMax) return q;
  }
  throw new Error('The side front seam does not reach the armhole: check Front Chest and Bust.');
}

/** Classic three-panel blazer. */
function threePanel(c) {
  const o = blazerOutlines(c), p = c.pts, s = c.summary, hipY = p.CBH.y, hemY = s.hemY;
  // back: BSG from the back chest down; A 2" above the bust line on the armhole
  const BSG = p.BC.x, bArm = flatten(c.arms.back), uB = p.bUSLTop.y;
  const A = armholeAtY(bArm, Math.min(Math.max(s.bustY + 2, uB + 0.25), p.BC.y - 0.25), BSG + 1);
  const B = P(BSG - 6 / 8, 0), C = P(BSG - 4 / 8, hipY), D = P(BSG + 4 / 8, 0), Ch = P(C.x, hemY);
  const seamB = [...smooth([A, B, C]), Ch], seamSB = [...smooth([A, D, C]), Ch];
  // front: FSG from the front chest down; E, F, G, H
  const FSG = p.FC.x, side = p.frontBustMark.x, E = P(FSG + (side - FSG) / 3, s.bustY);
  const Ea = armholeAtX(flatten(c.arms.front), E.x, p.FC.y);
  const F = P(Math.max(FSG - 12 / 8, p.FSS.x + 4 / 8), 0), // standard practice: kept 4/8 inside the side seam on a narrow side front
    G = P(FSG + (p.sideHipF.x - FSG) / 4, hipY), H = P(FSG - 2 / 8, 0), Gh = P(G.x, hemY);
  const seamSF = [Ea, ...smooth([E, F, G]), Gh], seamF = [Ea, ...smooth([E, H, G]), Gh];
  const pieces = [
    makePiece('Back', sideOf(o.back, A, Ch, p.BWL, seamB), 'Cut 2', 'back', { notches: [B] }),
    makePiece('Side back', sideOf(o.back, A, Ch, p.sideHip, seamSB), 'Cut 2', 'back', { notches: [D] }),
    makePiece('Side front', sideOf(o.front, Ea, Gh, p.sideHipF, seamSF), 'Cut 2', 'front', { notches: [F] }),
    makePiece('Front', sideOf(o.front, Ea, Gh, p.FWL, seamF), 'Cut 2', 'front', { notches: [H], darts: dartVs(c.darts.front1) }),
  ];
  const steps = [
    step('P1', 'Side guides', 'FSG: a vertical line from the front chest at the armhole down to the hip. BSG: the same at the back.'),
    step('P2', 'Back panel', `From the bust line at BSG square up 2", then square right to the armhole = A. Waist at BSG, 6/8 toward CB = B. Hip at BSG, 4/8 toward CB = C. Curve A–B and B–C; erase the back dart.`),
    step('P3', 'Side back', 'Waist at BSG, 4/8 toward the side seam = D. Curve A–D and D–C.'),
    step('P4', 'Side front', `At the bust line divide FSG to the side seam into 3: the first mark from FSG = E. Waist at FSG, 1 4/8 toward the side seam = F (standard practice: at least 4/8 inside the side seam). At the hip line divide FSG to the side seam into 4: the first mark = G (${fmtIn(G.x - FSG)} from FSG). Curve E (up to the armhole) to F, and F to G.`),
    step('P5', 'Front panel', 'Waist at FSG, 2/8 toward the side seam = H. Curve E (up to the armhole) to H, and H to G.'),
    step('P6', 'Three panels', 'Side back and side front meet at the side seam: sew them together (or match the side seams and cut them as one side panel). Allowances: neckline 2/8, shoulder 4/8, side and panel 4/8, armhole 3/8, CB 6/8, CF 6/8 (zipper) or 4/8 (open front), hem 1 2/8.'),
  ];
  return { pieces, steps, allowances: BLAZER_ALLOWANCES };
}

export const BLAZER_FIELDS = [['blazerLength', 'Blazer length (side of neck to knuckle)', BLAZER_LENGTH]];
export const BLAZER_STYLES = Object.freeze([
  { id: 'blazer-basic', name: 'Basic blazer block', base: 'bodice-basic', fromNotes: true, blazer: true, make: blazerBlock, fields: BLAZER_FIELDS },
  { id: 'blazer-three-panel', name: 'Classic three-panel blazer', base: 'blazer-basic', fromNotes: true, blazer: true, make: threePanel, fields: BLAZER_FIELDS },
]);
export const _test = { armholeAtX, armholeAtY };
