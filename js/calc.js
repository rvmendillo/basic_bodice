// Basic Bodice Block — all formulas from the class notes, as pure functions.
// Units: inches. Coordinates: x to the right (CB at x = 0, CF at the right),
// y upward (Waist line at y = 0, Hip line at y = -Waist-Hip Level).

export const DEFAULTS = Object.freeze({
  bust: 35.5,
  waist: 28,
  hip: 37.5,
  frontWaistLength: 13,
  backWaistLength: 14.25,
  neckline: 15.5,
  bustPoint: 9.5,
  bustDistance: 7,
  shoulderLength: 4.75,
  frontChest: 13,
  backChest: 14,
  waistHipLevel: 8.5,
  skirtLength: 22,
});

export const FIELDS = [
  ['bust', 'Bust'],
  ['waist', 'Waist'],
  ['hip', 'Hip (H2)'],
  ['frontWaistLength', 'Front Waist Length'],
  ['backWaistLength', 'Back Waist Length'],
  ['neckline', 'Neckline'],
  ['bustPoint', 'Bust Point'],
  ['bustDistance', 'Bust Distance'],
  ['shoulderLength', 'Shoulder Length'],
  ['frontChest', 'Front Chest'],
  ['backChest', 'Back Chest'],
  ['waistHipLevel', 'Waist-Hip Level'],
  ['skirtLength', 'Skirt Length'],
];
/** Measurements each garment uses (the skirt needs no bodice lengths, the bodice no skirt length). */
export const SKIRT_KEYS = ['waist', 'hip', 'bustDistance', 'waistHipLevel', 'skirtLength'];
export const BODICE_FIELDS = FIELDS.filter(([k]) => k !== 'skirtLength');
export const SKIRT_FIELDS = FIELDS.filter(([k]) => SKIRT_KEYS.includes(k));
/** Fields shown and exported for a garment ('bodice' or 'skirt'). */
export const fieldsFor = (garment) => (garment === 'skirt' ? SKIRT_FIELDS : BODICE_FIELDS);

// ---------- fractions ----------

/** Round to the nearest 1/den (den = 8 or 16). */
export function roundTo(v, den = 8) {
  return Math.round(v * den) / den;
}

/**
 * Format inches as the notes do: "35 4/8", "7", "2 5/8".
 * Eighths are kept un-reduced (4/8, 2/8, 6/8) like the sheet; sixteenths reduce
 * only to eighths when they are even (6/16 -> 3/8).
 */
export function fmt(v, den = 8) {
  const n = Math.round(Math.abs(v) * den);
  const neg = v < 0 && n > 0; // a tiny negative that rounds to 0 prints "0", not "-0"
  const whole = Math.floor(n / den);
  let num = n % den;
  let d = den;
  if (den === 16 && num % 2 === 0) { num /= 2; d = 8; }
  const s = num === 0 ? `${whole}` : whole === 0 ? `${num}/${d}` : `${whole} ${num}/${d}`;
  return (neg ? '-' : '') + s;
}

/**
 * Parse "35 4/8", "35-4/8", "4/8", "35.5", "35,5", "35½", optionally with an inch mark ("35.5 in", '35 4/8"'),
 * or centimetres / millimetres ("90 cm", "900 mm"), into inches. NaN if invalid.
 */
export function parseInches(str) {
  if (typeof str === 'number') return str;
  const metric = String(str).trim().toLowerCase().replace(/(\d),(\d)/g, '$1.$2').match(/^(\d+(?:\.\d+)?)\s*(cm|mm)$/);
  if (metric) return parseFloat(metric[1]) / (metric[2] === 'cm' ? 2.54 : 25.4);
  let s = String(str).trim().replace(/\s*(inches|inch|in)\.?$/i, '').replace(/["″]/g, '').replace(/½/g, ' 1/2').replace(/¼/g, ' 1/4').replace(/¾/g, ' 3/4');
  s = s.replace(/(\d),(\d)/g, '$1.$2'); // decimal comma (keyboards in comma-decimal locales)
  s = s.replace(/(\d)\s*-\s*(\d+\/)/, '$1 $2').trim();
  if (s === '') return NaN;
  let m;
  if ((m = s.match(/^(\d+(?:\.\d+)?)$/))) return parseFloat(m[1]);
  if ((m = s.match(/^(\d+)\s*\/\s*(\d+)$/))) return +m[2] ? +m[1] / +m[2] : NaN;
  if ((m = s.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/))) return +m[3] ? +m[1] + +m[2] / +m[3] : NaN;
  return NaN;
}

// ---------- geometry helpers ----------
export const P = (x, y) => ({ x, y });
const add = (a, b) => P(a.x + b.x, a.y + b.y);
const sub = (a, b) => P(a.x - b.x, a.y - b.y);
const mul = (a, k) => P(a.x * k, a.y * k);
const len = (a) => Math.hypot(a.x, a.y);
const unit = (a) => mul(a, 1 / len(a));
const mid = (a, b) => P((a.x + b.x) / 2, (a.y + b.y) / 2);
const dist = (a, b) => len(sub(a, b));

/** Point on segment a->b (as a line) where y = yv. */
function atY(a, b, yv) {
  const t = (yv - a.y) / (b.y - a.y);
  return P(a.x + (b.x - a.x) * t, yv);
}
/** Point on line a->b where x = xv. */
function atX(a, b, xv) {
  const t = (xv - a.x) / (b.x - a.x);
  return P(xv, a.y + (b.y - a.y) * t);
}

/** From `from`, find point on horizontal line y = yv at distance L, going in x direction dir (-1 left, +1 right). */
function landOnLevel(from, yv, L, dir, why = 'Shoulder length is shorter than the drop to the shoulder level.') {
  const dy = from.y - yv;
  if (Math.abs(dy) > L) throw new Error(why);
  return P(from.x + dir * Math.sqrt(L * L - dy * dy), yv);
}

/** Perpendicular to vector v, chosen to point "downward" (negative y). */
function perpDown(v) {
  const u = unit(v);
  const p1 = P(-u.y, u.x);
  return p1.y <= 0 ? p1 : mul(p1, -1);
}

// ---------- curve settings ----------
/**
 * Standard curve rules (the notes say only "connect by curve"):
 * - Armhole: passes a set distance along a 45° line from the underarm corner (the corner where
 *   the chest-point vertical meets the USL-marking level): back 1 1/4", front 1" (block drafting standard).
 * - Handles: armhole Catmull-Rom tension 1/3 of each chord; neckline 0.552 (quarter ellipse,
 *   also the "Kolson" 0.55 rule); hip curve keeps vertical for 0.45 of the waist-hip depth.
 */
export const CURVE_DEFAULTS = Object.freeze({ armBack: 1.25, armFront: 1, armTension: 1 / 3, neck: 0.552, hip: 0.45 });
export const CURVE_FIELDS = [
  ['armBack', 'Back armhole 45° depth', 0.25, 3, 'in'],
  ['armFront', 'Front armhole 45° depth', 0.25, 3, 'in'],
  ['armTension', 'Armhole roundness', 0.15, 0.6, ''],
  ['neck', 'Neckline roundness', 0.3, 0.9, ''],
  ['hip', 'Hip curve fullness', 0.2, 0.8, ''],
];
/** Any value -> valid curve settings, out-of-range or missing keys fall back to the standard. */
export function cleanCurves(v) {
  const out = { ...CURVE_DEFAULTS };
  if (v && typeof v === 'object') {
    for (const [k, , lo, hi] of CURVE_FIELDS) {
      if (typeof v[k] === 'number' && Number.isFinite(v[k]) && v[k] >= lo && v[k] <= hi) out[k] = v[k];
    }
  }
  return out;
}

/**
 * Point on the 45° line from the underarm corner, `d` inches out, kept inside the corner box and at most
 * 3/4 of the way to the straight line from the chest point to the USL marking: further out the lower
 * armhole turns S-shaped, and past that line it bulges outward.
 */
function armholeMark(chest, uslGuide, d) {
  const corner = P(chest.x, uslGuide.y);
  const dx = uslGuide.x - corner.x, dy = chest.y - corner.y;
  const ax = Math.abs(dx), ay = Math.abs(dy);
  const chord = ax + ay > 0 ? (ax * ay) / (ax + ay) : 0; // where the 45° line meets the chest-USL line (per axis)
  const max = Math.SQRT2 * Math.min(0.7 * Math.min(ax, ay), 0.75 * chord);
  const t = Math.min(d, max) / Math.SQRT2;
  return { corner, mark: P(corner.x + Math.sign(dx) * t, corner.y + Math.sign(dy) * t), used: Math.min(d, max) };
}

// ---------- Waist Dart Intake Chart (hip − waist) ----------
// Class book p.43-46. Back dart is a straight diamond: "tip" = length above the waist, "leg" = below.
// Front: "leg" = length below the waist; curved inward (abdomen) for differences up to 6", straight from 7".
// 11"-12": two darts front and back, 1 1/4" apart. 1"-2": the lay-out keeps a small back dart (1/8, leg 1/2).
/** Rows by difference: front [{ intake, leg }], back [{ intake, leg, tip }], two = two darts. */
export const DART_CHART = [
  { max: 2, label: '1" - 2"', inward: true, front: [{ intake: 0.5, leg: 2.5 }], back: [{ intake: 0.125, leg: 0.5, tip: 5 }] },
  { max: 4, label: '3" - 4"', inward: true, front: [{ intake: 0.75, leg: 3.5 }], back: [{ intake: 0.25, leg: 1.5, tip: 5.5 }] },
  { max: 6, label: '5" - 6"', inward: true, front: [{ intake: 1, leg: 4.5 }], back: [{ intake: 0.5, leg: 2.5, tip: 6 }] },
  { max: 8, label: '7" - 8"', front: [{ intake: 1.25, leg: 5.5 }], back: [{ intake: 0.75, leg: 3.5, tip: 6.5 }] },
  { max: 10, label: '9" - 10"', front: [{ intake: 1.5, leg: 6.5 }], back: [{ intake: 1, leg: 4.5, tip: 7 }] },
  { max: 12, label: '11" - 12"', two: true, front: [{ intake: 1.25, leg: 5.5 }, { intake: 0.5, leg: 2.5 }],
    back: [{ intake: 0.75, leg: 3.5, tip: 6.5 }, { intake: 0.5, leg: 2.5, tip: 6 }] },
];
function shiftDart(ld, sh) {
  const mv = (q) => sh(q);
  return { ...ld, l: mv(ld.l), r: mv(ld.r), tip: mv(ld.tip),
    d: ld.d.map((s) => (s.M ? { M: mv(s.M) } : s.L ? { L: mv(s.L) } : { C: s.C.map(mv) })) };
}
/** Space between the two darts of the 11"-12" row. */
export const DART_SPACE = 1.25;
/** Difference -> chart row: rounded to the nearest inch; under 1" no dart; over 12" the last row with a note. */
export function dartChartRow(diff) {
  const d = Math.round(diff);
  if (d < 1) return { label: 'under 1"', front: [], back: [], two: false, inward: false, warn: 'difference under 1": no darts below the waist' };
  const row = DART_CHART.find((r) => d <= r.max);
  if (row) return { ...row, two: !!row.two, inward: !!row.inward };
  const last = DART_CHART[DART_CHART.length - 1];
  return { ...last, two: true, inward: false, warn: 'difference over 12": chart ends at 11" - 12", that row is used' };
}
/** Dart leg below the waist: intake centred on x, point `len` down; legs straight or curved inward. Path ops, y-up. */
function lowerDart(x, intake, len, inward) {
  const h = intake / 2, l = P(x - h, 0), r = P(x + h, 0), tip = P(x, -len);
  // inward: the legs bow toward the centre line (control points pulled in by 35% of the half intake), for the abdomen
  const k = inward ? 0.35 : 0;
  const ctl = (side, t) => P(x + side * h * (1 - t) * (1 - k), -len * t);
  const d = inward
    ? [{ M: l }, { C: [ctl(-1, 1 / 3), ctl(-1, 2 / 3), tip] }, { C: [ctl(1, 2 / 3), ctl(1, 1 / 3), r] }]
    : [{ M: l }, { L: tip }, { L: r }];
  return { d, l, r, tip, intake, len };
}

// ---------- main computation ----------
/** Gap between the front and back pieces, inches. */
export const GAP = 3;
/** Seam allowance choices, inches (0 = net pattern). 5/8 is the commercial standard. */
export const SEAMS = [0, 0.375, 0.5, 0.625];
const FRONT_PTS = ['CFW', 'CFH', 'sideHipF', 'FSSlow', 'FSS', 'FSSorig', 'FWL', 'FNW', 'FNH', 'frontNeckMark', 'FSP',
  'frontShoulderGuide', 'dart1Top', 'BustPt', 'CFChest', 'CFBust', 'frontBustMark', 'FC',
  'dart1Apex', 'dart2Apex', 'dart1Base', 'frontUSLTop', 'frontUSLGuide', 'fslLeft', 'fslRight'];

/**
 * @param {object} m measurements (inches)
 * @param {object} opt { den: 8|16, pattern: 1|2 } (legacy removeSecondDart: true = pattern 2)
 */
export function compute(m, opt = {}) {
  const den = opt.den || 8;
  const r = (v) => roundTo(v, den);
  const f = (v) => fmt(v, den);
  // Pattern 1 = two front darts (large bust); Pattern 2 = one front dart (normal, default).
  const pattern = opt.pattern === 1 || opt.pattern === 2 ? opt.pattern : (opt.removeSecondDart ? 2 : 1);
  const removeSecondDart = pattern === 2;

  for (const [k, label] of BODICE_FIELDS) {
    if (!(Number.isFinite(m[k]) && m[k] > 0)) throw new Error(`${label} must be a positive number.`);
  }

  // ---- measurement table: EXACT, +1, 1/2, 1/4, F (2/8), B (2/8) ----
  const row = (exact, fSign) => {
    const plus1 = exact + 1, half = plus1 / 2, quarter = plus1 / 4;
    return { exact, plus1, half, quarter, F: quarter + fSign * 0.25, B: quarter - fSign * 0.25 };
  };
  const table = {
    bust: row(m.bust, +1),
    waist: row(m.waist, +1),
    hip: row(m.hip, -1),
  };

  const steps = [];
  const step = (n, title, text, lines) => steps.push({ n, title, text, lines });
  const line = (label, formula, value, extra) => ({ label, formula, value, display: value == null ? '' : f(value), extra });

  // ---- 1. Waist-Hip Level ----
  const whl = m.waistHipLevel;
  const halfHip = table.hip.half;
  const backHip = table.hip.B;
  const frontHip = table.hip.F;
  const CBW = P(0, 0), CFW = P(halfHip, 0), CBH = P(0, -whl), CFH = P(halfHip, -whl);
  const sideHip = P(backHip, -whl);
  step('1', 'Waist-Hip Level',
    'Draw a lower left-hand square using the measurements below. Complete the square and label: Waist, Hip, CB, and CF.',
    [
      line('a. Vertical: Waist-Hip Level', `${f(whl)}`, whl),
      line('b. Horizontal: ½ Hip measurement', `(${f(m.hip)} + 1) / 2`, halfHip),
      line('d. Back Hip', `¼ (Hip + 1) + 2/8 — mark right from CB-Hip`, backHip),
      line('e. Front Hip', `¼ (Hip + 1) − 2/8 — measure from back hip marking until CF-Hip`, frontHip,
        `check: ${f(halfHip)} − ${f(backHip)} = ${f(halfHip - backHip)}`),
    ]);

  // ---- 2. New Center Back ----
  const NCB = P(0.5, 0);
  step('2', 'New Center Back', 'Mark in 4/8 from CB-Waist. Label as NCB. Connect to CB-Hip by curve.',
    [line('NCB from CB-Waist', '4/8', 0.5)]);

  // ---- 3. Back Side Seam + back dart ----
  const backWaist = table.waist.B;
  const backDartOpening = 2 * (5 / 8);
  const bssDist = backWaist + backDartOpening;
  const BSS = P(NCB.x + bssDist, 0);
  const backDartX = (NCB.x + BSS.x) / 2;
  const backDartDepth = 5.75;
  const backDartL = P(backDartX - 5 / 8, 0), backDartR = P(backDartX + 5 / 8, 0);
  const backDartInitialApex = P(backDartX, backDartDepth);
  step('3', 'Back Side Seam',
    'Back Waist + Back Dart Opening. Mark BSS from NCB. Connect BSS to marking at hip by curve. Draft Back Dart — Location: halfway of NCB and BSS; Opening: 5/8 on both sides; Depth: 5 6/8. Connect to waist dart opening.',
    [
      line('Back Waist', '¼ (Waist + 1) − 2/8', backWaist),
      line('Back Dart Opening', '5/8 + 5/8', backDartOpening),
      line('BSS from NCB', `${f(backWaist)} + ${f(backDartOpening)}`, bssDist),
      line('Back dart location from NCB', `${f(bssDist)} / 2`, bssDist / 2),
      line('Back dart opening (each side)', '5/8', 5 / 8),
      line('Back dart depth', '5 6/8', backDartDepth),
    ]);

  // ---- 4. Front Side Seam + front darts ----
  const frontWaist = table.waist.F;
  const frontDartOpening = 2 * (2 * (3 / 8)); // two darts, 3/8 on both sides
  const fssDist = frontWaist + frontDartOpening;
  const FSS = P(CFW.x - fssDist, 0);
  const dart1Loc = m.bustDistance / 2;
  const dart1X = CFW.x - dart1Loc;
  const dart2X = (FSS.x + dart1X) / 2;
  const frontDartDepth = 3.5;
  step('4', 'Front Side Seam',
    'Front Waist + Front Dart Opening. Mark FSS from CF-Waist. Connect FSS to Side Hip by curve. Label as FSS.',
    [
      line('Front Waist', '¼ (Waist + 1) + 2/8', frontWaist),
      line('Front Dart Opening', '2 darts × (3/8 + 3/8)', frontDartOpening),
      line('FSS from CF-Waist', `${f(frontWaist)} + ${f(frontDartOpening)}`, fssDist),
    ]);
  step('4a', 'Draft 1st Front Dart',
    'Location: ½ of Bust Distance, mark left from CF-Waist. Opening: 3/8 on both sides. Depth: 3 4/8. Connect to waist dart opening.',
    [
      line('Location from CF-Waist', `${f(m.bustDistance)} / 2`, dart1Loc),
      line('Opening (each side)', '3/8', 3 / 8),
      line('Depth', '3 4/8', frontDartDepth),
    ]);
  step('4b', 'Draft 2nd Front Dart',
    'Location: Halfway of FSS and 1st front dart location. Opening: 3/8 on both sides. Depth: 3 4/8. Connect to waist dart opening.',
    [
      line('Location from CF-Waist', `(${f(fssDist)} + ${f(dart1Loc)}) / 2`, CFW.x - dart2X),
      line('Opening (each side)', '3/8', 3 / 8),
      line('Depth', '3 4/8', frontDartDepth),
    ]);

  // ---- 5. Front Waist Length ----
  const FWL = P(CFW.x, m.frontWaistLength);
  step('5', 'Front Waist Length', 'Square up from CF-Waist. Label as FWL.',
    [line('FWL', 'Front Waist Length', m.frontWaistLength)]);

  // ---- 6. FNW ----
  const fnwExact = (m.neckline / 2) / 3 + 3 / 8;
  const fnw = r(fnwExact);
  const FNW = P(FWL.x - fnw, FWL.y);
  // 3/8 in from FWL along the FWL-FNW line: the neckline curve ends here and runs square into CF,
  // so the CF length stays the Front Waist Length.
  const frontNeckMark = P(FWL.x - 3 / 8, FWL.y);
  step('6', 'Front Neckline Width (FNW)', 'Square left from FWL. Label as FNW. Mark in 3/8 from FWL.',
    [
      line('FNW', `(${f(m.neckline)} / 2 / 3) + 3/8 = ${fnwExact.toFixed(4)}`, fnw),
      line('Mark in from FWL (toward FNW)', '3/8', 3 / 8),
    ]);

  // ---- 7. FNH ----
  const fnhExact = (m.neckline / 2) / 3;
  const fnh = r(fnhExact);
  const FNH = P(FNW.x, FNW.y + fnh);
  step('7', 'Front Neckline Height (FNH)', 'Square up from FNW. Label as FNH. Shape neckline by connecting FNH to 3/8 marking by curve.',
    [line('FNH', `${f(m.neckline)} / 2 / 3 = ${fnhExact.toFixed(4)}`, fnh)]);

  // ---- 8. FSL ----
  const fslExact = (2 / 5) * fnh;
  const fsl = r(fslExact);
  const fslY = FNW.y + fsl;
  step('8', 'Front Shoulder Level (FSL)', 'Mark up from FNW along FNH and then square left. Label as FSL.',
    [line('FSL', `(2/5) × ${f(fnh)} = ${fslExact.toFixed(4)}`, fsl)]);

  // ---- 9. Front shoulder ----
  const FSP = landOnLevel(FNH, fslY, m.shoulderLength, -1, // front shoulder point
    `Front shoulder: Shoulder Length (${fmt(m.shoulderLength, 16)}) is shorter than the drop from FNH to FSL (${fmt(FNH.y - fslY, 16)}). Check Shoulder Length and Neckline.`);
  const frontShoulderGuide = add(FSP, mul(perpDown(sub(FSP, FNH)), 3 / 8));
  step('9', 'Shoulder Length (Front)',
    'From FNH, square down until it lands on FSL. Square down 3/8 perpendicular to shoulder length to establish armhole shaping guide.',
    [
      line('Shoulder length', 'Shoulder Length', m.shoulderLength),
      line('Perpendicular guide', '3/8', 3 / 8),
    ]);

  // ---- 10. Bust Point ----
  const dart1Top = atX(FNH, FSP, dart1X);
  const bustY = dart1Top.y - m.bustPoint;
  const BustPt = P(dart1X, bustY);
  step('10', 'Bust Point',
    'Extend 1st front dart location upwards until shoulder length. Along this line starting from shoulder length, mark down bust point measurement. Square left and right until CB and CF, respectively. Label as Bust.',
    [
      line('Bust point (from shoulder)', 'Bust Point', m.bustPoint),
      line('Bust level above waist', 'computed', bustY),
    ]);

  // ---- 11. BWL ----
  const BWL = P(0, m.backWaistLength);
  step('11', 'Back Waist Length', 'Square up from CB-Waist. Label as BWL.',
    [line('BWL', 'Back Waist Length', m.backWaistLength)]);

  // ---- 12. BNW ----
  const bnw = fnw + 2 / 8;
  const BNW = P(BWL.x + bnw, BWL.y);
  // 3/8 in from BWL along the BWL-BNW line (neckline runs square into CB; CB length stays the Back Waist Length).
  const backNeckMark = P(BWL.x + 3 / 8, BWL.y);
  step('12', 'Back Neckline Width (BNW)', 'Square right from BWL. Label as BNW. Mark in 3/8 from BWL.',
    [
      line('BNW', `${f(fnw)} + 2/8`, bnw),
      line('Mark in from BWL (toward BNW)', '3/8', 3 / 8),
    ]);

  // ---- 13. BNH ----
  const bnhExact = bnw / 2;
  const bnh = r(bnhExact);
  const BNH = P(BNW.x, BNW.y + bnh);
  step('13', 'Back Neckline Height (BNH)', 'Square up from BNW. Label as BNH. Shape neckline by connecting BNH to 3/8 marking by curve.',
    [line('BNH', `${f(bnw)} / 2 = ${bnhExact.toFixed(4)}`, bnh)]);

  // ---- 14. Chest Level ----
  const chestY = (BWL.y + bustY) / 2;
  const fcDist = r(m.frontChest / 2);
  const bcDist = r(m.backChest / 2);
  const FC = P(CFW.x - fcDist, chestY);
  const BC = P(bcDist, chestY);
  step('14', 'Chest Level', 'Mark halfway of BWL and Bust Level at CB. Square right until CF and label as Chest.',
    [
      line('Chest level above waist', `(${f(BWL.y)} + ${bustY.toFixed(3)}) / 2`, chestY),
      line('a. Front Chest (from CF-Chest, label FC)', `${f(m.frontChest)} / 2`, fcDist),
      line('b. Back Chest (from CB-Chest, label BC)', `${f(m.backChest)} / 2`, bcDist),
    ]);

  // ---- 15. BSL ----
  const bsl = bnw + 6 / 8;
  const bslY = BC.y + bsl;
  step('15', 'Back Shoulder Level (BSL)', 'Square up from BC and then square right at least 2". Label as BSL.',
    [line('BSL', `${f(bnw)} + 6/8`, bsl)]);

  // ---- 16. Back shoulder ----
  const BSP = landOnLevel(BNH, bslY, m.shoulderLength, +1,
    `Back shoulder: Shoulder Length (${fmt(m.shoulderLength, 16)}) is shorter than the drop from BNH to BSL (${fmt(Math.abs(BNH.y - bslY), 16)}). ` +
    'BSL depends on the chest level, so check Bust Point, Front and Back Waist Length, Neckline and Shoulder Length.');
  const backShoulderGuide = add(BSP, mul(perpDown(sub(BSP, BNH)), 3 / 8));
  const bslReach = BSP.x - BC.x;
  step('16', 'Shoulder Length (Back)',
    'From BNH, square down until it lands on BSL. Square down 3/8 perpendicular to shoulder length to establish armhole shaping guide.',
    [
      line('Shoulder length', 'Shoulder Length', m.shoulderLength),
      line('Perpendicular guide', '3/8', 3 / 8),
      line('BSL line from BC (square right)', 'shoulder lands at', bslReach,
        bslReach < 0 ? 'left of BC — extend BSL line to the left' : bslReach < 2 ? 'within the 2" line' : 'beyond 2" — extend BSL line'),
    ]);

  // ---- 17. Back bodice & darts finishing ----
  const CBChest = P(0, chestY);
  const backShoulderMid = mid(BNH, BSP);
  const backDartLoc = P(backDartX, 0);
  const backDartDir = unit(sub(backDartLoc, backShoulderMid)); // pointing down
  const crossChest = atY(backShoulderMid, backDartLoc, chestY);
  const backDartApex = add(crossChest, mul(backDartDir, 1));
  let dart1Apex = P(dart1X, bustY - 1);
  const dart2Apex = P(dart2X, bustY - 2);
  step('17', 'Back Bodice and Waist Darts Finishing',
    'a. Connect CB-Chest to NCB-Waist by straight line. b. Back Dart: mark halfway of back shoulder length and connect to back dart location. Along this line, mark down 1" from chest level and then connect to back dart opening at waist. c. 1st Front Dart: mark down 1" below bust point along dart location. Connect to front dart opening. d. 2nd Front Dart: mark down 2" below bust line along dart location. Connect to front dart opening.',
    [
      line('a. CB-Chest → NCB-Waist length', 'straight line', dist(CBChest, NCB)),
      line('b. Back dart tip above waist', '1" below chest level along line', backDartApex.y, `replaces the ${f(backDartDepth)} depth from step 3`),
      line('b. Back dart length', 'tip → waist', dist(backDartApex, backDartLoc)),
      line('c. 1st front dart tip above waist', `Bust − 1`, dart1Apex.y, `replaces the ${f(frontDartDepth)} depth from step 4a`),
      line('d. 2nd front dart tip above waist', `Bust − 2`, dart2Apex.y, `replaces the ${f(frontDartDepth)} depth from step 4b`),
    ]);

  // ---- 18. Bust Level ----
  const frontBust = table.bust.F;
  const backBust = table.bust.B;
  const ncbAtBust = atY(CBChest, NCB, bustY);
  // back dart width at bust level (0 if tip is below bust)
  let backDartWidthAtBust = 0;
  if (backDartApex.y > bustY) {
    const a = atY(backDartApex, backDartL, bustY), b = atY(backDartApex, backDartR, bustY);
    backDartWidthAtBust = b.x - a.x;
  }
  const frontBustMark = P(CFW.x - frontBust, bustY);
  const backBustMark = P(ncbAtBust.x + backBust + backDartWidthAtBust, bustY);
  step('18', 'Bust Level', 'a. Front Bust: mark left from CF at Bust. b. Back Bust: mark right starting from new CB at Bust. Skip dart opening upon marking.',
    [
      line('a. Front Bust', '¼ (Bust + 1) + 2/8', frontBust),
      line('b. Back Bust', '¼ (Bust + 1) − 2/8', backBust),
      line('Back dart opening skipped at bust', 'measured', backDartWidthAtBust),
    ]);

  // ---- 19. USL ----
  const uslExact = (m.frontWaistLength + m.backWaistLength) / 4;
  const usl = r(uslExact);
  const uslFromSS = (ss, through, sign) => {
    const dir = unit(sub(through, ss));
    const top = add(ss, mul(dir, usl));
    // square 3/8 perpendicular: front to the right (+1), back to the left (-1)
    let n = P(-dir.y, dir.x);
    if (Math.sign(n.x) !== sign) n = mul(n, -1);
    return { top, guide: add(top, mul(n, 3 / 8)) };
  };

  // ---- Variant: remove 2nd front dart ----
  let FSSfinal = FSS;
  let dart1Open = 3 / 8;
  let dart1Base = null;
  if (removeSecondDart) {
    FSSfinal = P(FSS.x + 0.5, 0);
    dart1Open = 3 / 8 + 1 / 8;
    const tipBelow = P(dart1X, bustY - 1);
    dart1Base = tipBelow;
    dart1Apex = P(dart1X, tipBelow.y + 1); // extend depth by 1"
  }
  const frontUSL0 = uslFromSS(FSS, frontBustMark, +1); // step 19, from the original FSS
  const frontUSL = removeSecondDart ? uslFromSS(FSSfinal, frontBustMark, +1) : frontUSL0; // re-drafted (R1)
  const backUSL = uslFromSS(BSS, backBustMark, -1);
  step('19', 'Underarm Side Length (USL)',
    'a. Front USL — square up from FSS passing through Front Bust marking. Square right 3/8 perpendicular to USL. b. Back USL — square up from BSS passing through Back Bust marking. Square left 3/8 perpendicular to USL.',
    [line('USL', `(${f(m.frontWaistLength)} + ${f(m.backWaistLength)}) / 4 = ${uslExact.toFixed(4)}`, usl)]);

  const curves = cleanCurves(opt.curves);
  const backArm = armholeMark(BC, backUSL.guide, curves.armBack);
  const frontArm0 = armholeMark(FC, frontUSL0.guide, curves.armFront);
  const frontArm = removeSecondDart ? armholeMark(FC, frontUSL.guide, curves.armFront) : frontArm0;
  backUSL.arm = backArm; frontUSL0.arm = frontArm0; frontUSL.arm = frontArm;
  step('20', 'Armhole',
    'Connect 3/8 marking at shoulder, chest (FC and BC), and 3/8 marking at USL by curve. Standard curve check: from the underarm corner (chest vertical meets USL marking level) draw a 45° line and pass the curve through the mark on it.',
    [
      line('Back armhole 45° mark from corner', `set ${f(curves.armBack)} (standard 1 2/8)`, backArm.used,
        backArm.used < curves.armBack ? 'limited by the armhole size' : undefined),
      line('Front armhole 45° mark from corner', `set ${f(curves.armFront)} (standard 1)`, frontArm0.used,
        frontArm0.used < curves.armFront ? 'limited by the armhole size' : undefined),
    ]);

  if (removeSecondDart) {
    step('R', 'How to Remove the Second Front Dart',
      '1. Mark in 4/8 from FSS. Re-draft front USL and side hip. 2. Mark out 1/8 on both sides of 1st front dart opening and connect to 1" below bust point. 3. Extend front dart depth by 1". Connect new dart depth to new front dart opening.',
      [
        line('1. New FSS from CF-Waist', `${f(fssDist)} − 4/8`, fssDist - 0.5, 'Re-draft front USL and side hip from the new FSS'),
        line('1. Re-drafted front USL', `${f(usl)} from new FSS through Front Bust marking`, usl),
        line('1. Re-drafted front armhole 45° mark from corner', `set ${f(curves.armFront)} (standard 1)`, frontArm.used,
          frontArm.used < curves.armFront ? 'limited by the armhole size' : undefined),
        line('2. 1st dart opening (each side)', '3/8 + 1/8', dart1Open),
        line('3. 1st dart tip above waist', `(Bust − 1) + 1`, dart1Apex.y),
      ]);
  }

  // ---- 21. Darts below the waistline (Waist Dart Intake Chart, by hip − waist) ----
  const diff = m.hip - m.waist;
  const dRow = dartChartRow(diff);
  const room = whl - 1; // keep every tip at least 1" above the hip line
  const cap = (v) => Math.min(v, room);
  const twoBelow = dRow.two && !removeSecondDart;
  const fr1 = dRow.front[0], fr2 = twoBelow ? dRow.front[1] : null;
  const bk1 = dRow.back[0], bk2 = dRow.back[1] || null;
  // The notes' openings stay above the waist; below it the chart intake is used. The side seam below the
  // waist starts in by the difference, so the lower waist matches the upper one.
  const backAbove = backDartOpening, backBelowIntake = (bk1?.intake || 0) + (bk2?.intake || 0);
  const frontAbove = 2 * dart1Open + (removeSecondDart ? 0 : 2 * (3 / 8));
  const frontBelowIntake = (fr1 ? fr1.intake : 0) + (fr2 ? fr2.intake : 0);
  const backShift = backAbove - backBelowIntake, frontShift = frontAbove - frontBelowIntake;
  const fx = (v) => (v ? f(v) : '0');
  const bkLine = (n, d) => line(`${n}back dart intake / tip above / leg below`, `${fx(d.intake)} / ${fx(d.tip)} / ${fx(d.leg)}`, cap(d.leg), 'length below the waist (leg)');
  step('21', 'Darts Below the Waistline',
    `Waist Dart Intake Chart: Hip − Waist = Difference; use the chart row for the difference. Below the waist each dart gets the chart intake at the waist and its leg length down the dart centre line. Back: straight (diamond dart). Front leg: ${dRow.inward ? 'curved inward to accommodate the abdomen' : 'straight'}.${dRow.two ? ` 11"-12": two darts, ${f(DART_SPACE)} apart.` : ''} Move the side seam below the waist in by (opening above − intake below) so the lower waist matches.`,
    [
      line('Difference', `${f(m.hip)} − ${f(m.waist)}`, diff, dRow.label),
      ...(bk1 ? [bkLine(bk2 ? '1st ' : '', bk1)] : []),
      ...(bk2 ? [bkLine('2nd ', bk2)] : []),
      line(twoBelow ? '1st front dart intake / leg' : 'Front dart intake / leg', fr1 ? `${fx(fr1.intake)} / ${fx(fr1.leg)}` : 'none', fr1 ? cap(fr1.leg) : 0,
        fr1 ? (dRow.inward ? 'leg curved inward' : 'leg straight') : undefined),
      ...(fr2 ? [line('2nd front dart intake / leg', `${fx(fr2.intake)} / ${fx(fr2.leg)}`, cap(fr2.leg))] : []),
      line('Back side seam below waist moves in (− = out)', `${f(backAbove)} − ${fx(backBelowIntake)}`, backShift),
      line('Front side seam below waist moves in (− = out)', `${f(frontAbove)} − ${fx(frontBelowIntake)}`, frontShift),
      ...(dRow.two !== !removeSecondDart ? [line('Chart suggests', dRow.two ? 'Pattern 1 (2 darts)' : 'Pattern 2 (1 dart)', null,
        `the chart has ${dRow.two ? 'two' : 'one'} front dart${dRow.two ? 's' : ''} for this difference`)] : []),
      ...(dRow.warn ? [line('Note', dRow.warn, null)] : []),
    ]);
  const backBelow = bk1 ? cap(bk1.leg) : 0, frontBelow = fr1 ? cap(fr1.leg) : 0;
  // 2nd back dart: toward CB, 1 1/4" from the 1st
  // never past CB: keep the 2nd dart's leg inside the back piece
  const back2X = bk2 ? Math.max(bk2.intake / 2, backDartX - bk1.intake / 2 - DART_SPACE - bk2.intake / 2) : null;

  // ---- 22. Gap between front and back ----
  // A waist or bust much larger than the hip can still bring the side seams together: say so.
  const sepWaist = FSSfinal.x + GAP - BSS.x, sepUSL = frontUSL.top.x + GAP - backUSL.top.x;
  const sep = Math.min(sepWaist, sepUSL);
  step('22', 'Separate Front and Back',
    `The whole front piece is drawn ${f(GAP)} to the right of the back (from step 1 on), to keep front and back apart at the side seam (needed for a large bust and belly). Guide lines that cross the gap are ${f(GAP)} longer than the drafted block width.`,
    [line('Gap between front and back', `${f(GAP)}`, GAP,
      sep <= -1 / 16 ? `front and back still overlap by ${f(-sep)} at the ${sepWaist <= sepUSL ? 'waist' : 'underarm'}: trace them separately` : undefined)]);

  // ---- C. Cutting: seam allowance, grain, how many to cut ----
  const seam = SEAMS.includes(opt.seam) ? opt.seam : 0;
  step('C', 'Cutting Layout',
    'Trace each piece separately. Grainline parallel to CB and CF (lengthwise thread). Back: cut 2 (CB is a seam). Front: cut 1 on the fold at CF (no seam allowance on the fold). Add seam allowance on every other edge; darts are sewn inside the piece.',
    [
      line('Seam allowance', seam ? 'added outside the cutting line' : 'none (net pattern)', seam),
      line('Back', 'cut 2, mirror image', null),
      line('Front', 'cut 1 on fold at CF', null),
    ]);

  // ---- assemble pattern geometry ----
  const pts = {
    CBW, CFW, CBH, CFH, sideHip, NCB, BSS, FSS: FSSfinal, FSSorig: FSS,
    FWL, FNW, FNH, frontNeckMark, FSP, frontShoulderGuide, dart1Top, BustPt,
    BWL, BNW, BNH, backNeckMark, BSP, backShoulderGuide,
    CBChest, CFChest: P(CFW.x, chestY), FC, BC,
    CBBust: P(0, bustY), CFBust: P(CFW.x, bustY), frontBustMark, backBustMark, ncbAtBust,
    backShoulderMid, backDartLoc, backDartApex, backDartL, backDartR, backDartInitialApex,
    dart1Apex, dart2Apex, dart1Base,
    frontUSLTop: frontUSL.top, frontUSLGuide: frontUSL.guide,
    backUSLTop: backUSL.top, backUSLGuide: backUSL.guide, backArmMark: backArm.mark, backArmCorner: backArm.corner,
    fslLeft: P(FSP.x - 0.5, fslY), fslRight: P(FNW.x, fslY),
    bslLeft: P(BC.x, bslY), bslRight: P(Math.max(BC.x + 2, BSP.x + 0.5), bslY),
  };
  const darts = {
    back: { l: backDartL, r: backDartR, apex: backDartApex, x: backDartX,
      lower: bk1 ? lowerDart(backDartX, bk1.intake, cap(bk1.leg), false) : null,
      lower2: bk2 ? lowerDart(back2X, bk2.intake, cap(bk2.leg), false) : null },
    front1: { l: P(dart1X - dart1Open, 0), r: P(dart1X + dart1Open, 0), apex: dart1Apex, x: dart1X, base: dart1Base,
      lower: fr1 ? lowerDart(dart1X, fr1.intake, cap(fr1.leg), dRow.inward) : null },
    front2: removeSecondDart ? null : { l: P(dart2X - 3 / 8, 0), r: P(dart2X + 3 / 8, 0), apex: dart2Apex, x: dart2X,
      lower: fr2 ? lowerDart(dart2X, fr2.intake, cap(fr2.leg), dRow.inward) : null },
  };

  // Geometry as it stands at earlier steps (superseded later), for the step-by-step view.
  const stages = {
    backDart3: { l: backDartL, r: backDartR, apex: backDartInitialApex },
    front1_4a: { l: P(dart1X - 3 / 8, 0), r: P(dart1X + 3 / 8, 0), apex: P(dart1X, frontDartDepth) },
    front2_4b: { l: P(dart2X - 3 / 8, 0), r: P(dart2X + 3 / 8, 0), apex: P(dart2X, frontDartDepth) },
    front1_17: { l: P(dart1X - 3 / 8, 0), r: P(dart1X + 3 / 8, 0), apex: P(dart1X, bustY - 1) },
    front2_17: { l: P(dart2X - 3 / 8, 0), r: P(dart2X + 3 / 8, 0), apex: dart2Apex },
    front1_R: removeSecondDart ? { l: P(dart1X - dart1Open, 0), r: P(dart1X + dart1Open, 0), base: dart1Base, apex: dart1Apex } : null,
    FSS0: FSS, frontUSL0, frontUSL,
  };

  // Shift every front point right by the gap (drafting values in the steps are unchanged).
  pts.sideHipF = sideHip;
  pts.BSSlow = P(BSS.x - backShift, 0);
  pts.FSSlow = P(FSSfinal.x + frontShift, 0);
  const sh = (q) => (q ? P(q.x + GAP, q.y) : q);
  for (const k of FRONT_PTS) pts[k] = sh(pts[k]);
  for (const d of [darts.front1, darts.front2]) {
    if (!d) continue;
    for (const k of ['l', 'r', 'apex', 'base']) d[k] = sh(d[k]);
    if (d.lower) d.lower = shiftDart(d.lower, sh);
    d.x += GAP;
  }
  for (const k of ['front1_4a', 'front2_4b', 'front1_17', 'front2_17', 'front1_R']) {
    const d = stages[k];
    if (d) for (const j of ['l', 'r', 'apex', 'base']) d[j] = sh(d[j]);
  }
  stages.FSS0 = sh(stages.FSS0);
  for (const u of new Set([stages.frontUSL0, stages.frontUSL])) {
    u.top = sh(u.top); u.guide = sh(u.guide); u.arm = { ...u.arm, corner: sh(u.arm.corner), mark: sh(u.arm.mark) };
  }

  const summary = {
    halfHip, backHip, frontHip, backWaist, frontWaist, bssDist, fssDist: removeSecondDart ? fssDist - 0.5 : fssDist,
    fnw, fnh, fsl, bnw, bnh, bsl, fcDist, bcDist, frontBust, backBust, usl, bustY, chestY,
    gap: GAP, backBelow, frontBelow, curves, dartRow: dRow, diff, backShift, frontShift,
  };

  return { table, steps, pts, darts, stages, summary, den, pattern, removeSecondDart, curves, seam, gap: GAP, width: halfHip + GAP, top: Math.max(FNH.y, BNH.y), bottom: -whl };
}

export const _test = { atY, atX, landOnLevel, perpDown };
