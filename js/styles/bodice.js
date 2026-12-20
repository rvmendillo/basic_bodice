// Bodice styles 2–5 from the class notes, made from the Basic Bodice Block, Pattern 2 (one front dart, js/calc.js):
// shoulder bust dart, side bust dart, princess from the shoulder, princess from the armhole. Coordinates as the block:
// inches, y up, Waist at 0, the front drawn the block's gap to the right of the back.
import { roundTo } from '../calc.js';
import { pieceOutlines, armholePath, flatten } from '../draw.js';
import { P, dist, rotate, spreadAngle, smooth, runs, untag, sideOf, turnT, dedupeT, withVertex, nearestIndex, toward, midP, squareOff, tag } from './ops.js';
import { step, fmtIn } from './skirts.js';

/** The notes' allowances for the bodice styles (inches). */
export const BODICE_ALLOWANCES = Object.freeze({ neck: 2 / 8, shoulder: 4 / 8, armhole: 4 / 8, side: 4 / 8, panel: 4 / 8, cb: 6 / 8, hem: 10 / 8 });

/** A style piece from a tagged outline. */
export const makePiece = (name, poly, cut, color, extra = {}) => ({ name, ...untag(poly), cut, color, darts: [], notches: [], lines: [], ...extra });

/** The block's outline split into its edges (each edge's points, the end shared with the next edge). */
export function edgeLists(o) {
  const n = o.pts.length;
  return o.starts.map((s, i) => {
    const e = i + 1 < o.starts.length ? o.starts[i + 1] : n;
    return [...o.pts.slice(s, e), o.pts[e % n]];
  });
}
const BACK_KINDS = ['hem', 'side', 'side', 'armhole', 'shoulder', 'neck', 'cb', 'cb'];
const FRONT_KINDS = ['fold', 'neck', 'shoulder', 'armhole', 'side', 'side', 'hem'];
/** The block's back and front as edge lists, and as tagged outlines. */
export function blockEdges(c) {
  const [b, f] = pieceOutlines({ ...c, seam: 0 }).map(edgeLists);
  return { backEdges: b, frontEdges: f, back: runs(b.map((e, i) => [e, BACK_KINDS[i]])), front: runs(f.map((e, i) => [e, FRONT_KINDS[i]])) };
}
/** The darts of a piece as V's for drawing: each [l, apex, r], the waist dart and its part below the waist. */
export const dartVs = (d) => [{ l: d.l, apex: d.apex, r: d.r }, ...(d.lower ? [{ l: d.lower.l, apex: d.lower.tip, r: d.lower.r }] : [])];
/** 3/8 square down from the shoulder at the shoulder tip (the armhole guide, as the block's step 9). */
export function shoulderGuide(tip, from) {
  const d = dist(tip, from), n1 = P(-(tip.y - from.y) / d, (tip.x - from.x) / d), n = n1.y <= 0 ? n1 : P(-n1.x, -n1.y);
  return P(tip.x + n.x * 3 / 8, tip.y + n.y * 3 / 8);
}

/** Style 2: the front with a shoulder bust dart (opening ½ Bust ÷ 9), the armhole re-curved. */
export function shoulderDart(c, m) {
  const p = c.pts, u = c.stages.frontUSL, e = blockEdges(c);
  const w = roundTo(m.bust / 2 / 9, 8), BP = p.BustPt, M = midP(p.FNH, p.FSP);
  const ang = spreadAngle(w, dist(BP, M)); // the side of the dart turns about the bust point: the opening is w at the shoulder
  const M2 = rotate(M, BP, ang), FSP2 = rotate(p.FSP, BP, ang), T = toward(BP, M, 1);
  const arm = flatten(armholePath(FSP2, shoulderGuide(FSP2, M2), p.FC, u.arm.mark, u.guide, u.top, c.curves.armTension));
  const f = e.frontEdges;
  const front = runs([[f[0], 'fold'], [f[1], 'neck'], [[p.FNH, M, M2, FSP2], 'shoulder'], [arm, 'armhole'], [f[4], 'side'], [f[5], 'side'], [f[6], 'hem']]);
  return { ...e, front, w, ang, BP, M, M2, T, FSP2, dart: { l: M2, apex: T, r: M } };
}
const bodySteps = (w, m) => [
  step('S1', 'Bust dart opening', `½ Bust ÷ 9: (${fmtIn(m.bust)} ÷ 2) ÷ 9 = ${fmtIn(w)}. Mark halfway of the front shoulder length.`),
  step('S2', 'Dart tip', 'Connect the halfway mark to the bust point with a straight line. Mark 1" up from the bust point along it: the dart tip.'),
  step('S3', 'Opening', `Mark the opening (${fmtIn(w)}) left from the halfway of the shoulder length; connect the opening to the tip.`),
  step('S4', 'Dart location', 'Halfway of the opening, connected to the tip.'),
  step('S5', 'Re-draft', 'Close the shoulder dart temporarily toward CF and re-draft: FSL from FNH, square left; the shoulder length, squared down from FNH until it touches the re-drafted FSL; the front chest, ½ front chest from CF-Chest.'),
  step('S6', 'Armhole', 'Open the dart. Re-curve the armhole through the USL, the front chest and the shoulder.'),
];
const backPiece = (e, c, name = 'Bodice back') => makePiece(name, e.back, 'Cut 2', 'back', { darts: dartVs(c.darts.back) });

function style2(c, m) {
  const s = shoulderDart(c, m);
  return {
    pieces: [backPiece(s, c), makePiece('Bodice front', s.front, 'Cut 1 on fold', 'front', { darts: [s.dart, ...dartVs(c.darts.front1)] })],
    steps: bodySteps(s.w, m), allowances: BODICE_ALLOWANCES,
  };
}

/** Style 3: the shoulder dart closed to the bust point, its opening moved to a side dart 1 2/8 below the bust line. */
function style3(c, m) {
  const s = shoulderDart(c, m), p = c.pts, u = c.stages.frontUSL;
  const Sd = toward(p.frontBustMark, p.FSS, 10 / 8); // 1 2/8 down along USL from the bust line
  let poly = withVertex(s.front, Sd);
  const i0 = nearestIndex(poly, s.M2), i1 = nearestIndex(poly, Sd);
  const turned = poly.slice(i0, i1 + 1).map((q) => turnT(q, s.BP, -s.ang)); // close the shoulder dart: the side opens at Sd
  const SdUp = turned[turned.length - 1];
  poly = dedupeT([...poly.slice(0, i0), ...turned.slice(0, -1), tag(SdUp, 'side'), ...poly.slice(i1)]);
  const loc = midP(Sd, SdUp), tip = toward(s.BP, loc, 1);
  const steps = [
    ...bodySteps(s.w, m),
    step('D1', 'Shoulder dart opening', 'Connect the shoulder dart opening to the bust point.'),
    step('D2', 'Side dart opening', `Mark down 1 2/8 along USL from the bust line (${fmtIn(dist(Sd, u.top))} from the USL top); connect to the bust point.`),
    step('D3', 'Close', 'Close the shoulder dart to the bust point permanently.'),
    step('D4', 'Cut', 'Cut from the 1 2/8 mark to the bust point; add paper under it.'),
    step('D5', 'True the side', 'Fold the side dart upward and cut the excess along USL.'),
    step('D6', 'Side dart location', 'Halfway of the opening, connected to the bust point.'),
    step('D7', 'Dart finishing', `Mark 1" from the bust point along the location and re-draft the legs (opening ${fmtIn(dist(Sd, SdUp))}).`),
  ];
  return {
    pieces: [backPiece(s, c), makePiece('Bodice front', poly, 'Cut 1 on fold', 'front', { darts: [{ l: SdUp, apex: tip, r: Sd }, ...dartVs(c.darts.front1)] })],
    steps, allowances: BODICE_ALLOWANCES,
  };
}

/** A dart's seam lines below its point: [leg at the waist, the tip below the waist, the hip] (left or right leg). */
function dartRun(d, leg, hipY) {
  const hip = P(d.x, hipY);
  return d.lower ? [d[leg], d.lower.tip, hip] : [d[leg], hip];
}
/** The back cut on its dart line from `top` (on the outline) to the hip: CB and SB, the dart removed. */
function backPanels(e, c, topL, topR, viaTop = []) {
  const d = c.darts.back, hipY = c.bottom, hip = P(d.x, hipY);
  const seamL = [topL, ...viaTop[0] ?? [], ...dartRun(d, 'l', hipY)], seamR = [topR, ...viaTop[1] ?? [], ...dartRun(d, 'r', hipY)];
  const p = c.pts;
  return [
    makePiece('CB', sideOf(e.back, topL, hip, p.BWL, seamL), 'Cut 2', 'back', { notches: [d.l] }),
    makePiece('SB', sideOf(e.back, topR, hip, p.sideHip, seamR), 'Cut 2', 'back', { notches: [d.r] }),
  ];
}
const panelSteps = [
  step('Q1', 'Panel seam', 'Extend the dart location to the hem.'),
  step('Q2', 'Cut', 'Cut the panel seam from the hem to the shoulder, removing the waist and shoulder darts.'),
  step('Q3', 'Label', 'Label CF, SF (side front), SB (side back) and CB. Allowances: neck 2/8, shoulder 4/8, armhole 4/8, side 4/8, panel 4/8, CB 6/8, hem 1 2/8 (fold the hem before cutting the side seams).'),
];

/** Style 4: princess from the shoulder (style 2 with one front waist dart, cut on the dart lines). */
function style4(c, m) {
  const s = shoulderDart(c, m), p = c.pts, d = c.darts.front1, hipY = c.bottom, hip = P(d.x, hipY);
  const seamL = [s.M2, s.T, s.BP, ...dartRun(d, 'l', hipY)], seamR = [s.M, s.T, s.BP, ...dartRun(d, 'r', hipY)];
  const H = p.backShoulderMid, bd = c.darts.back;
  const back = backPanels(s, c, H, H, [[bd.apex], [bd.apex]]);
  const pieces = [
    ...back,
    makePiece('SF', sideOf(s.front, s.M2, hip, p.sideHipF, seamL), 'Cut 2', 'front', { notches: [d.l] }),
    makePiece('CF', sideOf(s.front, s.M, hip, p.FWL, seamR), 'Cut 1 on fold', 'front', { notches: [d.r] }),
  ];
  return { pieces, steps: [...bodySteps(s.w, m), ...panelSteps], allowances: BODICE_ALLOWANCES };
}

/** Style 5: princess from the armhole. */
function style5(c, m) {
  const s = shoulderDart(c, m), p = c.pts, d = c.darts.front1, hipY = c.bottom, hip = P(d.x, hipY);
  // front: the shoulder dart tip to the front chest, 2/8 squared up at its halfway, curved
  const up = (q) => q.y > midP(p.FC, s.T).y;
  const curve = smooth([p.FC, squareOff(p.FC, s.T, 2 / 8, up), s.T]);
  const seamL = [...curve, s.BP, ...dartRun(d, 'l', hipY)], seamR = [...curve, s.BP, ...dartRun(d, 'r', hipY)];
  const sf = sideOf(s.front, p.FC, hip, p.sideHipF, seamL);
  const raw = sideOf(s.front, p.FC, hip, p.FWL, seamR);
  // close the shoulder dart permanently: the part from the front chest to the dart and the curve turn about the bust point
  const iM2 = nearestIndex(raw, s.M2), iBP = raw.length - 1 - [...raw].reverse().findIndex((q) => dist(q, s.BP) < 1e-6);
  const cf = dedupeT(raw.map((q, i) => (i <= iM2 || i > iBP ? turnT(q, s.BP, -s.ang) : q)));
  // back: both dart legs at the bust line to the back chest, 1/8 squared left at halfway, curved
  const bd = c.darts.back, by = c.summary.bustY;
  const atBust = (q) => (bd.apex.y > by ? P(bd.apex.x + (q.x - bd.apex.x) * (bd.apex.y - by) / (bd.apex.y - q.y), by) : bd.apex);
  const Lb = atBust(bd.l), Rb = atBust(bd.r), left = (q) => q.x < midP(p.BC, Lb).x;
  const cL = smooth([p.BC, squareOff(p.BC, Lb, 1 / 8, left), Lb]).slice(1), cR = smooth([p.BC, squareOff(p.BC, Rb, 1 / 8, left), Rb]).slice(1);
  const back = backPanels(s, c, p.BC, p.BC, [cL, cR]);
  const steps = [
    ...bodySteps(s.w, m),
    step('F1', 'Front panel seam', 'Extend the front dart location to the hem.'),
    step('F2', 'Close the shoulder dart', 'Close the shoulder dart permanently. Connect the shoulder dart tip to the front chest at the armhole by a straight line; at its halfway, square up 2/8.'),
    step('F3', 'Armhole seam', 'Curve the seam through the front chest at the armhole, the 2/8 mark and the dart tip.'),
    step('F4', 'Cut the front', 'Cut the curved panel seam, remove the waist dart and cut down to the hem. Label CF and SF.'),
    step('B1', 'Back panel seam', 'Extend the back dart location to the hem.'),
    step('B2', 'Back chest', 'Connect both dart openings along the bust line to the back chest at the armhole with a straight line.'),
    step('B3', 'Shape', 'At halfway, square left 1/8.'),
    step('B4', 'Curve', 'Curve through the back chest at the armhole, the 1/8 mark and the dart opening.'),
    step('B5', 'Cut the back', 'Cut, remove the waist dart and cut down. Label SB and CB. Allowances as style 4.'),
  ];
  return {
    pieces: [...back, makePiece('SF', sf, 'Cut 2', 'front', { notches: [d.l] }), makePiece('CF', cf, 'Cut 1 on fold', 'front', { notches: [d.r] })],
    steps, allowances: BODICE_ALLOWANCES,
  };
}

export const BODICE_STYLES = Object.freeze([
  { id: 'bodice-shoulder-dart', name: 'Style 2: shoulder bust dart', base: 'bodice-basic', fromNotes: true, make: style2 },
  { id: 'bodice-side-dart', name: 'Style 3: side bust dart', base: 'bodice-shoulder-dart', fromNotes: true, make: style3 },
  { id: 'bodice-princess-shoulder', name: 'Style 4: princess from the shoulder', base: 'bodice-shoulder-dart', fromNotes: true, make: style4 },
  { id: 'bodice-princess-armhole', name: 'Style 5: princess from the armhole', base: 'bodice-shoulder-dart', fromNotes: true, make: style5 },
]);
