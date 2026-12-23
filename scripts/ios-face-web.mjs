// The web's own answer for the native app's face match parity test (story 9.7): the face rendered from the avatar
// exactly as the browser tests render it (never a real person's), the face points the web's MediaPipe finds on it,
// and the web's fit, look, 1:1 warp and checks on those points. CI runs this on Linux and hands the folder to the iOS
// simulator tests; nothing here is committed (no face image is kept in the repository).
// Usage: node scripts/ios-face-web.mjs <outDir>
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';
import { serve } from '../tests/e2e/server.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2];
if (!out) { console.error('usage: node scripts/ios-face-web.mjs <outDir>'); process.exit(2); }
mkdirSync(out, { recursive: true });

const srv = await serve(ROOT);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto(srv.url); // the app's page: the modules load from it by URL
  const web = await page.evaluate(async () => {
    const A = await import('./js/avatar.js'), V = await import('./js/view3d.js'), F = await import('./js/facefit.js'), L = await import('./js/look.js'), C = await import('./js/calc.js');
    const bin = async (f) => (await fetch(`./assets/${f}`)).arrayBuffer();
    const av = A.parseAvatar(await bin('avatar.bin')), parts = A.parseParts(await bin('parts.bin'));
    // the test face of tests/e2e/run.mjs: the avatar with set face weights, skin #c68e68ff, no hair, 480 × 600
    const host = document.createElement('div'); document.body.append(host);
    for (const [k, v] of [['width', '480px'], ['height', '600px'], ['position', 'fixed'], ['left', '-2000px']]) host.style.setProperty(k, v);
    const face = Object.fromEntries(av.face.map((t, k) => [t.name, k % 4 === 0 ? 0.8 : k % 4 === 1 ? -0.6 : 0]));
    const none = { positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]), normals: new Float32Array(9), seams: new Float32Array(6) };
    const view = V.createView(host); view.show(av, parts, A.morph(av, {}, { face }), none, { hair: '', skin: '#c68e68ff' }); view.look('face');
    await new Promise((r) => setTimeout(r, 1500)); view.look('face'); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
    const blob = await new Promise((ok) => host.querySelector('canvas').toBlob(ok, 'image/png')); host.remove(); // (the app's CSP refuses fetching data: URLs)
    const png = b64(new Uint8Array(await blob.arrayBuffer()));
    // the photo as Match my face reads it, and its points from the web's face worker (MediaPipe WASM)
    const bitmap = await createImageBitmap(blob);
    const k = Math.min(1, 720 / Math.max(bitmap.width, bitmap.height)), w = Math.round(bitmap.width * k), h = Math.round(bitmap.height * k);
    const g = new OffscreenCanvas(w, h).getContext('2d'); g.drawImage(bitmap, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data;
    const worker = new Worker(new URL('./js/faceworker.js', location.href));
    const res = await new Promise((ok) => { worker.onmessage = (e) => ok(e.data); worker.postMessage({ image: bitmap, hair: true }, [bitmap]); });
    worker.terminate();
    if (res.error || res.faces.length !== 1) return { error: res.error ?? `${res.faces.length} faces` };
    // the web's pipeline (js/facematch.js matchFaceNow) with the class notes' size 8 and the default look
    const faceIds = (await (await fetch('./assets/face-landmarks.json')).json()).ids;
    const pts = res.faces[0].points.map(([x, y]) => [x * w, y * h]), measurements = { ...C.DEFAULTS }, lk = L.cleanLook(L.DEFAULT_LOOK);
    const base = A.morph(av, A.solveWeights(av, measurements, lk.sex), { sex: lk.sex }), P0 = F.frontOf(base, faceIds);
    const deltas = av.face.map((t) => { const at = new Map(); t.ids.forEach((v, i) => at.set(v, i)); return faceIds.map((v) => (at.has(v) ? [t.deltas[at.get(v) * 3], -t.deltas[at.get(v) * 3 + 2]] : [0, 0])); });
    const r = F.fitFace({ points: pts, matrix: res.faces[0].matrix }, P0, deltas);
    const matched = { face: Object.fromEntries(av.face.map((t, i) => [t.name, Math.round(r.weights[i] * 1000) / 1000])), ...F.sampleLook(px, w, h, pts) };
    let hairPick = null;
    if (res.hair) {
      const { mask: m, w: mw, h: mh } = res.hair, small = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) small[y * w + x] = m[Math.min(mh - 1, Math.floor(y * mh / h)) * mw + Math.min(mw - 1, Math.floor(x * mw / w))];
      const f = F.hairFeatures(small, w, h, pts);
      if (f) { hairPick = F.pickHair(f); const col = F.hairColour(px, small); matched.hair = hairPick.hair; if (col) matched.hairColor = col; }
    }
    const look = L.cleanLook({ ...lk, ...matched }), ids = faceIds.slice(0, 468);
    const fitted = A.morph(av, A.solveWeights(av, measurements, look.sex), { sex: look.sex, face: look.face });
    const toModel = F.similarity(pts.slice(0, 468), F.frontOf(fitted, ids)), targets = pts.slice(0, 468).map(toModel.apply);
    const exact = F.exactFace(fitted, av.indices, ids, targets), checks = F.faceChecks(fitted, F.applyExact(Float32Array.from(fitted), exact), av.indices, ids, targets);
    return {
      png, w, h, measurements: Object.fromEntries(['bust', 'waist', 'hip', 'backWaistLength'].map((k2) => [k2, measurements[k2]])),
      points: res.faces[0].points, matrix: res.faces[0].matrix, hair: res.hair ? { w: res.hair.w, h: res.hair.h, mask: b64(res.hair.mask) } : null,
      fit: { weights: r.weights, before: r.before, after: r.after, verdict: r.verdict, regions: r.regions, pose: r.pose },
      sampled: F.sampleLook(px, w, h, pts), hairPick, look,
      exact: { ids: Array.from(exact.ids), dx: Array.from(exact.dx), dz: Array.from(exact.dz), dy: Array.from(exact.dy) }, checks,
    };
  });
  if (web.error) throw new Error(`the web found no single face on the test face: ${web.error}`);
  writeFileSync(join(out, 'test-face.png'), Buffer.from(web.png, 'base64'));
  delete web.png;
  writeFileSync(join(out, 'web-face.json'), `${JSON.stringify(web)}\n`);
  console.log(`web: ${web.fit.verdict}, after ${(web.fit.after * 100).toFixed(2)}%, ${web.exact.ids.length} vertices moved, checks ${web.checks.map((c) => (c.ok ? '✓' : '✗')).join('')}, hair ${web.hairPick?.hair ?? 'none'}`);
} finally {
  await browser.close(); srv.close();
}
