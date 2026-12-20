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
  return { apply: ([x, y]) => [c * (x - ca[0]) - sn * (y - ca[1]) + cb[0], sn * (x - ca[0]) + c * (y - ca[1]) + cb[1]] };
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
export function fitFace(photo, base, deltas, { lambda = 0.02, rounds = 3 } = {}) {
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
    w = solve(A, b, lambda * scale).map((x) => Math.max(-1, Math.min(1, x)));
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
