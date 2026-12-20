
// ---- 1:1 face: the head warped so every face point lands on the photo's ----
/**
 * Offsets that move the face's landmark vertices exactly onto `targets` (front view, [x, -z] in metres, as frontOf),
 * spread smoothly over the head by Gaussian radial basis functions (width `sigma` metres) solved to pass through every
 * landmark: far from the face (neck, ears, back of the head) the offsets fade to nothing. Depth (y) is kept.
 * `pos` is the morphed body (Float32Array xyz), `ids` the landmark vertex of each point.
 * Returns { ids: Uint32Array (vertices moved), dx, dz: Float32Array (metres) }.
 */
export function exactFace(pos, ids, targets, { sigma = 0.018, cutoff = 1e-5 } = {}) {
  // one centre per vertex (several face points can share a vertex: their targets are averaged)
  const byVertex = new Map();
  ids.forEach((v, i) => { if (!targets[i]) return; const t = byVertex.get(v) ?? { v, x: 0, z: 0, n: 0 }; t.x += targets[i][0]; t.z += -targets[i][1]; t.n++; byVertex.set(v, t); });
  const cs = [...byVertex.values()], n = cs.length;
  const cx = (c) => pos[c.v * 3], cy = (c) => pos[c.v * 3 + 1], cz = (c) => pos[c.v * 3 + 2];
  const k2 = 1 / (2 * sigma * sigma);
  const phi = (dx, dy, dz) => Math.exp(-(dx * dx + dy * dy + dz * dz) * k2);
  const K = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => phi(cx(cs[i]) - cx(cs[j]), cy(cs[i]) - cy(cs[j]), cz(cs[i]) - cz(cs[j])) + (i === j ? 1e-9 : 0)));
  const bx = cs.map((c) => c.x / c.n - cx(c)), bz = cs.map((c) => c.z / c.n - cz(c));
  const [wx, wz] = solveMany(K, [bx, bz]);
  const outIds = [], dx = [], dz = [];
  for (let v = 0; v < pos.length / 3; v++) {
    let sx = 0, sz = 0;
    for (let i = 0; i < n; i++) {
      const w = phi(pos[v * 3] - cx(cs[i]), pos[v * 3 + 1] - cy(cs[i]), pos[v * 3 + 2] - cz(cs[i]));
      if (w < 1e-12) continue;
      sx += wx[i] * w; sz += wz[i] * w;
    }
    if (Math.abs(sx) > cutoff || Math.abs(sz) > cutoff) { outIds.push(v); dx.push(sx); dz.push(sz); }
  }
  return { ids: Uint32Array.from(outIds), dx: Float32Array.from(dx), dz: Float32Array.from(dz) };
}
/** Solve K w = b for several right-hand sides (Gaussian elimination, partial pivoting). */
export function solveMany(K, bs) {
  const n = K.length, A = K.map((row, i) => [...row, ...bs.map((b) => b[i])]), m = bs.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    const d = A[c][c];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / d;
      if (!f) continue;
      for (let k = c; k < n + m; k++) A[r][k] -= f * A[c][k];
    }
  }
  return bs.map((_, s) => {
    const w = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r--) { let t = A[r][n + s]; for (let k = r + 1; k < n; k++) t -= A[r][k] * w[k]; w[r] = t / A[r][r]; }
    return w;
  });
}
/** Apply an exactFace result to body positions (in place) and return them. */
export function applyExact(pos, e) {
  if (!e) return pos;
  for (let i = 0; i < e.ids.length; i++) { pos[e.ids[i] * 3] += e.dx[i]; pos[e.ids[i] * 3 + 2] += e.dz[i]; }
  return pos;
}
/** Pack an exactFace result for storage: [count u32][ids u32…][dx i16…][dz i16…] at 1/100 mm. */
export function packExact(e) {
  const n = e.ids.length, buf = new ArrayBuffer(4 + n * 8), dv = new DataView(buf);
  dv.setUint32(0, n, true);
  for (let i = 0; i < n; i++) {
    dv.setUint32(4 + i * 4, e.ids[i], true);
    dv.setInt16(4 + n * 4 + i * 2, Math.max(-32768, Math.min(32767, Math.round(e.dx[i] * 1e5))), true);
    dv.setInt16(4 + n * 6 + i * 2, Math.max(-32768, Math.min(32767, Math.round(e.dz[i] * 1e5))), true);
  }
  return new Uint8Array(buf);
}
export function unpackExact(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), n = dv.getUint32(0, true);
  const ids = new Uint32Array(n), dx = new Float32Array(n), dz = new Float32Array(n);
  for (let i = 0; i < n; i++) { ids[i] = dv.getUint32(4 + i * 4, true); dx[i] = dv.getInt16(4 + n * 4 + i * 2, true) / 1e5; dz[i] = dv.getInt16(4 + n * 6 + i * 2, true) / 1e5; }
  return { ids, dx, dz };
}
