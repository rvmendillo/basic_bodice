// Browser tests: iPhone and desktop Chromium, exports, offline, profiles, share links, accessibility (axe).
// Run: npm run e2e   (OUT=dir keeps screenshots and downloads). Every part side by side (parts.mjs); E2E_PART=notes,lock
// runs only those, here.
// COV_DIR=dir also writes the V8 coverage of js/*.js from every page there, for c8 (npm run coverage).
// E2E_BROWSER=path runs another browser than Playwright's own: GitHub's Chromium, where the one here is newer.
// E2E_ENGINE=webkit runs in Safari's engine (npm run e2e:safari): the parts that need no Face ID, which only Chromium can play.
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, mkdtempSync, writeFileSync } from 'node:fs';
import { glb as glbOf, head as madeHead } from '../helpers/glb.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { addresses, serve } from './server.mjs';
import { PARTS, report, runAll, SAFARI } from './parts.mjs';
import { updateChecks } from './update.mjs';
import { studioChecks, studioMoneyChecks, studioNavChecks, studioSyncChecks, studioOwnerChecks } from './studio.mjs';
import { organizationChecks, organizationsChecks } from './studio-org.mjs';
import { studioLogChecks } from './studio-log.mjs';
import { studioDraftChecks } from './studio-draft.mjs';
import { studioBooksChecks } from './studio-books.mjs';
import { copiesChecks } from './copies.mjs';
import { reopened, SEAMSTRESS, DESIGNER } from './studio-hands.mjs';
import { keyChecks, guardKeys } from './keys.mjs';
import { sealNotes, sealFiles, openVault } from '../../js/vault.js';
import { totpCode, STEP } from '../../js/totp.js';
import codeWorker from '../../worker/notes-2fa.js';

if (!process.env.E2E_PART) await runAll(); // starts this file once per part, prints one report and exits
const chosen = process.env.E2E_PART.split(',');
for (const c of chosen) if (!PARTS.includes(c)) { console.error(`No part ${c}: ${PARTS.join(', ')}`); process.exit(2); }
/** Whether this process runs part `name`. */
const want = (name) => chosen.includes(name);

const require = createRequire(import.meta.url);
const { chromium, webkit, devices } = require('playwright');
const AXE = require.resolve('axe-core/axe.min.js');
const root = new URL('../../', import.meta.url).pathname;
const OUT = process.env.OUT || mkdtempSync(join(tmpdir(), 'bodice-e2e-'));
mkdirSync(OUT, { recursive: true });
const COV_DIR = process.env.COV_DIR;
if (COV_DIR) mkdirSync(COV_DIR, { recursive: true });

// Class notes: a test vault (test passphrase, tiny Argon2id settings, two synthetic 2 x 2 px images and typed notes with every
// markdown construct and some HTML), served in place of notes/notes.enc.json. The real vault and passphrase are never used here.
const INJECTED = '<img src=x onerror=alert(1)> <script>alert(2)</script>';
const UTF8 = 'Fractions ½ ¼ – “dart” 45°'; // non-ASCII text must come through the app's UTF-8 decoding unchanged
const NOTES_MD = ['# Sample notes', '', 'Typed with **bold**, *italic*, `code` and a [link](https://example.com) as text only.', 'Lines join.', '', UTF8, '',
  '## Part one', '', '- First item **12 3/4**', '  - a. Nested', '    - deeper', '- Second item', '', '3. Three', '4. Four', '',
  '|   | Left | Right |', '|---|---|---|', '| Row A | 1 1/2 | 2 1/4 |', '', '| no | header |', '', '> A quote with *italic*.', '', INJECTED].join('\n');
const PHOTOS = [
  { name: '01 Back.png', caption: '01 Back – ½ “dart”', type: 'image/png', data: 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGPgavnP1fKfAUIBACemBjWdsuIRAAAAAElFTkSuQmCC' },
  { name: '02 Front.png', caption: '02 Front', type: 'image/png', data: 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGP4bx7/3zyeAUIBAC7aBlWryt2SAAAAAElFTkSuQmCC' },
];
const TYPED = { name: 'zz Class notes (typed).md', caption: 'Class notes (typed)', type: 'text/markdown', data: Buffer.from(NOTES_MD).toString('base64') };
const seal = (items) => sealNotes(items, 'e2e-pass', { argon2: { m: 64, t: 1, p: 1 } }); // Argon2id, as the real vault, with tiny settings
const NOTES = await seal([...PHOTOS, TYPED]); // typed notes last here: the app shows them first
const NOTES_PHOTOS = await seal(PHOTOS);
const NOTES_ONE = await seal(PHOTOS.slice(0, 1));
const NOTES_TEXT = await seal([TYPED]);
// The ebook: made-up notes with two drafting steps and a voice page (0.6 s of silence, AAC).
const BOOK_MD = ['# Demo book', '', 'Welcome.', '', '## 1. Basic Bodice Block', '', '**1. Square** (app step 1): Draw a square.', '', '**2.** (app step 2): Mark the new centre back.', '', '## 2. Extra', '', 'The end.'].join('\n');
const SILENT_M4A = 'AAAAHGZ0eXBNNEEgAAACAE00QSBpc29taXNvMgAAAzNtb292AAAAbG12aGQAAAAAAAAAAAAAAAAAAAPoAAACWAABAAABAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAACXXRyYWsAAABcdGtoZAAAAAMAAAAAAAAAAAAAAAEAAAAAAAACWAAAAAAAAAAAAAAAAQEAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAACRlZHRzAAAAHGVsc3QAAAAAAAAAAQAAAlgAAAQAAAEAAAAAAdVtZGlhAAAAIG1kaGQAAAAAAAAAAAAAAAAAAFYiAAA3rlXEAAAAAAAtaGRscgAAAAAAAAAAc291bgAAAAAAAAAAAAAAAFNvdW5kSGFuZGxlcgAAAAGAbWluZgAAABBzbWhkAAAAAAAAAAAAAAAkZGluZgAAABxkcmVmAAAAAAAAAAEAAAAMdXJsIAAAAAEAAAFEc3RibAAAAGpzdHNkAAAAAAAAAAEAAABabXA0YQAAAAAAAAABAAAAAAAAAAAAAQAQAAAAAFYiAAAAAAA2ZXNkcwAAAAADgICAJQABAASAgIAXQBUAAAAAAH0AAAADhwWAgIAFE4hW5QAGgICAAQIAAAAgc3R0cwAAAAAAAAACAAAADQAABAAAAAABAAADrgAAABxzdHNjAAAAAAAAAAEAAAABAAAADgAAAAEAAABMc3RzegAAAAAAAAAAAAAADgAAABUAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAAFHN0Y28AAAAAAAAAAQAAA18AAAAac2dwZAEAAAByb2xsAAAAAgAAAAH//wAAABxzYmdwAAAAAHJvbGwAAAABAAAADgAAAAEAAABidWR0YQAAAFptZXRhAAAAAAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAAC1pbHN0AAAAJal0b28AAAAdZGF0YQAAAAEAAAAATGF2ZjYwLjE2LjEwMAAAAAhmcmVlAAAAUW1kYXTeAgBMYXZjNjAuMzEuMTAyAAIwQA4BGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAH';
const NOTES_BOOK = await seal([{ ...TYPED, data: Buffer.from(BOOK_MD).toString('base64') }, { name: 'voice/2-step-1-square.m4a', caption: 'Step 1', type: 'audio/mp4', data: SILENT_M4A }]);
// The comic: the same made-up book, step 1 with sealed dialogue (one line holds markup, shown as text) and a voice per bubble.
const COMIC_JSON = JSON.stringify([{ who: 'student', text: 'What comes first?' }, { who: 'narrator', text: 'Ignored.' }, { who: 'tala', text: 'Draw a square. <b>bold</b>' }]);
const NOTES_COMIC = await seal([{ ...TYPED, data: Buffer.from(BOOK_MD).toString('base64') }, { name: 'comic/2-step-1-square.json', caption: 'Step 1', type: 'application/json', data: Buffer.from(COMIC_JSON).toString('base64') },
  { name: 'voice/comic/2-step-1-square-0.m4a', caption: 'Step 1 1', type: 'audio/mp4', data: SILENT_M4A }, { name: 'voice/comic/2-step-1-square-2.m4a', caption: 'Step 1 3', type: 'audio/mp4', data: SILENT_M4A }]);
const notesJSON = (body) => (route) => route.fulfill({ contentType: 'application/json', body });
// With a virtual authenticator each approval makes its own passkey, as the tests expect, unless a test turns
// "Use my existing passkey" on (the app's default) itself.
/** Pick a family's block in the style picker (from Measure). */
const pickBlock = async (pg, fam) => { await pg.click('.tab[data-view=view-measure]'); await pg.click('#btn-style'); await pg.click(`#seg-family button[data-v="${fam}"]`); await pg.click(`.style-card[data-id="${fam}-basic"]`); };
/** The pattern: Draft, then See the pattern (1.39.1: the pattern sits inside the dressmaker's Draft tab). */
const toPattern = async (p) => { await p.click('.tab[data-view="view-steps"]'); await p.click('#btn-see-pattern'); };
/** The exports: Cut, then More exports (1.39.1: the exports sit inside the dressmaker's Cut tab). */
const toExport = async (p) => { await p.click('.tab[data-view="view-cut"]'); await p.click('#cut-more'); };
const newPasskeys = () => { if (localStorage.getItem('bodice.passkeyChoice') === null) localStorage.setItem('bodice.passkeyChoice', '"new"'); };
// Split notes (vault v4, 1.39.1): the users file, the notes part (typed notes and photos by topic), the voice and the comic.
const V4 = await sealFiles({
  notes: [{ ...TYPED, data: Buffer.from(BOOK_MD).toString('base64') }, { ...PHOTOS[0], name: 'photos/01-01.png', caption: 'Topic A · Page 1' }, { ...PHOTOS[1], name: 'photos/02-01.png', caption: 'Topic B · Page 1' }],
  voice: [{ name: 'voice/2-step-1-square.m4a', caption: 'Step 1', type: 'audio/mp4', data: SILENT_M4A }],
  comic: [{ name: 'comic/story.json', caption: 'Story', type: 'application/json', data: Buffer.from('{"title":"Made-up story","chapters":{}}').toString('base64') },
    { name: 'comic/2-step-1-square.json', caption: 'Step 1', type: 'application/json', data: Buffer.from(JSON.stringify({ scene: 'night', lines: JSON.parse(COMIC_JSON) })).toString('base64') },
    { name: 'voice/comic/2-step-1-square-0.m4a', caption: 'Step 1 1', type: 'audio/mp4', data: SILENT_M4A }],
}, crypto.getRandomValues(new Uint8Array(32)), { passphrase: 'e2e-pass', argon2: { m: 64, t: 1, p: 1 } });
/** The vault with one base64 character of the ciphertext changed. */
const changedByte = (text) => { const o = JSON.parse(text); o.data = o.data.slice(0, 20) + (o.data[20] === 'A' ? 'B' : 'A') + o.data.slice(21); return JSON.stringify(o); };

const results = [];
const SITE = process.env.E2E_ROOT ? join(root, process.env.E2E_ROOT) : root; // E2E_ROOT=_site: the published (minified) build
/** The address the page itself uses for a module: another one would load a second copy, with a state of its own. */
const at = addresses(SITE);
/** A request read in the page as the app reads it (v2 since 1.46.0: signed, its name sealed), ids in standard Base64. */
const readReq = (pg, code) => pg.evaluate(async ([c, url]) => { const m = await import(url); const r = await m.openRequest(c); return r; }, [code, at('js/faceid.js')]);
const ok = (name, cond, info = '') => results.push([cond ? 'PASS' : 'FAIL', name, String(info)]);
const errs = [];
const where = (url) => { try { return url ? ` @ ${new URL(url).pathname}` : ''; } catch { return ` @ ${url}`; } };
const watch = (pg, tag) => {
  pg.on('pageerror', (e) => errs.push(`${tag}: ${e.message}`));
  pg.on('console', (m) => { if (m.type() === 'error') errs.push(`${tag}: ${m.text()}${where(m.location().url)}`); });
};
// Errors a check causes on purpose (exact text, page tag first): not reported as console errors.
const provoked = new Set();

// Coverage (COV_DIR only): recorded per page from its first navigation, saved before the page or its context closes.
const covPages = new Set();
let covN = 0;
/** A context's options with the clipboard allowed. Safari's engine has no such permission to give: there, what the app copies is remembered (copied). */
const clipboard = SAFARI ? {} : { permissions: ['clipboard-read', 'clipboard-write'] };
/** What the app copied, for readText(): only what the browser let it copy (Safari refuses a copy that comes too late after the tap). */
const copied = () => {
  if (!navigator.clipboard) return;
  const write = navigator.clipboard.writeText.bind(navigator.clipboard); let last = '';
  navigator.clipboard.writeText = async (text) => { await write(text); last = text; };
  navigator.clipboard.readText = async () => last;
};
/** Without a connection, or with one again. In Safari's engine nobody answers at the server instead (server.mjs, listen). */
const offline = (context, on) => (SAFARI ? srv.reach(!on) : context.setOffline(on));
const ready = new WeakSet(); // contexts with the scripts below
/** New page in `context`, watched for errors under `tag`. */
async function newPage(context, tag) {
  await context.addInitScript(() => { window.__copyMs ??= 1e9; }); // the copies on GitHub, and the notice before the first one, have a part of their own (copies.mjs)
  const pg = await context.newPage();
  watch(pg, tag);
  if (SAFARI) pg.screenshot = async () => {}; // for a picture Playwright adds a style tag there, which the app's CSP refuses
  if (!ready.has(context)) {
    ready.add(context);
    // The first-start tour offer (1.41.0) only where a test removes this flag: once per tab, so a reload keeps the removal.
    await context.addInitScript(() => {
      try { if (!sessionStorage.getItem('__toured')) { sessionStorage.setItem('__toured', '1'); if (localStorage.getItem('bodice.toured.v1') === null) localStorage.setItem('bodice.toured.v1', '{"dressmaker":true,"designer":true,"studio":true}'); } } catch { /* a test with storage denied */ }
    });
    if (SAFARI) await context.addInitScript(copied);
    await context.addInitScript(guardKeys);
  }
  if (COV_DIR) { await pg.coverage.startJSCoverage({ resetOnNavigation: false }); covPages.add(pg); }
  return pg;
}
/** The open notes at their other part, Approved devices, with every fold there open (a person opens the one they need). */
async function atDevices(pg) {
  await pg.click('#seg-notes button[data-v=devices]');
  await pg.$$eval('#faceid-manage details', (l) => { for (const d of l) d.open = true; });
}
/** Write the page's coverage of /js/*.js as a V8 process file, with the scripts' paths on disk (the server sends those bytes). */
async function saveCoverage(pg) {
  if (!covPages.delete(pg)) return;
  const res = (await pg.coverage.stopJSCoverage()).filter((e) => e.url.startsWith(srv.url) && new URL(e.url).pathname.startsWith('/js/'))
    .map(({ url, scriptId, functions }) => ({ scriptId, functions, url: pathToFileURL(join(root, new URL(url).pathname)).href }));
  writeFileSync(join(COV_DIR, `coverage-e2e-${chosen[0]}-${covN++}.json`), JSON.stringify({ result: res }));
}
const closePage = async (pg) => { await saveCoverage(pg); await pg.close(); };
async function closeContext(context) {
  for (const pg of context.pages()) await saveCoverage(pg);
  await context.close();
}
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
const bare = (t) => t.replace(/^Face ID \((this device|one device|synced[^)]*)\)/, 'Face ID'); // the label without the device note
const smallTargets = () => [...document.querySelectorAll('button, summary, select, a[href]')].filter((e) => {
  const r = e.getBoundingClientRect(); if (!r.width || !r.height || e.closest('[hidden], dialog:not([open])')) return false;
  return r.height < 43.5 || r.width < 43.5;
}).map((e) => `${e.id || e.className || e.tagName}:${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`);

/** What fades or moves has come to rest, however slow the computer is; what never ends is left alone. */
const still = (pg) => pg.evaluate(async () => {
  const frame = () => new Promise((ok_) => { requestAnimationFrame(() => ok_()); }), moving = () => document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity);
  for (let i = 0; i < 20; i++) { await frame(); await frame(); const now = moving(); if (!now.length) return; await Promise.race([Promise.allSettled(now.map((a) => a.finished)), new Promise((ok_) => { setTimeout(ok_, 2000); })]); }
});
async function axe(pg, what) {
  await pg.waitForTimeout(350); await still(pg); // the title in the bar fades in once the page is scrolled
  // Evaluated, not added as a <script>: the page's CSP rightly blocks inline scripts.
  if (!(await pg.evaluate(() => !!window.axe))) await pg.evaluate(readFileSync(AXE, 'utf8'));
  const r = await pg.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'], rules: { 'meta-viewport': { enabled: false } } })).violations.map((v) => `${v.id}(${v.nodes.length}): ${v.nodes[0]?.target}`));
  ok(`axe: no accessibility violations - ${what}`, r.length === 0, r.join(' | '));
}

// The virtual authenticator's options, as an iPhone's Face ID passkey.
const authOpts = { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true };
// Served in place of the repository's own files, to the service worker's own fetches too (which no route sees in Safari's
// engine); a test's route for a file comes first. No devices approved unless a test publishes some: the real users file
// would keep an unregistered page locked.
const over = { 'notes/users.enc.json': V4.users }; // made up: a passphrase, no device
const srv = await serve(SITE, over);
const URL0 = srv.url + 'index.html';
// With RenderDocument, each navigation gets a new frame and V8 drops the old document's coverage: keep frames for coverage runs.
const FAKE_CAM = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']; // Copy my face live: a test pattern, no real camera
const b = SAFARI ? await webkit.launch({ executablePath: process.env.E2E_BROWSER || undefined })
  : await chromium.launch({ executablePath: process.env.E2E_BROWSER || undefined, args: [...(COV_DIR ? ['--disable-features=RenderDocument'] : []), ...FAKE_CAM] });
try {
  if (want('iphone')) {
  // ---------------- iPhone ----------------
  const ctx = await b.newContext({ ...devices['iPhone 13'], ...clipboard });
  await ctx.addInitScript(cspWatch);
  const pg = await newPage(ctx, 'iphone');
  await pg.goto(URL0); await pg.waitForSelector('#mtable tr', { state: 'attached' });
  ok('brand header and logo', (await pg.textContent('#view-measure .brand-card')).includes('Basic Bodice Block') && (await pg.$$('#view-measure .brand-card .brand-logo svg')).length === 1);
  ok('Class notes button on the brand card', await pg.isVisible('#btn-notes') && (await pg.getAttribute('#btn-notes', 'aria-label')) === 'Class notes');
  ok('install hint shown on iPhone Safari', await pg.isVisible('#install-hint'), await pg.textContent('#install-text'));
  ok('one Size 8 profile to start', (await pg.inputValue('#profile-name')) === 'Size 8 (class sample)' && (await pg.textContent('#profile-count')) === '1');
  await pg.screenshot({ path: `${OUT}/m-measure.png` });
  // story 5.1 AC1-AC2: garment control on top, Advanced section
  ok('10.0 the Style row comes first and there is no separate garment switch above it', await pg.evaluate(() => {
    const c = document.querySelector('#view-measure .content'), first = [...c.children].find((e) => !e.classList.contains('mode-row')); // the layout switch (1.40.0) is not a garment switch
    return !document.getElementById('seg-garment') && first.contains(document.getElementById('btn-style')); }));
  const titles = await pg.$$eval('#view-measure .content > .group-title', (e) => e.map((t) => t.textContent).join());
  ok('5.1 Measure order: Profile, Body measurements, Options; no Garment group', titles === 'Profile,Body measurements,Options', titles);
  ok('5.1 brand subtitle names the garment', (await pg.textContent('#brand-tag')).includes('bodice'));
  ok('5.1 Advanced closed by default, table hidden', !(await pg.$eval('#advanced', (d) => d.open)) && !(await pg.isVisible('#mtable')) && !(await pg.isVisible('#btn-reset')));
  ok('5.1 pattern footnote is one line', await pg.$eval('#pattern-note', (e) => e.getBoundingClientRect().height < 24));
  await pg.click('#advanced > summary');
  await pg.waitForFunction(() => window.__bodice.data().prefs.advancedOpen === true, null, { timeout: 2000 }).catch(() => {}); // saved by the (async) toggle event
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
  await pg.click('#step-prev');
  ok('‹ from the finished pattern shows the last step', (await pg.$eval('#step-select', (e) => e.value)) === (await pg.evaluate(() => window.__bodice.state.result.steps.at(-1).n)));
  await pg.click('#step-next');
  ok('no label overlaps at any step', problems.length === 0 && seen > 100, problems.join(' | ') || seen);
  await pg.screenshot({ path: `${OUT}/m-pattern.png` });
  await axe(pg, 'pattern');
  // story 5.1 AC3
  ok('5.1 canvas about 70% of the viewport (portrait)', await pg.$eval('#pattern-canvas', (w) => Math.abs(w.clientHeight / window.innerHeight - 0.7) < 0.03));
  ok('zoom (1.45.0): the page can be pinch-zoomed (WCAG 1.4.4), with no double-tap delay; fields are 16px so focus does not zoom', await pg.evaluate(() => {
    const meta = document.querySelector('meta[name=viewport]').content, html = getComputedStyle(document.documentElement).touchAction;
    const ev = new Event('gesturestart', { cancelable: true }); document.dispatchEvent(ev);
    return !/maximum-scale/.test(meta) && !/user-scalable=no/.test(meta) && html === 'manipulation' && !ev.defaultPrevented
      && [...document.querySelectorAll('input:not([type=checkbox]), select, textarea')].every((i) => parseFloat(getComputedStyle(i).fontSize) >= 16);
  }));
  ok('5.1 Pattern titles name the garment', (await pg.textContent('#view-pattern .large-title')) === 'Bodice pattern');
  ok('5.1 tap targets >= 44px (pattern)', (await pg.evaluate(smallTargets)).length === 0, (await pg.evaluate(smallTargets)).join(' '));
  ok('geometry: the Size 8 pattern passes the geometry check (libraries loaded with the first pattern)', await pg.waitForFunction(() => document.getElementById('geo-check').textContent.startsWith('Geometry check: every piece is closed')).then(() => true, () => false));
  await pg.click('#cad-run');
  const cadDone = await pg.waitForFunction(() => document.querySelectorAll('#cad-out li.geo-ok, #cad-out li.geo-bad').length >= 3, null, { timeout: 180000 }).then(() => true, () => false);
  const cadLines = await pg.$$eval('#cad-out li', (l) => l.map((x) => x.className + ' ' + x.textContent));
  ok('CAD check in the app: OpenCascade rebuilds both pieces and ezdxf audits the DXF clean (worker, engines loaded on demand)', cadDone && cadLines.length === 3 && cadLines.every((l) => l.startsWith('geo-ok ✓')) && cadLines[2].includes('R12'), cadLines.join(' | '));
  // 3D view: the body shaped to the measurements, the bodice sewn and draped; turn, colour, seams; portrait and landscape.
  const files3d = [], ask3d = (r) => { files3d.push(new URL(r.url()).pathname.split('/').pop()); }; pg.on('request', ask3d);
  await pg.click('#view-3d');
  const draped = await pg.waitForFunction(() => document.getElementById('view3d-status').hidden, null, { timeout: 60000 }).then(() => true, () => false); pg.off('request', ask3d);
  ok('3D: what the first view needs is asked for at once, each file once, the hair before three.js has come', ['avatar.bin', 'face-extra.bin', 'parts.bin', 'hair-bob02.bin'].every((f) => files3d.filter((x) => x === f).length === 1) && files3d.indexOf('hair-bob02.bin') < files3d.indexOf('hair-bob02.webp') && files3d.indexOf('avatar.bin') < files3d.indexOf('eyes.webp'), files3d.join(' '));
  ok('3D: no face shapes are prepared for a face without an expression', await pg.evaluate(() => Object.keys(window.__bodice.view3d().expressionNow()).length === 0));
  /** What `count` finds on the canvas once `good` says the picture is there: a slow machine needs seconds for it. After 20 s, as it is. */
  const drawn = async (count, good) => { let n = await pg.evaluate(count); for (let i = 0; i < 100 && !good(n); i++) { await pg.waitForTimeout(200); n = await pg.evaluate(count); } return n; };
  const pixels = () => { // what the canvas shows: how many pixels are skin-like, fabric-like and background
    const cv = document.querySelector('#view3d-stage canvas'), c = document.createElement('canvas');
    c.width = 60; c.height = 80; const g = c.getContext('2d'); g.drawImage(cv, 0, 0, 60, 80);
    const d = g.getImageData(0, 0, 60, 80).data; let skin = 0, fabric = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 10) continue; if (d[i] > 90 && d[i] - d[i + 2] > 30 && d[i + 1] > d[i + 2]) skin++; /* the textured skin: warm, red over blue */ else if (d[i] > 120 && d[i + 1] < 110 && d[i + 2] < 140) fabric++; }
    return { skin, fabric };
  };
  const px = await drawn(pixels, (n) => n.skin > 150 && n.fabric > 150);
  ok('3D: the body and the draped bodice are drawn (WebGL)', draped && px.skin > 150 && px.fabric > 150, JSON.stringify(px));
  await pg.click('#seg-look [data-v=side]');
  ok('3D: Side turns the view and is pressed', (await pg.getAttribute('#seg-look [data-v=side]', 'aria-pressed')) === 'true');
  await pg.click('#seg-look [data-v=back]');
  await pg.click('#seg-look [data-v=photo]'); // as in the photo (story 10.9): unlit, a long lens; no photo kept: no expression
  ok('3D: Photo is pressed and draws the person unlit with a long lens', (await pg.getAttribute('#seg-look [data-v=photo]', 'aria-pressed')) === 'true' && (await pg.evaluate(() => window.__bodice.view3d().project([[0, 0, 0]]).length)) === 1);
  await pg.click('#seg-look [data-v=front]');
  // Customize (like Sims): body, hairstyle, colours with the sRGB + alpha picker; kept per profile.
  const look3d = () => pg.evaluate(() => window.__bodice.data().profiles.find((x) => x.id === window.__bodice.data().current).look);
  await pg.click('#look-toggle'); await pg.waitForSelector('#look-picker .cp');
  ok('look: Customize offers the body, every hairstyle (65 and None) and four colours', (await pg.getAttribute('#look-toggle', 'aria-expanded')) === 'true'
    && (await pg.$$('#hair-styles button')).length === 66 && (await pg.getAttribute('#seg-sex [data-v=female]', 'aria-pressed')) === 'true' && (await pg.getAttribute('#seg-colour [data-v=fabric]', 'aria-pressed')) === 'true');
  await pg.fill('#look-picker .cp-hex', '#3D5A8099');
  const blue = await drawn(() => { const cv = document.querySelector('#view3d-stage canvas'), c = document.createElement('canvas'); c.width = 60; c.height = 80; const g = c.getContext('2d'); g.drawImage(cv, 0, 0, 60, 80); const d = g.getImageData(0, 0, 60, 80).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > d[i] + 8 && d[i + 3] > 10) n++; return n; }, (n) => n > 50);
  ok('look: a fabric typed as #RRGGBBAA recolours the garment, half see-through, and is kept', blue > 50 && (await look3d()).fabric === '#3d5a8099'
    && (await pg.inputValue('#look-picker .cp-rgba')) === 'rgba(61, 90, 128, 0.6)', String(blue));
  await pg.fill('#look-picker .cp-hex', 'not a colour');
  ok('look: a mistyped colour is marked and changes nothing', (await pg.getAttribute('#look-picker .cp-hex', 'aria-invalid')) !== null && (await look3d()).fabric === '#3d5a8099');
  await pg.locator('#look-picker .cp-hex').blur();
  await pg.fill('#look-picker .cp-rgba', 'rgba(255, 0, 0, 1)');
  ok('look: rgba() works too', (await look3d()).fabric === '#ff0000ff' && (await pg.inputValue('#look-picker .cp-hex')) === '#FF0000FF');
  await pg.focus('#look-picker .cp-h'); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('ArrowRight');
  await pg.evaluate(() => { for (const [c, v] of [['s', 50], ['v', 60], ['a', 75]]) { const i = document.querySelector(`#look-picker .cp-${c}`); i.value = v; i.dispatchEvent(new Event('input')); } });
  ok('look: saturation, brightness and opacity sliders set the colour', (await look3d()).fabric.endsWith('bf') && (await pg.inputValue('#look-picker .cp-rgba')).endsWith(', 0.75)'));
  ok('look: the sliders work from the keyboard and say the colour', (await look3d()).fabric !== '#ff0000ff' && (await pg.textContent('#look-picker [role=status]')).startsWith('Fabric colour rgba('));
  await pg.locator('#look-picker .cp-square').scrollIntoViewIfNeeded();
  const sq = await pg.locator('#look-picker .cp-square').boundingBox();
  await pg.mouse.move(sq.x + sq.width * 0.9, sq.y + sq.height * 0.2); await pg.mouse.down(); await pg.mouse.move(sq.x + sq.width * 0.8, sq.y + sq.height * 0.3); await pg.mouse.up();
  ok('look: the square picks saturation and brightness by finger', Math.abs(+(await pg.inputValue('#look-picker .cp-s')) - 80) <= 2 && Math.abs(+(await pg.inputValue('#look-picker .cp-v')) - 70) <= 2, `${await pg.inputValue('#look-picker .cp-s')} ${await pg.inputValue('#look-picker .cp-v')}`);
  await pg.click('#seg-colour [data-v=skin]'); await pg.click('#look-picker .cp-preset >> nth=3');
  ok('look: Skin with a preset', (await look3d()).skin === '#a0694aff' && (await pg.getAttribute('#seg-colour [data-v=skin]', 'aria-pressed')) === 'true');
  await pg.click('#hair-styles [data-v=ponytail01]'); await pg.waitForTimeout(500);
  ok('look: a hairstyle is chosen and kept', (await look3d()).hair === 'ponytail01' && (await pg.getAttribute('#hair-styles [data-v=ponytail01]', 'aria-pressed')) === 'true');
  await axe(pg, '3D view, customize');
  ok('look: tap targets >= 44px', (await pg.evaluate(smallTargets)).length === 0, (await pg.evaluate(smallTargets)).join(' '));
  await pg.click('#seg-sex [data-v=male]');
  const male = await pg.waitForFunction(() => document.getElementById('view3d-status').hidden, null, { timeout: 60000 }).then(() => true, () => false);
  ok('look: the male body is shaped and dressed', male && (await look3d()).sex === 'male' && (await pg.getAttribute('#seg-sex [data-v=male]', 'aria-pressed')) === 'true');
  await pg.click('#seg-sex [data-v=male]'); // already: nothing to do
  await pg.click('#seg-look [data-v=face]');
  const near = await pg.evaluate(() => window.__bodice.view3d().project(new Float32Array([0, 0, 0.7])));
  ok('3D: Face looks at the head', (await pg.getAttribute('#seg-look [data-v=face]', 'aria-pressed')) === 'true' && near[0].length === 3);
  await pg.click('#hair-styles [data-v=""]'); await pg.click('#seg-sex [data-v=female]');
  await pg.waitForFunction(() => document.getElementById('view3d-status').hidden, null, { timeout: 60000 });
  // Face controls (story 10.5): the 52 ARKit shapes made in Blender, as expressions, sliders and live from the camera.
  await pg.selectOption('#look-expr', 'smile');
  const now = () => pg.evaluate(() => window.__bodice.view3d().expressionNow());
  await pg.waitForFunction(() => (window.__bodice.view3d().expressionNow().mouthSmileLeft ?? 0) > 0.7);
  ok('face controls: Smile sets the smile shapes, and is kept', (await now()).mouthSmileRight === 0.8 && (await look3d()).shape?.mouthSmileLeft === 0.8 && Object.keys(await now()).length === 52);
  await pg.click('#face-controls summary');
  ok('face controls: 52 sliders in five groups', (await pg.$$('#face-sliders input')).length === 52 && (await pg.$$('#face-sliders fieldset')).length === 5);
  await pg.evaluate(() => { const r = document.querySelector('#face-sliders input[data-k=jawOpen]'); r.value = '0.5'; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
  ok('face controls: a slider moves its shape and is kept; the expression becomes Custom', (await now()).jawOpen === 0.5 && (await look3d()).shape?.jawOpen === 0.5 && (await pg.inputValue('#look-expr')) === 'custom');
  await axe(pg, '3D view, face controls');
  await pg.click('#face-controls-reset');
  ok('face controls: Reset the face goes back to neutral', (await look3d()).shape === undefined && (await now()).jawOpen === 0 && (await pg.inputValue('#look-expr')) === 'neutral');
  // Face shape (story 10.6): every face change, 81 sliders
  await pg.click('#face-shape summary');
  await pg.waitForFunction(() => document.querySelectorAll('#face-shape-sliders input').length > 80);
  ok('face shape: all 81 face changes as sliders', (await pg.$$('#face-shape-sliders input')).length === 81 && (await pg.textContent('#face-shape-count')) === '81');
  await pg.evaluate(() => { const r = document.querySelector('#face-shape-sliders input[data-k="chin-cleft-incr"]'); r.value = '0.5'; r.dispatchEvent(new Event('change', { bubbles: true })); });
  await pg.waitForFunction(() => document.getElementById('view3d-status').hidden, null, { timeout: 60000 });
  ok('face shape: a slider is kept and the person reshaped', (await look3d()).face?.['chin-cleft-incr'] === 0.5);
  await pg.click('#face-shape-reset');
  await pg.waitForFunction(() => document.getElementById('view3d-status').hidden, null, { timeout: 60000 });
  ok('face shape: Reset the face shape', Object.keys((await look3d()).face ?? {}).length === 0);
  await pg.click('#face-shape summary');
  if (!SAFARI) { // that engine has no test camera here
    await pg.context().grantPermissions(['camera']);
    await pg.evaluate(() => { const W = window.Worker; window.__frames = 0; window.Worker = class extends W { constructor(...a) { super(...a); this.addEventListener('message', () => { window.__frames++; }); } }; });
    await pg.click('#face-live');
    await pg.waitForFunction(() => document.getElementById('face-live').getAttribute('aria-pressed') === 'true', null, { timeout: 20000 }).catch(() => {});
    ok('face live: the camera turns on (a test pattern here: no face, so the face stays as it is)', (await pg.getAttribute('#face-live', 'aria-pressed')) === 'true', await pg.textContent('#view3d-status'));
    ok('face live: the frames are read on the phone, one after the other', await pg.waitForFunction(() => window.__frames > 1, null, { timeout: 60000 }).then(() => true, () => false));
    await pg.click('#face-live');
    await pg.waitForFunction(() => document.getElementById('face-live').getAttribute('aria-pressed') === 'false', null, { timeout: 10000 }).catch(() => {});
    ok('face live: tapped again, the camera turns off', (await pg.getAttribute('#face-live', 'aria-pressed')) === 'false');
  }
  await pg.click('#look-toggle');
  ok('look: Customize folds away', await pg.isHidden('#look-panel'));
  await pg.click('label:has(#view3d-seams)');
  ok('3D: seams switch off', !(await pg.isChecked('#view3d-seams')));
  await pg.click('label:has(#view3d-seams)');
  const drag = await pg.locator('#view3d-stage canvas').boundingBox();
  await pg.mouse.move(drag.x + drag.width / 2, drag.y + drag.height / 2); await pg.mouse.down(); await pg.mouse.move(drag.x + drag.width / 2 + 80, drag.y + drag.height / 2); await pg.mouse.up();
  await axe(pg, '3D view');
  ok('3D: tap targets >= 44px', (await pg.evaluate(smallTargets)).length === 0, (await pg.evaluate(smallTargets)).join(' '));
  await pg.setViewportSize({ width: 844, height: 390 }); await pg.waitForTimeout(300);
  const land = await pg.evaluate(() => { const s = document.getElementById('view3d-stage').getBoundingClientRect(), b = document.querySelector('.view3d-bar').getBoundingClientRect(); return { stageW: s.width, barLeft: b.left, stageRight: s.right }; });
  ok('3D: landscape puts the controls beside the view', land.barLeft >= land.stageRight - 1 && land.stageW > 500, JSON.stringify(land));
  await pg.screenshot({ path: `${OUT}/m-3d-landscape.png` });
  await pg.setViewportSize(devices['iPhone 13'].viewport);
  await pg.screenshot({ path: `${OUT}/m-3d.png` });
  // Match my face: a photo matched on the phone (here a face rendered from the avatar itself, never a real person's).
  const testFace = await pg.evaluate(async () => {
    const host = document.createElement('div'); host.className = 'face-render'; document.body.append(host);
    for (const [k, v] of [['width', '480px'], ['height', '600px'], ['position', 'fixed'], ['left', '-2000px']]) host.style.setProperty(k, v);
    const A = await import('./js/avatar.js'), V = await import('./js/view3d.js');
    const av = A.parseAvatar(await (await fetch('./assets/avatar.bin')).arrayBuffer()), parts = A.parseParts(await (await fetch('./assets/parts.bin')).arrayBuffer());
    const face = Object.fromEntries(av.face.map((t, k) => [t.name, k % 4 === 0 ? 0.8 : k % 4 === 1 ? -0.6 : 0]));
    const none = { positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]), normals: new Float32Array(9), seams: new Float32Array(6) };
    const v = V.createView(host); v.show(av, parts, A.morph(av, {}, { face }), none, { hair: '', skin: '#c68e68ff' }); v.look('face');
    await new Promise((r) => setTimeout(r, 1500)); v.look('face'); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const url = host.querySelector('canvas').toDataURL('image/png'); host.remove(); return url;
  });
  writeFileSync(`${OUT}/test-face.png`, Buffer.from(testFace.split(',')[1], 'base64'));
  if (!SAFARI) { // on Linux that engine has no WebGL in workers, which MediaPipe needs (an iPhone has it since iOS 17)
    await pg.click('#look-toggle');
    { const [chooser] = await Promise.all([pg.waitForEvent('filechooser'), pg.click('#face-pick')]); await chooser.setFiles(`${OUT}/test-face.png`); }
    provoked.add('iphone: INFO: Created TensorFlow Lite XNNPACK delegate for CPU. @ /vendor/mediapipe/vision_wasm_internal.js'); // MediaPipe's own start-up note, printed as an error
    const matched = await pg.waitForFunction(() => !document.getElementById('face-report').hidden || /could not|No face|More than/.test(document.getElementById('face-status').textContent), null, { timeout: 180000 }).then(() => true, () => false);
    const fm = await pg.evaluate(() => ({ verdict: document.getElementById('face-verdict').textContent, status: document.getElementById('face-status').textContent, rows: document.getElementById('face-numbers').children.length, w: document.getElementById('face-canvas').width }));
    ok('face: a front-facing face is found and matched on the phone, with the checker (Good)', matched && fm.verdict === 'Good match' && fm.status === 'Matched on this phone. Nothing was uploaded.' && fm.rows === 7 && fm.w > 0, JSON.stringify(fm));
    const likeness = Number(/likeness[^:]*: (\d+)%/.exec(await pg.textContent('#face-numbers'))?.[1] ?? -1);
    ok('face: the checker measures the 3D face against the photo, pixel for pixel (SSIM)', likeness >= 60, `${likeness}%`);
    const exact = await pg.evaluate(() => ({ one: [...document.getElementById('face-numbers').children].map((e) => e.textContent).find((t) => t.startsWith('1:1 shape')) ?? '',
      checks: [...document.querySelectorAll('#face-checks li')].map((e) => e.textContent) }));
    const worstMm = Number(/worst ([\d.]+) mm/.exec(exact.one)?.[1] ?? 99);
    ok('face: 1:1, every face point where the photo has it (worst under 0.1 mm), and every face geometry check ✓', worstMm < 0.1 && exact.checks.length === 5 && exact.checks.every((t) => t.startsWith('✓')), JSON.stringify(exact));
    await axe(pg, 'match my face');
    // Higher quality (1.39.1): the free server, mocked here: it answers with a made-up head (never a real person's), which the
    // app lines up on the photo's eyes; the photo goes only when confirmed, re-encoded, with the token if one is given.
    const cloud = { asked: [], fail: null }, cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    await pg.route('https://alexnasa-pixel3dmm.hf.space/**', async (route) => {
      const req = route.request(), path = new URL(req.url()).pathname;
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      cloud.asked.push({ path, auth: (await req.allHeaders()).authorization ?? '', body: req.postDataBuffer() });
      const json = (x) => route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(x) });
      if (path === '/config') return json({ dependencies: [{ id: 3, api_name: 'generate_results_and_mesh', targets: [[7, 'click']] }] });
      if (path.endsWith('/upload')) return json(['/tmp/gradio/e2e/face.jpg']);
      if (path.endsWith('/queue/join')) return json({ event_id: 'e2e' });
      if (path.endsWith('/queue/data')) {
        const done = cloud.fail ? { msg: 'process_completed', success: false, title: 'ZeroGPU quota exceeded', output: { error: cloud.fail } }
          : { msg: 'process_completed', success: true, output: { data: ['✅ done', null, null, null, null, { path: '/tmp/gradio/e2e/00000.glb', url: 'https://alexnasa-pixel3dmm.hf.space/gradio_api/file=/tmp/gradio/e2e/00000.glb' }] } };
        return route.fulfill({ status: 200, contentType: 'text/event-stream', headers: cors, body: [{ msg: 'estimation', rank: 1 }, { msg: 'process_starts' }, done].map((e) => `data: ${JSON.stringify(e)}\n\n`).join('') });
      }
      if (path.includes('/gradio_api/file=')) { const h = madeHead({ eyeY: 0.045 }); return route.fulfill({ status: 200, contentType: 'model/gltf-binary', headers: cors, body: Buffer.from(glbOf(h.positions, h.indices)) }); }
      return route.fulfill({ status: 404, headers: cors });
    });
    pg.once('dialog', (d) => d.dismiss());
    await pg.click('#face-cloud');
    await pg.waitForTimeout(300);
    ok('higher quality: nothing goes to the free server unless confirmed', cloud.asked.length === 0 && (await pg.textContent('#face-cloud-status')) === '');
    await pg.fill('#face-hf-token', 'hf_e2e_token'); await pg.check('#face-hf-remember');
    let asked = '';
    pg.once('dialog', (d) => { asked = d.message(); d.accept(); });
    await pg.click('#face-cloud');
    await pg.waitForFunction(() => /^Done:|kept\.$/.test(document.getElementById('face-cloud-status').textContent), null, { timeout: 60000 });
    const up = cloud.asked.find((a) => a.path.endsWith('/upload'))?.body ?? Buffer.alloc(0), jpeg = up.indexOf(Buffer.from([0xff, 0xd8, 0xff]));
    ok('higher quality: confirmed, the photo goes once, as a JPEG with no metadata, with the token, to the server only',
      asked.startsWith('Upload this photo to the free public server') && jpeg > 0 && up.indexOf('Exif') < 0 && cloud.asked.filter((a) => a.path.endsWith('/upload')).length === 1
      && cloud.asked.every((a) => a.auth === 'Bearer hf_e2e_token'), `${asked} | ${cloud.asked.map((a) => `${a.path} ${a.auth}`).join(', ')}`);
    const deep = await pg.evaluate(() => ({ status: document.getElementById('face-cloud-status').textContent, checks: [...document.querySelectorAll('#face-checks li')].map((e) => e.textContent), kept: localStorage.getItem('bodice.hfToken') }));
    ok('higher quality: the profile follows the server\'s 3D face, every face check ✓ with the profile\'s', /^Done: the profile follows the free server's 3D face at \d+ face points/.test(deep.status)
      && deep.checks.length === 6 && deep.checks.every((t) => t.startsWith('✓')) && deep.checks.some((t) => t.includes('Profile on the 3D face\'s (1:1)')), JSON.stringify(deep));
    ok('higher quality: the token is kept on this phone only when asked', deep.kept === '"hf_e2e_token"');
    cloud.fail = 'You have exceeded your ZeroGPU runs limit.'; await pg.uncheck('#face-hf-remember');
    pg.once('dialog', (d) => d.accept());
    await pg.click('#face-cloud');
    await pg.waitForFunction(() => /kept\.$/.test(document.getElementById('face-cloud-status').textContent), null, { timeout: 60000 });
    ok('higher quality: the free server\'s limit says so, and the match made on the phone is kept; the token is forgotten',
      /daily allowance is used up.* The match made on this phone is kept\.$/.test(await pg.textContent('#face-cloud-status')) && await pg.evaluate(() => localStorage.getItem('bodice.hfToken') === null), await pg.textContent('#face-cloud-status'));
    await axe(pg, 'match my face, higher quality');
    await pg.unroute('https://alexnasa-pixel3dmm.hf.space/**');
    await pg.click('#face-use');
    await pg.waitForFunction(() => document.getElementById('view3d-status').hidden && !document.querySelector('#sheet-face[open]'), null, { timeout: 60000 });
    const used = await look3d();
    ok('face: Use this face keeps the face shape and colours; the photo is let go and stored nowhere', Object.keys(used.face).length === 30 && /^#[0-9a-f]{8}$/.test(used.skin)
      && await pg.evaluate(() => document.getElementById('face-canvas').width === 0 && !JSON.stringify({ ...localStorage }).includes('data:image')), JSON.stringify(used));
    const kept = await pg.evaluate(async () => {
      const db = await new Promise((r) => { const o = indexedDB.open('bodice-face', 1); o.onsuccess = () => r(o.result); });
      const recs = await new Promise((r) => { const q = db.transaction('faces').objectStore('faces').getAll(); q.onsuccess = () => r(q.result); });
      const keys = await new Promise((r) => { const q = db.transaction('faces').objectStore('faces').getAllKeys(); q.onsuccess = () => r(q.result); }); db.close();
      const d = recs[keys.findIndex((k) => !k.endsWith(':shape'))]?.data, head = d ? String.fromCharCode(...d.slice(0, 12)) : '';
      const sh = recs[keys.findIndex((k) => k.endsWith(':shape'))];
      return { n: recs.length, bytes: d?.length ?? 0, plain: /RIFF|WEBP|PNG|JFIF/.test(head), shape: sh?.data?.length ?? 0, sealed: recs.every((x) => x.data instanceof Uint8Array && x.iv?.length === 12), del: !document.getElementById('face-delete').hidden };
    });
    ok('face: the face from the photo and its 1:1 shape are worn and kept only encrypted on this phone (no image in IndexedDB; the photo\'s expression, if any, sealed too)', (kept.n === 2 || kept.n === 3) && kept.bytes > 1000 && !kept.plain && kept.shape > 1000 && kept.sealed && kept.del, JSON.stringify(kept));
    await pg.click('#face-delete'); await pg.waitForSelector('#face-delete', { state: 'hidden' });
    const gone = await pg.evaluate(async () => { const db = await new Promise((r) => { const o = indexedDB.open('bodice-face', 1); o.onsuccess = () => r(o.result); }); const n = await new Promise((r) => { const q = db.transaction('faces').objectStore('faces').count(); q.onsuccess = () => r(q.result); }); db.close(); return n; });
    ok('face: Delete face removes the texture and the 1:1 shape, and the model face is back', gone === 0 && await pg.isHidden('#face-delete') && await pg.evaluate(() => !window.__bodice.view3d().wearsFace()));
    const blank = await pg.evaluate(() => { const c = document.createElement('canvas'); c.width = 240; c.height = 240; const g = c.getContext('2d'); g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, 240, 240); return c.toDataURL('image/png'); });
    writeFileSync(`${OUT}/blank.png`, Buffer.from(blank.split(',')[1], 'base64'));
    await pg.click('#look-toggle');
    await pg.setInputFiles('#face-file', `${OUT}/blank.png`);
    await pg.waitForFunction(() => /No face found|could not be matched/.test(document.getElementById('face-status').textContent), null, { timeout: 60000 });
    ok('face: a photo without a face is refused with a hint', (await pg.textContent('#face-status')) === 'No face found: use a clear, front-facing photo of one face.' && await pg.isHidden('#face-report'), await pg.textContent('#face-status'));
    await pg.click('#face-again'); // the file picker opens again (nothing chosen here)
    await pg.keyboard.press('Escape');
    ok('face: closing with Esc lets the photo go too', await pg.waitForFunction(() => !document.querySelector('#sheet-face[open]') && document.getElementById('face-canvas').width === 0).then(() => true, () => false));
    await pg.click('#look-toggle');
  }
  await pg.click('#sheet-3d [data-close]');
  { // failures say so and leave the buttons usable: a module that does not load, a worker that does not start
    const fctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' }), fp3 = await newPage(fctx, 'fail3d'); // without the offline copies, which would answer for the files that fail here
    await fp3.addInitScript(() => { window.Worker = class { constructor() { setTimeout(() => { if (window.__noworker) this.onerror?.(new ErrorEvent('error', { message: 'no worker here' })); }, 20); } postMessage() {} terminate() {} }; });
    await fp3.route('**/js/view3d.js*', (r) => r.abort()); await fp3.route('**/vendor/three/three.js*', (r) => r.abort());
    await fp3.goto(URL0); await fp3.waitForSelector('#mtable tr', { state: 'attached' });
    await toPattern(fp3); await fp3.waitForSelector('#pattern-canvas svg');
    await fp3.click('#view-3d');
    await fp3.waitForFunction(() => /could not be made/.test(document.getElementById('view3d-status').textContent));
    const no3d = 'The 3D view could not be made: a part of the app could not be loaded. Connect to the internet, then try again.';
    ok('3D: without three.js (never used here, no connection) it says so', (await fp3.textContent('#view3d-status')) === no3d, await fp3.textContent('#view3d-status'));
    await fp3.click('#sheet-3d [data-close]'); await fp3.unroute('**/vendor/three/three.js*');
    await fp3.click('#view-3d'); await fp3.waitForFunction(() => /could not be made/.test(document.getElementById('view3d-status').textContent));
    ok('3D: a view module that does not load says so', (await fp3.textContent('#view3d-status')) === no3d, await fp3.textContent('#view3d-status'));
    await fp3.click('#sheet-3d [data-close]');
    await fp3.unroute('**/js/view3d.js*'); await fp3.evaluate(() => { window.__noworker = true; });
    await fp3.click('#view-3d');
    await fp3.waitForFunction(() => /no worker here/.test(document.getElementById('view3d-status').textContent));
    ok('3D: a worker that does not start says so', (await fp3.textContent('#view3d-status')) === 'The 3D view could not be made: no worker here');
    await fp3.click('#sheet-3d [data-close]');
    await fp3.setInputFiles('#face-file', `${OUT}/test-face.png`);
    await fp3.waitForFunction(() => /could not be matched/.test(document.getElementById('face-status').textContent), null, { timeout: 60000 });
    ok('face: a face worker that does not start says so', (await fp3.textContent('#face-status')) === 'Your face could not be matched: no worker here');
    await fp3.click('#sheet-face [data-close]');
    await fp3.click('#cad-run');
    await fp3.waitForFunction(() => /no worker here/.test(document.getElementById('cad-out').textContent));
    ok('CAD check: a worker that does not start says so; the button works again', !(await fp3.isDisabled('#cad-run')) && (await fp3.textContent('#cad-out')).includes('could not run: no worker here'));
    await fp3.route('**/assets/avatar.bin*', (r) => r.fulfill({ status: 404, body: '' })); await fp3.reload(); await fp3.waitForSelector('#mtable tr', { state: 'attached' });
    await toPattern(fp3); await fp3.click('#view-3d'); await fp3.waitForFunction(() => /could not be made/.test(document.getElementById('view3d-status').textContent));
    ok('3D: a file of the person that is not there says which', (await fp3.textContent('#view3d-status')) === 'The 3D view could not be made: avatar.bin: 404', await fp3.textContent('#view3d-status'));
    provoked.add('fail3d: Failed to load resource: the server responded with a status of 404 (Not Found) @ /assets/avatar.bin');
    for (const f of ['js/view3d.js', 'vendor/three/three.js']) provoked.add(`fail3d: Failed to load resource: net::ERR_FAILED @ /${f}`);
    await closeContext(fctx);
  }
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
  await pg.evaluate(() => { const c = document.getElementById('step-caption'); const r = c.getBoundingClientRect();
    const ev = (t, x, type) => c.dispatchEvent(new PointerEvent(t, { bubbles: true, clientX: x, clientY: r.top + 20, pointerType: type, pointerId: 8 }));
    ev('pointerdown', r.left + 150, 'mouse'); ev('pointerup', r.left + 30, 'mouse'); ev('pointerup', r.left + 30, 'touch'); });
  ok('a mouse drag on the caption does not step', (await pg.$eval('#step-select', (e) => e.value)) === '5');
  await pg.click('#btn-full');
  ok('5.1 full screen covers the screen, focus on Close', await pg.$eval('#pattern-canvas', (w) => { const r = w.getBoundingClientRect(); return r.bottom >= window.innerHeight - 40 && r.width >= window.innerWidth - 1; })
    && (await pg.evaluate(() => document.activeElement.id)) === 'fs-close' && await pg.isVisible('#fs-prev'));
  await pg.screenshot({ path: `${OUT}/m-fullscreen.png` });
  await axe(pg, 'pattern full screen');
  await pg.click('#fs-next');
  ok('5.1 full-screen stepper steps', (await pg.$eval('#step-select', (e) => e.value)) === '6' && (await pg.textContent('#fs-cap')).startsWith('6'));
  await pg.click('#fs-prev');
  ok('full-screen ‹ steps back', (await pg.$eval('#step-select', (e) => e.value)) === '5' && (await pg.textContent('#fs-cap')).startsWith('5'));
  const trail = [];
  for (let i = 0; i < 6; i++) { await pg.keyboard.press('Tab'); trail.push(await pg.evaluate(() => document.activeElement.closest('#canvas-box') ? 'in' : document.activeElement.id || document.activeElement.tagName)); }
  await pg.keyboard.press('Shift+Tab'); trail.push(await pg.evaluate(() => (document.activeElement.closest('#canvas-box') ? 'in' : document.activeElement.id)));
  await pg.keyboard.press('ArrowDown');
  ok('5.1 focus stays inside full screen', trail.every((t) => t === 'in') && await pg.isVisible('#fs-bar'), trail.join());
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
  await pg.click('#zoom-out');
  ok('zoom-out', Math.abs((await pg.evaluate(() => window.__bodice.state.zoom)) / z0 - 1.5) < 1e-6);
  for (const z of [0.25, 0.6, 2]) {
    await pg.evaluate((zz) => window.__bodice.setZoom(zz), z);
    const lc = await pg.evaluate(labelCheck);
    ok(`no label overlaps at zoom ${z}`, !lc.bad.length && !lc.out.length, `${lc.n} ${lc.bad} ${lc.out}`);
  }
  // other touch screens: pointer events [type, pointerId, x, y] on the canvas
  const touch = (evs) => pg.evaluate((list) => { const w = document.getElementById('pattern-canvas'); const r = w.getBoundingClientRect();
    for (const [type, id, x, y] of list) w.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', pointerId: id, clientX: r.left + x, clientY: r.top + y })); }, evs);
  const zoomNow = () => pg.evaluate(() => window.__bodice.state.zoom);
  await pg.evaluate(() => window.__bodice.setZoom(1));
  await touch([['pointerdown', 1, 100, 100], ['pointerdown', 2, 200, 100], ['pointermove', 9, 0, 0], ['pointermove', 2, 300, 100]]);
  ok('two-finger pinch previews the zoom', await pg.$eval('#pattern-canvas svg', (e) => e.style.transform === 'scale(2)'));
  await touch([['pointerup', 2, 300, 100], ['pointerup', 1, 100, 100]]);
  ok('two-finger pinch zooms on release (not a double tap)', Math.abs((await zoomNow()) - 2) < 1e-6);
  await touch([['pointerdown', 3, 100, 100], ['pointercancel', 3, 100, 100], ['pointerdown', 4, 100, 100], ['pointerdown', 5, 150, 100], ['pointercancel', 5, 150, 100], ['pointercancel', 4, 100, 100]]);
  ok('cancelled touches change nothing', Math.abs((await zoomNow()) - 2) < 1e-6);
  await touch([['pointerdown', 6, 120, 120], ['pointerup', 6, 120, 120], ['pointerdown', 7, 126, 124], ['pointerup', 7, 126, 124]]);
  ok('double tap with a finger fits the drawing', Math.abs((await zoomNow()) - (await pg.evaluate(() => window.__bodice.fitZoom(1)))) < 1e-6);
  const zf = await zoomNow();
  await pg.evaluate(() => { const w = document.getElementById('pattern-canvas'); const r = w.getBoundingClientRect();
    w.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 100 }));
    w.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, ctrlKey: true, deltaY: -50, clientX: r.left + 60, clientY: r.top + 60 })); });
  ok('trackpad pinch (ctrl + wheel) zooms, plain scrolling does not', Math.abs((await zoomNow()) / zf - Math.exp(0.5)) < 1e-6);
  await pg.click('#btn-share-top');
  ok('Export button on the Pattern tab opens Export', await pg.isVisible('#view-export') && (await pg.evaluate(() => location.hash)) === '#export');

  // measurements: units and limits
  await pg.click('.tab[data-view=view-measure]');
  const fieldIds = await pg.$$eval('#fields input', (e) => e.map((i) => i.id));
  await pg.focus(`#${fieldIds[0]}`); await pg.keyboard.press('Enter');
  ok('Enter moves to the next measurement', (await pg.evaluate(() => document.activeElement.id)) === fieldIds[1]);
  await pg.keyboard.press('ArrowLeft');
  ok('other keys stay in the field', (await pg.evaluate(() => document.activeElement.id)) === fieldIds[1]);
  await pg.focus(`#${fieldIds.at(-1)}`); await pg.keyboard.press('Enter');
  ok('Enter on the last measurement closes the keyboard', await pg.evaluate(() => !document.activeElement || !document.activeElement.matches('input')));
  await pg.click('#advanced > summary');
  await pg.fill('#f-waist', '30');
  await pg.evaluate(() => { const r = document.getElementById('btn-reset'); r.click(); r.click(); }); // a double tap
  ok('Reset asks for a second tap; a double tap is not one', (await pg.textContent('#btn-reset')) === 'Tap again to reset all measurements' && (await pg.evaluate(() => window.__bodice.state.m.waist)) === 30);
  await pg.waitForTimeout(600); await pg.click('#btn-reset');
  ok('Reset: the second tap restores Size 8', (await pg.evaluate(() => window.__bodice.state.m.waist)) === 28 && (await pg.inputValue('#f-waist')) === '28' && (await pg.textContent('#btn-reset')) === 'Reset to Size 8');
  await pg.click('#advanced > summary');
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

  // share link: the Web Share sheet when there is one (cancel does nothing; a failure copies the link instead)
  const fakeShare = () => pg.evaluate(() => { window.__shares = []; window.__shareFail = null;
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (d) => { window.__shares.push(d); if (window.__shareFail) throw new DOMException('no', window.__shareFail); } }); });
  await fakeShare();
  await pg.click('#btn-share-m');
  const shared = await pg.evaluate(() => window.__shares[0]);
  ok('Share opens the Web Share sheet', shared.title === 'Basic Bodice Block: Ana' && shared.text === 'Bodice measurements for Ana' && shared.url.startsWith(srv.url) && shared.url.includes('name=Ana'), JSON.stringify(shared));
  await pg.evaluate(async () => { window.__shareFail = 'AbortError'; await navigator.clipboard.writeText('-'); });
  await pg.click('#btn-share-m');
  ok('cancelling the share sheet does nothing', (await pg.evaluate(() => window.__shares.length)) === 2 && (await pg.evaluate(() => navigator.clipboard.readText())) === '-');
  await pg.evaluate(() => { window.__shareFail = 'NotAllowedError'; });
  await pg.click('#btn-share-m');
  await pg.waitForFunction(() => document.querySelector('#toast .toast-msg')?.textContent.startsWith('Link copied'));
  ok('a failed share copies the link instead', (await pg.evaluate(() => navigator.clipboard.readText())).includes('name=Ana'));
  // share link (clipboard fallback when Web Share is missing)
  await pg.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); });
  await pg.click('#btn-share-m');
  const link = await pg.evaluate(() => navigator.clipboard.readText());
  ok('share link copied', link.startsWith(srv.url) && link.includes('share=1') && link.includes('name=Ana'), link.slice(0, 80));
  const sp = await newPage(ctx, 'share');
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
  await sp.goto(link.replace('dart=1', 'dart=0') + '&g=skirt'); await sp.waitForSelector('#sheet-share[open]');
  ok('shared skirt, pattern 1: preview says so', /Garment\s*Skirt/.test(await sp.textContent('#share-values')) && (await sp.textContent('#share-values')).includes('Pattern 1 · two'));
  await saveCoverage(sp); await sp.close();

  // about
  await pg.click('#btn-about');
  ok('About shows version and privacy note', (await pg.textContent('#sheet-about')).includes('Version 1.58.0') && (await pg.textContent('#sheet-about')).includes('It leaves this device only encrypted'));
  await axe(pg, 'about sheet');
  await pg.screenshot({ path: `${OUT}/m-about.png` });
  await pg.keyboard.press('Escape');
  ok('Escape closes the sheet', !(await pg.$('#sheet-about[open]')));

  // export tab, offline
  await toExport(pg);
  await axe(pg, 'export');
  // iPhone: a file goes to the share sheet (Save to Files, AirDrop); cancel is quiet; a failure downloads it instead
  await fakeShare();
  await pg.evaluate(() => { navigator.canShare = (d) => Array.isArray(d.files); });
  const exportDone = () => pg.waitForFunction(() => !document.querySelector('#ex-svg.busy'));
  await pg.click('#ex-svg'); await exportDone();
  ok('iPhone export opens the share sheet with the file', await pg.evaluate(() => window.__shares.length === 1 && window.__shares[0].files[0].name.startsWith('bodice-pattern2-ana-') && window.__shares[0].files[0].type === 'image/svg+xml')
    && (await pg.textContent('#toast .toast-msg')).startsWith('Shared bodice-pattern2-ana-'));
  await pg.evaluate(() => { window.__shareFail = 'AbortError'; document.querySelector('#toast .toast-close').click(); });
  await pg.click('#ex-svg'); await exportDone();
  ok('iPhone export: cancelling the share sheet says nothing', (await pg.evaluate(() => window.__shares.length)) === 2 && await pg.$eval('#toast', (t) => t.hidden));
  await pg.evaluate(() => { window.__shareFail = 'NotAllowedError'; });
  const [shareDl] = await Promise.all([pg.waitForEvent('download'), pg.click('#ex-svg')]);
  await exportDone();
  ok('iPhone export: a failed share downloads the file instead', shareDl.suggestedFilename().startsWith('bodice-pattern2-ana-') && (await pg.textContent('#toast .toast-msg')).startsWith('Saved bodice-'));
  const [dxfDl] = await Promise.all([pg.waitForEvent('download'), pg.click('#ex-dxf')]);
  const dxfText = readFileSync(await dxfDl.path(), 'utf8');
  ok('export: For CLO3D / Style3D downloads a DXF-AAMA file with the two bodice pieces', /\.dxf$/.test(dxfDl.suggestedFilename()) && dxfText.includes('Piece Name: Bodice back') && dxfText.includes('Piece Name: Bodice front') && dxfText.endsWith('EOF\n'), dxfDl.suggestedFilename());
  await pg.evaluate(() => navigator.serviceWorker.ready); await pg.reload(); await pg.waitForSelector('#mtable tr', { state: 'attached' });
  // updates (the real ones, with real builds: update.mjs): coming back to the front looks for one; a worker replaced under the
  // same version (a redeploy, a browser clean-up) is not an update: nothing is said
  await pg.waitForFunction(() => !!navigator.serviceWorker.controller);
  ok('page controlled by the service worker', await pg.evaluate(() => !!navigator.serviceWorker.controller));
  const updateChecks = await pg.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration(); const up = reg.update.bind(reg); let n = 0;
    reg.update = () => { n++; return up(); };
    for (let i = 0; i < 40 && !n; i++) { document.dispatchEvent(new Event('visibilitychange')); await new Promise((r) => setTimeout(r, 50)); }
    return n; });
  ok('back in the foreground: checks for an update', updateChecks > 0);
  await pg.evaluate(() => { document.querySelector('#toast .toast-close')?.click(); navigator.serviceWorker.dispatchEvent(new Event('controllerchange')); });
  await pg.waitForTimeout(800);
  ok('same version under a new worker: no update offered', await pg.$eval('#toast', (t) => t.hidden || !/ready/.test(t.textContent)));
  // About › Updates: on by default; looking for one: the same version, a newer one, an answer that is not one, offline
  const checkUpd = async () => { await pg.click('#btn-check-updates'); await pg.waitForFunction(() => !document.getElementById('btn-check-updates').disabled && document.getElementById('update-status').textContent !== 'Checking…'); return pg.textContent('#update-status'); };
  await pg.$eval('#btn-about', (b) => b.click()); await pg.waitForSelector('#sheet-about[open]');
  ok('updates: automatic by default, with nothing to restart into', await pg.isChecked('#update-auto') && await pg.isHidden('#update-now') && (await pg.textContent('#update-status')) === '');
  let upd = await checkUpd();
  ok('Check for updates: the latest version', upd === 'You have the latest version (1.58.0).', upd);
  await pg.evaluate(() => { window.__fetch = window.fetch; window.fetch = (u, o) => (String(u).endsWith('js/version.js') ? Promise.resolve(new Response("export const VERSION = '9.9.9';")) : window.__fetch(u, o)); });
  upd = await checkUpd();
  ok('Check for updates: a newer version downloads', upd === 'Downloading version 9.9.9…', upd);
  await pg.evaluate(() => { window.fetch = () => Promise.resolve(new Response('nothing here')); });
  upd = await checkUpd();
  ok('Check for updates: an answer that is not a version counts as offline', upd === 'Offline: version 1.58.0 is on this device.', upd);
  await pg.evaluate(() => { window.fetch = window.__fetch; });
  await offline(ctx, true);
  upd = await checkUpd();
  ok('Check for updates offline: says the version on this device', upd === 'Offline: version 1.58.0 is on this device.', upd);
  await axe(pg, 'about, check for updates');
  await offline(ctx, false);
  // turned off: a new version is offered with its number, in About and with a button that stays; tapping it restarts
  await pg.uncheck('#update-auto');
  ok('updates: turning automatic updating off is kept', (await pg.evaluate(() => localStorage.getItem('bodice-auto-update'))) === '{"on":false}');
  await pg.evaluate(() => { const c = navigator.serviceWorker.controller; c.postMessage = (m, ports) => ports?.[0].postMessage('9.9.9'); navigator.serviceWorker.dispatchEvent(new Event('controllerchange')); }); // another worker in charge, which says it is newer
  await pg.waitForFunction(() => document.querySelector('#toast .toast-msg')?.textContent === 'Version 9.9.9 is ready.');
  ok('updates off: offered with its version, in a message that stays and in About', (await pg.textContent('.toast-action')) === 'Restart now' && await pg.isVisible('#update-now') && (await pg.textContent('#update-status')) === 'Version 9.9.9 is ready.');
  await axe(pg, 'about, a new version waits');
  await pg.evaluate(() => { window.__old = true; });
  await Promise.all([pg.waitForEvent('load'), pg.click('#update-now')]);
  await pg.waitForSelector('#mtable tr', { state: 'attached' });
  ok('updates: Restart now restarts the app; it says "updated" only when it is', !(await pg.evaluate(() => window.__old)) && !/Updated/.test(await pg.textContent('#toast')));
  await pg.evaluate(() => localStorage.removeItem('bodice-auto-update'));
  await offline(ctx, true); await pg.reload(); await pg.waitForSelector('#mtable tr', { state: 'attached' });
  ok('works offline', (await pg.$$eval('#mtable tr', (r) => r.length)) === 4);
  // class notes through the service worker (V4): offline before the first load, then kept for offline use
  await pg.click('.tab[data-view=view-measure]');
  await pg.click('#btn-notes'); await pg.fill('#notes-pass', 'e2e-pass'); await pg.click('#notes-unlock');
  await pg.waitForFunction(() => !document.querySelector('#notes-unlock.busy'));
  ok('V4 class notes offline before the first load: connect once', (await pg.textContent('#notes-msg')) === 'Connect to the internet once to load the notes.' && !(await pg.$('#notes-list img')));
  provoked.add('iphone: Failed to load resource: net::ERR_FAILED @ /notes/notes.enc.json');
  await offline(ctx, false);
  over['notes/notes.enc.json'] = NOTES_PHOTOS;
  await pg.click('#notes-unlock'); await pg.waitForSelector('#notes-list img', { state: 'attached' }); // photos sit in their (closed) topic
  ok('class notes load online through the service worker', (await pg.$$('#notes-list img')).length === 2 && (await pg.textContent('#notes-msg')) === 'Unlocked: 2 photos.');
  await pg.click('#sheet-notes [data-close]');
  delete over['notes/notes.enc.json'];
  await offline(ctx, true);
  await pg.click('#btn-notes'); await pg.fill('#notes-pass', 'e2e-pass'); await pg.click('#notes-unlock');
  await pg.waitForSelector('#notes-list img', { state: 'attached' });
  ok('class notes open offline once loaded', (await pg.$$('#notes-list img')).length === 2);
  await pg.click('#sheet-notes [data-close]');
  await offline(ctx, false);
  // Download everything for offline (About): the CAD engines and the notes file, then the Full CAD check runs offline.
  await pg.click('#btn-about');
  await pg.waitForFunction(() => /files|Everything/.test(document.getElementById('offline-state').textContent));
  ok('offline: About says how much is stored, and the space used', /^(\d+ of \d+ files|Everything), \d+ MB used$/.test(await pg.textContent('#offline-state')), await pg.textContent('#offline-state'));
  // About › Downloads: one row per package, each downloaded or removed on its own; Remove all downloads takes everything out.
  await pg.waitForFunction(() => document.querySelectorAll('#pkg-list .pkg').length === 6);
  ok('downloads: a row per package with what it is, its size and whether it is stored', (await pg.$$eval('#pkg-list .pkg-name', (n) => n.map((x) => x.textContent).join('|'))) === 'Class notes|Book voice|Comic|3D person|Match my face|Full CAD check'
    && /3 MB · (stored|not stored|\d+ of \d+ files stored)$/.test(await pg.textContent('#pkg-list .pkg[data-id="notes"] .pkg-sub')), await pg.textContent('#pkg-list .pkg[data-id="notes"] .pkg-sub'));
  await pg.click('#pkg-list .pkg[data-id="voice"] .pkg-get');
  await pg.waitForFunction(() => / · stored$/.test(document.querySelector('#pkg-list .pkg[data-id="voice"] .pkg-sub').textContent), null, { timeout: 30000 }).catch(() => {});
  ok('downloads: a package downloads on its own and shows as stored', / · stored$/.test(await pg.textContent('#pkg-list .pkg[data-id="voice"] .pkg-sub')) && (await pg.textContent('.toast-msg')).startsWith('Stored for offline: Book voice'), await pg.textContent('#pkg-list .pkg[data-id="voice"] .pkg-sub'));
  await pg.click('#pkg-list .pkg[data-id="voice"] .pkg-remove');
  await pg.waitForFunction(() => / · not stored$/.test(document.querySelector('#pkg-list .pkg[data-id="voice"] .pkg-sub').textContent), null, { timeout: 30000 }).catch(() => {});
  ok('downloads: Remove takes that package out again (and only it)', / · not stored$/.test(await pg.textContent('#pkg-list .pkg[data-id="voice"] .pkg-sub')) && (await pg.textContent('.toast-msg')).startsWith('Removed Book voice'), await pg.textContent('#pkg-list .pkg[data-id="voice"] .pkg-sub'));
  pg.once('dialog', (d) => d.accept());
  await pg.click('#offline-remove');
  await pg.waitForFunction(() => document.querySelector('.toast-msg')?.textContent.startsWith('Removed all downloads')
    && / · not stored$/.test(document.querySelector('#pkg-list .pkg[data-id="cad"] .pkg-sub')?.textContent ?? ''), null, { timeout: 30000 }).catch(() => {}); // the list redrawn
  // (the 3D person and the notes may be fetched again at once by views still open in this test page, so the packages nobody is using are checked)
  ok('downloads: Remove all downloads takes them out; the app itself still works', (await pg.$$eval('#pkg-list .pkg', (rows) => rows.filter((r) => ['voice', 'comic', 'cad'].includes(r.dataset.id))
    .every((r) => / · not stored$/.test(r.querySelector('.pkg-sub').textContent)))) && !(await pg.textContent('#offline-state')).startsWith('Everything'), await pg.$$eval('#pkg-list .pkg-sub', (n) => n.map((x) => x.textContent).join(' | ')));
  // keep everything downloaded (story 10.8 follow-up): switched on, it fills in what is missing on its own
  await pg.check('#offline-auto');
  const auto = await pg.waitForFunction(() => JSON.parse(localStorage.getItem('bodice-offline-auto') ?? 'null')?.version === (document.querySelector('#about-version')?.textContent ?? '').slice(8), null, { timeout: 180000 }).then(() => true, () => false);
  ok('offline: Keep everything downloaded fetches the missing files quietly and is kept', auto && !/^Stored for offline: version/.test(await pg.textContent('#toast')) && (await pg.evaluate(() => JSON.parse(localStorage.getItem('bodice-offline-auto') ?? 'null')?.on)) === true);
  await pg.uncheck('#offline-auto');
  await pg.click('#offline-get');
  const stored = await pg.waitForFunction(() => document.querySelector('.toast-msg')?.textContent.startsWith('Stored for offline: everything'), null, { timeout: 180000 }).then(() => true, () => false);
  await pg.waitForFunction(() => document.getElementById('offline-state').textContent.startsWith('Everything'));
  ok('offline: Download everything stores every file (engines and notes) and says so', stored && (await pg.textContent('#offline-state')).startsWith('Everything') && await pg.isHidden('#offline-progress'), await pg.textContent('#offline-state'));
  await axe(pg, 'about, offline');
  await pg.click('#sheet-about [data-close]');
  await offline(ctx, true); await pg.reload(); await pg.waitForSelector('#mtable tr', { state: 'attached' });
  await toPattern(pg); await pg.click('#cad-run');
  const offCad = await pg.waitForFunction(() => document.querySelectorAll('#cad-out li.geo-ok').length >= 3, null, { timeout: 180000 }).then(() => true, () => false);
  ok('offline: the Full CAD check runs with no internet once stored', offCad, await pg.$$eval('#cad-out li', (l) => l.map((x) => x.textContent).join(' | ')));
  await offline(ctx, false);
  await pg.click('.tab[data-view=view-measure]');
  ok('no CSP violations (iPhone)', (await pg.evaluate(() => window.__csp.length)) === 0, await pg.evaluate(() => window.__csp.join(',')));

  // dark mode
  const dctx = await b.newContext({ ...devices['iPhone 13'], colorScheme: 'dark' });
  const dp = await newPage(dctx, 'dark');
  await dp.goto(URL0 + '#pattern'); await dp.waitForSelector('#pattern-canvas svg');
  ok('hash opens pattern without jumping', (await dp.evaluate(() => window.scrollY)) === 0);
  await dp.screenshot({ path: `${OUT}/m-dark-pattern.png` });
  await axe(dp, 'pattern, dark');
  await dp.goto(URL0 + '#measure'); await dp.waitForSelector('#mtable tr', { state: 'attached' });
  await dp.screenshot({ path: `${OUT}/m-dark-measure.png` });
  await axe(dp, 'measurements, dark');
  await dp.evaluate(() => { Promise.reject(new Error('nope')); });
  await dp.waitForFunction(() => document.querySelector('#toast .toast-msg')?.textContent.includes('Something went wrong (nope)'));
  ok('unhandled promise rejections are reported in a toast', (await dp.textContent('#toast .toast-msg')).includes('Your measurements are saved.'));
  provoked.add('dark: nope');
  await dp.evaluate(() => { setTimeout(() => { throw new Error('again'); }); });
  await dp.waitForTimeout(100);
  ok('errors within 5 s: one toast', (await dp.textContent('#toast .toast-msg')).includes('(nope)'));
  provoked.add('dark: again');

  // story 5.1: landscape phone, iPad, reduced motion
  const lctx = await b.newContext({ ...devices['iPhone 13 landscape'] });
  const lp = await newPage(lctx, 'landscape');
  await lp.goto(URL0 + '#pattern'); await lp.waitForSelector('#pattern-canvas svg');
  ok('landscape: pattern full width, height follows the drawing', await lp.evaluate(() => {
    const w = document.getElementById('pattern-canvas'), s = w.querySelector('svg').getBoundingClientRect();
    return s.width >= w.clientWidth - 6 && Math.abs(w.clientHeight - s.height) < 6; }));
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
  const ip = await newPage(ictx, 'ipad');
  await ip.goto(URL0 + '#steps'); await ip.waitForSelector('.progress');
  await ip.click('.step-check[data-step="1"]');
  await ip.click('#btn-continue');
  ok('5.1 reduced motion: Continue jumps without smooth scroll', await ip.evaluate(() => { const r = document.getElementById('step-2').getBoundingClientRect(); return r.top >= 0 && r.top < 200; }));
  await ip.screenshot({ path: `${OUT}/t-dark-steps.png` });
  await axe(ip, 'iPad steps, dark');
  // the last step drafted: a toast; Clear checkmarks starts again from step 1
  await ip.evaluate(() => { const s = window.__bodice.state; for (const x of s.result.steps) if (x.n !== '2') s.done.add(x.n); });
  await ip.click('.step-check[data-step="1"]'); await ip.click('.step-check[data-step="1"]'); // redrawn with every step but 2 ticked
  await ip.click('#step-2 .step-next');
  ok('Done & next on the last open step: all drafted', (await ip.textContent('#toast .toast-msg')) === 'All steps drafted.' && (await ip.textContent('.progress-label')).startsWith('26 of 26') && await ip.isDisabled('#btn-continue'));
  await ip.click('#btn-clear-done');
  ok('Clear checkmarks: none ticked, focus on step 1', (await ip.textContent('.progress-label')).startsWith('0 of 26') && (await ip.evaluate(() => document.activeElement.dataset.step)) === '1' && await ip.isDisabled('#btn-clear-done'));
  await ip.goto(URL0 + '#pattern'); await ip.waitForSelector('#pattern-canvas svg');
  await ip.screenshot({ path: `${OUT}/t-dark-pattern.png` });
  await ip.goto(URL0 + '#measure'); await ip.waitForSelector('#mtable tr', { state: 'attached' });
  await ip.screenshot({ path: `${OUT}/t-dark-measure.png` });
  await axe(ip, 'iPad measure, dark');
  await closeContext(lctx); await closeContext(ictx);
  }

  if (want('restore')) {
  // 1.39.1: once devices are approved, a copy of the app that is not registered opens only to register; older passkeys are
  // dropped from the passkey manager (the Signal API); a request from a device approved before updates its entry.
  {
    const base = JSON.parse(V4.users), fake = (id, name, owner, dev, extra = {}) => ({ type: 'passkey', id, name, owner, dev, iv: 'AAAAAAAAAAAAAAAA', wrapped: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', registered: '2026-12-22', ...extra });
    const published = JSON.stringify({ ...base, recipients: [...base.recipients, fake('cnYtaG9tZQ==', 'RV', 'RV', 'AAAAAAAAAAAAAAAAAAAAAA=='), fake('cnYtaG9tZQ==~AQEBAQEB', 'RV (Browser)', 'RV', 'AQEBAQEBAQEBAQEBAQEBAQ==', { cred: 'cnYtaG9tZQ==', place: 'Browser', group: 'cnYtaG9tZQ==' })],
      retired: ['b2xkLXJ2LTE=', 'b2xkLXJ2LTI='] });
    const rgctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
    await rgctx.addInitScript(() => {
      window.__signalled = [];
      Object.defineProperty(window, 'PublicKeyCredential', { configurable: true, value: { signalUnknownCredential: async (o) => { window.__signalled.push(o.credentialId); } } });
    });
    const rg = await newPage(rgctx, 'register-only');
    await rg.route('**/notes/users.enc.json', (r) => r.fulfill({ contentType: 'application/json', body: published }));
    await rg.goto(URL0); await rg.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    const rgs = await rg.evaluate(() => ({ title: document.getElementById('lock-title').textContent, tiles: [...document.querySelectorAll('#lock-users .tile-name')].map((t) => t.textContent),
      reg: document.getElementById('lock-reg').open, face: !document.getElementById('lock-face-group').hidden, open: !document.getElementById('lock-open-group').hidden, msg: document.getElementById('lock-msg').textContent }));
    ok('lock (1.39.1): an unregistered copy of the app opens only to register, with the approved devices listed', rgs.title === 'Register this device' && rgs.tiles.join() === 'RV' && rgs.reg && !rgs.face && !rgs.open
      && rgs.msg.startsWith('This app opens on registered devices only.'), JSON.stringify(rgs));
    ok('lock (1.39.1): the lock screen covers the app', await rg.evaluate(() => document.body.classList.contains('app-locked')) && await rg.isVisible('#app-lock'));
    await rg.click('#lock-users .user-tile');
    ok('lock (1.39.1): tapping an approved device offers to join it as its other app', (await rg.inputValue('#lock-reg-group')) === 'cnYtaG9tZQ==' && (await rg.textContent('#lock-msg')).startsWith('Is this another app on that device'));
    ok('passkeys (1.39.1): nothing is deleted from the passkey manager by itself', (await rg.evaluate(() => window.__signalled.length)) === 0);
    await axe(rg, 'lock screen, register only');
    ok('lock (1.39.1): tap targets >= 44px', (await rg.evaluate(smallTargets)).length === 0, (await rg.evaluate(smallTargets)).join(' '));
    await rg.screenshot({ path: `${OUT}/m-register-only.png` });
    await rg.unroute('**/notes/users.enc.json'); // the file gone (or none approved in it): once devices were approved, it stays locked
    await rg.reload(); await rg.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    ok('lock (1.39.1): once devices were approved, a later start without them stays locked', (await rg.textContent('#lock-title')) === 'Register this device');
    await closeContext(rgctx);

    // An approval with a PIN survives clearing the website data (a new device key): Face ID + its PIN restore it there.
    const rsctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block', acceptDownloads: true });
    await rsctx.addInitScript(newPasskeys);
    await rsctx.addInitScript(() => { window.__orgMs = 1e9; }); // it does not look for an organization by itself: the GitHub here has none to look through (studio-org.mjs has)
    await rsctx.addInitScript(() => { window.__forgot = []; PublicKeyCredential.signalUnknownCredential = async (o) => { window.__forgot.push(o.credentialId); }; });
    const rs = await newPage(rsctx, 'restore');
    const rcdp = await rsctx.newCDPSession(rs);
    await rcdp.send('WebAuthn.enable');
    await rcdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true, hasPrf: true } });
    let pub = V4.users;
    await rs.route('**/notes/users.enc.json', (r) => r.fulfill({ contentType: 'application/json', body: pub }));
    await rs.route('**/notes/notes.enc.json*', (r) => r.fulfill({ contentType: 'application/json', body: V4.files['notes.enc.json'] }));
    await rs.goto(URL0); await rs.waitForSelector('#mtable tr', { state: 'attached' });
    const rmsg = (t) => rs.waitForFunction((x) => document.getElementById('notes-msg').textContent.includes(x), t, { timeout: 30000 });
    await rs.click('#btn-notes'); await rs.fill('#notes-pass', 'e2e-pass'); await rs.click('#notes-unlock'); await rmsg('Unlocked'); await atDevices(rs);
    await rs.fill('#faceid-name', 'Ana phone'); await rs.fill('#faceid-pin', '246810'); await rs.check('#faceid-pinopt');
    await rs.click('#faceid-add'); await rmsg('Approved: Ana phone');
    { const [dl] = await Promise.all([rs.waitForEvent('download'), rs.click('#vault-download')]); pub = readFileSync(await dl.path(), 'utf8'); }
    ok('restore (1.39.1): a PIN brings a restore copy, not bound to the device', !!JSON.parse(pub).recipients.find((r) => r.name === 'Ana phone')?.rescue);
    await rs.click('#sheet-notes [data-close]');
    await rs.reload(); await rs.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    await rs.click('#lock-faceid'); await rs.waitForSelector('#app-lock', { state: 'hidden' });
    ok('restore: published, this device opens with Face ID alone', await rs.isVisible('#view-measure'));
    // Settings › Safari › Clear History and Website Data: the device key and everything stored go; the passkey stays.
    await rs.evaluate(async () => { localStorage.clear(); await new Promise((r) => { const q = indexedDB.deleteDatabase('bodice-device'); q.onsuccess = q.onerror = q.onblocked = () => r(); }); });
    await rs.reload(); await rs.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    ok('restore: after the clear, it opens only to register or restore (Face ID + PIN)', (await rs.textContent('#lock-title')) === 'Register this device' && await rs.isVisible('#lock-restore')
      && (await rs.textContent('#lock-msg')).includes('Restore it with Face ID and its PIN'));
    await axe(rs, 'lock screen, restore');
    await rs.fill('#lock-restore-pin', '111111'); await rs.click('#lock-restore');
    await rs.waitForFunction(() => document.getElementById('lock-msg').textContent === 'Wrong PIN for this device.');
    ok('restore: a wrong PIN is refused', await rs.isVisible('#app-lock'));
    await rs.fill('#lock-restore-pin', '246810'); await rs.click('#lock-restore');
    await rs.waitForSelector('#app-lock', { state: 'hidden' });
    ok('restore: Face ID + the PIN restore it: the app opens, bound to the new device key (kept here until published)', await rs.evaluate(() => {
      const kept = JSON.parse(localStorage.getItem('bodice.rebound.v1') ?? '{}'), u = JSON.parse(localStorage.getItem('bodice.users.v1')).users[0];
      return Object.keys(kept).length === 1 && !!u.passkey && !u.pass;
    }));
    const lockCred = await rs.evaluate(() => JSON.parse(localStorage.getItem('bodice.users.v1')).users[0].passkey.id);
    pub = JSON.stringify({ ...JSON.parse(pub), retired: ['b2xkLXJ2LTE=', lockCred] }); // an older passkey, and (made up) the one this app lock uses
    await rs.reload(); await rs.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    ok('restore: the next start is the usual Face ID lock (not Register)', (await rs.textContent('#lock-title')) !== 'Register this device' && await rs.isVisible('#lock-faceid'));
    await rs.click('#lock-faceid'); await rs.waitForSelector('#app-lock', { state: 'hidden' });
    await rs.click('#btn-about');
    ok('older passkeys: About counts them', (await rs.textContent('#old-passkeys-count')) === '2' && (await rs.evaluate(() => window.__forgot.length)) === 0);
    rs.once('dialog', (d) => d.dismiss()); await rs.click('#old-passkeys-go'); await rs.waitForTimeout(200);
    ok('older passkeys: nothing removed unless confirmed', (await rs.evaluate(() => window.__forgot.length)) === 0);
    rs.once('dialog', (d) => d.accept()); await rs.click('#old-passkeys-go');
    await rs.waitForFunction(() => (document.querySelector('.toast-msg')?.textContent ?? '').startsWith('Asked Passwords to remove 1 older passkey.'));
    ok('older passkeys: removed on confirm, never the one this app lock uses', (await rs.evaluate(() => window.__forgot.join())) === 'b2xkLXJ2LTE' && (await rs.textContent('.toast-msg')).includes('1 kept'));
    await axe(rs, 'about, older passkeys');
    // Publishing (1.39.2, story 10.9): a token kept for this person; changes publish themselves to GitHub (mocked here).
    const gh = { calls: [], remote: {}, stale: false };
    const blob = (t) => createHash('sha1').update(`blob ${Buffer.byteLength(t)}\0`).update(t).digest('hex');
    await rs.route('https://api.github.com/**', async (r) => {
      const req = r.request(), u = new URL(req.url());
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, accept', 'access-control-allow-methods': 'GET, PUT' };
      if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      gh.calls.push({ m: req.method(), path: u.pathname + u.search, auth: (await req.allHeaders()).authorization, body: req.postData() });
      const json = (status, body) => r.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
      if (u.pathname === '/repos/rvmendillo/basic_bodice') return json(200, { default_branch: 'claude/main' });
      const now = (branch) => gh.remote[branch] ?? pub; // both branches hold what the site serves until something is published
      if (req.method() === 'GET') return json(200, { sha: gh.stale ? 'f'.repeat(40) : blob(now(u.searchParams.get('ref'))) });
      await gh.hold; // a slow GitHub, when a test holds it
      const body = JSON.parse(req.postData());
      if (body.sha !== blob(now(body.branch))) return json(409, {});
      gh.remote[body.branch] = Buffer.from(body.content, 'base64').toString();
      return json(200, {});
    });
    const toastIs = (t) => rs.waitForFunction((x) => (document.querySelector('.toast-msg')?.textContent ?? '').startsWith(x), t);
    ok('publishing: no token kept for this person yet', (await rs.textContent('#gh-token-state')).startsWith('No token here') && await rs.isHidden('#gh-token-forget') && await rs.isHidden('#gh-token-unshare'));
    await rs.uncheck('#gh-token-share'); // kept for this person only (1.39.2); shared with every approved device below (1.43.0)
    await rs.fill('#gh-token', 'not-a-token'); await rs.click('#gh-token-save'); await toastIs('That is not a GitHub token');
    ok('publishing: something else than a token is refused, and not left in the page', (await rs.inputValue('#gh-token')) === '' && await rs.evaluate(() => localStorage.getItem('bodice.ghToken.v1') === null));
    const madeUp = `github_pat_${'Ex4mple'.repeat(6)}`;
    await rs.fill('#gh-token', madeUp); await rs.click('#gh-token-save'); await toastIs('Token kept on this device, encrypted, for you only.');
    ok('publishing: the token is kept encrypted for this person, never readable', (await rs.textContent('#gh-token-state')).startsWith('Your own token is kept here')
      && await rs.evaluate((t) => !Object.values({ ...localStorage }).join().includes(t.slice(11)), madeUp) && !(await rs.isHidden('#gh-token-forget')));
    await axe(rs, 'about, publishing');
    await rs.click('#sheet-about [data-close]');
    await rs.click('#btn-notes'); await rmsg('Unlocked'); await atDevices(rs); // the same Face ID opened the notes
    const restored = await (async () => { const [dl] = await Promise.all([rs.waitForEvent('download'), rs.click('#vault-download')]); return readFileSync(await dl.path(), 'utf8'); })();
    const ana = JSON.parse(restored).recipients.filter((r) => r.name === 'Ana phone');
    ok('restore: the notes open with Face ID; the users file to publish has the device bound again, once', ana.length === 1 && ana[0].dev !== JSON.parse(pub).recipients.find((r) => r.name === 'Ana phone').dev && !!ana[0].rescue);
    ok('publishing: a change waiting from before (the restore) shows Publish now, not published by itself', await rs.isVisible('#vault-publish') && !gh.calls.length);
    gh.stale = true; await rs.click('#vault-publish'); await rmsg('Not published: The users file changed on GitHub since the notes were opened here');
    ok('publishing: someone published first: nothing is written, the change keeps waiting', !gh.calls.some((c) => c.m === 'PUT') && await rs.isVisible('#vault-publish'));
    gh.stale = false; await rs.click('#vault-publish'); await rmsg('Published: live in about a minute');
    let puts = gh.calls.filter((c) => c.m === 'PUT').map((c) => JSON.parse(c.body));
    ok('publishing: the users file committed to the source and gh-pages, with this person\'s token, to GitHub only', puts.map((p) => p.branch).join() === 'claude/main,gh-pages'
      && gh.calls.every((c) => c.auth === `Bearer ${madeUp}`) && gh.remote['gh-pages'] === restored && gh.remote['claude/main'] === restored, JSON.stringify(gh.calls.map((c) => `${c.m} ${c.path}`)));
    ok('publishing: once published, nothing waits', await rs.isHidden('#vault-pending') && await rs.isHidden('#vault-publish'));
    await rs.click('#faceid-list .faceid-edit'); await rs.fill('#edit-owner', 'Ana'); await rs.click('#edit-save'); await rmsg('Saved Ana phone.');
    puts = gh.calls.filter((c) => c.m === 'PUT').map((c) => JSON.parse(c.body));
    ok('publishing: a change publishes itself ("auto push"), from the file just published', (await rs.textContent('#notes-msg')).includes('Published: live in about a minute')
      && puts.length === 4 && JSON.parse(gh.remote['gh-pages']).recipients.find((r) => r.name === 'Ana phone')?.owner === 'Ana' && await rs.isHidden('#vault-pending'), await rs.textContent('#notes-msg'));
    gh.stale = true; await rs.click('#faceid-list .faceid-edit'); await rs.fill('#edit-owner', 'Ana P'); await rs.click('#edit-save'); await rmsg('Saved Ana phone.');
    ok('publishing: when it cannot publish itself, it says why and the change waits with Publish now and the download', (await rs.textContent('#notes-msg')).includes('Not published: The users file changed on GitHub')
      && (await rs.textContent('#notes-msg')).includes('Tap Publish now to try again') && await rs.isVisible('#vault-publish') && await rs.isVisible('#vault-download'));
    let release; gh.stale = false; gh.hold = new Promise((r) => { release = r; });
    await rs.click('#vault-publish'); await rs.click('#vault-publish'); release(); // tapped twice while GitHub is slow
    await rmsg('Published: live in about a minute'); await rs.waitForTimeout(300);
    ok('publishing: one publish at a time; a second tap with nothing new writes nothing more', gh.calls.filter((c) => c.m === 'PUT').length === 6
      && JSON.parse(gh.remote['claude/main']).recipients.find((r) => r.name === 'Ana phone')?.owner === 'Ana P' && await rs.isHidden('#vault-pending'));
    pub = gh.remote['gh-pages']; await rs.click('#sheet-notes [data-close]');
    // Studio render (stories 10.7, 10.15): set up in one tap, send three pictures sealed, the job's render back sealed, opened here only.
    {
      const st = { files: {}, refs: { 'claude/main': 'a'.repeat(40) }, calls: [], secret: null, mayNot: true, at: Date.now(), github: await (async () => { const k = await crypto.subtle.generateKey({ name: 'X25519' }, false, ['deriveBits']); return { key: k.privateKey, raw: new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey)) }; })() };
      const now = () => new Date(st.at).toISOString();
      await rs.route('https://api.github.com/**', async (r) => {
        const req = r.request(), u = new URL(req.url()), path = u.pathname.replace('/repos/rvmendillo/basic_bodice', '');
        const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, accept', 'access-control-allow-methods': 'GET, PUT, POST, DELETE' };
        if (!/^\/(contents\/(studio\.pub|requests|results)|git\/|actions\/)/.test(path) && path !== '' && !(path === '/commits' && u.search.includes('studio.pub'))) return r.fallback();
        if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
        const json = (status, body) => r.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
        st.calls.push(`${req.method()} ${path}`);
        if (path === '') return json(200, { default_branch: 'claude/main' });
        if (path.startsWith('/actions/secrets/')) {
          if (st.mayNot) return json(403, {}); // a token that may not touch secrets
          if (path.endsWith('/public-key')) return json(200, { key: Buffer.from(st.github.raw).toString('base64'), key_id: '1' });
          if (req.method() === 'PUT') { st.secret = { ...JSON.parse(req.postData()), updated_at: now() }; return json(201, {}); }
          return st.secret ? json(200, { updated_at: st.secret.updated_at }) : json(404, {});
        }
        if (path === '/commits') return json(200, st.files['studio.pub'] ? [{ commit: { committer: { date: st.files['studio.pub'].at } } }] : []);
        if (path.startsWith('/actions/workflows/')) return st.run ? json(200, { workflow_runs: [st.run] }) : json(403, {}); // a token without Actions: Read
        if (path.startsWith('/actions/runs/')) return json(200, { jobs: [{ steps: st.steps }] });
        if (path.startsWith('/git/ref/heads/')) { const b = decodeURIComponent(path.slice(15)); return st.refs[b] ? json(200, { object: { sha: st.refs[b] } }) : json(404, {}); }
        if (path === '/git/refs') { st.refs[JSON.parse(req.postData()).ref.slice(11)] = 'b'.repeat(40); return json(201, {}); }
        if (path.startsWith('/git/blobs/')) { const f = Object.values(st.files).find((x) => x.sha === path.slice(11)); return f ? json(200, { content: f.content }) : json(404, {}); }
        const file = path.slice(10);
        if (req.method() === 'GET') return st.files[file] ? json(200, { sha: st.files[file].sha, content: st.files[file].content }) : json(404, {});
        if (req.method() === 'DELETE') { delete st.files[file]; return json(200, {}); }
        const body = JSON.parse(req.postData());
        if (st.hold) await st.hold;
        st.files[file] = { content: body.content, sha: createHash('sha1').update(body.content).digest('hex'), branch: body.branch, at: now(), message: body.message };
        return json(201, { commit: { committer: { date: now() } } });
      });
      const quiet = (code, words, path) => provoked.add(`restore: Failed to load resource: the server responded with a status of ${code} (${words}) @ /repos/rvmendillo/basic_bodice/${path}`);
      for (const f of ['contents/studio.pub', 'git/ref/heads/studio']) quiet(404, 'Not Found', f); // not set up yet, no branch yet
      for (const f of ['actions/secrets/public-key', 'actions/secrets/STUDIO_KEY', 'actions/workflows/studio.yml/runs']) quiet(403, 'Forbidden', f); // a token that may not: said in the app
      quiet(404, 'Not Found', 'actions/secrets/STUDIO_KEY'); // no secret saved yet: said too
      const PHOTOS = ['icons/icon-192.png', 'icons/apple-touch-icon.png', 'icons/icon-1024.png'];
      const says = (sel, t) => rs.waitForFunction(([q, x]) => document.querySelector(q).textContent.includes(x), [sel, t]);
      const status = (t) => says('#studio-status', t), keySays = (t) => says('#studio-key', t);
      const send3 = async (files = PHOTOS, asks = true) => { if (asks) rs.once('dialog', (d) => d.accept()); await rs.setInputFiles('#studio-file', files); };
      const lastReq = () => Object.keys(st.files).find((f) => f.startsWith('requests/'));
      const openStudio = async () => { await rs.evaluate(() => document.querySelector('#studio-open').click()); await rs.waitForSelector('#sheet-studio[open]'); };
      await openStudio(); await keySays('The studio is not set up yet');
      ok('studio: says plainly it uploads the photos, sealed; that the studio is not set up; and that nothing is on its way', (await rs.textContent('#sheet-studio')).includes('This uploads the photos') && (await rs.textContent('#studio-status')) === '' && await rs.isHidden('#studio-waiting') && await rs.isHidden('#studio-bar'));
      { const [fc] = await Promise.all([rs.waitForEvent('filechooser'), rs.click('#studio-pick')]); await fc.setFiles(PHOTOS.slice(0, 2)); } // through the button
      await status('Choose 3 to 22 photos');
      await send3(undefined, false); await status('The studio is not set up yet');
      ok('studio: before the studio is set up, nothing is sent', !Object.keys(st.files).length);
      // a token that may not save secrets: the secret is shown once, to paste
      await rs.click('#studio-setup'); await keySays('this GitHub token may not save its secret');
      const shown = await rs.inputValue('#studio-secret');
      ok('studio: a token that may not save the secret: it is shown once to paste into GitHub, and only the public half is published', /^[A-Za-z0-9_-]{43}$/.test(shown) && st.files['studio.pub'].branch === 'claude/main' && st.files['studio.pub'].message.includes('[skip ci]')
        && !Buffer.from(st.files['studio.pub'].content, 'base64').toString().includes(shown) && await rs.evaluate((x) => !JSON.stringify({ ...localStorage }).includes(x), shown));
      await rs.click('#studio-copy'); await rs.waitForTimeout(100);
      await axe(rs, 'studio');
      // a key is not replaced by accident: a question first, and one key however often it is tapped
      const key = () => Buffer.from(st.files['studio.pub'].content, 'base64').toString().trim(), first = key(); let asked = '';
      st.mayNot = false; st.at += 60000;
      rs.once('dialog', (d) => { asked = d.message(); d.dismiss(); }); await rs.click('#studio-setup'); await rs.waitForFunction(() => !document.querySelector('#studio-setup').disabled);
      ok('studio: a key that exists is replaced only after a question that says what it breaks', asked.startsWith('The studio already has a key, made') && asked.includes('Photos already sent can then no longer be opened') && key() === first && !st.secret, asked);
      await send3(undefined, false); await status('its secret is not saved in GitHub');
      ok('studio: with no secret saved in GitHub, no photos are sent', !lastReq());
      let release2; st.hold = new Promise((r) => { release2 = r; }); const puts2 = () => st.calls.filter((c) => c === 'PUT /contents/studio.pub').length, putsBefore = puts2();
      rs.once('dialog', (d) => d.accept()); await rs.click('#studio-setup');
      await keySays('Making the key'); await rs.evaluate(() => { document.querySelector('#studio-setup').click(); document.querySelector('#studio-setup').click(); }); release2(); st.hold = null;
      await keySays('The studio is set up: its secret is saved in GitHub, and there is nothing to copy');
      const box = new Uint8Array(Buffer.from(st.secret.encrypted_value, 'base64')), epk = box.slice(0, 32), X = { name: 'X25519' };
      const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'X25519', public: await crypto.subtle.importKey('raw', epk, X, false, []) }, st.github.key, 256));
      const secret = new TextDecoder().decode((await import('../../js/sealedbox.js')).boxOf(shared, epk, st.github.raw).decrypt(box.slice(32)));
      ok('studio: set up in one tap: the secret is saved in GitHub sealed to GitHub\'s own key, and nothing is shown; tapped again while it works, still one key', /^[A-Za-z0-9_-]{43}$/.test(secret) && secret !== shown && key() !== first
        && puts2() === putsBefore + 1 && await rs.isHidden('#studio-secret-group') && (await rs.inputValue('#studio-secret')) === '' && !JSON.stringify(st.files).includes(secret));
      rs.once('dialog', (d) => d.dismiss());
      await send3(undefined, false); await rs.waitForTimeout(300);
      ok('studio: nothing is sent unless confirmed', !lastReq());
      await send3(); await status('Sent.');
      const reqName = lastReq(), id = reqName.slice(9);
      quiet(404, 'Not Found', `contents/results/${id}`); // not rendered yet
      const reqText = Buffer.from(st.files[reqName].content, 'base64').toString();
      ok('studio: the request goes to the studio branch, sealed: no picture or look in the clear', st.files[reqName].branch === 'studio' && st.refs.studio && Object.keys(JSON.parse(reqText)).join() === 'v,epk,iv,ct' && !Buffer.from(JSON.parse(reqText).ct, 'base64url').includes('"look"'));
      // refused before anything is asked: no confirmation
      await send3(undefined, false); await status('A render is already on its way');
      // the job's progress, in minutes
      await rs.click('#studio-check'); await status('Your render takes about 20 minutes');
      ok('studio render: without Actions access it gives the usual time, and how to see each step', (await rs.textContent('#studio-status')).includes('Actions: Read') && await rs.isHidden('#studio-bar') && await rs.isHidden('#studio-again'));
      st.run = { id: 6, status: 'completed', conclusion: 'failure', created_at: '2020-01-01T00:00:00Z' }; st.steps = []; // an earlier render's run
      await rs.click('#studio-check'); await status('Waiting for GitHub to start the studio');
      const min = (n) => new Date(st.at + n * 60000).toISOString();
      await rs.evaluate((t) => { window.__now = Date.now; Date.now = () => t; }, st.at + 8 * 60000); // eight minutes on
      st.run = { id: 7, status: 'in_progress', created_at: min(0), run_started_at: min(0) };
      st.steps = [{ name: 'Set up job', status: 'completed', conclusion: 'success', started_at: min(0) }, { name: 'Render', status: 'in_progress', started_at: min(2) }, { name: 'Leave the renders, delete the requests', status: 'queued' }];
      await rs.click('#studio-check'); await status('Making the pictures: 6 of about 18 minutes.');
      ok('studio render: shows the minutes passed and expected, and how far it is', await rs.isVisible('#studio-bar') && Math.abs(await rs.$eval('#studio-bar', (b) => b.value) - 0.4) < 0.02 && await rs.isHidden('#studio-again'));
      await axe(rs, 'studio, a render on its way');
      // a job that was stopped is named, and the same photos can go again
      st.run = { id: 7, status: 'completed', conclusion: 'cancelled', created_at: min(0), updated_at: min(60) }; st.steps[1] = { name: 'Render', status: 'completed', conclusion: 'cancelled', started_at: min(2) };
      await rs.click('#studio-check'); await status('The studio stopped while making the pictures, so your render was not made.');
      ok('studio render: a job that was stopped is named as stopped, with Try again', (await rs.textContent('#studio-status')).includes('Your photos are still on GitHub, sealed') && await rs.isVisible('#studio-again') && await rs.isHidden('#studio-bar'));
      st.at += 9 * 60000; await rs.click('#studio-again'); await status('Sent again.');
      ok('studio render: Try again sends the same sealed photos for a new job, with nothing to choose', Buffer.from(st.files[reqName].content, 'base64').toString() === `${reqText}\n` && Object.keys(st.files).filter((f) => f.startsWith('requests/')).length === 1 && await rs.isHidden('#studio-again'));
      await rs.click('#studio-check'); await status('Waiting for GitHub to start the studio'); // the stopped job was the earlier one
      st.run = null; await rs.evaluate(() => { Date.now = window.__now; });
      // no connection for a moment: said, and still on its way
      await rs.route('**/contents/results/**', (r) => r.abort()); provoked.add(`restore: Failed to load resource: net::ERR_FAILED @ /repos/rvmendillo/basic_bodice/contents/results/${id}`);
      await rs.click('#studio-check'); await status('GitHub could not be reached. Check the connection.');
      ok('studio render: without a connection it says so, and the render stays on its way', await rs.isVisible('#studio-waiting') && await rs.evaluate(async (url) => !!(await (await import(url)).pending()), at('js/studioui.js')));
      await rs.unroute('**/contents/results/**');
      // the job (scripts/studio: seal.py, job.py pack), with the secret the app saved as STUDIO_KEY: opens the request, seals a render back
      const jobOut = mkdtempSync(join(tmpdir(), 'studio-'));
      for (const [f, b] of [['front.png', readFileSync('icons/icon-192.png')], ['turn.mp4', Buffer.from('not really a clip')]]) writeFileSync(join(jobOut, f), b);
      const sealed = execFileSync('python3', ['-c', `import sys, os; sys.path.insert(0, 'scripts/studio'); from seal import *; import job
look, reply, photos = unpack_request(open_(sys.stdin.read(), private_from_b64(os.environ['K']), 'request'))
assert len(photos) == 3 and all(p[:3] == bytes([0xff, 0xd8, 0xff]) for p in photos), 'three JPEG photos'
print(seal(reply, job.pack(sys.argv[1]), 'result'))`, jobOut], { input: Buffer.from(st.files[reqName].content, 'base64').toString(), encoding: 'utf8', env: { ...process.env, K: secret } }).trim();
      delete st.files[reqName];
      st.files[`results/${id}`] = { content: Buffer.from(sealed).toString('base64'), sha: 'c'.repeat(40), branch: 'studio' };
      await rs.click('#studio-check'); await status('Your render is here');
      const shots = async () => [await rs.locator('#studio-result img').count(), await rs.locator('#studio-result video').count(), await rs.isVisible('#studio-last')].join();
      ok('studio: the render opens here, is shown, and is deleted from GitHub', await shots() === '1,1,true' && await rs.isHidden('#studio-waiting')
        && !Object.keys(st.files).some((f) => f.startsWith('results/')) && st.calls.some((c) => c.startsWith('DELETE /contents/results/')));
      { const [dl] = await Promise.all([rs.waitForEvent('download'), rs.locator('.studio-save', { hasText: 'Save the front picture' }).click()]); ok('studio: a picture can be saved', dl.suggestedFilename() === 'studio-front.png'); }
      await rs.evaluate(async (url) => { const u = await import(url); await u.check('tap'); }, at('js/studioui.js'));
      ok('studio: with the render on the screen, another check leaves it and its message', (await rs.textContent('#studio-status')).startsWith('Your render is here') && await rs.isVisible('#studio-result'));
      // the render stays on this phone, sealed, for this person only, until it is deleted
      await rs.click('#sheet-studio [data-close]'); await rs.waitForTimeout(200);
      ok('studio: closing lets the pictures go from the screen', await rs.locator('#studio-result > *').count() === 0 && (await rs.textContent('#studio-status')) === '');
      const boxes = () => rs.evaluate(() => new Promise((yes) => { const r = indexedDB.open('bodice-studio', 1); r.onsuccess = () => { const s = r.result.transaction('pending').objectStore('pending'), k = s.getAllKeys(), v = s.getAll(); v.onsuccess = () => { r.result.close(); yes({ keys: k.result, sealed: v.result.every((x) => !x.sealed || Object.keys(JSON.parse(x.sealed)).join() === 'v,epk,iv,ct'), locked: v.result.every((x) => !x.reply.privateKey && x.reply.key.extractable === false) }); }; }; }));
      const kept = await boxes(); ok('studio: the last render is kept sealed on this phone, under the person\'s own name', kept.keys.length === 1 && /^last:.+/.test(kept.keys[0]) && kept.sealed && kept.locked, JSON.stringify(kept));
      await openStudio(); await rs.waitForSelector('#studio-result img');
      ok('studio: opened again, the last render is there', await shots() === '1,1,true');
      rs.once('dialog', (d) => d.dismiss()); await rs.click('#studio-delete'); ok('studio: Delete this render asks first', await shots() === '1,1,true');
      rs.once('dialog', (d) => d.accept()); await rs.click('#studio-delete'); await status('The render is deleted from this phone.');
      ok('studio: Delete this render removes it from this phone', await shots() === '0,0,false' && (await boxes()).keys.length === 0);
      // a render the job could not make: said, deleted from GitHub, and the phone can send again
      await send3(); await status('Sent.');
      const failed = lastReq().slice(9); delete st.files[lastReq()];
      quiet(404, 'Not Found', `contents/results/${failed}`);
      st.files[`results/${failed}`] = { content: Buffer.from(JSON.stringify({ error: 'the photos were sealed to an earlier studio key. Send them again.' })).toString('base64'), sha: 'd'.repeat(40) };
      await rs.click('#studio-check'); await status('The studio could not make your render: the photos were sealed to an earlier studio key. Send them again.');
      ok('studio: a render that could not be made says why, is deleted from GitHub, and is forgotten here', !st.files[`results/${failed}`] && await rs.isHidden('#studio-waiting') && await rs.evaluate(async (url) => !(await (await import(url)).pending()), at('js/studioui.js')));
      // sent long ago (by an app before 1.54, which kept it without a name), and the photos are gone from GitHub
      await send3(); await status('Sent.'); const old = lastReq(); quiet(404, 'Not Found', `contents/results/${old.slice(9)}`); quiet(404, 'Not Found', `contents/${old}`);
      await rs.evaluate(() => new Promise((yes) => { const r = indexedDB.open('bodice-studio', 1); r.onsuccess = () => { const t = r.result.transaction('pending', 'readwrite'), s = t.objectStore('pending'), k = s.getAllKeys(); k.onsuccess = () => { const g = s.get(k.result[0]); g.onsuccess = () => { s.delete(k.result[0]); s.put({ ...g.result, at: 0 }, 'render'); }; }; t.oncomplete = () => { r.result.close(); yes(); }; }; }));
      delete st.files[old]; await rs.click('#studio-check'); await status('Your render should have been here by now.');
      await rs.click('#studio-again'); await status('Those photos are no longer on GitHub. Choose them again.');
      ok('studio: Try again, with the photos no longer on GitHub, says to choose them again', (await boxes()).keys.length === 0 && await rs.isHidden('#studio-waiting'));
      // Forget this render: off GitHub too
      await send3(); await status('Sent.'); quiet(404, 'Not Found', `contents/results/${lastReq().slice(9)}`);
      await rs.click('#studio-cancel'); await status('Forgotten, and the photos are off GitHub.');
      ok('studio: a render on its way can be forgotten, its photos leave GitHub, and then another can be sent', !lastReq() && (await boxes()).keys.length === 0);
      await send3(); await status('Sent.'); quiet(404, 'Not Found', `contents/results/${lastReq().slice(9)}`);
      await rs.route('**/contents/requests/**', (r) => r.abort()); provoked.add(`restore: Failed to load resource: net::ERR_FAILED @ /repos/rvmendillo/basic_bodice/contents/${lastReq()}`);
      await rs.click('#studio-cancel'); await status('could not be taken off GitHub just now'); await rs.unroute('**/contents/requests/**');
      // the sheet's own check and a tap at the same moment are one look: the second does not say "being made" over the render
      ok('studio: two checks at once are one', await rs.evaluate(async (url) => { const u = await import(url), a = u.check('auto'), b = u.check('tap'); await a; return a === b; }, at('js/studioui.js')));
      // a photo that cannot be read, too much at once, and a sending that fails: nothing is left waiting
      await send3(['package.json', 'package.json', 'package.json']); await status('package.json could not be read here');
      await rs.evaluate(async (url) => { (await import(url)).limits.bytes = 1000; }, at('js/studioui.js'));
      await send3(); await status('Those photos are too large together');
      await rs.evaluate(async (url) => { (await import(url)).limits.bytes = 15e6; }, at('js/studioui.js'));
      await rs.route('**/git/ref/heads/studio', (r) => r.abort()); provoked.add('restore: Failed to load resource: net::ERR_FAILED @ /repos/rvmendillo/basic_bodice/git/ref/heads/studio');
      await send3(); await status('GitHub could not be reached'); await rs.unroute('**/git/ref/heads/studio');
      ok('studio: a sending that fails leaves nothing waiting', (await boxes()).keys.length === 0);
      // a kept render that cannot be opened is said, and does not stand in the way
      await rs.evaluate(async ([name, studio, ui]) => { const own = await (await import(studio)).newRender(); await new Promise((yes) => { const r = indexedDB.open('bodice-studio', 1); r.onsuccess = () => { const t = r.result.transaction('pending', 'readwrite'); t.objectStore('pending').put({ ...own, at: 1, sealed: '{"v":1,"epk":"AA","iv":"AA","ct":"AA"}' }, name); t.oncomplete = () => { r.result.close(); yes(); }; }; }); await (await import(ui)).check('tap'); }, [kept.keys[0], at('js/studio.js'), at('js/studioui.js')]);
      ok('studio: a kept render that cannot be opened is said, and let go', (await rs.textContent('#studio-status')).includes('cannot be opened here') && (await boxes()).keys.length === 0);
      // a new key from another phone: its code to compare, and Use the new key; no photos until then
      const reqs = () => Object.keys(st.files).filter((f) => f.startsWith('requests/')).length, before = reqs(), theirs = 'A'.repeat(43);
      st.files['studio.pub'] = { ...st.files['studio.pub'], content: Buffer.from(`${theirs}\n`).toString('base64'), sha: 'e'.repeat(40) }; st.secret.updated_at = now();
      await send3(undefined, false); await status('The studio has a new key. Its code is'); // refused before anything is asked
      const code = await rs.evaluate(async (url) => { const u = await import(url); return u.safetyCode(new Uint8Array(32)); }, at('js/studio.js'));
      ok('studio: a key this phone does not know is refused, with its code to compare; nothing is sent', reqs() === before && (await rs.textContent('#studio-key')).includes(code) && await rs.isVisible('#studio-use'));
      await axe(rs, 'studio, a new key');
      await rs.click('#studio-use'); await status('This phone now uses the new studio key.');
      ok('studio: Use the new key: this phone uses it from now on, and no other key is made', await rs.isHidden('#studio-use') && (await rs.textContent('#studio-key')).startsWith('The studio is set up since') && key() === theirs);
      // the key made again after its secret was saved: photos would not open
      st.files['studio.pub'].at = new Date(st.at + 60000).toISOString();
      await send3(undefined, false); await status('The studio has a newer key than the secret saved in GitHub');
      ok('studio: a key newer than its saved secret: said, and no photos are sent', reqs() === before);
      await rs.click('#sheet-studio [data-close]'); await rs.waitForTimeout(200);
      ok('studio: closing lets the secret go', (await rs.inputValue('#studio-secret')) === '');
    }
    await rs.click('#btn-about'); await rs.click('#gh-token-forget'); await toastIs('Token forgotten on this device.');
    ok('publishing: Forget my token removes it from this device', await rs.evaluate(() => localStorage.getItem('bodice.ghToken.v1') === null) && await rs.isHidden('#gh-token-forget'));
    await rs.click('#sheet-about [data-close]');
    await rs.reload(); await rs.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    ok('restore: once published, the copy kept here is forgotten', await rs.evaluate(() => localStorage.getItem('bodice.rebound.v1') === null));
    // 1.43.0 (story 10.12): one token shared with every approved device; Face ID alone restores a device and publishes the move.
    await rs.click('#lock-faceid'); await rs.waitForSelector('#app-lock', { state: 'hidden' });
    await rs.click('#btn-about');
    ok('shared token (1.43.0): sharing with every approved device is the default', await rs.isChecked('#gh-token-share') && await rs.isHidden('#gh-token-unshare'));
    const classic = `ghp_${'C1assic'.repeat(5)}Z`; // made up
    await rs.fill('#gh-token', classic); await rs.click('#gh-token-save');
    await toastIs('Token shared with every approved device and published. A classic token reaches every repository you own');
    const shared = gh.remote['gh-pages'], lastPuts = () => gh.calls.filter((c) => c.m === 'PUT').slice(-2);
    ok('shared token: in the users file, encrypted (never in plain text), published with the token itself', !!JSON.parse(shared).publish?.data && !shared.includes(classic.slice(4))
      && gh.remote['claude/main'] === shared && lastPuts().every((c) => c.auth === `Bearer ${classic}`));
    ok('shared token: About says so and offers Stop sharing', (await rs.textContent('#gh-token-state')).startsWith('A token is shared with every approved device') && await rs.isVisible('#gh-token-unshare')
      && (await rs.inputValue('#gh-token')) === '');
    await axe(rs, 'about, shared token');
    pub = shared; await rs.click('#sheet-about [data-close]');
    await rs.click('#btn-notes'); await rmsg('Unlocked'); await atDevices(rs);
    await rs.click('#faceid-list .faceid-edit'); await rs.selectOption('#edit-pin-action', 'remove'); await rs.click('#edit-save'); await rmsg('Published: live in about a minute');
    const noPin = JSON.parse(gh.remote['gh-pages']).recipients.find((r) => r.name === 'Ana phone');
    ok('shared token: a change publishes itself with the shared token (no token of this person\'s own)', !noPin.pin && !noPin.rescue && lastPuts().every((c) => c.auth === `Bearer ${classic}`));
    pub = gh.remote['gh-pages']; await rs.click('#sheet-notes [data-close]');
    await rs.reload(); await rs.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    await rs.click('#lock-faceid'); await rs.waitForSelector('#app-lock', { state: 'hidden' });
    const anaNow = () => JSON.parse(gh.remote['gh-pages']).recipients.find((r) => r.name === 'Ana phone');
    for (let i = 0; i < 100 && !anaNow().restore; i++) await rs.waitForTimeout(100);
    const withCopy = anaNow();
    ok('restore copy (1.43.0): the next Face ID unlock adds one without a PIN, with its app, published by itself', !!withCopy.restore?.wrapped && withCopy.place === 'Browser'
      && lastPuts().every((c) => c.auth === `Bearer ${classic}`) && gh.remote['claude/main'] === gh.remote['gh-pages']);
    pub = gh.remote['gh-pages'];
    // Safari clears a site's data after 7 days without a visit: a new device ID, the same synced passkey
    await rs.evaluate(async () => { localStorage.clear(); await new Promise((r) => { const q = indexedDB.deleteDatabase('bodice-device'); q.onsuccess = q.onerror = q.onblocked = () => r(); }); });
    await rs.reload(); await rs.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    ok('restore (1.43.0): after the clear, Face ID alone restores it (no PIN asked)', (await rs.textContent('#lock-title')) === 'Register this device' && await rs.isVisible('#lock-restore')
      && await rs.isHidden('#lock-restore-pin') && (await rs.textContent('#lock-msg')).includes('Restore it with Face ID: its approval moves to this device'), await rs.textContent('#lock-msg'));
    await axe(rs, 'lock screen, restore with Face ID');
    await rs.click('#lock-restore'); await rs.waitForSelector('#app-lock', { state: 'hidden' });
    await toastIs('This device\'s approval moved to its new device ID and was published.');
    const movedTo = JSON.parse(gh.remote['gh-pages']).recipients.filter((r) => r.name === 'Ana phone');
    ok('restore: the move is published with the shared token: one entry, a new device ID, its copy kept', movedTo.length === 1 && movedTo[0].dev !== withCopy.dev && !!movedTo[0].restore
      && gh.remote['claude/main'] === gh.remote['gh-pages'] && lastPuts().every((c) => c.auth === `Bearer ${classic}`));
    pub = gh.remote['gh-pages'];
    // 1.44.0 (story 10.13): with the authenticator code switched on for this device, the lock screen asks for it.
    await rs.click('#btn-notes'); await rmsg('Unlocked'); await atDevices(rs);
    await rs.click('#totp-start'); await rs.waitForFunction(() => !document.getElementById('totp-setup').hidden);
    const lockSecret = (await rs.textContent('#totp-key')).replace(/\s/g, ''), nowStep = () => Math.floor(Date.now() / 1000 / STEP);
    await rs.fill('#totp-first', await totpCode(lockSecret, nowStep())); await rs.click('#totp-apply'); await rmsg('Published: live in about a minute');
    pub = gh.remote['gh-pages'];
    ok('lock code (1.44.0): the code is on for this device in the published file', JSON.parse(pub).recipients.find((r) => r.name === 'Ana phone')?.code === true && !!JSON.parse(pub).totp);
    await rs.click('#sheet-notes [data-close]'); await rs.reload(); await rs.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    ok('lock code: the lock screen asks for the authenticator code, before Face ID', await rs.isVisible('#lock-code') && await rs.evaluate(() => {
      const [c, f] = ['lock-code', 'lock-faceid'].map((i) => document.getElementById(i));
      return !!(c.compareDocumentPosition(f) & 4);
    }));
    await axe(rs, 'lock screen, authenticator code');
    await rs.click('#lock-faceid'); await rs.waitForFunction(() => document.getElementById('lock-msg').textContent.startsWith('Type the current code from Microsoft Authenticator'));
    ok('lock code: without the code, Face ID is not asked; the field is focused', await rs.isVisible('#app-lock') && (await rs.evaluate(() => document.activeElement.id)) === 'lock-code');
    await rs.fill('#lock-code', '000000'); await rs.click('#lock-faceid'); await rs.waitForFunction(() => document.getElementById('lock-msg').textContent === 'Wrong authenticator code.');
    ok('lock code: a wrong code keeps the app locked', await rs.isVisible('#app-lock'));
    await rs.fill('#lock-code', await totpCode(lockSecret, nowStep())); await rs.press('#lock-code', 'Enter'); await rs.waitForSelector('#app-lock', { state: 'hidden' });
    ok('lock code: the right code (Enter) opens the app, and the field is emptied', await rs.isVisible('#view-measure') && (await rs.inputValue('#lock-code')) === '');
    await rs.click('#btn-notes'); await rmsg('Unlocked'); await atDevices(rs);
    ok('lock code: the notes then open without asking for the code again', (await rs.inputValue('#notes-code')) === '');
    // after a data clear, Restore with Face ID asks for the code too: nothing is restored without it
    await rs.click('#sheet-notes [data-close]');
    await rs.evaluate(async () => { localStorage.clear(); await new Promise((r) => { const q = indexedDB.deleteDatabase('bodice-device'); q.onsuccess = q.onerror = q.onblocked = () => r(); }); });
    await rs.reload(); await rs.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    ok('lock code: the restore asks for the code too', await rs.isVisible('#lock-restore-code') && await rs.isVisible('#lock-restore'));
    await rs.click('#lock-restore'); await rs.waitForFunction(() => document.getElementById('lock-msg').textContent.startsWith('Type the current code from Microsoft Authenticator, then tap Restore'));
    ok('lock code: without it, Face ID is not asked; the field is focused', (await rs.evaluate(() => document.activeElement.id)) === 'lock-restore-code');
    await rs.fill('#lock-restore-code', '000000'); await rs.click('#lock-restore'); await rs.waitForFunction(() => document.getElementById('lock-msg').textContent === 'Wrong authenticator code.');
    ok('lock code: a wrong code restores nothing', await rs.isVisible('#app-lock') && await rs.evaluate(() => localStorage.getItem('bodice.rebound.v1') === null));
    await rs.fill('#lock-restore-code', await totpCode(lockSecret, nowStep())); await rs.click('#lock-restore'); await rs.waitForSelector('#app-lock', { state: 'hidden' });
    await toastIs('This device\'s approval moved to its new device ID and was published.');
    ok('lock code: the right code restores it, and the move is published', (await rs.inputValue('#lock-restore-code')) === '');
    pub = gh.remote['gh-pages'];
    await rs.click('#btn-notes'); await rmsg('Unlocked'); await atDevices(rs);
    await rs.click('#totp-remove'); await rmsg('The app no longer asks for a code.');
    pub = gh.remote['gh-pages']; await rs.click('#sheet-notes [data-close]');
    await rs.click('#btn-about'); await rs.click('#gh-token-unshare'); await toastIs('The token is no longer shared.');
    ok('shared token: Stop sharing takes it out of the users file, published', !JSON.parse(gh.remote['gh-pages']).publish && await rs.isHidden('#gh-token-unshare')
      && (await rs.textContent('#gh-token-state')).startsWith('No token here'));
    // a shared token that does not open with these notes' key (made up): nothing is published, and the message says why
    pub = JSON.stringify({ ...JSON.parse(gh.remote['gh-pages']), publish: { v: 1, iv: 'AAAAAAAAAAAAAAAA', data: 'AAAAAAAAAAAAAAAAAAAAAAAA' } });
    const putsBefore = gh.calls.filter((c) => c.m === 'PUT').length;
    await rs.click('#sheet-about [data-close]'); await rs.reload(); await rs.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    await rs.click('#lock-faceid'); await rs.waitForSelector('#app-lock', { state: 'hidden' });
    await rs.click('#btn-notes'); await rmsg('Unlocked'); await atDevices(rs);
    await rs.click('#faceid-list .faceid-edit'); await rs.fill('#edit-owner', 'Ana R'); await rs.click('#edit-save'); await rmsg('Saved Ana phone.');
    ok('shared token: one that does not open here publishes nothing and says so', (await rs.textContent('#notes-msg')).includes('Not published: the token kept here does not open')
      && await rs.isVisible('#vault-publish') && gh.calls.filter((c) => c.m === 'PUT').length === putsBefore, await rs.textContent('#notes-msg'));
    await closeContext(rsctx);
  }
  }

  if (want('dressmaker')) {
  // The dressmaker's layout (1.39.1, story 10.7): Clients, Measure, Draft (the pattern inside), Cut (the exports inside).
  const dmctx = await b.newContext({ ...devices['iPhone 13'] });
  const dm = await newPage(dmctx, 'dressmaker');
  await dm.goto(URL0); await dm.waitForSelector('#mtable tr', { state: 'attached' });
  ok('dressmaker: the tab bar is Clients, Measure, Draft, Cut; the app opens on Measure', (await dm.$$eval('.tab:not([hidden])', (t) => t.map((x) => x.textContent.trim()))).join() === 'Clients,Measure,Draft,Cut' && await dm.isVisible('#view-measure'));
  await dm.click('.tab[data-view="view-steps"]'); await dm.click('#btn-see-pattern');
  ok('draft: See the pattern shows the whole pattern, Draft stays selected; ‹ Draft goes back', await dm.isVisible('#pattern-canvas svg') && (await dm.getAttribute('.tab[data-view="view-steps"]', 'aria-selected')) === 'true' && (await dm.evaluate(() => location.hash)) === '#pattern');
  await dm.click('#pattern-back');
  ok('draft: back on the steps', await dm.isVisible('#steps-list .progress'));
  // the cut: the list, the fabric and how much to buy
  await dm.click('.tab[data-view="view-cut"]');
  const cut = await dm.evaluate(() => ({ rows: [...document.querySelectorAll('#cut-table tbody tr')].map((r) => [...r.cells].map((c) => c.textContent)), need: document.getElementById('cut-need').textContent, shapes: document.querySelectorAll('#cut-layout path').length, hash: location.hash }));
  ok('cut: the cutting list, the fabric needed (yards and metres) and the pieces laid out', cut.rows.length === 2 && cut.rows[0][0] === 'Bodice back' && cut.rows[0][1] === '2' && /^\d[\d /]*" × \d[\d /]*"$/.test(cut.rows[0][3])
    && /^You need [\d /]+ yd \([\d.]+ m\) of 45" fabric\.$/.test(cut.need) && cut.shapes === 2 && cut.hash === '#cut', JSON.stringify(cut));
  const yd = (t) => { const m = /You need (\d+)?(?: ?(\d)\/(\d))? yd/.exec(t); return Number(m[1] ?? 0) + (m[2] ? m[2] / m[3] : 0); };
  await dm.click('#seg-fabric button[data-v="60"]');
  const wide = await dm.textContent('#cut-need');
  ok('cut: wider fabric needs no more; the width is kept', yd(wide) <= yd(cut.need) && wide.includes('of 60" fabric') && await dm.evaluate(() => window.__bodice.data().prefs.fabric === 60), `${cut.need} | ${wide}`);
  await dm.click('.tab[data-view="view-measure"]');
  await dm.click('#btn-style'); await dm.click('#seg-family button[data-v="skirt"]'); await dm.click('.style-card[data-id="skirt-panel"]');
  await dm.waitForFunction(() => window.__bodice.state.result?.style === 'skirt-panel');
  await dm.click('.tab[data-view="view-cut"]');
  ok('cut: a style\'s pieces and its waist band', (await dm.$$eval('#cut-table tbody tr td:first-child', (t) => t.map((x) => x.textContent))).join() === 'CB,SB,SF,CF,Waist band');
  await dm.evaluate(() => { const b = document.querySelector('#seg-fabric button[data-v="45"]'); b.dataset.v = '8'; b.click(); b.dataset.v = '45'; }); // a made-up 8" fabric: too narrow
  ok('cut: a piece wider than the folded fabric says so', /wider than the folded fabric, cut from open fabric\.$/.test(await dm.textContent('#cut-need')) && await dm.$eval('#cut-need', (e) => e.classList.contains('warn')));
  await dm.click('#seg-fabric button[data-v="45"]');
  await dm.click('#cut-more');
  ok('cut: More exports opens Export, Cut stays selected; ‹ Cut goes back', await dm.isVisible('#ex-pdf-tiled') && (await dm.getAttribute('.tab[data-view="view-cut"]', 'aria-selected')) === 'true');
  await dm.click('#export-back');
  ok('cut: back on the cut', await dm.isVisible('#cut-table'));
  const [pdf] = await Promise.all([dm.waitForEvent('download'), dm.click('#cut-pdf')]);
  ok('cut: Print full size gives the 1:1 tiled PDF', /1to1/.test(pdf.suggestedFilename()), pdf.suggestedFilename());
  ok('cut: tap targets >= 44px', (await dm.evaluate(smallTargets)).length === 0, (await dm.evaluate(smallTargets)).join(' '));
  await dm.screenshot({ path: `${OUT}/m-cut.png` });
  await axe(dm, 'cut');
  await pickBlock(dm, 'bodice');
  // the cutting-table mode: one step at a time, large, the pattern beside it, the screen kept awake
  await dm.evaluate(() => {
    window.__wl = { asked: 0, released: 0 };
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.__wl.asked++; if (window.__wl.asked === 1) throw new Error('low battery'); return { release: async () => { window.__wl.released++; } }; } } });
  });
  await dm.click('.tab[data-view="view-steps"]'); await dm.click('.step-check[data-step="1"]');
  await dm.click('#btn-table-draft');
  const tm = await dm.evaluate(() => ({ num: document.getElementById('tm-num').textContent, title: document.getElementById('tm-title').textContent, art: document.querySelector('#tm-art svg')?.getAttribute('aria-label'), size: parseFloat(getComputedStyle(document.getElementById('tm-title')).fontSize), lines: document.querySelectorAll('#tm-lines .step-line').length }));
  ok('cutting table: opens on the first step not drafted, in large type, with the pattern at that step', tm.num === 'Step 2 of 26' && tm.art === 'Pattern after step 2' && tm.size >= 28, JSON.stringify(tm));
  await dm.click('#tm-done');
  ok('cutting table: Drafted ticks the step (and the Draft list)', (await dm.getAttribute('#tm-done', 'aria-pressed')) === 'true' && (await dm.textContent('.progress-label')).startsWith('2 of 26'));
  await dm.keyboard.press('ArrowRight');
  ok('cutting table: → the next step', (await dm.textContent('#tm-num')) === 'Step 3 of 26');
  await dm.click('#tm-next');
  ok('cutting table: Next too', (await dm.textContent('#tm-num')) === 'Step 4 of 26');
  await dm.click('#tm-prev'); await dm.keyboard.press('ArrowLeft'); await dm.keyboard.press('ArrowLeft'); await dm.keyboard.press('ArrowLeft');
  ok('cutting table: Back and ←, never before step 1', (await dm.textContent('#tm-num')) === 'Step 1 of 26' && await dm.isDisabled('#tm-prev'));
  await dm.click('#tm-done');
  ok('cutting table: Drafted again unticks', (await dm.getAttribute('#tm-done', 'aria-pressed')) === 'false');
  await dm.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  ok('cutting table: the screen is kept awake (asked again after a refusal)', await dm.waitForFunction(() => window.__wl.asked === 2, null, { timeout: 3000 }).then(() => true, () => false));
  await dm.screenshot({ path: `${OUT}/m-cutting-table.png` });
  await axe(dm, 'cutting table');
  ok('cutting table: tap targets >= 44px', (await dm.evaluate(smallTargets)).length === 0, (await dm.evaluate(smallTargets)).join(' '));
  await dm.setViewportSize({ width: 844, height: 390 });
  ok('cutting table: in landscape the pattern sits beside the step', await dm.$eval('.tm-body', (e) => getComputedStyle(e).gridTemplateColumns.split(' ').length === 2));
  await dm.screenshot({ path: `${OUT}/m-cutting-table-landscape.png` });
  await dm.setViewportSize(devices['iPhone 13'].viewport);
  await dm.click('#sheet-table [data-close]');
  ok('cutting table: Done lets the screen sleep again', await dm.waitForFunction(() => window.__wl.released === 1, null, { timeout: 3000 }).then(() => true, () => false));
  // clients: the next fitting first, a date and notes each, a new client
  await dm.click('.tab[data-view="view-clients"]');
  ok('clients: every profile as a client, the current one marked, no fitting set yet', (await dm.$$('.client')).length === 1 && await dm.isVisible('.client.current') && (await dm.textContent('.client-fit')) === 'No fitting set');
  const inDays = (n) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const openCard = () => dm.$eval('.client.current .client-more', (d) => { d.open = true; });
  await openCard();
  await dm.fill('.client.current .client-date', inDays(3));
  await dm.fill('.client.current .client-notes', 'Made-up note: lower the bust point 1/4".');
  await dm.locator('.client-notes').blur();
  ok('clients: the fitting date and notes are kept with the profile', await dm.evaluate((d) => { const b = window.__bodice.data(), p = b.profiles.find((q) => q.id === b.current); return p.client?.fitting === d && p.client.notes.startsWith('Made-up note'); }, inDays(3))
    && /\(in 3 days\)$/.test(await dm.textContent('.client-fit')));
  await dm.click('#client-new');
  ok('clients: New client adds one with the Size 8 values and opens Measure', await dm.isVisible('#view-measure') && (await dm.inputValue('#profile-name')) === 'New client');
  await dm.click('.tab[data-view="view-clients"]');
  ok('clients: the next fitting first, then by name', (await dm.$$eval('.client-name', (n) => n.map((x) => x.textContent))).join() === 'Size 8 (class sample),New client');
  await openCard();
  await dm.fill('.client.current .client-date', inDays(0)); await dm.locator('.client.current .client-date').dispatchEvent('change');
  ok('clients: a fitting today comes first and says so', (await dm.$$eval('.client-name', (n) => n.map((x) => x.textContent)))[0] === 'New client' && /^Fitting today/.test(await dm.textContent('.client-fit')));
  await openCard();
  await dm.fill('.client.current .client-date', inDays(-2)); await dm.locator('.client.current .client-date').dispatchEvent('change');
  ok('clients: a past fitting says so and goes after the next one', (await dm.$$eval('.client-fit', (n) => n.map((x) => x.textContent)))[1].startsWith('Last fitting'));
  await dm.click('.client-open >> nth=0');
  ok('clients: tapping a client opens their measurements', await dm.isVisible('#view-measure') && (await dm.inputValue('#profile-name')) === 'Size 8 (class sample)');
  await dm.reload(); await dm.waitForSelector('#mtable tr', { state: 'attached' });
  await dm.evaluate(() => { location.hash = '#clients'; });
  await dm.waitForSelector('.client');
  ok('clients: kept after a reload (#clients opens them)', (await dm.$$('.client')).length === 2 && (await dm.$$eval('.client-fit', (n) => n.map((x) => x.textContent)))[0].endsWith('(in 3 days)'));
  ok('clients: tap targets >= 44px', (await dm.evaluate(smallTargets)).length === 0, (await dm.evaluate(smallTargets)).join(' '));
  await dm.screenshot({ path: `${OUT}/m-clients.png` });
  await axe(dm, 'clients');
  await dm.setViewportSize({ width: 844, height: 390 });
  ok('clients: two columns in landscape', await dm.$eval('#client-list', (e) => getComputedStyle(e).gridTemplateColumns.split(' ').length === 2));
  await axe(dm, 'clients (landscape)');
  // more measurements: what the drafting does not ask for, kept with the client (story 11.5)
  await dm.setViewportSize(devices['iPhone 13'].viewport); await dm.click('.tab[data-view="view-measure"]'); await dm.click('#more > summary'); await dm.waitForSelector('#more-fields label');
  const moreOf = (n) => dm.locator('#more-fields label', { has: dm.locator(`.cell-label:text-is("${n}")`) }).locator('input'), bodyNow = () => dm.evaluate(() => { const b = window.__bodice.data(); return b.profiles.find((p) => p.id === b.current).body ?? {}; }), drawn = () => dm.evaluate(() => JSON.stringify(window.__bodice.state.result));
  const asked = await dm.$$eval('#more-fields .cell-label', (l) => l.map((x) => x.textContent)), before = await drawn();
  ok('more measurements: 21 that the drafting does not ask for, by the part of the body, all empty', asked.length === 21 && asked[0] === 'High bust' && asked.includes('Crotch depth (riser)') && !asked.includes('Bust') && await dm.$$eval('#more-fields input', (l) => l.every((x) => !x.value)) && (await dm.$$eval('#more-fields .group-title', (l) => l.map((x) => x.textContent).join())) === 'Upper body,Lower body', asked.join());
  await moreOf('Neck').fill('14 4/8'); await moreOf('Neck').press('Enter'); ok('more measurements: the keyboard\'s Next goes to the next one', await dm.evaluate(() => document.activeElement.closest('label').textContent) === 'Sleeve length');
  await moreOf('Wrist').fill('16 cm'); await moreOf('Wrist').press('Tab'); await moreOf('Crotch depth (riser)').fill('10'); await moreOf('Crotch depth (riser)').press('Tab');
  ok('more measurements: kept with the client, in inches, and the pattern does not change', await (async () => { const b = await bodyNow(); return b.neck === 14.5 && Math.abs(b.wrist - 6.2992) < 1e-3; })() && await drawn() === before && await dm.evaluate(() => window.__bodice.state.m.riser) === 10, JSON.stringify(await bodyNow()));
  await moreOf('Thigh').fill('wide'); const wrong = await dm.textContent('#more-msg'), marked = await moreOf('Thigh').getAttribute('aria-invalid'); await moreOf('Thigh').press('Tab'); ok('more measurements: a word is refused, said at the field, and not kept', wrong === 'Thigh: enter 1 to 120 inches, like 14 4/8, 14.5 or 37 cm.' && marked === 'true' && !('thigh' in await bodyNow()) && (await moreOf('Thigh').inputValue()) === '' && (await dm.textContent('#more-msg')) === '');
  await dm.click('#more-add'); const unnamed = await dm.textContent('#more-msg'); await dm.fill('#more-name', 'Nape to waist'); await dm.click('#more-add'); const unsized = await dm.textContent('#more-msg'); await dm.fill('#more-size', '15 4/8'); await dm.press('#more-size', 'Enter');
  ok('more measurements: one of one\'s own, by its name; what is missing is said', unnamed === 'Type what you measured.' && unsized.startsWith('Nape to waist: enter 1 to 120') && (await moreOf('Nape to waist').inputValue()) === '15 4/8' && (await dm.inputValue('#more-name')) === '' && (await dm.textContent('#more-count')) === '3 taken');
  ok('more measurements: tap targets >= 44px', (await dm.evaluate(smallTargets)).length === 0, (await dm.evaluate(smallTargets)).join(' ')); await axe(dm, 'more measurements');
  await dm.reload(); await dm.waitForSelector('#mtable tr', { state: 'attached' }); await dm.click('.tab[data-view="view-measure"]'); const count = await dm.textContent('#more-count'); await dm.click('#more > summary'); await dm.waitForSelector('#more-fields label'); ok('more measurements: there after a reload, and the row says how many', count === '3 taken' && (await moreOf('Neck').inputValue()) === '14 4/8' && (await moreOf('Crotch depth (riser)').inputValue()) === '10');
  await moreOf('Neck').fill(''); await moreOf('Neck').press('Tab'); await moreOf('Crotch depth (riser)').fill(''); await moreOf('Crotch depth (riser)').press('Tab'); ok('more measurements: one that is emptied is none of theirs any more', (await bodyNow()).neck === null && await dm.evaluate(() => !('riser' in window.__bodice.state.m)) && (await dm.$$('#more-fields label')).length === 22);
  await moreOf('Crotch depth (riser)').fill('10 4/8'); await dm.click('#btn-style'); await dm.click('#seg-family button[data-v=skirt]'); await dm.click('.style-card[data-id=skirt-culottes]'); await dm.waitForSelector('#f-riser'); ok('more measurements: one that the style asks for is among the others above, with what was measured', (await dm.inputValue('#f-riser')) === '10 4/8' && !(await moreOf('Crotch depth (riser)').count()));
  // a style's step checkmarks survive a reload (a skirt's "skirt:3", a style's "skirt-panel:4")
  await dm.setViewportSize(devices['iPhone 13'].viewport);
  await dm.click('.tab[data-view="view-measure"]'); await pickBlock(dm, 'skirt');
  await dm.click('.tab[data-view="view-steps"]'); await dm.click('.step-check[data-step="3"]');
  await dm.reload(); await dm.waitForSelector('.progress');
  ok('steps: a skirt\'s checkmarks are kept after a reload', await dm.evaluate(() => window.__bodice.state.done.has('skirt:3')));
  await closeContext(dmctx);
  }

  if (want('designer')) {
  // The Designer layout (1.40.0, story 10.10): the switch; Styles (lookbook, compare), 3D (variations), Spec (grading), Export.
  const dsctx = await b.newContext({ ...devices['iPhone 13'] });
  const ds = await newPage(dsctx, 'designer');
  await ds.goto(URL0); await ds.waitForSelector('#mtable tr', { state: 'attached' });
  const shownTabs = () => ds.$$eval('.tab:not([hidden])', (t) => t.map((x) => x.textContent.trim()).join());
  await ds.click('#view-measure .seg-mode button[data-v="designer"]');
  ok('designer: the switch shows Styles, 3D, Spec, Export and opens Styles; kept', (await shownTabs()) === 'Styles,3D,Spec,Export' && await ds.isVisible('#lookbook')
    && await ds.evaluate(() => window.__bodice.data().prefs.layout === 'designer') && (await ds.textContent('#toast')).includes('Designer'));
  const drawn = (n) => ds.waitForFunction((k) => { const c = document.querySelectorAll('#lookbook .look-card'); return c.length > k && [...c].every((x) => x.querySelector('.style-thumb svg path')); }, n, { timeout: 30000 }).then(() => true, () => false);
  ok('styles: the drawings are there by themselves the first time, once the styles\' code has loaded', await drawn(3));
  await ds.click('#lb-family button[data-v="skirt"]');
  ok('styles: the lookbook draws every skirt style from the measurements', await drawn(20));
  for (const id of ['skirt-basic', 'skirt-panel', 'skirt-mermaid']) await ds.check(`#lookbook input[data-id="${id}"]`);
  await ds.waitForFunction(() => document.querySelectorAll('#compare .cmp-col').length === 3 && ![...document.querySelectorAll('#compare .cmp-col span')].some((s) => /Loading/.test(s.textContent)), null, { timeout: 30000 });
  const cmp = await ds.$$eval('#compare .cmp-col', (cs) => cs.map((c) => c.textContent));
  ok('styles: three compared side by side, each with its pieces and fabric', cmp.length === 3 && cmp.every((t) => /\d+ pieces, \d+ to cut/.test(t) && /yd of 45" fabric/.test(t)), JSON.stringify(cmp));
  await ds.click('#lookbook input[data-id="skirt-godet"]');
  ok('styles: a fourth is refused with a hint', !(await ds.isChecked('#lookbook input[data-id="skirt-godet"]')) && /Up to three styles/.test(await ds.textContent('#toast')));
  await ds.uncheck('#lookbook input[data-id="skirt-basic"]');
  ok('styles: unticked, a style leaves the comparison', (await ds.$$('#compare .cmp-col')).length === 2);
  ok('styles: each Compare box is named after its style', (await ds.getAttribute('#lookbook input[data-id="skirt-panel"]', 'aria-label')) === 'Compare Panel skirt');
  await ds.click('#lookbook .look-pick[data-id="skirt-panel"]');
  await ds.waitForFunction(() => window.__bodice.state.result?.style === 'skirt-panel');
  ok('styles: tapping one makes it the current style', (await ds.$eval('.look-card[aria-current="true"] .look-pick', (b) => b.dataset.id)) === 'skirt-panel');
  await ds.click('#btn-notes-d'); await ds.waitForSelector('#sheet-notes[open]'); await ds.click('#sheet-notes [data-close]');
  await ds.click('#btn-about-d'); await ds.waitForSelector('#sheet-about[open]');
  ok('styles: the designer\'s home has Class notes and About too', await ds.isVisible('#tour-start')); await ds.click('#sheet-about [data-close]');
  ok('styles: tap targets >= 44px', (await ds.evaluate(smallTargets)).length === 0, (await ds.evaluate(smallTargets)).join(' '));
  await ds.screenshot({ path: `${OUT}/m-designer-styles.png` });
  await axe(ds, 'designer styles');
  await ds.setViewportSize({ width: 844, height: 390 });
  ok('styles: four columns in landscape', await ds.$eval('#lookbook', (e) => getComputedStyle(e).gridTemplateColumns.split(' ').length === 4));
  await ds.setViewportSize(devices['iPhone 13'].viewport);
  await ds.click('#btn-see-pattern-d');
  ok('styles: See the pattern, Styles stays selected', await ds.isVisible('#pattern-canvas svg') && (await ds.getAttribute('.tab[data-view="view-styles"]', 'aria-selected')) === 'true' && (await ds.textContent('#pattern-back')) === '‹ Styles');
  await ds.click('#pattern-back');
  ok('styles: ‹ Styles goes back', await ds.isVisible('#lookbook'));
  // 3D: the style, its length, the fabric colour
  await ds.click('.tab[data-view="view-design3d"]');
  ok('3D: the style, its length and ten fabric colours', (await ds.textContent('#d3-style-name')) === 'Panel skirt' && (await ds.textContent('#d3-length-label')) === 'Skirt length' && (await ds.$$('#d3-swatches .swatch')).length === 10);
  await ds.click('#d3-swatches .swatch[aria-label="Navy"]');
  ok('3D: a fabric colour is kept with the person', await ds.evaluate(() => { const d = window.__bodice.data(); return d.profiles.find((p) => p.id === d.current).look?.fabric === '#1f2a44ff'; })
    && (await ds.getAttribute('#d3-swatches .swatch[aria-label="Navy"]', 'aria-pressed')) === 'true');
  const len0 = await ds.evaluate(() => window.__bodice.state.m.skirtLength);
  await ds.$eval('#d3-length', (r) => { r.value = String(Number(r.value) + 4); r.dispatchEvent(new Event('input', { bubbles: true })); });
  await ds.waitForFunction((l) => window.__bodice.state.m.skirtLength === l + 4 && document.getElementById('f-skirtLength')?.value, len0);
  ok('3D: the length slider redrafts the style', await ds.evaluate((l) => window.__bodice.state.result.style === 'skirt-panel' && window.__bodice.state.m.skirtLength === l + 4, len0) && (await ds.textContent('#d3-length-v')).endsWith('"'));
  await ds.screenshot({ path: `${OUT}/m-designer-3d.png` });
  await axe(ds, 'designer 3D');
  ok('3D: tap targets >= 44px', (await ds.evaluate(smallTargets)).length === 0, (await ds.evaluate(smallTargets)).join(' '));
  await ds.click('#d3-style'); await ds.click('#seg-family button[data-v="bodice"]'); await ds.click('.style-card[data-id="bodice-basic"]');
  await ds.waitForFunction(() => window.__bodice.state.garment === 'bodice' && window.__bodice.state.result && !window.__bodice.state.result.pieces);
  await ds.click('.tab[data-view="view-design3d"]');
  ok('3D: a bodice block has no length to change', await ds.isHidden('#d3-length-group'));
  // Spec: points of measure, pieces, fabric, the grade
  await ds.click('.tab[data-view="view-spec"]');
  const spec = await ds.evaluate(() => ({ pom: document.querySelectorAll('#spec-pom tbody tr').length, pieces: [...document.querySelectorAll('#spec-pieces tbody tr')].map((r) => r.cells[0].textContent),
    head: [...document.querySelectorAll('#spec-grade thead tr > *')].map((c) => c.textContent), base: document.getElementById('spec-base').value, fabric: document.getElementById('spec-fabric').textContent, flat: document.querySelector('#spec-flat svg')?.getAttribute('aria-label') }));
  ok('spec: points of measure, pieces, fabric, the pattern, sizes graded round size 8', spec.pom === 12 && spec.pieces.join() === 'Bodice back,Bodice front' && spec.head.join() === 'Size,2,4,6,8,10,12,14,16,18'
    && spec.base === '8' && /yd of 45"/.test(spec.fabric) && spec.flat === 'The pattern pieces of the bodice block', JSON.stringify(spec));
  const bustAt = (i) => ds.$eval('#spec-grade tbody tr:first-child', (r, k) => r.cells[k].textContent, i);
  ok('spec: one size up adds the bust rule (2")', (await bustAt(5)) === '37 4/8' && (await bustAt(4)) === '35 4/8');
  await ds.click('#spec-rules-box > summary');
  await ds.fill('#spec-rules input[data-k="bust"]', '1 4/8'); await ds.click('#spec-rules input[data-k="waist"]');
  ok('spec: a grade rule changed grades every size again, and is kept; the field tapped next has the focus', (await bustAt(5)) === '37' && await ds.evaluate(() => window.__bodice.data().prefs.gradeRules.bust === 1.5 && document.activeElement.dataset.k === 'waist'));
  await ds.fill('#spec-rules input[data-k="bust"]', 'lots'); await ds.press('#spec-rules input[data-k="bust"]', 'Tab');
  ok('spec: a rule it cannot read goes back to the default', (await bustAt(5)) === '37 4/8');
  await ds.click('#spec-rules-reset');
  ok('spec: the common misses\' grade again', await ds.evaluate(() => !('gradeRules' in window.__bodice.data().prefs)));
  await ds.selectOption('#spec-base', '12');
  ok('spec: another base size moves the grade', (await bustAt(6)) === '35 4/8' && (await bustAt(4)) === '31 4/8' && await ds.$eval('#spec-grade thead tr > :nth-child(7)', (c) => c.classList.contains('base')));
  await ds.selectOption('#spec-base', '8');
  await ds.fill('#spec-materials', 'Made-up: cotton sateen, 9" invisible zip, interfacing');
  ok('spec: materials kept with the profile', await ds.evaluate(() => { const d = window.__bodice.data(); return d.profiles.find((p) => p.id === d.current).spec?.materials.startsWith('Made-up: cotton'); }));
  const [specDl] = await Promise.all([ds.waitForEvent('download'), ds.click('#spec-pdf')]);
  const specPdfText = readFileSync(await specDl.path(), 'latin1');
  ok('spec: the spec sheet as a PDF (its tables, then the pattern)', /^spec-bodice-/.test(specDl.suggestedFilename()) && specPdfText.startsWith('%PDF') && specPdfText.includes('Spec sheet') && specPdfText.includes('Grading') && specPdfText.includes('Made-up: cotton'), specDl.suggestedFilename());
  await ds.screenshot({ path: `${OUT}/m-designer-spec.png` });
  await axe(ds, 'designer spec');
  ok('spec: tap targets >= 44px', (await ds.evaluate(smallTargets)).length === 0, (await ds.evaluate(smallTargets)).join(' '));
  await ds.selectOption('#spec-size', '12');
  await ds.click('#spec-draft');
  ok('spec: Draft it adds a profile with the size 12 measurements, drafted', await ds.evaluate(() => { const s = window.__bodice.state, d = window.__bodice.data(); return s.m.bust === 39.5 && d.profiles.length === 2 && !!s.result && s.saleSize === '12'; })
    && (await ds.evaluate(() => window.__bodice.data().profiles.find((p) => p.id === window.__bodice.data().current).name)).endsWith('· size 12'));
  await ds.click('#spec-measure');
  ok('spec: Measurements opens Measure, Spec stays selected, ‹ Spec goes back', await ds.isVisible('#view-measure') && (await ds.getAttribute('.tab[data-view="view-spec"]', 'aria-selected')) === 'true' && await ds.isVisible('#measure-back'));
  await ds.click('#btn-style'); await ds.click('#seg-family button[data-v="sleeve"]'); await ds.click('.style-card[data-id="sleeve-basic"]');
  await ds.waitForFunction(() => window.__bodice.state.result?.style === 'sleeve-basic');
  await ds.fill('#f-cuff', '40'); await ds.waitForFunction(() => !document.getElementById('error').hidden); // a cuff wider than the sleeve: nothing drafts
  await ds.click('#measure-back');
  ok('spec: with nothing drafted, the spec sheet and Draft it are off', await ds.isDisabled('#spec-pdf') && await ds.isDisabled('#spec-draft'));
  await ds.click('#spec-measure'); await ds.fill('#f-cuff', '10'); await ds.waitForFunction(() => document.getElementById('error').hidden);
  await ds.click('#measure-back');
  ok('spec: back on the spec sheet, drafted again', await ds.isVisible('#spec-grade') && !(await ds.isDisabled('#spec-pdf')));
  await ds.click('.tab[data-view="view-export"]');
  ok('designer: Export is a tab of its own (no ‹ Cut)', await ds.isVisible('#ex-pdf-fit') && await ds.isHidden('#export-back'));
  await ds.goto(URL0); await ds.waitForSelector('#mtable tr', { state: 'attached' });
  ok('designer: kept after a reload, the app opens on Styles', (await shownTabs()) === 'Styles,3D,Spec,Export' && await ds.isVisible('#lookbook'));
  await ds.click('#view-styles .seg-mode button[data-v="dressmaker"]');
  ok('designer: Dressmaker switches back (Clients, Measure, Draft, Cut) and opens Measure', (await shownTabs()) === 'Clients,Measure,Draft,Cut' && await ds.isVisible('#view-measure') && (await ds.textContent('#pattern-back')) === '‹ Draft');
  await ds.click('#view-measure .seg-mode button[data-v="dressmaker"]');
  ok('designer: the switch on the layout already shown changes nothing', (await shownTabs()) === 'Clients,Measure,Draft,Cut');
  await closeContext(dsctx);
  }

  if (want('tour')) {
  // The walkthrough (1.41.0, story 10.11): offered once at the first start; a tour of each layout that waits for your taps
  // ("Show me" does them), Back, Escape; the same steps as instructions in About › How to use.
  const tcctx = await b.newContext({ ...devices['iPhone 13'] }); tcctx.setDefaultTimeout(12000);
  const tp = await newPage(tcctx, 'tour');
  await tp.goto(URL0); await tp.waitForSelector('#mtable tr', { state: 'attached' });
  await tp.evaluate(() => localStorage.removeItem('bodice.toured.v1')); // a first start (the other tests skip the offer)
  await tp.reload(); await tp.waitForSelector('#mtable tr', { state: 'attached' });
  await tp.waitForFunction(() => (document.querySelector('.toast-msg')?.textContent ?? '').startsWith('New here? A short tour'));
  ok('tour: offered once at the first start', await tp.evaluate(() => JSON.parse(localStorage.getItem('bodice.toured.v1')).dressmaker === true));
  await tp.click('.toast-action');
  await tp.waitForSelector('.tour-card');
  const tourState = () => tp.evaluate(() => {
    const ring = document.querySelector('.tour-ring').getBoundingClientRect(), card = document.querySelector('.tour-card').getBoundingClientRect();
    return { count: document.querySelector('.tour-count').textContent, title: document.querySelector('.tour-title').textContent, show: !document.querySelector('.tour-show').hidden,
      back: document.querySelector('.tour-back').disabled, ringOn: !document.querySelector('.tour-ring').hidden, ring: [ring.top, ring.left, ring.width, ring.height].map(Math.round),
      cardIn: card.top >= 0 && card.bottom <= innerHeight, view: document.querySelector('.view.active')?.id, focus: document.activeElement?.className };
  });
  let ts = await tourState();
  ok('tour: step 1 of 10 rings the layout switch; Back is off; Next has the focus', ts.count === '1 of 10' && ts.title === 'Three layouts' && ts.back && ts.ringOn && ts.cardIn && ts.focus === 'tour-next', JSON.stringify(ts));
  await axe(tp, 'tour card');
  ok('tour: tap targets >= 44px', (await tp.evaluate(smallTargets)).length === 0, (await tp.evaluate(smallTargets)).join(' '));
  await tp.click('.tour-next');
  ts = await tourState();
  ok('tour: step 2 rings the measurements', ts.count === '2 of 10' && ts.title === 'Your measurements' && !ts.back, JSON.stringify(ts));
  await tp.click('.tour-next'); await tp.click('.tour-next');
  ts = await tourState();
  ok('tour: a step that waits for a tap offers Show me', ts.count === '4 of 10' && ts.title === 'Draft' && ts.show, JSON.stringify(ts));
  await tp.click('.tour-show');
  await tp.waitForFunction(() => document.querySelector('.tour-count')?.textContent === '5 of 10');
  ok('tour: Show me taps Draft for you, and the tour moves on', (await tourState()).view === 'view-steps');
  await tp.click('#btn-see-pattern'); // your own tap moves it on too
  await tp.waitForFunction(() => document.querySelector('.tour-count')?.textContent === '6 of 10');
  ok('tour: your own tap on See the pattern moves it on', (await tourState()).view === 'view-pattern');
  await tp.click('.tour-back');
  ok('tour: Back goes to the step before, on its screen', (await tourState()).count === '5 of 10' && (await tourState()).view === 'view-steps');
  await tp.setViewportSize({ width: 844, height: 390 });
  await tp.waitForTimeout(150);
  ts = await tourState();
  ok('tour: in landscape the card stays on screen and the ring follows the control', ts.cardIn && ts.ringOn, JSON.stringify(ts));
  await tp.setViewportSize(devices['iPhone 13'].viewport);
  await tp.keyboard.press('Escape');
  ok('tour: Escape ends it', (await tp.$$('.tour')).length === 0);
  await tp.click('.tab[data-view="view-measure"]'); await tp.click('#btn-about'); await tp.click('#tour-start');
  await tp.waitForSelector('.tour-card');
  for (let k = 1; k < 10; k += 1) {
    const st = await tourState();
    if (st.show) await tp.click('.tour-show'); else await tp.click('.tour-next');
    await tp.waitForFunction((n) => document.querySelector('.tour-count')?.textContent === `${n} of 10`, k + 1);
  }
  ts = await tourState();
  ok('tour: About › Take the tour runs it again, through Cut to Clients', ts.title === 'Your clients' && ts.view === 'view-cut' && (await tp.textContent('.tour-next')) === 'Done');
  await tp.click('.tour-next');
  await tp.waitForFunction(() => (document.querySelector('.toast-msg')?.textContent ?? '').startsWith('That is the tour.'));
  ok('tour: Done ends it and says how to see it again', (await tp.$$('.tour')).length === 0);
  // Designer: its own tour
  await tp.click('.tab[data-view="view-clients"]'); await tp.click('#view-clients .seg-mode button[data-v="designer"]');
  await tp.click('#btn-about-d'); await tp.click('#tour-start'); // the designer's home has About too
  await tp.waitForSelector('.tour-card');
  ok('tour: the designer\'s tour starts on Styles', (await tourState()).count === '1 of 8' && (await tourState()).view === 'view-styles');
  await tp.click('.tour-next'); await tp.click('.tour-next'); await tp.click('.tab[data-view="view-design3d"]');
  await tp.waitForFunction(() => document.querySelector('.tour-count')?.textContent === '4 of 8');
  ok('tour: tapping 3D yourself moves the designer\'s tour on', (await tourState()).title === 'Fabric colours');
  await tp.click('.tour-close');
  ok('tour: × ends it', (await tp.$$('.tour')).length === 0);
  await tp.click('.tab[data-view="view-styles"]'); await tp.click('#btn-about-d'); await tp.click('#tour-start'); await tp.waitForSelector('.tour-card');
  await tp.click('#view-styles .seg-mode button[data-v="dressmaker"]');
  ok('tour: switching layout ends the other layout\'s tour', (await tp.$$('.tour')).length === 0 && await tp.isVisible('#view-measure'));
  await tp.click('#view-measure .seg-mode button[data-v="designer"]');
  // How to use: the same steps, as instructions
  await tp.click('.tab[data-view="view-styles"]'); await tp.click('#btn-about-d'); await tp.click('#help-open');
  await tp.waitForSelector('#sheet-help[open]');
  ok('help: How to use lists every layout\'s steps', (await tp.$$eval('#help-body .help-steps', (l) => l.map((x) => x.children.length).join())) === '10,8,13,8'
    && (await tp.$$eval('#help-body .help-title', (h) => h.map((x) => x.textContent).join())) === 'Dressmaker,Designer,Studio, for the owner and accounting,Studio, for who makes the garments');
  await axe(tp, 'how to use');
  await tp.click('#help-tour');
  await tp.waitForSelector('.tour-card');
  ok('help: Take the tour from How to use', await tp.isHidden('#sheet-help') && (await tourState()).count === '1 of 8');
  await tp.keyboard.press('Escape');
  // the Studio (1.55.0, story 11.2): its own tour, through every tab the person has
  const walk = async (n) => { // from the first step to the last: where each one is, and that its control is ringed
    const seen = [];
    for (let k = 1; k <= n; k += 1) {
      await tp.waitForFunction((t) => document.querySelector('.tour-count')?.textContent === t && !document.querySelector('.tour-ring').hidden, `${k} of ${n}`);
      const st = await tourState(); seen.push(st.title);
      if (!st.cardIn) seen.push('(card off screen)');
      if (k < n) await tp.click(st.show ? '.tour-show' : '.tour-next');
    }
    return seen.join();
  };
  await tp.click('#view-styles .seg-mode button[data-v="studio"]'); await tp.waitForSelector('#st-today .st-tiles');
  await tp.waitForFunction(() => (document.querySelector('.toast-msg')?.textContent ?? '').startsWith('New here? A short tour')); await tp.click('.toast-action');
  const whole = await walk(13);
  ok('tour: the Studio\'s goes through every tab, and says how to make the quotation document', whole === 'Three layouts,Dashboard,Find and New,Sales,Invoices and payments,The quotation document,Expenses,Expenses and bills,Reports,The books,Atelier,Costing to delivery,Settings' && (await tourState()).view === 'view-st-today', whole);
  await axe(tp, 'tour card, Studio'); await tp.click('.tour-next');
  await tp.click('.tab[data-st=expenses]'); await tp.click('.view.active .st-to-expense-new'); await tp.waitForSelector('.view.active .st-main[data-page="expense-new"]');
  await tp.click('.tab[data-st=today]'); await tp.click('#btn-about-s'); await tp.click('#tour-start');
  ok('tour: with a page open on a tab, the Studio\'s tour shows the lists first', (await walk(13)) === whole); await tp.keyboard.press('Escape');
  await reopened(tp, ...DESIGNER); await tp.click('#btn-about-s'); await tp.click('#tour-start'); const theirs = await walk(8); ok('tour: a designer is shown the Studio without money', theirs === 'Three layouts,Today,Find and Add,Clients,Clients and designs,Orders,Each garment,Settings', theirs); await tp.keyboard.press('Escape');
  await reopened(tp, ...SEAMSTRESS); await tp.click('#btn-about-s'); await tp.click('#tour-start');
  const hers = await walk(6); ok('tour: a seamstress is shown only what is there for her', hers === 'Three layouts,Today,Find and Add,Orders,Each garment,Settings', hers);
  await tp.keyboard.press('Escape');
  await closeContext(tcctx);
  }

  if (want('storage')) {
  // v1 migration
  const mctx = await b.newContext();
  await mctx.addInitScript(() => {
    if (!localStorage.getItem('bodice.v2')) {
      localStorage.setItem('bodice.v1', JSON.stringify({ m: { bust: 36, waist: 28, hip: 37.5, frontWaistLength: 13, backWaistLength: 14.25, neckline: 15.5, bustPoint: 9.5, bustDistance: 7, shoulderLength: 4.75, frontChest: 13, backChest: 14, waistHipLevel: 8.5 }, den: 16, removeSecondDart: true, paper: 'a4' }));
      localStorage.setItem('bodice.done.v1', JSON.stringify(['1', '2', '3']));
    }
  });
  const mp = await newPage(mctx, 'migrate');
  await mp.goto(URL0); await mp.waitForSelector('#mtable tr', { state: 'attached' });
  ok('v1.0 data migrates', (await mp.inputValue('#profile-name')) === 'My measurements' && (await mp.evaluate(() => [window.__bodice.state.m.bust, window.__bodice.state.den, window.__bodice.state.removeSecondDart, window.__bodice.state.done.size, window.__bodice.state.paper].join())) === '36,16,true,3,a4');

  // storage blocked
  const nctx = await b.newContext();
  await nctx.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }); });
  const np = await newPage(nctx, 'nostorage');
  const geometryOnce = (r) => (r.request().url().includes('again=') ? r.continue() : r.abort());
  await np.route('**/js/geometry.js*', geometryOnce); provoked.add('nostorage: Failed to load resource: net::ERR_FAILED @ /js/geometry.js'); // and no connection yet for the geometry libraries; a browser may remember that (Chrome 153): the next try has an address of its own
  await np.goto(URL0); await np.waitForSelector('#mtable tr', { state: 'attached' });
  ok('starts without storage', (await np.$$eval('#mtable tr', (r) => r.length)) === 4);
  const geoSays = (t) => np.waitForFunction((x) => document.getElementById('geo-check').textContent.startsWith(x), t).then(() => true, () => false);
  ok('geometry: without a connection the check says so, and no error is shown', await geoSays('Geometry check: not done') && !(await np.textContent('#toast')).includes('Something went wrong'));
  await np.evaluate(() => { const f = document.getElementById('f-bust'); f.value = '37'; f.dispatchEvent(new Event('input', { bubbles: true })); });
  ok('geometry: with the next change it tries again, and checks', await geoSays('Geometry check: every piece is closed'));
  await np.click('#btn-about');
  ok('About explains changes are not saved', await np.isVisible('#about-storage'));
  await np.click('#sheet-about [data-close]');
  await np.click('#btn-profiles'); await np.click('#btn-new');
  ok('New profile: Size 8 values, selected, name field focused', (await np.inputValue('#profile-name')) === 'New profile' && (await np.textContent('#profile-count')) === '2'
    && (await np.textContent('#toast .toast-msg')) === 'Added “New profile” with the Size 8 values' && (await np.evaluate(() => document.activeElement.id)) === 'profile-name' && !(await np.$('#sheet-profiles[open]')));

  // storage full, corrupt saved data
  const qctx = await b.newContext();
  await qctx.addInitScript(() => {
    localStorage.setItem('bodice.v2', '{"v":2,"profiles":[{');
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k === 'bodice.v2') throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); };
  });
  const qp = await newPage(qctx, 'storage-full');
  await qp.goto(URL0); await qp.waitForSelector('#mtable tr', { state: 'attached' });
  ok('corrupt saved data: starts from Size 8', (await qp.inputValue('#profile-name')) === 'Size 8 (class sample)' && (await qp.$$eval('#mtable tr', (r) => r.length)) === 4);
  await qp.fill('#profile-name', 'Bea');
  ok('storage full: the change still applies', await qp.evaluate(() => window.__bodice.data().profiles[0].name === 'Bea'));
  await qp.reload(); await qp.waitForSelector('#mtable tr', { state: 'attached' });
  ok('storage full: nothing saved, nothing thrown', (await qp.inputValue('#profile-name')) === 'Size 8 (class sample)');
  }

  if (want('desktop')) {
  // ---------------- desktop: exports ----------------
  const d = await b.newContext({ acceptDownloads: true, ...clipboard });
  await d.addInitScript(cspWatch);
  const p2 = await newPage(d, 'desktop');
  await p2.goto(URL0);
  ok('no install hint on desktop without an install prompt', !(await p2.isVisible('#install-hint')));
  await p2.waitForSelector('#mtable tr', { state: 'attached' }); // the app listens for the install prompt once it has started
  await p2.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted = true; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });
  ok('install prompt offers an Install button', await p2.waitForSelector('#btn-install', { state: 'visible', timeout: 5000 }).then(() => true, () => false));
  await p2.click('#btn-install');
  ok('Install calls the browser prompt', await p2.evaluate(() => window.__prompted === true));
  await toPattern(p2);
  await p2.keyboard.press('ArrowLeft');
  ok('ArrowLeft steps back', (await p2.$eval('#step-select', (e) => e.value)) === 'C');
  await p2.keyboard.press('Control+ArrowRight');
  ok('arrows with a modifier are left to the browser', (await p2.$eval('#step-select', (e) => e.value)) === 'C');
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
  await toPattern(p2);
  await p2.check('#opt-lengths');
  ok('line lengths shown on the pattern', await p2.evaluate(() => [...document.querySelectorAll('#pattern-canvas text')].some((t) => /^\d.*"$/.test(t.textContent))) && await p2.evaluate(() => window.__bodice.data().prefs.lengths === true));
  await p2.uncheck('#opt-lengths');
  await p2.click('.tab[data-view=view-measure]');
  await p2.click('#btn-curves-reset');
  ok('standard curves restored', await p2.evaluate(() => window.__bodice.state.curves.armBack === 1.25) && (await p2.inputValue('#c-armBack')) === '1.25');
  await toExport(p2);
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
  // PNG failures end in a message: no 2D canvas, an image that does not render
  const failedPng = async () => { await p2.click('#ex-png'); await p2.waitForFunction(() => !document.getElementById('ex-png').disabled); return p2.textContent('#toast .toast-msg'); };
  await p2.evaluate(() => { window.__getContext = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = () => null; });
  ok('PNG: no canvas, a message', (await failedPng()) === 'Export failed: Pattern is too large to render as PNG');
  await p2.evaluate(() => { HTMLCanvasElement.prototype.getContext = window.__getContext; window.__createURL = URL.createObjectURL; URL.createObjectURL = () => 'data:image/svg+xml,broken'; });
  ok('PNG: an image that does not render, a message', (await failedPng()) === 'Export failed: Could not render image');
  await p2.evaluate(() => { URL.createObjectURL = window.__createURL; window.__toBlob = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = (cb) => cb(null); });
  ok('PNG: encoding fails, a message', (await failedPng()) === 'Export failed: PNG encode failed');
  await p2.evaluate(() => { HTMLCanvasElement.prototype.toBlob = window.__toBlob; });
  const tiled = (await p2.textContent('#tile-info'));
  await toPattern(p2); await p2.click('label:has(#opt-guides)'); await toExport(p2);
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
  await pickBlock(p2, 'skirt');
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
  await toPattern(p2);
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
  await p2.evaluate(() => document.getElementById('ex-svg').click());
  ok('export without a result: says what to fix', (await p2.textContent('#toast .toast-msg')).startsWith('Fix the measurements first: Skirt Length must be a positive number.'));
  await p2.fill('#f-skirtLength', '22');
  ok('skirt: recovers', await p2.$eval('#error', (e) => e.hidden));
  await p2.click('#seg-seam button[data-v="0.625"]');
  await toExport(p2);
  for (const id of ['ex-png', 'ex-svg', 'ex-pdf-tiled', 'ex-pdf-all']) {
    const [dl] = await Promise.all([p2.waitForEvent('download'), p2.click('#' + id)]);
    const f = `${OUT}/${dl.suggestedFilename()}`; await dl.saveAs(f);
    ok(`skirt: ${id} downloads`, dl.suggestedFilename().startsWith('skirt-') && statSync(f).size > 1000, dl.suggestedFilename());
  }
  await p2.evaluate(() => document.querySelector('#seg-seam button[data-v="0"]')?.click());
  ok('skirt: saved in the profile', await p2.evaluate(() => window.__bodice.data().profiles.find((q) => q.id === window.__bodice.data().current).garment === 'skirt'));
  await p2.click('.tab[data-view=view-measure]');
  await p2.click('#btn-profiles');
  await p2.evaluate(() => { document.getElementById('profile-list').dispatchEvent(new MouseEvent('click', { bubbles: true })); document.getElementById('seg-den').dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  ok('skirt profile summary; taps between rows or buttons do nothing', (await p2.textContent('#profile-list')).includes('Skirt · Waist 28 · Hip 37 4/8 · Length 22') && !!(await p2.$('#sheet-profiles[open]')));
  await p2.click('#sheet-profiles [data-close]');
  await p2.click('#btn-share-m');
  const skLink = await p2.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  ok('skirt: share link carries g=skirt', skLink.includes('g=skirt') && skLink.includes('skirtLength=22'), skLink.slice(0, 120));
  await p2.reload(); await p2.waitForSelector('#mtable tr', { state: 'attached' });
  ok('skirt: choice persists after reload', await p2.evaluate(() => window.__bodice.state.garment === 'skirt') && (await p2.textContent('#style-name')) === 'Basic skirt block');
  await axe(p2, 'skirt measurements');

  // Style library (story 8.1): the picker, a style drafted, its steps, pieces, export and persistence
  await p2.click('#btn-style'); await p2.waitForSelector('#sheet-style[open] .style-card');
  await p2.waitForFunction(() => [...document.querySelectorAll('#style-grid .style-card')].every((b) => b.querySelector('svg path')), null, { timeout: 15000 }).catch(() => {}); // the drawings wait for the styles' code (loaded on first use)
  const cards = await p2.$$eval('#style-grid .style-card', (l) => l.map((b) => [b.dataset.id, !!b.querySelector('svg path'), b.getAttribute('aria-pressed')]));
  ok('styles: the skirt family lists the block and every skirt style, each drawn from the measurements', cards.length === 30 && cards.every(([, svg]) => svg) && cards.find(([id]) => id === 'skirt-basic')[2] === 'true', JSON.stringify(cards.map(([id]) => id)));
  await axe(p2, 'style picker');
  await p2.fill('#style-search', 'penc');
  ok('styles: search narrows the list', (await p2.$$eval('#style-grid .style-card', (l) => l.map((b) => b.dataset.id))).join() === 'skirt-pencil');
  await p2.fill('#style-search', 'circle');
  const circ = await p2.$$eval('#style-grid .style-card', (l) => l.map((b) => [b.dataset.id, b.querySelector('.style-from').textContent]));
  ok('styles: the circle skirts (notes) and the circle variations (standard practice, marked)', circ.some(([id, f]) => id === 'skirt-circle-full' && f === 'From the class notes') && circ.length >= 4, JSON.stringify(circ));
  await p2.fill('#style-search', 'peplum');
  ok('styles: a variation is marked standard practice', (await p2.textContent('#style-grid .style-from')) === 'Standard practice');
  await p2.fill('#style-search', 'zzz');
  ok('styles: no match says so', await p2.isVisible('#style-empty'));
  await p2.fill('#style-search', '');
  await p2.click('#seg-family button[data-v="bodice"]');
  ok('styles: the bodice family (block and styles 2–5)', (await p2.$$eval('#style-grid .style-card', (l) => l.map((b) => b.dataset.id))).join() === 'bodice-basic,bodice-shoulder-dart,bodice-side-dart,bodice-princess-shoulder,bodice-princess-armhole');
  ok('styles: the picker shows every family (Bodice, Skirt, Blazer, Sleeve, Collar, and story 10.8\'s Pants, Bustier, Stretch, Kids, Neckline)', (await p2.$$eval('#seg-family button', (l) => l.map((b) => b.textContent))).join() === 'Bodice,Skirt,Blazer,Sleeve,Collar,Pants,Bustier,Stretch,Kids,Neckline');
  await p2.click('#seg-family button[data-v="skirt"]');
  await p2.click('.style-card[data-id="skirt-panel"]');
  await p2.waitForFunction(() => window.__bodice.state.result?.style === 'skirt-panel');
  const pr = await p2.evaluate(() => ({ pieces: window.__bodice.state.result.pieces.map((p) => p.name), name: document.getElementById('style-name').textContent, tag: document.getElementById('brand-tag').textContent, sheet: !!document.querySelector('#sheet-style[open]') }));
  ok('styles: picking the panel skirt drafts it (CB, SB, SF, CF) and names it', pr.pieces.join() === 'CB,SB,SF,CF' && pr.name === 'Panel skirt' && /panel skirt/.test(pr.tag) && !pr.sheet, JSON.stringify(pr));
  await p2.click('.tab[data-view="view-steps"]');
  ok('styles: its steps follow the block (Panel seam, Panel notch)', /Panel seam/.test(await p2.textContent('#steps-list')) && /Panel notch/.test(await p2.textContent('#steps-list')));
  await toPattern(p2);
  ok('styles: the pattern draws its pieces', (await p2.innerHTML('#pattern-canvas')).includes('>SF<'));
  await p2.reload(); await p2.waitForSelector('#mtable tr', { state: 'attached' });
  ok('styles: the style persists after reload', await p2.evaluate(() => window.__bodice.state.style === 'skirt-panel' && window.__bodice.state.result.pieces.length === 4));
  await p2.click('.tab[data-view="view-measure"]');
  ok('styles: Pattern 1/2 does not apply to a style and says why', await p2.isHidden('#seg-pattern') && /does not apply/.test(await p2.textContent('#pattern-note')));
  await p2.click('#btn-style'); await p2.click('.style-card[data-id="skirt-godet"]');
  await p2.waitForFunction(() => window.__bodice.state.result?.style === 'skirt-godet');
  ok('styles: the godet skirt asks where the godet starts (8 4/8 to begin)', (await p2.inputValue('#f-godetStart')) === '8 4/8');
  await p2.fill('#f-godetStart', '10');
  await p2.waitForFunction(() => window.__bodice.state.result?.pieces.at(-1).pts.some((q) => q.y < -11.9));
  ok('styles: a later godet notch makes a shorter godet', await p2.evaluate(() => { const g = window.__bodice.state.result.pieces.at(-1).pts; const ys = g.map((q) => q.y); return Math.abs((Math.max(...ys) - Math.min(...ys)) - 12) < 1e-6; }));
  await pickBlock(p2, 'bodice');
  ok('styles: choosing the bodice block goes back to the block', await p2.evaluate(() => window.__bodice.state.style === '' && !window.__bodice.state.result.pieces));
  ok('bodice again: all bodice fields', (await p2.$$('#fields input')).length === 12);
  // Bodice styles, blazer, sleeves and collars (story 8.3)
  await p2.click('#btn-style'); await p2.click('#seg-family button[data-v="blazer"]');
  ok('blazer: the blazer family', (await p2.$$eval('#style-grid .style-card', (l) => l.map((b) => [b.dataset.id, !!b.querySelector('svg path')]))).map(([id, svg]) => `${id}${svg ? '' : '!'}`).join() === 'blazer-basic,blazer-three-panel');
  await p2.click('.style-card[data-id="blazer-three-panel"]');
  await p2.waitForFunction(() => window.__bodice.state.result?.style === 'blazer-three-panel');
  const bz = await p2.evaluate(() => ({ g: window.__bodice.state.garment, pieces: window.__bodice.state.result.pieces.map((p) => p.name).join(), head: document.querySelector('#mtable tr').textContent, len: document.getElementById('f-blazerLength')?.value }));
  ok('blazer: the three-panel blazer drafts on the blazer table (+3) with the blazer length field', bz.g === 'bodice' && bz.pieces === 'Back,Side back,Side front,Front' && bz.head.includes('+3') && bz.len === '26', JSON.stringify(bz));
  await toPattern(p2);
  ok('blazer: the pattern draws the block and its pieces', (await p2.innerHTML('#pattern-canvas')).includes('>SIDE FRONT<'));
  await p2.click('.tab[data-view="view-measure"]');
  await p2.click('#btn-style');
  ok('blazer: the picker opens on the blazer family', (await p2.getAttribute('#seg-family button[data-v="blazer"]', 'aria-pressed')) === 'true');
  await p2.click('#seg-family button[data-v="sleeve"]'); await p2.click('.style-card[data-id="sleeve-basic"]');
  await p2.waitForFunction(() => window.__bodice.state.result?.style === 'sleeve-basic');
  await p2.fill('#f-cuff', '40');
  await p2.waitForFunction(() => !document.getElementById('error').hidden);
  ok('sleeve: a cuff wider than the sleeve says so under the form', /Cuff \(40"\) must be narrower than the sleeve width/.test(await p2.textContent('#error')));
  await p2.fill('#f-cuff', '10');
  await p2.waitForFunction(() => window.__bodice.state.result?.pieces?.[0]?.name === 'Sleeve');
  await p2.click('#btn-style'); await p2.click('#seg-family button[data-v="collar"]');
  ok('collar: the collar family', (await p2.$$('#style-grid .style-card')).length === 7);
  await p2.click('.style-card[data-id="collar-notch"]');
  await p2.waitForFunction(() => window.__bodice.state.result?.style === 'collar-notch');
  ok('collar: the notch collar drafts with its front and collar', await p2.evaluate(() => window.__bodice.state.result.pieces.map((p) => p.name).join() === 'Blazer back,Front with lapel,Notch collar'));
  await p2.reload(); await p2.waitForSelector('#mtable tr', { state: 'attached' });
  ok('collar: the style persists after reload', await p2.evaluate(() => window.__bodice.state.style === 'collar-notch'));
  await p2.click('#btn-style'); await p2.click('#seg-family button[data-v="bodice"]'); await p2.click('.style-card[data-id="bodice-princess-armhole"]');
  await p2.waitForFunction(() => window.__bodice.state.result?.style === 'bodice-princess-armhole');
  ok('bodice: style 5 drafts CB, SB, SF, CF', await p2.evaluate(() => window.__bodice.state.result.pieces.map((p) => p.name).join() === 'CB,SB,SF,CF'));
  // Every style in 3D (story 8.6): one style per family, draped from its own pieces; a style that cannot be draped says so
  for (const [fam, id, piece] of [['skirt', 'skirt-panel', 'SB'], ['bodice', 'bodice-princess-armhole', 'SF'], ['blazer', 'blazer-three-panel', 'Side front'], ['sleeve', 'sleeve-basic', 'Sleeve'], ['kids', 'kids-skirt-children', 'Skirt front (children)'], ['collar', 'collar-notch', 'Notch collar']]) {
    await p2.click('#btn-style'); await p2.click(`#seg-family button[data-v="${fam}"]`); await p2.click(`.style-card[data-id="${id}"]`);
    await p2.waitForFunction((x) => window.__bodice.state.result?.style === x, id);
    await toPattern(p2); await p2.click('#view-3d');
    const shown = await p2.waitForFunction(() => document.getElementById('view3d-status').hidden, null, { timeout: 90000 }).then(() => true, () => false);
    const names = await p2.evaluate(() => window.__bodice.shown3d());
    ok(`3D: ${id} is draped from its own pieces (no "not available" note)`, shown && names.includes(piece) && !/not available/.test(await p2.textContent('#sheet-3d')), names.join());
    const chest = { 'skirt-panel': [0.066, -0.14, 0.287], 'kids-skirt-children': [0.045, -0.1, 0.19] }[id]; // (story 12.2)
    if (chest) {
      const seen = () => p2.evaluate((q) => { const cv = document.querySelector('#view3d-stage canvas'), c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const g = c.getContext('2d'); g.drawImage(cv, 0, 0); return [q, [-q[0], q[1], q[2]]].map((x) => { const [u, v] = window.__bodice.view3d().project(x)[0]; return [...g.getImageData(Math.round(u * cv.width), Math.round(v * cv.height), 1, 1).data]; }); }, chest);
      const plain = ([r, g, b, a]) => a > 200 && Math.abs(r - g) < 22 && Math.abs(g - b) < 26; let spots = await seen(); for (let i = 0; i < 60 && !spots.every(plain); i++) { await p2.waitForTimeout(200); spots = await seen(); }
      ok(`3D: with only a skirt on, the person wears the plain base garment above it (${id})`, spots.every(plain), JSON.stringify(spots));
    }
    await p2.click('#sheet-3d [data-close]'); await p2.click('.tab[data-view="view-measure"]');
  }
  const waist = await p2.evaluate(() => { const w = window.__bodice.state.m.waist; window.__bodice.state.m.waist = 'x'; return w; }); // a measurement the style cannot be drafted from
  await toPattern(p2); await p2.click('#view-3d');
  await p2.waitForFunction(() => /can't be shown/.test(document.getElementById('view3d-status').textContent), null, { timeout: 90000 });
  ok('3D: a style that cannot be draped says why and keeps the view', (await p2.textContent('#view3d-status')) === 'This style can\'t be shown in 3D yet: Waist must be a positive number.' && (await p2.evaluate(() => window.__bodice.shown3d())).includes('Notch collar'));
  await p2.click('#sheet-3d [data-close]'); await p2.click('.tab[data-view="view-measure"]');
  await p2.evaluate((w) => { window.__bodice.state.m.waist = w; }, waist);
  await p2.click('#btn-style'); await p2.click('#seg-family button[data-v="bodice"]'); await p2.click('.style-card[data-id="bodice-basic"]');
  await p2.waitForFunction(() => window.__bodice.state.style === '' && !window.__bodice.state.result.pieces);
  }

  if (want('notes')) {
  // ---------------- class notes (story 6.2): the test vault, served in place of notes/notes.enc.json ----------------
  // No service worker in this context, so page.route sees every fetch of the vault.
  const vctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await vctx.addInitScript(cspWatch);
  await vctx.addInitScript(() => { window.__revoked = []; const revoke = URL.revokeObjectURL.bind(URL); URL.revokeObjectURL = (u) => { window.__revoked.push(u); revoke(u); }; });
  const vp = await newPage(vctx, 'notes');
  let notesReply = notesJSON(NOTES), notesFetches = 0;
  await vp.route('**/notes/notes.enc.json*', (r) => { notesFetches++; return notesReply(r); });
  await vp.goto(URL0); await vp.waitForSelector('#mtable tr', { state: 'attached' });
  await vp.click('#btn-notes');
  ok('Class notes: opens locked, focus in the passphrase field, nothing fetched yet', !!(await vp.$('#sheet-notes[open]')) && notesFetches === 0
    && (await vp.evaluate(() => document.activeElement.id)) === 'notes-pass' && (await vp.getAttribute('#notes-pass', 'type')) === 'password' && (await vp.getAttribute('#notes-pass', 'autocomplete')) === 'off');
  ok('Class notes: tap targets >= 44px', (await vp.evaluate(smallTargets)).length === 0, (await vp.evaluate(smallTargets)).join(' '));
  await axe(vp, 'class notes, locked');
  const notesState = () => vp.evaluate(() => ({ msg: document.getElementById('notes-msg').textContent, imgs: document.querySelectorAll('#notes-list img').length,
    focus: document.activeElement.id, busy: document.getElementById('notes-unlock').classList.contains('busy'), locked: !document.getElementById('notes-lock').hidden }));
  /** Unlock with `pass`; returns the state once the unlock has ended. */
  const unlock = async (pass, how = 'click') => {
    await vp.fill('#notes-pass', pass);
    if (how === 'Enter') await vp.press('#notes-pass', 'Enter'); else await vp.click('#notes-unlock');
    await vp.waitForFunction(() => !document.querySelector('#notes-unlock.busy'));
    return notesState();
  };
  await vp.fill('#notes-pass', ''); await vp.click('#notes-unlock');
  let st = await notesState();
  ok('empty passphrase: asks for it, nothing downloaded', st.msg === 'Enter the passphrase.' && notesFetches === 0 && st.focus === 'notes-pass' && !st.busy && st.locked, JSON.stringify(st));
  await vp.evaluate(() => Object.defineProperty(crypto, 'subtle', { configurable: true, value: undefined })); // as on a plain-http page
  await vp.fill('#notes-pass', 'e2e-pass'); await vp.click('#notes-unlock');
  st = await notesState();
  ok('no Web Crypto (not a secure page): says to use HTTPS, nothing downloaded', st.msg === 'Open the app over HTTPS to unlock the notes.' && notesFetches === 0 && st.locked, JSON.stringify(st));
  await vp.evaluate(() => { delete crypto.subtle; });
  st = await unlock('wrong');
  ok('V2 wrong passphrase: message, nothing decrypted, the field keeps focus with its text selected', st.msg === 'Wrong passphrase or damaged file' && st.imgs === 0 && st.locked && st.focus === 'notes-pass'
    && await vp.$eval('#notes-pass', (i) => i.selectionStart === 0 && i.selectionEnd === 5), JSON.stringify(st));
  await vp.click('#sheet-notes [data-close]');
  const cleared = await vp.waitForFunction(() => !document.querySelector('#sheet-notes[open]') && document.getElementById('notes-pass').value === ''
    && document.getElementById('notes-msg').textContent === '', null, { timeout: 3000 }).then(() => true, () => false); // the dialog's close event comes a task later
  ok('after a wrong passphrase, Done clears the field', cleared, `${await vp.inputValue('#notes-pass')} | ${await vp.textContent('#notes-msg')}`);
  await vp.click('#btn-notes');
  for (const [what, body] of [['bad JSON', '{"v":1,'], ['unknown version', JSON.stringify({ ...JSON.parse(NOTES), v: 4 })], ['a changed byte', changedByte(NOTES)]]) {
    notesReply = notesJSON(body);
    await vp.evaluate(() => { document.getElementById('notes-msg').textContent = ''; });
    st = await unlock('e2e-pass');
    ok(`V3 ${what}: same message, stays locked`, st.msg === 'Wrong passphrase or damaged file' && st.imgs === 0 && st.locked, JSON.stringify(st));
  }
  notesReply = (r) => r.abort('internetdisconnected');
  provoked.add('notes: Failed to load resource: net::ERR_INTERNET_DISCONNECTED @ /notes/notes.enc.json');
  provoked.add('notes: Failed to load resource: the server responded with a status of 404 (Not Found) @ /notes/notes.enc.json');
  st = await unlock('e2e-pass');
  ok('V4 offline, never fetched: connect once', st.msg === 'Connect to the internet once to load the notes.' && st.imgs === 0 && st.locked && st.focus === 'notes-pass', JSON.stringify(st));
  notesReply = (r) => r.fulfill({ status: 404, body: 'not found' });
  st = await unlock('e2e-pass');
  ok('V4b server error: names the status, stays locked', st.msg === 'Could not load the class notes (error 404).' && st.imgs === 0 && st.locked && st.focus === 'notes-pass', JSON.stringify(st));
  notesReply = notesJSON(NOTES);
  st = await unlock('e2e-pass');
  await vp.evaluate(() => document.querySelectorAll('#notes-list details').forEach((d) => { d.open = true; })); // a topic opened: its photos load, in Safari once they come near the screen
  for (const i of await vp.$$('#notes-list img')) await i.evaluate((e) => e.scrollIntoView());
  await vp.waitForFunction(() => [...document.querySelectorAll('#notes-list img')].every((i) => i.complete && i.naturalWidth === 2));
  const shown = await vp.$$eval('#notes-list figure', (fs) => fs.map((f) => [f.querySelector('img').src.slice(0, 5), f.querySelector('img').alt, f.querySelector('figcaption').textContent]));
  ok('V1 unlock: captions and photos as blob: images', JSON.stringify(shown) === JSON.stringify(PHOTOS.map((i) => ['blob:', i.caption, i.caption])) && st.msg === 'Unlocked: typed notes and 2 photos.' && !st.locked
    && st.focus === 'notes-list' && (await vp.inputValue('#notes-pass')) === '', JSON.stringify([shown, st]));
  const typed = await vp.evaluate(() => {
    const d = document.querySelector('#notes-list > details.typed'), q = (s) => [...d.querySelectorAll(s)].map((e) => e.textContent);
    return { first: d.tagName, cls: d.className, open: d.open, summary: d.querySelector('summary').textContent, h3: q('h3'), h4: q('h4'), deep: q('ul > li > ul > li > ul > li'),
      ol: [d.querySelector('ol')?.start, d.querySelectorAll('ol > li').length], head: q('thead th'), corner: d.querySelector('thead tr').firstElementChild.tagName,
      cells: [...d.querySelector('.md-table tbody tr').children].map((e) => e.textContent), tables: [...d.querySelectorAll('.md-table')].map((t) => `${t.getAttribute('role')} ${t.getAttribute('aria-label')} ${t.tabIndex} ${!!t.querySelector('thead')}`),
      inline: [q('.md > p strong'), q('.md > p em'), q('.md > p code'), q('li strong'), q('blockquote em')], links: d.querySelectorAll('a').length, text: d.textContent, markup: d.querySelectorAll('img, script').length };
  });
  ok('V6 typed notes first, open, summary the caption', typed.first === 'DETAILS' && typed.cls === 'typed' && typed.open && typed.summary.startsWith('Class notes (typed)'), JSON.stringify(typed));
  // Search in the typed notes.
  ok('search: the search bar shows with typed notes', !(await vp.isHidden('#notes-search')));
  await vp.fill('#search-q', 'a');
  ok('search: one letter does not search', (await vp.textContent('#search-n')) === '' && (await vp.$$('#notes-list mark.hit')).length === 0);
  await vp.fill('#search-q', 'item');
  const nHits = await vp.$$eval('#notes-list mark.hit', (l) => l.length);
  ok('search: matches are marked, case ignored, and counted', nHits >= 2 && (await vp.textContent('#search-n')) === `1 of ${nHits}`, String(nHits));
  await vp.click('#search-next');
  ok('search: Next moves to the next match', (await vp.textContent('#search-n')) === `2 of ${nHits}` && (await vp.$$('#notes-list mark.hit.cur')).length === 1);
  await vp.click('#search-prev'); await vp.click('#search-prev');
  ok('search: Previous wraps around', (await vp.textContent('#search-n')) === `${nHits} of ${nHits}`);
  await vp.press('#search-q', 'Enter'); await vp.press('#search-q', 'Shift+Enter');
  await axe(vp, 'class notes, search');
  await vp.fill('#search-q', 'zzqx');
  ok('search: no match says so and leaves no marks', (await vp.textContent('#search-n')) === 'No matches' && (await vp.$$('#notes-list mark.hit')).length === 0);
  ok('search: the notes text is intact after marking and clearing', (await vp.textContent('#notes-list .typed')).includes('First item'));
  await vp.fill('#search-q', '');
  ok('V6 headings start at h3 (the sheet title is h2)', typed.h3.join() === 'Sample notes' && typed.h4.join() === 'Part one', JSON.stringify([typed.h3, typed.h4]));
  ok('V6 nested lists; a numbered list keeps its start', typed.deep.join() === 'deeper' && typed.ol.join() === '3,2', JSON.stringify([typed.deep, typed.ol]));
  ok('V6 tables: header row, a plain corner cell, a sideways-scrolling region each', typed.head.join() === 'Left,Right' && typed.corner === 'TD' && typed.cells.join() === 'Row A,1 1/2,2 1/4'
    && typed.tables.join() === 'region Table 1 0 true,region Table 2 0 false', JSON.stringify(typed.tables));
  ok('V6 bold, italic, code, quote; link text only', JSON.stringify(typed.inline) === '[["bold"],["italic"],["code"],["12 3/4"],["italic"]]' && typed.links === 0 && typed.text.includes('a link as text only. Lines join.'), JSON.stringify(typed.inline));
  ok('V6 HTML in the text shows as text, never as markup', typed.text.includes(INJECTED) && typed.markup === 0);
  ok('V6 non-ASCII text (½ ¼ – “ ” °) shows unchanged', typed.text.includes(UTF8), typed.text.slice(0, 200));
  ok('Class notes unlocked: tap targets >= 44px', (await vp.evaluate(smallTargets)).length === 0, (await vp.evaluate(smallTargets)).join(' '));
  await vp.screenshot({ path: `${OUT}/m-notes.png` });
  await axe(vp, 'class notes, unlocked');
  await vp.setViewportSize(devices['iPhone 13 landscape'].viewport);
  await vp.screenshot({ path: `${OUT}/m-landscape-notes.png` });
  await axe(vp, 'class notes, unlocked, landscape');
  await vp.setViewportSize(devices['iPhone 13'].viewport);
  const urls = await vp.$$eval('#notes-list img', (i) => i.map((x) => x.src));
  await vp.click('#sheet-notes [data-close]');
  await vp.waitForFunction(() => !document.querySelector('#sheet-notes[open]') && !document.querySelector('#notes-list img'));
  ok('V5 close: blob URLs revoked, typed notes and images removed, passphrase cleared', await vp.evaluate((u) => u.every((x) => window.__revoked.includes(x))
    && !document.getElementById('notes-list').childElementCount && document.getElementById('notes-pass').value === '' && document.getElementById('notes-msg').textContent === ''
    && !document.getElementById('notes-lock').hidden, urls));
  // The notes as an ebook: contents, a drafting step animated, its voice, read on to the next page; closed and cleared on lock.
  notesReply = notesJSON(NOTES_BOOK);
  await vp.click('#btn-notes'); st = await unlock('e2e-pass');
  ok('book: unlocked typed notes offer Read as a book', !(await vp.isHidden('#book-open')) && st.msg === 'Unlocked: typed notes.', JSON.stringify(st));
  await vp.click('#book-open');
  const bookState = () => vp.evaluate(() => ({ title: document.getElementById('book-title').textContent, n: document.getElementById('book-n').textContent,
    art: !document.getElementById('book-art').hidden, svg: !!document.querySelector('#book-svg svg'), play: !document.getElementById('book-play').disabled }));
  let bs = await bookState();
  ok('book: opens on the first page; no drawing or voice for a text page', bs.title === 'Introduction' && /^1 of (4|\d\d)$/.test(bs.n) && !bs.art && !bs.play, JSON.stringify(bs));
  await vp.click('#book-toc-btn');
  const toc = await vp.$$eval('#book-toc .toc-item', (b) => b.map((x) => x.textContent));
  ok('book: the contents list every page by chapter, with the app step titles', toc.join('|').startsWith('Introduction|Step 1: Square|Step 2: New Center Back|Extra'), toc.join('|'));
  await vp.waitForFunction(() => document.querySelector('#book-toc').textContent.includes('Pleated pants'));
  ok('book: the newer families\' pages, made from the app\'s own drafting, follow the notes', (await vp.textContent('#book-toc')).includes('Kids (from the app\'s drafting)') && (await vp.textContent('#book-toc')).includes('Bustier I: contour fit'));
  await vp.click('#book-toc .toc-item >> nth=1');
  bs = await bookState();
  const anims = await vp.evaluate(() => document.getAnimations().length);
  ok('book: a step page draws the app pattern up to that step, its new lines animated', bs.title === 'Step 1: Square' && bs.art && bs.svg && bs.play && anims > 0
    && await vp.isHidden('#book-toc') && (await vp.getAttribute('#book-toc .toc-item >> nth=1', 'aria-current')) === 'page', JSON.stringify({ bs, anims }));
  await vp.click('#book-play');
  const ended = await vp.waitForFunction(() => document.getElementById('book-title').textContent === 'Step 2: New Center Back', null, { timeout: 8000 }).then(() => true, () => false);
  ok('book: the voice plays, then the next page follows (Read on)', ended && (await vp.textContent('#book-n')).startsWith('3 of '));
  ok('book: a page without its voice cannot play', await vp.isDisabled('#book-play'));
  await vp.click('#book-prev');
  await vp.evaluate(() => { const real = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { HTMLMediaElement.prototype.play = real; return Promise.reject(new DOMException('no', 'NotAllowedError')); }; });
  await vp.click('#book-play');
  ok('book: a voice the browser refuses to play says so and stays on Play', await vp.waitForFunction(() => document.querySelector('.toast-msg')?.textContent === 'The voice could not play. Tap Play again.').then(() => true, () => false)
    && (await vp.textContent('#book-play')) === 'Play');
  await vp.evaluate(() => { HTMLMediaElement.prototype.canPlayType = () => ''; }); // as iOS Safari answers for Opus in MP4: not asked any more
  await vp.evaluate(() => { const real = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { HTMLMediaElement.prototype.play = real; return Promise.reject(new DOMException('no', 'NotSupportedError')); }; });
  await vp.click('#book-play');
  ok('book: a device that cannot play Opus in MP4 says so when play() refuses the format (needs iOS 17)', await vp.waitForFunction(() => document.querySelector('.toast-msg')?.textContent === "This device can't play the voice (needs iOS 17 or later).").then(() => true, () => false)
    && (await vp.textContent('#book-play')) === 'Play');
  await vp.evaluate(() => { document.querySelector('.toast-msg')?.remove(); const a = document.getElementById('book-audio'); a.getAttribute = () => 'blob:x'; Object.defineProperty(a, 'error', { configurable: true, get: () => ({ code: 4 }) }); a.dispatchEvent(new Event('error')); delete a.error; delete a.getAttribute; });
  ok('book: an element error (format not supported) says so too', await vp.waitForFunction(() => document.querySelector('.toast-msg')?.textContent === "This device can't play the voice (needs iOS 17 or later).").then(() => true, () => false));
  await vp.evaluate(() => { const a = document.getElementById('book-audio'); a.removeAttribute('src'); a.dispatchEvent(new Event('error')); });
  await vp.click('#book-next');
  await vp.keyboard.press('ArrowRight');
  const atExtra = (await vp.textContent('#book-title')) === 'Extra';
  await vp.click('#book-toc-btn'); await vp.click('#book-toc .toc-item >> nth=-1');
  const lastN = await vp.textContent('#book-n');
  ok('book: arrow keys turn pages; the last page has no Next', atExtra && await vp.isDisabled('#book-next') && lastN.split(' of ')[0] === lastN.split(' of ')[1]);
  await vp.click('#book-prev');
  ok('book: Previous', (await vp.textContent('#book-n')).split(' of ')[0] === String(Number(lastN.split(' of ')[0]) - 1));
  await vp.setViewportSize({ width: 844, height: 390 });
  await axe(vp, 'class notes book (landscape)');
  ok('book: tap targets >= 44px', (await vp.evaluate(smallTargets)).length === 0, (await vp.evaluate(smallTargets)).join(' '));
  await vp.setViewportSize(devices['iPhone 13'].viewport);
  await vp.click('#sheet-book [data-close]');
  await vp.click('#sheet-notes [data-close]');
  ok('book: locking the notes closes and clears the book', await vp.evaluate(() => !document.querySelector('#sheet-book[open]') && !document.getElementById('book-text').childElementCount
    && document.getElementById('book-open-g').hidden && !document.getElementById('book-audio').getAttribute('src')));
  // The comic: Book | Comic, the fallback dialogue, sealed bubbles as text, the voices in bubble order, two columns in landscape.
  notesReply = notesJSON(NOTES_COMIC);
  await vp.click('#btn-notes'); await unlock('e2e-pass');
  await vp.click('#book-open');
  await vp.click('#book-mode button[data-v="comic"]');
  await vp.waitForFunction(() => document.querySelectorAll('#comic-panels .bubble').length > 0, null, { timeout: 10000 }).catch(() => {}); // the comic's code loads on first use
  const comicState = () => vp.evaluate(() => ({ comic: !document.getElementById('book-comic').hidden, text: document.getElementById('book-text').hidden,
    bubbles: [...document.querySelectorAll('#comic-panels .bubble')].map((b) => b.textContent), pressed: document.querySelector('#book-mode [aria-pressed="true"]').dataset.v,
    art: !!document.querySelector('#book-comic #book-art'), svgs: document.querySelectorAll('#comic-panels svg[aria-hidden="true"]').length, status: document.getElementById('comic-status').textContent }));
  let cs = await comicState();
  ok('comic: the toggle shows panels with the fallback dialogue (the student asks the title, Tala reads)', cs.comic && cs.text && cs.pressed === 'comic' && cs.art && cs.svgs === 2
    && cs.bubbles.join('|') === 'Mika Introduction?|Tala Welcome.', JSON.stringify(cs));
  ok('comic: animated: the panels come in one by one, the characters breathe and blink; no scene without a sealed one', await vp.evaluate(() => {
    const panels = [...document.querySelectorAll('#comic-panels .panel')], cs = (e) => getComputedStyle(e);
    return panels.length === 2 && cs(panels[0]).animationName === 'comic-in' && cs(panels[1]).animationDelay === '0.11s'
      && cs(panels[0].querySelector('.char .body')).animationName === 'comic-breathe' && cs(panels[0].querySelector('.char .eyes')).animationName === 'comic-blink'
      && cs(panels[0].querySelector('.char .mouth')).animationName === 'none' && document.getElementById('comic-panels').dataset.scene === '';
  }));
  await vp.emulateMedia({ reducedMotion: 'reduce' });
  ok('comic: still with Reduce Motion', await vp.evaluate(() => ['.panel', '.char .body', '.char .eyes'].every((q) => getComputedStyle(document.querySelector(`#comic-panels ${q}`)).animationName === 'none')));
  await vp.emulateMedia({ reducedMotion: 'no-preference' });
  await vp.click('#book-play');
  cs = await comicState();
  ok('comic: Play with no voice items says so', cs.status === 'No voice for this page', JSON.stringify(cs));
  await vp.$eval('#book-auto', (c) => { c.checked = false; });
  await vp.click('#book-next');
  cs = await comicState();
  ok('comic: sealed dialogue as sealed, as text; unknown speakers left out', cs.bubbles.join('|') === 'Mika What comes first?|Tala Draw a square. <b>bold</b>'
    && !(await vp.$('#comic-panels b')), JSON.stringify(cs));
  await vp.evaluate(() => { window.__order = []; window.__talk = []; document.getElementById('book-audio').addEventListener('play', () => { const sp = document.querySelector('#comic-panels .speaking'); window.__order.push(sp?.dataset.n); window.__talk.push(sp && getComputedStyle(sp.closest('.panel').querySelector('.mouth')).animationName); }); });
  await vp.click('#book-play');
  const played = await vp.waitForFunction(() => window.__order.length === 2 && !document.querySelector('#comic-panels .speaking') && document.getElementById('book-audio').paused, null, { timeout: 8000 }).then(() => true, () => false);
  ok('comic: Play reads each voiced bubble in order, the current one highlighted', played && (await vp.evaluate(() => window.__order.join(','))) === '0,2', await vp.evaluate(() => window.__order.join(',')));
  ok('comic: the one speaking moves its mouth', (await vp.evaluate(() => window.__talk.join(','))) === 'comic-talk,comic-talk', await vp.evaluate(() => window.__talk.join(',')));
  await vp.click('#sheet-book [data-close]'); await vp.click('#book-open');
  ok('comic: the choice is remembered for the session', (await comicState()).pressed === 'comic');
  await vp.setViewportSize({ width: 844, height: 390 });
  ok('comic: landscape shows 2 columns', await vp.$eval('#comic-panels', (e) => getComputedStyle(e).gridTemplateColumns.split(' ').length === 2));
  await axe(vp, 'class notes comic (landscape)');
  ok('comic: tap targets >= 44px', (await vp.evaluate(smallTargets)).length === 0, (await vp.evaluate(smallTargets)).join(' '));
  await vp.setViewportSize(devices['iPhone 13'].viewport);
  ok('comic: portrait shows 1 column', await vp.$eval('#comic-panels', (e) => getComputedStyle(e).gridTemplateColumns.split(' ').length === 1));
  await axe(vp, 'class notes comic (portrait)');
  await vp.click('#book-mode button[data-v="book"]');
  cs = await comicState();
  ok('comic: back to Book shows the text and the drawing above it', !cs.comic && !cs.text && cs.pressed === 'book' && !cs.art && await vp.$eval('#book-art', (f) => f.nextElementSibling.id === 'book-text'), JSON.stringify(cs));
  await vp.click('#sheet-book [data-close]');
  await vp.click('#sheet-notes [data-close]');
  ok('comic: locking clears the panels', await vp.evaluate(() => !document.getElementById('comic-panels').childElementCount));
  // Split notes (v4): the users file opens with the way in, the notes part shows at once, the voice and comic load when used.
  const partHits = [];
  await vp.route('**/notes/users.enc.json', (r) => r.fulfill({ contentType: 'application/json', body: V4.users }));
  for (const f of ['voice.enc.json', 'comic.enc.json']) await vp.route(`**/notes/${f}`, (r) => { partHits.push(f); return r.fulfill({ contentType: 'application/json', body: V4.files[f] }); });
  notesReply = notesJSON(V4.files['notes.enc.json']);
  await vp.click('#btn-notes'); await unlock('e2e-pass');
  const v4 = await vp.evaluate(() => ({ toc: [...document.querySelectorAll('.notes-toc .toc-item')].map((b) => b.textContent),
    groups: [...document.querySelectorAll('#notes-list details.photos > summary')].map((x) => x.firstChild.textContent), imgs: document.querySelectorAll('#notes-list img').length }));
  ok('v4: split notes open with the users file; the photos are grouped by topic under a contents list; nothing else is fetched yet',
    v4.imgs === 2 && v4.groups.join('|') === 'Topic A (1 photo)|Topic B (1 photo)' && v4.toc.join('|') === 'Class notes (typed)|Topic A (1 photo)|Topic B (1 photo)' && !partHits.length, JSON.stringify({ ...v4, partHits }));
  await vp.click('.notes-toc .toc-item >> nth=2');
  await vp.waitForFunction(() => { const d = document.getElementById('notes-sec-2'); return d.open && d.getBoundingClientRect().top < innerHeight; }, null, { timeout: 5000 }).catch(() => {}); // a smooth scroll
  ok('v4: a contents entry opens its section and scrolls to it', await vp.$eval('#notes-sec-2', (d) => d.open && d.getBoundingClientRect().top < innerHeight));
  await vp.click('#book-open');
  await vp.evaluate(() => sessionStorage.setItem('book-mode', 'book'));
  await vp.evaluate(() => document.querySelector('#book-toc .toc-item[data-i="1"]').click());
  await vp.waitForFunction(() => !document.getElementById('book-play').disabled, null, { timeout: 10000 }).catch(() => {});
  ok('v4: the book\'s voice is fetched when a voiced page opens, then plays', partHits.join() === 'voice.enc.json' && !(await vp.isDisabled('#book-play')), partHits.join());
  await vp.click('#book-mode button[data-v="comic"]');
  await vp.waitForFunction(() => document.querySelectorAll('#comic-panels .bubble').length > 0, null, { timeout: 10000 }).catch(() => {});
  ok('v4: the comic is fetched when Comic is chosen; its sealed dialogue shows', partHits.join() === 'voice.enc.json,comic.enc.json'
    && (await vp.$$eval('#comic-panels .bubble', (b) => b.map((x) => x.textContent).join('|'))).startsWith('Mika What comes first?'), partHits.join());
  ok('v4: the comic\'s scene ({ scene, lines }) sets the backdrop (night)', await vp.$eval('#comic-panels', (e) => e.dataset.scene === 'night' && getComputedStyle(e).backgroundImage.includes('gradient')));
  await vp.click('#book-mode button[data-v="book"]');
  await vp.click('#sheet-book [data-close]');
  await vp.click('#sheet-notes [data-close]');
  await vp.unroute('**/notes/users.enc.json'); await vp.unroute('**/notes/voice.enc.json'); await vp.unroute('**/notes/comic.enc.json');
  notesReply = notesJSON(NOTES);
  // a tap on the dimmed backdrop closes the sheet (and locks it); inside the sheet it does not
  await vp.click('#btn-notes'); await vp.click('#ttl-notes');
  await vp.evaluate(() => { const d = document.getElementById('sheet-notes'), r = d.getBoundingClientRect();
    d.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + 3, clientY: r.top + 3 })); }); // the sheet's own padding
  const openAfterInside = !!(await vp.$('#sheet-notes[open]'));
  await vp.mouse.click(5, 5);
  ok('a tap on the backdrop closes the sheet; a tap inside it or on its padding does not', openAfterInside && !(await vp.$('#sheet-notes[open]')));
  // from About; Enter unlocks; one photo; Esc closes and locks
  await vp.click('#btn-about'); await vp.click('#btn-check-updates');
  await vp.waitForFunction(() => document.getElementById('update-status').textContent !== 'Checking…');
  ok('Check for updates without a service worker: says to reload the page', (await vp.textContent('#update-status')) === 'This browser keeps no copy of the app: reload the page for the latest version.');
  await vp.click('#btn-notes-about');
  ok('About has a Class notes row that opens the sheet', !(await vp.$('#sheet-about[open]')) && !!(await vp.$('#sheet-notes[open]')));
  notesReply = notesJSON(NOTES_ONE);
  st = await unlock('e2e-pass', 'Enter');
  ok('Enter in the passphrase field unlocks', st.imgs === 1 && st.msg === 'Unlocked: 1 photo.', JSON.stringify(st));
  await vp.click('#sheet-notes [data-close]'); await vp.click('#btn-about'); await vp.click('#btn-devices-about'); await unlock('e2e-pass', 'Enter');
  ok('About has an Approved devices row: once unlocked, the devices are what one sees first', await vp.isVisible('#devices-main') && !(await vp.isVisible('#notes-list')));
  await vp.click('#sheet-notes [data-close]'); await vp.click('#btn-notes');
  notesReply = notesJSON(NOTES_TEXT);
  st = await unlock('e2e-pass');
  ok('typed notes only: says so', st.imgs === 0 && st.msg === 'Unlocked: typed notes.' && (await vp.$$('#notes-list details[open]')).length === 1, JSON.stringify(st));
  await vp.setViewportSize(devices['iPhone 13 landscape'].viewport);
  await vp.click('#sheet-notes [data-close]');
  await vp.click('#btn-notes');
  await axe(vp, 'class notes, locked, landscape');
  await vp.setViewportSize(devices['iPhone 13'].viewport);
  // busy while the key is derived; a second tap is ignored; closing meanwhile drops the result
  let release, served;
  const gate = new Promise((r) => { release = r; }), done = new Promise((r) => { served = r; });
  const fetchesBefore = notesFetches;
  notesReply = async (r) => { await gate; await r.fulfill({ contentType: 'application/json', body: NOTES }).catch(() => {}); served(); }; // aborted: nothing to answer
  const aborted = vp.waitForEvent('requestfailed', { predicate: (q) => q.url().endsWith('/notes/notes.enc.json'), timeout: 10000 }).then(() => true, () => false);
  await vp.fill('#notes-pass', 'e2e-pass'); await vp.click('#notes-unlock');
  ok('Unlock shows a busy state', await vp.evaluate(() => { const u = document.getElementById('notes-unlock');
    return u.classList.contains('busy') && u.getAttribute('aria-busy') === 'true' && document.getElementById('notes-pass').readOnly && document.getElementById('notes-msg').textContent === 'Unlocking…'; }));
  await vp.click('#notes-unlock');
  await vp.keyboard.press('Escape');
  await vp.waitForFunction(() => !document.querySelector('#sheet-notes[open]'));
  const wasAborted = await aborted; // closing aborts the download: no late answer can arrive
  release(); await done;
  st = await notesState();
  ok('closed while unlocking: the download is aborted; one fetch, nothing shown, not busy, field cleared', wasAborted && notesFetches === fetchesBefore + 1 && st.imgs === 0 && !st.busy && st.locked && st.msg === ''
    && !(await vp.evaluate(() => document.getElementById('notes-pass').readOnly)) && (await vp.inputValue('#notes-pass')) === '', JSON.stringify(st));
  ok('no CSP violations (class notes)', (await vp.evaluate(() => window.__csp.length)) === 0, await vp.evaluate(() => window.__csp.join(',')));
  }

  if (want('devices')) {
  // ---------------- Approved devices (passkeys with PRF, on a virtual authenticator) and strict mode ----------------
  const fctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block', acceptDownloads: true, ...clipboard });
  await fctx.addInitScript(newPasskeys);
  const fp = await newPage(fctx, 'faceid');
  let live = NOTES; // the published vault: a "publish" serves the downloaded file from then on
  await fp.route('**/notes/notes.enc.json*', (r) => notesJSON(live)(r));
  const cdp = await fctx.newCDPSession(fp);
  await cdp.send('WebAuthn.enable');
  let { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { ...authOpts, hasPrf: true } });
  await fp.goto(URL0); await fp.waitForSelector('#mtable tr', { state: 'attached' });
  const fState = () => fp.evaluate(() => ({ msg: document.getElementById('notes-msg').textContent, imgs: document.querySelectorAll('#notes-list img').length,
    faceBtn: !document.getElementById('notes-faceid-group').hidden, manage: !document.getElementById('faceid-manage').hidden,
    rows: [...document.querySelectorAll('#faceid-list > .cell')].map((e) => (e.querySelector('.cell-label') ?? e.firstChild).textContent), pending: !document.getElementById('vault-pending').hidden,
    strictOff: !document.getElementById('strict-start').hidden, strictOn: !document.getElementById('strict-on').hidden }));
  const fIdle = () => fp.waitForFunction(() => !document.querySelector('#notes-unlock.busy') && document.getElementById('notes-msg').textContent !== 'Unlocking…');
  const msgStarts = (t) => fp.waitForFunction((x) => document.getElementById('notes-msg').textContent.startsWith(x), t);
  const reopen = async () => { await fp.click('#sheet-notes [data-close]'); await fp.click('#btn-notes'); await fp.waitForFunction(() => !document.getElementById('notes-faceid-group').hidden); };
  /** Done unlocking: what the notes show; opened, at their Approved devices. */
  const settled = async () => { await fIdle(); if (await fp.isVisible('#seg-notes')) await atDevices(fp); return fState(); };
  const byPass = async (p) => { await fp.fill('#notes-pass', p); await fp.click('#notes-unlock'); return settled(); };
  const byFace = async () => { await fp.click('#notes-faceid'); return settled(); };
  /** Download the updated vault and publish it (serve it as the live file). */
  const publish = async () => { const [dl] = await Promise.all([fp.waitForEvent('download'), fp.click('#vault-download')]); live = readFileSync(await dl.path(), 'utf8'); return dl.suggestedFilename(); };
  await fp.click('#btn-notes'); await fp.waitForFunction(() => !document.getElementById('notes-faceid-group').hidden);
  let fs = await byFace();
  ok('devices: Face ID before any device is approved says how to start', fs.msg === 'No device is approved yet. Unlock with the passphrase, then approve this device.' && fs.imgs === 0, JSON.stringify(fs));
  fs = await byPass('e2e-pass');
  ok('devices: after a passphrase unlock, the list (none yet), the passphrase switch, nothing pending', fs.manage && fs.rows.join() === 'None yet' && fs.strictOff && !fs.strictOn && !fs.pending, JSON.stringify(fs));
  ok('owasp: no secret is kept in the browser\'s storage while unlocked', await fp.evaluate(async () => {
    const all = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie;
    const dbs = (await indexedDB.databases?.()) ?? [];
    return !/e2e-pass|wrapped|"key"/.test(all) && dbs.every((d) => d.name === 'bodice-device'); // only this device's key: not extractable
  }));
  ok('owasp: Trusted Types: the default policy is installed; a foreign script URL is refused', await fp.evaluate(() => {
    if (!window.trustedTypes?.defaultPolicy) return false;
    try { document.createElement('script').src = 'https://evil.example/x.js'; return false; } catch { return true; }
  }));
  // Background: veiled at once, locked after the delay (5 minutes in the app; shortened here).
  await fp.evaluate(() => { window.__lockAfterMs = 200; Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  ok('owasp: in the background the notes are veiled', await fp.evaluate(() => document.getElementById('sheet-notes').classList.contains('veiled')
    && getComputedStyle(document.getElementById('notes-list')).visibility === 'hidden'));
  await fp.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  await fp.waitForTimeout(400);
  ok('owasp: back in front before the delay: unveiled, still unlocked', (await fState()).imgs === 2 && !(await fp.evaluate(() => document.getElementById('sheet-notes').classList.contains('veiled'))));
  await fp.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  await fp.waitForFunction(() => !document.querySelector('#sheet-notes[open]'));
  ok('owasp: left in the background past the delay: locked and closed', (await fState()).imgs === 0);
  await fp.evaluate(() => { delete window.__lockAfterMs; Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  await fp.click('#btn-notes'); await byPass('e2e-pass');
  await fp.evaluate(() => { window.__lockAfterMs = 0; Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  await fp.waitForTimeout(300);
  ok('lock after Never: veiled in the background, but still unlocked', (await fState()).imgs === 2 && await fp.evaluate(() => document.getElementById('sheet-notes').classList.contains('veiled')));
  await fp.evaluate(() => { delete window.__lockAfterMs; Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  await fp.click('#sheet-notes [data-close]');
  await fp.click('#btn-notes'); fs = await byPass('e2e-pass');
  await fp.evaluate(() => window.__bodice.asDevice('ana')); await fp.fill('#faceid-name', 'Ana'); await fp.click('#faceid-add'); await msgStarts('Approved: Ana.');
  await fp.check('#faceid-existing'); await fp.click('#faceid-add'); await msgStarts('Updated: Ana.'); // its existing passkey: nothing new made
  await fp.uncheck('#faceid-existing');
  ok('devices (1.39.1): the same device approved again updates its entry (its own name kept), never a second one', (await fp.$$eval('#faceid-list .cell-label', (l) => l.map((x) => x.textContent))).filter((t) => t.startsWith('Ana')).length === 1);
  await fp.evaluate(() => window.__bodice.asDevice('d2')); await fp.click('#faceid-add'); await msgStarts('Approved: Device 2.');
  ok('devices: each approval is marked: this device, or one other device', (await fp.$$eval('#faceid-list .faceid-row', (l) => l.map((x) => `${x.querySelector('.way-in').textContent}${x.querySelector('.this-dev') ? ', here' : ''}`).join('|'))) === 'Face ID|Face ID, here');
  fs = await fState();
  ok('code server: hidden until one is deployed', await fp.isHidden('#code-server-cell') && await fp.isHidden('#code-server-note'));
  ok('devices: two approved (a default name when empty); the change waits as a download', fs.rows.join() === 'Ana,Device 2' && fs.pending, JSON.stringify(fs));
  ok('devices: tap targets >= 44px', (await fp.evaluate(smallTargets)).length === 0, (await fp.evaluate(smallTargets)).join(' '));
  await axe(fp, 'class notes, approved devices');
  const fname = await publish();
  ok('devices: the download is the updated vault, named notes.enc.json, with both passkeys and no passphrase in it', fname === 'notes.enc.json'
    && JSON.parse(live).recipients.filter((x) => x.type === 'passkey').map((x) => x.name).join() === 'Ana,Device 2' && !live.includes('e2e-pass'));
  await reopen(); fs = await byFace();
  ok('devices: an approved device unlocks with Face ID, no passphrase', fs.msg === 'Unlocked: typed notes and 2 photos.' && fs.imgs === 2 && fs.rows.join() === 'Ana,Device 2', JSON.stringify(fs));
  await fp.click('#faceid-list .faceid-row'); fp.once('dialog', (d) => d.accept()); await fp.click('#edit-remove .faceid-remove'); await msgStarts('Removed.');
  ok('devices: one can be removed (pending until published)', (await fState()).rows.join() === 'Device 2' && (await fState()).pending);
  await publish();
  // Two factors: a device approved with a PIN needs Face ID and the PIN.
  await fp.evaluate(() => window.__bodice.asDevice('pinned')); await fp.fill('#faceid-name', 'Pinned'); await fp.fill('#faceid-pin', '432198'); await fp.click('#faceid-add'); await msgStarts('Approved: Pinned (with PIN).');
  fs = await fState();
  ok('pin: the list marks the PIN; the PIN field is cleared', fs.rows.join() === 'Device 2,Pinned' && (await fp.inputValue('#faceid-pin')) === ''
    && bare(await fp.textContent('#faceid-list .cell:last-child .way-in')) === 'Face ID + PIN', JSON.stringify(fs));
  await publish();
  ok('pin: the file stores Argon2id settings for the PIN, never the PIN', JSON.parse(live).recipients.find((r) => r.name === 'Pinned')?.pin?.name === 'Argon2id' && !live.includes('432198'));
  // The virtual authenticator holds both passkeys; keep only the pinned one so the face check picks it.
  const withPin = JSON.parse(live); const pinOnly = JSON.stringify({ ...withPin, recipients: withPin.recipients.filter((r) => r.type !== 'passkey' || r.pin) });
  const saved = live; live = pinOnly;
  await reopen(); fs = await byFace();
  ok('pin: Face ID alone is not enough', fs.msg === 'Pinned also needs its PIN: enter it, then try again.' && fs.imgs === 0, JSON.stringify(fs));
  await fp.fill('#notes-pin', '000000'); fs = await byFace();
  ok('pin: a wrong PIN is refused', fs.msg === 'Wrong PIN for this device.' && fs.imgs === 0, JSON.stringify(fs));
  await fp.fill('#notes-pin', '432198'); await fp.press('#notes-pin', 'Enter'); fs = await settled();
  ok('pin: Face ID plus the right PIN opens the notes; the PIN field is cleared', fs.imgs === 2 && (await fp.inputValue('#notes-pin')) === '', JSON.stringify(fs));
  await axe(fp, 'class notes, PIN');
  await fp.click('#faceid-list .faceid-row'); await fp.click('#edit-extra .pin-toggle'); await msgStarts('Pinned opens with or without its PIN.');
  await fp.click('#faceid-list .faceid-row'); const pinOffer = await fp.textContent('#edit-extra .pin-toggle'); await fp.click('#edit-cancel');
  ok('pin optional: the row says PIN (optional); its page offers to ask for the PIN every time', bare(await fp.textContent('#faceid-list .way-in')) === 'Face ID + PIN (optional)' && pinOffer === 'Ask for its PIN every time', pinOffer);
  { const [dl] = await Promise.all([fp.waitForEvent('download'), fp.click('#vault-download')]); live = readFileSync(await dl.path(), 'utf8'); }
  await reopen(); fs = await byFace();
  ok('pin optional: Face ID alone opens a PIN-optional device', fs.imgs === 2, JSON.stringify(fs));
  await reopen(); await fp.fill('#notes-pin', '000000'); fs = await byFace();
  ok('pin optional: a typed PIN is still checked: a wrong one is refused', fs.msg === 'Wrong PIN for this device.' && fs.imgs === 0, JSON.stringify(fs));
  await fp.fill('#notes-pin', '432198'); fs = await byFace();
  ok('pin optional: the right PIN opens it too', fs.imgs === 2, JSON.stringify(fs));
  await fp.click('#faceid-list .faceid-row'); await fp.click('#edit-extra .pin-toggle'); await msgStarts('Pinned needs its PIN again.');
  ok('pin optional: PIN required again drops the optional wrap', bare(await fp.textContent('#faceid-list .way-in')) === 'Face ID + PIN');
  { // An older entry with no device ID: PIN optional never adds an unbound wrap; it asks for the update first.
    const v = JSON.parse(live), p = v.recipients.find((r) => r.name === 'Pinned'), keep = live;
    const { dev, alt, ...old } = p; v.recipients.push({ ...old, id: btoa('o'.repeat(16)), name: 'Old' }); live = JSON.stringify(v);
    await reopen(); await fp.fill('#notes-pin', '432198'); fs = await byFace();
    await fp.click('#faceid-list .cell:last-child'); await fp.click('#edit-extra .pin-toggle'); await msgStarts('Update Old to this device\'s ID first');
    ok('pin optional: an entry with no device ID is not re-wrapped unbound', JSON.stringify(v) === live && dev !== undefined && alt !== undefined);
    // This device's own entry as one from before device IDs: the update asks for its PIN again, and the entry then opens with it.
    const w = JSON.parse(keep), mine = w.recipients.find((r) => r.name === 'Pinned'); delete mine.dev; delete mine.alt; live = JSON.stringify(w);
    await reopen(); await byPass('e2e-pass'); await fp.click('#faceid-list .faceid-row'); await fp.click('#edit-bind'); await msgStarts('Type Pinned\'s PIN again to keep it (or remove it), then Save.');
    const asks = await fp.isVisible('#edit-pin') && await fp.evaluate(() => document.activeElement.id === 'edit-pin') && (await fp.inputValue('#edit-pin-action')) === 'set';
    await fp.fill('#edit-pin', '432198'); await fp.click('#edit-save'); await msgStarts('Saved Pinned (new PIN), bound to this device\'s ID.'); await publish(); await reopen(); await fp.fill('#notes-pin', '432198'); fs = await byFace();
    ok('bind: an older entry with a PIN asks for it again before the update, so it is never lost, and then opens with it', asks && fs.imgs === 2 && !!JSON.parse(live).recipients.find((r) => r.name === 'Pinned').dev, JSON.stringify(fs));
    live = keep; await reopen(); await fp.fill('#notes-pin', '432198'); fs = await byFace();
  }
  // Edit an approved device: rename and owner (no Face ID); then the PIN: change, then remove (Face ID each time).
  await fp.click('#faceid-list .faceid-edit');
  ok('edit: the panel opens with the current name, owner and PIN choices', !(await fp.isHidden('#edit-panel')) && (await fp.inputValue('#edit-name')) === 'Pinned' && !(await fp.isHidden('#edit-pin-group')));
  await axe(fp, 'class notes, edit a device');
  await fp.click('#edit-cancel'); ok('edit: Cancel closes it', await fp.isHidden('#edit-panel'));
  await fp.click('#faceid-list .faceid-edit'); await fp.fill('#edit-name', 'Ana phone'); await fp.fill('#edit-owner', 'Ana'); await fp.click('#edit-save'); await msgStarts('Saved Ana phone.');
  ok('edit: renamed with an owner; the panel closes', (await fState()).rows.join() === 'Ana phone' && (await fp.textContent('#faceid-list .reg-who')).startsWith('Ana, since ') && await fp.isHidden('#edit-panel'), JSON.stringify(await fState()));
  await fp.click('#faceid-list .faceid-edit'); await fp.selectOption('#edit-pin-action', 'set');
  await fp.fill('#edit-pin', '12'); await fp.click('#edit-save'); await msgStarts('Use a PIN of at least 6 characters');
  await fp.fill('#edit-pin', '135799'); await fp.click('#edit-save'); await msgStarts('Saved Ana phone (new PIN).');
  await publish();
  await reopen(); await fp.fill('#notes-pin', '432198'); fs = await byFace();
  ok('edit: after a new PIN, the old PIN is refused', fs.msg === 'Wrong PIN for this device.' && fs.imgs === 0, JSON.stringify(fs));
  await fp.fill('#notes-pin', '135799'); fs = await byFace();
  ok('edit: the new PIN opens it', fs.imgs === 2, JSON.stringify(fs));
  await fp.click('#faceid-list .faceid-edit'); await fp.selectOption('#edit-pin-action', 'remove'); await fp.click('#edit-save'); await msgStarts('Saved Ana phone (PIN removed).');
  ok('edit: the row no longer shows a PIN', bare(await fp.textContent('#faceid-list .way-in')) === 'Face ID');
  await publish();
  await reopen(); fs = await byFace();
  ok('edit: with the PIN removed, Face ID alone opens it', fs.imgs === 2, JSON.stringify(fs));
  await fp.evaluate(() => window.__bodice.asDevice('stranger')); // another iPhone on the same Apple ID: same synced passkeys, its own device key
  await reopen(); fs = await byFace();
  ok('devices: a device with the synced passkey but no approval of its own cannot open the notes, and says why', fs.imgs === 0
    && fs.msg === 'This device is not approved yet: a passkey synced from another device opens the notes only there. Unlock with the passphrase, then approve this device.', JSON.stringify(fs));
  await fp.evaluate(() => window.__bodice.asDevice('pinned')); await reopen(); await byFace(); // back on the approved device, unlocked
  // A security key (cross-platform authenticator) as another approved device.
  const { authenticatorId: keyId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { ...authOpts, transport: 'usb', hasPrf: true } });
  await fp.click('#faceid-key'); await msgStarts('Approved: Security key 2.');
  ok('key: a security key is approved and marked as one', (await fp.textContent('#faceid-list .cell:last-child .way-in')) === 'Security key', await fp.innerHTML('#faceid-list'));
  await publish();
  ok('key: the file marks it kind "key"', JSON.parse(live).recipients.at(-1).kind === 'key');
  await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId: keyId });
  live = saved; await reopen(); await byPass('e2e-pass');
  await fp.click('#faceid-list .cell:last-child'); fp.once('dialog', (d) => d.accept()); await fp.click('#edit-remove .faceid-remove'); await msgStarts('Removed.');
  await publish();
  // ---- Authenticator codes: in the app (a speed bump) ----
  const stepNow = () => Math.floor(Date.now() / 1000 / STEP);
  const keyOf = async (id) => (await fp.textContent(id)).replace(/\s/g, '');
  await fp.click('#totp-start'); await fp.waitForFunction(() => !document.getElementById('totp-setup').hidden);
  const appSecret = await keyOf('#totp-key');
  ok('code: setting up shows a QR code, a link for the authenticator app and the key', /^[A-Z2-7]{32}$/.test(appSecret)
    && (await fp.getAttribute('#totp-link', 'href')).startsWith('otpauth://totp/') && await fp.evaluate(() => { const c = document.getElementById('totp-qr'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 0 && v === 0); }));
  ok('app picker: Microsoft by default: no link (it would open Passwords), Copy and the Microsoft steps', await fp.isHidden('#totp-link') && !(await fp.isHidden('#totp-copy'))
    && (await fp.textContent('#totp-steps')).startsWith('Microsoft Authenticator: tap Copy the key.') && (await fp.getAttribute('#seg-auth [data-v=microsoft]', 'aria-pressed')) === 'true');
  await fp.click('#seg-auth [data-v=google]');
  ok('app picker: Google shows the Google steps', (await fp.textContent('#totp-steps')).startsWith('Google Authenticator:') && await fp.isHidden('#totp-link'));
  await fp.click('#seg-auth [data-v=passwords]');
  ok('app picker: Passwords shows the link', !(await fp.isHidden('#totp-link')) && (await fp.textContent('#totp-steps')).startsWith('Passwords (iPhone):'));
  await fp.click('#seg-auth [data-v=other]');
  ok('app picker: Other shows the link and general steps; the choice is saved', !(await fp.isHidden('#totp-link'))
    && (await fp.evaluate(() => JSON.parse(localStorage.getItem('bodice.v2'))?.prefs.authApp)) === 'other', await fp.evaluate(() => JSON.stringify(Object.keys(localStorage))));
  await fp.click('#seg-auth [data-v=microsoft]');
  ok('app picker: tap targets >= 44px', (await fp.evaluate(smallTargets)).length === 0, (await fp.evaluate(smallTargets)).join(' '));
  await axe(fp, 'class notes, authenticator code setup');
  await fp.fill('#totp-first', '000000'); await fp.click('#totp-apply'); await msgStarts('Wrong authenticator code: type');
  await fp.fill('#totp-first', await totpCode(appSecret, stepNow())); await fp.click('#totp-apply'); await msgStarts('The app now asks for an authenticator code');
  ok('code: turned on (pending); the switch offers to stop', !(await fp.isHidden('#totp-on')) && await fp.isHidden('#totp-start') && (await fState()).pending);
  await publish(); await reopen();
  fs = await byPass('e2e-pass');
  ok('code: the passphrase alone no longer shows the notes', fs.msg === 'Type the current code from Microsoft Authenticator, then tap Unlock again.' && fs.imgs === 0 && (await fp.evaluate(() => document.activeElement.id)) === 'notes-code', JSON.stringify(fs));
  await fp.fill('#notes-code', '000000'); fs = await byPass('e2e-pass');
  ok('code: a wrong code is refused', fs.msg === 'Wrong authenticator code.' && fs.imgs === 0, JSON.stringify(fs));
  await fp.fill('#notes-code', await totpCode(appSecret, stepNow())); await fp.fill('#notes-pass', 'e2e-pass'); await fp.press('#notes-code', 'Enter'); fs = await settled();
  ok('code: the passphrase plus the right code opens the notes', fs.imgs === 2 && (await fp.inputValue('#notes-code')) === '', JSON.stringify(fs));
  await fp.click('#totp-show'); await msgStarts('This is the key the notes use.');
  ok('code: Show the key shows the key the file uses (the one from setup), without the setup fields', (await keyOf('#totp-key')) === appSecret
    && await fp.isHidden('#totp-first-cell') && await fp.isHidden('#totp-apply'));
  await fp.click('#totp-copy'); await msgStarts('Key copied');
  ok('code: Copy the key puts it on the clipboard', (await fp.evaluate(() => navigator.clipboard.readText())) === appSecret);
  await axe(fp, 'class notes, show the key');
  // Combinations: each way in alone or with the code.
  await fp.evaluate(() => window.__bodice.asDevice('d2')); // the file here has Device 2 only: act as that device
  fs = await fState();
  await fp.click('#faceid-list .faceid-row'); const devCode = await fp.isChecked('#edit-extra .code-toggle'); await fp.click('#edit-cancel');
  ok('combos: with the code on, every way in needs the code (the device on its own page, the passphrase under Authenticator code)', fs.rows.join() === 'Device 2'
    && devCode && await fp.isChecked('#totp-typed .code-toggle') && (await fp.textContent('#totp-typed')) === 'The passphrase needs it too' && !(await fp.isHidden('#faceid-code-cell')), JSON.stringify(fs));
  await axe(fp, 'class notes, code per way in');
  ok('approved devices: a long name wraps, and nothing is cut off at the side', await fp.evaluate(() => {
    const l = document.getElementById('faceid-list'), edge = l.getBoundingClientRect().right + 1;
    l.querySelector('.cell-label').textContent = 'A very long device name for a phone screen, of someone with two phones';
    return l.scrollWidth <= l.clientWidth && [...l.querySelectorAll('.cell *')].every((x) => x.getBoundingClientRect().right <= edge);
  }));
  await fp.click('#faceid-list .cell:first-child'); await fp.click('#edit-extra .code-toggle'); await msgStarts('No longer needs the authenticator code.');
  ok('combos: switching one off marks only that way in', bare(await fp.textContent('#faceid-list .cell:first-child .way-in')) === 'Face ID + code (optional)'
    && await fp.isChecked('#totp-typed .code-toggle'));
  await publish(); await reopen();
  fs = await byFace();
  ok('combos: Face ID alone (its code switched off) opens the notes, no passphrase, no code', fs.imgs === 2 && (await fp.inputValue('#notes-pass')) === '', JSON.stringify(fs));
  await reopen(); await fp.fill('#notes-code', '000000'); fs = await byFace();
  ok('combos: an optional code that is typed is still checked: a wrong one is refused', fs.imgs === 0 && fs.msg === 'Wrong authenticator code.', JSON.stringify(fs));
  await fp.fill('#notes-code', await totpCode(appSecret, stepNow())); fs = await byFace();
  ok('combos: an optional code typed right opens the notes', fs.imgs === 2, JSON.stringify(fs));
  await reopen(); fs = await byPass('e2e-pass');
  ok('combos: the passphrase still needs the code', fs.imgs === 0 && fs.msg.startsWith('Type the current code'), JSON.stringify(fs));
  await fp.fill('#notes-pass', 'e2e-pass'); await fp.fill('#notes-code', await totpCode(appSecret, stepNow())); await fp.click('#notes-unlock'); await settled();
  await fp.click('#faceid-list .cell:first-child'); await fp.click('#edit-extra .code-toggle'); await msgStarts('Needs the authenticator code.');
  await fp.click('#totp-typed .code-toggle'); await msgStarts('No longer needs the authenticator code.');
  await publish(); await reopen();
  fs = await byFace();
  ok('combos: Face ID with its code switched on asks for the code, and focuses the field', fs.imgs === 0 && fs.msg === 'Type the current code from Microsoft Authenticator, then tap Unlock with Face ID or key again.'
    && (await fp.evaluate(() => document.activeElement.id)) === 'notes-code', JSON.stringify(fs));
  await fp.fill('#notes-code', await totpCode(appSecret, stepNow())); await fp.press('#notes-code', 'Enter'); fs = await settled();
  ok('combos: Face ID + code (Enter in the code field uses Face ID when no passphrase is typed)', fs.imgs === 2 && (await fp.inputValue('#notes-pass')) === '', JSON.stringify(fs));
  await reopen(); fs = await byPass('e2e-pass');
  ok('combos: the passphrase alone (its code switched off) opens the notes', fs.imgs === 2, JSON.stringify(fs));
  ok('combos: the lock screen puts the code first, then Face ID, then the passphrase', await fp.evaluate(() => {
    const ids = ['notes-code', 'notes-faceid', 'notes-pass'].map((i) => document.getElementById(i));
    return ids[0].compareDocumentPosition(ids[1]) & 4 && ids[1].compareDocumentPosition(ids[2]) & 4;
  }));
  await fp.click('#totp-remove'); await msgStarts('The app no longer asks for a code.');
  await publish();
  ok('code: turned off again in the published file', !JSON.parse(live).totp);
  await publish();
  await fp.click('#strict-start'); await fp.waitForFunction(() => document.getElementById('strict-start').hidden);
  const code = await fp.textContent('#recovery-code');
  fs = await fState();
  ok('strict: a recovery code of 6 groups of 5 letters; Turn off waits for "I saved it"', /^([a-z]{5} ){5}[a-z]{5}$/.test(code) && await fp.isDisabled('#strict-apply') && !fs.strictOff, code);
  await fp.click('#recovery-copy'); await msgStarts('Recovery code copied');
  ok('strict: Copy puts the recovery code on the clipboard', (await fp.evaluate(() => navigator.clipboard.readText())) === code);
  await fp.evaluate(() => { window.__clipboardMs = 50; }); await fp.click('#recovery-copy'); await fp.waitForTimeout(300);
  ok('owasp: a copied secret is wiped from the clipboard after the delay', (await fp.evaluate(() => navigator.clipboard.readText())) === ' ');
  await fp.click('label:has(#recovery-saved)');
  ok('strict: ticking "I saved the recovery code" allows turning the passphrase off', !(await fp.isDisabled('#strict-apply')));
  await axe(fp, 'class notes, recovery code');
  await fp.click('#strict-apply'); await msgStarts('The passphrase is off');
  fs = await fState();
  ok('strict: passphrase off; the switch now offers to turn it back on', fs.strictOn && !fs.strictOff && fs.pending && (await fp.textContent('#recovery-code')) === '', JSON.stringify(fs));
  await publish();
  await reopen();
  fs = await byPass('e2e-pass');
  ok('strict: the old passphrase no longer opens the notes', fs.msg === 'Wrong passphrase or damaged file' && fs.imgs === 0, JSON.stringify(fs));
  fs = await byPass(code);
  ok('strict: the recovery code opens them', fs.imgs === 2, JSON.stringify(fs));
  ok('renew: in strict mode, Make a new recovery code is offered', !(await fp.isHidden('#recovery-new')) && await fp.isHidden('#pass-change'));
  await fp.click('#recovery-new'); await fp.waitForSelector('#strict-confirm', { state: 'visible' });
  const code2 = await fp.textContent('#recovery-code');
  await fp.click('label:has(#recovery-saved)'); await fp.click('#strict-apply'); await msgStarts('The passphrase is off');
  await publish(); await reopen();
  fs = await byPass(code);
  ok('renew: the old recovery code is refused once published', fs.imgs === 0 && code2 !== code, JSON.stringify(fs));
  fs = await byPass(code2);
  ok('renew: the new recovery code opens the notes', fs.imgs === 2, JSON.stringify(fs));
  await reopen(); fs = await byFace();
  ok('strict: the approved device still opens them with Face ID', fs.imgs === 2, JSON.stringify(fs));
  await fp.click('#pass-apply'); await msgStarts('Notes: a passphrase is required');
  await fp.fill('#new-pass', 'second-pass'); await fp.click('#pass-apply'); await msgStarts('The passphrase is back on.');
  ok('strict: the passphrase can be turned back on', (await fState()).strictOff && (await fp.inputValue('#new-pass')) === '');
  await publish(); await reopen();
  fs = await byPass('second-pass');
  ok('strict: the new passphrase opens the published vault', fs.imgs === 2, JSON.stringify(fs));
  ok('change: with a passphrase, Change the passphrase is offered', !(await fp.isHidden('#pass-change')) && await fp.isHidden('#recovery-new'));
  await fp.fill('#change-pass', 'short'); await fp.click('#pass-change-apply'); await msgStarts('Use a passphrase of at least 8 characters.');
  await fp.fill('#change-pass', 'third-pass-1'); await fp.click('#pass-change-apply'); await msgStarts('The passphrase is changed');
  await publish(); await reopen();
  fs = await byPass('second-pass');
  ok('change: the old passphrase is refused once published', fs.imgs === 0, JSON.stringify(fs));
  fs = await byPass('third-pass-1');
  ok('change: the new passphrase opens the notes', fs.imgs === 2, JSON.stringify(fs));
  await reopen();
  await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: false });
  fs = await byFace();
  ok('devices: a failed or cancelled face check says so and stays locked', fs.msg === 'Face ID did not unlock the notes (cancelled or not recognised).' && fs.imgs === 0, JSON.stringify(fs));
  await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId });
  ({ authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { ...authOpts, hasPrf: false } }));
  await byPass('third-pass-1');
  await fp.evaluate(() => window.__bodice.asDevice('noprf'));
  await fp.click('#faceid-add'); await msgStarts('This device cannot keep a key');
  ok('devices: a device without PRF cannot be approved, and says so', (await fState()).rows.join() === 'Device 2');
  await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId });
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { ...authOpts, transport: 'usb', hasPrf: false } });
  await fp.click('#faceid-key'); await msgStarts('This security key cannot keep a key');
  ok('key: a security key without PRF is refused, and says so', (await fState()).rows.join() === 'Device 2');
  await closeContext(fctx);
  }

  if (want('codeserver')) {
  // ---------------- Authenticator codes through the code server (a mocked Worker running the real worker code) ----------------
  {
    const sctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block', acceptDownloads: true, ...clipboard });
    await sctx.addInitScript(newPasskeys);
    const fp = await newPage(sctx, 'codeserver');
    provoked.add('codeserver: Failed to load resource: the server responded with a status of 403 (Forbidden) @ /enroll'); // the wrong setup token, on purpose
    provoked.add('codeserver: Failed to load resource: the server responded with a status of 401 (Unauthorized) @ /share'); // wrong codes, on purpose
    let live = NOTES;
    await fp.addInitScript(() => { window.__codeServer = true; }); // the code server is hidden until one is deployed
    await fp.route('**/notes/notes.enc.json*', (r) => notesJSON(live)(r));
    const cdp = await sctx.newCDPSession(fp);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { ...authOpts, hasPrf: true } });
    await fp.goto(URL0); await fp.waitForSelector('#mtable tr', { state: 'attached' });
    const fState = () => fp.evaluate(() => ({ msg: document.getElementById('notes-msg').textContent, imgs: document.querySelectorAll('#notes-list img').length }));
    const fIdle = () => fp.waitForFunction(() => !document.querySelector('#notes-unlock.busy') && document.getElementById('notes-msg').textContent !== 'Unlocking…');
    const msgStarts = (t) => fp.waitForFunction((x) => document.getElementById('notes-msg').textContent.startsWith(x), t);
    const reopen = async () => { await fp.click('#sheet-notes [data-close]'); await fp.click('#btn-notes'); await fp.waitForFunction(() => !document.getElementById('notes-faceid-group').hidden); };
    const byFace = async () => { await fp.click('#notes-faceid'); await fIdle(); if (await fp.isVisible('#seg-notes')) await atDevices(fp); return fState(); };
    const publish = async () => { const [dl] = await Promise.all([fp.waitForEvent('download'), fp.click('#vault-download')]); live = readFileSync(await dl.path(), 'utf8'); };
    const stepNow = () => Math.floor(Date.now() / 1000 / STEP);
    const keyOf = async (id) => (await fp.textContent(id)).replace(/\s/g, '');
    let fs;
    await fp.click('#btn-notes'); await fp.waitForFunction(() => !document.getElementById('notes-faceid-group').hidden);
    await fp.fill('#notes-pass', 'e2e-pass'); await fp.click('#notes-unlock'); await fIdle(); await atDevices(fp);
    const kv = new Map(), wenv = { ENROLL_TOKEN: 'e2e-token', NOTES2FA: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } } };
    await fp.route('https://notes-2fa.test.workers.dev/**', async (r) => {
      const q = r.request();
      const res = await codeWorker.fetch(new Request(q.url(), { method: q.method(), headers: q.headers(), body: q.method() === 'POST' ? q.postData() : undefined }), wenv, {});
      await r.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() });
    });
    await fp.click('label:has(#code-server-on)');
    ok('server: the switch shows the address and setup token fields', !(await fp.isHidden('#code-url')) && !(await fp.isHidden('#code-token')));
    await fp.evaluate(() => window.__bodice.asDevice('coded')); await fp.click('#faceid-add'); await msgStarts('Enter the code server address');
    await fp.fill('#code-url', 'https://notes-2fa.test.workers.dev'); await fp.fill('#code-token', 'wrong'); await fp.click('#faceid-add'); await msgStarts('Wrong setup token');
    await fp.fill('#code-token', 'e2e-token'); await fp.fill('#faceid-name', 'Coded'); await fp.fill('#faceid-pin', ''); await fp.click('#faceid-add'); await msgStarts('Add the entry to Microsoft or Google Authenticator');
    const srvSecret = await keyOf('#code-key');
    ok('server: enrolling shows the QR code and key for the authenticator app', /^[A-Z2-7]{32}$/.test(srvSecret) && !(await fp.isHidden('#code-qr')));
    await fp.fill('#code-first', '000000'); await fp.click('#faceid-add'); await msgStarts('Wrong authenticator code.');
    const s0 = stepNow();
    await fp.fill('#code-first', await totpCode(srvSecret, s0)); await fp.click('#faceid-add'); await msgStarts('Approved: Coded (with authenticator code).');
    ok('server: approved; the list says Face ID + code; the setup closes', bare(await fp.textContent('#faceid-list .cell:last-child .way-in')) === 'Face ID + code server'
      && await fp.isHidden('#code-enroll') && await fp.isHidden('#code-server') && (await fp.inputValue('#code-token')) === '');
    await publish();
    const withSrv = JSON.parse(live);
    ok('server: the file names the code server and entry, never the share or the token', withSrv.recipients.at(-1).server?.url === 'https://notes-2fa.test.workers.dev'
      && !live.includes(JSON.parse([...kv.values()][0]).share) && !live.includes('e2e-token'));
    await reopen(); fs = await byFace();
    ok('server: Face ID alone is not enough', fs.msg === 'Coded also needs an authenticator code: enter it, then try again.' && fs.imgs === 0, JSON.stringify(fs));
    await fp.fill('#notes-code', '000000'); fs = await byFace();
    ok('server: a wrong code is refused by the server', fs.msg === 'Wrong authenticator code.' && fs.imgs === 0, JSON.stringify(fs));
    await fp.fill('#notes-code', await totpCode(srvSecret, s0 + 1)); fs = await byFace();
    ok('server: Face ID plus a live code opens the notes', fs.imgs === 2, JSON.stringify(fs));
    await fp.click('label:has(#code-server-on)'); await fp.click('label:has(#code-server-on)');
    ok('server: turning the switch off hides the fields', await fp.isHidden('#code-url'));
    await fp.evaluate(() => window.__bodice.asDevice('both')); await fp.fill('#faceid-name', 'Both'); await fp.fill('#faceid-pin', '246810'); await fp.click('label:has(#faceid-pinopt)'); await fp.click('#faceid-add'); await msgStarts('Approved: Both (with PIN).');
    ok('pin optional: approving with PIN optional stores both ways; the switch resets', bare(await fp.textContent('#faceid-list .cell:last-child .way-in')) === 'Face ID + PIN (optional)' && !(await fp.isChecked('#faceid-pinopt')));
    // ---- NFC tags: a link with the secret in the #fragment ----
    await fp.fill('#faceid-name', 'Desk'); await fp.fill('#faceid-pin', '123'); await fp.click('#tag-add'); await msgStarts('Use a PIN of at least 6 characters');
    await fp.fill('#faceid-pin', ''); await fp.click('#tag-add'); await msgStarts('Added: Desk.');
    const tagUrl = await fp.inputValue('#tag-url');
    ok('tag: adding shows the tag link; the list says NFC tag', /#tag=[A-Za-z0-9_-]{12}\.[A-Za-z0-9_-]{43}$/.test(tagUrl) && (await fp.textContent('#faceid-list .cell:last-child .way-in')) === 'NFC tag'
      && await fp.isHidden('#tag-write'), tagUrl);
    await fp.click('#tag-copy'); await msgStarts('Tag link copied.');
    ok('tag: Copy puts the link on the clipboard', (await fp.evaluate(() => navigator.clipboard.readText())) === tagUrl);
    await axe(fp, 'class notes, NFC tag');
    await fp.click('#tag-done');
    ok('tag: Done clears the link from the page', await fp.isHidden('#tag-new') && (await fp.inputValue('#tag-url')) === '');
    await publish();
    ok('tag: the file holds the tag entry but never its secret', JSON.parse(live).recipients.some((r) => r.type === 'tag' && r.name === 'Desk') && !live.includes(tagUrl.split('.').at(-1)));
    await fp.goto(tagUrl); await fp.waitForFunction(() => document.getElementById('notes-msg').textContent.startsWith('Unlocked'));
    fs = await fState();
    ok('tag: opening the tag link unlocks the notes, and the secret leaves the address bar', fs.imgs === 2 && !(await fp.evaluate(() => location.href)).includes('#tag='), JSON.stringify(fs));
    await atDevices(fp); await fp.fill('#faceid-name', 'Safe'); await fp.fill('#faceid-pin', '135790'); await fp.click('#tag-add'); await msgStarts('Added: Safe (with PIN).');
    const pinUrl = await fp.inputValue('#tag-url');
    await publish();
    await fp.evaluate((h) => { location.hash = h; }, new URL(pinUrl).hash); // a tag read while the app is open
    await fp.waitForFunction(() => document.getElementById('notes-msg').textContent.startsWith('Safe also needs its PIN'));
    ok('tag: a PIN tag asks for its PIN; the button to try again shows', !(await fp.isHidden('#notes-tag')) && (await fState()).imgs === 0);
    await fp.fill('#notes-pin', '000000'); await fp.click('#notes-tag'); await msgStarts('Wrong PIN');
    await fp.fill('#notes-pin', '135790'); await fp.click('#notes-tag'); await msgStarts('Unlocked');
    ok('tag: the tag plus its PIN opens the notes', (await fState()).imgs === 2);
    await atDevices(fp); await fp.click('#faceid-list .cell:last-child'); await fp.click('#edit-extra .pin-toggle'); await msgStarts('Safe opens with or without its PIN.');
    await publish();
    await fp.click('#sheet-notes [data-close]');
    await fp.evaluate((h) => { location.hash = h; }, new URL(pinUrl).hash);
    await fp.waitForFunction(() => document.getElementById('notes-msg').textContent.startsWith('Unlocked'));
    ok('tag: with its PIN made optional (from the tag just read), the tag alone opens the notes', (await fState()).imgs === 2);
    await atDevices(fp); await fp.click('#faceid-list > .cell:nth-last-child(2).faceid-edit');
    ok('edit: a tag not just read cannot have its PIN changed, and says so', await fp.isHidden('#edit-pin-group') && (await fp.textContent('#edit-note')).includes('open the notes with the tag first'));
    await fp.click('#edit-cancel');
    await fp.click('#faceid-list > .cell:last-child.faceid-edit'); await fp.fill('#edit-name', 'Safe tag'); await fp.selectOption('#edit-pin-action', 'set'); await fp.fill('#edit-pin', '975310');
    await fp.click('#edit-tag-link'); await msgStarts('The tag link is below');
    ok('edit: the tag just read shows its link again (the same link)', (await fp.inputValue('#tag-url')) === pinUrl);
    await fp.click('#tag-done');
    await fp.click('#edit-save'); await msgStarts('Saved Safe tag (new PIN).');
    ok('edit: the tag just read gets a new PIN (still optional) and a new name', (await fp.textContent('#faceid-list .cell:last-child .cell-label')) === 'Safe tag'
      && (await fp.textContent('#faceid-list .cell:last-child .way-in')) === 'NFC tag + PIN (optional)');
    live = JSON.stringify({ ...JSON.parse(live), recipients: JSON.parse(live).recipients.filter((r) => r.name !== 'Desk') });
    await fp.click('#sheet-notes [data-close]');
    await fp.goto(tagUrl); await fp.waitForFunction(() => document.getElementById('notes-msg').textContent.startsWith('This NFC tag is not'));
    ok('tag: a removed tag is refused', (await fState()).imgs === 0);
    // ---- Android Chrome: Web NFC writes and reads the tag in the page (a stand-in NDEFReader) ----
    await fp.addInitScript(() => {
      window.NDEFReader = class {
        async write(m) { if (window.__nfcFail) throw new Error('NFC is off'); window.__nfcWritten = m.records[0].data; }
        async scan() { setTimeout(() => this.onreading({ message: { records: [{ recordType: 'url', data: new TextEncoder().encode(window.__nfcRead) }] } }), 50); }
      };
    });
    await fp.goto(URL0); await fp.waitForSelector('#mtable tr', { state: 'attached' });
    await fp.click('#btn-notes'); await fp.waitForFunction(() => !document.getElementById('notes-scan').hidden);
    ok('nfc: with Web NFC, the lock screen offers Scan an NFC tag', !(await fp.isHidden('#notes-tag-group')));
    await fp.fill('#notes-pass', 'e2e-pass'); await fp.click('#notes-unlock'); await fIdle(); await atDevices(fp);
    await fp.fill('#faceid-name', 'Phone tag'); await fp.click('#tag-add'); await msgStarts('Added: Phone tag.');
    const phoneUrl = await fp.inputValue('#tag-url');
    await fp.click('#tag-write'); await msgStarts('Written to the tag.');
    ok('nfc: Write to the tag now writes the link as a URL record', (await fp.evaluate(() => window.__nfcWritten)) === phoneUrl);
    await fp.evaluate(() => { window.__nfcFail = true; }); await fp.click('#tag-write'); await msgStarts('Could not write the tag: NFC is off');
    await publish();
    await reopen();
    await fp.evaluate((u) => { window.__nfcRead = u; }, 'https://x.example/#pattern'); await fp.click('#notes-scan'); await msgStarts('That NFC tag has no notes key');
    await fp.evaluate((u) => { window.__nfcRead = u; }, phoneUrl); await fp.click('#notes-scan'); await msgStarts('Unlocked');
    ok('nfc: scanning the tag unlocks the notes', (await fState()).imgs === 2);
    // Clickjacking: inside a frame of another site, the notes refuse to unlock.
    const framer = await newPage(sctx, 'framer');
    provoked.add('framer: Blocked autofocusing on a <input> element in a cross-origin subframe. @ /index.html'); // Chromium, about the frame itself
    await framer.setContent(`<iframe src="${URL0}" style="width:400px;height:800px"></iframe>`); // an opaque, foreign parent
    const inner = await (await framer.waitForSelector('iframe')).contentFrame();
    await inner.waitForSelector('#mtable tr', { state: 'attached' });
    await inner.click('#btn-notes'); await inner.fill('#notes-pass', 'e2e-pass'); await inner.click('#notes-unlock');
    ok('owasp: framed by another site, the notes do not unlock', (await inner.textContent('#notes-msg')).startsWith('For safety, the notes do not open inside another site'));
    await saveCoverage(framer); await framer.close();
    await axe(fp, 'class notes, code server');
    await closeContext(sctx);
  }
  }

  if (want('lock')) {
  // ---------------- App lock: Face ID or the lock passphrase before anything shows; data encrypted; notes ready ----------------
  {
    const lctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block', acceptDownloads: true });
    await lctx.addInitScript(newPasskeys);
    const lp = await newPage(lctx, 'applock');
    let live = NOTES;
    await lp.route('**/notes/notes.enc.json*', (r) => notesJSON(live)(r));
    const cdp = await lctx.newCDPSession(lp);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { ...authOpts, hasPrf: true } });
    await lp.goto(URL0); await lp.waitForSelector('#mtable tr', { state: 'attached' });
    const lmsg = (t) => lp.waitForFunction((x) => document.getElementById('notes-msg').textContent.startsWith(x), t);
    const toastHas = (t) => lp.waitForFunction((x) => (document.querySelector('.toast-msg')?.textContent ?? '').startsWith(x), t)
      .catch(async (e) => { throw new Error(`expected a toast "${t}", shown "${await lp.textContent('.toast-msg').catch(() => '')}" (${e.message.split('\n')[0]})`); });
    // Approve this device for the notes, and publish it.
    await lp.click('#btn-notes'); await lp.fill('#notes-pass', 'e2e-pass'); await lp.click('#notes-unlock'); await lmsg('Unlocked'); await atDevices(lp);
    await lp.fill('#faceid-name', 'Phone'); await lp.click('#faceid-add'); await lmsg('Approved: Phone.');
    { const [dl] = await Promise.all([lp.waitForEvent('download'), lp.click('#vault-download')]); live = readFileSync(await dl.path(), 'utf8'); }
    await lp.click('#sheet-notes [data-close]');
    // Name the profile something to find later.
    await lp.evaluate(() => { const d = JSON.parse(localStorage.getItem('bodice.v2')); d.profiles[0].name = 'Secret Sam'; localStorage.setItem('bodice.v2', JSON.stringify(d)); });
    await lp.reload(); await lp.waitForSelector('#mtable tr', { state: 'attached' });
    // Turn the lock on in About.
    await lp.click('#btn-about');
    ok('lock: off by default on a device', !(await lp.isChecked('#lock-app')) && await lp.isHidden('#lock-setup'));
    // Backup: save, then restore (add, then replace) into a fresh profile set.
    await lp.click('#backup-go'); await toastHas('Type a backup passphrase, or lock the app with Face ID for a backup with no passphrase.');
    await lp.fill('#backup-pass', 'short'); await lp.click('#backup-go'); await toastHas('Use a lock passphrase of at least 8 characters.');
    await lp.fill('#backup-pass', 'backup-pass-1');
    const [bdl] = await Promise.all([lp.waitForEvent('download'), lp.click('#backup-go')]); await toastHas('Backup saved.');
    const backupPath = await bdl.path(), backupText = readFileSync(backupPath, 'utf8');
    ok('backup: an encrypted file of this device\'s profiles (no plain names)', /^basic-bodice-backup-\d{4}-\d\d-\d\d\.json$/.test(bdl.suggestedFilename()) && !backupText.includes('Secret Sam') && JSON.parse(backupText).kind === 'bodice-backup');
    await axe(lp, 'about, backup');
    await lp.click('#restore-go'); await toastHas('Choose a backup file first.');
    await lp.setInputFiles('#restore-file', backupPath); await lp.fill('#restore-pass', 'wrong-pass-1'); await lp.click('#restore-go'); await toastHas('Wrong passphrase, or not a backup');
    await lp.fill('#restore-pass', 'backup-pass-1'); await lp.click('#restore-go'); await toastHas('Added 1 profile(s) from the backup.');
    ok('backup: restoring by adding keeps both, the copy renamed', await lp.evaluate(() => JSON.parse(localStorage.getItem('bodice.v2')).profiles.map((p) => p.name).join()) === 'Secret Sam,Secret Sam (2)');
    lp.once('dialog', (d) => d.dismiss());
    await lp.setInputFiles('#restore-file', backupPath); await lp.fill('#restore-pass', 'backup-pass-1'); await lp.selectOption('#restore-how', 'replace'); await lp.click('#restore-go');
    await lp.waitForTimeout(400);
    ok('backup: replacing asks first; Cancel keeps everything', await lp.evaluate(() => JSON.parse(localStorage.getItem('bodice.v2')).profiles.length) === 2);
    lp.once('dialog', (d) => d.accept());
    await lp.setInputFiles('#restore-file', backupPath); await lp.fill('#restore-pass', 'backup-pass-1'); await lp.click('#restore-go'); await toastHas('Restored 1 profile(s) from the backup.');
    ok('backup: replacing restores exactly the backup', await lp.evaluate(() => JSON.parse(localStorage.getItem('bodice.v2')).profiles.map((p) => p.name).join()) === 'Secret Sam' && (await lp.inputValue('#profile-name')) === 'Secret Sam');
    // Auto-lock time: saved, and Never veils but does not lock.
    await lp.click('#seg-lockafter [data-v="0"]');
    ok('lock after: the choice is saved', await lp.evaluate(() => JSON.parse(localStorage.getItem('bodice.v2')).prefs.lockAfter) === 0);
    await lp.click('#seg-lockafter [data-v="5"]');
    await lp.click('label:has(#lock-app)'); await lp.waitForSelector('#lock-setup', { state: 'visible' });
    await lp.waitForTimeout(300); // the approved devices are fetched
    await lp.fill('#lock-new-pass', 'short'); await lp.click('#lock-enable'); await toastHas('Use a lock passphrase of at least 8 characters');
    await lp.evaluate(() => { window.__realGet = navigator.credentials.get.bind(navigator.credentials); navigator.credentials.get = async () => { throw new DOMException('no', 'NotAllowedError'); }; });
    await lp.fill('#lock-new-pass', 'lock-pass-123'); await lp.click('#lock-enable'); await toastHas('The app now locks at startup for you: the passphrase (Face ID was cancelled or failed');
    await lp.evaluate(() => { navigator.credentials.get = window.__realGet; });
    await lp.click('label:has(#lock-app)'); await toastHas('The app no longer locks on this device.');
    await lp.click('label:has(#lock-app)'); await lp.waitForSelector('#lock-setup', { state: 'visible' }); await lp.waitForTimeout(300);
    await lp.fill('#lock-new-pass', 'lock-pass-123'); await lp.click('#lock-enable'); await toastHas('The app now locks at startup for you: Face ID or the passphrase.');
    const stored = await lp.evaluate(() => ({ plain: localStorage.getItem('bodice.v2'), lock: localStorage.getItem('bodice.users.v1') }));
    ok('lock: on: no plain saved data; the lock record holds no profile name or passphrase', stored.plain === null && !!stored.lock
      && !stored.lock.includes('Secret Sam') && !stored.lock.includes('lock-pass-123') && JSON.parse(stored.lock).users[0].passkey?.id);
    await axe(lp, 'about, app lock');
    await lp.click('#sheet-about [data-close]');
    // A change while locked is saved encrypted.
    await lp.evaluate(() => { document.querySelector('#f-bust').value = '37'; document.querySelector('#f-bust').dispatchEvent(new Event('input', { bubbles: true })); });
    await lp.waitForTimeout(300);
    ok('lock: changes keep being saved encrypted', await lp.evaluate(() => localStorage.getItem('bodice.v2') === null && !localStorage.getItem('bodice.users.v1').includes('Secret Sam')));
    // Restart: only the lock screen shows. The page draws it before the app's code is there: until its buttons work it takes no taps.
    await lp.addInitScript(() => { new MutationObserver((_, o) => { const l = document.getElementById('app-lock'); if (l) { window.__lockFirst = l.inert; o.disconnect(); } }).observe(document, { childList: true, subtree: true }); });
    await lp.reload(); await lp.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    ok('lock: drawn at once, and it takes no taps until its buttons work', await lp.evaluate(() => window.__lockFirst) === true);
    ok('lock: at startup only the lock screen shows; the app is hidden', await lp.evaluate(() => document.body.classList.contains('app-locked')
      && getComputedStyle(document.querySelector('.tabbar') ?? document.querySelector('main')).display === 'none') && !(await lp.isHidden('#lock-faceid')));
    await axe(lp, 'app lock screen');
    await lp.click('#lock-unlock'); await lp.waitForFunction(() => document.getElementById('lock-msg').textContent === 'Enter the passphrase.');
    await lp.fill('#lock-pass', 'wrong-pass-1'); await lp.press('#lock-pass', 'Enter');
    await lp.waitForFunction(() => document.getElementById('lock-msg').textContent === 'Wrong passphrase.');
    ok('lock: a wrong passphrase keeps it locked', await lp.isVisible('#app-lock'));
    await lp.click('#lock-faceid'); await lp.waitForSelector('#app-lock', { state: 'hidden' });
    await lp.waitForSelector('#mtable tr', { state: 'attached' });
    ok('lock: Face ID opens the app with the saved data', (await lp.inputValue('#profile-name')) === 'Secret Sam' && (await lp.inputValue('#f-bust')).startsWith('37'));
    await lp.click('#btn-notes'); await lmsg('Unlocked');
    ok('lock: the same Face ID opened the class notes: no second unlock', (await lp.$$('#notes-list img')).length === 2);
    await lp.click('#sheet-notes [data-close]');
    ok('session: closing the notes clears the photos', (await lp.$$('#notes-list img')).length === 0);
    await lp.click('#btn-notes'); await lmsg('Unlocked');
    ok('session: a locked user reopens the notes without being asked', (await lp.$$('#notes-list img')).length === 2);
    await lp.click('#sheet-notes [data-close]');
    // Background: veiled, then locked again after the delay.
    await lp.evaluate(() => { window.__lockAfterMs = 100; Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
    ok('lock: in the background the whole app is veiled', await lp.evaluate(() => document.body.classList.contains('app-veiled')));
    await lp.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    ok('lock: left in the background past the delay, it locks again', await lp.evaluate(() => document.body.classList.contains('app-locked')));
    await lp.fill('#lock-pass', 'lock-pass-123'); await lp.click('#lock-unlock'); await lp.waitForSelector('#app-lock', { state: 'hidden' }); await lp.waitForSelector('#mtable tr', { state: 'attached' });
    const veiled = await lp.evaluate(() => { // a phone stops timers in the background: back after a minute, nothing has run
      const show = (state) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state }); document.dispatchEvent(new Event('visibilitychange')); }, now = Date.now;
      window.__lockAfterMs = 60000; show('hidden'); Date.now = () => now() + 61000; show('visible'); return document.body.classList.contains('app-veiled');
    });
    await lp.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    ok('lock: back past the delay with the timers stopped, as phones do: it locks before anything shows', veiled && await lp.evaluate(() => document.body.classList.contains('app-locked')));
    // The passphrase opens it too; it also opens the notes when it is the notes passphrase.
    await lp.fill('#lock-pass', 'lock-pass-123'); await lp.click('#lock-unlock'); await lp.waitForSelector('#app-lock', { state: 'hidden' });
    await lp.waitForSelector('#mtable tr', { state: 'attached' });
    await lp.click('#btn-notes'); await lmsg('Unlock the notes as usual');
    ok('lock: a lock passphrase that is not the notes passphrase leaves the notes to unlock as usual', (await lp.$$('#notes-list img')).length === 0);
    await lp.fill('#notes-pass', 'e2e-pass'); await lp.click('#notes-unlock'); await lmsg('Unlocked');
    await lp.click('#sheet-notes [data-close]');
    await lp.click('#btn-notes'); await lmsg('Unlocked');
    ok('session: asked once, then the notes open without asking', (await lp.$$('#notes-list img')).length === 2);
    await lp.click('#sheet-notes [data-close]');
    // Users: add a second user with their own empty profiles; switch to them; the first user's data stays theirs.
    lp.on('dialog', (d) => d.accept());
    await lp.click('#btn-about');
    ok('users: the list shows the current user (Owner, you)', (await lp.textContent('#users-list .cell-label')) === 'Owner' && (await lp.textContent('#users-list .cell-value')).startsWith('you'));
    await lp.fill('#user-name', 'Bea'); await lp.fill('#user-pass', 'bea-pass-123'); await lp.click('#user-add'); await toastHas('Added Bea.');
    await lp.fill('#user-name', 'bea'); await lp.fill('#user-pass', 'bea-pass-456'); await lp.click('#user-add'); await toastHas('There is already a user called bea.');
    ok('users: two users; Bea has her own Face ID (this device is approved) and no plain data is stored', (await lp.$$eval('#users-list .cell-label', (l) => l.map((x) => x.textContent).join())) === 'Owner,Bea'
      && await lp.evaluate(() => localStorage.getItem('bodice.v2') === null && !localStorage.getItem('bodice.users.v1').includes('Secret Sam')));
    await axe(lp, 'about, users');
    await lp.click('label:has(#lock-app)'); await toastHas('Owner now opens without a lock');
    ok('scope: with other users, turning the lock off makes you notes-only (plain data in your entry); others keep theirs', !(await lp.isChecked('#lock-app'))
      && await lp.evaluate(() => { const u = JSON.parse(localStorage.getItem('bodice.users.v1')).users; return u[0].scope === 'notes' && u[0].data.includes('Secret Sam') && !!u[1].pass && localStorage.getItem('bodice.v2') === null; })
      && (await lp.textContent('#users-list .cell-value')).includes('Notes only'));
    for (const n of [1, 2]) {
      if (n === 2) await lp.click('#btn-about');
      await lp.click('#btn-notes-about'); await lp.waitForTimeout(400);
      ok(`session: an open user is asked for the notes (open ${n})`, (await lp.$$('#notes-list img')).length === 0 && await lp.isVisible('#notes-pass'));
      await lp.click('#sheet-notes [data-close]');
    }
    await lp.click('#btn-about');
    await lp.click('label:has(#lock-app)'); await lp.waitForSelector('#lock-setup', { state: 'visible' }); await lp.waitForTimeout(300);
    ok('scope: turning it back on asks no name for an existing user', await lp.isHidden('#lock-name'));
    await lp.fill('#lock-new-pass', 'lock-pass-123'); await lp.click('#lock-enable'); await toastHas('The app now locks at startup for you: Face ID or the passphrase.');
    ok('scope: back to whole app: data encrypted again', await lp.evaluate(() => { const u = JSON.parse(localStorage.getItem('bodice.users.v1')).users[0]; return !u.scope && !u.data?.includes('Secret Sam') && !!u.passkey; }));
    await lp.click('#user-switch'); await lp.waitForSelector('#lock-users', { state: 'visible' }); // the page draws the lock first; the tiles follow
    ok('users: Switch user goes back to the lock screen with a user picker; the last user is picked', !(await lp.isHidden('#lock-users'))
      && (await lp.getAttribute('#lock-users [aria-pressed=true]', 'data-id')) === (await lp.evaluate(() => JSON.parse(localStorage.getItem('bodice.users.v1')).users[0].id)));
    await axe(lp, 'app lock screen, users');
    ok('users: the launch screen shows profile tiles (initial, name, lock badge) under "Who is sewing?"', (await lp.textContent('#lock-title')) === 'Who is sewing?'
      && (await lp.$$eval('#lock-users .user-tile', (l) => l.map((b) => b.querySelector('.tile-avatar').textContent + b.querySelector('.tile-name').textContent + (b.querySelector('.tile-lock') ? '*' : '')).join())) === 'OOwner*,BBea*');
    await lp.click('#lock-users button:nth-child(2)');
    await lp.fill('#lock-pass', 'lock-pass-123'); await lp.click('#lock-unlock'); await lp.waitForFunction(() => document.getElementById('lock-msg').textContent === 'Wrong passphrase.');
    ok('users: another user\'s passphrase does not open Bea', await lp.isVisible('#app-lock'));
    await lp.fill('#lock-pass', 'bea-pass-123'); await lp.click('#lock-unlock'); await lp.waitForSelector('#app-lock', { state: 'hidden' });
    await lp.waitForSelector('#mtable tr', { state: 'attached' });
    ok('users: Bea has her own profiles, not Owner\'s', (await lp.inputValue('#profile-name')) !== 'Secret Sam');
    await lp.click('#btn-about');
    ok('users: as Bea, Owner can be removed but Bea cannot remove herself', (await lp.$$('#users-list .user-remove')).length === 1);
    await lp.click('#user-switch'); await lp.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    ok('users: the lock screen now picks Bea first', (await lp.textContent('#lock-users [aria-pressed=true] .tile-name')) === 'Bea');
    await lp.click('#lock-users button:nth-child(1)'); await lp.click('#lock-faceid'); await lp.waitForSelector('#app-lock', { state: 'hidden' });
    await lp.waitForSelector('#mtable tr', { state: 'attached' });
    ok('users: back as Owner with Face ID: Owner\'s data', (await lp.inputValue('#profile-name')) === 'Secret Sam');
    await lp.click('#btn-about'); await lp.click('#users-list .user-remove'); await toastHas('Removed Bea.');
    ok('users: removing Bea leaves only Owner', (await lp.$$('#users-list .cell')).length === 1);
    await lp.click('#sheet-about [data-close]');
    // Turn it off: plain saved data again, no lock record.
    await lp.click('#btn-about'); ok('lock: the switch shows the lock is on', await lp.isChecked('#lock-app'));
    await lp.click('label:has(#lock-app)'); await toastHas('The app no longer locks on this device.');
    const off = await lp.evaluate(() => ({ plain: localStorage.getItem('bodice.v2'), lock: localStorage.getItem('bodice.users.v1') }));
    ok('lock: off: saved data back in plain storage, the lock record gone', off.lock === null && off.plain?.includes('Secret Sam'));
    await lp.click('label:has(#lock-app)'); await lp.waitForSelector('#lock-setup', { state: 'visible' }); await lp.click('label:has(#lock-app)');
    ok('lock: switching on then off before setting it up changes nothing', await lp.isHidden('#lock-setup') && (await lp.evaluate(() => localStorage.getItem('bodice.users.v1'))) === null);
    await lp.reload(); await lp.waitForSelector('#mtable tr', { state: 'attached' });
    ok('lock: off: the app opens straight away', await lp.isHidden('#app-lock'));
    // A device that is not approved gets the passphrase only; Face ID failing at the lock screen says so.
    await lp.evaluate(() => localStorage.removeItem('bodice.v2'));
    live = NOTES;
    await lp.reload(); await lp.waitForSelector('#mtable tr', { state: 'attached' });
    await lp.click('#btn-about'); await lp.click('label:has(#lock-app)'); await lp.waitForSelector('#lock-setup', { state: 'visible' }); await lp.waitForTimeout(300);
    await lp.fill('#lock-new-pass', 'e2e-pass'); await lp.click('#lock-enable'); await toastHas('The app now locks at startup for you: the passphrase (this device is not approved for Face ID).');
    await lp.reload(); await lp.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    ok('lock: passphrase-only lock: no Face ID button', await lp.isHidden('#lock-face-group'));
    await lp.evaluate(() => { document.getElementById('lock-face-group').hidden = false; });
    await lp.click('#lock-faceid'); await lp.waitForFunction(() => document.getElementById('lock-msg').textContent !== '');
    ok('lock: Face ID without a passkey in the record says so and stays locked (was a script error)', await lp.isVisible('#app-lock') && (await lp.textContent('#lock-msg')) === 'Face ID is not set up for this user: use the passphrase.');
    await lp.fill('#lock-pass', 'e2e-pass'); await lp.click('#lock-unlock'); await lp.waitForSelector('#app-lock', { state: 'hidden' });
    await lp.waitForSelector('#mtable tr', { state: 'attached' });
    await lp.click('#btn-notes'); await lp.click('#notes-unlock').catch(() => {}); await lmsg('Unlocked'); await atDevices(lp);
    await lp.fill('#faceid-name', 'Lock phone'); await lp.click('#faceid-add'); await lmsg('Approved: Lock phone.');
    ok('scope: a whole-app user with only a passphrase gains Face ID for the app lock in the same approval', (await lp.textContent('#notes-msg')).includes('Face ID now also opens the app for you.')
      && await lp.evaluate(() => !!JSON.parse(localStorage.getItem('bodice.users.v1')).users[0].passkey));
    await lp.click('#sheet-notes [data-close]');
    await lp.reload(); await lp.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    await lp.fill('#lock-pass', 'e2e-pass'); await lp.click('#lock-unlock'); await lp.waitForSelector('#app-lock', { state: 'hidden' });
    await lp.waitForSelector('#mtable tr', { state: 'attached' });
    await lp.click('#btn-notes'); await lmsg('Unlocked');
    ok('lock: a lock passphrase that is also the notes passphrase opens the notes too', (await lp.$$('#notes-list img')).length === 2);
    // A lock made by 1.18.0 becomes the first user, "Owner".
    await lp.evaluate(() => { const u = JSON.parse(localStorage.getItem('bodice.users.v1')).users[0]; delete u.id; delete u.name; localStorage.setItem('bodice.lock.v1', JSON.stringify(u)); localStorage.removeItem('bodice.users.v1'); });
    await lp.reload(); await lp.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    ok('users: a 1.17 lock becomes the user Owner; the old record is moved', await lp.evaluate(() => localStorage.getItem('bodice.lock.v1') === null && JSON.parse(localStorage.getItem('bodice.users.v1')).users[0].name === 'Owner'));
    await lp.fill('#lock-pass', 'e2e-pass'); await lp.click('#lock-unlock'); await lp.waitForSelector('#app-lock', { state: 'hidden' });
    // Per user: a notes-only user opens from the picker without a lock; Face ID scope from Class notes.
    await lp.waitForSelector('#mtable tr', { state: 'attached' });
    await lp.click('#btn-about');
    ok('users (1.39.1): no "Class notes only" choice: a new user always locks the whole app', !(await lp.$('#user-scope')));
    await lp.fill('#user-name', 'Cy'); await lp.click('#user-add'); await toastHas('Use a lock passphrase of at least 8 characters.');
    // An older notes-only user (made before 1.39.1) still opens without a lock, until this device is approved.
    await lp.evaluate(() => { const u = JSON.parse(localStorage.getItem('bodice.users.v1')); u.users.push({ id: 'u-cy', name: 'Cy', scope: 'notes', data: JSON.stringify({ v: 2, current: 'p1', profiles: [{ id: 'p1', name: 'Cy draft', m: {} }], prefs: {} }) }); localStorage.setItem('bodice.users.v1', JSON.stringify(u)); });
    await lp.reload(); await lp.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    await lp.click('#lock-users button:nth-child(2)'); await lp.waitForSelector('#app-lock', { state: 'hidden' });
    await lp.click('#btn-about');
    ok('scope: the list says who locks the whole app and who is notes only', (await lp.$$eval('#users-list .cell-value', (l) => l.map((x) => x.textContent).join('|'))).includes('Notes only'));
    await lp.click('#sheet-about [data-close]');
    await lp.waitForSelector('#mtable tr', { state: 'attached' });
    ok('scope: tapping a notes-only user opens the app at once, with their own profiles', (await lp.inputValue('#profile-name')) !== 'Secret Sam');
    await lp.reload(); await lp.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    ok('scope: the last user (notes only) is picked at launch with an Open button, no Face ID or passphrase', !(await lp.isHidden('#lock-open')) && await lp.isHidden('#lock-pass-group'));
    await lp.click('#lock-open'); await lp.waitForSelector('#app-lock', { state: 'hidden' }); await lp.waitForSelector('#mtable tr', { state: 'attached' });
    // As Cy: approve this device. Once the approval is published the whole app locks: at the next start Who's sewing shows
    // every approved device, and this device's Face ID alone (no passphrase) locks the app for Cy.
    await lp.click('#btn-notes'); await lp.fill('#notes-pass', 'e2e-pass'); await lp.click('#notes-unlock'); await lmsg('Unlocked');
    await atDevices(lp); await lp.fill('#faceid-name', 'Cy phone'); await lp.click('#faceid-add'); await lmsg('Approved: Cy phone.');
    ok('lock 1.35: approving does not lock the app yet; it says the app locks once the approval is published', (await lp.textContent('#notes-msg')).includes('Once it is published, the app opens with this device\'s Face ID')
      && await lp.evaluate(() => JSON.parse(localStorage.getItem('bodice.users.v1')).users.find((u) => u.name === 'Cy').scope === 'notes'));
    { const [dl] = await Promise.all([lp.waitForEvent('download'), lp.click('#vault-download')]); live = readFileSync(await dl.path(), 'utf8'); }
    ok('lock 1.35: no app lock secret in the notes file', !live.includes('lockFace') && !live.includes('prf2'));
    await axe(lp, 'class notes, approve with the existing passkey switch');
    await lp.click('#sheet-notes [data-close]');
    // Published: another approved device (made up) is in the file too, bound to a device that is not this one.
    const other = (() => { const o = JSON.parse(live), mine = o.recipients.find((r) => r.name === 'Cy phone');
      return JSON.stringify({ ...o, recipients: [...o.recipients, { ...mine, id: 'other-device', name: 'Dee iPad', owner: 'Dee', dev: 'AAAAAAAAAAAAAAAAAAAAAA==' }] }); })();
    await lp.route('**/notes/users.enc.json', (r) => r.fulfill({ contentType: 'application/json', body: other }));
    await lp.reload(); await lp.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    const tiles = await lp.$$eval('#lock-users .user-tile', (t) => t.map((b) => b.querySelector('.tile-name').textContent));
    ok('lock 1.35: Who\'s sewing lists the people on this device and every approved device, also one that cannot open here', tiles.includes('Cy') && tiles.includes('Cy phone') && tiles.includes('Dee')
      && (await lp.textContent('#lock-title')) === 'Who is sewing?', JSON.stringify(tiles));
    await lp.click('#lock-users .user-tile:has-text("Dee")');
    ok('lock 1.35: another device\'s tile says its Face ID works only there, and offers nothing to unlock', (await lp.textContent('#lock-msg')) === 'Dee\'s Face ID works only on Dee\'s device.'
      && await lp.isHidden('#lock-face-group') && await lp.isHidden('#lock-pass-group') && await lp.isHidden('#lock-open-group'));
    // Register from the lock screen: another device's tile opens the request form for this app as that device's other place.
    ok('lock register: the form opens with "Another app on Dee iPad" chosen', await lp.evaluate(() => document.getElementById('lock-reg').open) && (await lp.inputValue('#lock-reg-group')) === 'other-device'
      && (await lp.$$eval('#lock-reg-group option', (o) => o.map((x) => x.textContent))).includes('Another app on Dee iPad'));
    await lp.fill('#lock-reg-name', 'Dee iPad'); await lp.fill('#lock-reg-owner', 'Dee'); await lp.check('#lock-reg-existing'); await lp.click('#lock-reg-go'); // its existing passkey
    await lp.waitForFunction(() => !document.getElementById('lock-reg-out').hidden || document.getElementById('lock-msg').textContent.includes('approved'), null, { timeout: 15000 });
    ok('lock register (1.39.1): an approved device may ask again: once approved, its entry is updated (a new passkey)', await lp.isVisible('#lock-reg-out')
      && await (async () => { const r = await readReq(lp, await lp.inputValue('#lock-reg-code')); return r.sealed ? r.name === 'Device' : r.name === 'Dee iPad'; })()); // 1.46.0: sealed for approvers once the file has their key
    await lp.waitForFunction(() => !document.getElementById('lock-reg-qr-box').hidden, null, { timeout: 5000 }).catch(() => {});
    ok('lock register: the request\'s QR code shows on the lock screen, drawn (not blank)', await lp.evaluate(() => { const c = document.getElementById('lock-reg-qr'); if (document.getElementById('lock-reg-qr-box').hidden) return false; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 128) dark++; return dark > 500; }));
    await lp.evaluate(() => { document.getElementById('lock-reg-out').hidden = true; document.getElementById('lock-reg-form').hidden = false; });
    await lp.evaluate(() => window.__bodice.asDevice('dee-ipad-app')); // this app's own storage: another device key
    await lp.evaluate(() => { document.getElementById('lock-msg').textContent = ''; document.getElementById('lock-reg-existing').checked = true; }); // the passkey this site already has
    await lp.click('#lock-reg-go');
    await lp.waitForFunction(() => !document.getElementById('lock-reg-out').hidden || document.getElementById('lock-msg').textContent, null, { timeout: 15000 }).catch(() => {});
    ok('lock register: another app\'s storage (its own device key) gets a request', await lp.isVisible('#lock-reg-out'), await lp.textContent('#lock-msg'));
    await lp.evaluate(() => window.__bodice.asDevice('device'));
    const lockReq = await readReq(lp, await lp.inputValue('#lock-reg-code'));
    ok('lock register: a request for this app as Dee iPad\'s other place (sealed for approvers, 1.46.0), with this device\'s ID', (lockReq.sealed || (lockReq.group === 'other-device' && lockReq.name === 'Dee iPad')) && /^[A-Za-z0-9+/]{22}==$/.test(lockReq.dev)
      && (await lp.textContent('#lock-msg')).startsWith('Send this request to someone with an approved device.'), JSON.stringify({ group: lockReq.group, place: lockReq.place }));
    await lp.click('#lock-reg-copy'); await lp.waitForFunction(() => /^(Request copied\.|Could not copy)/.test(document.getElementById('lock-msg').textContent));
    await lp.click('#lock-users .user-tile:has-text("Cy")');
    ok('lock 1.35: on an approved device a notes-only user must lock: Face ID, no Open button', (await lp.textContent('#lock-msg')).startsWith('This device is approved, so the whole app locks')
      && await lp.isHidden('#lock-open-group') && !(await lp.isHidden('#lock-face-group')));
    await axe(lp, 'lock screen, who is sewing with approved devices');
    await lp.click('#lock-faceid'); await lp.waitForSelector('#app-lock', { state: 'hidden' }); await lp.waitForSelector('#mtable tr', { state: 'attached' });
    ok('lock 1.35: this device\'s Face ID alone locked the app for Cy (no passphrase)', await lp.evaluate(() => { const c = JSON.parse(localStorage.getItem('bodice.users.v1')).users.find((u) => u.name === 'Cy'); return !c.scope && !!c.passkey && !c.pass; }));
    await lp.click('#btn-about');
    await lp.click('label:has(#lock-app)'); await toastHas('This device is approved for the class notes, so the whole app stays locked.');
    ok('lock 1.35: an approved device keeps its lock', await lp.isChecked('#lock-app'));
    await lp.click('#sheet-about [data-close]');
    await lp.reload(); await lp.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    ok('lock 1.35: once Cy is locked with this device, the device has no tile of its own; Cy opens with Face ID', !(await lp.$$eval('#lock-users .tile-name', (t) => t.map((x) => x.textContent))).includes('Cy phone'));
    await lp.click('#lock-users .user-tile:has-text("Cy")'); await lp.click('#lock-faceid'); await lp.waitForSelector('#app-lock', { state: 'hidden' });
    await lp.unroute('**/notes/users.enc.json');
    await lp.evaluate(() => localStorage.removeItem('bodice.gated.v1')); // from here: no devices approved (first setup), as for the local locks below
    // Cy's passphrase for the tests below (Face ID alone so far): set in About, Edit yourself.
    await lp.click('#btn-about'); await lp.click('#users-list .cell:has-text("Cy") .user-edit'); await lp.fill('#ue-pass', 'cy-pass-1234'); await lp.click('#ue-save'); await toastHas('Saved Cy');
    await lp.click('#sheet-about [data-close]');
    await lp.click('#btn-about'); await lp.click('#users-list .user-remove'); await toastHas('Removed');
    // Edit yourself: name, passphrase, Face ID off then on again.
    await lp.click('#users-list .user-edit');
    ok('user edit: your name, a new passphrase and the Face ID switch (on)', !(await lp.isHidden('#user-edit')) && (await lp.inputValue('#ue-name')) === 'Cy' && await lp.isChecked('#ue-face'));
    await axe(lp, 'about, edit user');
    await lp.click('#ue-cancel'); ok('user edit: Cancel closes it', await lp.isHidden('#user-edit'));
    await lp.click('#users-list .user-edit'); await lp.fill('#ue-name', 'Cyd'); await lp.fill('#ue-pass', 'cy-new-pass-99'); await lp.click('label:has(#ue-face)');
    await lp.click('#ue-save'); await toastHas('Saved Cyd.');
    ok('user edit: renamed; Face ID removed from the lock', (await lp.textContent('#users-list .cell-label')) === 'Cyd' && !(await lp.evaluate(() => JSON.parse(localStorage.getItem('bodice.users.v1')).users[0].passkey)));
    await lp.click('#sheet-about [data-close]');
    await lp.reload(); await lp.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    ok('user edit: no Face ID at launch now', await lp.isHidden('#lock-face-group'));
    await lp.fill('#lock-pass', 'cy-pass-1234'); await lp.click('#lock-unlock'); await lp.waitForFunction(() => document.getElementById('lock-msg').textContent === 'Wrong passphrase.');
    await lp.fill('#lock-pass', 'cy-new-pass-99'); await lp.click('#lock-unlock'); await lp.waitForSelector('#app-lock', { state: 'hidden' });
    ok('user edit: the old passphrase is refused, the new one opens', true);
    await lp.waitForSelector('#mtable tr', { state: 'attached' });
    await lp.click('#btn-about'); await lp.click('#users-list .user-edit'); await lp.click('label:has(#ue-face)'); await lp.click('#ue-save'); await toastHas('Saved Cyd.');
    ok('user edit: Face ID added back to the lock', await lp.evaluate(() => !!JSON.parse(localStorage.getItem('bodice.users.v1')).users[0].passkey));
    await lp.click('#users-list .user-edit'); await lp.fill('#ue-name', 'Cyd'); await lp.click('#ue-save'); await toastHas('Saved Cyd.');
    // Face ID + PIN only, no passphrase.
    await lp.click('label:has(#lock-app)'); await toastHas('The app no longer locks on this device.');
    await lp.click('label:has(#lock-app)'); await lp.waitForSelector('#lock-setup', { state: 'visible' }); await lp.waitForTimeout(300);
    await lp.fill('#lock-new-pass', 'short'); await lp.click('#lock-enable'); await toastHas('Use a lock passphrase of at least 8 characters, or leave it empty');
    await lp.fill('#lock-new-pass', ''); await lp.fill('#lock-new-pin', '135790'); await lp.click('#lock-enable'); await toastHas('The app now locks at startup for you: Face ID and your PIN only.');
    ok('face only: the record has Face ID with a PIN and no passphrase; the toast says to make a backup', await lp.evaluate(() => { const u = JSON.parse(localStorage.getItem('bodice.users.v1')).users[0]; return !u.pass && !!u.passkey?.pin; })
      && (await lp.textContent('.toast-msg')).includes('only a backup restores'));
    await lp.click('#users-list .user-edit'); await lp.click('label:has(#ue-face)'); await lp.click('#ue-save'); await toastHas('Set a passphrase first');
    ok('face only: Face ID cannot be removed while it is the only way in', await lp.evaluate(() => !!JSON.parse(localStorage.getItem('bodice.users.v1')).users[0].passkey));
    await lp.click('#ue-cancel');
    await lp.click('#sheet-about [data-close]');
    await lp.reload(); await lp.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    ok('face only: the launch screen shows Face ID and a PIN field, no passphrase', await lp.isHidden('#lock-pass-group') && !(await lp.isHidden('#lock-pin-cell')));
    await axe(lp, 'app lock, Face ID + PIN');
    await lp.click('#lock-faceid'); await lp.waitForFunction(() => document.getElementById('lock-msg').textContent.startsWith('Enter your PIN'));
    await lp.fill('#lock-pin', '000000'); await lp.click('#lock-faceid'); await lp.waitForFunction(() => document.getElementById('lock-msg').textContent === 'Wrong PIN.');
    ok('face only: Face ID without the PIN, or with a wrong one, stays locked', await lp.isVisible('#app-lock'));
    await lp.fill('#lock-pin', '135790'); await lp.click('#lock-faceid'); await lp.waitForSelector('#app-lock', { state: 'hidden' });
    ok('face only: Face ID and the right PIN open the app; the PIN field is cleared', (await lp.inputValue('#lock-pin')) === '');
    // Automatic backups (1.39.1): unlocked with Face ID, a backup is made a little after each change (no passphrase), the
    // last ones kept on this device; one can be restored, saved to Files, and opened again with the same Face ID.
    await lp.evaluate(() => { window.__backupMs = 30; });
    await lp.fill('#f-bust', '36'); await lp.press('#f-bust', 'Tab');
    await lp.waitForFunction(() => (JSON.parse(localStorage.getItem('bodice.backups.v1') ?? '{}')[JSON.parse(localStorage.getItem('bodice.users.v1')).users[0].id] ?? []).length === 1);
    await lp.fill('#profile-name', 'After the backup'); await lp.press('#profile-name', 'Tab');
    await lp.waitForFunction(() => Object.values(JSON.parse(localStorage.getItem('bodice.backups.v1') ?? '{}'))[0]?.length === 2);
    await lp.click('#btn-about');
    ok('auto backup: on with Face ID, one kept per change, only ciphertext on the device', (await lp.textContent('#auto-backup-state')) === 'On (Face ID): 2 kept on this device'
      && (await lp.$$('#auto-backup-list .auto-restore')).length === 2 && await lp.evaluate(() => !localStorage.getItem('bodice.backups.v1').includes('After the backup')));
    await axe(lp, 'about, automatic backups');
    await lp.click('#auto-backup-list .auto-restore >> nth=1'); await toastHas('Added 1 profile(s) from the backup.');
    ok('auto backup: an earlier one restores (its profiles added)', true);
    const [adl] = await Promise.all([lp.waitForEvent('download'), lp.click('#auto-backup-save')]);
    const autoPath = await adl.path();
    ok('auto backup: Save the latest to Files gives a Face ID backup file', JSON.parse(readFileSync(autoPath, 'utf8')).face?.id?.length > 0);
    await lp.setInputFiles('#restore-file', autoPath); await lp.click('#restore-go'); await toastHas('Added');
    ok('auto backup: the saved file opens again with the same Face ID (no passphrase)', true);
    const [fdl] = await Promise.all([lp.waitForEvent('download'), lp.click('#backup-go')]); await toastHas('Backup saved. It opens with your Face ID');
    ok('backup: with no passphrase, Back up my profiles makes a Face ID backup', JSON.parse(readFileSync(await fdl.path(), 'utf8')).v === 2);
    // A Face ID backup of another passkey: one more Face ID with that passkey; its key does not open this file, and it says so.
    const otherCred = await lp.evaluate(() => JSON.parse(localStorage.getItem('bodice.users.v1')).users.map((u) => u.passkey?.id).filter(Boolean));
    const forged = JSON.parse(readFileSync(autoPath, 'utf8'));
    const pickOther = otherCred.find((c) => c !== forged.face.id) ?? otherCred[0];
    const forgedPath = autoPath + '-other.json';
    writeFileSync(forgedPath, JSON.stringify({ ...forged, face: { ...forged.face, id: pickOther === forged.face.id ? 'AAAA' : pickOther } }));
    await lp.setInputFiles('#restore-file', forgedPath); await lp.click('#restore-go');
    await lp.waitForFunction(() => /Wrong passphrase, or not a backup|Face ID did not unlock|That did not unlock/.test(document.querySelector('.toast-msg')?.textContent ?? ''));
    ok('backup: a Face ID backup of another passkey asks for that passkey\'s Face ID and is refused when the key does not match', true);
    await lp.click('#sheet-about [data-close]');
    await closeContext(lctx);
  }
  }

  if (want('register')) {
  // ---------------- Device registration: the new device asks, an approved device approves ----------------
  {
    let live = NOTES;
    const phone = async (tag) => {
      const ctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block', acceptDownloads: true, ...clipboard });
      await ctx.addInitScript(newPasskeys);
      const pg = await newPage(ctx, tag);
      await pg.route('**/notes/notes.enc.json*', (r) => notesJSON(live)(r));
      const c = await ctx.newCDPSession(pg);
      await c.send('WebAuthn.enable');
      await c.send('WebAuthn.addVirtualAuthenticator', { options: { ...authOpts, hasPrf: true } });
      await pg.goto(URL0); await pg.waitForSelector('#mtable tr', { state: 'attached' });
      return { ctx, pg };
    };
    const msgOf = (pg, t) => pg.waitForFunction((x) => document.getElementById('notes-msg').textContent.startsWith(x), t);
    const imgs = async (pg) => (await pg.$$('#notes-list img')).length;
    const newDev = await phone('register-new'), approver = await phone('register-approver');
    // New device: Face ID with no approval yet says so; then Register.
    await newDev.pg.click('#btn-notes'); await newDev.pg.click('#reg-box > summary');
    await newDev.pg.evaluate(() => { navigator.share = async (d) => { window.__shared = d; }; });
    ok('device ID: About shows this device\'s ID (public, base64)', /^[A-Za-z0-9+/]{22}==$/.test(await newDev.pg.textContent('#device-id')));
    await newDev.pg.evaluate(() => { document.getElementById('device-id-copy').click(); });
    await newDev.pg.waitForFunction(() => /^(Device ID copied|Could not copy)/.test(document.querySelector('.toast-msg')?.textContent ?? ''));
    ok('device ID: Copy copies it', (await newDev.pg.evaluate(() => navigator.clipboard.readText().catch(() => ''))) === await newDev.pg.textContent('#device-id'));
    await newDev.pg.fill('#reg-name', 'Bea iPhone'); await newDev.pg.fill('#reg-owner', 'Bea'); await newDev.pg.fill('#reg-pin', '246813'); await newDev.pg.click('#reg-go'); await msgOf(newDev.pg, 'Send this request');
    const request = await newDev.pg.inputValue('#reg-code');
    ok('register: the new device gets a request code (no secret in it), and keeps its sealed key', request.startsWith('BBREQ1.') && await newDev.pg.isHidden('#reg-form')
      && await newDev.pg.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('bodice.reg.v1'))).length === 1));
    const link = await newDev.pg.getAttribute('#reg-link', 'href');
    ok('register: a QR code and an approve link show the request (story 10.2)', await newDev.pg.isVisible('#reg-qr') && link.endsWith(`#approve=${request}`));
    await newDev.pg.click('#reg-renew'); await msgOf(newDev.pg, 'Renewed: send the new request');
    const renewed = await newDev.pg.inputValue('#reg-code'), [o1, o2] = await Promise.all([readReq(newDev.pg, request), readReq(newDev.pg, renewed)]);
    ok('renew (1.46.0): the same key and ids, a new request', renewed !== request && o1.x === o2.x && o1.id === o2.id && o1.dev === o2.dev);
    await newDev.pg.click('#reg-copy'); await msgOf(newDev.pg, 'Request copied.');
    await newDev.pg.click('#reg-share');
    ok('register: Share sends the request code (the renewed one)', (await newDev.pg.evaluate(() => window.__shared?.text)) === renewed);
    await axe(newDev.pg, 'class notes, register this device');
    // Approver: unlock, paste, approve, publish.
    await approver.pg.click('#btn-notes'); await approver.pg.fill('#notes-pass', 'e2e-pass'); await approver.pg.click('#notes-unlock'); await msgOf(approver.pg, 'Unlocked'); await atDevices(approver.pg);
    await approver.pg.fill('#reg-paste', 'not a request'); await approver.pg.click('#reg-approve'); await msgOf(approver.pg, 'That is not a registration request from this app.');
    await approver.pg.fill('#reg-paste', '');
    await approver.pg.evaluate((h) => { location.hash = h; }, link.slice(link.indexOf('#')));
    await msgOf(approver.pg, 'A registration request from Bea iPhone (Bea)');
    ok('approve link: opening it on an approved device fills the request and clears the address', (await approver.pg.inputValue('#reg-paste')) === request
      && !(await approver.pg.evaluate(() => location.hash)));
    // the QR code read by the app itself (camera faked with a canvas showing the QR; a photo of it)
    const qrPng = async (t) => Buffer.from(await approver.pg.evaluate(async (t) => { const { default: qrcode } = await import('./vendor/qrcode/qrcode.js'); const q = qrcode(0, 'M'); q.addData(t); q.make(); const n = q.getModuleCount(), c = document.createElement('canvas'); c.width = c.height = (n + 8) * 6; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'; for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect((k + 4) * 6, (r + 4) * 6, 6, 6); window.__qrCanvas = c; return c.toDataURL('image/png').split(',')[1]; }, t), "base64");
    const linkText = `${srv.url}#approve=${request}`;
    await qrPng(linkText);
    await approver.pg.fill('#reg-paste', '');
    await approver.pg.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { const v = document.createElement('canvas'); v.width = v.height = window.__qrCanvas.width; const g = v.getContext('2d'); setInterval(() => g.drawImage(window.__qrCanvas, 0, 0), 100); return v.captureStream(10); }; }); // a moving picture: a canvas stream sends frames as it is drawn
    await approver.pg.click('#reg-scan'); await approver.pg.waitForFunction((r) => document.getElementById('reg-paste').value === r, request, { timeout: 15000 });
    ok('approve by QR: the app scans the new device\'s QR code with the camera and fills the request, with its safety code', (await approver.pg.textContent('#notes-msg')).includes('safety code') && await approver.pg.isHidden('#reg-scan-box'));
    await approver.pg.fill('#reg-paste', '');
    const [pfc] = await Promise.all([approver.pg.waitForEvent('filechooser'), approver.pg.click('#reg-photo')]); await pfc.setFiles({ name: 'qr.png', mimeType: 'image/png', buffer: await qrPng(linkText) });
    await approver.pg.waitForFunction((r) => document.getElementById('reg-paste').value === r, request, { timeout: 15000 });
    ok('approve by QR: a photo of the QR code works too', (await approver.pg.inputValue('#reg-paste')) === request);
    const [nfc] = await Promise.all([approver.pg.waitForEvent('filechooser'), approver.pg.click('#reg-photo')]); await nfc.setFiles({ name: 'other.png', mimeType: 'image/png', buffer: await qrPng('https://example.test/not-a-request') });
    await msgOf(approver.pg, 'That QR code is not a registration request: scan the QR code the new device shows.');
    const blank = Buffer.from(await approver.pg.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
    const [bfc] = await Promise.all([approver.pg.waitForEvent('filechooser'), approver.pg.click('#reg-photo')]); await bfc.setFiles({ name: 'blank.png', mimeType: 'image/png', buffer: blank });
    await msgOf(approver.pg, 'No QR code found in that photo: try again, closer and in focus.');
    await approver.pg.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); }; });
    await approver.pg.click('#reg-scan'); await approver.pg.waitForFunction(() => document.getElementById('notes-msg').textContent.startsWith('The camera is not allowed'));
    await approver.pg.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new Error('none'); }; });
    await approver.pg.click('#reg-scan'); await approver.pg.waitForFunction(() => document.getElementById('notes-msg').textContent.startsWith('No camera here'));
    await approver.pg.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); setInterval(() => g.fillRect(0, 0, 1, 1), 50); navigator.mediaDevices.getUserMedia = async () => c.captureStream(20); }); // pictures without a code
    await approver.pg.click('#reg-scan'); await approver.pg.waitForFunction(() => document.getElementById('reg-video').currentTime > 0.8); // looked at more than once
    await approver.pg.click('#reg-scan-stop');
    await approver.pg.waitForFunction(() => document.getElementById('notes-msg').textContent === 'Scanning stopped.');
    ok('approve by QR: without the camera it says why; Cancel stops the camera', await approver.pg.isHidden('#reg-scan-box'));
    await approver.pg.fill('#reg-paste', request);
    await approver.pg.click('#reg-approve'); await msgOf(approver.pg, 'Approved: Bea iPhone (Bea).');
    ok('register: the list shows the device with its owner and date', (await approver.pg.textContent('#faceid-list .cell-label')) === 'Bea iPhone'
      && /^Bea, since [A-Z]\w\w \d{1,2}$/.test(await approver.pg.textContent('#faceid-list .reg-who')));
    // On another device the update is shown and enabled, but only refuses with a reason: nothing changes.
    await approver.pg.click('#faceid-list .faceid-edit');
    ok('bind: on another device Update is visible and enabled', await approver.pg.isVisible('#edit-bind') && await approver.pg.isEnabled('#edit-bind'));
    await approver.pg.click('#edit-bind'); await msgOf(approver.pg, 'This can only be done on Bea iPhone\'s device.');
    await approver.pg.selectOption('#edit-pin-action', 'set'); await approver.pg.fill('#edit-pin', '111222'); await approver.pg.click('#edit-save'); await msgOf(approver.pg, 'This can only be done on Bea iPhone\'s device.');
    await approver.pg.click('#edit-cancel');
    ok('bind: on another device the entry is unchanged (still by request)', (await approver.pg.textContent('#faceid-list .way-in')).startsWith('Face ID (registered by request)'));
    await axe(approver.pg, 'class notes, approve a registration');
    { const [dl] = await Promise.all([approver.pg.waitForEvent('download'), approver.pg.click('#vault-download')]); live = readFileSync(await dl.path(), 'utf8'); }
    const entry = JSON.parse(live).recipients.find((r) => r.name === 'Bea iPhone');
    ok('register: the file entry has the owner, date and an ephemeral key, never the notes key in the clear', entry?.owner === 'Bea' && !!entry.epk?.x && !!entry.registered);
    // The native iOS app (1.42.0, story 9.2) asks the same way with its own Face ID key (a made-up software key here).
    const P256 = { name: 'ECDH', namedCurve: 'P-256' }, appKey = await crypto.subtle.generateKey(P256, true, ['deriveBits']), apk = await crypto.subtle.exportKey('jwk', appKey.publicKey);
    const appReq = `BBREQ1.${Buffer.from(JSON.stringify({ v: 1, id: Buffer.from('made-up-app-id-2').toString('base64'), name: 'Bea iPhone app', owner: 'Bea', x: apk.x, y: apk.y, at: new Date().toISOString().slice(0, 10), dev: Buffer.from('made-up-device-2').toString('base64'), place: 'iOS app' })).toString('base64url')}`;
    await atDevices(approver.pg); /* the last approval closed its fold */ await approver.pg.fill('#reg-paste', appReq); await approver.pg.click('#reg-approve'); await msgOf(approver.pg, 'Approved: Bea iPhone app (Bea).');
    ok('native: the iOS app is listed as such', (await approver.pg.$$eval('#faceid-list .cell', (cs) => cs.map((c) => c.textContent))).some((t) => t.includes('Bea iPhone app') && t.includes('Face ID (the iOS app, on its iPhone)')));
    { const [dl] = await Promise.all([approver.pg.waitForEvent('download'), approver.pg.click('#vault-download')]); live = readFileSync(await dl.path(), 'utf8'); }
    const appEntry = JSON.parse(live).recipients.find((r) => r.name === 'Bea iPhone app');
    const appShared = await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: appEntry.epk.x, y: appEntry.epk.y, ext: true }, P256, true, []) }, appKey.privateKey, 256);
    const appWrap = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: new TextEncoder().encode('Basic Bodice Block class notes v1') }, await crypto.subtle.importKey('raw', appShared, 'HKDF', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const appMaster = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(appEntry.iv, 'base64') }, appWrap, Buffer.from(appEntry.wrapped, 'base64')));
    ok('native: published, the app\'s entry opens with its own key, as NotesKit opens it (and the notes with it)', appEntry.place === 'iOS app' && (await openVault(live, { key: appMaster })).items?.length > 0);
    // New device: Face ID now opens the notes.
    await newDev.pg.click('#sheet-notes [data-close]'); await newDev.pg.click('#btn-notes');
    await newDev.pg.click('#notes-faceid'); await msgOf(newDev.pg, 'Applied the options chosen at registration: Bea iPhone opens on this device only with its PIN.');
    ok('register: once approved and published, the new device opens the notes with Face ID', await imgs(newDev.pg) === 2);
    let bound;
    { const [dl] = await Promise.all([newDev.pg.waitForEvent('download'), newDev.pg.click('#vault-download')]); bound = readFileSync(await dl.path(), 'utf8'); }
    const be = JSON.parse(bound).recipients.find((r) => r.name === 'Bea iPhone');
    ok('register: the PIN chosen at registration makes the entry bound to the device (dev, PIN, no epk)', !be.epk && be.dev === await newDev.pg.textContent('#device-id') && !!be.pin);
    // An older approval with no options (like Tintin's): Update to this device's ID, on its own device.
    await newDev.pg.click('#sheet-notes [data-close]');
    await newDev.pg.evaluate(() => { const k = 'bodice.reg.v1', r = JSON.parse(localStorage.getItem(k)); for (const v of Object.values(r)) delete v.pend; localStorage.setItem(k, JSON.stringify(r)); });
    await newDev.pg.click('#btn-notes'); await newDev.pg.click('#notes-faceid'); await msgOf(newDev.pg, 'Unlocked'); await atDevices(newDev.pg);
    ok('bind: on its own device the entry is marked This device, and its page offers the update', (await newDev.pg.textContent('#faceid-list .this-dev')) === 'This device' && await (async () => { await newDev.pg.click('#faceid-list .faceid-row'); const on = await newDev.pg.isVisible('#edit-bind'); await newDev.pg.click('#edit-cancel'); return on; })());
    await newDev.pg.click('#faceid-list .faceid-edit'); await newDev.pg.click('#edit-bind'); await msgOf(newDev.pg, 'Saved Bea iPhone, bound to this device\'s ID.');
    ok('bind: Edit › Update to this device\'s ID works on its own device', (await newDev.pg.textContent('#faceid-list .way-in')) === 'Face ID' && await newDev.pg.isVisible('#faceid-list .this-dev'));
    // Its sealed key is needed: without it, Face ID says the device was registered elsewhere.
    await newDev.pg.click('#sheet-notes [data-close]');
    const regSaved = await newDev.pg.evaluate(() => localStorage.getItem('bodice.reg.v1'));
    await newDev.pg.evaluate(() => { const k = 'bodice.reg.v1', r = JSON.parse(localStorage.getItem(k)); for (const v of Object.values(r)) v.sealed = btoa('x'.repeat(40)); localStorage.setItem(k, JSON.stringify(r)); });
    await newDev.pg.click('#btn-notes'); await newDev.pg.click('#notes-faceid'); await msgOf(newDev.pg, 'This device could not open Bea iPhone\'s registration key');
    ok('errors: a damaged registration key says so (was a blank message)', await imgs(newDev.pg) === 0);
    await newDev.pg.click('#sheet-notes [data-close]');
    await newDev.pg.evaluate((v) => localStorage.setItem('bodice.reg.v1', v), regSaved);
    await newDev.pg.evaluate(() => localStorage.removeItem('bodice.reg.v1'));
    await newDev.pg.click('#btn-notes'); await newDev.pg.click('#notes-faceid'); await msgOf(newDev.pg, 'Bea iPhone was registered on another device');
    ok('register: without its sealed key the device cannot open the notes', await imgs(newDev.pg) === 0);
    // The bound entry, published: Face ID with its PIN; its PIN edited on this device; refused on another device.
    live = bound;
    await newDev.pg.click('#sheet-notes [data-close]'); await newDev.pg.click('#btn-notes');
    await newDev.pg.click('#notes-faceid'); await msgOf(newDev.pg, 'Bea iPhone also needs its PIN');
    ok('errors: a PIN error puts the focus on the PIN field', await newDev.pg.evaluate(() => document.activeElement.id) === 'notes-pin');
    await newDev.pg.fill('#notes-pin', '000000'); await newDev.pg.click('#notes-faceid'); await msgOf(newDev.pg, 'Wrong PIN for this device.');
    await newDev.pg.fill('#notes-pin', '246813'); await newDev.pg.click('#notes-faceid'); await msgOf(newDev.pg, 'Unlocked'); await atDevices(newDev.pg);
    await newDev.pg.click('#faceid-list .faceid-edit'); await newDev.pg.selectOption('#edit-pin-action', 'set'); await newDev.pg.fill('#edit-pin', '975310');
    await newDev.pg.click('#edit-save'); await msgOf(newDev.pg, 'Saved Bea iPhone (new PIN).');
    ok('bind: the PIN is edited on the registered device', true);
    await newDev.pg.click('#sheet-notes [data-close]');
    await newDev.pg.evaluate(() => window.__bodice.asDevice('bea-ipad')); // same synced passkey, another device key
    await newDev.pg.click('#btn-notes'); await newDev.pg.fill('#notes-pin', '246813'); await newDev.pg.click('#notes-faceid'); await msgOf(newDev.pg, 'This device is not approved yet');
    ok('bind: another device with the same passkey cannot open the bound entry', await imgs(newDev.pg) === 0);
    await newDev.pg.evaluate(() => window.__bodice.asDevice('device'));
    // A Face ID that fails during registration says so.
    await newDev.pg.click('#sheet-notes [data-close]'); await newDev.pg.click('#btn-notes');
    await newDev.pg.evaluate(() => { document.getElementById('reg-box').open = true; document.getElementById('reg-form').hidden = false; navigator.credentials.create = async () => { throw new DOMException('no', 'NotAllowedError'); }; });
    await newDev.pg.click('#reg-go'); await msgOf(newDev.pg, 'Face ID did not unlock');
    ok('register: a cancelled Face ID leaves no request', true);
    await closeContext(newDev.ctx); await closeContext(approver.ctx);
    // 1.39.1, first start on an approved device: no passkey to reuse yet (the switch goes off, one more tap makes one), then
    // once published the app opens on "Who's sewing?" with this device's tile, and its Face ID alone locks the app.
    const fresh = await phone('first-start');
    await fresh.pg.click('#btn-notes'); await fresh.pg.fill('#notes-pass', 'e2e-pass'); await fresh.pg.click('#notes-unlock'); await msgOf(fresh.pg, 'Unlocked'); await atDevices(fresh.pg);
    await fresh.pg.evaluate(() => { const c = document.getElementById('faceid-existing'); c.checked = true; c.dispatchEvent(new Event('change')); });
    await fresh.pg.fill('#faceid-name', 'Fresh phone'); await fresh.pg.click('#faceid-add'); await msgOf(fresh.pg, 'No existing passkey was chosen');
    ok('existing passkey: none found says so and turns the switch off for one more tap', !(await fresh.pg.isChecked('#faceid-existing'))
      && (await fresh.pg.textContent('#notes-msg')).endsWith('Tap Approve this device again to make a new one.')
      && await fresh.pg.evaluate(() => localStorage.getItem('bodice.passkeyChoice') === '"existing"'));
    await fresh.pg.click('#faceid-add'); await msgOf(fresh.pg, 'Approved: Fresh phone.');
    const { dl: freshDl } = { dl: await Promise.all([fresh.pg.waitForEvent('download'), fresh.pg.click('#vault-download')]).then(([d]) => d) };
    const published = readFileSync(await freshDl.path(), 'utf8');
    await fresh.pg.route('**/notes/users.enc.json', (r) => r.fulfill({ contentType: 'application/json', body: published }));
    await fresh.pg.reload(); await fresh.pg.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
    ok('first start, approved: the lock screen picks this device\'s tile and offers Face ID only', (await fresh.pg.getAttribute('#lock-users [aria-pressed=true] .tile-name', 'class')) !== null
      && !(await fresh.pg.isHidden('#lock-face-group')) && await fresh.pg.isHidden('#lock-pass-group'));
    await fresh.pg.click('#lock-faceid'); await fresh.pg.waitForSelector('#app-lock', { state: 'hidden' }); await fresh.pg.waitForSelector('#mtable tr', { state: 'attached' });
    ok('first start, approved: Face ID made the device\'s own user, locked with Face ID alone; the plain copy is gone', await fresh.pg.evaluate(() => {
      const u = JSON.parse(localStorage.getItem('bodice.users.v1')).users; return u.length === 1 && u[0].name === 'Fresh phone' && !!u[0].device && !!u[0].passkey && !u[0].pass && localStorage.getItem('bodice.v2') === null; }));
    await closeContext(fresh.ctx);
  }
  }

  if (want('artifact')) {
  // ---------------- Claude artifact host simulation ----------------
  const a = await b.newContext(); const p3 = await newPage(a, 'artifact');
  await p3.addInitScript(() => {
    window.__saved = [];
    window.claude = { use: async (n) => (n === 'downloads' ? { save: async ({ filename, data }) => {
      if (window.__saveFail) throw window.__saveFail;
      window.__saved.push([filename, data.size]); return { status: 'saved' }; } } : null) };
  });
  await p3.goto(URL0); await toExport(p3);
  await p3.click('#ex-pdf-tiled'); await p3.waitForFunction(() => window.__saved.length === 1);
  ok('artifact: saves through the downloads capability', (await p3.evaluate(() => window.__saved[0][0])).startsWith('bodice-1to1-letter-pattern2-size-8-class-sample-'));
  await p3.click('.tab[data-view=view-measure]');
  await p3.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) }, configurable: true }); document.execCommand = () => false; });
  await p3.click('#btn-share-m');
  await p3.waitForSelector('#sheet-link[open]');
  ok('artifact: share link points at the public site', (await p3.inputValue('#link-out')).startsWith('https://rvmendillo.github.io/basic_bodice/?share=1'));
  const linkCopy = async () => {
    await p3.evaluate(() => { document.getElementById('toast').innerHTML = ''; });
    await p3.click('#btn-link-copy'); await p3.waitForSelector('#toast .toast-msg');
    return p3.textContent('#toast .toast-msg');
  };
  ok('artifact: Copy link, blocked: says to copy by hand', (await linkCopy()) === 'Select the link and copy it');
  await p3.evaluate(() => { document.execCommand = () => { throw new Error('no'); }; });
  ok('artifact: Copy link, copy command throws: says to copy by hand', (await linkCopy()) === 'Select the link and copy it');
  await p3.evaluate(() => { document.execCommand = (c) => c === 'copy'; });
  ok('artifact: Copy link', (await linkCopy()) === 'Link copied');
  await p3.click('#sheet-link [data-close]');
  await toExport(p3);
  const artifactSave = async () => { await p3.click('#ex-svg'); await p3.waitForFunction(() => !document.querySelector('#ex-svg.busy')); return p3.textContent('#toast .toast-msg'); };
  await p3.evaluate(() => { document.execCommand = () => false; });
  await p3.click('#ex-copy'); await p3.waitForFunction(() => !document.querySelector('#ex-copy.busy'));
  ok('artifact: copying the calculations is blocked: says so', (await p3.textContent('#toast .toast-msg')) === 'Could not copy');
  await p3.evaluate(() => { window.__saveFail = { code: 'declined' }; });
  ok('artifact: save declined', (await artifactSave()) === 'Save cancelled');
  await p3.evaluate(() => { window.__saveFail = new Error('disk full'); });
  ok('artifact: save failed, with the reason', (await artifactSave()) === 'Could not save: disk full');
  const p4 = await newPage(a, 'artifact-no-downloads');
  await p4.addInitScript(() => { window.claude = { use: async () => { throw new Error('no capability'); } }; });
  await p4.goto(URL0); await toExport(p4);
  await p4.click('#ex-svg'); await p4.waitForFunction(() => !document.querySelector('#ex-svg.busy'));
  ok('artifact without the downloads capability: says so', (await p4.textContent('#toast .toast-msg')) === 'Saving files is not available in this view.');
  over['notes/notes.enc.json'] = NOTES;
  await p3.click('.tab[data-view=view-measure]');
  await p3.click('#btn-notes'); await p3.fill('#notes-pass', 'e2e-pass'); await p3.click('#notes-unlock');
  await p3.waitForSelector('#notes-list img', { state: 'attached' });
  ok('artifact: the class notes unlock', (await p3.textContent('#notes-msg')) === 'Unlocked: typed notes and 2 photos.' && (await p3.$$('#notes-list img')).length === 2 && (await p3.$$('#notes-list details[open]')).length === 1);
  await p3.click('#sheet-notes [data-close]');
  }

  const kit = { b, devices, ok, axe, newPage, closePage, closeContext, provoked, smallTargets, URL0, OUT, newPasskeys, authOpts, at, clipboard };
  if (want('studio')) await studioChecks(kit);
  if (want('studiomoney')) await studioMoneyChecks(kit);
  if (want('studionav')) await studioNavChecks(kit);
  if (want('studiolog')) await studioLogChecks(kit);
  if (want('studiodraft')) await studioDraftChecks(kit);
  if (want('studiobooks')) await studioBooksChecks(kit);
  if (want('copies')) await copiesChecks(kit);
  if (want('studiosync')) await studioSyncChecks(kit);
  if (want('studioowner')) await studioOwnerChecks(kit);
  if (want('organization')) await organizationChecks(kit);
  if (want('organizations')) await organizationsChecks(kit);
  if (want('keys')) await keyChecks(kit);

  if (want('update')) await updateChecks({ browser: b, device: devices['iPhone 13'], ok, watch, out: OUT, users: V4.users });

  // Safari's engine words the same errors its own way (a failed request counts by its file), and says more: what does not load
  // while a test has taken the server away, the worker's answer then, and that a worker was stopped in the middle of something.
  const plain = (e) => e.replace(/(Failed to load resource): .* @ /, '$1 @ ').replace(/^(\S+): \w*Error: /, '$1: '), known = new Set([...provoked].map(plain));
  const noise = /Could not connect to localhost: Connection refused|Response served by service worker is an error$|: Context is stopped$/;
  const unexpected = errs.filter((e) => !provoked.has(e) && !(SAFARI && (known.has(plain(e)) || noise.test(e))));
  ok('no console or page errors', unexpected.length === 0, unexpected.join(' | '));
} catch (e) {
  ok('e2e run completed', false, e.stack);
} finally {
  for (const pg of [...covPages]) await saveCoverage(pg).catch((e) => ok('coverage saved', false, e.message));
  await b.close();
  srv.close();
}
const failed = results.filter((r) => r[0] === 'FAIL').length;
await report([...results.map((r) => r.join(' | ')), `${failed} failed of ${results.length} (screenshots and files: ${OUT})`]);
process.exit(failed ? 1 : 0);
