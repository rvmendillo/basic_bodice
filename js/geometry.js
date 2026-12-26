// Geometry checks for the drafted pattern pieces: each outline is closed with area, no edge crosses another, the
// seam allowance does not cross itself, dart legs are equal, and seams sewn together have matching lengths.
// Exact lengths and crossings of the lines and Bezier curves come from FreeSewing's core (vendor/freesewing).
import { pieceOutlines, offsetOutline } from './draw.js';
import { styleNames } from './dxf.js';
import { Point, Path } from '../vendor/freesewing/core.js';
import { Clipper, FillRule, JoinType, EndType } from '../vendor/clipper2/clipper.js';
import { GeometryFactory, Coordinate, IsValidOp } from '../vendor/jsts/jsts.js';

const gf = new GeometryFactory();
/** OGC validity (JTS): a closed ring with no self-intersection. Returns { valid, why, area }. */
export function ogcCheck(pts) {
  const ring = [...pts, pts[0]].map((q) => new Coordinate(q.x, q.y));
  const poly = gf.createPolygon(gf.createLinearRing(ring)), op = new IsValidOp(poly);
  const valid = op.isValid();
  return { valid, why: valid ? '' : String(op.getValidationError()), area: poly.getArea() };
}
const AREA_TOL = 0.01; // square inches
/**
 * Seam allowance checked with Clipper2: the cutting line must surround the piece (nothing of the piece outside it)
 * and must not reach past the piece grown by the allowance (mitred corners, limit 3 as in the app).
 */
export function seamCheck(pts, cut, seam) {
  const out = (a, b) => Math.abs(Clipper.areaD(Clipper.differenceD([a], [b], FillRule.NonZero, 6)[0] ?? []));
  const grown = Clipper.inflatePathsD([pts], seam, JoinType.Miter, EndType.Polygon, 3, 6)[0];
  return { covers: out(pts, cut) <= AREA_TOL, within: out(cut, grown) <= AREA_TOL };
}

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
/** A FreeSewing Path from this app's path data ([{ M }, { L }, { C: [c1, c2, end] }]). */
export function fsPath(d) {
  const pt = (q) => new Point(q.x, q.y), path = new Path();
  for (const seg of d) {
    if (seg.M) path.move(pt(seg.M));
    else if (seg.L) path.line(pt(seg.L));
    else path.curve(pt(seg.C[0]), pt(seg.C[1]), pt(seg.C[2]));
  }
  return path;
}
/** Exact length of path data (curves measured as curves, not as straight steps). */
export const exactLength = (...ds) => ds.reduce((s, d) => s + fsPath(d).length(), 0);
/** Pairs of edges [i, j] that cross: edges that do not share a corner must not meet at all. */
export function edgeCrossings(paths) {
  const fs = paths.map(fsPath), n = fs.length, out = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // neighbours across the closing corner
      if (fs[i].intersects(fs[j]).length) out.push([i, j]);
    }
  }
  return out;
}

/** A style's piece names, then the waist band a skirt style keeps from its block. */
export { styleNames }; // kept in dxf.js, so the DXF export (loaded at start) does not pull in the geometry kernels
const NAMES = { bodice: ['Bodice back', 'Bodice front'], skirt: ['Skirt back', 'Skirt front', 'Waist band'] };

/**
 * Run every check. Returns [{ id, label, ok, detail, level }]: level 'error' for a broken piece (it cannot be cut),
 * 'warn' for lengths to true (walk the seam, even the dart legs) before cutting.
 */
export function checkPattern(c) {
  const out = [], add = (id, label, ok, detail = '', level = 'error') => out.push({ id, label, ok, detail, level });
  const skirt = c.garment === 'skirt';
  const pieces = pieceOutlines(c), names = c.pieces ? styleNames(c) : NAMES[skirt ? 'skirt' : 'bodice'];
  pieces.forEach((pc, i) => {
    const n = names[i];
    const finite = pc.pts.length >= 3 && pc.pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
    add(`closed-${i}`, `${n}: closed outline`, finite);
    add(`area-${i}`, `${n}: has area`, finite && Math.abs(area(pc.pts)) > 1, `${Math.abs(area(pc.pts)).toFixed(1)} sq in`);
    const x = edgeCrossings(pc.paths);
    add(`simple-${i}`, `${n}: outline does not cross itself`, x.length === 0, x.length ? `${x.length} crossing(s)` : '');
    const ogc = ogcCheck(pc.pts);
    add(`ogc-${i}`, `${n}: valid shape (JTS, OGC rules)`, ogc.valid, ogc.why);
    add(`area-match-${i}`, `${n}: area agrees (JTS)`, Math.abs(ogc.area - Math.abs(area(pc.pts))) <= AREA_TOL, `${ogc.area.toFixed(2)} sq in`);
    if (c.seam && pc.sa.some((a) => a > 0)) {
      const widest = Math.max(...pc.sa); // a style's allowances differ by edge (from the notes); a block's are all c.seam
      const cut = offsetOutline(pc), y = selfCrossings(cut), sc = seamCheck(pc.pts, cut, widest);
      add(`seam-${i}`, `${n}: seam allowance does not cross itself`, y.length === 0, y.length ? `${y.length} crossing(s)` : '');
      add(`seam-covers-${i}`, `${n}: seam allowance surrounds the piece (Clipper2)`, sc.covers);
      add(`seam-within-${i}`, `${n}: seam allowance no wider than ${+widest.toFixed(3)}" (Clipper2)`, sc.within);
    }
  });
  if (c.pieces) { // a style: its pieces are checked above; the block's darts and side seams belong to the block
    if (skirt) {
      const b = c.band, end = b.notches[b.notches.length - 1];
      add('band', 'Waist band: covers the waist and its overlap', b.len >= end && b.w > 0, `${b.len.toFixed(3)}" (waist ends at ${end.toFixed(3)}")`);
    }
    return out;
  }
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
  const [back, front] = pieces;
  // Side seams by edge: bodice back edge 1 and front edge 5; skirt back edges 1-2 and front edges 2-3 (hem to waist).
  const side = skirt
    ? [exactLength(back.paths[1], back.paths[2]), exactLength(front.paths[2], front.paths[3])]
    : [exactLength(back.paths[1]), exactLength(front.paths[5])];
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

/** The pieces as the Full CAD check (js/cad.js) takes them: name, exact edge paths, the drawing's area and edge lengths. */
export function cadPieces(c) {
  const names = c.pieces ? styleNames(c) : NAMES[c.garment === 'skirt' ? 'skirt' : 'bodice'];
  return pieceOutlines(c).map((pc, i) => ({ name: names[i], paths: pc.paths, flatArea: Math.abs(area(pc.pts)), lengths: pc.paths.map((d) => exactLength(d)) }));
}
