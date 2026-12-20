#!/usr/bin/env node
// Builds assets/face-landmarks.json: for each of MediaPipe's 478 face landmarks, the avatar body vertex it sits on.
// The avatar's bare face is rendered front-on in Chromium (the app's own view), MediaPipe finds the landmarks on that
// render, and each is matched to the nearest visible body vertex in the same view. No real person's face is used.
//   node scripts/face-landmarks.mjs
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { serve } from '../tests/e2e/server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = new URL('../', import.meta.url).pathname;
const srv = await serve(root), b = await chromium.launch();
try {
  const p = await b.newPage({ viewport: { width: 640, height: 800 } });
  p.on('pageerror', (e) => console.error('page error:', e.message));
  await p.goto(`${srv.url}index.html`);
  const out = await p.evaluate(async () => {
    document.body.replaceChildren();
    const host = document.createElement('div'); host.className = 'face-render'; document.body.append(host);
    host.style.setProperty('width', '640px'); host.style.setProperty('height', '800px');
    const A = await import('./js/avatar.js'), V = await import('./js/view3d.js');
    const avatar = A.parseAvatar(await (await fetch('./assets/avatar.bin')).arrayBuffer());
    const parts = A.parseParts(await (await fetch('./assets/parts.bin')).arrayBuffer());
    const pos = avatar.base.female, none = { positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]), normals: new Float32Array(9), seams: new Float32Array(6) };
    const view = V.createView(host);
    view.show(avatar, parts, pos, none, { hair: '' });
    view.look('face');
    await new Promise((r) => setTimeout(r, 1500)); // the textures arrive
    view.look('face');
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const image = await createImageBitmap(host.querySelector('canvas'));
    const worker = new Worker(new URL('./js/faceworker.js', location.href));
    const res = await new Promise((resolve) => { worker.onmessage = (e) => resolve(e.data); worker.postMessage({ image }, [image]); });
    if (res.error || res.faces.length !== 1) return { error: res.error ?? `${res.faces.length} faces found on the render` };
    const proj = view.project(pos), lms = res.faces[0].points, ids = [];
    let worst = 0;
    for (const [x, y] of lms) { // the nearest vertex on screen among those nearest the camera there
      let best = -1, bd = Infinity;
      for (let i = 0; i < proj.length; i++) {
        const [px, py, pz] = proj[i], d = (px - x) ** 2 + (py - y) ** 2 + Math.max(0, pz - 0.9) * 1e-3;
        if (d < bd) { bd = d; best = i; }
      }
      ids.push(best); worst = Math.max(worst, Math.sqrt(bd));
    }
    return { ids, worst };
  });
  if (out.error) throw new Error(out.error);
  writeFileSync(new URL('assets/face-landmarks.json', `file://${root}`), `${JSON.stringify({ v: 1, ids: out.ids })}\n`);
  console.log(`assets/face-landmarks.json: ${out.ids.length} landmarks, farthest ${(out.worst * 640).toFixed(1)} px from its vertex`);
} finally { await b.close(); srv.close(); }
