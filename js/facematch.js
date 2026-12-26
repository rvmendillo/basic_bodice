// Match my face (1.25.0; 1:1 since 1.31.0; the free server, only when asked, since 1.38.0). Loaded when first used, so the
// app shell stays small (1.43.0). The photo is decoded here, its landmarks found in js/faceworker.js, the face fitted by
// js/facefit.js. The photo is never stored or sent unless asked; the canvas that shows it is cleared when the sheet closes.
import { cleanLook, HAIRSTYLES } from './look.js';
import { readJSON, writeJSON, removeKey } from './store.js';

const $ = (s) => document.querySelector(s);
const txt = (s) => document.createTextNode(s);
const elem = (tag, kids, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const stopped = (e) => e?.message || 'it stopped (no connection, or not enough memory)';
let faceWorker = null, faceMatch = null, faceIds = null, faceBusy = false;
let faceCtx = null; // while the sheet is open, after a match: what the free server's profile needs (the photo's pixels among it)
const HF_KEY = 'bodice.hfToken'; // the Hugging Face token, only if the person chose to keep it
const faceDeltas = new Map();
let app = null; // what js/app.js lends: { openSheet, currentLook, measurements, personFiles }
/** Once, when first used: what the app lends, and the Hugging Face token kept on this phone (only if the person chose to). */
export function setup(deps) {
  app = deps;
  const kept = readJSON(HF_KEY);
  if (typeof kept === 'string') { $('#face-hf-token').value = kept; $('#face-hf-remember').checked = true; }
}
/** The match made, for Use this face: { face, …look, layer, exact }, or null. */
export const matched = () => faceMatch;
/** The sheet closed: the photo's match and pixels are let go. */
export function clear() { faceMatch = null; faceCtx = null; }
export async function matchFace(file) {
  if (faceBusy) return; // one photo at a time: the worker answers in order
  faceBusy = true;
  try { await matchFaceNow(file); } finally { faceBusy = false; }
}
/** Landmarks (and, with `hair`, the hair mask) of an image, from the face worker. */
function detectFace(bitmap, hair = false) {
  faceWorker ??= new Worker(new URL('./faceworker.js', import.meta.url));
  return new Promise((resolve, reject) => {
    faceWorker.onmessage = (e) => resolve(e.data);
    faceWorker.onerror = (e) => { e.preventDefault?.(); faceWorker.terminate(); faceWorker = null; reject(e); };
    faceWorker.postMessage({ image: bitmap, hair }, [bitmap]); // handed over: this page no longer holds it
  });
}
const skinPixels = new Map(); // sex -> { data, w, h }: the skin texture's pixels, for the face's colour match
async function skinOf(sex) {
  if (!skinPixels.has(sex)) {
    const img = await createImageBitmap(await (await fetch(new URL(`../assets/skin-${sex}.webp`, import.meta.url))).blob());
    const c = new OffscreenCanvas(img.width, img.height), g = c.getContext('2d'); g.drawImage(img, 0, 0); img.close();
    skinPixels.set(sex, { data: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height });
  }
  return skinPixels.get(sex);
}
/**
 * The face texture layer (RGBA with a feathered edge, the skin texture's size): the fitted face's texels projected into
 * the photo and coloured from it. `pts` are the photo's face points; `look` holds the fitted face weights; `exact` the 1:1
 * face offsets.
 */
async function faceLayer(F, T, A, avatar, px, w, h, pts, look, exact, shapes = null, expression = null) {
  const skin = await skinOf(look.sex);
  // baked on the 1:1 shape wearing the photo's expression (story 10.9), then worn neutral
  const pos = F.withShapes(A.morph(avatar, A.solveWeights(avatar, app.measurements(), look.sex), { sex: look.sex, face: look.face, exact }), shapes, expression);
  const tris = T.faceTriangles(pts), cam = F.similarity(F.frontOf(pos, faceIds), pts); // the 3D face onto the photo
  const rp = A.renderPositions(avatar, pos), rn = A.renderPositions(avatar, A.normals(pos, avatar.indices));
  const B = T.bake({ data: px, w, h }, T.feather(T.triMask(pts, tris, w, h), w, h, Math.round(w / 60)), rp, rn, avatar.render.uv, avatar.render.tri, ([x, , z]) => cam.apply([x, -z]), skin.w, skin.h);
  const tint = [1, 3, 5].map((i) => parseInt(look.skin.slice(i, i + 2), 16) / 255), tinted = new Uint8ClampedArray(skin.data);
  for (let i = 0; i < tinted.length; i += 4) for (let c = 0; c < 3; c++) tinted[i + c] = skin.data[i + c] * tint[c];
  const face = T.colourMatch(B.data, B.alpha, tinted);
  for (let i = 0; i < B.alpha.length; i++) face[i * 4 + 3] = Math.round(B.alpha[i] * 255);
  const c = new OffscreenCanvas(skin.w, skin.h); c.getContext('2d').putImageData(new ImageData(face, skin.w, skin.h), 0, 0);
  return { canvas: c, tris };
}
let checkView = null;
/** Wait until `view` wears the face (its skin texture loads first, up to 5 s), then for two drawn frames. */
const untilFaceShown = (view, t = 0) => new Promise((r) => (view.wearsFace() || t >= 100 ? requestAnimationFrame(() => requestAnimationFrame(r)) : setTimeout(() => r(untilFaceShown(view, t + 1)), 50)));
/** Pixel likeness (SSIM) of the person wearing the face, rendered front on, against the photo; null if not found. */
async function pixelCheck(F, T, A, avatar, parts, lk, faceCanvas, px, w, h, pts, tris, exact, shapes = null, expression = null) {
  const { createView } = await import('./view3d.js');
  checkView ??= createView($('#face-check'));
  // compared as in the photo: wearing its expression (story 10.9)
  const pos = F.withShapes(A.morph(avatar, A.solveWeights(avatar, app.measurements(), lk.sex), { sex: lk.sex, face: lk.face, exact }), shapes, expression), none = new Float32Array(0);
  checkView.show(avatar, parts, pos, { positions: none, indices: new Uint32Array(0), normals: none, seams: none }, lk);
  checkView.setFace(faceCanvas); checkView.hair(null); checkView.look('face');
  await untilFaceShown(checkView); // the skin texture loads first, then two frames are drawn
  const cv = $('#face-check canvas'), rw = cv.width, rh = cv.height;
  const g = new OffscreenCanvas(rw, rh).getContext('2d'); g.drawImage(cv, 0, 0);
  const rpx = g.getImageData(0, 0, rw, rh).data, res = await detectFace(await createImageBitmap(cv));
  if (res.error || res.faces.length !== 1) return null;
  const rp = res.faces[0].points.map(([x, y]) => [x * rw, y * rh]), ids = tris.flat();
  const t = F.similarity(ids.map((i) => pts[i]), ids.map((i) => rp[i]));
  const mask = T.triMask(pts, tris, w, h);
  return T.ssim(T.grey(px), T.resampleGrey(T.grey(rpx), rw, rh, t.apply, w, h), w, h, mask);
}
async function matchFaceNow(file) {
  app.openSheet('#sheet-face');
  const status = $('#face-status'), canvas = $('#face-canvas');
  $('#face-report').hidden = true; faceMatch = null; faceCtx = null; $('#face-cloud-status').textContent = '';
  status.textContent = 'Finding your face and hair (the first time loads the face models, about 19 MB)…';
  try {
    const [F, T, A, { avatar, parts, shapes }] = await Promise.all([import('./facefit.js'), import('./facetex.js'), import('./avatar.js'), app.personFiles()]);
    faceIds ??= (await (await fetch(new URL('../assets/face-landmarks.json', import.meta.url))).json()).ids;
    const bitmap = await createImageBitmap(file), k = Math.min(1, 720 / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * k), h = Math.round(bitmap.height * k), g = canvas.getContext('2d');
    canvas.width = w; canvas.height = h; g.drawImage(bitmap, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data;
    const res = await detectFace(bitmap, true);
    if (res.error) throw new Error(res.error);
    if (res.faces.length !== 1) { status.textContent = res.faces.length ? 'More than one face: use a photo of one face.' : 'No face found: use a clear, front-facing photo of one face.'; return; }
    const pts = res.faces[0].points.map(([x, y]) => [x * w, y * h]), lk = app.currentLook(), pose = F.headPose(pts, res.faces[0].matrix);
    if (Math.max(...Object.values(pose).map(Math.abs)) > F.MAX_TURN) { status.textContent = `The face is turned or tilted (${Math.round(Math.max(...Object.values(pose).map(Math.abs)))}°): face the camera, head level, and try again.`; return; }
    const base = A.morph(avatar, A.solveWeights(avatar, app.measurements(), lk.sex), { sex: lk.sex }), P0 = F.frontOf(base, faceIds);
    if (!faceDeltas.size) for (const t of avatar.face) { const at = new Map(); t.ids.forEach((v, i) => at.set(v, i)); faceDeltas.set(t.name, faceIds.map((v) => (at.has(v) ? [t.deltas[at.get(v) * 3], -t.deltas[at.get(v) * 3 + 2]] : [0, 0]))); }
    // the face's shape and the photo's expression fitted together (story 10.9): a smile or an open mouth goes into the
    // expression shapes, not into the face changes or the 1:1 warp
    const exprShapes = (shapes ?? []).filter((t) => F.EXPRESSION_FIT.some((p) => t.name.startsWith(p))), K = faceDeltas.size;
    const r = F.fitFace({ points: pts, matrix: res.faces[0].matrix }, P0, [...faceDeltas.values(), ...F.targetDeltas(exprShapes, faceIds)], { expressionFrom: K });
    const expression = Object.fromEntries(exprShapes.map((t, j) => [t.name, Math.round(r.weights[K + j] * 1000) / 1000]).filter(([, v]) => v > 0.1)); // a neutral face fits small noise: only a clear expression counts
    faceMatch = { face: Object.fromEntries([...faceDeltas.keys()].map((n, i) => [n, Math.round(r.weights[i] * 1000) / 1000])), ...F.sampleLook(px, w, h, pts) };
    // hair: the mask is the photo's full size; the points and pixels here are the shown size
    let hairNote = 'Hairstyle: not found, kept as it is.';
    if (res.hair) {
      const { mask: m, w: mw, h: mh } = res.hair, small = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) small[y * w + x] = m[Math.min(mh - 1, Math.floor(y * mh / h)) * mw + Math.min(mw - 1, Math.floor(x * mw / w))];
      const f = F.hairFeatures(small, w, h, pts);
      if (f) {
        const pick = F.pickHair(f), col = F.hairColour(px, small), sure = Math.round(pick.confidence * 100);
        if (col) faceMatch.hairColor = col;
        if (pick.confidence >= 0.5) { faceMatch.hair = pick.hair; hairNote = `Hairstyle: ${HAIRSTYLES[pick.hair]} (${sure}% sure; change it in Customize).`; }
        else hairNote = `Hairstyle: not sure (best guess ${HAIRSTYLES[pick.hair]}, ${sure}%). Pick yours in Customize.`; // too unsure to switch it (story 10.9)
      }
    }
    // the face itself, pixel for pixel, laid on the skin texture, and how alike the person wearing it looks
    // 1:1: the fitted head warped so every face point (0..467, no irises) lands on the photo's, then checked
    const look = cleanLook({ ...lk, ...faceMatch }), ids = faceIds.slice(0, 468);
    // warped from the face wearing the photo's expression, so the 1:1 offsets hold only the face's own shape
    const fitted = F.withShapes(A.morph(avatar, A.solveWeights(avatar, app.measurements(), look.sex), { sex: look.sex, face: look.face }), shapes, expression);
    const toModel = F.similarity(pts.slice(0, 468), F.frontOf(fitted, ids)), targets = pts.slice(0, 468).map(toModel.apply);
    const exact = F.exactFace(fitted, avatar.indices, ids, targets), checks = F.faceChecks(fitted, F.applyExact(Float32Array.from(fitted), exact), avatar.indices, ids, targets);
    const layer = await faceLayer(F, T, A, avatar, px, w, h, pts, look, exact, shapes, expression);
    const likeness = await pixelCheck(F, T, A, avatar, parts, look, layer.canvas, px, w, h, pts, layer.tris, exact, shapes, expression).catch(() => null);
    faceMatch.layer = layer.canvas; faceMatch.exact = exact; faceMatch.expression = Object.keys(expression).length ? expression : null;
    faceCtx = { F, T, A, avatar, px: px.slice(), w, h, pts, matrix: res.faces[0].matrix, look, ids, fitted, targets, k: toModel.s, shapes, expression };
    // the photo's points (green) and the matched face put back on the photo (orange)
    const back = F.similarity(r.model, r.aligned.map((_, i) => pts[i]));
    for (const [list, colour] of [[pts, '#34c759'], [r.model.map(back.apply), '#ff9500']]) { g.fillStyle = colour; for (const [x, y] of list) g.fillRect(x - 1, y - 1, 2, 2); }
    const pct = (x) => `${(x * 100).toFixed(1)}%`;
    $('#face-verdict').textContent = `${r.verdict} match`; $('#face-verdict').className = `face-verdict ${r.verdict.toLowerCase()}`;
    $('#face-numbers').replaceChildren(...[`Before matching: ${pct(r.before)} off`, `After matching: ${pct(r.after)} off (Good is under ${pct(F.GOOD)})`,
      `By part: ${Object.entries(r.regions).map(([part, e]) => `${part} ${pct(e)}`).join(', ')}`,
      likeness == null ? 'Pixel likeness: could not be measured' : `Pixel likeness of the 3D face to the photo: ${Math.round(likeness * 100)}% (SSIM)`,
      `1:1 shape: ${checks[0].detail} (every face point where the photo has it)`, hairNote, `Head turn: ${Math.round(Math.abs(r.pose.yaw))}°, tilt ${Math.round(Math.abs(r.pose.roll))}°`].map((t) => elem('li', [txt(t)])));
    $('#face-hints').textContent = [...r.hints, 'Off is the average distance between the photo\'s face points and the matched face, as a share of the distance between the eyes. Pixel likeness compares the 3D face with the photo, 100% being the same. 1:1 is the front view: depth comes from one photo, so the profile is estimated (closer with the free server below), and the light differs, so pixel likeness is never a literal 100%.'].join(' ');
    showFaceChecks(checks);
    $('#face-use').disabled = r.verdict === 'Poor';
    $('#face-report').hidden = false;
    status.textContent = 'Matched on this phone. Nothing was uploaded.';
  } catch (e) {
    status.textContent = `Your face could not be matched: ${stopped(e)}`;
  }
}
function showFaceChecks(checks) {
  $('#face-checks').replaceChildren(...checks.map((c) => elem('li', [txt(`${c.ok ? '✓' : '✗'} ${c.label}: ${c.detail}`)], c.ok ? 'ok' : 'bad')));
}
/**
 * Higher quality (1.38.0), only when asked and confirmed: the photo (re-encoded, so without its location or other details)
 * goes to the free public server, whose 3D head gives the 1:1 shape its profile; the face layer is baked again on it.
 */
export async function improveProfile() {
  const ctx = faceCtx, status = $('#face-cloud-status');
  if (!ctx || faceBusy) return;
  if (!window.confirm('Upload this photo to the free public server (Pixel3DMM on Hugging Face)? Hugging Face and the server\'s author receive the photo and may keep it. Only the photo is sent, without its location or other details.')) return;
  const token = $('#face-hf-token').value.trim();
  if ($('#face-hf-remember').checked && token) writeJSON(HF_KEY, token); else removeKey(HF_KEY);
  faceBusy = true; $('#face-cloud').disabled = true;
  try {
    const C = await import('./facecloud.js'), { F, T, A, avatar, pts } = ctx;
    const shot = new OffscreenCanvas(ctx.w, ctx.h); shot.getContext('2d').putImageData(new ImageData(ctx.px, ctx.w, ctx.h), 0, 0);
    const glb = await C.serverHead(await shot.convertToBlob({ type: 'image/jpeg', quality: 0.92 }), { token, onStatus: (t) => { status.textContent = t; } });
    const face = pts.slice(0, 468), eyes = pts.length >= 478 ? [pts[468], pts[473]] : [[33, 133], [362, 263]].map(([a, b]) => [(pts[a][0] + pts[b][0]) / 2, (pts[a][1] + pts[b][1]) / 2]);
    const d = C.headDepth(C.readGlb(glb), face, eyes);
    if (d.coverage < 0.9 || d.noseOff > 0.25) throw new Error('The free server\'s 3D face did not line up with the photo: try a clearer, front-facing photo.');
    const depth = C.profileTargets(d.depth, face, ctx.matrix, ctx.k, ctx.ids.map((v) => ctx.fitted[v * 3 + 1]));
    const exact = F.exactFace(ctx.fitted, avatar.indices, ctx.ids, ctx.targets, { depth });
    showFaceChecks(F.faceChecks(ctx.fitted, F.applyExact(Float32Array.from(ctx.fitted), exact), avatar.indices, ctx.ids, ctx.targets, depth));
    const layer = await faceLayer(F, T, A, avatar, ctx.px, ctx.w, ctx.h, pts, ctx.look, exact, ctx.shapes, ctx.expression);
    if (faceCtx !== ctx || !faceMatch) return; // the sheet closed, or another photo, meanwhile
    faceMatch.layer = layer.canvas; faceMatch.exact = exact;
    status.textContent = `Done: the profile follows the free server's 3D face at ${depth.filter((y) => y != null).length} face points. Use this face to keep it.`;
  } catch (e) {
    status.textContent = `${e.message} The match made on this phone is kept.`;
  } finally { faceBusy = false; $('#face-cloud').disabled = false; }
}
