// Match my face: fit the person's face shape to the landmarks found in a photo, sample the colours, and say how well it
// matches. Pure maths on landmark points and pixels; the photo itself is handled by the app and js/faceworker.js.
// The avatar is seen front-on: its (x, -z) is the picture's (across, down).

// MediaPipe face-mesh landmarks by region (the canonical face mesh's indices).
export const REGIONS = Object.freeze({
  jaw: [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109],
  eyes: [263, 249, 390, 373, 374, 380, 381, 382, 362, 466, 388, 387, 386, 385, 384, 398, 33, 7, 163, 144, 145, 153, 154, 155, 133, 246, 161, 160, 159, 158, 157, 173],
  brows: [276, 283, 282, 295, 285, 300, 293, 334, 296, 336, 46, 53, 52, 65, 55, 70, 63, 105, 66, 107],
  nose: [1, 2, 98, 327, 4, 5, 6, 168, 195, 197, 94, 19, 141, 370, 48, 278, 64, 294],
  mouth: [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 185, 40, 39, 37, 0, 267, 269, 270, 409, 78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 191, 80, 81, 82, 13, 312, 311, 310, 415],
});
const EYE_OUTER = [33, 263];
const FITTED = [...new Set(Object.values(REGIONS).flat())]; // the landmarks that shape the fit (not the cheeks' interior)
export const GOOD = 0.04, FAIR = 0.07, MAX_TURN = 20; // the app refuses a face turned more than MAX_TURN before fitting

/** The avatar's landmarks seen front-on: [[x, -z] …] for the landmark vertices `ids` of body positions `pos`. */
export const frontOf = (pos, ids) => ids.map((v) => [pos[v * 3], -pos[v * 3 + 2]]);

/** The best similarity (scale, rotation, shift) taking points `a` onto `b`: { apply(p) }. */
export function similarity(a, b) {
  const n = a.length, ca = [0, 0], cb = [0, 0];
  for (let i = 0; i < n; i++) { ca[0] += a[i][0] / n; ca[1] += a[i][1] / n; cb[0] += b[i][0] / n; cb[1] += b[i][1] / n; }
  let sxx = 0, sxy = 0, saa = 0;
  for (let i = 0; i < n; i++) {
    const ax = a[i][0] - ca[0], ay = a[i][1] - ca[1], bx = b[i][0] - cb[0], by = b[i][1] - cb[1];
    sxx += ax * bx + ay * by; sxy += ax * by - ay * bx; saa += ax * ax + ay * ay;
  }
  const s = Math.hypot(sxx, sxy) / (saa || 1), th = Math.atan2(sxy, sxx), c = Math.cos(th) * s, sn = Math.sin(th) * s;
  return { s, apply: ([x, y]) => [c * (x - ca[0]) - sn * (y - ca[1]) + cb[0], sn * (x - ca[0]) + c * (y - ca[1]) + cb[1]] };
}
/** Solve (A + λI) x = b (a small dense system, Gaussian elimination with pivoting). */
export function solve(A, b, lambda = 0) {
  const n = b.length, M = A.map((row, i) => [...row.map((v, j) => v + (i === j ? lambda : 0)), b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c] || 1e-12;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / d;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / (row[i] || 1e-12));
}

/** Head turn from MediaPipe's face matrix (column-major 4x4), or from the landmarks: { yaw, pitch, roll } in degrees. */
export function headPose(points, matrix) {
  const deg = (r) => (r * 180) / Math.PI;
  if (matrix?.length === 16) {
    const R = (r, c) => matrix[c * 4 + r];
    return { yaw: deg(Math.atan2(R(0, 2), R(2, 2))), pitch: deg(Math.asin(-Math.max(-1, Math.min(1, R(1, 2))))), roll: deg(Math.atan2(R(1, 0), R(1, 1))) };
  }
  const [l, r, nose] = [points[33], points[263], points[1]], dl = Math.hypot(nose[0] - l[0], nose[1] - l[1]), dr = Math.hypot(nose[0] - r[0], nose[1] - r[1]);
  return { yaw: ((dl - dr) / (dl + dr)) * 90, pitch: 0, roll: deg(Math.atan2(r[1] - l[1], r[0] - l[0])) };
}

/**
 * Fit face weights to a photo's landmarks. `photo`: { points: [[x, y] …] (pixels), matrix? }; `base`: the avatar's front
 * landmarks ([[x, -z] …], frontOf); `deltas`: per face target, its change at each landmark ([[dx, -dz] …]).
 * Returns { weights: [..], before, after, regions: { jaw, eyes, … }, pose, verdict, hints }.
 */
export function fitFace(photo, base, deltas, { lambda = 0.02, rounds = 3, expressionFrom = Infinity } = {}) {
  const K = deltas.length, L = base.length;
  let w = new Array(K).fill(0);
  const model = () => base.map((p, i) => { let x = p[0], y = p[1]; for (let k = 0; k < K; k++) { x += w[k] * deltas[k][i][0]; y += w[k] * deltas[k][i][1]; } return [x, y]; });
  const iod = Math.hypot(base[EYE_OUTER[1]][0] - base[EYE_OUTER[0]][0], base[EYE_OUTER[1]][1] - base[EYE_OUTER[0]][1]);
  const err = (a, m, ids) => ids.reduce((s, i) => s + Math.hypot(a[i][0] - m[i][0], a[i][1] - m[i][1]), 0) / ids.length / iod;
  const sel = FITTED.filter((i) => i < L);
  const alignTo = (m) => { const t = similarity(sel.map((i) => photo.points[i]), sel.map((i) => m[i])); return photo.points.map(t.apply); };
  const first = alignTo(base), before = err(first, base, sel);
  let a = first;
  for (let round = 0; round < rounds; round++) {
    const A = Array.from({ length: K }, () => new Array(K).fill(0)), b = new Array(K).fill(0);
    for (const i of sel) {
      const r = [a[i][0] - base[i][0], a[i][1] - base[i][1]];
      for (let k = 0; k < K; k++) {
        b[k] += deltas[k][i][0] * r[0] + deltas[k][i][1] * r[1];
        for (let j = k; j < K; j++) A[k][j] += deltas[k][i][0] * deltas[j][i][0] + deltas[k][i][1] * deltas[j][i][1];
      }
    }
    for (let k = 0; k < K; k++) for (let j = 0; j < k; j++) A[k][j] = A[j][k];
    const scale = A.reduce((s, row, i) => s + row[i], 0) / K || 1; // λ relative to the targets' own size
    // expression shapes held back harder (3 λ): a neutral face keeps a neutral expression (story 10.9)
    for (let k = Math.min(K, expressionFrom); k < K; k++) A[k][k] += 2 * lambda * scale;
    // face changes may go either way; expression shapes (from `expressionFrom` on, story 10.9) only 0..1, as ARKit's
    w = solve(A, b, lambda * scale).map((x, k) => (k >= expressionFrom ? Math.max(0, Math.min(1, x)) : Math.max(-1, Math.min(1, x))));
    a = alignTo(model());
  }
  const m = model(), after = err(a, m, sel);
  const regions = Object.fromEntries(Object.entries(REGIONS).map(([k, ids]) => [k, err(a, m, ids.filter((i) => i < L))]));
  const pose = headPose(photo.points, photo.matrix), turned = Math.max(Math.abs(pose.yaw), Math.abs(pose.pitch), Math.abs(pose.roll)) > MAX_TURN;
  const verdict = turned || after >= FAIR ? 'Poor' : after >= GOOD ? 'Fair' : 'Good';
  const hints = [...(turned ? ['Face the camera, head level.'] : []), ...(after >= GOOD && !turned ? ['A sharper, front-facing photo in even light matches better.'] : [])];
  return { weights: w, before, after, regions, pose, verdict, hints, aligned: a, model: m };
}

/** The median colour ('#rrggbbff') of small patches around points ([x, y] pixels) in RGBA pixels (w × h). */
export function sampleColour(rgba, w, h, points, radius = 3) {
  const ch = [[], [], []];
  for (const [px, py] of points) {
    for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
      const x = Math.round(px + dx), y = Math.round(py + dy);
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const o = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) ch[c].push(rgba[o + c]);
    }
  }
  if (!ch[0].length) return null;
  const med = (v) => v.sort((p, q) => p - q)[v.length >> 1];
  return `#${ch.map((v) => med(v).toString(16).padStart(2, '0')).join('')}ff`;
}
/** Skin (cheeks, forehead), hair (above the forehead) and iris colours from a photo's pixels and landmarks (pixels). */
export function sampleLook(rgba, w, h, pts) {
  const faceH = Math.hypot(pts[152][0] - pts[10][0], pts[152][1] - pts[10][1]), up = [pts[10][0] - pts[152][0], pts[10][1] - pts[152][1]].map((d) => d / (faceH || 1));
  const hairAt = [0.12, 0.18].map((f) => [pts[10][0] + up[0] * faceH * f, pts[10][1] + up[1] * faceH * f]);
  const iris = pts.length > 473 ? [pts[468], pts[473]] : [pts[159], pts[386]];
  const skin = sampleColour(rgba, w, h, [50, 280, 101, 330, 151].map((i) => pts[i]), 4), hair = sampleColour(rgba, w, h, hairAt, 5);
  const near = (p, q) => Math.hypot(...[1, 3, 5].map((i) => parseInt(p.slice(i, i + 2), 16) - parseInt(q.slice(i, i + 2), 16))) < 40;
  return { skin, ...(hair && skin && !near(hair, skin) ? { hairColor: hair } : {}), eyes: sampleColour(rgba, w, h, iris, 1) }; // above the forehead may be skin
}

// Hairstyle from a hair mask (1 = hair, w × h, the photo's size) and the face points (pixels): how far the hair reaches
// below the chin, how wide it is beside the face, how much of the forehead it covers, and how much there is, all in face
// heights or face widths. The nearest of the hairstyles' own measures is chosen.
export const HAIR_SHAPES = Object.freeze({
  bob02: [0.15, 1.5, 0.6, 1.0], bob01: [0.2, 1.5, 0.2, 1.0], long01: [0.9, 1.45, 0.2, 1.4], braid01: [0.7, 1.15, 0.1, 0.7],
  ponytail01: [-0.3, 1.15, 0.1, 0.5], short01: [-0.5, 1.2, 0.3, 0.45], short02: [-0.6, 1.1, 0.4, 0.35],
  short03: [-0.85, 1.05, 0, 0.15], short04: [-0.7, 1.05, 0.1, 0.25],
});
/** [length below the chin, width ÷ face width, forehead covered 0..1, amount ÷ face area], or null with no hair. */
export function hairFeatures(mask, w, h, pts) {
  const faceH = Math.hypot(pts[152][0] - pts[10][0], pts[152][1] - pts[10][1]), faceW = Math.abs(pts[454][0] - pts[234][0]);
  let count = 0, low = -Infinity, minX = Infinity, maxX = -Infinity, fore = 0, foreN = 0;
  const [fx0, fx1] = [Math.min(pts[105][0], pts[334][0]), Math.max(pts[105][0], pts[334][0])], [fy0, fy1] = [pts[10][1], pts[9][1]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const on = mask[y * w + x] > 0;
    const inFore = x >= fx0 && x <= fx1 && y >= fy0 && y <= fy1;
    if (inFore) { foreN++; if (on) fore++; }
    if (!on) continue;
    count++; low = Math.max(low, y); minX = Math.min(minX, x); maxX = Math.max(maxX, x);
  }
  if (!count || !faceH || !faceW) return null;
  return [(low - pts[152][1]) / faceH, (maxX - minX) / faceW, foreN ? fore / foreN : 0, count / (faceH * faceW)];
}
/** The nearest hairstyle to the features: { hair, confidence 0..1 }. */
export function pickHair(f) {
  const scale = [1, 2, 1, 1];
  const d = Object.entries(HAIR_SHAPES).map(([k, s]) => [k, Math.hypot(...s.map((v, i) => (v - f[i]) * scale[i]))]).sort((p, q) => p[1] - q[1]);
  return { hair: d[0][0], confidence: Math.round((1 - d[0][1] / (d[1][1] || 1)) * 100) / 100 };
}
/** Median colour ('#rrggbbff') of the photo's hair pixels, or null. */
export function hairColour(rgba, mask) {
  const ch = [[], [], []];
  for (let i = 0; i < mask.length; i++) if (mask[i] > 0) for (let c = 0; c < 3; c++) ch[c].push(rgba[i * 4 + c]);
  if (!ch[0].length) return null;
  return `#${ch.map((v) => v.sort((p, q) => p - q)[v.length >> 1].toString(16).padStart(2, '0')).join('')}ff`;
}

// ---- 1:1 face: the head warped so every face point lands on the photo's ----
/**
 * Offsets that move the face's landmark vertices exactly onto `targets` (front view, [x, -z] in metres, as frontOf),
 * spread over the head as a harmonic field on the mesh (cotangent weights, triangles `idx`), which never overshoots the
 * face points' own offsets: from `radius` metres away from every face point (neck, ears, back of the head) nothing moves.
 * A triangle that would turn over has its free corners held with its face points (moved as one) and the field solved again.
 * Depth (y) is kept, unless `depth` gives a face point's depth (y in metres, the front being -y; null keeps it): the
 * profile from a 3D face (js/facecloud.js). `pos` is the morphed body (Float32Array xyz), `ids` the landmark vertex of each
 * point; face points on one vertex get the average of their targets. Returns { ids: Uint32Array (vertices moved),
 * dx, dz, dy: Float32Array (m) }.
 */
export function exactFace(pos, idx, ids, targets, { radius = 0.03, rounds = 8, depth = null } = {}) {
  const V = pos.length / 3, at = (v, k) => pos[v * 3 + k];
  const byVertex = new Map();
  ids.forEach((v, i) => {
    if (!targets[i]) return;
    const t = byVertex.get(v) ?? { x: 0, z: 0, n: 0, y: 0, m: 0 }; t.x += targets[i][0]; t.z += -targets[i][1]; t.n++;
    if (depth?.[i] != null) { t.y += depth[i]; t.m++; }
    byVertex.set(v, t);
  });
  const pinned = new Map([...byVertex].map(([v, t]) => [v, [t.x / t.n - at(v, 0), t.z / t.n - at(v, 2), t.m ? t.y / t.m - at(v, 1) : 0]]));
  const centres = [...pinned.keys()], points = new Set(centres), near = new Uint8Array(V);
  for (let v = 0; v < V; v++) near[v] = centres.some((c) => (at(v, 0) - at(c, 0)) ** 2 + (at(v, 1) - at(c, 1)) ** 2 + (at(v, 2) - at(c, 2)) ** 2 < radius * radius) ? 1 : 0;
  // cotangent weights of the edges in the region (clamped positive so the field keeps the maximum principle)
  const edges = new Map(), key = (a, b) => (a < b ? a * V + b : b * V + a);
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = idx[t + k], b = idx[t + ((k + 1) % 3)], o = idx[t + ((k + 2) % 3)];
    if (!near[a] && !near[b]) continue;
    const u = [0, 1, 2].map((d) => at(a, d) - at(o, d)), w = [0, 1, 2].map((d) => at(b, d) - at(o, d));
    const cross = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]);
    edges.set(key(a, b), (edges.get(key(a, b)) ?? 0) + (0.5 * (u[0] * w[0] + u[1] * w[1] + u[2] * w[2])) / (cross || 1e-12));
  }
  const nbr = Array.from({ length: V }, () => []);
  for (const [k, w] of edges) { const a = Math.floor(k / V), b = k % V, c = Math.max(1e-3, w); nbr[a].push(b, c); nbr[b].push(a, c); }
  const ox = new Float64Array(V), oz = new Float64Array(V), oy = new Float64Array(V);
  const front = (p, a, b, c) => (p(b, 0) - p(a, 0)) * (p(c, 2) - p(a, 2)) - (p(b, 2) - p(a, 2)) * (p(c, 0) - p(a, 0));
  const was = (v, k) => at(v, k), now = (v, k) => at(v, k) + (k === 0 ? ox[v] : k === 2 ? oz[v] : 0);
  for (let round = 0; round < rounds; round++) {
    harmonic(V, near, nbr, pinned, [ox, oz, oy]);
    let held = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const tri = [idx[t], idx[t + 1], idx[t + 2]], s0 = front(was, ...tri);
      if (s0 * front(now, ...tri) > 0 || !tri.some((v) => ox[v] || oz[v]) || Math.abs(s0) < 0.3 * area3(pos, ...tri)) continue;
      const fixed = tri.filter((v) => points.has(v)), src = fixed.length ? fixed : tri; // moved as one with its face points
      const o = [ox, oz, oy].map((u) => src.reduce((s, v) => s + u[v], 0) / src.length);
      for (const v of tri) if (!points.has(v)) { pinned.set(v, o); held++; }
    }
    if (!held) break;
  }
  const outIds = [], dx = [], dz = [], dy = [];
  for (let v = 0; v < V; v++) if (ox[v] || oz[v] || oy[v]) { outIds.push(v); dx.push(ox[v]); dz.push(oz[v]); dy.push(oy[v]); }
  return { ids: Uint32Array.from(outIds), dx: Float32Array.from(dx), dz: Float32Array.from(dz), dy: Float32Array.from(dy) };
}
/** The harmonic field (the offsets `fields`, filled in) over the `near` vertices, `pinned` held, 0 outside (Jacobi-preconditioned CG). */
function harmonic(V, near, nbr, pinned, fields) {
  const free = [], at = new Int32Array(V).fill(-1);
  for (let v = 0; v < V; v++) if (near[v] && !pinned.has(v)) { at[v] = free.length; free.push(v); }
  const n = free.length, diag = new Float64Array(n);
  free.forEach((v, i) => { for (let j = 1; j < nbr[v].length; j += 2) diag[i] += nbr[v][j]; });
  for (const u of fields) u.fill(0);
  for (const [v, o] of pinned) fields.forEach((u, k) => { u[v] = o[k] ?? 0; });
  for (const u of fields) {
    const b = new Float64Array(n);
    free.forEach((v, i) => { for (let j = 0; j < nbr[v].length; j += 2) if (at[nbr[v][j]] < 0) b[i] += nbr[v][j + 1] * u[nbr[v][j]]; });
    const x = new Float64Array(n), r = Float64Array.from(b), z = r.map((q, i) => q / (diag[i] || 1)), p = Float64Array.from(z), Ap = new Float64Array(n);
    let rz = r.reduce((s, q, i) => s + q * z[i], 0);
    const bb = r.reduce((s, q) => s + q * q, 0);
    for (let it = 0; it < 2000 && rz > 0; it++) {
      let pAp = 0;
      for (let i = 0; i < n; i++) {
        const v = free[i], nb = nbr[v]; let s = diag[i] * p[i];
        for (let j = 0; j < nb.length; j += 2) { const q = at[nb[j]]; if (q >= 0) s -= nb[j + 1] * p[q]; }
        Ap[i] = s; pAp += p[i] * s;
      }
      const a = rz / pAp; let rr = 0, rz2 = 0;
      for (let i = 0; i < n; i++) { x[i] += a * p[i]; r[i] -= a * Ap[i]; rr += r[i] * r[i]; z[i] = r[i] / (diag[i] || 1); rz2 += r[i] * z[i]; }
      if (rr <= 1e-24 * bb) break;
      const beta = rz2 / rz; rz = rz2;
      for (let i = 0; i < n; i++) p[i] = z[i] + beta * p[i];
    }
    free.forEach((v, i) => { u[v] = x[i]; });
  }
}
/** A triangle's own (3D) area, doubled. */
function area3(p, a, b, c) {
  const u = [0, 1, 2].map((k) => p[b * 3 + k] - p[a * 3 + k]), w = [0, 1, 2].map((k) => p[c * 3 + k] - p[a * 3 + k]);
  return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]);
}
/** Apply an exactFace result to body positions (in place) and return them. */
export function applyExact(pos, e) {
  if (!e) return pos;
  for (let i = 0; i < e.ids.length; i++) { pos[e.ids[i] * 3] += e.dx[i]; pos[e.ids[i] * 3 + 1] += e.dy?.[i] ?? 0; pos[e.ids[i] * 3 + 2] += e.dz[i]; }
  return pos;
}
const i16 = (m) => Math.max(-32768, Math.min(32767, Math.round(m * 1e5))); // metres at 1/100 mm
/**
 * Pack an exactFace result for storage: [count u32][ids u32…][dx i16…][dz i16…] at 1/100 mm, then [dy i16…] when the
 * shape has a depth (1.38.0); without one, the bytes are as before.
 */
export function packExact(e) {
  const n = e.ids.length, deep = e.dy?.some((d) => i16(d) !== 0) ?? false, buf = new ArrayBuffer(4 + n * (deep ? 10 : 8)), dv = new DataView(buf);
  dv.setUint32(0, n, true);
  for (let i = 0; i < n; i++) {
    dv.setUint32(4 + i * 4, e.ids[i], true);
    dv.setInt16(4 + n * 4 + i * 2, i16(e.dx[i]), true);
    dv.setInt16(4 + n * 6 + i * 2, i16(e.dz[i]), true);
    if (deep) dv.setInt16(4 + n * 8 + i * 2, i16(e.dy[i]), true);
  }
  return new Uint8Array(buf);
}
/** Unpack packExact bytes (with or without a depth); null when they are not a whole packed shape (truncated or corrupt). */
export function unpackExact(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), n = bytes.byteLength >= 4 ? dv.getUint32(0, true) : -1;
  const deep = n >= 0 && bytes.byteLength === 4 + n * 10 && n > 0;
  if (n < 0 || (bytes.byteLength !== 4 + n * 8 && !deep)) return null;
  const ids = new Uint32Array(n), dx = new Float32Array(n), dz = new Float32Array(n), dy = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    ids[i] = dv.getUint32(4 + i * 4, true); dx[i] = dv.getInt16(4 + n * 4 + i * 2, true) / 1e5; dz[i] = dv.getInt16(4 + n * 6 + i * 2, true) / 1e5;
    if (deep) dy[i] = dv.getInt16(4 + n * 8 + i * 2, true) / 1e5;
  }
  return { ids, dx, dz, dy };
}

/** True when segments p1–p2 and p3–p4 cross (not merely touch at a shared end). */
const crosses = (p1, p2, p3, p4) => {
  const o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  return o(p1, p2, p3) * o(p1, p2, p4) < 0 && o(p3, p4, p1) * o(p3, p4, p2) < 0;
};
/**
 * The face geometry checks of a warp from body positions `pos0` to `pos1` (triangles `idx`, landmark vertices `ids`,
 * front-view `targets` as frontOf): [{ id, label, ok, detail }] for the landmark error (1:1 under 0.5% of the eye
 * distance; face points sharing a vertex are measured to their average), flipped triangles (those facing the camera),
 * the face outline crossing itself, smoothness (the largest offset gradient where the warp is interpolated, under 1) and
 * the neck and the rest of the head unchanged; with `depth` (exactFace's), the profile on the 3D face's too.
 */
export function faceChecks(pos0, pos1, idx, ids, targets, depth = null) {
  const n = Math.min(ids.length, targets.length), mm = (m) => `${(m * 1000).toFixed(3)} mm`;
  const f1 = frontOf(pos1, ids), iod = Math.hypot(f1[EYE_OUTER[1]][0] - f1[EYE_OUTER[0]][0], f1[EYE_OUTER[1]][1] - f1[EYE_OUTER[0]][1]);
  const goal = new Map();
  for (let i = 0; i < n; i++) if (targets[i]) { const g = goal.get(ids[i]) ?? [0, 0, 0]; g[0] += targets[i][0]; g[1] += targets[i][1]; g[2]++; goal.set(ids[i], g); }
  let worst = 0, shared = 0;
  for (const [v, [x, y, k]] of goal) { worst = Math.max(worst, Math.hypot(pos1[v * 3] - x / k, -pos1[v * 3 + 2] - y / k)); if (k > 1) shared += k; }
  const moved = new Uint8Array(pos0.length / 3);
  for (let v = 0; v < moved.length; v++) if (pos0[v * 3] !== pos1[v * 3] || pos0[v * 3 + 1] !== pos1[v * 3 + 1] || pos0[v * 3 + 2] !== pos1[v * 3 + 2]) moved[v] = 1;
  const area2 = (p, a, b, c) => (p[b * 3] - p[a * 3]) * (p[c * 3 + 2] - p[a * 3 + 2]) - (p[b * 3 + 2] - p[a * 3 + 2]) * (p[c * 3] - p[a * 3]);
  let flipped = 0, grad = 0, given = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
    if (!(moved[a] || moved[b] || moved[c])) continue;
    const s0 = area2(pos0, a, b, c), s1 = area2(pos1, a, b, c);
    if (Math.abs(s0) >= 0.3 * area3(pos0, a, b, c) && s0 * s1 <= 0) flipped++; // faces the camera and turns over
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const len = Math.hypot(pos0[p * 3] - pos0[q * 3], pos0[p * 3 + 1] - pos0[q * 3 + 1], pos0[p * 3 + 2] - pos0[q * 3 + 2]);
      const d = Math.hypot(pos1[p * 3] - pos0[p * 3] - pos1[q * 3] + pos0[q * 3], pos1[p * 3 + 2] - pos0[p * 3 + 2] - pos1[q * 3 + 2] + pos0[q * 3 + 2]);
      if (!len) continue;
      if (goal.has(p) && goal.has(q)) given = Math.max(given, d / len); // between two face points: the photo's own
      else grad = Math.max(grad, d / len);
    }
  }
  // the face outline (the jaw ring), front view after the warp
  const ring = REGIONS.jaw.filter((i) => i < ids.length).map((i) => f1[i]);
  let crossing = 0;
  for (let i = 0; i < ring.length; i++) for (let j = i + 2; j < ring.length; j++) {
    if (i === 0 && j === ring.length - 1) continue; // neighbours round the ring
    if (crosses(ring[i], ring[(i + 1) % ring.length], ring[j], ring[(j + 1) % ring.length])) crossing++;
  }
  // the neck (3 cm below the lowest face point and lower) and the rest of the head (over 5 cm from every face point) do not move
  const centres = [...new Set(ids.slice(0, n))], chinZ = Math.min(...centres.map((c) => pos0[c * 3 + 2]));
  const away = (v) => centres.every((c) => Math.hypot(pos0[v * 3] - pos0[c * 3], pos0[v * 3 + 1] - pos0[c * 3 + 1], pos0[v * 3 + 2] - pos0[c * 3 + 2]) > 0.05);
  let far = 0;
  for (let v = 0; v < moved.length; v++) {
    if (!moved[v] || !(pos0[v * 3 + 2] < chinZ - 0.03 || away(v))) continue;
    far = Math.max(far, Math.hypot(pos1[v * 3] - pos0[v * 3], pos1[v * 3 + 1] - pos0[v * 3 + 1], pos1[v * 3 + 2] - pos0[v * 3 + 2]));
  }
  // the profile: each face point's depth on the 3D face's (their average where points share a vertex)
  const deep = new Map();
  if (depth) for (let i = 0; i < n; i++) if (depth[i] != null) { const g = deep.get(ids[i]) ?? [0, 0]; g[0] += depth[i]; g[1]++; deep.set(ids[i], g); }
  let worstY = 0;
  for (const [v, [y, k]] of deep) worstY = Math.max(worstY, Math.abs(pos1[v * 3 + 1] - y / k));
  const profile = depth ? [{ id: 'profile', label: 'Profile on the 3D face\'s (1:1)', ok: worstY < 0.005 * iod, detail: `${deep.size} face points, worst ${mm(worstY)}` }] : [];
  return [
    { id: 'landmarks', label: 'Face points on the photo\'s (1:1)', ok: worst < 0.005 * iod, detail: `worst ${mm(worst)}, ${((worst / (iod || 1)) * 100).toFixed(3)}% of the eye distance${shared ? `; ${shared} points share a vertex, measured to their average` : ''}` },
    { id: 'flipped', label: 'No flipped triangles in the face', ok: flipped === 0, detail: `${flipped} flipped` },
    { id: 'outline', label: 'Face outline does not cross itself', ok: crossing === 0, detail: `${crossing} crossings` },
    { id: 'smooth', label: 'Smooth warp', ok: grad < 1, detail: `largest offset gradient ${grad.toFixed(3)} (between the photo's own points ${given.toFixed(3)})` },
    { id: 'neck', label: 'Neck and back of the head unchanged', ok: far < 1e-4, detail: `moved at most ${mm(far)}` },
    ...profile,
  ];
}

/** The expression shapes the photo fit may use (story 10.9): mouth, jaw, cheeks, eye closing and brows. */
export const EXPRESSION_FIT = ['jaw', 'mouth', 'cheek', 'eyeBlink', 'eyeSquint', 'eyeWide', 'brow'];
/** Each target's change at the landmarks `ids`, front view ([dx, -dz]; [0, 0] where it does not move them). */
export function targetDeltas(targets, ids) {
  return targets.map((t) => { const at = new Map(); t.ids.forEach((v, i) => at.set(v, i)); return ids.map((v) => (at.has(v) ? [t.deltas[at.get(v) * 3], -t.deltas[at.get(v) * 3 + 2]] : [0, 0])); });
}
/** Body positions wearing ARKit shape `weights` ({ name: 0..1 }), as FaceKit's withShapes: a new Float32Array. */
export function withShapes(pos, shapes, weights) {
  const out = Float32Array.from(pos);
  for (const t of shapes ?? []) {
    const w = weights?.[t.name];
    if (!(w > 0)) continue;
    const c = Math.min(1, w);
    t.ids.forEach((v, i) => { if (v * 3 + 2 < out.length) for (let k = 0; k < 3; k++) out[v * 3 + k] += c * t.deltas[i * 3 + k]; });
  }
  return out;
}
