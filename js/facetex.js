// The face from the photo, pixel for pixel: the fitted 3D face is placed on the photo, and every texel of its texture
// takes the photo's colour where it lands (a projection bake), weighted by how squarely it faces the camera. The face
// is the photo's face points (MediaPipe's 468) cut into triangles, without the eyes and the inside of the mouth, which
// stay the model's; its edge is feathered and its colour shifted to the skin's. Pure: arrays in, arrays out (the app
// draws them); the photo is never kept.

// MediaPipe face mesh: the eye openings and the inner lips (a triangle with all its corners on one of these is a hole).
export const HOLES = Object.freeze([
  [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246],
  [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466],
  [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191],
]);
export const FACE_POINTS = 468; // the iris points (468 on) are not part of the skin

/** Delaunay triangles of points ([[x, y] …]) as [[i, j, k] …] (Bowyer–Watson). */
export function delaunay(points) {
  const n = points.length;
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const minX = Math.min(...xs), minY = Math.min(...ys), d = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY) || 1;
  const P = [...points, [minX - 10 * d, minY - d], [minX + d / 2, minY + 10 * d], [minX + 11 * d, minY - d]];
  const circ = (a, b, c) => {
    const [ax, ay] = P[a], [bx, by] = P[b], [cx, cy] = P[c];
    const D = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)) || 1e-12;
    const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / D;
    const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / D;
    return { t: [a, b, c], x: ux, y: uy, r: (ax - ux) ** 2 + (ay - uy) ** 2 };
  };
  let tris = [circ(n, n + 1, n + 2)];
  for (let i = 0; i < n; i++) {
    const [px, py] = P[i], bad = [], keep = [];
    for (const t of tris) ((px - t.x) ** 2 + (py - t.y) ** 2 < t.r ? bad : keep).push(t);
    const edges = new Map();
    for (const { t } of bad) for (const [a, b] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) { const k = a < b ? `${a},${b}` : `${b},${a}`; edges.set(k, edges.has(k) ? null : [a, b]); }
    tris = keep;
    for (const e of edges.values()) if (e) tris.push(circ(e[0], e[1], i));
  }
  return tris.filter(({ t }) => t.every((v) => v < n)).map(({ t }) => t);
}

/** The skin triangles of the face: Delaunay over the 468 face points (in `uv`), without the eye and mouth holes. */
export function faceTriangles(uv) {
  const holes = HOLES.map((h) => new Set(h));
  return delaunay(uv.slice(0, FACE_POINTS)).filter((t) => !holes.some((h) => t.every((v) => h.has(v))));
}

/** Calls `fn(x, y, a, b, c)` for every pixel centre of a w × h grid inside triangle (p0, p1, p2), with its barycentric weights. */
function raster(p0, p1, p2, w, h, fn) {
  const den = (p1[1] - p2[1]) * (p0[0] - p2[0]) + (p2[0] - p1[0]) * (p0[1] - p2[1]);
  if (Math.abs(den) < 1e-9) return;
  const x0 = Math.max(0, Math.floor(Math.min(p0[0], p1[0], p2[0]))), x1 = Math.min(w - 1, Math.ceil(Math.max(p0[0], p1[0], p2[0])));
  const y0 = Math.max(0, Math.floor(Math.min(p0[1], p1[1], p2[1]))), y1 = Math.min(h - 1, Math.ceil(Math.max(p0[1], p1[1], p2[1])));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + 0.5, py = y + 0.5;
    const a = ((p1[1] - p2[1]) * (px - p2[0]) + (p2[0] - p1[0]) * (py - p2[1])) / den;
    const b = ((p2[1] - p0[1]) * (px - p2[0]) + (p0[0] - p2[0]) * (py - p2[1])) / den;
    const c = 1 - a - b;
    if (a >= -1e-6 && b >= -1e-6 && c >= -1e-6) fn(x, y, a, b, c);
  }
}

/** Bilinear RGBA sample of `src` ({ data, w, h }) at (x, y), pixel units, into out[o..o+3]. */
function sample(src, x, y, out, o) {
  const fx = Math.min(Math.max(x - 0.5, 0), src.w - 1), fy = Math.min(Math.max(y - 0.5, 0), src.h - 1);
  const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(x0 + 1, src.w - 1), y1 = Math.min(y0 + 1, src.h - 1), tx = fx - x0, ty = fy - y0;
  for (let c = 0; c < 4; c++) {
    const at = (xx, yy) => src.data[(yy * src.w + xx) * 4 + c];
    out[o + c] = (at(x0, y0) * (1 - tx) + at(x1, y0) * tx) * (1 - ty) + (at(x0, y1) * (1 - tx) + at(x1, y1) * tx) * ty;
  }
}

/** 1 inside the triangles (pixels) of a w × h image, 0 outside. */
export function triMask(pts, tris, w, h) {
  const m = new Float32Array(w * h);
  for (const [i, j, k] of tris) raster(pts[i], pts[j], pts[k], w, h, (x, y) => { m[y * w + x] = 1; });
  return m;
}

/** Box blur (radius r) of a w × h float image, rows then columns. */
function blur(m, w, h, r) {
  const a = new Float32Array(w * h), b = new Float32Array(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += m[y * w + Math.min(Math.max(x, 0), w - 1)]; for (let x = 0; x < w; x++) { a[y * w + x] = s / n; s += m[y * w + Math.min(x + r + 1, w - 1)] - m[y * w + Math.max(x - r, 0)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += a[Math.min(Math.max(y, 0), h - 1) * w + x]; for (let y = 0; y < h; y++) { b[y * w + x] = s / n; s += a[Math.min(y + r + 1, h - 1) * w + x] - a[Math.max(y - r, 0) * w + x]; } }
  return b;
}
/** A mask feathered inwards over about `r` pixels: 0 at its edge, 1 well inside. */
export function feather(mask, w, h, r) {
  const b = blur(blur(mask, w, h, r), w, h, r), out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = mask[i] * Math.min(1, Math.max(0, 2 * b[i] - 1));
  return out;
}

/** Mean RGB of `data` where `weight` > 0.5. */
function meanRGB(data, weight) {
  const s = [0, 0, 0]; let n = 0;
  for (let i = 0; i < weight.length; i++) if (weight[i] > 0.5) { for (let c = 0; c < 3; c++) s[c] += data[i * 4 + c]; n++; }
  return n ? s.map((v) => v / n) : null;
}
/** Shift the warped face's colour (where `mask`) so its mean matches `skin`'s (the texture under it), and return it. */
export function colourMatch(face, mask, skin) {
  const f = meanRGB(face, mask), s = meanRGB(skin, mask);
  if (!f || !s) return face;
  const out = new Uint8ClampedArray(face);
  for (let i = 0; i < mask.length; i++) if (mask[i] > 0) for (let c = 0; c < 3; c++) out[i * 4 + c] = face[i * 4 + c] + s[c] - f[c];
  return out;
}
/** Grey levels (0..255) of RGBA pixels. */
export const grey = (rgba) => { const g = new Float32Array(rgba.length / 4); for (let i = 0; i < g.length; i++) g[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]; return g; };

/**
 * Structural similarity (SSIM, 0..1, 1 = the same) of two grey w × h images, averaged over 8 × 8 windows that lie
 * mostly inside `mask` (all of the image if none).
 */
export function ssim(a, b, w, h, mask = null, win = 8) {
  const C1 = (0.01 * 255) ** 2, C2 = (0.03 * 255) ** 2;
  let sum = 0, n = 0;
  for (let y0 = 0; y0 + win <= h; y0 += win / 2) for (let x0 = 0; x0 + win <= w; x0 += win / 2) {
    let ma = 0, mb = 0, inside = 0;
    for (let y = y0; y < y0 + win; y++) for (let x = x0; x < x0 + win; x++) { const i = y * w + x; ma += a[i]; mb += b[i]; inside += mask ? mask[i] : 1; }
    if (inside < win * win * 0.75) continue;
    const N = win * win; ma /= N; mb /= N;
    let va = 0, vb = 0, cov = 0;
    for (let y = y0; y < y0 + win; y++) for (let x = x0; x < x0 + win; x++) { const i = y * w + x, da = a[i] - ma, db = b[i] - mb; va += da * da; vb += db * db; cov += da * db; }
    va /= N - 1; vb /= N - 1; cov /= N - 1;
    sum += ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2)); n++;
  }
  return n ? sum / n : 0;
}

/** A w × h grey image resampled from `src` (grey, sw × sh) through `map` ([x, y] here -> [x, y] in src). */
export function resampleGrey(src, sw, sh, map, w, h) {
  const out = new Float32Array(w * h), rgba = { data: new Float32Array(sw * sh * 4), w: sw, h: sh }, px = [0, 0, 0, 0];
  for (let i = 0; i < src.length; i++) rgba.data[i * 4] = src[i];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [u, v] = map([x + 0.5, y + 0.5]); sample(rgba, u, v, px, 0); out[y * w + x] = px[0]; }
  return out;
}

/**
 * Bake the photo onto the texture by projection: every texel of the mesh's triangles (`tri` over render vertices with
 * texture coordinates `uv`, 0..1, and positions `pos`, normals `norm`, both xyz per render vertex) is placed on the
 * photo with `project([x, y, z]) -> [px, py]` and takes the photo's colour there. Its weight: `alphaSrc` (0..1 per photo
 * pixel, the feathered face) times how squarely the surface faces the camera (the camera looks along +y). A texel the
 * camera sees edge-on or that falls outside the face gets none. Returns { data (RGBA), alpha (0..1) }, W × H.
 */
export function bake(src, alphaSrc, pos, norm, uv, tri, project, W, H) {
  const data = new Uint8ClampedArray(W * H * 4), alpha = new Float32Array(W * H), px = [0, 0, 0, 0];
  const P = [], F = [], U = [];
  const n = uv.length / 2;
  for (let v = 0; v < n; v++) {
    P.push(project([pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]]));
    F.push(Math.min(1, Math.max(0, (-norm[v * 3 + 1] - 0.35) / 0.35)));
    U.push([uv[v * 2] * W, (1 - uv[v * 2 + 1]) * H]);
  }
  const inPhoto = ([x, y]) => x >= 0 && y >= 0 && x < src.w && y < src.h;
  const aAt = (x, y) => (inPhoto([x, y]) ? alphaSrc[Math.floor(y) * src.w + Math.floor(x)] : 0);
  for (let t = 0; t < tri.length; t += 3) {
    const i = tri[t], j = tri[t + 1], k = tri[t + 2];
    if (F[i] + F[j] + F[k] === 0 || !(inPhoto(P[i]) || inPhoto(P[j]) || inPhoto(P[k]))) continue;
    raster(U[i], U[j], U[k], W, H, (x, y, a, b, c) => {
      const sx = a * P[i][0] + b * P[j][0] + c * P[k][0], sy = a * P[i][1] + b * P[j][1] + c * P[k][1];
      const w = aAt(sx, sy) * (a * F[i] + b * F[j] + c * F[k]), o = y * W + x;
      if (w <= alpha[o]) return;
      sample(src, sx, sy, px, 0);
      data[o * 4] = px[0]; data[o * 4 + 1] = px[1]; data[o * 4 + 2] = px[2]; data[o * 4 + 3] = 255;
      alpha[o] = w;
    });
  }
  return { data, alpha };
}
