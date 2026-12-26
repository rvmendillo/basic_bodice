// Match my face: the fit, the checker, the colours, and the worker. Faces here are made from the avatar itself
// (never a real person): its landmarks with known face weights, moved, turned and scaled as a photo would be.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseAvatar, parseShapes, morph } from '../js/avatar.js';
import { fitFace, frontOf, similarity, solve, headPose, sampleColour, sampleLook, REGIONS, GOOD, exactFace, applyExact, packExact, unpackExact, faceChecks, targetDeltas, withShapes, EXPRESSION_FIT } from '../js/facefit.js';

const read = (f) => { const b = readFileSync(new URL(`../assets/${f}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const avatar = parseAvatar(read('avatar.bin'));
const { ids } = JSON.parse(readFileSync(new URL('../assets/face-landmarks.json', import.meta.url), 'utf8'));
const base = frontOf(avatar.base.female, ids);
const deltas = avatar.face.map((t) => { const at = new Map(); t.ids.forEach((v, i) => at.set(v, i)); return ids.map((v) => (at.has(v) ? [t.deltas[at.get(v) * 3], -t.deltas[at.get(v) * 3 + 2]] : [0, 0])); });
const photoOf = (face, { th = 0.08, s = 2400, dx = 300, dy = 500 } = {}) => frontOf(morph(avatar, {}, { face }), ids)
  .map(([x, y]) => [s * (Math.cos(th) * x - Math.sin(th) * y) + dx, s * (Math.sin(th) * x + Math.cos(th) * y) + dy]);

test('the landmark map: 478 MediaPipe points on body vertices, eyes apart, regions inside it', () => {
  assert.equal(ids.length, 478);
  assert.ok(ids.every((v) => Number.isInteger(v) && v >= 0 && v < avatar.vertices));
  assert.ok(Math.abs(base[33][0] - base[263][0]) > 0.06, 'the eye corners are apart');
  assert.ok(Object.values(REGIONS).flat().every((i) => i < 478));
});

test('a face made with other weights, moved, turned and scaled as in a photo, is matched: Good, under 1%', () => {
  const face = Object.fromEntries(avatar.face.map((t, k) => [t.name, k % 3 === 0 ? 0.6 : k % 3 === 1 ? -0.4 : 0]));
  const r = fitFace({ points: photoOf(face), matrix: null }, base, deltas);
  assert.ok(r.before > r.after * 3, `before ${r.before}, after ${r.after}`);
  assert.ok(r.after < 0.01, `after ${r.after}`);
  assert.equal(r.verdict, 'Good');
  assert.deepEqual(Object.keys(r.regions), Object.keys(REGIONS));
  assert.ok(r.weights.every((w) => w >= -1 && w <= 1) && r.weights.length === 30);
  assert.deepEqual(r.hints, []);
  const same = fitFace({ points: photoOf({}, { th: 0 }) }, base, deltas);
  assert.ok(same.before < 1e-6 && same.after < 1e-6, 'the avatar\'s own face: nothing to change');
});

test('the checker: Fair and Poor by the error; a turned head is Poor with a hint', () => {
  const noisy = (amp) => photoOf({}).map(([x, y], i) => [x + amp * Math.sin(i * 1.7), y + amp * Math.cos(i * 2.3)]);
  const fair = fitFace({ points: noisy(12) }, base, deltas), poor = fitFace({ points: noisy(20) }, base, deltas);
  assert.equal(fair.verdict, 'Fair', String(fair.after)); assert.ok(fair.hints[0].startsWith('A sharper'));
  assert.equal(poor.verdict, 'Poor', String(poor.after));
  const turn = 30 * Math.PI / 180, m = [Math.cos(turn), 0, -Math.sin(turn), 0, 0, 1, 0, 0, Math.sin(turn), 0, Math.cos(turn), 0, 0, 0, 0, 1];
  const turned = fitFace({ points: photoOf({}), matrix: m }, base, deltas);
  assert.equal(turned.verdict, 'Poor'); assert.equal(turned.hints[0], 'Face the camera, head level.');
  assert.ok(Math.abs(Math.abs(turned.pose.yaw) - 30) < 0.01);
});

test('maths: similarity, the linear solver, head pose from landmarks', () => {
  const a = [[0, 0], [1, 0], [0, 1]], t = similarity(a, a.map(([x, y]) => [2 * -y + 5, 2 * x - 1]));
  assert.deepEqual(t.apply([1, 1]).map((v) => Math.round(v * 1e6) / 1e6), [3, 1]);
  assert.deepEqual(solve([[2, 1], [1, 3]], [3, 5]).map((v) => Math.round(v * 1e9) / 1e9), [0.8, 1.4]);
  assert.deepEqual(solve([[0, 1], [1, 0]], [2, 3]), [3, 2], 'pivots');
  const pts = []; pts[33] = [0, 0]; pts[263] = [2, 0]; pts[1] = [1, 1];
  assert.deepEqual(headPose(pts, null), { yaw: 0, pitch: 0, roll: 0 });
  pts[1] = [0.5, 1]; assert.ok(headPose(pts).yaw < -5, 'nose off-centre: turned');
});

test('colours from the photo: skin from the cheeks, hair above the forehead unless it is skin, the irises', () => {
  const w = 40, h = 40, px = new Uint8ClampedArray(w * h * 4);
  const fill = (x0, y0, x1, y1, [r, g, b]) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) px.set([r, g, b, 255], (y * w + x) * 4); };
  fill(0, 0, 40, 40, [200, 150, 120]); fill(0, 0, 40, 12, [40, 30, 20]); fill(18, 20, 22, 24, [60, 90, 140]);
  const pts = Array.from({ length: 478 }, () => [20, 25]);
  pts[10] = [20, 14]; pts[152] = [20, 38]; pts[468] = [20, 22]; pts[473] = [20, 22];
  const look = sampleLook(px, w, h, pts);
  assert.deepEqual(look, { skin: '#c89678ff', hairColor: '#281e14ff', eyes: '#3c5a8cff' });
  fill(0, 0, 40, 12, [200, 150, 120]);
  assert.equal(sampleLook(px, w, h, pts).hairColor, undefined, 'bald or hair pulled back: the hair colour is left as it is');
  assert.equal(sampleColour(px, w, h, [[-50, -50]]), null);
  assert.ok(sampleLook(px, w, h, pts.slice(0, 468)).eyes, 'without iris points, the eyelids are sampled');
  assert.ok(GOOD === 0.04);
});

test('the face worker: loads MediaPipe once, returns the faces, lets the photo go, and reports errors', async () => {
  const sent = [], closed = [], loaded = [];
  let made = 0, segs = 0;
  globalThis.MPVision = {
    FilesetResolver: { forVisionTasks: async (base) => ({ base }) },
    ImageSegmenter: { createFromOptions: async () => { segs++; return { segment: () => ({ categoryMask: { width: 2, height: 1, getAsUint8Array: () => new Uint8Array([1, 0]) }, close: () => closed.push('mask') }) }; } },
    FaceLandmarker: { createFromOptions: async () => { made++; return { detect: (img) => { if (img.bad) throw new Error('bad image'); return { faceLandmarks: [[{ x: 0.5, y: 0.4, z: 0 }]], facialTransformationMatrixes: [{ data: new Float32Array(16) }] }; } }; } },
  };
  globalThis.self = { location: { href: 'https://x.example/app/js/faceworker.js' }, postMessage: (m) => sent.push(m) };
  globalThis.importScripts = (u) => loaded.push(u);
  try {
    await import('../js/faceworker.js');
    assert.deepEqual(loaded, ['https://x.example/app/vendor/mediapipe/vision.js']);
    const image = { close: () => closed.push(1) };
    await globalThis.self.onmessage({ data: { image } });
    await globalThis.self.onmessage({ data: { image } });
    assert.equal(made, 1);
    assert.deepEqual(sent[0].faces[0].points, [[0.5, 0.4, 0]]);
    assert.equal(sent[0].faces[0].matrix.length, 16);
    assert.equal(sent[0].hair, null, 'no hair mask unless asked');
    await globalThis.self.onmessage({ data: { image, hair: true } });
    await globalThis.self.onmessage({ data: { image, hair: true } });
    assert.equal(segs, 1);
    assert.deepEqual({ ...sent.at(-1).hair, mask: [...sent.at(-1).hair.mask] }, { mask: [1, 0], w: 2, h: 1 });
    await globalThis.self.onmessage({ data: { image: { bad: true, close: () => closed.push(1) } } });
    assert.equal(sent.at(-1).error, 'bad image');
    assert.equal(closed.filter((c) => c === 1).length, 5, 'the photo is closed every time, even after an error');
  } finally { delete globalThis.MPVision; delete globalThis.self; delete globalThis.importScripts; }
});

// 1:1: after the fit, the head warped so every face point lands on the photo's (front view), and its geometry checked
const ids468 = ids.slice(0, 468);
const fitted = (face) => {
  const photo = photoOf(face), r = fitFace({ points: photo, matrix: null }, base, deltas);
  const pos = morph(avatar, {}, { face: Object.fromEntries(avatar.face.map((t, i) => [t.name, r.weights[i]])) });
  const t = similarity(photo.slice(0, 468), frontOf(pos, ids468));
  return { pos, targets: photo.slice(0, 468).map(t.apply) };
};
const other = Object.fromEntries(avatar.face.map((t, k) => [t.name, k % 3 === 0 ? 0.6 : k % 3 === 1 ? -0.4 : 0]));

test('1:1: every face point lands on its target to 1e-4 m, vertices over 3 cm away unchanged, all face checks pass', () => {
  const { pos, targets } = fitted(other), t0 = performance.now();
  const e = exactFace(pos, avatar.indices, ids468, targets), ms = performance.now() - t0;
  const out = applyExact(Float32Array.from(pos), e), front = frontOf(out, ids468);
  const shared = new Map(); ids468.forEach((v) => shared.set(v, (shared.get(v) ?? 0) + 1));
  ids468.forEach((v, i) => { if (shared.get(v) === 1) assert.ok(Math.hypot(front[i][0] - targets[i][0], front[i][1] - targets[i][1]) < 1e-4, `point ${i}`); });
  assert.ok(e.ids.length > 1000 && ms < 5000, `${e.ids.length} moved in ${ms} ms`);
  const moved = new Set(e.ids), centres = [...new Set(ids468)];
  for (let v = 0; v < avatar.vertices; v += 7) {
    const d = Math.min(...centres.map((c) => Math.hypot(pos[v * 3] - pos[c * 3], pos[v * 3 + 1] - pos[c * 3 + 1], pos[v * 3 + 2] - pos[c * 3 + 2])));
    if (d > 0.03) assert.ok(!moved.has(v), `vertex ${v}`);
  }
  assert.equal(out[1], pos[1], 'depth kept');
  const checks = faceChecks(pos, out, avatar.indices, ids468, targets);
  assert.deepEqual(checks.map((c) => c.id), ['landmarks', 'flipped', 'outline', 'smooth', 'neck']);
  assert.ok(checks.every((c) => c.ok), JSON.stringify(checks));
  assert.ok(Number(/worst ([\d.]+) mm/.exec(checks[0].detail)[1]) < 0.1);
  assert.equal(applyExact(pos, null), pos);
  assert.deepEqual(morph(avatar, {}, { face: Object.fromEntries(avatar.face.map((t) => [t.name, 0])), exact: e }), applyExact(morph(avatar, {}), e), 'morph applies the offsets last');
});

test('1:1 with a profile (1.38.0): each face point also at its depth, the rest of the head unchanged; checked', () => {
  const { pos, targets } = fitted(other);
  // a made-up profile: the nose and the chin forward, the cheeks back (pixels of no photo: metres here), one point unknown
  const depth = ids468.map((v, i) => (i === 5 ? null : pos[v * 3 + 1] + 0.004 * Math.sin(i)));
  const e = exactFace(pos, avatar.indices, ids468, targets, { depth }), out = applyExact(Float32Array.from(pos), e);
  const shared = new Map(); ids468.forEach((v) => shared.set(v, (shared.get(v) ?? 0) + 1));
  ids468.forEach((v, i) => { if (shared.get(v) === 1 && depth[i] != null) assert.ok(Math.abs(out[v * 3 + 1] - depth[i]) < 1e-4, `point ${i} depth`); });
  if (shared.get(ids468[5]) === 1) assert.ok(Math.abs(out[ids468[5] * 3 + 1] - pos[ids468[5] * 3 + 1]) < 1e-9, 'no depth for it: its depth kept');
  assert.equal(e.dy.length, e.ids.length);
  const checks = Object.fromEntries(faceChecks(pos, out, avatar.indices, ids468, targets, depth).map((c) => [c.id, c]));
  assert.ok(checks.profile.ok && checks.landmarks.ok && checks.neck.ok && checks.smooth.ok, JSON.stringify(checks));
  assert.match(checks.profile.detail, /^\d+ face points, worst [\d.]+ mm$/);
  const off = Object.fromEntries(faceChecks(pos, out, avatar.indices, ids468, targets, depth.map((y) => (y == null ? y : y + 0.01))).map((c) => [c.id, c]));
  assert.equal(off.profile.ok, false, 'a profile 1 cm away fails');
  assert.deepEqual(morph(avatar, {}, { face: Object.fromEntries(avatar.face.map((t) => [t.name, 0])), exact: e }), applyExact(morph(avatar, {}), e), 'morph moves the depth too');
  const back = unpackExact(packExact(e));
  assert.ok(back.dy.every((d, i) => Math.abs(d - e.dy[i]) <= 1e-5), 'the depth kept in the packed shape');
});

test('1:1: two face points on one vertex are averaged and the system stays solvable', () => {
  const { pos, targets } = fitted(other);
  const two = [ids468[1], ids468[1], ids468[33]], tg = [[targets[1][0] + 0.002, targets[1][1]], [targets[1][0] - 0.002, targets[1][1]], targets[33]];
  const e = exactFace(pos, avatar.indices, two, tg), out = applyExact(Float32Array.from(pos), e), f = frontOf(out, two);
  assert.ok(Math.hypot(f[0][0] - targets[1][0], f[0][1] - targets[1][1]) < 1e-4, 'the average of the two');
  assert.ok(e.dx.every(Number.isFinite));
  const skip = exactFace(pos, avatar.indices, two, [tg[0], null, tg[2]]);
  assert.ok(skip.ids.length > 0, 'a missing target is skipped');
  assert.equal(exactFace(pos, avatar.indices, two, [null, null, null]).ids.length, 0, 'no targets: nothing moves');
});

test('1:1: offsets packed (int16, 1/100 mm) and unpacked to 1e-5 m', () => {
  const e = { ids: Uint32Array.from([3, 70000, 9]), dx: Float32Array.from([0.0123456, -0.004, 1]), dz: Float32Array.from([-0.00001, 0, -1]) };
  const u = unpackExact(packExact(e));
  assert.deepEqual([...u.ids], [...e.ids]);
  for (let i = 0; i < 2; i++) assert.ok(Math.abs(u.dx[i] - e.dx[i]) <= 1e-5 && Math.abs(u.dz[i] - e.dz[i]) <= 1e-5);
  assert.ok(Math.abs(u.dx[2] - 0.32767) < 1e-6 && Math.abs(u.dz[2] + 0.32768) < 1e-6, 'clamped');
  const inner = packExact(e), at = new Uint8Array(inner.length + 5); at.set(inner, 5);
  assert.deepEqual([...unpackExact(at.subarray(5)).ids], [...e.ids], 'a view into a larger buffer');
  assert.equal(unpackExact(inner.subarray(0, inner.length - 1)), null, 'truncated');
  assert.equal(unpackExact(new Uint8Array(2)), null, 'too short for a count');
  assert.equal(inner.length, 4 + 3 * 8, 'no depth: packed as before 1.38.0');
  assert.deepEqual([...u.dy], [0, 0, 0], 'a shape packed before 1.38.0: no depth');
  const deep = packExact({ ...e, dy: Float32Array.from([0.002, 0, -0.003]) });
  assert.equal(deep.length, 4 + 3 * 10);
  assert.deepEqual([...unpackExact(deep).dy].map((d) => Math.round(d * 1e5)), [200, 0, -300]);
  assert.equal(unpackExact(deep.subarray(0, deep.length - 2)), null, 'truncated depth');
  assert.equal(unpackExact(new Uint8Array([0, 0, 0, 0])).ids.length, 0, 'an empty shape');
  const flat = new Float32Array(6); applyExact(flat, { ids: Uint32Array.from([1]), dx: Float32Array.from([1]), dz: Float32Array.from([2]) });
  assert.deepEqual([...flat], [0, 0, 0, 1, 0, 2], 'an older shape (no dy) applies as before');
});

test('1:1: a folded warp fails the flipped-triangle and smoothness checks, a far one the neck check', () => {
  const { pos, targets } = fitted(other);
  const fold = targets.map(([x, y], i) => [x + (i % 2 ? 0.01 : -0.01), y]);
  const out = applyExact(Float32Array.from(pos), exactFace(pos, avatar.indices, ids468, fold));
  const c = Object.fromEntries(faceChecks(pos, out, avatar.indices, ids468, fold).map((x) => [x.id, x]));
  assert.equal(c.flipped.ok, false); assert.equal(c.smooth.ok, false); assert.match(c.flipped.detail, /^\d+ flipped$/);
  const neck = Float32Array.from(pos); let low = 0; for (let v = 0; v < avatar.vertices; v++) if (pos[v * 3 + 2] < pos[low * 3 + 2]) low = v;
  neck[low * 3] += 0.01; // the lowest vertex (a foot) moved
  const n = Object.fromEntries(faceChecks(pos, neck, avatar.indices, ids468, frontOf(pos, ids468)).map((x) => [x.id, x]));
  assert.equal(n.neck.ok, false); assert.ok(n.landmarks.ok);
  const crossed = frontOf(pos, ids468); [crossed[10], crossed[152]] = [crossed[152], crossed[10]];
  const moved = Float32Array.from(pos); for (const i of [10, 152]) { moved[ids468[i] * 3] = crossed[i][0]; moved[ids468[i] * 3 + 2] = -crossed[i][1]; }
  const o = Object.fromEntries(faceChecks(pos, moved, avatar.indices, ids468, crossed).map((x) => [x.id, x]));
  assert.equal(o.outline.ok, false);
});

// story 10.9: a smiling photo's expression is fitted apart from the face's own shape, so it is not warped into it
test('the expression is fitted apart from the face shape', () => {
  const shapes = parseShapes(read('arkit.bin')), expr = shapes.filter((t) => EXPRESSION_FIT.some((p) => t.name.startsWith(p)));
  const pos = morph(avatar, {}, { sex: 'female' }), smile = withShapes(pos, shapes, { mouthSmileLeft: 0.6, mouthSmileRight: 0.6, jawOpen: 0.3 });
  const photo = frontOf(smile, ids).map(([x, y]) => [x * 900 + 400, y * 900 + 500]);
  const faceD = avatar.face.map((t) => { const at = new Map(); t.ids.forEach((v, i) => at.set(v, i)); return ids.map((v) => (at.has(v) ? [t.deltas[at.get(v) * 3], -t.deltas[at.get(v) * 3 + 2]] : [0, 0])); });
  const withExpr = fitFace({ points: photo }, frontOf(pos, ids), [...faceD, ...targetDeltas(expr, ids)], { expressionFrom: faceD.length });
  const without = fitFace({ points: photo }, frontOf(pos, ids), faceD);
  assert.ok(withExpr.after < without.after, `${withExpr.after} < ${without.after}`);
  const got = Object.fromEntries(expr.map((t, j) => [t.name, withExpr.weights[faceD.length + j]]));
  assert.ok(got.jawOpen > 0.1 && (got.mouthSmileLeft + got.mouthSmileRight) > 0.25, JSON.stringify(got)); // the face changes take part of a smile
  for (const v of withExpr.weights.slice(faceD.length)) assert.ok(v >= 0 && v <= 1);
});
test('withShapes adds weighted shapes, clamped to 1, skipping missing and zero weights', () => {
  const pos = new Float32Array(6), shapes = [{ name: 'a', ids: [0, 5], deltas: [1, 2, 3, 9, 9, 9] }, { name: 'b', ids: [1], deltas: [1, 1, 1] }];
  assert.deepEqual([...withShapes(pos, shapes, { a: 2, b: 0 })], [1, 2, 3, 0, 0, 0]);
  assert.deepEqual([...withShapes(pos, null, { a: 1 })], [0, 0, 0, 0, 0, 0]);
  assert.deepEqual([...withShapes(pos, shapes, null)], [0, 0, 0, 0, 0, 0]);
});
