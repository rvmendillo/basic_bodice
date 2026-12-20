// The face from the photo, pixel for pixel: triangles, the warp, the feathered edge, the colour match, the likeness
// (SSIM), and the hairstyle from a hair mask. Images here are made up (gradients and shapes), never a real face.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { delaunay, faceTriangles, bake, triMask, feather, colourMatch, grey, ssim, resampleGrey, HOLES, FACE_POINTS } from '../js/facetex.js';
import { hairFeatures, pickHair, hairColour, HAIR_SHAPES } from '../js/facefit.js';
import { parseAvatar, morph } from '../js/avatar.js';
import { frontOf } from '../js/facefit.js';

test('delaunay: a square makes two triangles; collinear points none', () => {
  assert.equal(delaunay([[0, 0], [1, 0], [1, 1], [0, 1]]).length, 2);
  assert.equal(delaunay([[0, 0], [1, 1], [2, 2]]).length, 0);
  assert.equal(delaunay([[5, 5]]).length, 0);
});

test('face triangles: the avatar face, without the eye and mouth holes', () => {
  const b = readFileSync(new URL('../assets/avatar.bin', import.meta.url));
  const av = parseAvatar(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const { ids } = JSON.parse(readFileSync(new URL('../assets/face-landmarks.json', import.meta.url), 'utf8'));
  const pts = frontOf(morph(av, {}, {}), ids).map(([x, y]) => [x * 1000, -y * 1000]);
  const tris = faceTriangles(pts), holes = HOLES.map((h) => new Set(h));
  assert.ok(tris.length > 700, `${tris.length}`);
  assert.ok(tris.every((t) => t.every((v) => v < FACE_POINTS)));
  assert.ok(!tris.some((t) => holes.some((h) => t.every((v) => h.has(v)))));
});

const img = (w, h, f) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = f(x, y); d.set([v[0], v[1], v[2], 255], (y * w + x) * 4); } return d; };

test('bake: texels facing the camera take the photo colour where they land; edge-on and off-photo ones none', () => {
  const src = { data: img(40, 40, (x, y) => [x * 6, y * 6, 100]), w: 40, h: 40 }, alphaSrc = new Float32Array(40 * 40).fill(1);
  // a square in the x-z plane facing the camera (normals -y), mapped to the whole texture; and one turned away
  const pos = new Float32Array([0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1]);
  const norm = new Float32Array([0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]);
  const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1]), tri = [0, 1, 2, 0, 2, 3, 4, 5, 6];
  const project = ([x, , z]) => [x * 40, (1 - z) * 40];
  const B = bake(src, alphaSrc, pos, norm, uv, tri, project, 20, 20);
  const o = 10 * 20 + 5; // texel (5.5, 10.5): u 0.275, v 0.475 -> photo (11, 21)
  assert.equal(B.alpha[o], 1);
  assert.ok(Math.abs(B.data[o * 4] - 66) < 7 && Math.abs(B.data[o * 4 + 1] - 126) < 7, `${B.data[o * 4]},${B.data[o * 4 + 1]}`);
  const off = bake(src, alphaSrc, pos, norm, uv, tri, ([x, , z]) => [x * 40 + 500, z], 20, 20);
  assert.equal(off.alpha.reduce((s, a) => s + a, 0), 0, 'off the photo: nothing');
  const away = bake(src, alphaSrc, pos, norm, uv, [4, 5, 6], project, 20, 20);
  assert.equal(away.alpha.reduce((s, a) => s + a, 0), 0, 'turned away: nothing');
  const m = triMask([[0, 0], [40, 0], [0, 40]], [[0, 1, 2]], 40, 40);
  assert.deepEqual([m[39 * 40 + 39], m[5 * 40 + 5]], [0, 1]);
});

test('feather: zero at the edge, one inside; colour match', () => {
  const w = 30, h = 30, mask = new Float32Array(w * h);
  for (let y = 5; y < 25; y++) for (let x = 5; x < 25; x++) mask[y * w + x] = 1;
  const f = feather(mask, w, h, 3);
  assert.equal(f[0], 0); assert.ok(f[5 * w + 5] < 0.3); assert.equal(f[15 * w + 15], 1);
  const face = img(w, h, () => [200, 100, 50]), skin = img(w, h, () => [150, 120, 90]);
  const cm = colourMatch(face, mask, skin);
  assert.deepEqual([...cm.slice((15 * w + 15) * 4, (15 * w + 15) * 4 + 3)], [150, 120, 90]);
  assert.equal(cm[0], 200); // outside the mask: as it was
  assert.equal(colourMatch(face, new Float32Array(w * h), skin), face); // nothing to match
});

test('ssim: the same image is 1, noise is low; resample follows the map', () => {
  const w = 32, h = 32, a = grey(img(w, h, (x, y) => [x * 8, y * 8, (x * y) % 255]));
  assert.ok(Math.abs(ssim(a, a, w, h) - 1) < 1e-9);
  const noise = Float32Array.from(a, (_, i) => (i * 7919) % 255);
  assert.ok(ssim(a, noise, w, h) < 0.3);
  assert.equal(ssim(a, a, w, h, new Float32Array(w * h)), 0); // no window inside the mask
  const same = resampleGrey(a, w, h, (p) => p, w, h);
  assert.ok(ssim(a, same, w, h) > 0.99);
});

// Face points for the hair tests: a face 100 px tall, 80 wide, centred at (100, 100) in a 200 × 260 image.
const pts = []; pts[10] = [100, 50]; pts[152] = [100, 150]; pts[234] = [60, 100]; pts[454] = [140, 100]; pts[9] = [100, 70]; pts[105] = [80, 65]; pts[334] = [120, 65];
const hair = (fn, w = 200, h = 260) => { const m = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = fn(x, y) ? 1 : 0; return m; };

test('hairstyle: long hair, a bob with a fringe, a buzz; none found', () => {
  const long = hairFeatures(hair((x, y) => y > 30 && y < 245 && x > 45 && x < 160 && !(x > 60 && x < 140 && y > 55)), 200, 260, pts);
  assert.equal(pickHair(long).hair, 'long01');
  const bob = hairFeatures(hair((x, y) => y > 30 && y < 165 && x > 40 && x < 160 && !(x > 60 && x < 140 && y > 72)), 200, 260, pts);
  assert.equal(pickHair(bob).hair, 'bob02');
  const buzz = hairFeatures(hair((x, y) => y > 44 && y < 56 && x > 58 && x < 142), 200, 260, pts);
  assert.match(pickHair(buzz).hair, /^short0[34]$/);
  assert.equal(hairFeatures(hair(() => false), 200, 260, pts), null);
  const p = pickHair(HAIR_SHAPES.braid01);
  assert.equal(p.hair, 'braid01'); assert.equal(p.confidence, 1);
});

test('hair colour: the median of the hair pixels', () => {
  const m = hair((x) => x < 10, 20, 3), rgba = img(20, 3, (x) => (x < 10 ? [40, 30, 20] : [200, 200, 200]));
  assert.equal(hairColour(rgba, m), '#281e14ff');
  assert.equal(hairColour(rgba, new Uint8Array(60)), null);
});
