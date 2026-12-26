// Bustiers from the class notes (story 10.8): I. contour fit, on Style 4 (princess from the shoulder), and III. with
// cup, on the contour fit. The block's coordinates: inches, y up, the waist at 0, the back on the left (CB at x = 0) and
// the front on the right. The bustier keeps Style 4's panels and cuts them between a new top (the neckline of choice:
// sweetheart) and a new hem; the dart intake and the underarm come in as the notes say.
import { P, smooth } from './ops.js';
import { BODICE_STYLES, BODICE_ALLOWANCES } from './bodice.js';
import { step, fmtIn } from './skirts.js';

/** The notes' allowances: 4/8 all sides and at CB; CF on the fold. */
export const BUSTIER_ALLOWANCES = Object.freeze({ ...BODICE_ALLOWANCES, neck: 4 / 8, side: 4 / 8, panel: 4 / 8, cb: 4 / 8, hem: 4 / 8 });

/** y on a polyline (x increasing or decreasing) at x, held level past its ends. */
function yAt(line, x) {
  const pts = line[0].x <= line[line.length - 1].x ? line : [...line].reverse();
  if (x <= pts[0].x) return pts[0].y;
  for (let i = 1; i < pts.length; i++) if (x <= pts[i].x) { const a = pts[i - 1], b = pts[i]; return a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x || 1); }
  return pts[pts.length - 1].y;
}
/** A piece (pts, kinds) cut to where y ≤ top(x) (new edges: `topKind`) and then y ≥ bottom(x) (new edges: 'hem'). */
export function band(pc, top, bottom, topKind = 'neck') {
  const cut = (pts, kinds, keep, f, kind) => {
    const op = [], ok = [], n = pts.length;
    const cross = (a, b) => { let lo = 0, hi = 1; const g = (t) => { const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t; return y - f(x); }; const s = Math.sign(g(0)); for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (Math.sign(g(m)) === s) lo = m; else hi = m; } const t = (lo + hi) / 2; return P(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t); };
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], ka = keep(a), kb = keep(b);
      if (ka) { op.push(a); ok.push(kinds[i]); }
      if (ka !== kb) { op.push(cross(a, b)); ok.push(ka ? kind : kinds[i]); }
    }
    return [op, ok];
  };
  let [pts, kinds] = cut(pc.pts, pc.kinds, (q) => q.y <= top(q.x) + 1e-9, top, topKind);
  [pts, kinds] = cut(pts, kinds, (q) => q.y >= bottom(q.x) - 1e-9, bottom, 'hem');
  const inside = (q) => q.y <= top(q.x) + 1e-6 && q.y >= bottom(q.x) - 1e-6;
  return { ...pc, pts, kinds, darts: (pc.darts ?? []).filter((d) => inside(d.apex)), notches: (pc.notches ?? []).filter(inside), lines: [] };
}

/** The bustier's lines on the block `c` (drafted with Pattern 2): the top (sweetheart), the hem, and the bust circle. */
export function bustierLines(c, m, cup = false) {
  const p = c.pts, BP = p.BustPt, cfX = p.FWL.x, bustY = c.summary.bustY, mid = (p.BSS.x + p.FSS.x) / 2;
  const plus = (m.bust ?? 35.5) >= 40, radius = plus ? 3.75 : 2.5; // the notes: 2 4/8 for the model, 3 4/8 to 4 for plus sizes
  // underarm: in 2/8 at the armhole, up 4/8 and squared in 4/8 → the side top sits 2/8 above the old underarm
  const sideTopF = p.frontUSLTop.y + 2 / 8, sideTopB = p.backUSLTop.y + 2 / 8;
  const cfTop = bustY + (cup ? 0.5 - 4 / 8 : 0.5); // with cup: the CF marked in 4/8 at the bust line
  const front = smooth([P(p.FSS.x - 0.25, sideTopF), P(BP.x, BP.y + 1), P((BP.x + cfX) / 2, BP.y + 0.6), P(cfX, cfTop)], 8);
  const backTop = sideTopB - 4 / 8; // back neckline: squared left from 4/8, parallel to the bust line
  const top = (x) => (x < mid ? backTop : yAt(front, x));
  // hem: 2 below the side seams, 4 below CF and CB, by curve
  const hemF = smooth([P(p.FSS.x, -2), P((p.FSS.x + cfX) / 2, -3.2), P(cfX, -4)], 8), hemB = smooth([P(0, -4), P(p.BSS.x / 2, -3.2), P(p.BSS.x, -2)], 8);
  const bottom = (x) => (x < mid ? yAt(hemB, x) : yAt(hemF, x));
  return { top, bottom, BP, radius, cfX, mid, front, backTop };
}

function contour(c, m, cup = false) {
  const base = BODICE_STYLES.find((s) => s.id === 'bodice-princess-shoulder').make(c, m);
  const L = bustierLines(c, m, cup);
  // strapless: what is left of an armhole below the new top is the side seam
  const pieces = base.pieces.map((pc) => band(pc, L.top, L.bottom)).filter((pc) => pc.pts.length >= 3).map((pc) => ({ ...pc, kinds: pc.kinds.map((k) => (k === 'armhole' ? 'side' : k === 'shoulder' ? 'neck' : k)) }));
  // the bust circle and the dart intake marked on the front panels (2/8 out each side of the waist dart, its tip 1
  // below the bust point, curved to the panel seam and carried to the hip)
  const circle = Array.from({ length: 25 }, (_, i) => P(L.BP.x + L.radius * Math.cos((i / 24) * 2 * Math.PI), L.BP.y + L.radius * Math.sin((i / 24) * 2 * Math.PI)));
  const cf = pieces.find((pc) => pc.name === 'CF') ?? pieces[pieces.length - 1]; // drawn once, on the CF panel
  cf.lines = circle.slice(1).map((q, i) => [circle[i], q]);
  const steps = [
    step('B1', 'Bust circle', `A circle ${fmtIn(L.radius)} from the bust point (2 4/8 for the model; 3 4/8 to 4 for plus sizes).`),
    step('B2', 'Dart intake', 'Mark 2/8 out on both sides of the front waist dart opening; square up to the circle; the dart tip 1 below the bust point to the new panel seam by curve; the new opening to the panel seam at the hip.'),
    step('B3', 'Underarm side length', 'Mark in 2/8 from the USL at the armhole; the new USL from FSS to the 2/8 mark, extended up 4/8 and squared in 4/8.'),
    step('B4', 'Neckline', `Close the shoulder panel seam for now; shape the neckline (sweetheart) from the new USL to CF${cup ? ', CF marked in 4/8 at the bust line' : ''}; open the shoulder seam: SF in 2/8 at the shoulder seam to 1 above the bust point, CF from the bust-distance line to the bust point. Mark 3/8 above and below CF at the bust line to the bust point: close that dart when tracing.`),
    step('B5', 'Back', 'USL in 2/8 at the armhole; BSS to the mark, exceeded 4/8, marked in 4/8; the back neckline squared left from it, parallel to the bust line.'),
    step('B6', 'Hem', 'Front: 2 down from FSS and 4 from CF, panel seam closed, by curve. Back: 2 down from BSS and 4 from CB, waist dart closed, by curve. For a volume (circle) skirt, the hem 2 below the waist.'),
    step('B7', 'Notes', 'Use a cotton invisible zipper, not nylon. Allowances 4/8 all sides and at CB; CF on the fold.'),
  ];
  if (cup) {
    // the cup, drawn on the bust circle: the lower cut-out (within the underwire's shaping, below the bust line) and
    // the upper cut-out (from the bust line up to the neckline), each its own piece
    const r = L.radius, c0 = L.BP, n = 16;
    const lower = Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI + (i / n) * Math.PI; return P(c0.x + r * Math.cos(a), c0.y + r * 0.8 * Math.sin(a)); });
    const topAt = (x) => Math.max(c0.y + 0.4, Math.min(L.top(x), c0.y + r));
    const upper = [...Array.from({ length: n + 1 }, (_, i) => { const x = c0.x + r - (i / n) * 2 * r; return P(x, topAt(x)); })];
    const piece = (name, pts, kinds) => ({ name, pts, kinds, cut: 'Cut 2 self, 2 lining', color: 'front', darts: [], notches: [], lines: [], inner: true }); // the cups: inside, not draped
    const upperPts = [P(c0.x - r, c0.y), P(c0.x + r, c0.y), ...upper];
    pieces.push(piece('Upper cup', upperPts, upperPts.map((_, i) => (i === 0 ? 'panel' : 'neck'))));
    pieces.push(piece('Lower cup', lower, lower.map(() => 'panel')));
    steps.push(step('B8', 'Bust cup', 'Close the waist dart for now and shape the underbust with the underwire or bust pad (the right size). Lower cut-out within the underwire shaping; upper cut-out with the shoulder panel closed.'));
  }
  return { pieces, steps, allowances: BUSTIER_ALLOWANCES };
}

export const BUSTIER_STYLES = Object.freeze([
  { id: 'bustier-contour', name: 'Bustier I: contour fit', base: 'bodice-princess-shoulder', fromNotes: true, make: (c, m) => contour(c, m) },
  { id: 'bustier-cup', name: 'Bustier III: with cup', base: 'bustier-contour', fromNotes: true, make: (c, m) => contour(c, m, true) },
]);
