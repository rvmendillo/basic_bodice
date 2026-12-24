// Golden files for the native face match (ios/BodiceKit FaceKit, story 9.7): the web's own face code run on faces made
// from the avatar itself (never a real person) and on made-up pixels. The Swift tests (FaceKitTests) must give the same
// numbers: the avatar and the body exactly, the fit and the 1:1 warp to 1e-9.
// Usage: node scripts/ios-face-golden.mjs [outDir]   (default ios/BodiceKit/Tests/FaceKitTests/Golden)
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseAvatar, parseParts, morph, solveWeights, measuresWith, normals, renderPositions, placePart } from '../js/avatar.js';
import { fitFace, frontOf, similarity, solve, headPose, sampleColour, sampleLook, exactFace, applyExact, packExact, unpackExact, faceChecks, hairFeatures, pickHair, hairColour, HAIR_SHAPES } from '../js/facefit.js';
import { delaunay, faceTriangles, bake, triMask, feather, colourMatch, grey, ssim, resampleGrey } from '../js/facetex.js';
import { cleanLook } from '../js/look.js';
import { headDepth, profileTargets } from '../js/facecloud.js';
import { head as madeHead } from '../tests/helpers/glb.mjs';
import { DEFAULTS } from '../js/calc.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const FACE_GOLDEN_DIR = join(ROOT, 'ios/BodiceKit/Tests/FaceKitTests/Golden');

const read = (f) => { const b = readFileSync(join(ROOT, 'assets', f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const avatar = parseAvatar(read('avatar.bin')), parts = parseParts(read('parts.bin')), hairParts = parseParts(read('hair-bob02.bin'));
const { ids } = JSON.parse(readFileSync(join(ROOT, 'assets/face-landmarks.json'), 'utf8'));
const ids468 = ids.slice(0, 468);
const arr = (a) => Array.from(a);
/** Every k-th value (and the last), as [index, value]. */
const every = (a, k) => { const out = []; for (let i = 0; i < a.length; i += k) out.push([i, a[i]]); out.push([a.length - 1, a[a.length - 1]]); return out; };
const b64 = (u8) => Buffer.from(u8).toString('base64');
/** Made-up pixels (FaceKitTests makes the same): w × h RGBA from integer formulas. */
export const pattern = (w, h, kind) => {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = kind === 'photo' ? [(x * 7 + y * 3) % 256, (x * 2 + y * 5) % 256, (x * y) % 256]
      : kind === 'skin' ? [180 + (x % 7), 140 + (y % 5), 120] : [x * 8, y * 8, (x * y) % 255];
    d.set([v[0], v[1], v[2], 255], (y * w + x) * 4);
  }
  return d;
};
const sums = (a) => { const s = [0, 0, 0, 0]; for (let i = 0; i < a.length; i++) s[i % 4] += a[i]; return s; };
const sum = (a) => { let s = 0; for (const v of a) s += v; return s; };

function avatarGolden() {
  const want8 = { bust: DEFAULTS.bust, waist: DEFAULTS.waist, hip: DEFAULTS.hip, backWaistLength: DEFAULTS.backWaistLength };
  const want16 = { bust: 44, waist: 37, hip: 46.5, backWaistLength: 15.25 };
  const wF = solveWeights(avatar, want8, 'female'), wM = solveWeights(avatar, want16, 'male');
  const face = Object.fromEntries(avatar.face.map((t, k) => [t.name, k % 3 === 0 ? 0.6 : k % 3 === 1 ? -0.4 : 0]));
  const posF = morph(avatar, wF, { sex: 'female' }), posM = morph(avatar, wM, { sex: 'male', face });
  const partOf = (p, k) => ({ count: p.anchor.length, tri: p.tri.length, placed: every(placePart(p, posF), k), uv: every(p.uv, k + 4), offset: every(p.offset, k + 8) });
  return {
    vertices: avatar.vertices, renderVertices: avatar.render.map.length, triangles: avatar.indices.length / 3,
    female: every(avatar.base.female, 997), male: every(avatar.base.male, 997), indices: every(avatar.indices, 1009),
    renderMap: every(avatar.render.map, 211), renderUV: every(avatar.render.uv, 499), renderTri: every(avatar.render.tri, 1009), arm: every(avatar.arm, 401),
    targets: { female: avatar.targets.female.map((t) => t.name), male: avatar.targets.male.map((t) => t.name) }, face: avatar.face.map((t) => t.name),
    bustPlus: { effect: avatar.targets.female[1].effect, ids: every(avatar.targets.female[1].ids, 97), deltas: every(avatar.targets.female[1].deltas, 211) },
    faceTarget5: { ids: every(avatar.face[5].ids, 97), deltas: every(avatar.face[5].deltas, 211) },
    bodies: avatar.header.bodies, want8, want16,
    solve: { female8: Object.entries(wF), male16: Object.entries(wM) },
    measures: { female8: measuresWith(avatar, wF, 'female'), male16: measuresWith(avatar, wM, 'male') },
    faceWeights: face, morphFemale8: every(posF, 389), morphMale16Face: every(posM, 389),
    normalsFemale8: every(normals(posF, avatar.indices), 389), renderPositions: every(renderPositions(avatar, posF), 401),
    parts: Object.fromEntries(Object.entries(parts).map(([n, p]) => [n, partOf(p, 37)])),
    hair: Object.fromEntries(Object.entries(hairParts).map(([n, p]) => [n, partOf(p, 97)])),
  };
}

const base = frontOf(avatar.base.female, ids);
const deltas = avatar.face.map((t) => { const at = new Map(); t.ids.forEach((v, i) => at.set(v, i)); return ids.map((v) => (at.has(v) ? [t.deltas[at.get(v) * 3], -t.deltas[at.get(v) * 3 + 2]] : [0, 0])); });
const photoOf = (face, { th = 0.08, s = 2400, dx = 300, dy = 500 } = {}) => frontOf(morph(avatar, {}, { face }), ids)
  .map(([x, y]) => [s * (Math.cos(th) * x - Math.sin(th) * y) + dx, s * (Math.sin(th) * x + Math.cos(th) * y) + dy]);
const other = Object.fromEntries(avatar.face.map((t, k) => [t.name, k % 3 === 0 ? 0.6 : k % 3 === 1 ? -0.4 : 0]));
const fitOut = (r) => ({ weights: r.weights, before: r.before, after: r.after, regions: r.regions, pose: r.pose, verdict: r.verdict, hints: r.hints, model: r.model, aligned: r.aligned });

function fitGolden() {
  const noisy = (amp) => photoOf({}).map(([x, y], i) => [x + amp * Math.sin(i * 1.7), y + amp * Math.cos(i * 2.3)]);
  const turn = (30 * Math.PI) / 180, m = [Math.cos(turn), 0, -Math.sin(turn), 0, 0, 1, 0, 0, Math.sin(turn), 0, Math.cos(turn), 0, 0, 0, 0, 1];
  const cases = { other: [photoOf(other), null], same: [photoOf({}, { th: 0 }), null], fair: [noisy(12), null], poor: [noisy(20), null], turned: [photoOf({}), m] };
  const sparse = Array.from({ length: 478 }, () => [0, 0]); sparse[33] = [0, 0]; sparse[263] = [2, 0]; sparse[1] = [1, 1];
  const off = sparse.map((p) => [...p]); off[1] = [0.5, 1];
  return {
    cases: Object.fromEntries(Object.entries(cases).map(([k, [points, matrix]]) => [k, { points, matrix, result: fitOut(fitFace({ points, matrix }, base, deltas)) }])),
    maths: {
      similarity: similarity([[0, 0], [1, 0], [0, 1], [0.3, 0.7]], [[5, -1], [5, 1], [3, -1], [3.6, -0.4]]).apply([1, 1]),
      similarityScale: similarity([[0, 0], [1, 0], [0, 1]], [[5, -1], [5, 1], [3, -1]]).s,
      solve: [solve([[2, 1], [1, 3]], [3, 5]), solve([[0, 1], [1, 0]], [2, 3]), solve([[4, 1, 0], [1, 3, 1], [0, 1, 2]], [1, 2, 3], 0.1)],
      pose: { sparse, flat: headPose(sparse, null), offPoints: off, off: headPose(off, null), matrix: m, turned: headPose(sparse, m) },
    },
  };
}

const fittedCase = (face) => {
  const photo = photoOf(face), r = fitFace({ points: photo, matrix: null }, base, deltas);
  const weights = Object.fromEntries(avatar.face.map((t, i) => [t.name, r.weights[i]]));
  const pos = morph(avatar, {}, { face: weights }), t = similarity(photo.slice(0, 468), frontOf(pos, ids468));
  return { weights, pos, targets: photo.slice(0, 468).map(t.apply) };
};
const exactOut = (e) => ({ ids: arr(e.ids), dx: arr(e.dx), dz: arr(e.dz), dy: arr(e.dy) });

function exactGolden() {
  const { weights, pos, targets } = fittedCase(other);
  const e = exactFace(pos, avatar.indices, ids468, targets), out = applyExact(Float32Array.from(pos), e);
  const depth = ids468.map((v, i) => (i === 5 ? null : pos[v * 3 + 1] + 0.004 * Math.sin(i)));
  const ed = exactFace(pos, avatar.indices, ids468, targets, { depth }), outD = applyExact(Float32Array.from(pos), ed);
  const two = [ids468[1], ids468[1], ids468[33]], tg = [[targets[1][0] + 0.002, targets[1][1]], [targets[1][0] - 0.002, targets[1][1]], targets[33]];
  const fold = targets.map(([x, y], i) => [x + (i % 2 ? 0.01 : -0.01), y]);
  const outF = applyExact(Float32Array.from(pos), exactFace(pos, avatar.indices, ids468, fold));
  const neck = Float32Array.from(pos); let low = 0; for (let v = 0; v < avatar.vertices; v++) if (pos[v * 3 + 2] < pos[low * 3 + 2]) low = v;
  neck[low * 3] += 0.01;
  const crossed = frontOf(pos, ids468); [crossed[10], crossed[152]] = [crossed[152], crossed[10]];
  const moved = Float32Array.from(pos); for (const i of [10, 152]) { moved[ids468[i] * 3] = crossed[i][0]; moved[ids468[i] * 3 + 2] = -crossed[i][1]; }
  const small = { ids: Uint32Array.from([3, 70000, 9]), dx: Float32Array.from([0.0123456, -0.004, 1]), dz: Float32Array.from([-0.00001, 0, -1]) };
  const deepSmall = { ...small, dy: Float32Array.from([0.002, 0, -0.003]) };
  return {
    weights, pos: every(pos, 389), targets,
    plain: { result: exactOut(e), checks: faceChecks(pos, out, avatar.indices, ids468, targets), pack: b64(packExact(e)) },
    depth: { depth, result: exactOut(ed), checks: faceChecks(pos, outD, avatar.indices, ids468, targets, depth), pack: b64(packExact(ed)) },
    shared: { ids: two, targets: tg, result: exactOut(exactFace(pos, avatar.indices, two, tg)),
      skip: exactOut(exactFace(pos, avatar.indices, two, [tg[0], null, tg[2]])), none: exactFace(pos, avatar.indices, two, [null, null, null]).ids.length },
    folded: { targets: fold, checks: faceChecks(pos, outF, avatar.indices, ids468, fold) },
    neck: { low, checks: faceChecks(pos, neck, avatar.indices, ids468, frontOf(pos, ids468)) },
    crossed: { targets: crossed, checks: faceChecks(pos, moved, avatar.indices, ids468, crossed) },
    packs: { small: b64(packExact(small)), deep: b64(packExact(deepSmall)), unpackSmall: exactOut(unpackExact(packExact(small))), unpackDeep: exactOut(unpackExact(packExact(deepSmall))) },
  };
}

function texGolden() {
  const uvPts = frontOf(morph(avatar, {}, {}), ids).map(([x, y]) => [x * 1000, -y * 1000]);
  const W = 240, H = 300, raw = photoOf(other, { th: 0.05, s: 900, dx: 0, dy: 0 }), photo = pattern(W, H, 'photo');
  const xs = raw.map((p) => p[0]), ys = raw.map((p) => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const pts = raw.map(([x, y]) => [x - cx + W / 2, y - cy + H / 2]); // the face in the middle of the made-up photo
  const tris = faceTriangles(pts), mask = triMask(pts, tris, W, H), soft = feather(mask, W, H, Math.round(W / 60));
  const g = grey(pattern(32, 32, 'grey')), noise = Float32Array.from(g, (_, i) => (i * 7919) % 255);
  const affine = (p) => [p[0] * 0.9 + 1.3, p[1] * 1.1 - 0.7], warped = resampleGrey(g, 32, 32, affine, 32, 32);
  // the square from tests/facetex.test.mjs, then the whole avatar baked from the made-up photo
  const sq = { data: (() => { const d = new Uint8ClampedArray(40 * 40 * 4); for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) d.set([x * 6, y * 6, 100, 255], (y * 40 + x) * 4); return d; })(), w: 40, h: 40 };
  const sqPos = new Float32Array([0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1]);
  const sqNorm = new Float32Array([0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]);
  const sqUV = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1]);
  const square = bake(sq, new Float32Array(1600).fill(1), sqPos, sqNorm, sqUV, [0, 1, 2, 0, 2, 3, 4, 5, 6], ([x, , z]) => [x * 40, (1 - z) * 40], 20, 20);
  const pos = morph(avatar, {}, { face: other }), cam = similarity(frontOf(pos, ids), pts);
  const B = bake({ data: photo, w: W, h: H }, soft, renderPositions(avatar, pos), renderPositions(avatar, normals(pos, avatar.indices)), avatar.render.uv, avatar.render.tri, ([x, , z]) => cam.apply([x, -z]), 256, 256);
  const skin = pattern(256, 256, 'skin'), tint = [1, 3, 5].map((i) => parseInt('#c68e68ff'.slice(i, i + 2), 16) / 255), tinted = new Uint8ClampedArray(skin);
  for (let i = 0; i < tinted.length; i += 4) for (let c = 0; c < 3; c++) tinted[i + c] = skin[i + c] * tint[c];
  const layer = colourMatch(B.data, B.alpha, tinted);
  for (let i = 0; i < B.alpha.length; i++) layer[i * 4 + 3] = Math.round(B.alpha[i] * 255);
  const lit = []; for (let i = 0; i < B.alpha.length && lit.length < 40; i += 37) if (B.alpha[i] > 0) lit.push(i);
  const texel = (d, a, i) => [i, d[i * 4], d[i * 4 + 1], d[i * 4 + 2], d[i * 4 + 3], a ? a[i] : null];
  const face = { data: pattern(30, 30, 'flat').map((v, i) => (i % 4 === 3 ? 255 : [200, 100, 50][i % 4])), skin: null };
  const fm = new Float32Array(900); for (let y = 5; y < 25; y++) for (let x = 5; x < 25; x++) fm[y * 30 + x] = 1;
  const flatSkin = new Uint8ClampedArray(3600); for (let i = 0; i < 900; i++) flatSkin.set([150 + (i % 3), 120, 90 - (i % 5), 255], i * 4);
  return {
    delaunay: { square: delaunay([[0, 0], [1, 0], [1, 1], [0, 1]]), collinear: delaunay([[0, 0], [1, 1], [2, 2]]), one: delaunay([[5, 5]]), uvPts, face: faceTriangles(uvPts) },
    photo: { w: W, h: H, pts, tris, maskSum: sum(mask), mask: every(mask, 997), soft: every(soft, 997), softSum: sum(soft), radius: Math.round(W / 60) },
    colourMatch: { mask: every(fm, 1), out: every(colourMatch(face.data, fm, flatSkin), 13) },
    ssim: { same: ssim(g, g, 32, 32), noise: ssim(g, noise, 32, 32), masked: ssim(g, g, 32, 32, new Float32Array(1024)), identity: ssim(g, resampleGrey(g, 32, 32, (p) => p, 32, 32), 32, 32), warped: every(warped, 7), warpedSsim: ssim(g, warped, 32, 32) },
    grey: every(g, 13),
    square: { alpha: arr(square.alpha), data: arr(square.data) },
    bake: { alphaSum: sum(B.alpha), sums: sums(B.data), lit: lit.map((i) => texel(B.data, B.alpha, i)), layerSums: sums(layer), layer: lit.map((i) => texel(layer, null, i)) },
  };
}

function lookGolden() {
  const inputs = [null, 'text', [1, 2], { sex: 'male', hair: '', hairColor: '#ABCDEF80', skin: 'red', eyes: '#123', fabric: '#11223344', face: { 'nose-scale-horiz-incr': 2, 'chin-x': -0.3, 'Bad Key': 1, x: 'n' } },
    { hair: 'mohawk', sex: 'robot', face: [0.5, -2] }, { hair: 'short03', skin: '#C68E68FF', face: { a: true, b: null, 'c-1': 0.25 } }];
  return inputs.map((raw) => ({ raw: JSON.stringify(raw), look: cleanLook(raw) }));
}

function hairGolden() {
  const pts = Array.from({ length: 478 }, () => [0, 0]);
  pts[10] = [100, 50]; pts[152] = [100, 150]; pts[234] = [60, 100]; pts[454] = [140, 100]; pts[9] = [100, 70]; pts[105] = [80, 65]; pts[334] = [120, 65];
  const shapes = {
    long: '(x, y) => y > 30 && y < 245 && x > 45 && x < 160 && !(x > 60 && x < 140 && y > 55)',
    bob: '(x, y) => y > 30 && y < 165 && x > 40 && x < 160 && !(x > 60 && x < 140 && y > 72)',
    buzz: '(x, y) => y > 44 && y < 56 && x > 58 && x < 142', none: '() => false',
  };
  const mask = (fn, w = 200, h = 260) => { const m = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = fn(x, y) ? 1 : 0; return m; };
  const fns = { long: (x, y) => y > 30 && y < 245 && x > 45 && x < 160 && !(x > 60 && x < 140 && y > 55), bob: (x, y) => y > 30 && y < 165 && x > 40 && x < 160 && !(x > 60 && x < 140 && y > 72),
    buzz: (x, y) => y > 44 && y < 56 && x > 58 && x < 142, none: () => false };
  const features = Object.fromEntries(Object.entries(fns).map(([k, f]) => { const ft = hairFeatures(mask(f), 200, 260, pts); return [k, { shape: shapes[k], features: ft, pick: ft && pickHair(ft) }]; }));
  const colourMask = mask((x) => x < 10, 20, 3), colourPx = new Uint8ClampedArray(240);
  for (let i = 0; i < 60; i++) colourPx.set(i % 20 < 10 ? [40, 30, 20, 255] : [200, 200, 200, 255], i * 4);
  // colours from the photo (tests/facefit.test.mjs): skin from the cheeks, hair above the forehead, the irises
  const w = 40, h = 40, px = new Uint8ClampedArray(w * h * 4);
  const fill = (x0, y0, x1, y1, [r, g, b]) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) px.set([r, g, b, 255], (y * w + x) * 4); };
  fill(0, 0, 40, 40, [200, 150, 120]); fill(0, 0, 40, 12, [40, 30, 20]); fill(18, 20, 22, 24, [60, 90, 140]);
  const lp = Array.from({ length: 478 }, () => [20, 25]); lp[10] = [20, 14]; lp[152] = [20, 38]; lp[468] = [20, 22]; lp[473] = [20, 22];
  return {
    pts, features, braid: pickHair(HAIR_SHAPES.braid01), colour: { hair: hairColour(colourPx, colourMask), none: hairColour(colourPx, new Uint8Array(60)) },
    look: { px: b64(px), pts: lp, look: sampleLook(px, w, h, lp), short: sampleLook(px, w, h, lp.slice(0, 468)), off: sampleColour(px, w, h, [[-50, -50]]),
      half: sampleColour(px, w, h, [[0.5, 11.5], [39.4, 0.49]], 2) },
  };
}

/** The free server's depth code (js/facecloud.js) on the e2e's made-up FLAME-sized head (story 9.8: the TrueDepth scan uses it). */
function depthGolden() {
  const S = 2000, TH = 0.1, OX = 360, OY = 400;
  const toPhoto = ([x, y]) => [S * (Math.cos(TH) * x - Math.sin(TH) * -y) + OX, S * (Math.sin(TH) * x + Math.cos(TH) * -y) + OY];
  const grid = [];
  for (let y = -0.09; y <= 0.09; y += 0.015) for (let x = -0.07; x <= 0.07; x += 0.014) grid.push([x, y]);
  grid.splice(1, 0, [0, 0]); // point 1: the nose tip
  const h = madeHead(), pts = grid.map(toPhoto), eyes = [[-0.03, 0.03], [0.03, 0.03]].map(toPhoto).reverse();
  const eyesOnly = h.indices.filter((_, i) => h.indices[i - (i % 3)] >= 3931);
  const more = [...pts, ...[[0, -0.06], [0.5, 0.5]].map(toPhoto)], moved = pts.map(([x, y], i) => (i === 1 ? [x + 0.05 * S, y] : [x, y]));
  const lone = [toPhoto([0, 0])], loneEyes = [[-0.03, 0.03], [0.03, 0.03]].map(toPhoto);
  const q = [[0, 0, 30], [40, 10, 0], [-40, 10, 0], [0, -50, 10], [0, 60, 5]], fittedY = [0.1, 0.2, 0.3, 0.4, 0.5], k = 0.001;
  const profiles = [0, 0.3].map((yaw) => {
    const c = Math.cos(yaw), sn = Math.sin(yaw), cam = q.map(([x, y, z]) => [c * x + sn * z, y, -sn * x + c * z]);
    const p = cam.map(([x, y]) => [x + 300, -y + 300]), depth = cam.map(([, , z]) => -z + 1000), matrix = yaw ? [c, 0, -sn, 0, 0, 1, 0, 0, sn, 0, c, 0, 0, 0, 0, 1] : null;
    return { pts: p, depth, matrix, k, fittedY, out: profileTargets(depth, p, matrix, k, fittedY) };
  });
  const some = { pts: [[0, 0], [1, 1], [2, 2]], depth: [1000, null, 1010], matrix: null, k, fittedY: [0.1, 0.2, 0.3] };
  some.out = profileTargets(some.depth, some.pts, null, k, some.fittedY);
  const out = (d) => ({ depth: d.depth, coverage: d.coverage, scale: d.scale, noseOff: Number.isFinite(d.noseOff) ? d.noseOff : null });
  return {
    positions: b64(new Uint8Array(h.positions.buffer)), indices: b64(new Uint8Array(h.indices.buffer)), eyesOnly: b64(new Uint8Array(eyesOnly.buffer)),
    cases: [
      { name: 'plain', pts, eyes, result: out(headDepth(h, pts, eyes)) },
      { name: 'mouth and outside', pts: more, eyes, result: out(headDepth(h, more, eyes)) },
      { name: 'moved nose', pts: moved, eyes, result: out(headDepth(h, moved, eyes)) },
      { name: 'eyeballs only', pts: lone, eyes: loneEyes, eyesOnly: true, result: out(headDepth({ positions: h.positions, indices: eyesOnly }, lone, loneEyes)) },
    ],
    profiles: [...profiles, some],
  };
}

export function writeFaceGolden(dir = FACE_GOLDEN_DIR) {
  mkdirSync(dir, { recursive: true });
  const files = { 'avatar.json': avatarGolden(), 'fit.json': fitGolden(), 'exact.json': exactGolden(), 'tex.json': texGolden(), 'look.json': lookGolden(), 'hair.json': hairGolden(), 'depth.json': depthGolden() };
  for (const [name, data] of Object.entries(files)) writeFileSync(join(dir, name), `${JSON.stringify(data)}\n`);
  return Object.keys(files);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ?? FACE_GOLDEN_DIR;
  console.log(`wrote ${writeFaceGolden(dir).join(', ')} to ${dir}`);
}
