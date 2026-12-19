// The 3D view's body: Anny's female body (scripts/avatar.py) shaped to the profile's measurements. Pure: no WebGL here.
// Coordinates: metres, Z up, front towards -Y.

const IN = 2.54; // cm per inch
/** The measurements the body is shaped to (inches in the app, centimetres in the file). */
export const SHAPED = ['bust', 'waist', 'hip', 'backWaistLength'];

/** assets/avatar.bin -> { header, positions: Float32Array, indices: Uint16Array, arm: Uint8Array, targets: [{ name, effect, ids, deltas }] }. */
export function parseAvatar(buf) {
  const dv = new DataView(buf), n = dv.getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  let at = 4 + n;
  const V = header.vertices, T = header.triangles, [lo, hi] = header.box;
  const q = new Int16Array(buf.slice(at, at + V * 6)); at += V * 6;
  const positions = new Float32Array(V * 3);
  for (let i = 0; i < V * 3; i++) { const k = i % 3; positions[i] = lo[k] + ((q[i] + 32767) / 65534) * (hi[k] - lo[k]); }
  const indices = new Uint16Array(buf.slice(at, at + T * 6)); at += T * 6;
  at += (4 - (at % 4)) % 4;
  const arm = new Uint8Array(buf.slice(at, at + V)); at += V;
  at += (4 - (at % 4)) % 4;
  const targets = header.targets.map((t) => {
    const ids = new Uint16Array(buf.slice(at, at + t.count * 2)); at += t.count * 2;
    const raw = new Int16Array(buf.slice(at, at + t.count * 6)); at += t.count * 6;
    at += (4 - (at % 4)) % 4;
    return { name: t.name, effect: t.effect, ids, deltas: Float32Array.from(raw, (d) => d / 10000) };
  });
  return { header, positions, indices, arm, targets };
}

const effectOf = (avatar, key, x) => {
  if (!x) return null;
  const t = avatar.header.targets.find((y) => y.name === `${key}${x > 0 ? '+' : '-'}`);
  return { e: t.effect, w: Math.abs(x) };
};
/** Every measurement (cm) the body has with these signed weights ({ bust: 0.4, weight: -0.2, … }). */
export function measuresWith(avatar, weights) {
  const out = { ...avatar.header.measures };
  for (const [key, x] of Object.entries(weights)) {
    const t = effectOf(avatar, key, x);
    if (t) for (const k of SHAPED) out[k] += t.e[k] * t.w;
  }
  return out;
}

/**
 * Signed weights for each target so the body has the measurements `want` (inches): coordinate descent on the squared
 * error, each weight kept within [-1.5, 2.5] (a little past Anny's range, still a plausible body). The overall
 * `weight` target is used only as much as the local ones cannot reach.
 */
export function solveWeights(avatar, want) {
  const goal = Object.fromEntries(SHAPED.map((k) => [k, want[k] * IN]));
  const keys = [...SHAPED, 'weight'], x = Object.fromEntries(keys.map((k) => [k, 0]));
  const err = () => { const m = measuresWith(avatar, x); return SHAPED.reduce((s, k) => s + (m[k] - goal[k]) ** 2, 0) + 0.5 * x.weight ** 2; };
  let step = 1;
  for (let it = 0; it < 400 && step > 1e-4; it++) {
    let improved = false;
    for (const k of keys) {
      for (const d of [step, -step]) {
        const before = err(), old = x[k];
        x[k] = Math.min(2.5, Math.max(-1.5, old + d));
        if (err() < before - 1e-9) improved = true; else x[k] = old;
      }
    }
    if (!improved) step /= 2;
  }
  return x;
}

/** The body's vertex positions with these weights. */
export function morph(avatar, weights) {
  const out = Float32Array.from(avatar.positions);
  for (const [key, x] of Object.entries(weights)) {
    if (!x) continue;
    const t = avatar.targets.find((y) => y.name === `${key}${x > 0 ? '+' : '-'}`), w = Math.abs(x);
    for (let i = 0; i < t.ids.length; i++) {
      const v = t.ids[i] * 3;
      out[v] += t.deltas[i * 3] * w; out[v + 1] += t.deltas[i * 3 + 1] * w; out[v + 2] += t.deltas[i * 3 + 2] * w;
    }
  }
  return out;
}

/** Smooth vertex normals. */
export function normals(pos, idx) {
  const n = new Float32Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const v of [a, b, c]) { n[v] += nx; n[v + 1] += ny; n[v + 2] += nz; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}
