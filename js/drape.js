// Drape the drafted pattern on the body, as CLO3D and Style3D do, in small: each piece is meshed from its outline (darts
// cut out), mirrored where the pattern is cut twice or on the fold, wrapped around the body, sewn (side seams, shoulders,
// centre back, darts) and settled with position-based dynamics: stretch and bend in the cloth, gravity, and the body
// pushing the cloth out. Pure: runs in a worker (js/drapeworker.js) and in Node for the tests.
import { pieceOutlines } from './draw.js';
import { normals } from './avatar.js';

const M = 0.0254; // metres per inch
export const SPACING = 1.1; // mesh spacing on the pattern, inches (finer looks the same and takes longer on a phone)

// ---------- 2D: outlines, sampling, meshing ----------
const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
/** The outline points of edges `run` (consecutive edge indices), end point included. */
function runPolyline({ pts, starts }, run) {
  const i0 = starts[run[0]], next = run.at(-1) + 1, i1 = next < starts.length ? starts[next] : pts.length;
  const out = [];
  for (let i = i0; i <= i1; i++) out.push(pts[i % pts.length]);
  return out;
}
/** n + 1 points along a polyline, equally spaced by length. */
export function resample(poly, n) {
  const L = [0];
  for (let i = 1; i < poly.length; i++) L.push(L[i - 1] + dist(poly[i - 1], poly[i]));
  const total = L.at(-1), out = [];
  let j = 1;
  for (let k = 0; k <= n; k++) {
    const s = (total * k) / n;
    while (j < poly.length - 1 && L[j] < s) j++;
    const a = poly[j - 1], b = poly[j], t = (s - L[j - 1]) / ((L[j] - L[j - 1]) || 1);
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return out;
}
export const polyLength = (poly) => poly.slice(1).reduce((s, q, i) => s + dist(poly[i], q), 0);
/** Ray casting: is q inside the closed polygon? */
export function inside(poly, q) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > q.y) !== (b.y > q.y) && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}
function segDist(q, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy);
}
/** Delaunay triangulation (Bowyer-Watson): triangles as index triples. */
export function delaunay(P) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of P) { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); }
  const d = Math.max(maxX - minX, maxY - minY) * 20, mx = (minX + maxX) / 2, my = (minY + maxY) / 2;
  const pts = [...P, { x: mx - d, y: my - d }, { x: mx + d, y: my - d }, { x: mx, y: my + d }];
  const n = P.length;
  const circ = (a, b, c) => {
    const A = pts[a], B = pts[b], C = pts[c], D = 2 * (A.x * (B.y - C.y) + B.x * (C.y - A.y) + C.x * (A.y - B.y));
    const a2 = A.x * A.x + A.y * A.y, b2 = B.x * B.x + B.y * B.y, c2 = C.x * C.x + C.y * C.y;
    const x = (a2 * (B.y - C.y) + b2 * (C.y - A.y) + c2 * (A.y - B.y)) / D, y = (a2 * (C.x - B.x) + b2 * (A.x - C.x) + c2 * (B.x - A.x)) / D;
    return { x, y, r2: (A.x - x) ** 2 + (A.y - y) ** 2 };
  };
  let tris = [[n, n + 1, n + 2, circ(n, n + 1, n + 2)]];
  for (let i = 0; i < n; i++) {
    const p = pts[i], bad = [], keep = [];
    for (const t of tris) ((p.x - t[3].x) ** 2 + (p.y - t[3].y) ** 2 < t[3].r2 ? bad : keep).push(t);
    const edges = new Map();
    for (const t of bad) for (const [a, b] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) {
      const k = a < b ? `${a},${b}` : `${b},${a}`;
      edges.set(k, edges.has(k) ? null : [a, b]);
    }
    for (const e of edges.values()) if (e) keep.push([e[0], e[1], i, circ(e[0], e[1], i)]);
    tris = keep;
  }
  return tris.filter((t) => t[0] < n && t[1] < n && t[2] < n).map((t) => [t[0], t[1], t[2]]);
}

/**
 * Mesh one piece. `runs`: groups of consecutive outline edges with their sample counts (paired seams get the same count);
 * `holes`: dart diamonds or triangles inside the piece, each { poly, legs: [[from, to], …] } sampled with equal counts.
 * Returns { uv (inches), tris, run: [vertex ids per run, in order], legs: [vertex ids per leg] }.
 */
export function meshPiece(outline, runs, holes = [], h = SPACING) {
  const uv = [], run = [], boundary = [];
  for (const { edges, n } of runs) {
    const pts = resample(runPolyline(outline, edges), n), ids = [];
    for (let k = 0; k < pts.length; k++) {
      if (k === pts.length - 1) { ids.push(-1); continue; } // the next run's first point (fixed below)
      ids.push(uv.length); uv.push(pts[k]); boundary.push(pts[k]);
    }
    run.push(ids);
  }
  run.forEach((ids, i) => { ids[ids.length - 1] = run[(i + 1) % run.length][0]; });
  const legs = [];
  for (const hole of holes) {
    for (const [a, b, n] of hole.legs) {
      const pts = resample([a, b], n), ids = [];
      for (const q of pts) {
        let at = uv.findIndex((u) => dist(u, q) < 1e-6);
        if (at < 0) { at = uv.length; uv.push(q); }
        ids.push(at);
      }
      legs.push(ids);
    }
  }
  const segs = [...boundary.map((q, i) => [q, boundary[(i + 1) % boundary.length]]), ...holes.flatMap((o) => o.poly.map((q, i) => [q, o.poly[(i + 1) % o.poly.length]]))];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const q of boundary) { minX = Math.min(minX, q.x); minY = Math.min(minY, q.y); maxX = Math.max(maxX, q.x); maxY = Math.max(maxY, q.y); }
  const rowH = h * Math.sqrt(3) / 2;
  for (let y = minY + rowH / 2, r = 0; y < maxY; y += rowH, r++) {
    for (let x = minX + (r % 2 ? h / 2 : 0); x < maxX; x += h) {
      const q = { x, y };
      if (inside(boundary, q) && !holes.some((o) => inside(o.poly, q)) && segs.every(([a, b]) => segDist(q, a, b) > 0.45 * h)) uv.push(q);
    }
  }
  const tris = delaunay(uv).filter((t) => {
    const [a, b, c] = t.map((i) => uv[i]), g = { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3 };
    return inside(boundary, g) && !holes.some((o) => inside(o.poly, g)) && Math.max(dist(a, b), dist(b, c), dist(c, a)) < 2.6 * h;
  });
  return { uv, tris, run, legs };
}

// ---------- the garments: pieces, seams, placement ----------
const count = (len, h) => Math.max(2, Math.ceil(len / h));
/** Darts of a draft as holes (diamond with a lower part, else a triangle), the legs sewn to each other. */
function dartHoles(c, keys, h) {
  const out = [];
  for (const k of keys) {
    const d = c.darts[k];
    if (!d) continue;
    const top = d.apex, n = count(Math.max(dist(d.l, top), dist(d.r, top)), h), legs = [[d.l, top, n], [d.r, top, n]];
    const poly = [d.l, top, d.r];
    if (d.lower) { const m = count(Math.max(dist(d.l, d.lower.tip), dist(d.r, d.lower.tip)), h); legs.push([d.l, d.lower.tip, m], [d.r, d.lower.tip, m]); poly.push(d.lower.tip); }
    out.push({ poly, legs });
  }
  return out;
}
/** Run counts so that each pair of sewn runs has the same number of points. */
function counts(pieces, pairs, h) {
  const len = (p, r) => polyLength(runPolyline(pieces[p].outline, pieces[p].runs[r]));
  const n = pieces.map((p, i) => p.runs.map((_, r) => count(len(i, r), h)));
  for (const [[pa, ra], [pb, rb]] of pairs) { const m = Math.max(n[pa][ra], n[pb][rb]); n[pa][ra] = n[pb][rb] = m; }
  return n;
}

/**
 * The garment as half pieces in pattern inches, which runs are sewn together, and where each piece goes on the body:
 * { pieces: [{ name, outline, runs, holes, centre: x of the centre line, side: 'back' | 'front' | 'band' }],
 *   seams: [[[piece, run], [piece, run], reversed]] }
 * Back pieces are cut twice and the front on the fold, so each half is also placed mirrored (see drape()).
 */
export function garmentOf(c, h = SPACING) {
  const [back, front, band] = pieceOutlines(c);
  if (c.garment === 'skirt') {
    const pieces = [
      { name: 'Skirt back', outline: back, runs: [[0], [1, 2], [3], [4]], centre: c.pts.CBHemN.x, side: 'back', holes: dartHoles(c, ['back'], h) },
      { name: 'Skirt front', outline: front, runs: [[0], [1], [2, 3], [4]], centre: c.pts.CFW.x, side: 'front', holes: dartHoles(c, ['front1', 'front2'], h) },
      { name: 'Waist band', outline: band, runs: [[0], [1], [2], [3]], centre: c.pts.bandTL.x, side: 'band', holes: [] },
    ];
    return { pieces, seams: [[[0, 1], [1, 2], false]], band: true }; // side seams, hem to hip to waist on both; waist to band below
  }
  const pieces = [
    { name: 'Bodice back', outline: back, runs: [[0], [1, 2], [3], [4], [5], [6, 7]], centre: c.pts.CBH.x, side: 'back', holes: dartHoles(c, ['back'], h) },
    { name: 'Bodice front', outline: front, runs: [[0], [1], [2], [3], [4, 5], [6]], centre: c.pts.CFH.x, side: 'front', holes: dartHoles(c, ['front1', 'front2'], h) },
  ];
  // side seams (back: hip to underarm; front: underarm to hip) and shoulders (back: shoulder to neck; front: neck to shoulder)
  return { pieces, seams: [[[0, 1], [1, 4], true], [[0, 3], [1, 2], true]] };
}

/** The torso's centre line (front to back), from the body's vertices near the middle, arms left out. */
export function torsoCentre(pos, arm) {
  let cy = 0, k = 0;
  for (let i = 0; i < pos.length; i += 3) if (!arm[i / 3] && Math.abs(pos[i]) < 0.12) { cy += pos[i + 1]; k++; }
  return cy / (k || 1);
}

/**
 * The body as a signed distance field (metres; negative inside) on a voxel grid: inside found by ray parity along x
 * through the triangles, distances by a chamfer transform. Returns { sdf(x, y, z), grad(x, y, z) }.
 */
export function bodyField(pos, idx, cell = 0.012) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    x0 = Math.min(x0, pos[i]); y0 = Math.min(y0, pos[i + 1]); z0 = Math.min(z0, pos[i + 2]);
    x1 = Math.max(x1, pos[i]); y1 = Math.max(y1, pos[i + 1]); z1 = Math.max(z1, pos[i + 2]);
  }
  const pad = 0.1; x0 -= pad; y0 -= pad; z0 -= pad;
  const NX = Math.ceil((x1 + pad - x0) / cell), NY = Math.ceil((y1 + pad - y0) / cell), NZ = Math.ceil((z1 + pad - z0) / cell);
  const at = (i, j, k) => (k * NY + j) * NX + i;
  // triangles by the rows (y, z) they cross
  const rows = new Map();
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ja = Math.floor((Math.min(pos[a + 1], pos[b + 1], pos[c + 1]) - y0) / cell), jb = Math.floor((Math.max(pos[a + 1], pos[b + 1], pos[c + 1]) - y0) / cell);
    const ka = Math.floor((Math.min(pos[a + 2], pos[b + 2], pos[c + 2]) - z0) / cell), kb = Math.floor((Math.max(pos[a + 2], pos[b + 2], pos[c + 2]) - z0) / cell);
    for (let k = ka; k <= kb; k++) for (let j = ja; j <= jb; j++) { const key = k * NY + j; if (!rows.has(key)) rows.set(key, []); rows.get(key).push(t); }
  }
  const inside = new Uint8Array(NX * NY * NZ);
  for (const [key, list] of rows) {
    const k = Math.floor(key / NY), j = key % NY, y = y0 + (j + 0.5) * cell, z = z0 + (k + 0.5) * cell, hits = [];
    for (const t of list) { // where the ray (y, z) along x crosses the triangle, by barycentric coordinates in the y-z plane
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ay = pos[a + 1], az = pos[a + 2], by = pos[b + 1], bz = pos[b + 2], cy = pos[c + 1], cz = pos[c + 2];
      const d = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
      if (Math.abs(d) < 1e-12) continue;
      const u = ((y - ay) * (cz - az) - (z - az) * (cy - ay)) / d, v = ((by - ay) * (z - az) - (bz - az) * (y - ay)) / d;
      if (u < 0 || v < 0 || u + v > 1) continue;
      hits.push(pos[a] + u * (pos[b] - pos[a]) + v * (pos[c] - pos[a]));
    }
    hits.sort((p, q) => p - q);
    for (let h = 0; h + 1 < hits.length; h += 2) {
      for (let i = Math.max(0, Math.ceil((hits[h] - x0) / cell - 0.5)); i < NX && x0 + (i + 0.5) * cell <= hits[h + 1]; i++) inside[at(i, j, k)] = 1;
    }
  }
  // chamfer distance (3-4-5) to the nearest voxel of the other kind, two passes
  const D = new Float32Array(NX * NY * NZ), ROW = NX, LAYER = NX * NY;
  for (let k = 0, v = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++, v++) {
    const own = inside[v], edge = (i + 1 < NX && inside[v + 1] !== own) || (i > 0 && inside[v - 1] !== own) || (j + 1 < NY && inside[v + ROW] !== own) || (j > 0 && inside[v - ROW] !== own)
      || (k + 1 < NZ && inside[v + LAYER] !== own) || (k > 0 && inside[v - LAYER] !== own);
    D[v] = edge ? 1.5 : 1e9;
  }
  const N = [];
  for (let dk = -1; dk <= 1; dk++) for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const n = Math.abs(di) + Math.abs(dj) + Math.abs(dk);
    if (n) N.push([di, dj, dk, [0, 3, 4, 5][n]]);
  }
  const fwd = N.filter(([di, dj, dk]) => dk < 0 || (dk === 0 && (dj < 0 || (dj === 0 && di < 0))));
  const bwd = N.filter((n) => !fwd.includes(n));
  /** One pass over the grid, `dir` 1 or -1: each voxel takes the shortest way through the neighbours already passed. A voxel on the grid's rim has fewer. */
  const pass = (list, dir) => {
    const off = Int32Array.from(list, ([di, dj, dk]) => dk * LAYER + dj * ROW + di), way = Float64Array.from(list, (x) => x[3]), L = list.length;
    let v = dir > 0 ? 0 : D.length - 1;
    for (let c = 0; c < NZ; c++) for (let b = 0; b < NY; b++) for (let a = 0; a < NX; a++, v += dir) {
      const rim = a === 0 || b === 0 || c === 0 || a === NX - 1 || b === NY - 1 || c === NZ - 1; // the same rim from either end
      let d = D[v];
      for (let s = 0; s < L; s++) {
        if (rim) {
          const i = (dir > 0 ? a : NX - 1 - a) + list[s][0], j = (dir > 0 ? b : NY - 1 - b) + list[s][1], k = (dir > 0 ? c : NZ - 1 - c) + list[s][2];
          if (i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ) continue;
        }
        const e = D[v + off[s]] + way[s];
        if (e < d) d = e;
      }
      D[v] = d;
    }
  };
  pass(fwd, 1); pass(bwd, -1);
  for (let v = 0; v < D.length; v++) D[v] = ((inside[v] ? -1 : 1) * D[v] * cell) / 3 - (inside[v] ? 0 : cell / 2) + (inside[v] ? cell / 2 : 0);
  const sdf = (x, y, z) => { // trilinear
    const fx = (x - x0) / cell - 0.5, fy = (y - y0) / cell - 0.5, fz = (z - z0) / cell - 0.5;
    const i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz);
    if (i < 0 || j < 0 || k < 0 || i >= NX - 1 || j >= NY - 1 || k >= NZ - 1) return 1;
    const u = fx - i, v = fy - j, w = fz - k, o = at(i, j, k), p = o + ROW, q = o + LAYER, r = q + ROW;
    return (((D[o] * (1 - u) + D[o + 1] * u) * (1 - v) + (D[p] * (1 - u) + D[p + 1] * u) * v) * (1 - w)
      + ((D[q] * (1 - u) + D[q + 1] * u) * (1 - v) + (D[r] * (1 - u) + D[r + 1] * u) * v) * w);
  };
  const e = cell / 2;
  const grad = (x, y, z) => {
    const gx = sdf(x + e, y, z) - sdf(x - e, y, z), gy = sdf(x, y + e, z) - sdf(x, y - e, z), gz = sdf(x, y, z + e) - sdf(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1;
    return [gx / l, gy / l, gz / l];
  };
  return { sdf, grad };
}

/**
 * Drape draft `c` on a body ({ positions, indices, arm, landmarks }, already shaped). `waistZ`: the body's waist height.
 * Returns { positions, normals, indices, seams: Float32Array of line segments, pieces: [{ name, start, count }], stats }.
 */
export function drape(c, body, { waistZ = body.landmarks.waist, steps = 220, iterations = 8, h = SPACING, gravity = 1 } = {}) {
  const g = garmentOf(c, h);
  const pairs = g.seams.map(([a, b]) => [a, b]);
  if (c.garment !== 'skirt') pairs.push([[0, 5], [0, 5]]);
  const n = counts(g.pieces, pairs, h);
  const meshes = g.pieces.map((p, i) => meshPiece(p.outline, p.runs.map((edges, r) => ({ edges, n: n[i][r] })), p.holes, h));

  const pos = body.positions, cy = torsoCentre(pos, body.arm), RX = 0.19, RY = 0.16, LIFT = c.garment === 'skirt' ? 0.02 : 0.07; // starts a little high: it settles onto the shoulders or the waist
  const P = [], tris = [], pieces = [], start = [];
  // Each half piece twice: as drafted and mirrored (cut 2, or the other half of the fold). The band once, around the waist.
  g.pieces.forEach((p, i) => {
    const m = meshes[i], copies = p.side === 'band' ? [1] : [1, -1];
    start[i] = [];
    for (const mirror of copies) {
      const s0 = P.length / 3;
      start[i].push(s0);
      for (const q of m.uv) { // arranged on an ellipse around the torso, clear of it and of the arms, as CLO's arrangement points do
        const z = waistZ + LIFT + (p.side === 'band' ? (q.y - c.pts.bandBL.y) * 0.5 : q.y) * M; // the band: folded to half its width
        const s = (p.side === 'front' ? p.centre - q.x : q.x - p.centre) * M;
        const theta = p.side === 'band' ? s / ((RX + RY) / 2) - Math.PI / 2
          : p.side === 'back' ? Math.PI / 2 - mirror * (s / ((RX + RY) / 2)) : -Math.PI / 2 + mirror * (s / ((RX + RY) / 2));
        P.push(RX * Math.cos(theta), cy + RY * Math.sin(theta), z);
      }
      for (const t of m.tris) tris.push(...(mirror > 0 ? t : [t[0], t[2], t[1]]).map((v) => v + s0));
      pieces.push({ name: mirror > 0 ? p.name : `${p.name} (other half)`, start: s0, count: m.uv.length });
    }
  });
  const X = new Float64Array(P), prev = new Float64Array(P);
  // stretch and bend constraints from the pattern's own lengths; tethers
  const edgeSet = new Map(), cons = [], tethers = [];
  g.pieces.forEach((p, i) => start[i].forEach((s0) => clothOf(meshes[i], s0, p.side === 'band' ? 0.5 : 1, cons, edgeSet)));
  g.pieces.forEach((p, i) => start[i].forEach((s0) => tethersOf(meshes[i].uv, s0, p.side === 'band' ? 0.5 : 1, h, tethers)));
  // seams: run against run, point for point; darts: leg against leg; the fold and the centre back: each half against its mirror
  const sewn = [], drawn = [], strips = [];
  const sew = (A, B, { line = true } = {}) => {
    for (let k = 0; k < A.length; k++) {
      if (A[k] !== B[k]) { sewn.push([A[k], B[k]]); if (line) drawn.push([A[k], B[k]]); }
      if (k && A[k] !== B[k] && A[k - 1] !== B[k - 1]) strips.push(A[k - 1], A[k], B[k], A[k - 1], B[k], B[k - 1]); // closes the seam on screen
    }
  };
  const ids = (piece, copy, list) => list.map((v) => v + start[piece][copy]);
  for (const [[pa, ra], [pb, rb], rev] of g.seams) {
    for (const copy of [0, 1]) {
      const B = ids(pb, copy, meshes[pb].run[rb]);
      sew(ids(pa, copy, meshes[pa].run[ra]), rev ? [...B].reverse() : B);
    }
  }
  g.pieces.forEach((p, i) => {
    for (const copy of start[i].keys()) for (let l = 0; l < meshes[i].legs.length; l += 2) sew(ids(i, copy, meshes[i].legs[l]), ids(i, copy, meshes[i].legs[l + 1]));
    if (p.side === 'band') sew(ids(i, 0, meshes[i].run[1]), ids(i, 0, [...meshes[i].run[3]].reverse())); // the band's ends meet
    else { const r = p.side === 'front' ? 0 : c.garment === 'skirt' ? 3 : 5; sew(ids(i, 0, meshes[i].run[r]), ids(i, 1, meshes[i].run[r]), { line: p.side !== 'front' }); } // the front fold is not a seam
  });
  // the skirt's waist (back half, front half, front other half, back other half: once around) sewn to the band's lower edge
  if (g.band) {
    const bi = g.pieces.findIndex((p) => p.side === 'band'), lower = ids(bi, 0, [...meshes[bi].run[2]].reverse()); // left to right
    const ring = [[1, 0, true], [0, 0, false], [0, 1, true], [1, 1, false]]; // [piece, copy, reversed]: CF -> side -> CB -> side -> CF
    const waist = [];
    for (const [pi, copy, rev] of ring) {
      const run = ids(pi, copy, meshes[pi].run[pi === 0 ? 2 : 3]), list = rev ? [...run].reverse() : run;
      waist.push(...(waist.length ? list.slice(1) : list));
    }
    // by length along each: the band point nearest each waist point's fraction of the way round
    const len = (list) => { const L = [0]; for (let k = 1; k < list.length; k++) L.push(L[k - 1] + Math.hypot(...[0, 1, 2].map((j) => P[list[k] * 3 + j] - P[list[k - 1] * 3 + j]))); return L; };
    const ang = (v) => Math.atan2(P[v * 3 + 1], P[v * 3]);
    if (Math.sign(ang(waist[3]) - ang(waist[0])) !== Math.sign(ang(lower[3]) - ang(lower[0]))) lower.reverse(); // both go round the same way
    const Lw = len(waist), Lb = len(lower), bandSewn = [];
    waist.forEach((v, k) => {
      const t = Lw[k] / Lw.at(-1) * Lb.at(-1);
      let j = 0; while (j < Lb.length - 1 && Math.abs(Lb[j + 1] - t) < Math.abs(Lb[j] - t)) j++;
      sewn.push([v, lower[j]]); drawn.push([v, lower[j]]);
      if (k) strips.push(waist[k - 1], v, lower[j], waist[k - 1], lower[j], bandSewn.at(-1));
      bandSewn.push(lower[j]);
    });
  }
  const field = bodyField(pos, body.indices);
  // The waist band is tacked at the body's waist (as a pin in CLO), so the skirt's weight cannot drag it over the hips.
  const held = [];
  g.pieces.forEach((p, i) => {
    if (p.side !== 'band') return;
    for (let v = start[i][0]; v < start[i][0] + meshes[i].uv.length; v++) held.push([v, P[v * 3 + 2] - LIFT]);
  });
  settle(X, prev, { cons, tethers, sewn, field, held, steps, iterations, gravity });
  return finish(X, tris, strips, drawn, sewn, field, pieces);
}

/** Stretch and bend constraints of one placed piece (vertex ids from `s0`), from the pattern's own lengths. */
export function clothOf({ uv, tris }, s0, sy, cons, edgeSet) {
  const addEdge = (a, b, L, k) => { const key = a < b ? `${a},${b}` : `${b},${a}`; if (!edgeSet.has(key)) { edgeSet.set(key, 1); cons.push([a, b, L, k]); } };
  const L = (a, b) => Math.hypot(uv[a].x - uv[b].x, (uv[a].y - uv[b].y) * sy) * M;
  const opposite = new Map();
  for (const t of tris) {
    for (let e = 0; e < 3; e++) {
      const a = t[e], b = t[(e + 1) % 3], o = t[(e + 2) % 3];
      addEdge(a + s0, b + s0, L(a, b), 1);
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (opposite.has(key)) { const o2 = opposite.get(key); cons.push([o + s0, o2 + s0, L(o, o2), 0.15]); } else opposite.set(key, o);
    }
  }
}
/** Tethers: maximum lengths to vertices a few cells away, so the cloth cannot stretch (stiffness reaches across the piece at once). */
export function tethersOf(uv, s0, sy, h, tethers) {
  for (let a = 0; a < uv.length; a++) {
    for (let b = a + 1; b < uv.length; b += 17) {
      const L = Math.hypot(uv[a].x - uv[b].x, (uv[a].y - uv[b].y) * sy);
      if (L > 3 * h && L < 9 * h) tethers.push([a + s0, b + s0, L * M]);
    }
  }
}

/** Pairs of vertices ([a, b, length, stiffness]) as flat lists, for loops that run two million times: where each one's numbers begin in the positions, the length, the stiffness. */
function flat(pairs) {
  const n = pairs.length;
  return { n, a: Int32Array.from(pairs, (p) => p[0] * 3), b: Int32Array.from(pairs, (p) => p[1] * 3), len: Float64Array.from(pairs, (p) => p[2] ?? 0), k: Float64Array.from(pairs, (p) => p[3] ?? 0) };
}

/**
 * Settle the cloth `X` (previous positions `prev`) with position-based dynamics: sewing first (no gravity), then the
 * garment hangs. `held`: [vertex, lowest z] (tacked); `pins`: [vertex, x, y, z] (pinned where a seam meets the body);
 * `tacks`: vertices that, once sewn, are lowered onto the body and stay there (a jacket's shoulder seams, as pins in CLO);
 * `anchors`: [vertex, pinned vertex, length]: never further from the pin than that (long-range attachments).
 */
export function settle(X, prev, { cons, tethers, sewn, field, held = [], pins = [], tacks = [], anchors = [], steps, iterations, gravity }) {
  const V = X.length / 3, GAP = 0.006, dt = 1 / 60, G = -9.81 * dt * dt * gravity;
  const { a: CA, b: CB, len: CL, k: CK, n: CN } = flat(cons), { a: TA, b: TB, len: TL, n: TN } = flat(tethers), { a: SA, b: SB, n: SN } = flat(sewn);
  // plain square roots: Math.hypot takes ten times as long, and differs in its last digit from one browser to the next
  const tether = (ax, bx, L) => {
    const dx = X[bx] - X[ax], dy = X[bx + 1] - X[ax + 1], dz = X[bx + 2] - X[ax + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d <= L * 1.02) return;
    const f = ((d - L * 1.02) / d) * 0.5;
    X[ax] += dx * f; X[ax + 1] += dy * f; X[ax + 2] += dz * f; X[bx] -= dx * f; X[bx + 1] -= dy * f; X[bx + 2] -= dz * f;
  };
  const solve = (ax, bx, L, k) => {
    const dx = X[bx] - X[ax], dy = X[bx + 1] - X[ax + 1], dz = X[bx + 2] - X[ax + 2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9, f = ((d - L) / d) * 0.5 * k;
    X[ax] += dx * f; X[ax + 1] += dy * f; X[ax + 2] += dz * f; X[bx] -= dx * f; X[bx + 1] -= dy * f; X[bx + 2] -= dz * f;
  };
  const collide = (friction, edges) => { // the body pushes the cloth out of itself; cloth touching it does not slide
    for (let v = 0; v < V * 3; v += 3) {
      const d = field.sdf(X[v], X[v + 1], X[v + 2]);
      if (d >= GAP) continue;
      const [nx, ny, nz] = field.grad(X[v], X[v + 1], X[v + 2]), push = GAP - d;
      X[v] += nx * push; X[v + 1] += ny * push; X[v + 2] += nz * push;
      if (friction) for (let k = 0; k < 3; k++) prev[v + k] += (X[v + k] - prev[v + k]) * 0.8;
    }
    if (!edges) return;
    for (let c = 0; c < CN; c++) { // an edge whose middle is inside: both ends pushed out (no edge across the neck or a shoulder)
      if (CK[c] < 1) continue;
      const ax = CA[c], bx = CB[c], mx = (X[ax] + X[bx]) / 2, my = (X[ax + 1] + X[bx + 1]) / 2, mz = (X[ax + 2] + X[bx + 2]) / 2;
      const d = field.sdf(mx, my, mz);
      if (d >= GAP) continue;
      const [nx, ny, nz] = field.grad(mx, my, mz), push = GAP - d;
      X[ax] += nx * push; X[ax + 1] += ny * push; X[ax + 2] += nz * push; X[bx] += nx * push; X[bx + 1] += ny * push; X[bx + 2] += nz * push;
    }
  };
  const pin = () => { for (const [v, x, y, z] of pins) { X[v * 3] = prev[v * 3] = x; X[v * 3 + 1] = prev[v * 3 + 1] = y; X[v * 3 + 2] = prev[v * 3 + 2] = z; } };
  pin();
  const SEW = Math.round(steps * 0.4); // sewing first (no gravity), then the garment hangs and settles
  for (let step = 0; step < steps; step++) {
    if (step === SEW) for (const v of tacks) { // lowered onto the body (sphere tracing down), then held there
      const top = X[v * 3 + 2]; // at most 5 cm down: a shoulder wider than the body's stays where it was sewn
      for (let k = 0, d = field.sdf(X[v * 3], X[v * 3 + 1], X[v * 3 + 2]); k < 30 && d > GAP * 2; k++, d = field.sdf(X[v * 3], X[v * 3 + 1], X[v * 3 + 2])) X[v * 3 + 2] = Math.max(top - 0.05, X[v * 3 + 2] - (d - GAP));
      pins.push([v, X[v * 3], X[v * 3 + 1], X[v * 3 + 2]]);
    }
    const g = step < SEW ? 0 : G * Math.min(1, (step - SEW + 1) / 40);
    for (let v = 0; v < V * 3; v += 3) { // verlet: inertia (damped) and gravity
      for (let k = 0; k < 3; k++) { const x = X[v + k]; X[v + k] += (x - prev[v + k]) * 0.95 + (k === 2 ? g : 0); prev[v + k] = x; }
    }
    const pull = step < SEW ? Math.min(1, (step + 1) / (SEW * 0.7)) * 0.5 : 1; // seams close gradually, then hold like stitches
    for (let it = 0; it < iterations; it++) {
      for (let s = 0; s < SN; s++) solve(SA[s], SB[s], 0, pull);
      for (let c = 0; c < CN; c++) solve(CA[c], CB[c], CL[c], CK[c]);
      collide(it === iterations - 1, it >= iterations - 2);
    }
    for (let c = 0; c < TN; c++) tether(TA[c], TB[c], TL[c]);
    if (step >= SEW) for (let s = 0; s < SN; s++) solve(SA[s], SB[s], 0, 1); // stitches hold: sewn points meet
    collide(true, true);
    for (const [v, z] of held) if (X[v * 3 + 2] < z) { X[v * 3 + 2] = z; prev[v * 3 + 2] = z; } // tacked: the band does not drop below the waist
    pin();
    for (const [v, a, L] of anchors) {
      const dx = X[v * 3] - X[a * 3], dy = X[v * 3 + 1] - X[a * 3 + 1], dz = X[v * 3 + 2] - X[a * 3 + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > L) { const f = L / d; X[v * 3] = X[a * 3] + dx * f; X[v * 3 + 1] = X[a * 3 + 1] + dy * f; X[v * 3 + 2] = X[a * 3 + 2] + dz * f; }
    }
  }
  return collide;
}

/** The draped garment for the view: positions, normals, triangles (seam strips both ways round), seam lines, stats. */
export function finish(X, tris, strips, drawn, sewn, field, pieces) {
  const V = X.length / 3;
  const out = Float32Array.from(X), idx = Uint32Array.from([...tris, ...strips, ...strips.map((_, k) => strips[k - (k % 3) + 2 - (k % 3)])]); // strips both ways round
  const seams = new Float32Array(drawn.length * 6);
  drawn.forEach(([a, b], k) => { for (let j = 0; j < 3; j++) { seams[k * 6 + j] = out[a * 3 + j]; seams[k * 6 + 3 + j] = out[b * 3 + j]; } });
  let gap = 0;
  for (const [a, b] of sewn) gap = Math.max(gap, Math.hypot(out[a * 3] - out[b * 3], out[a * 3 + 1] - out[b * 3 + 1], out[a * 3 + 2] - out[b * 3 + 2]));
  let inner = 0, far = 0;
  const sd = new Float64Array(V);
  for (let v = 0; v < V * 3; v += 3) {
    const d = field.sdf(out[v], out[v + 1], out[v + 2]);
    sd[v / 3] = d;
    if (d < -0.005) inner++;
    if (d > 0.08) far++;
  }
  const median = sd.sort()[V >> 1]; // the middle of the cloth's distances from the body (negative: mostly inside)
  return { positions: out, normals: normals(out, idx), indices: idx, seams, pieces, stats: { vertices: V, triangles: idx.length / 3, seamGap: gap, inside: inner, away: far, median } };
}
