// Studio render, step 1 (story 10.7): the photos read by the app's own face match (MediaPipe, the fit, the 1:1 warp,
// the face laid on the skin texture), run in headless Chromium on the app's page, exactly as Match my face runs it.
// The most frontal photo gives the face; every photo's face weights are averaged in, weighted by how frontal it is.
// Writes, for scripts/studio/render.py: scene.json (look, hair), meshes.bin (the person's meshes, placed) and skin.png.
// Nothing here is logged or kept: the folder is the job's own, deleted with the runner.
// Usage: node scripts/studio/fit.mjs <photosDir> <outDir> [--test]   (--test: three views of the avatar's test face)
import { mkdirSync, writeFileSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';
import { serve } from '../../tests/e2e/server.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const [inDir, out] = process.argv.slice(2), TEST = process.argv.includes('--test');
if (!out) { console.error('usage: node scripts/studio/fit.mjs <photosDir> <outDir> [--test]'); process.exit(2); }
mkdirSync(out, { recursive: true });
// the look sent with the photos (body, colours), if any: the match fills in the rest
const given = !TEST && existsSync(join(inDir, 'look.json')) ? JSON.parse(readFileSync(join(inDir, 'look.json'), 'utf8')) : {};
const photos = TEST ? [] : readdirSync(inDir).filter((f) => /\.(jpe?g|png|webp|heic)$/i.test(f)).sort().map((f) => readFileSync(join(inDir, f)).toString('base64'));
const srv = await serve(ROOT);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 600, height: 800 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto(srv.url);
  const res = await page.evaluate(async ({ photos, test, given }) => {
    const A = await import('./js/avatar.js'), F = await import('./js/facefit.js'), T = await import('./js/facetex.js'), L = await import('./js/look.js'), C = await import('./js/calc.js');
    const bin = async (f) => (await fetch(`./assets/${f}`)).arrayBuffer();
    const av = A.parseAvatar(await bin('avatar.bin')), parts = A.parseParts(await bin('parts.bin')), mouth = A.parseParts(await bin('mouth.bin'));
    av.faceExtra = A.parseFaceExtra(await bin('face-extra.bin'));
    const faceIds = (await (await fetch('./assets/face-landmarks.json')).json()).ids;
    const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
    // test: the avatar's own face (never a real person's), front and turned a little either way, as photos
    if (test) {
      const V = await import('./js/view3d.js'), host = document.createElement('div'); document.body.append(host);
      for (const [k, v] of [['width', '480px'], ['height', '600px'], ['position', 'fixed'], ['left', '-2000px']]) host.style.setProperty(k, v);
      const face = Object.fromEntries(av.face.map((t, k) => [t.name, k % 4 === 0 ? 0.8 : k % 4 === 1 ? -0.6 : 0]));
      const none = { positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]), normals: new Float32Array(9), seams: new Float32Array(6) };
      const view = V.createView(host); view.show(av, parts, A.morph(av, {}, { face }), none, { hair: '', skin: '#c68e68ff' });
      for (const side of ['face', 'face', 'face']) {
        view.look(side); await new Promise((r) => setTimeout(r, 1200)); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const blob = await new Promise((ok) => host.querySelector('canvas').toBlob(ok, 'image/png'));
        photos.push(b64(new Uint8Array(await blob.arrayBuffer())));
      }
      host.remove();
    }
    const worker = new Worker(new URL('./js/faceworker.js', location.href));
    const detect = (bitmap) => new Promise((ok) => { worker.onmessage = (e) => ok(e.data); worker.postMessage({ image: bitmap, hair: true }, [bitmap]); });
    const measurements = { ...C.DEFAULTS }, lk = L.cleanLook({ ...L.DEFAULT_LOOK, ...given });
    const base = A.morph(av, A.solveWeights(av, measurements, lk.sex), { sex: lk.sex }), P0 = F.frontOf(base, faceIds);
    const deltas = av.face.map((t) => { const at = new Map(); t.ids.forEach((v, i) => at.set(v, i)); return faceIds.map((v) => (at.has(v) ? [t.deltas[at.get(v) * 3], -t.deltas[at.get(v) * 3 + 2]] : [0, 0])); });
    const views = [];
    for (const p of photos) {
      const blob = new Blob([Uint8Array.from(atob(p), (c) => c.charCodeAt(0))]);
      let bitmap; try { bitmap = await createImageBitmap(blob); } catch { continue; }
      const k = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height)), w = Math.round(bitmap.width * k), h = Math.round(bitmap.height * k);
      const g = new OffscreenCanvas(w, h).getContext('2d'); g.drawImage(bitmap, 0, 0, w, h);
      const px = g.getImageData(0, 0, w, h).data, r = await detect(bitmap);
      if (r.error || r.faces.length !== 1) continue;
      const pts = r.faces[0].points.map(([x, y]) => [x * w, y * h]), pose = F.headPose(pts, r.faces[0].matrix);
      views.push({ px, w, h, pts, matrix: r.faces[0].matrix, hair: r.hair, turn: Math.max(Math.abs(pose.yaw), Math.abs(pose.pitch ?? 0)) });
    }
    worker.terminate();
    if (!views.length) return { error: 'no photo with one face' };
    views.sort((a, b) => a.turn - b.turn);
    const front = views[0];
    // the face weights: every view fitted, weighted by how frontal it is (a turned view says less about the front)
    const wsum = new Float64Array(av.face.length); let total = 0;
    for (const v of views) {
      if (v.turn > F.MAX_TURN * 2) continue;
      const fit = F.fitFace({ points: v.pts, matrix: v.matrix }, P0, deltas), k = Math.cos((v.turn * Math.PI) / 180) ** 2;
      fit.weights.forEach((x, i) => { wsum[i] += x * k; }); total += k;
    }
    const matched = { face: Object.fromEntries(av.face.map((t, i) => [t.name, Math.round((wsum[i] / total) * 1000) / 1000])), ...F.sampleLook(front.px, front.w, front.h, front.pts) };
    if (front.hair) {
      const { mask: m, w: mw, h: mh } = front.hair, { w, h } = front, small = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) small[y * w + x] = m[Math.min(mh - 1, Math.floor(y * mh / h)) * mw + Math.min(mw - 1, Math.floor(x * mw / w))];
      const f = F.hairFeatures(small, w, h, front.pts);
      if (f) { matched.hair = F.pickHair(f).hair; const col = F.hairColour(front.px, small); if (col) matched.hairColor = col; }
    }
    const look = L.cleanLook({ ...lk, ...matched }), ids = faceIds.slice(0, 468), { w, h, pts, px } = front;
    const fitted = A.morph(av, A.solveWeights(av, measurements, look.sex), { sex: look.sex, face: look.face });
    const toModel = F.similarity(pts.slice(0, 468), F.frontOf(fitted, ids)), targets = pts.slice(0, 468).map(toModel.apply);
    const exact = F.exactFace(fitted, av.indices, ids, targets), pos = F.applyExact(Float32Array.from(fitted), exact);
    // the skin texture at 2048, tinted to the face's skin, with the face itself laid on it (js/facematch.js faceLayer)
    const skinImg = await createImageBitmap(await (await fetch(`./assets/skin-${look.sex}.webp`)).blob()), S = 2048;
    const sc = new OffscreenCanvas(S, S), sg = sc.getContext('2d'); sg.drawImage(skinImg, 0, 0, S, S);
    const skin = sg.getImageData(0, 0, S, S).data, tint = [1, 3, 5].map((i) => parseInt(look.skin.slice(i, i + 2), 16) / 255);
    const tinted = new Uint8ClampedArray(skin); for (let i = 0; i < tinted.length; i += 4) for (let c = 0; c < 3; c++) tinted[i + c] = skin[i + c] * tint[c];
    const tris = T.faceTriangles(pts), cam = F.similarity(F.frontOf(pos, faceIds), pts);
    const rp = A.renderPositions(av, pos), rn = A.renderPositions(av, A.normals(pos, av.indices));
    const B = T.bake({ data: px, w, h }, T.feather(T.triMask(pts, tris, w, h), w, h, Math.round(w / 60)), rp, rn, av.render.uv, av.render.tri, ([x, , z]) => cam.apply([x, -z]), S, S);
    const faceRgb = T.colourMatch(B.data, B.alpha, tinted), outPx = new Uint8ClampedArray(tinted);
    for (let i = 0; i < B.alpha.length; i++) { const a = B.alpha[i]; for (let c = 0; c < 3; c++) outPx[i * 4 + c] = tinted[i * 4 + c] * (1 - a) + faceRgb[i * 4 + c] * a; outPx[i * 4 + 3] = 255; }
    sg.putImageData(new ImageData(outPx, S, S), 0, 0);
    const png = b64(new Uint8Array(await (await sc.convertToBlob({ type: 'image/png' })).arrayBuffer()));
    // the meshes, placed: the body (render vertices), eyes, brows, lashes, teeth, tongue, the hairstyle's cards
    const { ball, cornea } = A.eyeTriangles(parts.eyes), meshes = [{ name: 'skin', pos: rp, uv: av.render.uv, tri: av.render.skin }];
    for (const [name, p] of [['eyes', { ...parts.eyes, tri: ball }], ['cornea', { ...parts.eyes, tri: cornea }], ['eyebrows', parts.eyebrows], ['eyelashes', parts.eyelashes], ['teeth', mouth.teeth], ['tongue', mouth.tongue]]) meshes.push({ name, pos: A.placePart(p, pos), uv: p.uv, tri: p.tri });
    if (look.hair) { const hp = Object.values(A.parseParts(await bin(`hair-${look.hair}.bin`)))[0]; meshes.push({ name: 'hair', pos: A.placePart(hp, pos), uv: hp.uv, tri: hp.tri }); }
    const enc = meshes.map((m) => ({ name: m.name, pos: b64(new Uint8Array(Float32Array.from(m.pos).buffer)), uv: b64(new Uint8Array(Float32Array.from(m.uv).buffer)), tri: b64(new Uint8Array(Uint32Array.from(m.tri).buffer)) }));
    return { look, png, meshes: enc, views: views.length, frontTurn: front.turn };
  }, { photos, test: TEST, given });
  if (res.error) { console.error(`studio fit: ${res.error}`); process.exitCode = 3; } // 3: job.py tells the person to choose other photos
  else {
    writeFileSync(join(out, 'skin.png'), Buffer.from(res.png, 'base64'));
    writeFileSync(join(out, 'meshes.json'), JSON.stringify(res.meshes));
    writeFileSync(join(out, 'scene.json'), JSON.stringify({ look: res.look, views: res.views, frontTurn: res.frontTurn }));
    console.log(`studio fit: ${res.views} views read`); // a count only: the job's log is public (constitution VI)
  }
} finally {
  await browser.close(); srv.close();
}
