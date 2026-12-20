// Match my face: the fit, the checker, the colours, and the worker. Faces here are made from the avatar itself
// (never a real person): its landmarks with known face weights, moved, turned and scaled as a photo would be.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseAvatar, morph } from '../js/avatar.js';
import { fitFace, frontOf, similarity, solve, headPose, sampleColour, sampleLook, REGIONS, GOOD } from '../js/facefit.js';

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
