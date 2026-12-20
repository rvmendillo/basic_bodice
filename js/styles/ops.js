// Pattern operations for the styles made from a block: the moves a pattern maker does on paper. Pieces are closed
// outlines, [{ x, y } …] in inches (y up), counter-clockwise or not. Pure: new arrays, the input is never changed.

export const P = (x, y) => ({ x, y });
const sub = (a, b) => P(a.x - b.x, a.y - b.y);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const near = (a, b, e = 1e-7) => dist(a, b) < e;

/** `q` turned by `ang` (radians, counter-clockwise) about `c`. */
export function rotate(q, c, ang) {
  const s = Math.sin(ang), k = Math.cos(ang), d = sub(q, c);
  return P(c.x + d.x * k - d.y * s, c.y + d.x * s + d.y * k);
}
/** The angle that turns `from` onto `to` about `c` (radians, counter-clockwise, -π..π). */
export function angleBetween(c, from, to) {
  const a = Math.atan2(from.y - c.y, from.x - c.x), b = Math.atan2(to.y - c.y, to.x - c.x);
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}
/** The angle that opens a gap of `width` at distance `len` from a hinge (radians). */
export const spreadAngle = (width, len) => 2 * Math.asin(Math.min(1, width / (2 * len)));
/** Signed area (positive: counter-clockwise). */
export function area(poly) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += a.x * b.y - b.x * a.y; }
  return s / 2;
}

/**
 * Clip a closed outline to the side of a cut where `keep(q)` holds; `cross(a, b)` gives where edge a-b meets the cut.
 * Sutherland–Hodgman: right for the cuts used here (a straight line, or a curve each edge meets once).
 */
export function clip(poly, keep, cross) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], ka = keep(a), kb = keep(b);
    if (ka) out.push(a);
    if (ka !== kb) out.push(cross(a, b));
  }
  return dedupe(out);
}
/** Consecutive repeated points removed (and the last if it repeats the first). */
export function dedupe(poly) {
  const out = [];
  for (const q of poly) if (!out.length || !near(out[out.length - 1], q)) out.push(q);
  while (out.length > 1 && near(out[0], out[out.length - 1])) out.pop();
  return out;
}
/** Where edge a-b meets the vertical x = X. */
export const atX = (X) => (a, b) => P(X, a.y + (b.y - a.y) * (X - a.x) / (b.x - a.x));
/** Where edge a-b meets the curve y = f(x) (bisection: the edge meets it once). */
export const atCurve = (f) => (a, b) => {
  let lo = 0, hi = 1;
  const g = (t) => { const q = P(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t); return q.y - f(q.x); };
  const s = Math.sign(g(0));
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (Math.sign(g(m)) === s) lo = m; else hi = m; }
  const t = (lo + hi) / 2;
  return P(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
};
/** The outline split at the vertical x = X: [left part, right part]. */
export const splitAtX = (poly, X) => [clip(poly, (q) => q.x <= X + 1e-9, atX(X)), clip(poly, (q) => q.x >= X - 1e-9, atX(X))];

/**
 * Slash from the hem up to `hinge` along the vertical through it, and turn the part on `side` ('left' | 'right') about
 * the hinge by `ang`. Points above the hinge on that side turn too (the waist beyond a dart). The hem edge crossing the
 * slash gains a point on each side, so the opening stays in the outline (the new paper under the slash).
 */
export function pivot(poly, hinge, side, ang) {
  const onSide = (q) => (side === 'right' ? q.x > hinge.x + 1e-9 : q.x < hinge.x - 1e-9);
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    out.push(onSide(a) ? rotate(a, hinge, ang) : a);
    const crosses = (a.x - hinge.x) * (b.x - hinge.x) < 0 && Math.min(a.y, b.y) < hinge.y;
    if (crosses) {
      const m = atX(hinge.x)(a, b);
      if (m.y < hinge.y - 1e-9) { // below the hinge: the slash opens here
        if (onSide(a)) out.push(rotate(m, hinge, ang), m); else out.push(m, rotate(m, hinge, ang));
      }
    }
  }
  return dedupe(out);
}

/**
 * Close a dart permanently: the dart is the V `[l, apex, r]` in the outline's waist; the part beyond the leg on `side`
 * turns about the apex until that leg lies on the other, so the waist closes and the hem opens below the apex.
 */
export function closeDart(poly, dart, side) {
  const leg = side === 'right' ? dart.r : dart.l, other = side === 'right' ? dart.l : dart.r;
  const ang = angleBetween(dart.apex, leg, other);
  const i = poly.findIndex((q) => near(q, dart.apex, 1e-6));
  const without = i < 0 ? poly : poly.filter((_, k) => k !== i);
  const turned = pivot(without, dart.apex, side, ang);
  return dedupe(turned.filter((q, k, arr) => !(near(q, other, 1e-6) && arr.some((z, j) => j !== k && near(z, other, 1e-6))))); // the closed legs meet: one point
}

/** Points of the outline lower than `y` (the hem), in order: their indexes. */
export const hemIndexes = (poly, y) => poly.map((q, i) => (q.y <= y + 1e-6 ? i : -1)).filter((i) => i >= 0);

/**
 * True the hem by curve: the run of hem points (indexes `idx`, in outline order) is replaced by a smooth curve through
 * them (Catmull–Rom, `n` points per span), meeting the side seams square, as the fashion form or radius method does.
 */
export function trueHem(poly, idx, n = 8) {
  if (idx.length < 3) return poly;
  const run = idx.map((i) => poly[i]), pts = [];
  const get = (k) => run[Math.max(0, Math.min(run.length - 1, k))];
  for (let k = 0; k < run.length - 1; k++) {
    const p0 = get(k - 1), p1 = get(k), p2 = get(k + 1), p3 = get(k + 2);
    for (let s = 0; s < n; s++) {
      const t = s / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      pts.push(P(f(p0.x, p1.x, p2.x, p3.x), f(p0.y, p1.y, p2.y, p3.y)));
    }
  }
  pts.push(run[run.length - 1]);
  const first = idx[0], last = idx[idx.length - 1];
  return dedupe([...poly.slice(0, first), ...pts, ...poly.slice(last + 1)]);
}

/** The outline moved by (dx, dy). */
export const shift = (poly, dx, dy) => poly.map((q) => P(q.x + dx, q.y + dy));
/** The outline mirrored about the vertical x = X (order reversed so it keeps its turning sense). */
export const mirrorX = (poly, X) => poly.map((q) => P(2 * X - q.x, q.y)).reverse();
/** Bounding box. */
export function bounds(polys) {
  const all = polys.flat();
  return { minX: Math.min(...all.map((q) => q.x)), maxX: Math.max(...all.map((q) => q.x)), minY: Math.min(...all.map((q) => q.y)), maxY: Math.max(...all.map((q) => q.y)) };
}
/** Length of an open polyline. */
export const polyLen = (pts) => pts.slice(1).reduce((s, q, i) => s + dist(pts[i], q), 0);
/** A quarter circle of `radius` about `c`, from angle a0 to a1 (radians), as `n` + 1 points. */
export const arc = (c, radius, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = a0 + (a1 - a0) * i / n; return P(c.x + radius * Math.cos(t), c.y + radius * Math.sin(t)); });

/**
 * The run of an outline from point `a` to point `b` (both in it) that is not the direct edge a-b: the piece's outline
 * on one side of a cut made between them.
 */
export function pathBetween(poly, a, b) {
  const n = poly.length, i = poly.findIndex((q) => near(q, a, 1e-6)), j = poly.findIndex((q) => near(q, b, 1e-6));
  if (i < 0 || j < 0) throw new Error('pathBetween: point not on the outline');
  if (i === j) throw new Error('pathBetween: the two points are the same');
  const fwd = [], back = [];
  for (let k = i; ; k = (k + 1) % n) { fwd.push(poly[k]); if (k === j) break; }
  for (let k = i; ; k = (k - 1 + n) % n) { back.push(poly[k]); if (k === j) break; }
  return fwd.length >= back.length ? fwd : back;
}
/** Catmull–Rom through `pts` (`n` points a span): a smooth curve through every point. */
export function smooth(pts, n = 8) {
  if (pts.length < 3) return pts.slice();
  const get = (k) => pts[Math.max(0, Math.min(pts.length - 1, k))], out = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const p0 = get(k - 1), p1 = get(k), p2 = get(k + 1), p3 = get(k + 2);
    for (let s = 0; s < n; s++) {
      const t = s / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push(P(f(p0.x, p1.x, p2.x, p3.x), f(p0.y, p1.y, p2.y, p3.y)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// ---- tagged outlines (bodice, blazer, sleeve and collar styles) ----
// A tagged point carries `k`, the kind of the edge that leaves it (its sewing allowance), so cuts and turns keep each
// edge's kind without classifying the edges again.
/** `q` tagged with edge kind `k`. */
export const tag = (q, k) => ({ x: q.x, y: q.y, k });
/** A tagged point turned about `c` (it keeps its kind). */
export const turnT = (q, c, ang) => tag(rotate(q, c, ang), q.k);
/** Repeated points removed; a removed point's edge kind passes to the point kept (the zero-length edge goes). */
export function dedupeT(poly) {
  const out = [];
  for (const q of poly) {
    const last = out[out.length - 1];
    if (last && near(last, q)) out[out.length - 1] = tag(last, q.k); else out.push(q);
  }
  while (out.length > 1 && near(out[0], out[out.length - 1])) out.pop();
  return out;
}
/** A tagged outline from runs [[points, kind] …], each run starting where the one before ends. */
export const runs = (list) => dedupeT(list.flatMap(([pts, k]) => pts.map((q) => tag(q, k))));
/** Plain points and edge kinds of a tagged outline. */
export const untag = (poly) => ({ pts: poly.map((q) => P(q.x, q.y)), kinds: poly.map((q) => q.k) });
/** Index of the outline point nearest to `q`. */
export const nearestIndex = (poly, q) => poly.reduce((b, z, i) => (dist(z, q) < dist(poly[b], q) ? i : b), 0);
/** The outline with `q` made a vertex (on its nearest edge; an existing vertex within 1e-6 is reused). */
export function withVertex(poly, q) {
  let best = 0, bd = Infinity, bt = 0;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], d = sub(b, a), L2 = d.x * d.x + d.y * d.y;
    const t = Math.max(0, Math.min(1, ((q.x - a.x) * d.x + (q.y - a.y) * d.y) / L2));
    const e = dist(q, P(a.x + d.x * t, a.y + d.y * t));
    if (e < bd) { bd = e; best = i; bt = t; }
  });
  if (bd > 1e-6) throw new Error('withVertex: the point is not on the outline');
  const a = poly[best], b = poly[(best + 1) % poly.length];
  if (near(a, q, 1e-6) || near(b, q, 1e-6) || bt <= 0 || bt >= 1) return poly;
  return [...poly.slice(0, best + 1), tag(q, a.k), ...poly.slice(best + 1)];
}
/**
 * The piece on one side of a seam: the outline from `a` to `b` (both on it) the way that passes `via`, then the seam
 * (points from `a` to `b`) back to `a`. The seam's edges take `kind`.
 */
export function sideOf(poly0, a, b, via, seam, kind = 'panel') {
  const poly = withVertex(withVertex(poly0, a), b), n = poly.length;
  const ia = nearestIndex(poly, a), ib = nearestIndex(poly, b), iv = nearestIndex(poly, via);
  const fwd = (iv - ia + n) % n <= (ib - ia + n) % n, run = [];
  for (let k = ia; ; k = (k + (fwd ? 1 : -1) + n) % n) {
    if (k === ib) { run.push(tag(poly[k], kind)); break; }
    run.push(fwd ? poly[k] : tag(poly[k], poly[(k - 1 + n) % n].k)); // walking back, a point leaves by the edge before it
  }
  return dedupeT([...run, ...seam.slice(1, -1).reverse().map((q) => tag(q, kind))]);
}
/** Where lines a-b and c-d meet (null if parallel). */
export function meet(a, b, c, d) {
  const r = sub(b, a), s = sub(d, c), den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den;
  return P(a.x + r.x * t, a.y + r.y * t);
}
/** Where segment a-b first crosses the open polyline `pts` (null if it does not). */
export function crossPolyline(a, b, pts) {
  for (let i = 1; i < pts.length; i++) {
    const c = pts[i - 1], d = pts[i], r = sub(b, a), s = sub(d, c), den = r.x * s.y - r.y * s.x;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den, u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return P(a.x + r.x * t, a.y + r.y * t);
  }
  return null;
}
/** The point `len` along the open polyline `pts` (its end if it is shorter). */
export function pointAlong(pts, len) {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = dist(pts[i - 1], pts[i]);
    if (acc + l >= len) { const t = (len - acc) / l; return P(pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t); }
    acc += l;
  }
  return pts[pts.length - 1];
}
/** `len` from `a` toward `b`. */
export const toward = (a, b, len) => { const d = dist(a, b); return P(a.x + (b.x - a.x) * len / d, a.y + (b.y - a.y) * len / d); };
/** Midpoint. */
export const midP = (a, b) => P((a.x + b.x) / 2, (a.y + b.y) / 2);
/** The mark `off` from the middle of a-b, square to it, on the side where `side(q)` holds. */
export function squareOff(a, b, off, side) {
  const m = midP(a, b), d = dist(a, b), n = P(-(b.y - a.y) / d, (b.x - a.x) / d), q = P(m.x + n.x * off, m.y + n.y * off);
  return side(q) ? q : P(m.x - n.x * off, m.y - n.y * off);
}
