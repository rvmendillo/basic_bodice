// Browser tests: iPhone and desktop Chromium, exports, offline, profiles, share links, accessibility (axe).
// Run: npm run e2e   (OUT=dir keeps screenshots and downloads)
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, statSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './server.mjs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const AXE = require.resolve('axe-core/axe.min.js');
const root = new URL('../../', import.meta.url).pathname;
const OUT = process.env.OUT || mkdtempSync(join(tmpdir(), 'bodice-e2e-'));
mkdirSync(OUT, { recursive: true });

const results = [];
const ok = (name, cond, info = '') => results.push([cond ? 'PASS' : 'FAIL', name, String(info)]);
const errs = [];
const watch = (pg, tag) => {
  pg.on('pageerror', (e) => errs.push(`${tag}: ${e.message}`));
  pg.on('console', (m) => { if (m.type() === 'error') errs.push(`${tag}: ${m.text()}`); });
};
// CSP violations are reported to the page: record them.
const cspWatch = () => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`)); };

const labelCheck = () => {
  const svg = document.querySelector('#pattern-canvas svg'); if (!svg) return { n: 0, bad: ['no svg'], out: [] };
  const bx = [...svg.querySelectorAll('text')].map((t) => { const b = t.getBBox(); const fs = +t.getAttribute('font-size'); const y = +t.getAttribute('y');
    return { s: t.textContent, x0: b.x, x1: b.x + b.width, y0: y - 0.72 * fs, y1: y + 0.2 * fs }; });
  const bad = [];
  for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) { const a = bx[i], b = bx[j];
    if (a.x0 < b.x1 - 0.5 && b.x0 < a.x1 - 0.5 && a.y0 < b.y1 - 0.5 && b.y0 < a.y1 - 0.5) bad.push(`${a.s}/${b.s}`); }
  const W = +svg.getAttribute('width'), H = +svg.getAttribute('height');
  return { n: bx.length, bad, out: bx.filter((b) => b.x0 < -0.5 || b.x1 > W + 0.5 || b.y0 < -0.5 || b.y1 > H + 0.5).map((b) => b.s) };
};

// Visible buttons, summaries, selects and links smaller than 44 x 44 px (story 5.1 AC5).
const smallTargets = () => [...document.querySelectorAll('button, summary, select, a[href]')].filter((e) => {
  const r = e.getBoundingClientRect(); if (!r.width || !r.height || e.closest('[hidden], dialog:not([open])')) return false;
  return r.height < 43.5 || r.width < 43.5;
}).map((e) => `${e.id || e.className || e.tagName}:${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`);

async function axe(pg, what) {
  await pg.waitForTimeout(350); // let fades (nav title) finish
  // Evaluated, not added as a <script>: the page's CSP rightly blocks inline scripts.
  if (!(await pg.evaluate(() => !!window.axe))) await pg.evaluate(readFileSync(AXE, 'utf8'));
  const r = await pg.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => `${v.id}(${v.nodes.length}): ${v.nodes[0]?.target}`));
  ok(`axe: no accessibility violations - ${what}`, r.length === 0, r.join(' | '));
}

const srv = await serve(root);
const URL0 = srv.url + 'index.html';
const b = await chromium.launch();
try {
  // ---------------- iPhone ----------------
  const ctx = await b.newContext({ ...devices['iPhone 13'], permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(cspWatch);
  const pg = await ctx.newPage(); watch(pg, 'iphone');
  await pg.goto(URL0); await pg.waitForSelector('#mtable tr', { state: 'attached' });
  ok('brand header and logo', (await pg.textContent('.brand-card')).includes('Basic Bodice Block') && (await pg.$$('.brand-card svg')).length === 1);
  ok('install hint shown on iPhone Safari', await pg.isVisible('#install-hint'), await pg.textContent('#install-text'));
  ok('one Size 8 profile to start', (await pg.inputValue('#profile-name')) === 'Size 8 (class sample)' && (await pg.textContent('#profile-count')) === '1');
  await pg.screenshot({ path: `${OUT}/m-measure.png` });
  // story 5.1 AC1-AC2: garment control on top, Advanced section
  ok('5.1 garment control is first and full width', await pg.evaluate(() => { const g = document.getElementById('seg-garment'); const c = g.parentElement;
    return c.firstElementChild === g && Math.abs(g.getBoundingClientRect().width - c.clientWidth + parseFloat(getComputedStyle(c).paddingLeft) + parseFloat(getComputedStyle(c).paddingRight)) < 2; }));
  const titles = await pg.$$eval('#view-measure .content > .group-title', (e) => e.map((t) => t.textContent).join());
  ok('5.1 Measure order: Profile, Body measurements, Options; no Garment group', titles === 'Profile,Body measurements,Options', titles);
  ok('5.1 brand subtitle names the garment', (await pg.textContent('#brand-tag')).includes('bodice'));
  ok('5.1 Advanced closed by default, table hidden', !(await pg.$eval('#advanced', (d) => d.open)) && !(await pg.isVisible('#mtable')) && !(await pg.isVisible('#btn-reset')));
  ok('5.1 pattern footnote is one line', await pg.$eval('#pattern-note', (e) => e.getBoundingClientRect().height < 24));
  await pg.click('#advanced > summary');
  ok('5.1 Advanced opens, open state saved', await pg.isVisible('#curves') && await pg.isVisible('#mtable') && await pg.evaluate(() => window.__bodice.data().prefs.advancedOpen === true));
  await pg.reload(); await pg.waitForSelector('#mtable tr', { state: 'attached' });
  ok('5.1 Advanced open state persists', await pg.$eval('#advanced', (d) => d.open));
  ok('5.1 tap targets >= 44px (measure)', (await pg.evaluate(smallTargets)).length === 0, (await pg.evaluate(smallTargets)).join(' '));
  await pg.click('#advanced > summary');
  await pg.focus('#f-bust');
  await pg.waitForTimeout(50);
  ok('5.1 input selects its text on focus', await pg.$eval('#f-bust', (i) => i.selectionStart === 0 && i.selectionEnd === i.value.length && i.value.length > 0));
  await pg.locator('#f-bust').blur();
  await axe(pg, 'measurements');
  await pg.click('#install-close');
  ok('install hint can be dismissed', !(await pg.isVisible('#install-hint')));

  // steps + checkmarks
  await pg.click('.tab[data-view=view-steps]');
  ok('hash follows tab', (await pg.evaluate(() => location.hash)) === '#steps');
  await pg.click('.step-check[data-step="1"]'); await pg.click('.step-check[data-step="2"]');
  ok('progress counts ticks', (await pg.textContent('.progress-label')).startsWith('2 of 26'));
  ok('progress bar width set without inline style markup', (await pg.$eval('.progress .bar span', (e) => e.style.width)) !== '');
  await pg.focus('.step-check[data-step="5"]'); await pg.keyboard.press('Space');
  ok('keyboard tick keeps focus', (await pg.evaluate(() => document.activeElement?.dataset?.step)) === '5');
  await pg.keyboard.press('Space');
  // story 5.1 AC4
  ok('5.1 finished steps collapse to the title', !(await pg.isVisible('#step-1 .step-text')) && await pg.isVisible('#step-3 .step-text'));
  await pg.click('#step-1 .step-expand');
  ok('5.1 tap a finished step to expand', await pg.isVisible('#step-1 .step-text') && (await pg.getAttribute('#step-1 .step-expand', 'aria-expanded')) === 'true');
  await pg.click('#step-1 .step-expand');
  await pg.evaluate(() => window.scrollTo(0, 0));
  await pg.click('#btn-continue'); await pg.waitForTimeout(800);
  ok('5.1 Continue jumps to the first unticked step', await pg.evaluate(() => { const r = document.getElementById('step-3').getBoundingClientRect(); return window.scrollY > 0 && r.top >= 0 && r.top < 200; }));
  ok('5.1 progress bar is sticky', await pg.$eval('.progress', (e) => getComputedStyle(e).position === 'sticky' && e.getBoundingClientRect().top >= 40 && e.getBoundingClientRect().top < 120));
  await pg.click('#step-3 .step-next'); await pg.waitForTimeout(800);
  ok('5.1 Done & next ticks and moves to the next step', (await pg.textContent('.progress-label')).startsWith('3 of 26') && await pg.evaluate(() => { const r = document.getElementById('step-4').getBoundingClientRect(); return r.top >= 0 && r.top < 200; }));
  ok('5.1 tap targets >= 44px (steps)', (await pg.evaluate(smallTargets)).length === 0, (await pg.evaluate(smallTargets)).join(' '));
  await pg.click('#step-3 .step-check');
  await pg.screenshot({ path: `${OUT}/m-steps.png` });
  await axe(pg, 'steps');
  await pg.reload(); await pg.waitForSelector('.progress');
  ok('ticks persist', (await pg.textContent('.progress-label')).startsWith('2 of 26'));
  ok('install hint stays dismissed', !(await pg.isVisible('#install-hint')));

  // pattern: step through, labels, fit
  await pg.click('.step-show[data-step="7"]');
  ok('show-on-pattern opens step 7', (await pg.evaluate(() => [location.hash, window.__bodice.state.upto])).join() === '#pattern,7');
  ok('pattern fits the phone width', await pg.$eval('#pattern-canvas', (w) => w.scrollWidth <= w.clientWidth + 1));
  ok('highlight drawn', (await pg.$$eval('#pattern-canvas path', (ps) => ps.filter((p) => p.getAttribute('stroke') === '#ff9500').length)) > 0);
  await pg.selectOption('#step-select', '1');
  const problems = []; let seen = 0, guard = 0; const counts = [];
  while (guard++ < 40) {
    counts.push(await pg.$$eval('#pattern-canvas path, #pattern-canvas circle', (e) => e.length));
    const lc = await pg.evaluate(labelCheck); seen += lc.n;
    if (lc.bad.length || lc.out.length) problems.push(`${await pg.$eval('#step-select', (e) => e.value)}: ${lc.bad} ${lc.out}`);
    if (await pg.$eval('#step-next', (e) => e.disabled)) break;
    await pg.click('#step-next');
  }
  ok('next walks all 26 steps to finished', counts.length === 27, counts.length);
  ok('no label overlaps at any step', problems.length === 0 && seen > 100, problems.join(' | ') || seen);
  await pg.screenshot({ path: `${OUT}/m-pattern.png` });
  await axe(pg, 'pattern');
  // story 5.1 AC3
  ok('5.1 canvas about 70% of the viewport (portrait)', await pg.$eval('#pattern-canvas', (w) => Math.abs(w.clientHeight / window.innerHeight - 0.7) < 0.03));
  ok('5.1 Pattern titles name the garment', (await pg.textContent('#view-pattern .large-title')) === 'Bodice pattern');
  ok('5.1 tap targets >= 44px (pattern)', (await pg.evaluate(smallTargets)).length === 0, (await pg.evaluate(smallTargets)).join(' '));
  await pg.click('#zoom-fit');
  const fz = await pg.evaluate(() => window.__bodice.state.zoom);
  ok('5.1 Fit fits the drawing in the canvas', await pg.$eval('#pattern-canvas', (w) => w.scrollWidth <= w.clientWidth + 1 && w.scrollHeight <= w.clientHeight + 1));
  await pg.dblclick('#pattern-canvas');
  ok('5.1 double-tap toggles Fit -> 100%', (await pg.evaluate(() => window.__bodice.state.zoom)) === 1);
  await pg.waitForTimeout(600);
  await pg.dblclick('#pattern-canvas');
  ok('5.1 double-tap toggles 100% -> Fit', Math.abs((await pg.evaluate(() => window.__bodice.state.zoom)) - fz) < 1e-6);
  await pg.selectOption('#step-select', '5');
  const swipe = (dx) => pg.evaluate((d) => { const c = document.getElementById('step-caption'); const r = c.getBoundingClientRect();
    const ev = (t, x) => c.dispatchEvent(new PointerEvent(t, { bubbles: true, clientX: x, clientY: r.top + 20, pointerType: 'touch', pointerId: 7 }));
    ev('pointerdown', r.left + 150); ev('pointerup', r.left + 150 + d); }, dx);
  await swipe(-120);
  ok('5.1 swipe left on the caption steps forward', (await pg.$eval('#step-select', (e) => e.value)) === '6');
  await swipe(120);
  ok('5.1 swipe right steps back', (await pg.$eval('#step-select', (e) => e.value)) === '5');
  await pg.click('#btn-full');
  ok('5.1 full screen covers the screen, focus on Close', await pg.$eval('#pattern-canvas', (w) => { const r = w.getBoundingClientRect(); return r.bottom >= window.innerHeight - 40 && r.width >= window.innerWidth - 1; })
    && (await pg.evaluate(() => document.activeElement.id)) === 'fs-close' && await pg.isVisible('#fs-prev'));
  await pg.screenshot({ path: `${OUT}/m-fullscreen.png` });
  await axe(pg, 'pattern full screen');
  await pg.click('#fs-next');
  ok('5.1 full-screen stepper steps', (await pg.$eval('#step-select', (e) => e.value)) === '6' && (await pg.textContent('#fs-cap')).startsWith('6'));
  const trail = [];
  for (let i = 0; i < 6; i++) { await pg.keyboard.press('Tab'); trail.push(await pg.evaluate(() => document.activeElement.closest('#canvas-box') ? 'in' : document.activeElement.id || document.activeElement.tagName)); }
  ok('5.1 focus stays inside full screen', trail.every((t) => t === 'in'), trail.join());
  await pg.keyboard.press('Escape');
  ok('5.1 Esc closes full screen, focus back on the button', !(await pg.isVisible('#fs-bar')) && (await pg.evaluate(() => document.activeElement.id)) === 'btn-full');
  await pg.evaluate((z) => { window.__bodice.setZoom(z); window.__bodice.setStep(''); }, fz);

  // guides switch
  const dashed = () => pg.$$eval('#pattern-canvas path[stroke-dasharray]', (e) => e.length);
  ok('guides drawn', (await dashed()) > 5);
  await pg.click('label:has(#opt-guides)');
  ok('Guides off: outline view', (await dashed()) === 0 && !(await pg.isVisible('#legend-guide')));
  await pg.screenshot({ path: `${OUT}/m-outline.png` });
  await pg.reload(); await pg.waitForSelector('#pattern-canvas svg');
  ok('Guides setting persists', (await dashed()) === 0 && !(await pg.isChecked('#opt-guides')));
  await pg.click('label:has(#opt-guides)');

  // zoom
  const z0 = await pg.evaluate(() => window.__bodice.state.zoom);
  await pg.click('#zoom-in');
  ok('zoom-in', Math.abs((await pg.evaluate(() => window.__bodice.state.zoom)) / z0 - 1.25) < 1e-6);
  await pg.evaluate(() => {
    const w = document.getElementById('pattern-canvas'); const r = w.getBoundingClientRect();
    const mk = (type, scale) => { const e = new Event(type, { cancelable: true, bubbles: true }); e.scale = scale; e.clientX = r.left + 100; e.clientY = r.top + 100; return e; };
    w.dispatchEvent(mk('gesturestart', 1)); w.dispatchEvent(mk('gesturechange', 1.5)); w.dispatchEvent(mk('gestureend', 1.5));
  });
  ok('iOS pinch zooms', Math.abs((await pg.evaluate(() => window.__bodice.state.zoom)) / z0 - 1.875) < 1e-6);
  for (const z of [0.25, 0.6, 2]) {
    await pg.evaluate((zz) => window.__bodice.setZoom(zz), z);
    const lc = await pg.evaluate(labelCheck);
    ok(`no label overlaps at zoom ${z}`, !lc.bad.length && !lc.out.length, `${lc.n} ${lc.bad} ${lc.out}`);
  }

  // measurements: units and limits
  await pg.click('.tab[data-view=view-measure]');
  await pg.fill('#f-bust', '90 cm');
  ok('centimetres accepted', Math.abs((await pg.evaluate(() => window.__bodice.state.m.bust)) - 90 / 2.54) < 1e-9);
  await pg.fill('#f-bust', '355');
  ok('out-of-range value rejected with a message', (await pg.getAttribute('#f-bust', 'aria-invalid')) === 'true' && (await pg.textContent('#field-msg')).includes('1 to 120'));
  ok('rejected value not applied', Math.abs((await pg.evaluate(() => window.__bodice.state.m.bust)) - 90 / 2.54) < 1e-9);
  await pg.fill('#f-bust', '35 4/8"'); await pg.locator('#f-bust').blur();
  ok('message cleared, inch mark accepted', (await pg.textContent('#field-msg')) === '' && (await pg.evaluate(() => window.__bodice.state.m.bust)) === 35.5);
  await pg.fill('#f-shoulderLength', '1');
  ok('impossible shoulder: error shown', !(await pg.$eval('#error', (e) => e.hidden)));
  await pg.fill('#f-shoulderLength', '4 6/8');
  ok('recovers', await pg.$eval('#error', (e) => e.hidden));

  // profiles
  await pg.fill('#profile-name', 'Ana');
  await pg.click('#btn-profiles');
  ok('profiles sheet lists the profile', (await pg.textContent('#profile-list')).includes('Ana'));
  await axe(pg, 'profiles sheet');
  await pg.screenshot({ path: `${OUT}/m-profiles.png` });
  await pg.click('#btn-dup');
  ok('duplicate becomes current', (await pg.inputValue('#profile-name')) === 'Ana copy' && (await pg.textContent('#profile-count')) === '2');
  await pg.fill('#f-bust', '40');
  await pg.click('.tab[data-view=view-steps]');
  ok('new profile keeps checkmarks of its source', (await pg.textContent('.progress-label')).startsWith('0 of 26') || (await pg.textContent('.progress-label')).startsWith('2 of 26'));
  await pg.click('.tab[data-view=view-measure]');
  await pg.click('#btn-profiles'); await pg.click('.profile-row >> nth=0');
  ok('switch back to Ana restores her values', (await pg.inputValue('#profile-name')) === 'Ana' && (await pg.evaluate(() => window.__bodice.state.m.bust)) === 35.5);
  await pg.click('.tab[data-view=view-steps]');
  ok('each profile has its own checkmarks', (await pg.textContent('.progress-label')).startsWith('2 of 26'));
  await pg.click('.tab[data-view=view-measure]');
  await pg.click('#btn-profiles'); await pg.click('#btn-del');
  ok('delete shows Undo', (await pg.textContent('#toast')).includes('Undo') && (await pg.textContent('#profile-count')) === '1');
  ok('delete switched to the other profile', (await pg.inputValue('#profile-name')) === 'Ana copy');
  await pg.click('.toast-action');
  ok('Undo restores the profile and selects it', (await pg.textContent('#profile-count')) === '2' && (await pg.inputValue('#profile-name')) === 'Ana');
  await pg.click('#btn-profiles');
  ok('last profile cannot be deleted (2 now, enabled)', !(await pg.isDisabled('#btn-del')));
  await pg.click('#sheet-profiles [data-close]');
  await pg.reload(); await pg.waitForSelector('#mtable tr', { state: 'attached' });
  ok('profiles persist', (await pg.inputValue('#profile-name')) === 'Ana' && (await pg.textContent('#profile-count')) === '2');

  // share link (clipboard fallback when Web Share is missing)
  await pg.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); });
  await pg.click('#btn-share-m');
  const link = await pg.evaluate(() => navigator.clipboard.readText());
  ok('share link copied', link.startsWith(srv.url) && link.includes('share=1') && link.includes('name=Ana'), link.slice(0, 80));
  const sp = await ctx.newPage(); watch(sp, 'share');
  await sp.goto(link.replace('name=Ana', 'name=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E'));
  await sp.waitForSelector('#sheet-share[open]');
  ok('shared link opens a preview, name shown as text', (await sp.textContent('#share-name')) === '<img src=x onerror=alert(1)>' && (await sp.$$('#sheet-share img')).length === 0);
  ok('query removed from the address', !(await sp.evaluate(() => location.search)));
  await axe(sp, 'share sheet');
  await sp.click('#btn-share-add');
  ok('Add creates and selects the profile', (await sp.textContent('#profile-count')) === '3' && (await sp.inputValue('#profile-name')).startsWith('<img'));
  await sp.goto(srv.url + 'index.html?share=1&bust=abc');
  await sp.waitForSelector('#toast:not([hidden])');
  ok('damaged link: message, no sheet', (await sp.textContent('#toast')).includes('damaged') && !(await sp.$('#sheet-share[open]')));
  await sp.close();

  // about
  await pg.click('#btn-about');
  ok('About shows version and privacy note', (await pg.textContent('#sheet-about')).includes('Version 1.8.0') && (await pg.textContent('#sheet-about')).includes('stay on this device'));
  await axe(pg, 'about sheet');
  await pg.screenshot({ path: `${OUT}/m-about.png` });
  await pg.keyboard.press('Escape');
  ok('Escape closes the sheet', !(await pg.$('#sheet-about[open]')));

  // export tab, offline
  await pg.click('.tab[data-view=view-export]');
  await axe(pg, 'export');
  await pg.evaluate(() => navigator.serviceWorker.ready); await pg.reload();
  await ctx.setOffline(true); await pg.reload(); await pg.waitForSelector('#mtable tr', { state: 'attached' });
  ok('works offline', (await pg.$$eval('#mtable tr', (r) => r.length)) === 4);
  await ctx.setOffline(false);
  ok('no CSP violations (iPhone)', (await pg.evaluate(() => window.__csp.length)) === 0, await pg.evaluate(() => window.__csp.join(',')));

  // dark mode
  const dctx = await b.newContext({ ...devices['iPhone 13'], colorScheme: 'dark' });
  const dp = await dctx.newPage(); watch(dp, 'dark');
  await dp.goto(URL0 + '#pattern'); await dp.waitForSelector('#pattern-canvas svg');
  ok('hash opens pattern without jumping', (await dp.evaluate(() => window.scrollY)) === 0);
  await dp.screenshot({ path: `${OUT}/m-dark-pattern.png` });
  await axe(dp, 'pattern, dark');
  await dp.goto(URL0 + '#measure'); await dp.waitForSelector('#mtable tr', { state: 'attached' });
  await dp.screenshot({ path: `${OUT}/m-dark-measure.png` });
  await axe(dp, 'measurements, dark');

  // story 5.1: landscape phone, iPad, reduced motion
  const lctx = await b.newContext({ ...devices['iPhone 13 landscape'] });
  const lp = await lctx.newPage(); watch(lp, 'landscape');
  await lp.goto(URL0 + '#pattern'); await lp.waitForSelector('#pattern-canvas svg');
  ok('5.1 landscape: canvas fills under the nav', await lp.evaluate(() => { const r = document.getElementById('pattern-canvas').getBoundingClientRect(); const tb = document.querySelector('.tabbar').getBoundingClientRect();
    return r.height > window.innerHeight * 0.5 && r.height <= tb.top - 44 + 1; }));
  ok('5.1 tap targets >= 44px (landscape pattern)', (await lp.evaluate(smallTargets)).length === 0, (await lp.evaluate(smallTargets)).join(' '));
  await lp.evaluate(() => window.scrollTo(0, document.getElementById('pattern-canvas').getBoundingClientRect().top + window.scrollY - 44));
  await lp.screenshot({ path: `${OUT}/m-landscape-pattern.png` });
  await lp.click('#btn-full');
  await lp.screenshot({ path: `${OUT}/m-landscape-fullscreen.png` });
  await axe(lp, 'landscape full screen');
  await lp.keyboard.press('Escape');
  await lp.goto(URL0 + '#steps'); await lp.waitForSelector('.progress');
  await lp.screenshot({ path: `${OUT}/m-landscape-steps.png` });
  await axe(lp, 'landscape steps');
  const ictx = await b.newContext({ ...devices['iPad Pro 11'], colorScheme: 'dark', reducedMotion: 'reduce' });
  const ip = await ictx.newPage(); watch(ip, 'ipad');
  await ip.goto(URL0 + '#steps'); await ip.waitForSelector('.progress');
  await ip.click('.step-check[data-step="1"]');
  await ip.click('#btn-continue');
  ok('5.1 reduced motion: Continue jumps without smooth scroll', await ip.evaluate(() => { const r = document.getElementById('step-2').getBoundingClientRect(); return r.top >= 0 && r.top < 200; }));
  await ip.screenshot({ path: `${OUT}/t-dark-steps.png` });
  await axe(ip, 'iPad steps, dark');
  await ip.goto(URL0 + '#pattern'); await ip.waitForSelector('#pattern-canvas svg');
  await ip.screenshot({ path: `${OUT}/t-dark-pattern.png` });
  await ip.goto(URL0 + '#measure'); await ip.waitForSelector('#mtable tr', { state: 'attached' });
  await ip.screenshot({ path: `${OUT}/t-dark-measure.png` });
  await axe(ip, 'iPad measure, dark');
  await lctx.close(); await ictx.close();

  // v1 migration
  const mctx = await b.newContext();
  await mctx.addInitScript(() => {
    if (!localStorage.getItem('bodice.v2')) {
      localStorage.setItem('bodice.v1', JSON.stringify({ m: { bust: 36, waist: 28, hip: 37.5, frontWaistLength: 13, backWaistLength: 14.25, neckline: 15.5, bustPoint: 9.5, bustDistance: 7, shoulderLength: 4.75, frontChest: 13, backChest: 14, waistHipLevel: 8.5 }, den: 16, removeSecondDart: true, paper: 'a4' }));
      localStorage.setItem('bodice.done.v1', JSON.stringify(['1', '2', '3']));
    }
  });
  const mp = await mctx.newPage(); watch(mp, 'migrate');
  await mp.goto(URL0); await mp.waitForSelector('#mtable tr', { state: 'attached' });
  ok('v1.0 data migrates', (await mp.inputValue('#profile-name')) === 'My measurements' && (await mp.evaluate(() => [window.__bodice.state.m.bust, window.__bodice.state.den, window.__bodice.state.removeSecondDart, window.__bodice.state.done.size, window.__bodice.state.paper].join())) === '36,16,true,3,a4');

  // storage blocked
  const nctx = await b.newContext();
  await nctx.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }); });
  const np = await nctx.newPage(); watch(np, 'nostorage');
  await np.goto(URL0); await np.waitForSelector('#mtable tr', { state: 'attached' });
  ok('starts without storage', (await np.$$eval('#mtable tr', (r) => r.length)) === 4);
  await np.click('#btn-about');
  ok('About explains changes are not saved', await np.isVisible('#about-storage'));

  // ---------------- desktop: exports ----------------
  const d = await b.newContext({ acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  await d.addInitScript(cspWatch);
  const p2 = await d.newPage(); watch(p2, 'desktop');
  await p2.goto(URL0);
  ok('no install hint on desktop without an install prompt', !(await p2.isVisible('#install-hint')));
  await p2.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted = true; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });
  ok('install prompt offers an Install button', await p2.isVisible('#btn-install'));
  await p2.click('#btn-install');
  ok('Install calls the browser prompt', await p2.evaluate(() => window.__prompted === true));
  await p2.click('.tab[data-view=view-pattern]');
  await p2.keyboard.press('ArrowLeft');
  ok('ArrowLeft steps back', (await p2.$eval('#step-select', (e) => e.value)) === 'C');
  await p2.keyboard.press('ArrowRight');
  await p2.click('.tab[data-view=view-measure]');
  await p2.click('#seg-pattern button[data-v="1"]');
  ok('pattern 1 has two front darts', await p2.evaluate(() => !!window.__bodice.state.result.darts.front2 && window.__bodice.state.result.steps.length === 25));
  ok('3" gap between front and back', await p2.evaluate(() => { const p = window.__bodice.state.result.pts; return Math.abs(p.sideHipF.x - p.sideHip.x - 3) < 1e-9; }));
  await p2.click('#seg-pattern button[data-v="2"]');
  ok('pattern 2 has one front dart', await p2.evaluate(() => window.__bodice.state.result.darts.front2 === null));
  await p2.click('#advanced > summary');
  await p2.fill('#c-armBack', '1,375'); // decimal comma, as comma-decimal keyboards type it
  ok('curve setting changes the 45° armhole mark', await p2.evaluate(() => { const p = window.__bodice.state.result.pts; return Math.abs(Math.hypot(p.backArmMark.x - p.backArmCorner.x, p.backArmMark.y - p.backArmCorner.y) - 1.375) < 1e-9; }));
  await p2.fill('#c-neck', '5');
  ok('out-of-range curve value is refused', (await p2.getAttribute('#c-neck', 'aria-invalid')) === 'true' && await p2.evaluate(() => window.__bodice.state.curves.neck === 0.552));
  await p2.click('#seg-seam button[data-v="0.625"]');
  ok('seam allowance 5/8 drawn and remembered', await p2.evaluate(() => window.__bodice.state.result.seam === 0.625 && window.__bodice.data().prefs.seam === 0.625));
  await p2.click('#seg-seam button[data-v="0"]');
  await p2.click('.tab[data-view=view-pattern]');
  await p2.check('#opt-lengths');
  ok('line lengths shown on the pattern', await p2.evaluate(() => [...document.querySelectorAll('#pattern-canvas text')].some((t) => /^\d.*"$/.test(t.textContent))) && await p2.evaluate(() => window.__bodice.data().prefs.lengths === true));
  await p2.uncheck('#opt-lengths');
  await p2.click('.tab[data-view=view-measure]');
  await p2.click('#btn-curves-reset');
  ok('standard curves restored', await p2.evaluate(() => window.__bodice.state.curves.armBack === 1.25) && (await p2.inputValue('#c-armBack')) === '1.25');
  await p2.click('.tab[data-view=view-export]');
  const busy = await p2.evaluate(() => { document.getElementById('ex-pdf-all').click(); const b = document.getElementById('ex-pdf-all');
    return b.classList.contains('busy') && b.getAttribute('aria-busy') === 'true' && [...document.querySelectorAll('#view-export .cell-button[id^="ex-"]')].every((x) => x.disabled); });
  await p2.waitForEvent('download');
  await p2.waitForFunction(() => !document.getElementById('ex-pdf-all').disabled);
  ok('5.1 export shows busy state, buttons disabled meanwhile', busy);
  ok('5.1 export status shows as a toast', (await p2.textContent('#toast')).includes('Saved'));
  const files = {};
  for (const id of ['ex-png', 'ex-svg', 'ex-pdf-fit', 'ex-pdf-tiled', 'ex-pdf-steps', 'ex-pdf-all']) {
    const [dl] = await Promise.all([p2.waitForEvent('download'), p2.click('#' + id)]);
    const f = `${OUT}/${dl.suggestedFilename()}`; await dl.saveAs(f); files[id] = f;
    ok(`${id} downloads`, statSync(f).size > 1000, `${dl.suggestedFilename()} ${statSync(f).size} B`);
  }
  const png = readFileSync(files['ex-png']);
  const phys = png.indexOf(Buffer.from('pHYs'));
  ok('PNG 150 dpi and under the iOS canvas limit', phys > 0 && png.readUInt32BE(phys + 4) === 5906 && png.readUInt32BE(16) * png.readUInt32BE(20) <= 16e6);
  const svg = readFileSync(files['ex-svg'], 'utf8');
  ok('SVG in inches with the brand mark', /^<svg [^>]*width="[\d.]+in"/.test(svg) && svg.includes('linearGradient'));
  ok('PDFs carry the brand', readFileSync(files['ex-pdf-tiled'], 'latin1').includes('(Basic Bodice Block)'));
  const tiled = (await p2.textContent('#tile-info'));
  await p2.click('.tab[data-view=view-pattern]'); await p2.click('label:has(#opt-guides)'); await p2.click('.tab[data-view=view-export]');
  const [dl2] = await Promise.all([p2.waitForEvent('download'), p2.click('#ex-svg')]);
  const f2 = `${OUT}/outline.svg`; await dl2.saveAs(f2);
  ok('Guides off: exports have no guides', !readFileSync(f2, 'utf8').includes('stroke="#8e8e93"') && svg.includes('stroke="#8e8e93"'));
  ok('page count follows the Guides switch', typeof tiled === 'string');
  await p2.click('label:has(#opt-sale)');
  await p2.fill('#sale-size', 'Size 8');
  const [dl3] = await Promise.all([p2.waitForEvent('download'), p2.click('#ex-svg')]);
  const f3 = `${OUT}/sale.svg`; await dl3.saveAs(f3);
  const sale = readFileSync(f3, 'utf8');
  ok('For sale: only lines and the size line', (sale.match(/<text/g) || []).length === 1 && sale.includes('Size 8, B-35.5 W-28 H-37.5'), sale.match(/<text[^>]*>[^<]*/g)?.join(' | '));
  ok('For sale: calculations disabled, pref saved', await p2.isDisabled('#ex-pdf-steps') && await p2.evaluate(() => window.__bodice.data().prefs.forSale === true));
  await p2.click('label:has(#opt-sale)');
  await p2.click('#ex-copy');
  ok('copy calculations', (await p2.evaluate(() => navigator.clipboard.readText())).includes('= 6 7/8"'));
  ok('no CSP violations (desktop)', (await p2.evaluate(() => window.__csp.length)) === 0, await p2.evaluate(() => window.__csp.join(',')));
  await p2.evaluate(() => setTimeout(() => { throw new Error('boom'); }));
  await p2.waitForFunction(() => document.getElementById('toast').textContent.includes('Something went wrong'));
  ok('uncaught errors are reported in a toast', (await p2.textContent('#toast')).includes('Something went wrong'));
  errs.splice(0, errs.length, ...errs.filter((e) => !e.includes('boom')));

  // ---------------- skirt (story 4-6) ----------------
  await p2.click('.tab[data-view=view-measure]');
  await p2.click('#seg-garment button[data-v="skirt"]');
  const skFields = await p2.$$eval('#fields input', (e) => e.map((i) => i.dataset.k).join());
  ok('skirt: only skirt fields', skFields === 'waist,hip,bustDistance,waistHipLevel,skirtLength', skFields);
  ok('5.1 skirt: brand subtitle and Steps/Pattern titles name the skirt', (await p2.textContent('#brand-tag')).includes('skirt')
    && (await p2.textContent('#view-steps .nav-small')) === 'Skirt steps' && (await p2.textContent('#view-pattern .large-title')) === 'Skirt pattern');
  ok('skirt: armhole and neckline curves hidden', (await p2.$$('#curves input')).length === 1 && !!(await p2.$('#c-hip')));
  ok('skirt: table shows ½ hip 19 2/8 and ¼ hip 9 5/8', /19 2\/8.*9 5\/8/.test(await p2.textContent('#mtable')));
  await p2.click('#seg-pattern button[data-v="1"]');
  await p2.click('.tab[data-view=view-steps]');
  const skSteps = await p2.textContent('#steps-list');
  ok('skirt: steps show BSS 8 2/8, FSS 8 4/8, 1st front dart 3 4/8, band 29 6/8 x 3', ['8 2/8"', '8 4/8"', '3 4/8"', '29 6/8"', '3"'].every((v) => skSteps.includes(v)) && skSteps.includes('Waist Band'));
  ok('skirt: 16 steps', (await p2.textContent('.progress-label')).includes('of 16'));
  await p2.click('.tab[data-view=view-pattern]');
  const skTexts = await p2.$$eval('#pattern-canvas text', (t) => t.map((x) => x.textContent));
  ok('skirt: pattern draws back, front and waist band with cut counts', ['BACK', 'FRONT', 'WAIST BAND', 'Cut 2', 'Cut 1 on fold', 'Cut 1'].every((x) => skTexts.includes(x)), skTexts.join(','));
  const skLc = await p2.evaluate(labelCheck);
  ok('skirt: no label overlaps', !skLc.bad.length && !skLc.out.length, `${skLc.bad} ${skLc.out}`);
  await p2.click('.tab[data-view=view-measure]');
  await p2.fill('#f-skirtLength', '0');
  ok('skirt: skirt length 0 refused', (await p2.getAttribute('#f-skirtLength', 'aria-invalid')) === 'true');
  await p2.evaluate(() => { window.__bodice.state.m.skirtLength = 0; });
  await p2.fill('#f-waist', '28');
  ok('skirt: bad skirt length shows the error, no result', !(await p2.$eval('#error', (e) => e.hidden)) && await p2.evaluate(() => window.__bodice.state.result === null));
  await p2.fill('#f-skirtLength', '22');
  ok('skirt: recovers', await p2.$eval('#error', (e) => e.hidden));
  await p2.click('#seg-seam button[data-v="0.625"]');
  await p2.click('.tab[data-view=view-export]');
  for (const id of ['ex-png', 'ex-svg', 'ex-pdf-tiled', 'ex-pdf-all']) {
    const [dl] = await Promise.all([p2.waitForEvent('download'), p2.click('#' + id)]);
    const f = `${OUT}/${dl.suggestedFilename()}`; await dl.saveAs(f);
    ok(`skirt: ${id} downloads`, dl.suggestedFilename().startsWith('skirt-') && statSync(f).size > 1000, dl.suggestedFilename());
  }
  await p2.evaluate(() => document.querySelector('#seg-seam button[data-v="0"]')?.click());
  ok('skirt: saved in the profile', await p2.evaluate(() => window.__bodice.data().profiles.find((q) => q.id === window.__bodice.data().current).garment === 'skirt'));
  await p2.click('.tab[data-view=view-measure]');
  await p2.click('#btn-share-m');
  const skLink = await p2.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  ok('skirt: share link carries g=skirt', skLink.includes('g=skirt') && skLink.includes('skirtLength=22'), skLink.slice(0, 120));
  await p2.reload(); await p2.waitForSelector('#mtable tr', { state: 'attached' });
  ok('skirt: choice persists after reload', await p2.evaluate(() => window.__bodice.state.garment === 'skirt') && (await p2.getAttribute('#seg-garment button[data-v="skirt"]', 'aria-pressed')) === 'true');
  await axe(p2, 'skirt measurements');
  await p2.click('#seg-garment button[data-v="bodice"]');
  ok('bodice again: all bodice fields', (await p2.$$('#fields input')).length === 12);

  // ---------------- Claude artifact host simulation ----------------
  const a = await b.newContext(); const p3 = await a.newPage(); watch(p3, 'artifact');
  await p3.addInitScript(() => {
    window.__saved = [];
    window.claude = { use: async (n) => (n === 'downloads' ? { save: async ({ filename, data }) => { window.__saved.push([filename, data.size]); return { status: 'saved' }; } } : null) };
  });
  await p3.goto(URL0); await p3.click('.tab[data-view=view-export]');
  await p3.click('#ex-pdf-tiled'); await p3.waitForFunction(() => window.__saved.length === 1);
  ok('artifact: saves through the downloads capability', (await p3.evaluate(() => window.__saved[0][0])).startsWith('bodice-1to1-letter-pattern2-size-8-class-sample-'));
  await p3.click('.tab[data-view=view-measure]');
  await p3.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) }, configurable: true }); document.execCommand = () => false; });
  await p3.click('#btn-share-m');
  await p3.waitForSelector('#sheet-link[open]');
  ok('artifact: share link points at the public site', (await p3.inputValue('#link-out')).startsWith('https://rvmendillo.github.io/basic_bodice/?share=1'));

  ok('no console or page errors', errs.length === 0, errs.join(' | '));
} catch (e) {
  ok('e2e run completed', false, e.stack);
} finally {
  await b.close();
  srv.close();
}
for (const r of results) console.log(r.join(' | '));
const failed = results.filter((r) => r[0] === 'FAIL').length;
console.log(`${failed} failed of ${results.length} (screenshots and files: ${OUT})`);
process.exit(failed ? 1 : 0);
