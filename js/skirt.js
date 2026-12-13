// Basic Skirt Block (steps 1-12) and Waist Band, from the class notes (Size 8).
// Same coordinates as the bodice: inches, x right (CB at x = 0), y up (Waist at y = 0, Hem at y = -Skirt Length).
// The result has the shape of compute() (plus garment: 'skirt'), so drawing, steps and exports reuse it.

import { fmt, GAP, SEAMS, P, SKIRT_FIELDS, cleanCurves } from './calc.js';

/** Waist rise at the side seams and drop at NCB (steps 5, 9, 10, 12). */
const RISE = 2 / 8;

/**
 * @param {object} m measurements (inches): waist, hip, bustDistance, waistHipLevel, skirtLength
 * @param {object} opt { den: 8|16, pattern: 1|2, seam, curves }
 */
export function computeSkirt(m, opt = {}) {
  const den = opt.den || 8;
  const f = (v) => fmt(v, den);
  const pattern = opt.pattern === 1 || opt.pattern === 2 ? opt.pattern : (opt.removeSecondDart ? 2 : 1);
  const removeSecondDart = pattern === 2;

  for (const [k, label] of SKIRT_FIELDS) {
    if (!(Number.isFinite(m[k]) && m[k] > 0)) throw new Error(`${label} must be a positive number.`);
  }
  const SL = m.skirtLength, whl = m.waistHipLevel;
  if (whl >= SL) throw new Error(`Waist-Hip Level (${fmt(whl, 16)}) must be shorter than Skirt Length (${fmt(SL, 16)}).`);

  // ---- measurement table ----
  const table = {
    garment: 'skirt',
    waist: { exact: m.waist, half: m.waist / 2, quarter: m.waist / 4 },
    hip: { exact: m.hip, plus1: m.hip + 1, half: (m.hip + 1) / 2, quarter: (m.hip + 1) / 4 },
    bustDistance: { exact: m.bustDistance, half: m.bustDistance / 2 },
    skirtLength: SL,
  };

  const steps = [];
  const step = (n, title, text, lines) => steps.push({ n, title, text, lines });
  const line = (label, formula, value, extra) => ({ label, formula, value, display: value == null ? '' : f(value), extra });

  const halfHip = table.hip.half, qHip = table.hip.quarter, qWaist = table.waist.quarter;

  // 1. Square: Skirt Length x 1/2 (Hip + 1)
  const CBW = P(0, 0), CFW = P(halfHip, 0), CBHem = P(0, -SL), CFHem = P(halfHip, -SL);
  step('1', 'Square',
    'Draw a lower left-hand square: vertical Skirt Length, horizontal ½ (Hip + 1). Label Waist (top), Hem (bottom), CB (left) and CF (right, fold).',
    [
      line('Vertical: Skirt Length', 'Skirt Length', SL),
      line('Horizontal: ½ Hip', `(${f(m.hip)} + 1) / 2`, halfHip),
    ]);

  // 2. Hip line
  const CBH = P(0, -whl), CFH = P(halfHip, -whl);
  step('2', 'Hip Line', 'Mark down the Waist-Hip Level from CB-Waist and square across to CF. Label Hip.',
    [line('Waist-Hip Level', 'Waist-Hip Level', whl)]);

  // 3. Side seam
  const sideHip = P(qHip, -whl), sideHem = P(qHip, -SL);
  step('3', 'Side Seam', 'Mark ¼ (Hip + 1) right from CB-Hip. Square down to the hem. Label Side Seam.',
    [line('Side seam from CB-Hip', `(${f(m.hip)} + 1) / 4`, qHip)]);

  // 4. NCB
  const NCB = P(0.5, 0);
  step('4', 'New Center Back', 'Mark in 4/8 from CB-Waist. Label NCB.', [line('NCB from CB-Waist', '4/8', 0.5)]);

  // 5. BSS
  const backDartOpening = 1.25;
  const bssDist = qWaist + backDartOpening;
  const BSS = P(NCB.x + bssDist, 0), BSSr = P(BSS.x, RISE);
  step('5', 'Back Side Seam (BSS)',
    '¼ Waist + 1 2/8 (back dart opening), mark from NCB. Label BSS. Connect BSS to the side seam at hip by curve, rising 2/8 above the waist.',
    [
      line('¼ Waist', `${f(m.waist)} / 4`, qWaist),
      line('BSS from NCB', `${f(qWaist)} + 1 2/8`, bssDist),
      line('Rise above waist', '2/8', RISE),
    ]);

  // 6. Back dart
  const backDartX = (NCB.x + BSS.x) / 2, backDartDepth = 5.75;
  step('6', 'Back Dart', 'Location: halfway of NCB and BSS. Opening: 1 2/8 (5/8 on both sides). Depth: 5 6/8.',
    [
      line('Location from NCB', `${f(bssDist)} / 2`, bssDist / 2),
      line('Opening', '5/8 + 5/8', backDartOpening),
      line('Depth', '5 6/8', backDartDepth),
    ]);

  // 7. FSS
  const frontDartOpen = 0.75; // each front dart
  const nFront = removeSecondDart ? 1 : 2;
  const fssDist = qWaist + nFront * frontDartOpen;
  const FSS = P(CFW.x - fssDist, 0), FSSr = P(FSS.x, RISE);
  step('7', 'Front Side Seam (FSS)',
    removeSecondDart
      ? '¼ Waist + one front dart opening (6/8), mark from CF-Waist. Label FSS. (Pattern 2: one front dart.)'
      : '¼ Waist + two front dart openings (6/8 + 6/8), mark from CF-Waist. Label FSS.',
    [
      line('¼ Waist', `${f(m.waist)} / 4`, qWaist),
      line('Front dart openings', removeSecondDart ? '6/8' : '6/8 + 6/8', nFront * frontDartOpen),
      line('FSS from CF-Waist', `${f(qWaist)} + ${f(nFront * frontDartOpen)}`, fssDist),
    ]);

  // 8. Front darts
  const frontDartDepth = 3.5;
  const dart1Loc = m.bustDistance / 2;
  const dart1X = CFW.x - dart1Loc;
  const dart2X = removeSecondDart ? null : (FSS.x + dart1X) / 2;
  if (!(dart1X - frontDartOpen / 2 > FSS.x)) {
    throw new Error(`Front dart: ½ Bust Distance (${fmt(dart1Loc, 16)}) reaches the front side seam. Check Bust Distance and Waist.`);
  }
  step('8', 'Front Darts',
    removeSecondDart
      ? '1st front dart: ½ Bust Distance from CF-Waist. Opening 6/8 (3/8 on both sides). Depth 3 4/8.'
      : '1st front dart: ½ Bust Distance from CF-Waist. 2nd front dart: halfway of FSS and 1st dart. Each: opening 6/8 (3/8 on both sides), depth 3 4/8.',
    [
      line('1st front dart from CF-Waist', `${f(m.bustDistance)} / 2`, dart1Loc),
      ...(removeSecondDart ? [] : [line('2nd front dart from CF-Waist', `(${f(fssDist)} + ${f(dart1Loc)}) / 2`, CFW.x - dart2X)]),
      line('Opening (each dart)', '3/8 + 3/8', frontDartOpen),
      line('Depth', '3 4/8', frontDartDepth),
    ]);

  // 9. Front side seam
  const sideHipF = P(qHip + RISE, -whl), sideHemF = P(qHip + RISE, -SL);
  step('9', 'Front Side Seam',
    'Move the side seam at hip 2/8 toward CF. Square down to the hem. Connect to FSS by curve, rising 2/8 above the waist.',
    [
      line('Side seam at hip moves toward CF', '2/8', RISE),
      line('FSS rise above waist', '2/8', RISE),
    ]);

  // 10. Back CB
  const CBHn = P(-RISE, -whl), CBHemN = P(-RISE, -SL), NCBl = P(NCB.x, -RISE);
  step('10', 'Back Center Back',
    'Mark out 2/8 from CB-Hip. Square down to the hem. Lower NCB 2/8 and connect it to the new CB at hip by curve.',
    [
      line('CB-Hip out', '2/8', RISE),
      line('NCB lowered', '2/8', RISE),
    ]);

  // Waist lines: dart tops on the straight line between the waist ends (Design Notes).
  const onLine = (a, b, x) => P(x, a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x));
  const mkDart = (a, b, x, open, depth) => {
    const l = onLine(a, b, x - open / 2), r = onLine(a, b, x + open / 2);
    return { l, r, apex: P(x, -depth), x };
  };
  // Front: 1st dart tops on the waist (y = 0); 2nd dart tops between raised FSS and the 1st dart.
  const d1l0 = P(dart1X - frontDartOpen / 2, 0);
  const front1 = { l: d1l0, r: P(dart1X + frontDartOpen / 2, 0), apex: P(dart1X, -frontDartDepth), x: dart1X };
  const front2 = removeSecondDart ? null : mkDart(FSSr, d1l0, dart2X, frontDartOpen, frontDartDepth);
  const back = mkDart(NCBl, BSSr, backDartX, backDartOpening, backDartDepth);

  step('11', 'Front Waist Curve', 'Shape the front waist by curve from the 2/8 rise at FSS to the 1st front dart; straight from the 1st dart to CF.',
    [line('Rise at FSS', '2/8', RISE)]);
  step('12', 'Back Waist Curve', 'Shape the back waist by curve from the 2/8 rise at BSS, through the back dart, to the lowered NCB.',
    [line('Rise at BSS', '2/8', RISE), line('NCB lowered', '2/8', RISE)]);

  // Waist band
  const bandLen = 0.5 + 0.75 + m.waist + 0.5;
  const bandW = 1.25 * 2 + 0.25 + 0.25;
  step('WB1', 'Waist Band Length', 'Length: 4/8 + 6/8 (overlap) + Waist + 4/8.',
    [line('Waist band length', `4/8 + 6/8 + ${f(m.waist)} + 4/8`, bandLen)]);
  step('WB2', 'Waist Band Width', 'Width: 1 2/8 × 2 (folded) + 2/8 + 2/8.',
    [line('Waist band width', '1 2/8 × 2 + 2/8 + 2/8', bandW)]);
  step('WB3', 'Waist Band Lines and Notches',
    'Draw lines 2/8 in from the top and bottom. Fold line at the middle. Notch at 4/8, after the 6/8 overlap, after the waist, leaving the last 4/8.',
    [
      line('Lines in from top and bottom', '2/8', 0.25),
      line('1st notch', '4/8', 0.5),
      line('2nd notch (overlap)', '4/8 + 6/8', 1.25),
      line('3rd notch (waist)', `1 2/8 + ${f(m.waist)}`, 1.25 + m.waist),
    ]);

  const seam = SEAMS.includes(opt.seam) ? opt.seam : 0;
  step('C', 'Cutting Layout',
    'Trace each piece separately. Grainline parallel to CB and CF; waist band lengthwise. Back: cut 2. Front: cut 1 on the fold at CF (no seam allowance on the fold). Waist band: cut 1 (its 2/8 lines are already in the width).',
    [
      line('Seam allowance', seam ? 'added outside the cutting line' : 'none (net pattern)', seam),
      line('Back', 'cut 2, mirror image', null),
      line('Front', 'cut 1 on fold at CF', null),
      line('Waist band', 'cut 1', null),
    ]);

  // ---- geometry: front shifted right by the gap ----
  const sh = (q) => (q ? P(q.x + GAP, q.y) : q);
  const bandTop = -SL - 2.5;
  const pts = {
    CBW, CFW: sh(CFW), CBHem, CFHem: sh(CFHem), CBH, CFH: sh(CFH),
    sideHip, sideHem, sideHipF0: sh(sideHip), sideHemF0: sh(sideHem), sideHipF: sh(sideHipF), sideHemF: sh(sideHemF),
    NCB, NCBl, BSS, BSSr, FSS: sh(FSS), FSSr: sh(FSSr), CBHn, CBHemN,
    bandTL: P(0, bandTop), bandTR: P(bandLen, bandTop), bandBL: P(0, bandTop - bandW), bandBR: P(bandLen, bandTop - bandW),
  };
  const shD = (d) => (d ? { l: sh(d.l), r: sh(d.r), apex: sh(d.apex), x: d.x + GAP } : null);
  const darts = {
    back,
    back0: { l: P(backDartX - backDartOpening / 2, 0), r: P(backDartX + backDartOpening / 2, 0), apex: P(backDartX, -backDartDepth), x: backDartX },
    front1: shD(front1), front2: shD(front2),
    front1_0: shD(front1),
    front2_0: removeSecondDart ? null : shD({ l: P(dart2X - frontDartOpen / 2, 0), r: P(dart2X + frontDartOpen / 2, 0), apex: P(dart2X, -frontDartDepth), x: dart2X }),
  };
  const band = { len: bandLen, w: bandW, top: bandTop, notches: [0.5, 1.25, 1.25 + m.waist] };

  const summary = { halfHip, qHip, qWaist, bssDist, fssDist, dart1Loc, bandLen, bandW, gap: GAP };
  return {
    garment: 'skirt', table, steps, pts, darts, band, summary, den, pattern, removeSecondDart,
    curves: cleanCurves(opt.curves), seam, gap: GAP, width: Math.max(halfHip + GAP, bandLen), top: RISE, bottom: bandTop - bandW,
  };
}
