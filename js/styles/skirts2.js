// Skirt styles II from the class notes: ball, trumpet, serpentina, mermaid, culottes, circle skirts, pleated skirts,
// and the circle-skirt variations. Parts the notes name without steps (the pleat drafting, the variations, the riser
// default) follow standard pattern-making practice and are marked so (fromNotes: 'standard', or "Standard practice"
// in the step). Same coordinates as the block: inches, y up, Waist at 0.
import { P, dist, rotate, spreadAngle, clip, pathBetween, smooth, dedupe, arc, atX } from './ops.js';
import { panels, oneDartFront, aline, piece, step, fmtIn, BACK, FRONT, FLOOR_DEFAULT, styleMeasures } from './skirts.js';
export { FLOOR_DEFAULT, styleMeasures }; // standard practice for Size 8: waist to floor

const A = (o) => Object.freeze(o);
export const ALLOWANCES_2 = A({
  ball: A({ waist: 2 / 8, side: 4 / 8, cb: 6 / 8, hem: 4 / 8, panel: 4 / 8 }),
  trumpet: A({ waist: 2 / 8, side: 4 / 8, cb: 6 / 8, hem: 4 / 8, panel: 4 / 8, front: 4 / 8 }),
  serpentina: A({ waist: 2 / 8, side: 4 / 8, cb: 6 / 8, hem: 4 / 8, panel: 4 / 8 }),
  mermaid: A({ waist: 2 / 8, side: 4 / 8, cb: 6 / 8, hem: 4 / 8, front: 4 / 8 }),
  culottes: A({ waist: 2 / 8, side: 4 / 8, cb: 6 / 8, hem: 4 / 8, inseam: 6 / 8, crotch: 6 / 8, front: 6 / 8 }), // front: standard practice
  circle: A({ waist: 2 / 8, side: 4 / 8, cb: 6 / 8, hem: 2 / 8 }), // standard practice: a narrow hem on a curved hem
  pleat: A({ waist: 2 / 8, side: 4 / 8, cb: 6 / 8, hem: 10 / 8 }), // standard practice
});

// ---- helpers ----
/** The x where a piece's vertical seam runs at height y (the edge of kind `kind` crossing y), or null. */
function seamAt(pc, kind, y) {
  for (let i = 0; i < pc.pts.length; i++) {
    const a = pc.pts[i], b = pc.pts[(i + 1) % pc.pts.length];
    if (pc.kinds[i] === kind && (a.y - y) * (b.y - y) <= 0 && a.y !== b.y) return a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y);
  }
  return null;
}
/**
 * The seam that runs down to the hem at x, at height y: the outline edge crossing y nearest x (above a dart's point
 * the seam is the dart leg). The point is put in the outline: { pts, g }.
 */
function insertAt(pts, x, y) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    if (Math.abs(a.y - y) < 1e-9 && Math.abs(a.x - x) < 1.5) return { pts, g: a };
    if ((a.y - y) * (b.y - y) >= 0) continue;
    const q = P(a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y), y);
    if (Math.abs(q.x - x) < 1.5 && (!best || Math.abs(q.x - x) < Math.abs(best.q.x - x))) best = { i, q };
  }
  if (!best) throw new Error('No seam reaches the gore level there.');
  return { pts: [...pts.slice(0, best.i + 1), best.q, ...pts.slice(best.i + 1)], g: best.q };
}
/**
 * Add a gore at a vertical seam (at x) of a piece: from the gore point (x, fromY) the seam goes straight out to `w`
 * beyond x at the hem (dir: -1 left, +1 right); 4/8 up that new seam is the new hem corner, joined to the original hem
 * by a curve (the notes' hem finish).
 */
function addGore(pts, x, dir, fromY, w, hemY) {
  if (!(w > 0) || !(fromY > hemY + 1)) throw new Error('The gore needs a positive width and must start above the hem.');
  const ins = insertAt(pts, x, fromY);
  let out = ins.pts;
  const k = out.findIndex((q) => Math.abs(q.x - x) < 1e-6 && Math.abs(q.y - hemY) < 1e-6);
  if (k < 0) throw new Error('A gore needs a seam that reaches the hem.');
  const g = ins.g, end = P(x + dir * w, hemY), L = dist(g, end);
  const corner = P(end.x + (g.x - end.x) * 0.5 / L, end.y + (g.y - end.y) * 0.5 / L);
  const inward = P(x - dir * Math.min(2, w / 3), hemY); // where the curve meets the original hem
  const curve = smooth([corner, P(x, hemY), inward], 6);
  const prev = out[(k - 1 + out.length) % out.length], seamFirst = Math.abs(prev.x - x) < 1e-6 && prev.y > hemY; // the seam comes before the hem
  const rep = seamFirst ? curve : curve.slice().reverse();
  out = [...out.slice(0, k), ...rep, ...out.slice(k + 1)];
  return dedupe(out);
}
/** Notches where a piece's seams cross a level (the gore point, the 16" line): the outline's points at that height. */
const levelNotches = (pc, y) => ({ ...pc, notches: [...(pc.notches ?? []), ...pc.pts.filter((q) => Math.abs(q.y - y) < 1e-6)] });
/** A piece with explicit edge kinds (for shapes the block's edge rules do not cover: circles, pleats, crotches). */
const shaped = (name, pts, kinds, cut, color) => ({ name, pts, kinds, cut, color, darts: [], notches: [] });

// ---- ball skirt ----
function ball(b, m) {
  const pn = panels(b), w = m.ballGore ?? 10, hip1 = -3.5;
  const gored = pn.pieces.map((pc) => {
    let pts = pc.pts;
    for (const kind of ['panel', 'side', 'cb']) {
      const x = seamAt(pc, kind, b.hemY + 0.5);
      if (x == null) continue;
      const cx = (Math.min(...pc.pts.map((q) => q.x)) + Math.max(...pc.pts.map((q) => q.x))) / 2; // the piece's middle: gores go away from it
      pts = addGore(pts, x, x > cx ? 1 : -1, hip1, w, b.hemY);
    }
    return levelNotches(piece(pc.name, pts, { cbX: pc.kinds.includes('cb') ? Math.min(...pc.pts.map((q) => q.x)) : null, foldX: pc.kinds.includes('fold') ? b.cfX : null, hemY: b.hemY }, pc.cut, pc.color), hip1);
  });
  const steps = [...pn.steps,
    step('B1', '1st hip level', 'From CF-Waist mark down 3 4/8 and square left until CB. This is where the gore point starts.'),
    step('B2', 'Cut and label', 'Cut the pattern and label CF, SF, SB and CB.'),
    step('B3', 'Gore', `Place CF on new pattern paper. From the panel seam at the hem, square out the gore width (${fmtIn(w)}). Connect it to the 1st hip level at the panel seam with a straight line.`),
    step('B4', 'Hem finish', 'From the gore width, mark up 4/8 along the panel seam and connect to the original hemline by curve. (Standard practice: the curve rejoins the hem up to 2" in.)'),
    step('B5', 'All panels', 'Add gores on both sides of SF, SB and CB at the hem line. Finish the hemline by curve.'),
  ];
  return { pieces: gored, steps, allowances: ALLOWANCES_2.ball };
}

// ---- serpentina ----
function serpentina(b, m) {
  need16(b);
  const pn = panels(b), w = m.serpentinaGore ?? 6, at = -16;
  const gored = pn.pieces.map((pc) => {
    let pts = pc.pts;
    for (const kind of ['panel', 'side', 'cb']) {
      const x = seamAt(pc, kind, b.hemY + 0.5);
      if (x == null) continue;
      const cx = (Math.min(...pc.pts.map((q) => q.x)) + Math.max(...pc.pts.map((q) => q.x))) / 2;
      pts = addGore(pts, x, x > cx ? 1 : -1, at, w, b.hemY);
    }
    return levelNotches(piece(pc.name, pts, { cbX: pc.kinds.includes('cb') ? Math.min(...pc.pts.map((q) => q.x)) : null, foldX: pc.kinds.includes('fold') ? b.cfX : null, hemY: b.hemY }, pc.cut, pc.color), at);
  });
  const steps = [...pn.steps,
    step('S1', '16" level', 'Mark down 16" from CF-Waist and square left until CB; the 16" marks on all panels aligned. Label CF, SF, SB and CB.'),
    step('S2', 'CF gore', `Place the CF panel on new pattern paper. From the panel seam at the hem, square out the gore width (${fmtIn(w)}: 4" for 45" fabric, 6" for 60"). Connect it to the 16" level at the panel seam with a straight line.`),
    step('S3', 'Hem finish', 'From the gore width, mark up 4/8 along the new seam and connect to the original hemline by curve. (Standard practice: the curve rejoins the hem up to 2" in.)'),
    step('S4', 'SF, SB, CB', 'Add gores on both sides of the hem line. Apply the same hemline finish.'),
  ];
  return { pieces: gored, steps, allowances: ALLOWANCES_2.serpentina };
}

// ---- trumpet ----
/**
 * Open a piece along the horizontal at `y`: the part below is cut free except at `hinges` (points on the piece's
 * edges at y) and swung down so the cut opens `open` inches. One hinge: the whole lower part turns about it. Two
 * hinges: the lower part is also slashed up the middle and each half turns about its own hinge.
 */
function openAt(pts, y, hinges, open) {
  const up = clip(pts, (q) => q.y >= y - 1e-9, (a, c) => P(a.x + (c.x - a.x) * (y - a.y) / (c.y - a.y), y));
  const low = clip(pts, (q) => q.y <= y + 1e-9, (a, c) => P(a.x + (c.x - a.x) * (y - a.y) / (c.y - a.y), y));
  const xs = up.filter((q) => Math.abs(q.y - y) < 1e-6).map((q) => q.x), xl = Math.min(...xs), xr = Math.max(...xs);
  const L = P(xl, y), R = P(xr, y), top = pathBetween(up, L, R); // L over the top to R
  const turn = (poly, h, ang) => poly.map((q) => rotate(q, h, ang));
  let lower;
  if (hinges.length === 1) {
    // one hinge: at the left end of the cut (the CF panel's seam); the right end swings down
    const h = hinges[0], ang = -spreadAngle(open, dist(h, R));
    const t = turn(low, h, ang), o2 = rotate(R, h, ang);
    lower = pathBetween(t, o2, h); // from the swung end round the bottom to the hinge
    return dedupe([...top, ...lower.slice(0, -1)]);
  }
  const xm = (xl + xr) / 2, M = P(xm, y);
  const halves = clip(low, (q) => q.x <= xm + 1e-9, atX(xm)), halvesR = clip(low, (q) => q.x >= xm - 1e-9, atX(xm));
  const a = spreadAngle(open / 2, xm - xl);
  const lt = turn(halves, L, -a), rt = turn(halvesR, R, a);
  const lm = rotate(M, L, -a), rm = rotate(M, R, a);
  // each half's outline from its hinge down its outer edge and along the hem to the slash; the opening between the halves
  // (and under the gore line) is new paper, so the hem runs straight across from one half to the other
  const leftPath = pathBetween(lt, lm, L).slice(1); // from the slash at the hem round to L
  const rightPath = pathBetween(rt, R, rm).slice(0, -1); // from R round to the slash at the hem
  const hem = smooth([...rightPath.filter((q) => q.y < y - 3).slice(-2), ...leftPath.filter((q) => q.y < y - 3).slice(0, 2)], 4);
  const rKeep = rightPath.filter((q) => !(q.y < y - 3)).concat(rightPath.filter((q) => q.y < y - 3).slice(0, -2));
  const lKeep = leftPath.filter((q) => q.y < y - 3).slice(2).concat(leftPath.filter((q) => !(q.y < y - 3)));
  return dedupe([...top, ...rKeep.slice(1), ...hem, ...lKeep.slice(0, -1)]);
}
/** The 16" styles need the skirt to reach well below 16". */
const need16 = (b) => { if (b.hemY > -20) throw new Error('This style needs a skirt length of at least 20".'); };
function trumpet(b) {
  need16(b);
  const pn = panels(b), y = -16;
  const out = pn.pieces.map((pc) => {
    let pts = pc.pts;
    if (pc.name === 'CF') {
      const sx = Math.min(...pts.filter((q) => q.y < -10).map((q) => q.x)); // the panel seam
      pts = openAt(pts, y, [P(sx, y)], 1);
      const pc = piece('CF', pts, { hemY: Math.min(...pts.map((q) => q.y)), panels: [sx] }, 'Cut 2', FRONT);
      return { ...pc, kinds: pc.kinds.map((k, i) => (k === 'side' && pc.pts[i].x > sx + 0.5 ? 'front' : k)) }; // CF is now a front seam
    }
    const lo = pts.filter((q) => Math.abs(q.y - y) < 4);
    const xl = Math.min(...lo.map((q) => q.x)), xr = Math.max(...lo.map((q) => q.x));
    pts = openAt(pts, y, [P(xl, y), P(xr, y)], 1);
    return piece(pc.name, pts, { cbX: pc.kinds.includes('cb') ? xl : null, hemY: Math.min(...pts.map((q) => q.y)) }, pc.cut, pc.color);
  });
  const steps = [...pn.steps,
    step('T1', 'Gore', 'Mark down 16" from the waist level and square left until CB.'),
    step('T2', 'CF panel', 'Cut the 16" line from CF up to, but not through, the panel seam. Lay the pattern on new paper and spread the slashed pattern by 1" from the gore line. Finish the hem by curve. (The spread angles CF below the gore line, so CF is cut as two pieces with a front seam, 4/8.)'),
    step('T3', 'SF, SB, CB panels', 'Mark halfway along the gore line and square down to the hem. Slash the vertical line up to the gore line, and the gore line out to, but not through, the panel seams. Open the slashed pattern by 1" at the gore line. Finish the hem by curve.'),
  ];
  return { pieces: out.map((pc) => levelNotches(pc, y)), steps, allowances: ALLOWANCES_2.trumpet };
}

// ---- mermaid ----
function mermaid(b, m) {
  need16(b);
  const one = oneDartFront(b), y = -16, fan = m.mermaidSpread ?? 2;
  const make = (pts, sideX, endX, name, color, endKind) => {
    const up = clip(pts, (q) => q.y >= y - 1e-9, (a, c) => P(a.x + (c.x - a.x) * (y - a.y) / (c.y - a.y), y));
    const dir = endX > sideX ? 1 : -1, len = y - b.hemY, a = dir * spreadAngle(fan, len); // each strip swings out
    // the lower part in 5 strips; strip j turns about the tips of the slashes 1..j on the 16" line (they stay there)
    const xs = Array.from({ length: 6 }, (_, k) => sideX + (endX - sideX) * k / 5);
    const T = (q, j) => { let r = q; for (let k = 1; k <= j; k++) r = rotate(r, P(xs[k], y), a); return r; };
    const hemPts = [P(sideX, b.hemY), ...xs.slice(0, 5).map((x, j) => T(P((x + xs[j + 1]) / 2, b.hemY), j)), T(P(endX, b.hemY), 4)];
    // open the 16" line by 1" at the CF/CB end, hinged at the side seam: the whole lower part turns
    const S = P(sideX, y), E = P(endX, y), ang = dir * -spreadAngle(1, Math.abs(endX - sideX));
    const hem = smooth(hemPts, 6).map((q) => rotate(q, S, ang));
    const E2 = rotate(E, S, ang);
    const top = pathBetween(up, S, E); // S over the waist to E
    const outline = dedupe([...top, E2, ...hem.slice().reverse()]);
    const pc = piece(name, outline, { hemY: Math.min(...outline.map((q) => q.y)) }, 'Cut 2', color);
    const tag = pc.kinds.map((k, i) => { const q = outline[i], c = outline[(i + 1) % outline.length]; return k === 'side' && Math.abs(q.x - endX) + Math.abs(c.x - endX) < Math.abs(q.x - sideX) + Math.abs(c.x - sideX) && q.y < 0 ? endKind : k; }); // pc.pts === outline: no darts below the waist here
    return { ...pc, kinds: tag };
  };
  const sideB = Math.max(...b.back.filter((q) => q.y < -10).map((q) => q.x)), cbx = Math.min(...b.back.filter((q) => q.y < -10).map((q) => q.x));
  const sideF = Math.min(...one.front.filter((q) => q.y < -10).map((q) => q.x));
  const back = make(b.back, sideB, cbx, 'Skirt back', BACK, 'cb');
  const front = make(one.front, sideF, b.cfX, 'Skirt front', FRONT, 'front');
  const steps = [
    step('R', 'One front dart', 'Base pattern: the basic skirt with 1 front dart, floor length.'),
    step('M1', '16" mark', 'Mark down 16" from CF-Waist and square left until CB; the 16" marks on both patterns aligned.'),
    step('M2', 'CF pattern', `Divide the lower part of the skirt (below the 16" mark) into 5, vertically. Cut the 16" mark from CF up to, but not through, the side seam. Cut the lower part up to, but not through, the tip. On new paper, secure the top part and open the 16" slash at least 1"; spread the lower part (standard practice: ${fmtIn(fan)} at the hem for each cut). Finish the hemline by curve. (Standard practice: CF is angled below 16", so it is cut as two pieces with a front seam, 4/8.)`),
    step('M3', 'CB pattern', 'Apply the same procedure for the CB pattern, cutting the 16" mark from CB toward the side seam.'),
    step('M4', 'Optional gore', 'For added shape, you may add a 3" gore from the side seam at the hem and taper the gore point by marking in 1" from the side seam at the 16" mark. (Not drafted here: add it on the paper.)'),
  ];
  return { pieces: [back, front].map((pc) => levelNotches(pc, y)), steps, allowances: ALLOWANCES_2.mermaid };
}

// ---- culottes ----
function culottes(b, m) {
  const full = aline(b, 'full');
  const riser = m.riser ?? 10.5, qHip = m.hip / 4; // ¼ Hip, as the notes write it
  if (!(riser + 1 < -b.hemY - 2)) throw new Error('The riser must end well above the hem.');
  const [bk, fr] = full.pieces;
  const crotch = (pc, A, ext, dir, kind) => {
    // A on the centre line; square out the crotch extension; the inseam square down to the hem; crotch by curve
    const pts = pc.pts, hemY = Math.min(...pts.map((q) => q.y));
    const centre = A.x, Aout = P(centre + dir * ext, A.y), hem = P(centre + dir * ext, hemY);
    const up = clip(pts, (q) => (dir > 0 ? q.x <= centre + 1e-9 : q.x >= centre - 1e-9), atX(centre)); // keep the piece
    const k = up.findIndex((q) => Math.abs(q.x - centre) < 1e-6 && Math.abs(q.y - hemY) < 1e-3) ;
    const kk = k >= 0 ? k : up.reduce((bi, q, i) => (Math.abs(q.x - centre) < 1e-6 && q.y < up[bi].y ? i : bi), 0);
    const onC = up.map((q, i) => i).filter((i) => Math.abs(up[i].x - centre) < 0.3);
    const waistC = onC.reduce((bi, i) => (up[i].y > up[bi].y ? i : bi), onC[0]); // the centre line's top end
    const curve = smooth([P(centre, A.y + 2.5), P(centre + dir * ext * 0.35, A.y + 0.35), Aout], 6);
    // rebuild the centre side: waist end down to A+2.5, crotch curve to the extension, inseam down to the hem
    const centreRun = [up[waistC], ...curve, hem, up[kk]];
    const other = pathBetween(up, up[kk], up[waistC]);
    const outline = dedupe([...other, ...centreRun.slice(1, -1)]);
    const kinds = outline.map((q, i) => {
      const c = outline[(i + 1) % outline.length];
      if (Math.abs(q.x - Aout.x) < 1e-6 && Math.abs(c.x - Aout.x) < 1e-6) return 'inseam';
      if (curve.some((z) => dist(z, q) < 1e-6) && curve.some((z) => dist(z, c) < 1e-6)) return 'crotch';
      if (Math.abs(q.x - centre) < 1e-6 && Math.abs(c.x - centre) < 1e-6) return kind;
      return pc.kinds[pc.pts.findIndex((z) => dist(z, q) < 1e-6)] ?? (q.y < hemY + 3 && c.y < hemY + 3 ? 'hem' : 'side');
    });
    return shaped(pc.name.replace('Skirt', 'Culottes'), outline, kinds, 'Cut 2', pc.color);
  };
  const fCentre = Math.max(...fr.pts.map((q) => q.x)), bCentre = Math.min(...bk.pts.filter((q) => q.y < -2).map((q) => q.x));
  const front = crotch(fr, P(fCentre, -(riser + 1)), qHip / 3, 1, 'front');
  const back = crotch(bk, P(bCentre, -(riser + 6 / 8)), qHip / 2, -1, 'cb');
  const steps = [...full.steps,
    step('U1', 'Front', `From CF-Waist mark down the riser measurement plus 1" allowance (${fmtIn(riser)} + 1 = ${fmtIn(riser + 1)}). Label A. Riser inseam: ¼ Hip / 3 = ${fmtIn(qHip / 3)}, square right from A. Finish the front inseam by a lower right square and the crotch by curve. (Standard practice: the crotch curve leaves the centre line 2 4/8 above A; CF becomes a seam, 6/8. The riser starts at 10 4/8 if not measured.)`),
    step('U2', 'Back', `From NCB-Waist mark down the riser plus 6/8 (${fmtIn(riser + 0.75)}). Label B. ¼ Hip / 2 = ${fmtIn(qHip / 2)}, square left from B. Finish the back inseam by a lower left square and the crotch by curve.`),
  ];
  return { pieces: [back, front], steps, allowances: ALLOWANCES_2.culottes };
}

// ---- circle skirts ----
const CIRCLES = A({
  quarter: A({ name: '¼ circle', div: 0.5, cut: 'Cut 1 (CB seam)', arc: 1, yards: null, formula: 'Waist × 2 / π' }),
  half: A({ name: '½ circle', div: 1, cut: 'Cut 2', arc: 0.5, yards: '3 to 4 yards of 60" fabric (floor length)', formula: 'Waist / π' }),
  full: A({ name: 'Full circle', div: 2, cut: 'Cut 4', arc: 0.25, yards: '5 to 6 yards of 60" fabric (floor length)', formula: '½ Waist / π' }),
  double: A({ name: 'Double full circle', div: 4, cut: 'Cut 8', arc: 0.125, yards: '7 to 8 yards of 60" fabric (floor length)', formula: '¼ Waist / π' }),
});
/** The ¼-circle pattern: waist radius r, hem radius r + length, as a closed outline with its edge kinds. */
function quarterRing(r, len, { hemShape = null } = {}) {
  const inner = arc(P(0, 0), r, -Math.PI / 2, 0, 24), outer = arc(P(0, 0), r + len, 0, -Math.PI / 2, 48);
  const hem = hemShape ? outer.map((q) => hemShape(q, r, len)) : outer;
  const pts = dedupe([...inner, ...hem]);
  const kinds = pts.map((_, i) => (i < inner.length - 1 ? 'waist' : i === inner.length - 1 ? 'side' : i < pts.length - 1 ? 'hem' : 'side'));
  return { pts, kinds };
}
function circle(kind, m, len) {
  const c = CIRCLES[kind], r = m.waist / (c.div * Math.PI);
  const ring = quarterRing(r, len);
  const steps = [
    step('K1', 'Formula', `${c.formula} = ${fmtIn(r)} (the waist radius).`),
    step('K2', 'Square', 'Make a square using the measurement from the formula.'),
    step('K3', '¼ circle', `Create a ¼ circle pattern, applying the radius method from any corner of the square; the hem at the skirt length (${fmtIn(len)}) beyond the waist curve.`),
    step('K4', 'Blend', `Blend the lines. The curved waist line measures ${c.arc === 1 ? 'the exact waist' : `${c.arc === 0.5 ? 'one-half' : c.arc === 0.25 ? 'one-fourth' : 'one-eighth'} of the waist`} (${fmtIn(m.waist * c.arc)}).${c.yards ? ` Fabric: ${c.yards}.` : ''}`),
  ];
  steps.push(step('K5', 'Allowances', 'Sewing allowances (standard practice): waist 2/8, seams 4/8, CB 6/8, hem 2/8 (a narrow hem on a curve).'));
  const kinds = kind === 'quarter' ? ring.kinds.map((x) => (x === 'side' ? 'cb' : x)) : ring.kinds; // the ¼ circle is one piece: its straight edges are the CB seam
  return { pieces: [shaped(c.name, ring.pts, kinds, c.cut, FRONT)], steps, allowances: ALLOWANCES_2.circle };
}

// ---- circle variations (standard practice) ----
function variation(kind, m, len, b) {
  const r = m.waist / (2 * Math.PI), steps = [step('V0', 'Base', `Base pattern: the full circle skirt (waist radius ${fmtIn(r)}). Standard practice: these steps are not in the class notes.`)];
  if (kind === 'peplum') {
    const L = Math.min(len, m.peplumLength ?? 8), ring = quarterRing(r, L);
    steps.push(step('V1', 'Peplum', `A short full circle: length ${fmtIn(L)} below the waist, sewn to a fitted bodice or a waist band.`));
    return { pieces: [shaped('Peplum', ring.pts, ring.kinds, 'Cut 4', FRONT)], steps };
  }
  if (kind === 'mullet') {
    const front = Math.min(len, Math.max(4, len * 0.5)), side = (len + front) / 2;
    // the hem length runs from `a` on the x-axis edge to `c` on the y-axis edge of a quarter
    const shape = (a, c) => (q, rr) => { const t = Math.atan2(q.y, q.x) / (-Math.PI / 2); const L = a + (c - a) * t; const k = (rr + L) / Math.hypot(q.x, q.y); return P(q.x * k, q.y * k); };
    const bq = quarterRing(r, len, { hemShape: shape(len, side) }), fq = quarterRing(r, len, { hemShape: shape(side, front) });
    steps.push(step('V1', 'Mullet (high-low)', `The hem rises from ${fmtIn(len)} at CB to ${fmtIn(side)} at the side seams and ${fmtIn(front)} at CF: a back quarter (CB to side) and a front quarter (side to CF), so the side seams match.`));
    const cbFirst = bq.kinds.map((k, i) => (k === 'side' && i < bq.pts.length - 1 ? 'cb' : k)); // the back quarter's x-axis edge is CB
    const cfLast = fq.kinds.map((k, i) => (k === 'side' && i === fq.pts.length - 1 ? 'front' : k)); // the front quarter's y-axis edge is CF
    return { pieces: [shaped('Mullet back quarter', bq.pts, cbFirst, 'Cut 2', BACK), shaped('Mullet front quarter', fq.pts, cfLast, 'Cut 2', FRONT)], steps };
  }
  if (kind === 'handkerchief') {
    const R = r + len;
    const inner = arc(P(0, 0), r, 0, -Math.PI / 2, 24); // (r, 0) round to (0, -r)
    const pts = dedupe([...inner, P(0, -R), P(R, -R), P(R, 0)]);
    const kinds = pts.map((_, i) => (i < inner.length - 1 ? 'waist' : i === inner.length - 1 || i === pts.length - 1 ? 'side' : 'hem'));
    steps.push(step('V1', 'Handkerchief', `A full circle cut from squares: each quarter is a ${fmtIn(R)} square with the waist curve at one corner, so the corners hang as points.`));
    return { pieces: [shaped('Handkerchief quarter', pts, kinds, 'Cut 4', FRONT)], steps };
  }
  if (kind === 'swirl') {
    const half = arc(P(0, 0), r, -Math.PI / 2, -Math.PI / 4, 12), outer = arc(P(0, 0), r + len, -Math.PI / 4 - 0.35, -Math.PI / 2 - 0.35, 24); // both seams swung by the same angle: they match
    const pts = dedupe([...half, ...outer]);
    const kinds = pts.map((_, i) => (i < half.length - 1 ? 'waist' : i === half.length - 1 ? 'side' : i < pts.length - 1 ? 'hem' : 'side'));
    steps.push(step('V1', 'Swirl (bias cut-out)', 'The full circle divided into 8 gores; each gore\'s seam is swung on the bias so the seams spiral round the skirt. Cut on the bias.'));
    return { pieces: [shaped('Swirl gore', pts, kinds, 'Cut 8 on bias', FRONT)], steps };
  }
  if (kind === 'bubble') {
    const liningLen = Math.max(Math.min(4, len - 1), len - 4), outer = quarterRing(r, len), lining = quarterRing(r, liningLen);
    steps.push(step('V1', 'Bubble', `The outer skirt (${fmtIn(len)}) is gathered at the hem onto a shorter lining (${fmtIn(liningLen)}), so it balloons.`));
    return { pieces: [shaped('Bubble outer', outer.pts, outer.kinds, 'Cut 4', FRONT), shaped('Bubble lining', lining.pts, lining.kinds, 'Cut 4 (lining)', FRONT)], steps };
  }
  // trumpet / mermaid with knee cut-out: a fitted skirt to the knee and a full-circle flounce sewn at the knee
  // the inner curve of the flounce, all pieces together, is the knee round: a ½ circle (trumpet, 2 quarters) has inner
  // radius knee round / π; a full circle (mermaid, 4 quarters) knee round / 2π
  const knee = m.kneeLevel ?? 22, kneeRound = m.kneeRound ?? 15, flounceLen = len - knee;
  if (!(flounceLen >= 4)) throw new Error('The knee must be at least 4" above the hem.');
  if (!(knee >= 10)) throw new Error('The knee must be below the hip.');
  const half = kind === 'trumpet-knee', rk = kneeRound / ((half ? 1 : 2) * Math.PI);
  const ring = quarterRing(rk, flounceLen);
  const cutAt = (poly) => clip(poly, (q) => q.y >= -knee - 1e-9, (a, c) => P(a.x + (c.x - a.x) * (-knee - a.y) / (c.y - a.y), -knee));
  const fitted = [piece('Skirt back to knee', cutAt(b.back), { cbX: Math.min(...b.back.map((q) => q.x)), hemY: -knee }, 'Cut 2', BACK), piece('Skirt front to knee', cutAt(b.front), { foldX: b.cfX, hemY: -knee }, 'Cut 1 on fold', FRONT)];
  steps.length = 0;
  steps.push(step('V0', 'Base', 'Base pattern: the basic skirt, cut at the knee, and a circle flounce. Standard practice: these steps are not in the class notes.'),
    step('V1', 'Knee cut-out', `Cut the fitted skirt at the knee (${fmtIn(knee)} below the waist) and add a ${half ? '½' : 'full'} circle flounce: its inner curve is the knee round (${fmtIn(kneeRound)}), its length ${fmtIn(flounceLen)}.`));
  return { pieces: [...fitted, shaped('Flounce', ring.pts, ring.kinds, half ? 'Cut 2' : 'Cut 4', FRONT)], steps };
}

// ---- pleated skirts ----
function pleated(kind, m, len) {
  const full = kind.startsWith('full'), box = kind.endsWith('box');
  const W = m.waist * (full ? 3 : 2), visible = 1.5, n = Math.max(4, Math.round(m.waist / visible)), face = m.waist / n;
  const pts = [P(0, 0), P(0, -len), P(W, -len), P(W, 0)], kinds = ['cb', 'hem', 'cb', 'waist'];
  const marks = [], per = W / n;
  for (let i = 0; i < n; i++) {
    const x0 = i * per;
    if (box) { marks.push(x0 + per / 2 - face / 2, x0 + per / 2 + face / 2); } else { marks.push(x0 + face, ...(x0 + per < W - 1e-6 ? [x0 + per] : [])); } // knife: fold line and placement line (none on the seam)
  }
  const pc = shaped(`${full ? 'Full' : 'Half'} ${box ? 'box' : 'knife'} pleats`, pts, kinds, 'Cut 1 (join widths as needed)', FRONT);
  pc.notches = marks.flatMap((x) => [P(x, 0), P(x, -len)]);
  pc.lines = marks.map((x) => [P(x, 0), P(x, -len)]); // fold lines
  const steps = [
    step('L1', 'Pleat type', box ? 'Box pleat: pleats are folded away from each other.' : 'Knife pleat: repetitive folds that face in one direction.'),
    step('L2', 'Fabric', `Fabric consumption: ${full ? 'full pleats: waist × 3' : 'half pleats: waist × 2'} = ${fmtIn(W)} wide by the skirt length (${fmtIn(len)}).`),
    step('L3', 'Pleat marks', `Standard practice: ${n} pleats, ${fmtIn(face)} showing at the waist, each taking ${fmtIn(per)} of fabric; fold lines notched at the waist and hem.`),
    step('L4', 'Sewing', 'Iron the fabric with starch or with a basting stitch. Pleats are sewn along the waist; vertical sewing on the top part only.'),
    step('L5', 'By machine', 'Pleats done by machine: starburst (bias-cut skirt), electric (2/8 wide pleat), crystal (1/8 wide pleat).'),
    step('L6', 'Allowances', 'Sewing allowances (standard practice): waist 2/8, seams 4/8, hem 1 2/8. Stitch the pleats down to the hip so they open below it.'),
  ];
  return { pieces: [pc], steps, allowances: ALLOWANCES_2.pleat };
}

const KNEE_FIELDS = [['kneeLevel', 'Knee level (waist to knee)', 22], ['kneeRound', 'Knee round', 15]];
const VAR_EXTRA = { peplum: { fields: [['peplumLength', 'Peplum length', 8]] }, 'trumpet-knee': { floor: true, fields: [['floorLength', 'Floor length (waist to floor)', FLOOR_DEFAULT], ...KNEE_FIELDS] }, 'mermaid-knee': { floor: true, fields: [['floorLength', 'Floor length (waist to floor)', FLOOR_DEFAULT], ...KNEE_FIELDS] } };
const FIELD_FLOOR = ['floorLength', 'Floor length (waist to floor)', FLOOR_DEFAULT];
export const SKIRT_STYLES_2 = Object.freeze([
  { id: 'skirt-ball', name: 'Ball skirt', base: 'skirt-panel', fromNotes: true, floor: true, make: ball, fields: [FIELD_FLOOR, ['ballGore', 'Gore width at the hem', 10]] },
  { id: 'skirt-trumpet', name: 'Trumpet skirt', base: 'skirt-panel', fromNotes: true, make: trumpet },
  { id: 'skirt-serpentina', name: 'Serpentina skirt', base: 'skirt-panel', fromNotes: true, floor: true, make: serpentina, fields: [FIELD_FLOOR, ['serpentinaGore', 'Gore width (4" for 45" fabric, 6" for 60")', 6]] },
  { id: 'skirt-mermaid', name: 'Mermaid skirt', base: 'skirt-one-dart', fromNotes: true, floor: true, make: mermaid, fields: [FIELD_FLOOR, ['mermaidSpread', 'Spread at the hem, each cut', 2]] },
  { id: 'skirt-culottes', name: 'Culottes', base: 'skirt-aline-full', fromNotes: true, make: culottes, fields: [['riser', 'Riser (crotch depth)', 10.5]] },
  ...Object.entries(CIRCLES).map(([k, c]) => ({ id: `skirt-circle-${k}`, name: `${c.name} skirt`, base: 'skirt-basic', fromNotes: true, shape: true, make: (b, m) => circle(k, m, -b.hemY) })),
  ...['half-knife', 'full-knife', 'half-box', 'full-box'].map((k) => ({ id: `skirt-pleat-${k}`, name: `${k.startsWith('full') ? 'Full' : 'Half'} ${k.endsWith('box') ? 'box' : 'knife'} pleated skirt`, base: 'skirt-basic', fromNotes: 'standard', shape: true, make: (b, m) => pleated(k, m, -b.hemY) })),
  ...[['peplum', 'Peplum skirt'], ['mullet', 'Mullet (high-low) skirt'], ['handkerchief', 'Handkerchief skirt'], ['swirl', 'Swirl (bias cut-out) skirt'], ['bubble', 'Bubble skirt'], ['trumpet-knee', 'Trumpet with knee cut-out'], ['mermaid-knee', 'Mermaid with knee cut-out']]
    .map(([k, name]) => ({ id: `skirt-var-${k}`, name, base: k.endsWith('knee') ? 'skirt-basic' : 'skirt-circle-full', fromNotes: 'standard', shape: true, ...VAR_EXTRA[k], make: (b, m) => ({ allowances: ALLOWANCES_2.circle, ...variation(k, m, -b.hemY, b) }) })),
]);
export { CIRCLES };
