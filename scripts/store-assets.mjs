// App Store screenshots and video ads, made from the running app.
// Run: npm run store   (needs Playwright's Chromium and ffmpeg)
// Output: store/<device>/NN-name.png (exact App Store sizes, RGB) and store/video/*.mp4
import { createRequire } from 'node:module';
import { mkdirSync, rmSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { serve } from '../tests/e2e/server.mjs';
import { BRAND, logoSVG } from '../js/brand.js';

const require = createRequire(process.env.NODE_PATH ? `${process.env.NODE_PATH}/` : import.meta.url);
const { chromium } = require('playwright');
const root = new URL('..', import.meta.url).pathname;
const out = `${root}store/`;
const tmp = `${out}.tmp/`;
rmSync(out, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });

// [folder, width, height, css viewport w, h, scale, landscape?]
const DEVICES = [
  ['iphone-6.9', 1320, 2868, 440, 956, 3],
  ['iphone-6.5', 1284, 2778, 428, 926, 3],
  ['ipad-13', 2064, 2752, 1032, 1376, 2],
];
const LANDSCAPE = ['iphone-6.9-landscape', 2868, 1320, 956, 440, 3];

// Every screen: [file, headline, subline, prepare(page)]
const SHOTS = [
  ['01-measure', 'Your measurements, your block', 'Type in inches or cm. Profiles for every client.', async (p) => { await tab(p, 'view-measure'); }],
  ['02-patterns', 'Two patterns, one tap', 'Pattern 1: two darts for a full bust. Pattern 2: one dart.', async (p) => { await tab(p, 'view-measure'); await p.evaluate(() => document.querySelector('#seg-pattern').scrollIntoView({ block: 'center' })); }],
  ['03-steps', 'Every step, every calculation', 'Follows the class notes to the eighth of an inch.', async (p) => { await tab(p, 'view-steps'); }],
  ['04-pattern', 'Front and back, ready to trace', 'Darts below the waist and a 3" gap between pieces.', async (p) => { await tab(p, 'view-pattern'); await p.selectOption('#step-select', ''); }],
  ['05-step-by-step', 'Watch the draft grow', 'Step through the pattern. Each step is highlighted.', async (p) => { await tab(p, 'view-pattern'); await p.selectOption('#step-select', '20'); }],
  ['06-curves', 'Standard curves you can tune', '45° armhole guide, neckline and hip settings.', async (p) => { await tab(p, 'view-measure'); await p.evaluate(() => document.querySelector('#curves').scrollIntoView({ block: 'center' })); }],
  ['07-cutting', 'Seam allowance and grainline', 'Cut 2 back, cut 1 front on the fold.', async (p) => { await p.click('#seg-seam button[data-v="0.625"]'); await tab(p, 'view-pattern'); await p.selectOption('#step-select', ''); }],
  ['08-export', 'Print full size or share', 'Tiled 1:1 PDF, PNG, SVG and the full calculation sheet.', async (p) => { await tab(p, 'view-export'); }],
  ['09-profiles', 'One app for every client', 'Save, duplicate and share measurements by link.', async (p) => { await tab(p, 'view-measure'); await p.click('#btn-profiles'); }],
];

async function tab(p, id) {
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  await p.click(`.tab[data-view=${id}]`);
  await p.evaluate(() => window.scrollTo(0, 0));
}

const srv = await serve(root);
const browser = await chromium.launch();

async function appPage(w, h, scale, dark = false, video = null) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h }, deviceScaleFactor: scale, isMobile: true, hasTouch: true,
    colorScheme: dark ? 'dark' : 'light', ...(video ? { recordVideo: video } : {}),
  });
  // A clean first run, without the install hint.
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('bodice.v2')) localStorage.setItem('bodice.v2', JSON.stringify({ v: 2, prefs: { installHint: false } }));
  });
  const p = await ctx.newPage();
  await p.goto(srv.url);
  await p.waitForSelector('#pattern-canvas', { state: 'attached' });
  return { ctx, p };
}

const shot = (p, file) => p.screenshot({ path: file, animations: 'disabled' });

// Marketing frame: brand background, headline, screenshot in a phone outline.
function frameHTML(img, W, H, head, sub, landscape) {
  const pad = Math.round(W * 0.06);
  const headSize = Math.round((landscape ? H : W) * (landscape ? 0.075 : 0.07));
  return `<!doctype html><html><head><style>
  *{margin:0;box-sizing:border-box}
  body{width:${W}px;height:${H}px;overflow:hidden;font-family:-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif;
    background:linear-gradient(160deg,${BRAND.blue},${BRAND.pink});color:#fff;display:flex;
    flex-direction:${landscape ? 'row' : 'column'};align-items:center;padding:${pad}px;gap:${pad}px}
  .txt{${landscape ? 'flex:0 0 32%' : 'text-align:center'}}
  .logo{margin-bottom:${Math.round(headSize * 0.5)}px}
  h1{font-size:${headSize}px;font-weight:800;letter-spacing:-.01em;line-height:1.08}
  p{font-size:${Math.round(headSize * 0.48)}px;opacity:.92;margin-top:${Math.round(headSize * 0.35)}px;line-height:1.3}
  .dev{flex:1;min-height:0;min-width:0;display:flex;align-items:${landscape ? 'center' : 'flex-start'};justify-content:center}
  .dev img{max-width:100%;max-height:100%;border-radius:${Math.round(W * (landscape ? 0.012 : 0.06))}px;
    border:${Math.round(Math.min(W, H) * 0.012)}px solid #111;box-shadow:0 ${Math.round(H * 0.01)}px ${Math.round(H * 0.03)}px rgba(0,0,0,.35);background:#111}
  </style></head><body><div class="txt"><div class="logo">${logoSVG({ size: Math.round(headSize * 1.6), id: 'l' })}</div><h1>${head}</h1><p>${sub}</p></div>
  <div class="dev"><img src="data:image/png;base64,${img.toString('base64')}"></div></body></html>`;
}

async function frame(raw, file, W, H, head, sub, landscape = false) {
  const { readFileSync } = await import('node:fs');
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  await p.setContent(frameHTML(readFileSync(raw), W, H, head, sub, landscape));
  await p.waitForLoadState('load');
  await p.screenshot({ path: file, type: 'png', omitBackground: false });
  await ctx.close();
}

// ---------- screenshots ----------
for (const [dir, W, H, vw, vh, s] of DEVICES) {
  for (const dark of [false, true]) {
    const folder = `${out}${dir}${dark ? '-dark' : ''}/`;
    mkdirSync(folder, { recursive: true });
    const { ctx, p } = await appPage(vw, vh, s, dark);
    for (const [name, head, sub, prep] of SHOTS) {
      await prep(p);
      await p.waitForTimeout(400);
      const raw = `${tmp}${dir}-${dark ? 'd' : 'l'}-${name}.png`;
      await shot(p, raw);
      await frame(raw, `${folder}${name}.png`, W, H, head, sub);
      await p.click('#seg-seam button[data-v="0"]').catch(() => {});
    }
    await ctx.close();
  }
}
{
  const [dir, W, H, vw, vh, s] = LANDSCAPE;
  mkdirSync(`${out}${dir}/`, { recursive: true });
  const { ctx, p } = await appPage(vw, vh, s);
  await p.click('#seg-seam button[data-v="0.625"]');
  await tab(p, 'view-pattern');
  await p.evaluate(() => window.scrollTo(0, 300));
  await p.waitForTimeout(400);
  await shot(p, `${tmp}land.png`);
  await frame(`${tmp}land.png`, `${out}${dir}/01-pattern-landscape.png`, W, H, 'Turn it sideways', 'More room for the pattern in landscape.', true);
  await ctx.close();
}

// ---------- video ----------
const vdir = `${out}video/`;
mkdirSync(vdir, { recursive: true });
{
  const VW = 443, VH = 960;
  const { ctx, p } = await appPage(VW, VH, 2, false, { dir: tmp, size: { width: VW * 2, height: VH * 2 } });
  const t0 = Date.now();
  // Caption bar and full-screen cards, built with the DOM (the app's CSP allows no inline style text).
  const card = async (title, sub, ms) => {
    await p.evaluate(([svg, title, sub]) => {
      const d = document.createElement('div');
      d.id = 'ad-card';
      Object.assign(d.style, { position: 'fixed', inset: '0', zIndex: '99', display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', gap: '18px', background: 'linear-gradient(160deg,#0a84ff,#ff375f)', color: '#fff', textAlign: 'center', padding: '32px' });
      const img = new Image(); img.src = `data:image/svg+xml;base64,${btoa(svg)}`; img.width = 128; img.height = 128;
      const h = document.createElement('div'); h.textContent = title; Object.assign(h.style, { fontSize: '34px', fontWeight: '800' });
      const s = document.createElement('div'); s.textContent = sub; Object.assign(s.style, { fontSize: '19px', opacity: '.92' });
      d.append(img, h, s); document.body.append(d);
    }, [logoSVG({ size: 128, id: 'v' }), title, sub]);
    await p.waitForTimeout(ms);
    await p.evaluate(() => document.getElementById('ad-card')?.remove());
  };
  const caption = (text) => p.evaluate((text) => {
    let d = document.getElementById('ad-cap');
    if (!d) {
      d = document.createElement('div'); d.id = 'ad-cap';
      Object.assign(d.style, { position: 'fixed', left: '16px', right: '16px', bottom: '96px', zIndex: '98', padding: '14px 18px', borderRadius: '16px',
        background: 'rgba(0,0,0,.78)', color: '#fff', fontSize: '20px', fontWeight: '700', textAlign: 'center', pointerEvents: 'none' });
      document.body.append(d);
    }
    d.textContent = text;
  }, text);

  await card(BRAND.name, 'Draft your bodice block, step by step.', 2400);
  await caption('Enter your measurements');
  await p.fill('#f-bust', ''); await p.type('#f-bust', '36 4/8', { delay: 90 });
  await p.fill('#f-waist', ''); await p.type('#f-waist', '29', { delay: 90 });
  await p.locator('#f-waist').blur();
  await p.waitForTimeout(500);
  await caption('Pattern 1 or Pattern 2');
  await p.evaluate(() => document.querySelector('#seg-pattern').scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(500);
  await p.click('#seg-pattern button[data-v="1"]'); await p.waitForTimeout(700);
  await p.click('#seg-pattern button[data-v="2"]'); await p.waitForTimeout(700);
  await caption('Every calculation shown');
  await tab(p, 'view-steps');
  await p.mouse.wheel(0, 900); await p.waitForTimeout(900);
  await p.mouse.wheel(0, 900); await p.waitForTimeout(900);
  await caption('Watch the pattern draft itself');
  await tab(p, 'view-pattern');
  await p.selectOption('#step-select', '1');
  for (let i = 0; i < 25; i++) { await p.click('#step-next'); await p.waitForTimeout(260); }
  await caption('Seam allowance & grainline');
  await tab(p, 'view-measure');
  await p.evaluate(() => document.querySelector('#seg-seam').scrollIntoView({ block: 'center' }));
  await p.click('#seg-seam button[data-v="0.625"]'); await p.waitForTimeout(500);
  await tab(p, 'view-pattern'); await p.selectOption('#step-select', ''); await p.waitForTimeout(1500);
  await caption('Print full size, at home');
  await tab(p, 'view-export'); await p.waitForTimeout(1600);
  await p.evaluate(() => document.getElementById('ad-cap')?.remove());
  await card('Free. Works offline.', BRAND.url.replace('https://', ''), 2600);
  const secs = (Date.now() - t0) / 1000;
  const video = p.video();
  await ctx.close();
  renameSync(await video.path(), `${tmp}raw.webm`);
  console.log(`recorded ${secs.toFixed(1)} s`);
}
await browser.close();
srv.close();

// ffmpeg: drop the first blank frames, H.264 30 fps, a silent audio track (stores expect one), three sizes.
const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });
const enc = ['-r', '30', '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'slow',
  '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart'];
const src = ['-ss', '0.4', '-i', `${tmp}raw.webm`, '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo'];
ff([...src, '-vf', 'scale=886:1920:flags=lanczos,setsar=1', '-t', '30', ...enc, `${vdir}app-preview-886x1920.mp4`]);
ff([...src, '-vf', 'scale=-2:1920:flags=lanczos,pad=1080:1920:(ow-iw)/2:0:color=0x0a84ff,setsar=1', '-t', '30', ...enc, `${vdir}ad-1080x1920.mp4`]);
ff([...src, '-vf', 'scale=-2:1080:flags=lanczos,pad=1920:1080:(ow-iw)/2:0:color=0x0a84ff,setsar=1', '-t', '30', ...enc, `${vdir}ad-1920x1080.mp4`]);

rmSync(tmp, { recursive: true, force: true });
writeFileSync(`${out}README.md`, `# Store assets\n\nGenerated by \`npm run store\` (scripts/store-assets.mjs). Do not edit by hand.\n\n`
  + `- iphone-6.9 (1320x2868), iphone-6.5 (1284x2778), ipad-13 (2064x2752): light and -dark sets, ${SHOTS.length} screens each\n`
  + '- iphone-6.9-landscape (2868x1320)\n- video/app-preview-886x1920.mp4 (App Store app preview), ad-1080x1920.mp4 (vertical social), ad-1920x1080.mp4\n');
console.log(readdirSync(out).join(', '));
