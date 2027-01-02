// The audit of every screen (story 11.2): each view, sheet and page of the app with made-up data, on an iPhone and an iPad,
// upright and on its side, light and dark. It measures what a person would notice: text cut off or running off the side, an
// amount broken over two lines (also when every amount is in the millions), buttons too small to tap or under one another, the end of a page under the tab bar, writing too
// small or too pale (axe), and errors. A Studio page or a sheet that is not listed here is a finding itself, so none is left out.
//   npm run audit:ui                                all of it, four browsers at a time; exit 1 when something is found
//   ONLY=order,sheet- npm run audit:ui              the screens whose name has one of these
//   SIZES=phone,ipad-side SCHEMES=dark …            some of the eight ways
//   OUT=folder …                                    also a picture of each screen: <folder>/<size>-<scheme>/<name>.png
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';
import { serve } from '../tests/e2e/server.mjs';
import { sealNotes } from '../js/vault.js';
import { encodeShare } from '../js/profiles.js';
import { PAGE_NAMES } from '../js/studio/find.js';
import { fillStudio } from './studio-demo.mjs';
import { inspect, large } from '../tests/e2e/inspect.mjs';
import { reopened, DESIGNER as A_DESIGNER } from '../tests/e2e/studio-hands.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), words = (name, all) => (process.env[name] ? process.env[name].split(',') : all), OUT = process.env.OUT ?? '', ONLY = words('ONLY', null);
/** The narrowest iPhone that runs a current iOS, and the iPad most people have. */
const SIZES = { phone: 'iPhone SE (3rd gen)', 'phone-side': 'iPhone 13 landscape', ipad: 'iPad Pro 11', 'ipad-side': 'iPad Pro 11 landscape' };
const ways = words('SIZES', Object.keys(SIZES)).flatMap((size) => words('SCHEMES', ['light', 'dark']).map((scheme) => ({ size, scheme })));
/** Where axe looks too: its colours are the same on every size, and it takes most of the time. */
const AXE = new Set(['phone light', 'phone dark', 'ipad-side light']), axeCode = readFileSync(`${ROOT}node_modules/axe-core/axe.min.js`, 'utf8');

// ---------- the screens ----------
/** The Studio's pages by the tab they are opened on: page, or page:record (a name of the made-up atelier, or an id as it is). */
const PAGES = {
  today: 'find add settings rates rate:rate rate-new pricing methods method-new stages backup restore organization org-join org-start plan recurring recurring-new recurring-edit:plan recurring-due:due',
  sales: 'invoices invoices:late payments payment:payment payment-new payment-edit:payment statement:mara statement quote-list quote-list:sent quote:q9 quote:q6 quote:q8 quote:q1 quote-inside:q1 quote-edit:q9 client-list client-new client:mara client:tala client:bea client-edit:mara client-edit:bea measures:mara measures order-pay:o1 order-pay:o2 delete:mara delete:q1 delete:payment',
  expenses: 'expenses expense:expense expense:wrong expense-new expense-edit:expense bills bills:unpaid bill:dye bill-new bill-pay:dye bill-pay bill-paid:paid supplier-list supplier:tela supplier-new supplier-edit:tela prices delete:dye delete:wrong',
  reports: 'report:income report:balance report:cash report:ar report:ap report:trial report:ledger report:months report:profit report:best report:spent report:used report:stock report:made journal entry:entry entry-new own-money accounts account:1000 account:1100 reconcile reconcile:1000 reconcile:1010 reconcile:1020 reconciled:counted closing export audit audit:deleted audit-entry:changed audit-entry:gone',
  atelier: 'order-list order:o1 order:o2 order:o4 order-about:o1 order-measures:o1 order-edit:o1 order-fittings:o1 order-fittings:o5 fitting:fitting fitting-new:o1 fitting-new fitting-edit:fitting order-qc:o1 order-write:o1 order-hours:o1 hours-new:o1 order-materials:o1 order-cost:o1 order-cancel:o3 delete:o1 delete:o4 delete:fitting design-list design-new design:column design-edit:column delete:column sheet-list sheet:new sheet:sheet material-list material:satin material-new material-edit:pearls low-list problems buy:satin buy use:satin use remnant:chiffon waste:satin count:satin moves:satin move:u1 delete:satin delete:b1 delete:b3 delete:u1 batch:demo-b2 batch-edit:demo-b2 growth post:post post-new post-edit:post inquiry:inquiry inquiry-new inquiry-edit:inquiry campaign:fair campaign-new campaign-edit:fair',
};
/** The Studio's tabs for the owner, part by part. */
const TABS = { today: [''], sales: ['invoices', 'estimates', 'customers'], expenses: ['expenses', 'bills', 'vendors'], reports: [''], atelier: ['orders', 'designs', 'costing', 'materials', 'growth'] };
/** What a designer has instead: the lists, and the pages beside them on a wide screen. */
const DESIGNER = [['today'], ['clients', 'clients'], ['clients', 'clients', 'client:mara'], ['clients', 'designs'], ['clients', 'designs', 'design:column'], ['clients', 'clients', 'measures:mara'], ['orders'], ['orders', '', 'order:o1'], ['orders', '', 'order-fittings:o1'], ['today', '', 'add'], ['today', '', 'settings']];
/** What needs a camera, a photo, the encrypted notes of a person or a second device: the browser tests look at it (tests/e2e/run.mjs, studio.mjs, studio-org.mjs). */
const ELSEWHERE = ['sheet-3d', 'sheet-face', 'sheet-studio', 'sheet-book', 'devices', 'people', 'org-name', 'org-share', 'org-clients'];

const click = (sel) => (pg) => pg.click(sel), sheet = (open, id) => async (pg) => { await open(pg); await pg.waitForSelector(`#${id}[open]`); };
const view = (v) => async (pg) => { await pg.click(`.tab[data-view="${v}"]`); await pg.waitForSelector(`#${v}.active`); };
/** What is open is closed first. */
const closed = (pg) => pg.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) { const x = d.querySelector('[data-close]'); if (x) x.click(); else d.close(); } }); // one that waits for an answer has no Done
/** The app's views and sheets: [name, how to get there]. */
const VIEWS = [
  ['view-clients', async (pg) => { await view('view-clients')(pg); await pg.evaluate(() => document.querySelectorAll('#client-list details').forEach((d) => { d.open = true; })); }],
  ['view-measure', async (pg) => { await view('view-measure')(pg); await pg.evaluate(() => document.querySelectorAll('#view-measure details').forEach((d) => { d.open = true; })); }],
  ['view-steps', view('view-steps')], ['view-pattern', async (pg) => { await view('view-steps')(pg); await pg.evaluate(() => document.querySelector('#btn-see-pattern, #btn-pattern')?.click()); await pg.click('#view-steps.active .seg-view button[data-v=pattern], #btn-to-pattern', { timeout: 1500 }).catch(() => {}); }],
  ['view-cut', view('view-cut')], ['view-export', async (pg) => { await view('view-cut')(pg); await pg.click('#cut-more'); await pg.waitForSelector('#view-export.active'); }],
  ['sheet-style', sheet(async (pg) => { await view('view-measure')(pg); await pg.click('#btn-style'); await pg.waitForSelector('#sheet-style .style-card, #sheet-style button[data-id]', { timeout: 8000 }); }, 'sheet-style')],
  ['sheet-profiles', sheet(async (pg) => { await view('view-measure')(pg); await pg.click('#btn-profiles'); }, 'sheet-profiles')],
  ['sheet-link', sheet(async (pg) => { // shown where neither sharing nor the clipboard works
    await view('view-measure')(pg); await pg.evaluate(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }); Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }); document.execCommand = () => false; }); await pg.click('#btn-share-m');
  }, 'sheet-link')],
  ['sheet-share', sheet(async (pg) => { // a link with someone's measurements, opened here
    const p = await pg.evaluate(() => { const d = window.__bodice.data(); return d.profiles.find((x) => x.id === d.current); });
    await pg.goto(`${new URL('.', pg.url()).href}?${encodeShare({ ...p, name: 'Mara Halimbawa-Santos' })}`);
  }, 'sheet-share')],
  ['sheet-table', sheet(async (pg) => { await view('view-cut')(pg); await pg.click('#btn-table'); }, 'sheet-table')],
  ['sheet-about', sheet(async (pg) => { await view('view-measure')(pg); await pg.click('#btn-about'); await pg.evaluate(() => document.querySelectorAll('#sheet-about details').forEach((d) => { d.open = true; })); }, 'sheet-about')],
  ['sheet-copy', sheet(async (pg) => { // the notice before the first copy, with one of theirs from another phone
    await pg.evaluate(() => { document.getElementById('copy-found').hidden = false; document.getElementById('copy-found-what').textContent = 'A backup of yours is there, from Ana phone (today, 2:05 PM): 12 profiles, the Studio with 1,204 records and 38 photos.'; document.getElementById('sheet-copy').showModal(); });
  }, 'sheet-copy')],
  ['sheet-help', sheet(async (pg) => { await view('view-measure')(pg); await pg.click('#btn-about'); await pg.click('#help-open'); }, 'sheet-help')],
  ['view-styles', async (pg) => { await layout('designer')(pg); await view('view-styles')(pg); await pg.waitForFunction(() => { const l = [...document.querySelectorAll('#lookbook .look-pick')]; return l.length > 0 && l.every((x) => x.querySelector('svg')); }); }],
  ['view-spec', async (pg) => { await view('view-spec')(pg); await pg.evaluate(() => document.querySelectorAll('#view-spec details').forEach((d) => { d.open = true; })); }],
  ['view-design3d', view('view-design3d')],
];
const layout = (v) => (pg) => pg.evaluate((x) => [...document.querySelectorAll('.seg-mode button')].find((b) => b.dataset.v === x).click(), v);
/** The class notes, opened with their passphrase, and the Approved devices page with its parts open. */
const NOTES = [
  ['sheet-notes-locked', sheet(click('#btn-notes'), 'sheet-notes')],
  ['sheet-notes', async (pg) => { if (!await pg.isVisible('#sheet-notes')) await pg.click('#btn-notes'); await pg.fill('#notes-pass', PASS); await pg.click('#notes-unlock'); await pg.waitForSelector('#seg-notes:not([hidden])'); }],
  ['devices-page', async (pg) => { await pg.click('#seg-notes button[data-v=devices]'); await pg.evaluate(() => document.querySelectorAll('#devices-main details').forEach((d) => { d.open = true; })); }],
  ['devices-one', async (pg) => { await pg.click('#faceid-list .faceid-row:nth-child(2)'); await pg.waitForSelector('#edit-panel:not([hidden])'); }],
];
const PASS = 'look-pass';

/** What an accountant adds to the made-up atelier: expenses that come back, a statement that is finished and one that is begun. */
async function books() {
  const S = document.querySelector('.view.active .st-root').session, st = S.store, D = await S.data(), day = (n) => new Date(Date.parse(`${D.day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10), at = (p) => import(new URL(p, document.baseURI).href), { movesOn, tick, statementId } = await at('./js/studio/reconcile.js'), { expenseId } = await at('./js/studio/recurring.js'), { sum, toJSON } = await at('./js/studio/money.js');
  const plan = await st.create('recurring', { category: 'rent', amount: '12000', method: 'bank', memo: 'The shop, and the room above it', every: 'month', from: day(-12), until: '' }); await st.create('recurring', { category: 'internet', amount: '', method: 'gcash', memo: '', every: 'month', from: day(4), until: '' });
  const moves = movesOn(D.journal(), 1000), cash = statementId(1000, day(-1)), ticked = Object.fromEntries(moves.filter((m) => m.date <= day(-1)).map((m) => [m.id, tick(m)]));
  await st.create('reconcile', { id: cash, account: 1000, to: day(-1), end: toJSON(sum(moves.filter((m) => m.date <= day(-1)).map((m) => m.amount))), begin: '0', ticked, on: Object.keys(ticked).length, done: D.day });
  await st.create('reconcile', { id: statementId(1020, day(-1)), account: 1020, to: day(-1), end: '18500', ticked: {}, on: 0, done: null }); await S.redraw();
  return { plan: plan.id, due: expenseId(plan.id, day(-12)), counted: cash };
}
/** The Studio: every tab and part, every page, and Find with something typed; then as a designer has it. */
async function studio(pg) {
  await layout('studio')(pg); await pg.waitForSelector('#st-today .st-tiles');
  const made = await fillStudio(pg), id = { ...made, ...await pg.evaluate(async (q) => {
    const S = document.querySelector('.view.active .st-root').session, D = await S.data(), one = (t, f = () => true) => D.live(t).find(f)?.id;
    return { fitting: one('fitting', (f) => f.changes), payment: one('payment', (x) => !x.voided), expense: one('expense', (x) => !x.voided && x.orderId), paid: one('payable', (x) => x.kind === 'pay'), post: one('post', (x) => x.status === 'ready'), inquiry: one('inquiry', (x) => x.status === 'new'), sheet: one('costing', (x) => x.kind === 'sheet'), rate: D.rates()[0].id, entry: D.journal()[0].id, version: D.versions(D.get(q)).at(-1).id, ...Object.fromEntries((await S.store.history()).filter((e) => ['update', 'delete'].includes(e.action)).map((e) => [e.action === 'update' ? 'changed' : 'gone', `${e.device}/${String(e.n).padStart(8, '0')}`])) };
  }, made.q1), ...await pg.evaluate(books) };
  const on = (tab, part, page = null, args = {}) => (p) => p.evaluate(async ([t, s, x, a]) => {
    document.querySelector(`.tab[data-view="view-st-${t}"]`).click();
    for (const until = Date.now() + 8000; !document.querySelector(`#view-st-${t}.active .st-side`) || !document.querySelector(`#st-${t}`).session; await new Promise((ok) => setTimeout(ok, 15))) if (Date.now() > until) throw new Error(`tab ${t} did not open`);
    const S = document.querySelector(`#st-${t}`).session; await S.part(t, s ?? S.shown.seg[t]); // from the tab's list, without what was open
    if (x) { S.tapped = null; await S.go(x, a); if (document.querySelector('.view.active .st-main').dataset.page !== x) throw new Error(`page ${x} did not open`); }
  }, [tab, part, page, args]);
  const typed = (text) => async (p) => { await on('sales', null, 'find')(p); await p.fill('.view.active .st-find-all', text); await p.waitForFunction(() => document.querySelector('.view.active .st-found')?.textContent); };
  return [...Object.entries(TABS).flatMap(([t, parts]) => parts.map((s) => [`st-${s || t}`, on(t, s || null)])),
    ...Object.entries(PAGES).flatMap(([t, list]) => list.split(' ').map((x) => { const [page, rec] = x.split(':'); return [x.replace(':', '-'), on(t, null, page, rec === 'deleted' ? { show: 'delete' } : rec ? { id: id[rec] ?? rec, ...(page === 'quote-inside' ? { version: id.version } : {}) } : {})]; })),
    ['sheet-new-tala', on('atelier', null, 'sheet', { id: 'new', client: id.tala })], ['use-satin-o1', on('atelier', null, 'use', { id: id.satin, order: id.o1 })],
    ['find-gown', typed('gown')], ['find-place', typed('gcash')], ['find-nothing', typed('zzzz')],
    ...DESIGNER.map(([t, part = '', x = ''], i) => { const [page, rec] = x.split(':'); return [`designer-${x.replace(':', '-') || part || t}`, async (p) => { if (!i) await asDesigner(p); await on(t, part || null, page || null, rec ? { id: id[rec] ?? rec } : {})(p); }]; })];
}

/** The same atelier as a designer opens it. */
const asDesigner = async (pg) => { await reopened(pg, ...A_DESIGNER); await pg.waitForSelector('#view-st-today.active .st-cards'); };

// ---------- the eight ways ----------
const md = ['# Made-up notes', '', 'Typed notes for a picture.', '', '## Part one', '', '- First item', '- Second item', '', '## Part two', '', 'More text.'].join('\n');
/** Class notes with five approved devices, all made up; the names are as long as people make them. */
async function vault() {
  const b64 = (n) => Buffer.from(crypto.getRandomValues(new Uint8Array(n))).toString('base64'), url = (n) => Buffer.from(crypto.getRandomValues(new Uint8Array(n))).toString('base64url'), pin = { name: 'Argon2id', salt: b64(16), m: 64, t: 1, p: 1 };
  const o = JSON.parse(await sealNotes([{ name: 'zz Class notes (typed).md', caption: 'Class notes (typed)', type: 'text/markdown', data: Buffer.from(md).toString('base64') }], PASS, { argon2: { m: 64, t: 1, p: 1 } }));
  const add = (type, x) => o.recipients.push({ type, id: url(16), salt: b64(32), iv: b64(12), wrapped: b64(48), ...x });
  add('passkey', { name: 'Ana\'s iPhone', owner: 'Ana', registered: '2026-10-03', dev: b64(16), pin }); add('passkey', { name: 'Mia\'s iPad in the cutting room', owner: 'Mia Halimbawa-Santos', registered: '2026-12-28', dev: b64(16) });
  add('passkey', { name: 'Old phone' }); add('passkey', { name: 'YubiKey', kind: 'key' }); add('tag', { name: 'Tag on the shop door', pin });
  return JSON.stringify(o);
}

/** One half of the screens, the app's or the Studio's, one way. Gives [[way, screen, what, where]]. */
async function look(browser, url, notes, { size, scheme, half }) {
  const ctx = await browser.newContext({ ...devices[SIZES[size]], colorScheme: scheme, deviceScaleFactor: 1, reducedMotion: 'reduce', timezoneId: 'Asia/Manila', locale: 'en-PH', serviceWorkers: 'block' });
  await ctx.addInitScript(() => { localStorage.setItem('bodice.toured.v1', '{"dressmaker":true,"designer":true,"studio":true}'); });
  const pg = await ctx.newPage(), out = [], way = `${size} ${scheme}`; let now = 'start';
  pg.setDefaultTimeout(10000); pg.on('pageerror', (e) => out.push([now, 'error', e.message])); pg.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) out.push([now, 'error', m.text().slice(0, 200)]); });
  await pg.route(/\/notes\//, (r) => (/notes\.enc\.json/.test(r.request().url()) ? r.fulfill({ contentType: 'application/json', body: notes }) : r.fulfill({ status: 404, body: '' })));
  await pg.goto(url); await pg.waitForSelector('#mtable tr', { state: 'attached' });
  if (OUT) mkdirSync(`${OUT}/${size}-${scheme}`, { recursive: true });
  const visit = async (list, tidy = true) => { // not `tidy`: each step begins where the one before it ended
    for (const [name, go] of list) {
      const wanted = !ONLY || ONLY.some((x) => name.includes(x));
      if (!wanted && tidy) continue;
      now = name;
      try { if (tidy) await closed(pg); await go(pg); } catch (e) { out.push([name, 'cannot be opened', e.message.split('\n')[0]]); continue; }
      if (!wanted) continue;
      await pg.evaluate(() => { document.getElementById('toast')?.setAttribute('hidden', ''); document.activeElement?.blur?.(); return new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(ok))); }); });
      const plain = await pg.evaluate(inspect); out.push(...plain.map((f) => [name, ...f]));
      if (await pg.evaluate(large)) { const had = new Set(plain.map(([what]) => what)); out.push(...(await pg.evaluate(inspect)).filter(([what]) => !had.has(what)).map(([what, where]) => [name, `with large amounts ${what}`, where])); await pg.evaluate(large, true); }
      if (AXE.has(way)) {
        if (!await pg.evaluate(() => !!window.axe)) await pg.evaluate(axeCode);
        for (const f of await pg.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'], rules: { 'meta-viewport': { enabled: false } } })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ').slice(0, 160)}`))) out.push([name, 'accessibility', f]);
      }
      if (OUT) {
        await pg.evaluate((on) => { for (const e of document.querySelectorAll('.tabbar')) e.style.setProperty('visibility', on, 'important'); }, 'hidden');
        const was = pg.viewportSize(), tall = await pg.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].at(-1); return d ? d.scrollHeight + 200 : 0; }); // a sheet has its own scroll: the whole of it on a taller screen
        if (tall > was.height) await pg.setViewportSize({ width: was.width, height: Math.min(tall, 6000) });
        await pg.screenshot({ path: `${OUT}/${size}-${scheme}/${name}.png`, fullPage: !tall });
        if (tall > was.height) await pg.setViewportSize(was);
        await pg.evaluate(() => { for (const e of document.querySelectorAll('.tabbar')) e.style.removeProperty('visibility'); });
      }
    }
  };
  if (half === 'app') { await visit(VIEWS); if (!ONLY || NOTES.some(([n]) => ONLY.some((x) => n.includes(x)))) { await closed(pg); await layout('dressmaker')(pg); await visit(NOTES, false); } } else await visit(await studio(pg));
  await ctx.close();
  return out.map((f) => [way, ...f]);
}

const srv = await serve(ROOT), browser = await chromium.launch(process.env.E2E_BROWSER ? { executablePath: process.env.E2E_BROWSER } : {}), notes = await vault(), all = [];
const queue = ['studio', 'app'].flatMap((half) => ways.map((w) => ({ ...w, half }))).sort((a, b) => AXE.has(`${b.size} ${b.scheme}`) - AXE.has(`${a.size} ${a.scheme}`)); // the long ones first
const html = readFileSync(`${ROOT}index.html`, 'utf8'), listed = new Set([...VIEWS, ...NOTES].map(([n]) => n)), pages = new Set(Object.values(PAGES).join(' ').split(' ').map((x) => x.split(':')[0]));
for (const [, id] of html.matchAll(/<dialog[^>]* id="([^"]+)"/g)) if (!listed.has(id) && !ELSEWHERE.includes(id)) all.push(['', id, 'is not in the audit', 'scripts/ui-audit.mjs']);
for (const p of PAGE_NAMES) if (!pages.has(p) && !ELSEWHERE.includes(p)) all.push(['', p, 'is not in the audit', 'scripts/ui-audit.mjs']);
await Promise.all(Array.from({ length: 4 }, async () => { for (let w = queue.shift(); w; w = queue.shift()) all.push(...await look(browser, srv.url, notes, w)); }));
await browser.close(); srv.close();
const by = new Map();
for (const [way, ...f] of all) { const k = f.join(' | '); by.set(k, [...(by.get(k) ?? []), way]); }
for (const [k, at] of [...by].sort(([a], [b]) => a.localeCompare(b))) process.stdout.write(`${k}  [${at.length === ways.length ? 'everywhere' : at.join(', ')}]\n`);
process.stdout.write(`${by.size} found, ${ways.length} ways\n`);
process.exit(by.size ? 1 : 0);
