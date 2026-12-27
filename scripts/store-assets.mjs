// App Store screenshots and video ads, made from the running app.
// Run: npm run store   (needs Playwright's Chromium and ffmpeg)
// Output: store/<device>/NN-name.png (exact App Store sizes, RGB) and store/video/*.mp4
import { createRequire } from 'node:module';
import { mkdirSync, rmSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { serve } from '../tests/e2e/server.mjs';
import { BRAND, logoSVG } from '../js/brand.js';
import { sealVault, changeVault } from '../js/vault.js';
import { makeLock } from '../js/applock.js';

const require = createRequire(process.env.NODE_PATH ? `${process.env.NODE_PATH}/` : import.meta.url);
const { chromium } = require('playwright');
const root = new URL('..', import.meta.url).pathname;
const out = `${root}store/`;
const tmp = `${out}.tmp/`;
// STORE_ONLY=video: remake only the videos, keep the screenshots.
const VIDEO_ONLY = process.env.STORE_ONLY === 'video';
// STORE_ONLY=shots: remake only the screenshots and Messenger images, keep the videos.
const SHOTS_ONLY = process.env.STORE_ONLY === 'shots';
// Voiceover with Piper (offline neural TTS): PIPER = path of the piper binary, PIPER_VOICE = .onnx voice.
const PIPER = process.env.PIPER, PIPER_VOICE = process.env.PIPER_VOICE;
if (VIDEO_ONLY) rmSync(`${out}video/`, { recursive: true, force: true });
else if (SHOTS_ONLY) { // keep the videos (video/ and messenger/*.mp4)
  for (const d of readdirSync(out).filter((n) => !['video', 'messenger', 'README.md'].includes(n))) rmSync(`${out}${d}`, { recursive: true, force: true });
  for (const f of readdirSync(`${out}messenger/`).filter((n) => n.endsWith('.jpg'))) rmSync(`${out}messenger/${f}`);
} else rmSync(out, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });

// Class notes and users for the screens: a made-up vault and made-up users only (never the real notes or a real passphrase).
const FAST = { argon2: { m: 64, t: 1, p: 1 } };
const SAMPLE = `# Sample class notes\n\nThese are **sample** notes for the screenshots.\n\n- Step 1: square the paper\n- Step 2: mark the bust line\n\n| Measure | Inches |\n|---|---|\n| Bust | 35 1/2 |\n| Waist | 28 |\n`;
const DEMO_PASS = 'demo-store-pass';
async function demoVault() {
  const { text, key } = await sealVault([{ name: 'notes.md', caption: 'Class notes (typed)', type: 'text/markdown', data: Buffer.from(SAMPLE).toString('base64') }], { passphrase: DEMO_PASS, ...FAST });
  const dev = (id, name, extra) => ({ id, name, iv: 'AAAAAAAAAAAAAAAA', wrapped: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', registered: '2026-12-15', ...extra });
  let t = await changeVault(text, key, { totp: 'JBSWY3DPEHPK3PXP' });
  t = await changeVault(t, key, { setCode: { ref: 'passphrase', on: false } }); // the demo passphrase opens it without a code
  t = await changeVault(t, key, { addPasskey: dev('QW5h', "Ana's iPhone", { owner: 'Ana', code: false }) });
  t = await changeVault(t, key, { addPasskey: dev('QmVh', "Bea's iPad", { owner: 'Bea', epk: { x: 'x', y: 'y' }, code: true }) });
  t = await changeVault(t, key, { addTag: { id: 'dGFnMTIzNDU2', name: 'Studio tag', iv: 'AAAAAAAAAAAAAAAA', wrapped: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', code: true } });
  return t;
}
const VAULT = await demoVault();
const USERS = { v: 1, users: await Promise.all(['Ana', 'Bea'].map(async (name, i) => ({ id: `u${i}`, name, ...(await makeLock('{"v":2,"prefs":{"installHint":false}}', { passphrase: DEMO_PASS, ...FAST })).record }))) };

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
  ['06-curves', 'Standard curves you can tune', '45° armhole guide, neckline and hip settings.', async (p) => { await tab(p, 'view-measure'); await p.evaluate(() => { document.querySelector('#advanced').open = true; document.querySelector('#curves').scrollIntoView({ block: 'center' }); }); }],
  ['07-cutting', 'Seam allowance and grainline', 'Cut 2 back, cut 1 front on the fold.', async (p) => { await p.click('#seg-seam button[data-v="0.625"]'); await tab(p, 'view-pattern'); await p.selectOption('#step-select', ''); }],
  ['08-export', 'Print full size or share', 'Tiled 1:1 PDF, PNG, SVG and the full calculation sheet.', async (p) => { await tab(p, 'view-export'); }],
  ['09-profiles', 'One app for every client', 'Save, duplicate and share measurements by link.', async (p) => { await tab(p, 'view-measure'); await p.click('#btn-profiles'); }],
  ['10-notes', 'Your class notes, sealed', 'Open them with Face ID, a PIN, an NFC tag or a 6-digit code.', async (p) => { await tab(p, 'view-measure'); await openNotes(p); }],
  ['11-devices', 'Share them with your devices', 'Register a new phone, approve it, choose what each one needs.', async (p) => { await tab(p, 'view-measure'); await openNotes(p, true); }],
  ['12-users', 'Everyone keeps their own', 'Users on one device, each with their own profiles and lock.', async (p) => { await lockScreen(p); }],
];

// The notes sheet: locked (the ways in), or unlocked with the demo passphrase and scrolled to the approved devices.
async function openNotes(p, unlocked = false) {
  await p.click('#btn-notes');
  if (!unlocked) return;
  await p.fill('#notes-pass', DEMO_PASS); await p.click('#notes-unlock');
  await p.waitForFunction(() => document.getElementById('notes-msg').textContent.startsWith('Unlocked'));
  await p.evaluate(() => { const t = document.getElementById('faceid-title'); t.scrollIntoView({ block: 'start' }); t.closest('dialog').scrollBy(0, -64); }); // clear of the sheet's header
}
// The lock screen with two users: shown in place, then put back.
async function lockScreen(p) {
  await p.evaluate((users) => {
    const lock = document.getElementById('app-lock');
    document.body.classList.add('app-locked'); lock.hidden = false; lock.inert = false;
    const logo = document.querySelector('.brand-logo[data-size="72"] svg'); if (logo) document.getElementById('lock-logo').replaceChildren(logo.cloneNode(true));
    const bar = document.getElementById('lock-users'); bar.hidden = false;
    document.getElementById('lock-title').textContent = 'Who is sewing?';
    bar.replaceChildren(...users.map((n, i) => {
      const b = document.createElement('button'); b.className = `user-tile${i ? '' : ' on'}`; b.setAttribute('aria-pressed', String(!i));
      const a = document.createElement('span'); a.className = `tile-avatar tile-c${i}`; a.textContent = n[0];
      const t = document.createElement('span'); t.className = 'tile-name'; t.textContent = n;
      const l = document.createElement('span'); l.className = 'tile-lock'; l.textContent = 'Locked';
      b.append(a, t, l); return b;
    }));
  }, USERS.users.map((u) => u.name));
}
const unlockScreen = (p) => p.evaluate(() => { document.body.classList.remove('app-locked'); document.getElementById('app-lock').hidden = true; });

// Seam allowance back to None without clicking a hidden control.
const resetSeam = (p) => p.evaluate(() => document.querySelector('#seg-seam button[data-v="0"]')?.click());

async function tab(p, id) {
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  await unlockScreen(p);
  await p.click(`.tab[data-view=${id}]`);
  await p.evaluate(() => window.scrollTo(0, 0));
}

const srv = await serve(root);
const browser = await chromium.launch();

async function appPage(w, h, scale, dark = false, video = null) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h }, deviceScaleFactor: scale, isMobile: true, hasTouch: true,
    colorScheme: dark ? 'dark' : 'light', ...(video ? { recordVideo: video } : {}),
    serviceWorkers: 'block', // so the demo vault below is the one fetched (a service worker would bypass the route)
  });
  // A clean first run, without the install hint.
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('bodice.v2')) localStorage.setItem('bodice.v2', JSON.stringify({ v: 2, prefs: { installHint: false } }));
  });
  const p = await ctx.newPage();
  await p.route('**/notes/notes.enc.json*', (r) => r.fulfill({ contentType: 'application/json', body: VAULT })); // the demo vault, never the real one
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

async function frame(raw, file, W, H, head, sub, landscape = false, type = 'png') {
  const { readFileSync } = await import('node:fs');
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  await p.setContent(frameHTML(readFileSync(raw), W, H, head, sub, landscape));
  await p.waitForLoadState('load');
  await p.screenshot({ path: file, type, ...(type === 'jpeg' ? { quality: 85 } : {}), omitBackground: false });
  await ctx.close();
}

// ---------- screenshots ----------
for (const [dir, W, H, vw, vh, s] of VIDEO_ONLY ? [] : DEVICES) {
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
      await resetSeam(p);
    }
    await ctx.close();
  }
}
if (!VIDEO_ONLY) {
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

// ---------- Messenger: 9:16 and 16:9 JPEG frames, small enough to send in chat ----------
if (!VIDEO_ONLY) {
  const mdir = `${out}messenger/`;
  mkdirSync(mdir, { recursive: true });
  const { ctx, p } = await appPage(360, 640, 3);
  for (const [name, head, sub, prep] of SHOTS) {
    await prep(p);
    await p.waitForTimeout(400);
    await shot(p, `${tmp}m-${name}.png`);
    await frame(`${tmp}m-${name}.png`, `${mdir}${name}.jpg`, 1080, 1920, head, sub, false, 'jpeg');
    await resetSeam(p);
  }
  await ctx.close();
  const l = await appPage(640, 360, 3);
  await l.p.click('#seg-seam button[data-v="0.625"]');
  await tab(l.p, 'view-pattern');
  await l.p.evaluate(() => window.scrollTo(0, 300));
  await l.p.waitForTimeout(400);
  await shot(l.p, `${tmp}m-land.png`);
  await frame(`${tmp}m-land.png`, `${mdir}10-landscape.jpg`, 1920, 1080, 'Turn it sideways', 'More room for the pattern in landscape.', true, 'jpeg');
  await l.ctx.close();
}

if (SHOTS_ONLY) { await browser.close(); srv.close(); } else {
// ---------- video ----------
const vdir = `${out}video/`;
mkdirSync(vdir, { recursive: true });
const LINES = [
  'Meet Basic Bodice Block. Draft your bodice block, step by step.',
  'Enter your measurements, in inches or centimeters.',
  'Choose pattern one, with two darts for a fuller bust, or pattern two, with one dart.',
  'Every step and every calculation is shown, just like your class notes.',
  'Then watch your pattern draft itself, line by line.',
  'Add seam allowance and grainlines. It is ready to cut.',
  'Here is your finished pattern, exactly as you save it.',
  'Print it full size at home, or save it as a P D F.',
  'Your class notes stay sealed. Open them with Face ID, a PIN, an N F C tag, or a six digit code.',
  'Share them with your other devices, and give everyone their own profiles behind their own lock.',
  'Basic Bodice Block. Free, and it works offline.',
];
// Voiceover lines first, so each scene can last as long as its line.
const voice = [];
if (PIPER && PIPER_VOICE) {
  for (const [i, text] of LINES.entries()) {
    const file = `${tmp}vo-${i}.wav`;
    execFileSync(PIPER, ['-m', PIPER_VOICE, '-f', file, '--length-scale', '0.95', '--sentence-silence', '0.15'], { input: text, stdio: ['pipe', 'ignore', 'ignore'] });
    const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString());
    voice.push({ file, dur });
  }
}
// One narrated take at a css viewport, recorded edge to edge and upscaled to the output size.
async function record(name, VW, VH, scale) {
  const timeline = [];
  const tRec = Date.now();
  const land = VW > VH;
  // Playwright records CSS pixels (deviceScaleFactor is ignored): record at the viewport size, ffmpeg upscales.
  const { ctx, p } = await appPage(VW, VH, scale, false, { dir: tmp, size: { width: VW, height: VH } });
  // Caption bar and full-screen cards, built with the DOM (the app's CSP allows no inline style text).
  const hideCard = () => p.evaluate(() => document.getElementById('ad-card')?.remove());
  const showCard = async (title, sub) => {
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
  };
  const caption = (text) => p.evaluate(([text, land]) => {
    let d = document.getElementById('ad-cap');
    if (!d) {
      d = document.createElement('div'); d.id = 'ad-cap';
      Object.assign(d.style, { position: 'fixed', left: land ? '25%' : '16px', right: land ? '25%' : '16px', bottom: land ? '64px' : '96px', zIndex: '98', padding: '14px 18px', borderRadius: '16px',
        background: 'rgba(0,0,0,.78)', color: '#fff', fontSize: '20px', fontWeight: '700', textAlign: 'center', pointerEvents: 'none' });
      document.body.append(d);
    }
    d.textContent = text;
  }, [text, land]);

  // Scenes: [voiceover line, action]. Each scene lasts at least as long as its line.
  const scenes = [
    ['Meet Basic Bodice Block. Draft your bodice block, step by step.', async () => {
      await showCard(BRAND.name, 'Draft your bodice block, step by step.'); await p.waitForTimeout(2400); await hideCard();
    }],
    ['Enter your measurements, in inches or centimeters.', async () => {
      await caption('Enter your measurements');
      await p.focus('#f-bust'); await p.waitForTimeout(250); await p.fill('#f-bust', ''); await p.keyboard.type('35 4/8', { delay: 90 });
      await p.focus('#f-waist'); await p.waitForTimeout(250); await p.fill('#f-waist', ''); await p.keyboard.type('28', { delay: 90 });
      await p.locator('#f-waist').blur();
    }],
    ['Choose pattern one, with two darts for a fuller bust, or pattern two, with one dart.', async () => {
      await caption('Pattern 1 or Pattern 2');
      await p.evaluate(() => document.querySelector('#seg-pattern').scrollIntoView({ block: 'center' }));
      await p.waitForTimeout(500);
      await p.click('#seg-pattern button[data-v="1"]'); await p.waitForTimeout(900);
      await p.click('#seg-pattern button[data-v="2"]');
    }],
    ['Every step and every calculation is shown, just like your class notes.', async () => {
      await caption('Every calculation shown');
      await tab(p, 'view-steps');
      await p.mouse.wheel(0, 900); await p.waitForTimeout(900);
      await p.mouse.wheel(0, 900);
    }],
    ['Then watch your pattern draft itself, line by line.', async (dur) => {
      await caption('Watch the pattern draft itself');
      await tab(p, 'view-pattern');
      await p.selectOption('#step-select', '1');
      // Full screen: the drawing fills the frame, no page background around it.
      await p.click('#btn-full'); await p.waitForTimeout(300);
      const n = await p.$$eval('#step-select option', (o) => o.length - 1), each = Math.max(120, Math.min(260, (dur * 1000) / n - 40));
      for (let i = 0; i < n; i++) { await p.click('#fs-next', { force: true }); await p.waitForTimeout(each); }
    }],
    ['Add seam allowance and grainlines. It is ready to cut.', async () => {
      await caption('Seam allowance & grainline');
      await p.click('#fs-close');
      await tab(p, 'view-measure');
      await p.evaluate(() => document.querySelector('#seg-seam').scrollIntoView({ block: 'center' }));
      await p.click('#seg-seam button[data-v="0.625"]'); await p.waitForTimeout(500);
      await tab(p, 'view-pattern'); await p.selectOption('#step-select', '');
      await p.click('#btn-full');
    }],
    ['Here is your finished pattern, exactly as you save it.', async () => {
      await caption('Your pattern, ready to print');
      await p.click('#fs-close');
      // The same image the PNG export saves, shown edge to edge.
      await p.evaluate(async () => {
        const url = URL.createObjectURL(await window.__bodice.pngBlob());
        const d = document.createElement('div'); d.id = 'ad-png';
        Object.assign(d.style, { position: 'fixed', inset: '0', zIndex: '97', background: '#fff', display: 'flex', padding: '8px' });
        const img = new Image(); img.src = url; Object.assign(img.style, { width: '100%', height: '100%', objectFit: 'contain' });
        d.append(img); document.body.append(d);
        await img.decode();
      });
    }],
    ['Print it full size at home, or save it as a P D F.', async () => {
      await caption('Print full size, at home');
      await p.evaluate(() => document.getElementById('ad-png')?.remove());
      await tab(p, 'view-export');
    }],
    ['Your class notes stay sealed. Open them with Face ID, a PIN, an N F C tag, or a six digit code.', async () => {
      await caption('Class notes, sealed');
      await tab(p, 'view-measure');
      await openNotes(p); await p.waitForTimeout(900);
      await p.fill('#notes-pass', ''); await p.focus('#notes-pass'); await p.keyboard.type(DEMO_PASS, { delay: 45 }); await p.click('#notes-unlock');
      await p.waitForFunction(() => document.getElementById('notes-msg').textContent.startsWith('Unlocked'));
    }],
    ['Share them with your other devices, and give everyone their own profiles behind their own lock.', async () => {
      await caption('Devices and users');
      await p.evaluate(() => document.getElementById('faceid-title').scrollIntoView({ behavior: 'smooth', block: 'start' }));
      await p.waitForTimeout(2200);
      await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
      await lockScreen(p);
    }],
    ['Basic Bodice Block. Free, and it works offline.', async () => {
      await unlockScreen(p);
      await p.evaluate(() => document.getElementById('ad-cap')?.remove());
      await showCard('Free. Works offline.', BRAND.url.replace('https://', '')); await p.waitForTimeout(2600);
    }],
  ];
  for (const [i, [text, act]] of scenes.entries()) {
    const dur = voice[i]?.dur ?? 0;
    const start = Date.now();
    timeline.push((start - tRec) / 1000);
    await act(dur);
    const left = start + dur * 1000 + 350 - Date.now();
    if (left > 0) await p.waitForTimeout(left);
    void text;
  }
  const secs = (Date.now() - tRec) / 1000;
  const video = p.video();
  await ctx.close();
  renameSync(await video.path(), `${tmp}${name}.webm`);
  console.log(`recorded ${name} ${secs.toFixed(1)} s`);
  return { raw: `${tmp}${name}.webm`, timeline, secs };
}
const takes = {
  preview: await record('preview', 443, 960, 2), // App Store preview 886x1920
  portrait: await record('portrait', 540, 960, 2), // 1080x1920, full frame
  landscape: await record('landscape', 960, 540, 2), // 1920x1080, full frame
};
await browser.close();
srv.close();

// ffmpeg: drop the first blank frames, H.264 30 fps, voiceover (or a silent track: stores expect audio).
const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });
const TRIM = 0.4;
function make({ raw, timeline, secs }, vf, file, { maxSecs = 0, messenger = false } = {}) {
  // App Store previews are 30 s at most: speed the whole take up a little rather than cut the end card.
  const speed = maxSecs && secs - TRIM > maxSecs ? (secs - TRIM) / maxSecs : 1;
  const src = ['-ss', String(TRIM), '-i', raw];
  let audio;
  if (voice.length) {
    voice.forEach((v) => src.push('-i', v.file));
    const parts = voice.map((v, i) => `[${i + 1}:a]aresample=48000,adelay=${Math.max(0, Math.round((timeline[i] - TRIM) * 1000))}:all=1[v${i}]`);
    audio = `${parts.join(';')};${voice.map((_, i) => `[v${i}]`).join('')}amix=inputs=${voice.length}:normalize=0,apad,`
      + `${speed > 1 ? `atempo=${speed.toFixed(4)},` : ''}loudnorm=I=-16:TP=-1.5[a]`;
  } else {
    src.push('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo');
    audio = '[1:a]anull[a]';
  }
  const v = `${vf}${speed > 1 ? `,setpts=PTS/${speed.toFixed(4)}` : ''}`;
  // Messenger: main profile, capped bitrate, 44.1 kHz AAC, well under its 25 MB limit.
  const enc = messenger
    ? ['-c:v', 'libx264', '-profile:v', 'main', '-crf', '23', '-maxrate', '4M', '-bufsize', '8M', '-c:a', 'aac', '-b:a', '128k', '-ar', '44100']
    : ['-c:v', 'libx264', '-profile:v', 'high', '-crf', '20', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000'];
  ff([...src, '-filter_complex', `[0:v]${v}[v];${audio}`, '-map', '[v]', '-map', '[a]',
    '-t', String(maxSecs || (secs - TRIM) + 0.2), '-r', '30', '-pix_fmt', 'yuv420p', '-preset', 'slow', ...enc, '-movflags', '+faststart', file]);
}
const mdir = `${out}messenger/`;
mkdirSync(mdir, { recursive: true });
make(takes.preview, 'scale=886:1920:flags=lanczos,setsar=1', `${vdir}app-preview-886x1920.mp4`, { maxSecs: 30 });
make(takes.portrait, 'scale=1080:1920:flags=lanczos,setsar=1', `${vdir}ad-1080x1920.mp4`);
make(takes.landscape, 'scale=1920:1080:flags=lanczos,setsar=1', `${vdir}ad-1920x1080.mp4`);
make(takes.portrait, 'scale=1080:1920:flags=lanczos,setsar=1', `${mdir}ad-1080x1920.mp4`, { messenger: true });
make(takes.landscape, 'scale=1920:1080:flags=lanczos,setsar=1', `${mdir}ad-1920x1080.mp4`, { messenger: true });

}
rmSync(tmp, { recursive: true, force: true });
writeFileSync(`${out}README.md`, `# Store assets\n\nGenerated by \`npm run store\` (scripts/store-assets.mjs). Do not edit by hand.\n\n`
  + `- iphone-6.9 (1320x2868), iphone-6.5 (1284x2778), ipad-13 (2064x2752): light and -dark sets, ${SHOTS.length} screens each\n`
  + '- iphone-6.9-landscape (2868x1320)\n- video/app-preview-886x1920.mp4 (App Store app preview, 30 s), ad-1080x1920.mp4, ad-1920x1080.mp4 (full frame)\n'
  + '- messenger/: NN-name.jpg (1080x1920) and 10-landscape.jpg (1920x1080), JPEG for chat; ad-1080x1920.mp4 and ad-1920x1080.mp4 (H.264 main, under 25 MB)\n');
console.log(readdirSync(out).join(', '));
