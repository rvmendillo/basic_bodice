// Match my face, higher quality (1.38.0, opt-in each time): the photo goes to a free public research server (Pixel3DMM,
// a Hugging Face Space), which answers with a 3D head (FLAME, as a GLB). Lined up with the photo on the eyes, the head's
// depth at each face point gives the 1:1 shape its profile (nose, brow, chin), which one photo on the phone cannot.
// Only when the user asks and confirms (constitution VI); the server's answer is read here and dropped.
export const SPACE = 'https://alexnasa-pixel3dmm.hf.space';
export const API = 'generate_results_and_mesh';
export const FLAME_VERTICES = 5023;
const EYEBALLS = [[3931, 4477], [4477, 5023]]; // FLAME's two eyeballs: vertex ranges [from, to)

const unreadable = () => new Error('The server\'s 3D face could not be read.');

/** A 4×4 column-major matrix from a glTF node (its matrix, or translation × rotation × scale). */
function nodeMatrix(n = {}) {
  if (Array.isArray(n.matrix) && n.matrix.length === 16) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
}

/** The first mesh of a GLB (binary glTF 2): { positions: Float32Array (xyz, its node's transform applied), indices: Uint32Array }. */
export function readGlb(buffer) {
  try {
    const dv = new DataView(buffer);
    if (dv.getUint32(0, true) !== 0x46546c67 || dv.getUint32(4, true) !== 2) throw unreadable();
    let off = 12, json = null, bin = null;
    while (off + 8 <= buffer.byteLength) {
      const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
      if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, off + 8, len)));
      else if (type === 0x004e4942) bin = { at: off + 8, len };
      off += 8 + len;
    }
    const prim = json.meshes[0].primitives[0];
    const read = (i, comps) => {
      const a = json.accessors[i], v = json.bufferViews[a.bufferView], n = a.count * comps, start = bin.at + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
      const size = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[a.componentType], stride = v.byteStride ?? size * comps, out = new Float64Array(n);
      const get = { 5126: (o) => dv.getFloat32(o, true), 5125: (o) => dv.getUint32(o, true), 5123: (o) => dv.getUint16(o, true), 5121: (o) => dv.getUint8(o) }[a.componentType];
      for (let e = 0; e < a.count; e++) for (let c = 0; c < comps; c++) out[e * comps + c] = get(start + e * stride + c * size);
      return out;
    };
    const p = read(prim.attributes.POSITION, 3), m = nodeMatrix(json.nodes?.find((x) => x.mesh === 0)), positions = new Float32Array(p.length);
    for (let i = 0; i < p.length; i += 3) for (let r = 0; r < 3; r++) positions[i + r] = m[r] * p[i] + m[4 + r] * p[i + 1] + m[8 + r] * p[i + 2] + m[12 + r];
    const indices = prim.indices == null ? Uint32Array.from({ length: p.length / 3 }, (_, i) => i) : Uint32Array.from(read(prim.indices, 1));
    if (!positions.length || indices.some((i) => i >= positions.length / 3)) throw unreadable();
    return { positions, indices };
  } catch (e) { throw Object.assign(unreadable(), { cause: e }); }
}

/** The 2D similarity taking points a0, a1 exactly onto b0, b1: { s, apply([x, y]) }. */
function twoPoint([a0, a1], [b0, b1]) {
  const ax = a1[0] - a0[0], ay = a1[1] - a0[1], bx = b1[0] - b0[0], by = b1[1] - b0[1], d = ax * ax + ay * ay || 1;
  const c = (ax * bx + ay * by) / d, sn = (ax * by - ay * bx) / d;
  return { s: Math.hypot(c, sn), apply: ([x, y]) => [c * (x - a0[0]) - sn * (y - a0[1]) + b0[0], sn * (x - a0[0]) + c * (y - a0[1]) + b0[1]] };
}

/**
 * The server head's depth at each photo point: the head ({ positions, indices }, metres, camera frame: x right, y up, the
 * face towards +z) is lined up with the photo on the eyes (FLAME's eyeball centres onto `eyes`, the photo's two eye
 * centres in pixels), seen from the camera (a depth buffer of its triangles, eyeballs left out), and read at each of `pts`
 * (pixels). Returns { depth: (number|null)[] in pixels, larger farther from the camera; null where the head does not cover
 * the point or the depth is far off (a mouth left open shows the inside of the head), coverage: share of points with a
 * depth, scale: pixels per metre, noseOff: how far the head's nearest point is from the photo's nose tip (point 1), as a
 * share of the distance between the eyes: large when the head did not line up }.
 */
export function headDepth(mesh, pts, eyes, { cells = 256 } = {}) {
  const P = mesh.positions;
  if (P.length !== FLAME_VERTICES * 3) throw new Error('The server did not answer with a face it can use.');
  const centre = ([a, b]) => { const c = [0, 0]; for (let v = a; v < b; v++) { c[0] += P[v * 3] / (b - a); c[1] -= P[v * 3 + 1] / (b - a); } return c; };
  const byX = (l) => [...l].sort((p, q) => p[0] - q[0]);
  const T = twoPoint(byX(EYEBALLS.map(centre)), byX(eyes));
  const V = P.length / 3, X = new Float64Array(V), Y = new Float64Array(V), Z = new Float64Array(V);
  for (let v = 0; v < V; v++) { const [x, y] = T.apply([P[v * 3], -P[v * 3 + 1]]); X[v] = x; Y[v] = y; Z[v] = -P[v * 3 + 2] * T.s; }
  // the depth buffer over the photo points (a margin round them), `cells` wide at most
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const width = Math.max(x1 - x0, 1), pad = 0.1 * Math.max(x1 - x0, y1 - y0, 1), step = Math.max(x1 - x0 + 2 * pad, y1 - y0 + 2 * pad) / cells;
  x0 -= pad; y0 -= pad;
  const W = Math.ceil((x1 + pad - x0) / step) + 1, H = Math.ceil((y1 + pad - y0) / step) + 1, zb = new Float64Array(W * H).fill(Infinity);
  const eye = (v) => v >= EYEBALLS[0][0];
  const I = mesh.indices;
  for (let t = 0; t + 2 < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    if (eye(a) || eye(b) || eye(c)) continue;
    const ax = (X[a] - x0) / step, ay = (Y[a] - y0) / step, bx = (X[b] - x0) / step, by = (Y[b] - y0) / step, cx = (X[c] - x0) / step, cy = (Y[c] - y0) / step;
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (!area) continue;
    const gx0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), gx1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx)));
    const gy0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))), gy1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy)));
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
      const w0 = ((bx - gx) * (cy - gy) - (by - gy) * (cx - gx)) / area, w1 = ((cx - gx) * (ay - gy) - (cy - gy) * (ax - gx)) / area, w2 = 1 - w0 - w1;
      if (w0 < -1e-9 || w1 < -1e-9 || w2 < -1e-9) continue;
      const z = w0 * Z[a] + w1 * Z[b] + w2 * Z[c], k = gy * W + gx;
      if (z < zb[k]) zb[k] = z;
    }
  }
  // each point: the depth of the nearest covered cell (the cell itself, else its neighbours)
  const depth = pts.map(([x, y]) => {
    const gx = Math.round((x - x0) / step), gy = Math.round((y - y0) / step);
    let best = Infinity, dist = Infinity;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const qx = gx + dx, qy = gy + dy, d = dx * dx + dy * dy;
      if (qx < 0 || qy < 0 || qx >= W || qy >= H || !Number.isFinite(zb[qy * W + qx]) || d >= dist) continue;
      best = zb[qy * W + qx]; dist = d;
    }
    return Number.isFinite(best) ? best : null;
  });
  // far off: deeper than the face is wide behind the middle of the face points (the inside of the head, seen through the mouth)
  const known = depth.filter((d) => d != null).sort((p, q) => p - q), mid = known[Math.floor(known.length / 2)] ?? 0;
  const out = depth.map((d) => (d != null && d - mid < 0.5 * width ? d : null));
  // the head's nearest point to the camera, from the nose tip (point 1), as a share of the distance between the eyes
  let near = Infinity, nx = 0, ny = 0;
  for (let k = 0; k < zb.length; k++) if (zb[k] < near) { near = zb[k]; nx = x0 + (k % W) * step; ny = y0 + Math.floor(k / W) * step; }
  const eyeGap = Math.hypot(eyes[1][0] - eyes[0][0], eyes[1][1] - eyes[0][1]) || 1, nose = pts[1] ?? pts[0];
  return { depth: out, coverage: out.filter((d) => d != null).length / (pts.length || 1), scale: T.s, noseOff: Number.isFinite(near) ? Math.hypot(nx - nose[0], ny - nose[1]) / eyeGap : Infinity };
}

/**
 * The 1:1 shape's depth targets (y in metres, the front being -y; null where unknown) from the head's `depth` at the photo's
 * face points `pts` (pixels, larger farther): turned back by the head's own turn (`matrix`, MediaPipe's facial
 * transformation, column-major 4×4, or null for none), `k` metres per pixel (the photo onto the body), placed at the
 * fitted face's own mean depth (`fittedY`, the depth of each face point on the body).
 */
export function profileTargets(depth, pts, matrix, k, fittedY) {
  const P = pts.map(([x, y], i) => (depth[i] == null ? null : [x, -y, -depth[i]])), known = P.filter(Boolean); // the camera's frame: y up, z towards it
  if (!known.length) return P.map(() => null);
  const c = [0, 1, 2].map((a) => known.reduce((s, p) => s + p[a], 0) / known.length);
  const zAxis = matrix?.length === 16 ? [matrix[8], matrix[9], matrix[10]] : [0, 0, 1], n = Math.hypot(...zAxis) || 1; // the face's own front, in the camera's frame
  const ys = P.map((p) => (p ? (-(zAxis[0] * (p[0] - c[0]) + zAxis[1] * (p[1] - c[1]) + zAxis[2] * (p[2] - c[2])) / n) * k : null));
  let off = 0, m = 0;
  ys.forEach((y, i) => { if (y != null) { off += fittedY[i] - y; m++; } });
  return ys.map((y) => (y == null ? null : y + off / m));
}

/** A message the person can act on, for an error of the server or the way to it. */
export function serverMessage(e) {
  const m = String(e?.message ?? e ?? '');
  if (/quota|ZeroGPU/i.test(m)) return 'The free server\'s daily allowance is used up. Add your free Hugging Face token (it brings a daily allowance of its own), or try again tomorrow.';
  if (/^HTTP 40[13]$/.test(m)) return 'Hugging Face refused the token: check it, or leave it empty.';
  if (/^HTTP 429$/.test(m) || /queue is full|too many/i.test(m)) return 'The free server is busy: try again in a few minutes.';
  if (/^HTTP \d+$/.test(m)) return `The free server answered with an error (${m.slice(5)}): try again later.`;
  if (e?.name === 'TypeError' || /fetch|network/i.test(m)) return 'The free server could not be reached: check the internet connection.';
  return m || 'The free server could not make a 3D face from this photo.';
}

/**
 * Ask the server for the 3D head of `image` (a Blob, already without its metadata): upload it, join the server's queue,
 * follow it (`onStatus(text)`), then fetch the GLB it made. `token`: a Hugging Face access token, sent as a Bearer
 * token (the server's daily allowance is per account). Returns the GLB as an ArrayBuffer; throws with a message from
 * serverMessage.
 */
export async function serverHead(image, { token = '', onStatus = () => {}, fetchFn = (...a) => fetch(...a), signal } = {}) {
  const auth = token ? { Authorization: `Bearer ${token}` } : {};
  const ask = async (url, init = {}) => {
    const r = await fetchFn(url, { ...init, headers: { ...auth, ...init.headers }, signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r;
  };
  try {
    const config = await (await ask(`${SPACE}/config`)).json();
    const dep = config.dependencies?.find((d) => d.api_name === API);
    if (!dep) throw new Error('The free server has changed: this option needs an app update.');
    onStatus('Uploading the photo…');
    const form = new FormData(); form.append('files', image, 'face.jpg');
    const [path] = await (await ask(`${SPACE}/gradio_api/upload`, { method: 'POST', body: form })).json();
    const session = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
    await ask(`${SPACE}/gradio_api/queue/join`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: [{ path, meta: { _type: 'gradio.FileData' }, orig_name: 'face.jpg' }, null], fn_index: dep.id, trigger_id: dep.targets?.[0]?.[0] ?? null, session_hash: session, event_data: null }) });
    const stream = (await ask(`${SPACE}/gradio_api/queue/data?session_hash=${session}`)).body.getReader();
    let buf = '', done = null;
    for (let part = await stream.read(); !done && !part.done; part = await stream.read()) {
      buf += new TextDecoder().decode(part.value, { stream: true });
      let cut;
      while (!done && (cut = buf.indexOf('\n\n')) >= 0) {
        const line = buf.slice(0, cut).split('\n').find((l) => l.startsWith('data: ')); buf = buf.slice(cut + 2);
        const msg = line ? JSON.parse(line.slice(6)) : {};
        if (msg.msg === 'estimation') onStatus(msg.rank ? `In the free server's queue: ${msg.rank} ahead…` : 'Next in the free server\'s queue…');
        else if (msg.msg === 'process_starts') onStatus('The free server is making your 3D face (about a minute)…');
        else if (msg.msg === 'process_completed') done = msg;
      }
    }
    stream.cancel().catch(() => {});
    if (!done) throw new Error('The free server stopped answering: try again.');
    if (!done.success) throw new Error(done.output?.error || done.title || 'The free server could not make a 3D face from this photo.');
    const glb = (done.output?.data ?? []).find((d) => /\.glb$/i.test(d?.url ?? d?.path ?? ''));
    if (!glb) throw new Error(/❌/.test(String(done.output?.data?.[0] ?? '')) ? 'The free server found no face in this photo.' : 'The free server could not make a 3D face from this photo.');
    onStatus('Reading the 3D face…');
    const url = glb.url && new URL(glb.url).origin === SPACE ? glb.url : `${SPACE}/gradio_api/file=${glb.path}`; // the token goes to the server only
    return await (await ask(url)).arrayBuffer();
  } catch (e) { throw new Error(serverMessage(e), { cause: e }); }
}
