// The 3D view's person: Anny's female or male body (scripts/avatar.py), shaped to the profile's measurements and, when
// matched, to a face; with MakeHuman's CC0 eyes, eyebrows, eyelashes and hair bound to it. Pure: no WebGL here.
// Coordinates: metres, Z up, front towards -Y.

const IN = 2.54; // cm per inch
/** The measurements the body is shaped to (inches in the app, centimetres in the file). */
export const SHAPED = ['bust', 'waist', 'hip', 'backWaistLength'];
export const SEXES = Object.freeze(['female', 'male']);

/** A v2 file (avatar.bin, parts.bin, hair-*.bin): its header and its chunks by name, as typed arrays. */
export function readChunks(buf) {
  const n = new DataView(buf).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const types = { int8: Int8Array, uint8: Uint8Array, int16: Int16Array, uint16: Uint16Array, uint32: Uint32Array };
  let at = 4 + n;
  const chunks = {};
  for (const c of header.chunks) {
    const T = types[c.type], bytes = c.count * T.BYTES_PER_ELEMENT;
    chunks[c.name] = new T(buf.slice(at, at + bytes));
    at += bytes + ((4 - (bytes % 4)) % 4);
  }
  return { header, chunks };
}

/**
 * What to draw of the body: its skin. The mesh also has plain eyeballs and a tongue, pieces of their own that the skin's
 * texture would paint skin-coloured: the textured ones (parts.bin, mouth.bin) are drawn in their place.
 */
function skinTriangles(indices, tri, arm) {
  const of = Uint32Array.from(arm, (_, v) => v), piece = (v) => { while (of[v] !== v) v = of[v] = of[of[v]]; return v; };
  for (let i = 0; i < indices.length; i += 3) for (const j of [i + 1, i + 2]) of[piece(indices[j])] = piece(indices[i]);
  const body = piece(arm.indexOf(1)); // the piece with the arms
  return tri.filter((_, i) => piece(indices[i - (i % 3)]) === body);
}
/** The eyeballs' triangles, and those of the clear shell over them (the cornea), which has the texture's black dot. */
export function eyeTriangles({ uv, tri }) {
  const clear = (_, i) => { const v = tri[i - (i % 3)]; return uv[v * 2] > 0.87 && uv[v * 2 + 1] < 0.13; };
  return { ball: tri.filter((v, i) => !clear(v, i)), cornea: tri.filter(clear) };
}

/** A file's whole numbers as positions: fn(number, place). A plain loop: Float32Array.from with a function is ten times slower, and a body has two million of them. */
const floats = (from, fn) => { const out = new Float32Array(from.length); for (let i = 0; i < from.length; i++) out[i] = fn(from[i], i); return out; };
/** A box's corners lo, hi: a whole number of -32767..32767 is a place between them. */
const between = (lo, hi) => (q, i) => lo[i % 3] + ((q + 32767) / 65534) * (hi[i % 3] - lo[i % 3]);
const target = (chunks, name, scale) => ({ ids: chunks[`${name}.ids`], deltas: floats(chunks[`${name}.d`], (d) => d * scale) });
/**
 * avatar.bin -> { header, base: { female, male } (Float32Array positions), indices (triangles over positions), arm,
 * render: { map, uv, tri, skin } (one render vertex per position and texture coordinate; skin: the triangles to draw),
 * targets: { female: [], male: [] }, face: [] }.
 */
export function parseAvatar(buf) {
  const { header, chunks } = readChunks(buf), [lo, hi] = header.box, V = header.vertices;
  const female = floats(chunks.female, between(lo, hi));
  const male = Float32Array.from(female), md = target(chunks, 'male', header.maleScale);
  md.ids.forEach((v, i) => { for (let k = 0; k < 3; k++) male[v * 3 + k] += md.deltas[i * 3 + k]; });
  const { map, uv, tri } = chunks, indices = Uint32Array.from(tri, (r) => map[r]);
  const targets = { female: [], male: [] };
  for (const t of header.targets) targets[t.body].push({ name: t.name, effect: t.effect, ...target(chunks, `${t.body}.${t.name}`, t.scale) });
  return {
    header, base: { female, male }, kids: null, arm: chunks.arm, indices,
    render: { map, uv: floats(uv, (u) => u / 65535), tri, skin: skinTriangles(indices, tri, chunks.arm) },
    targets, face: header.face.map((f) => ({ name: f.name, ...target(chunks, `face.${f.name}`, f.scale) })), vertices: V,
  };
}

/** The body's own measurements and landmark heights (female or male; a child's with `kid`: toddler, children or junior). */
export const bodyInfo = (avatar, sex = 'female', kid = null) => (kid ? avatar.header.kids[sex][kid] : avatar.header.bodies[sex]);

const pick = (avatar, sex, key, x) => avatar.targets[sex].find((t) => t.name === `${key}${x > 0 ? '+' : '-'}`);
/** Every measurement (cm) the body has with these signed weights ({ bust: 0.4, weight: -0.2, … }). */
export function measuresWith(avatar, weights, sex = 'female') {
  const out = { ...bodyInfo(avatar, sex).measures };
  for (const [key, x] of Object.entries(weights)) {
    if (!x) continue;
    const t = pick(avatar, sex, key, x);
    for (const k of SHAPED) out[k] += t.effect[k] * Math.abs(x);
  }
  return out;
}

/**
 * Signed weights for each target so the body has the measurements `want` (inches): coordinate descent on the squared
 * error, each weight within [-1.5, 2.5]. The overall `weight` target is used only as much as the local ones cannot reach.
 * On the male body the bust measurement is the chest.
 */
export function solveWeights(avatar, want, sex = 'female') {
  const goal = Object.fromEntries(SHAPED.map((k) => [k, want[k] * IN]));
  const keys = [...SHAPED, 'weight'], x = Object.fromEntries(keys.map((k) => [k, 0]));
  const err = () => { const m = measuresWith(avatar, x, sex); return SHAPED.reduce((s, k) => s + (m[k] - goal[k]) ** 2, 0) + 0.5 * x.weight ** 2; };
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

const add = (out, t, w) => { for (let i = 0; i < t.ids.length; i++) { const v = t.ids[i] * 3; for (let k = 0; k < 3; k++) out[v + k] += t.deltas[i * 3 + k] * w; } };
/**
 * The body's positions with measurement weights and face weights ({ name: -1..1 }); then, last, the 1:1 face offsets
 * `exact` ({ ids, dx, dz, dy? }, js/facefit.js exactFace) if given.
 */
export function morph(avatar, weights, { sex = 'female', face = {}, exact = null, kid = null } = {}) {
  if (kid && !avatar.kids?.[sex]?.[kid]) throw new RangeError(`No ${kid} body.`);
  const out = Float32Array.from(kid ? avatar.kids[sex][kid] : avatar.base[sex]);
  if (!kid) for (const [key, x] of Object.entries(weights)) if (x) add(out, pick(avatar, sex, key, x), Math.abs(x)); // the adult's measurements (a child is the size's own body)
  for (const t of avatar.face) if (face[t.name]) add(out, t, face[t.name]);
  for (const t of avatar.faceExtra ?? []) if (face[t.name]) add(out, t, face[t.name]); // the sliders' other face changes (story 10.6)
  if (exact) for (let i = 0; i < exact.ids.length; i++) { out[exact.ids[i] * 3] += exact.dx[i]; out[exact.ids[i] * 3 + 1] += exact.dy?.[i] ?? 0; out[exact.ids[i] * 3 + 2] += exact.dz[i]; }
  return out;
}

/** assets/arkit.bin (scripts/arkit-shapes.py, made in Blender): the 52 ARKit face shapes, [{ name, ids, deltas }]. */
/**
 * assets/avatar-kids.bin (scripts/avatar-age.py): the children's bodies, the same mesh at a child's age, for the Kids
 * styles. Kept apart so the 3D view opens as fast as before; loaded when a Kids style is first shown. Adds
 * avatar.kids[sex][group] (positions) and avatar.header.kids.
 */
export function addKids(avatar, buf) {
  const { header, chunks } = readChunks(buf), [lo, hi] = header.box, kids = {};
  for (const [sex, groups] of Object.entries(header.kids)) {
    kids[sex] = {};
    for (const g of Object.keys(groups)) kids[sex][g] = floats(chunks[`kid.${sex}.${g}`], between(lo, hi));
  }
  avatar.kids = kids; avatar.header = { ...avatar.header, kids: header.kids };
  return avatar;
}
export function parseFaceExtra(buf) { // assets/face-extra.bin (story 10.6): every other face change, for the sliders
  const { header, chunks } = readChunks(buf);
  return header.face.map((f) => ({ name: f.name, ...target(chunks, `face.${f.name}`, f.scale) }));
}
export function parseShapes(buf) {
  const { header, chunks } = readChunks(buf);
  return header.shapes.map((s) => ({ name: s.name, ...target(chunks, s.name, s.scale) }));
}
/** The ARKit shape names, as ARKit's ARFaceAnchor and MediaPipe's face blendshapes name them. */
export const ARKIT = Object.freeze(['eyeBlinkLeft', 'eyeLookDownLeft', 'eyeLookInLeft', 'eyeLookOutLeft', 'eyeLookUpLeft', 'eyeSquintLeft', 'eyeWideLeft',
  'eyeBlinkRight', 'eyeLookDownRight', 'eyeLookInRight', 'eyeLookOutRight', 'eyeLookUpRight', 'eyeSquintRight', 'eyeWideRight',
  'jawForward', 'jawLeft', 'jawRight', 'jawOpen', 'mouthClose', 'mouthFunnel', 'mouthPucker', 'mouthLeft', 'mouthRight',
  'mouthSmileLeft', 'mouthSmileRight', 'mouthFrownLeft', 'mouthFrownRight', 'mouthDimpleLeft', 'mouthDimpleRight',
  'mouthStretchLeft', 'mouthStretchRight', 'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper',
  'mouthPressLeft', 'mouthPressRight', 'mouthLowerDownLeft', 'mouthLowerDownRight', 'mouthUpperUpLeft', 'mouthUpperUpRight',
  'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'cheekPuff', 'cheekSquintLeft',
  'cheekSquintRight', 'noseSneerLeft', 'noseSneerRight', 'tongueOut']);
/** Expressions as ARKit shape weights (the same in the native app, FaceKit EXPRESSIONS). */
export const EXPRESSIONS = Object.freeze({
  neutral: {},
  smile: { mouthSmileLeft: 0.8, mouthSmileRight: 0.8, cheekSquintLeft: 0.4, cheekSquintRight: 0.4, eyeSquintLeft: 0.2, eyeSquintRight: 0.2 },
  laugh: { mouthSmileLeft: 1, mouthSmileRight: 1, jawOpen: 0.45, cheekSquintLeft: 0.7, cheekSquintRight: 0.7, eyeSquintLeft: 0.5, eyeSquintRight: 0.5 },
  surprised: { browInnerUp: 0.9, browOuterUpLeft: 0.8, browOuterUpRight: 0.8, eyeWideLeft: 0.9, eyeWideRight: 0.9, jawOpen: 0.4 },
  frown: { mouthFrownLeft: 0.8, mouthFrownRight: 0.8, browDownLeft: 0.4, browDownRight: 0.4, mouthPressLeft: 0.3, mouthPressRight: 0.3 },
  angry: { browDownLeft: 1, browDownRight: 1, noseSneerLeft: 0.6, noseSneerRight: 0.6, eyeSquintLeft: 0.5, eyeSquintRight: 0.5, mouthFrownLeft: 0.5, mouthFrownRight: 0.5 },
  wink: { eyeBlinkLeft: 1, mouthSmileLeft: 0.5, cheekSquintLeft: 0.5 },
  pout: { mouthPucker: 0.8, mouthFunnel: 0.3, browInnerUp: 0.3 },
});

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

/** Body positions spread to the render vertices (one per texture coordinate), for drawing. */
export function renderPositions(avatar, pos) {
  const { map } = avatar.render, out = new Float32Array(map.length * 3);
  for (let r = 0; r < map.length; r++) { out[r * 3] = pos[map[r] * 3]; out[r * 3 + 1] = pos[map[r] * 3 + 1]; out[r * 3 + 2] = pos[map[r] * 3 + 2]; }
  return out;
}

// ---------- the base garment ----------
// Everyone in the 3D view wears one under what is draped: no body is shown without it (story 12.2).
const ease = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); }; // 0 to 1, smoothly
/**
 * How far a place on the woman's own shape is inside each one's edge (metres; negative: outside it). x: to her side, y: to her
 * back, z: up (the bust 0.33, the waist 0.16, where the legs part -0.11); `arm`: a place on her arms or shoulders.
 */
const WEARS = Object.freeze({
  child: (x, y, z, arm) => Math.min(z + 0.175, 0.485 - z, Math.max(0.425 - z, Math.hypot(x, y + 0.01) - 0.07), // a top without sleeves, closed to the neck, and shorts to the middle of the thigh
    Math.max(0.09 - Math.abs(x), (Math.hypot((y + 0.01) / 0.06, (z - 0.395) / 0.075) - 1) * 0.06), arm ? 0.15 - Math.abs(x) : 1),
  woman: (x, y, z, arm) => (arm ? -1 : Math.min(0.318 - z + (y < 0 ? 0.03 * ease((0.125 - Math.abs(x)) / 0.04) : 0), // in one piece without straps, cut like a leotard: it stays out of a low neckline
    z + 0.155 - 1.15 * Math.max(0, Math.abs(x) - 0.03) + (y > 0 ? 0.025 : 0))),
  man: (x, y, z, arm) => (arm ? -1 : Math.min(0.125 - z, z + 0.175)), // shorts
});
/**
 * The plain base garment of a person at `pos` (with the body's `norms`): all bodies share one mesh, so its edge is worked out
 * on the woman's own shape and covers the same places on each of them. `wears`: 'woman', 'man', or 'child', which covers the
 * most and is what anyone else gets. Returns { positions, normals }: its triangles, a millimetre off the skin and cut along
 * the edge; and { skin }: the skin's triangles that are left to draw, for under the garment there are none.
 */
export function dressed(avatar, pos, norms, wears = 'child') {
  const { map, skin } = avatar.render, on = avatar.base.female, edge = WEARS[wears] ?? WEARS.child, OFF = 0.001, HEM = 0.005;
  const inside = Float32Array.from({ length: avatar.vertices }, (_, v) => edge(on[v * 3], on[v * 3 + 1], on[v * 3 + 2], avatar.arm[v]));
  const P = [], N = [], left = [];
  const put = ([a, b, t]) => { for (let k = 0; k < 3; k++) { const na = norms[a * 3 + k], nb = norms[b * 3 + k]; P.push((pos[a * 3 + k] + na * OFF) * (1 - t) + (pos[b * 3 + k] + nb * OFF) * t); N.push(na * (1 - t) + nb * t); } };
  for (let i = 0; i < skin.length; i += 3) {
    const v = [map[skin[i]], map[skin[i + 1]], map[skin[i + 2]]], s = v.map((x) => inside[x]);
    if (Math.min(...s) < HEM) left.push(skin[i], skin[i + 1], skin[i + 2]); // not wholly under it
    const at = []; // the corners of what is inside: [from, to, how far between]
    for (let k = 0; k < 3; k++) {
      const n = (k + 1) % 3;
      if (s[k] > 0) at.push([v[k], v[k], 0]);
      if (s[k] > 0 !== s[n] > 0) at.push([v[k], v[n], s[k] / (s[k] - s[n])]);
    }
    for (let k = 2; k < at.length; k++) for (const c of [at[0], at[k - 1], at[k]]) put(c);
  }
  return { positions: Float32Array.from(P), normals: Float32Array.from(N), skin: Uint32Array.from(left) };
}

/** parts.bin or hair-*.bin -> { <name>: { anchor, offset (metres), uv, tri } }. */
export function parseParts(buf) {
  const { header, chunks } = readChunks(buf), names = header.parts ?? [null];
  return Object.fromEntries(names.map((n) => {
    const p = (k) => chunks[n ? `${n}.${k}` : k];
    return [n ?? header.hair, { anchor: p('anchor'), offset: floats(p('offset'), (d) => d / 10000),
      uv: floats(p('uv'), (u) => u / 65535), tri: p('tri') }];
  }));
}
/** A part's positions on a body: each vertex at its anchor body vertex, plus its offset. */
export function placePart(part, pos) {
  const out = new Float32Array(part.anchor.length * 3);
  for (let i = 0; i < part.anchor.length; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = pos[part.anchor[i] * 3 + k] + part.offset[i * 3 + k];
  return out;
}
