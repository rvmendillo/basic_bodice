// Geometry checks for the drafted pattern pieces: each outline is a closed, simple polygon with area, its seam
// allowance does not cross itself, dart legs are equal, and seams sewn together have matching lengths.
import { pieceOutlines, offsetOutline } from './draw.js';

const TOL = 1 / 8; // a seam may differ by at most 1/8" (ease)
const LEG_TOL = 1 / 8; // dart legs are trued to within 1/8" when sewn
const d2 = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

/** Signed area (counter-clockwise positive). */
export function area(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a.x * b.y - b.x * a.y; }
  return s / 2;
}
const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
/** Proper crossing of segments ab and cd (touching at an end point does not count). */
function crosses(a, b, c, d) {
  const d1 = cross(c, d, a), d2_ = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
  return ((d1 > 1e-9 && d2_ < -1e-9) || (d1 < -1e-9 && d2_ > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9));
}
/** Index pairs of edges that cross each other (non-adjacent). Empty for a simple polygon. */
export function selfCrossings(pts) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (crosses(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) out.push([i, j]);
    }
  }
  return out;
}
/** Length along a closed outline from point `from` forward to point `to` (both on the outline). */
export function pathLength(pts, from, to) {
  const find = (q) => pts.findIndex((p) => d2(p, q) < 1e-6);
  const i = find(from), j = find(to);
  if (i < 0 || j < 0) throw new RangeError('point not on the outline');
  let s = 0;
  for (let k = i; k !== j; k = (k + 1) % pts.length) s += d2(pts[k], pts[(k + 1) % pts.length]);
  return s;
}

const NAMES = { bodice: ['Bodice back', 'Bodice front'], skirt: ['Skirt back', 'Skirt front', 'Waist band'] };

/**
 * Run every check. Returns [{ id, label, ok, detail, level }]: level 'error' for a broken piece (it cannot be cut),
 * 'warn' for lengths to true (walk the seam, even the dart legs) before cutting.
 */
export function checkPattern(c) {
  const out = [], add = (id, label, ok, detail = '', level = 'error') => out.push({ id, label, ok, detail, level });
  const skirt = c.garment === 'skirt';
  const pieces = pieceOutlines(c), names = NAMES[skirt ? 'skirt' : 'bodice'];
  pieces.forEach((pc, i) => {
    const n = names[i];
    const finite = pc.pts.length >= 3 && pc.pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
    add(`closed-${i}`, `${n}: closed outline`, finite);
    add(`area-${i}`, `${n}: has area`, finite && Math.abs(area(pc.pts)) > 1, `${Math.abs(area(pc.pts)).toFixed(1)} sq in`);
    const x = selfCrossings(pc.pts);
    add(`simple-${i}`, `${n}: outline does not cross itself`, x.length === 0, x.length ? `${x.length} crossing(s)` : '');
    if (c.seam && pc.sa.some((a) => a > 0)) {
      const y = selfCrossings(offsetOutline(pc));
      add(`seam-${i}`, `${n}: seam allowance does not cross itself`, y.length === 0, y.length ? `${y.length} crossing(s)` : '');
    }
  });
  for (const [k, d] of Object.entries(c.darts)) {
    if (!d?.apex || /_|0$/.test(k)) continue;
    const legs = (id, label, l, r, tip) => {
      const a = d2(l, tip), b = d2(r, tip);
      add(id, label, Math.abs(a - b) <= LEG_TOL, `${a.toFixed(3)}" / ${b.toFixed(3)}"`, 'warn');
    };
    // The bodice back dart's point is set off-centre by the class notes (from the cross chest), so only its part below the waist is checked.
    if (skirt || k !== 'back') legs(`dart-${k}`, `Dart ${k}: legs equal`, d.l, d.r, d.apex);
    if (d.lower) legs(`dart-${k}-below`, `Dart ${k} below the waist: legs equal`, d.lower.l, d.lower.r, d.lower.tip);
  }
  const p = c.pts;
  const [back, front] = pieces;
  const side = skirt
    ? [pathLength(back.pts, p.sideHem, p.BSSr), pathLength(front.pts, p.sideHemF, p.FSSr)]
    : [pathLength(back.pts, p.sideHip, p.BSS), pathLength(front.pts, p.FSS, p.sideHipF)];
  add('side-seam', 'Side seams: back and front match', Math.abs(side[0] - side[1]) <= TOL, `${side[0].toFixed(3)}" / ${side[1].toFixed(3)}"`, 'warn');
  if (skirt) {
    const b = c.band;
    const end = b.notches[b.notches.length - 1]; // the last notch: the waist measured from the overlap
    add('band', 'Waist band: covers the waist and its overlap', b.len >= end && b.w > 0, `${b.len.toFixed(3)}" (waist ends at ${end.toFixed(3)}")`);
  }
  return out;
}

/** Short summary for the app: the failed checks, errors first. */
export function geometryReport(c) {
  const failed = checkPattern(c).filter((x) => !x.ok).sort((a, b) => (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1));
  return { ok: !failed.some((x) => x.level === 'error'), failed };
}
