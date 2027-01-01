// The app updating itself, in a real browser with its real service worker, on the published build: this version installed,
// then a newer one published over it, on a server that lets files be kept for 10 minutes as GitHub Pages does.
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { site as build } from '../../scripts/build-pages.mjs';
import { VERSION } from '../../js/version.js';
import { SAFARI } from './parts.mjs';
import { listen } from './server.mjs';

const NEXT = '9.9.9';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.webp': 'image/webp' };

/** The site: `dir` with `over` (path → text) laid on top; `late` (path → how often) still answers with the older file. */
async function pages(dir, users) {
  const site = { over: {}, before: {}, late: {}, asked: [] };
  return { site, ...await listen(createServer((q, r) => {
    const path = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html', file = join(dir, path);
    site.asked.push(path);
    let body = path === 'notes/users.enc.json' ? users : site.over[path];
    if (site.late[path] > 0) { site.late[path]--; body = site.before[path]; }
    if (body === undefined && existsSync(file) && !statSync(file).isDirectory()) body = readFileSync(file);
    if (body === undefined) { r.writeHead(404); r.end(); return; }
    const etag = `"${createHash('sha1').update(body).digest('hex')}"`, h = { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'max-age=600', etag };
    if (q.headers['if-none-match'] === etag) { r.writeHead(304, h); r.end(); return; }
    r.writeHead(200, h); r.end(body);
  })) };
}
/** Version `v` of the build in `dir`, built the same way: the files that are not the same (path → text). */
function newer(dir, v) {
  const { texts } = build((f, text) => (['js/version.js', 'sw.js'].includes(f) ? text.replaceAll(`'${VERSION}'`, `'${v}'`) : text));
  const next = Object.fromEntries(Object.entries(texts).filter(([f, text]) => text !== readFileSync(join(dir, f), 'utf8')));
  if (!['index.html', 'js/app.js', 'js/version.js', 'sw.js'].every((f) => next[f])) throw new Error(`the next version changes only ${Object.keys(next).join(', ')}`);
  return next;
}

export async function updateChecks({ browser, device, ok, watch, out, users }) {
  const dir = process.env.E2E_ROOT ? new URL(`../../${process.env.E2E_ROOT}`, import.meta.url).pathname : join(out, 'site');
  if (!process.env.E2E_ROOT) execFileSync(process.execPath, [new URL('../../scripts/build-pages.mjs', import.meta.url).pathname, dir], { stdio: 'ignore' });
  const next = newer(dir, NEXT), before = { 'js/version.js': readFileSync(join(dir, 'js/version.js')) };

  /** This version installed on a new device, its site, and the helpers a check needs. `prepare(page)`: set up before it is used. */
  async function device1({ init = () => {}, sw = null, clock = false } = {}) {
    const { site, url, close, reach } = await pages(dir, users), ctx = await browser.newContext({ ...device, serviceWorkers: 'allow' });
    await ctx.addInitScript(() => { if (localStorage.getItem('bodice.toured.v1') === null) localStorage.setItem('bodice.toured.v1', '{"dressmaker":true,"designer":true,"studio":true}'); });
    await ctx.addInitScript(init);
    if (sw) site.over['sw.js'] = sw;
    const open = async () => {
      const p = await ctx.newPage(); watch(p, 'update');
      if (clock) await p.clock.install();
      await p.goto(url); await p.waitForSelector('#mtable tr', { state: 'attached' });
      return p;
    };
    const p = await open();
    await p.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated', null, { timeout: 30000 });
    const offline = (on) => (SAFARI ? reach(!on) : ctx.setOffline(on)); // server.mjs, listen
    return { ctx, site, url, open, p, offline, publish: () => { site.over = { ...next }; site.before = before; }, end: async () => { await ctx.close(); close(); } };
  }
  const running = (p) => p.evaluate(() => window.__bodice.VERSION); // what the page itself runs, whatever the worker has
  const back = (p) => p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }); // the app comes back to the front: it looks for updates
  const toast = (p) => p.evaluate(() => (document.getElementById('toast').hidden ? '' : document.querySelector('.toast-msg')?.textContent ?? ''));
  /** Until `how` says yes in the page, when it has to ask the browser first: waitForFunction takes the promise itself for a yes. */
  const until = async (p, how) => { for (let i = 0; i < 100; i++) { if (await p.evaluate(how)) return true; await p.waitForTimeout(200); } return false; };
  const waits = (p, how) => p.waitForFunction(how, null, { timeout: 20000 }).then(() => true, () => false);
  const isNext = async (p) => { // it restarts meanwhile, so asked again and again
    for (let i = 0; i < 100; i++) { if (await running(p).catch(() => '') === NEXT) { await p.waitForSelector('#mtable tr, #app-lock:not([hidden])', { state: 'attached' }); return true; } await p.waitForTimeout(150).catch(() => {}); }
    return false;
  };
  /** A newer version is downloaded and waits. */
  const downloaded = (p) => until(p, async () => !!(await navigator.serviceWorker.getRegistration())?.waiting);
  /** The program files the page loaded that are not the next version's own: [] when it runs that version whole. */
  const NEW = JSON.parse(next['sw.js'].match(/=(\{"[^{}]+"\})/)[1]);
  const foreign = async (p) => (await p.evaluate(() => [...performance.getEntriesByType('resource')].map((e) => e.name))).map((u) => new URL(u))
    .filter((u) => /\.(js|css)$/.test(u.pathname) && u.searchParams.get('v') !== NEW[u.pathname.slice(1)]).map((u) => `${u.pathname}${u.search}`);

  const checks = {
    async 'left open and untouched'() {
      const d = await device1();
      await d.offline(true); await d.p.reload(); await d.p.waitForSelector('#mtable tr', { state: 'attached' });
      ok('update: installed, the app and every screen open offline, also ones never opened', await d.p.evaluate(async () => !!(await import('./js/studio/ui.js')).render && !!(await import('./js/styles/kids.js')) && !!(await import('./js/tour.js'))));
      await d.offline(false);
      d.site.asked.length = 0; await d.p.reload(); await d.p.waitForSelector('#mtable tr', { state: 'attached' });
      ok('update: opened again, the app comes from the device: only the update check and the users file are asked', d.site.asked.every((f) => ['sw.js', 'notes/users.enc.json'].includes(f)), d.site.asked.join());
      d.publish(); d.site.late['js/version.js'] = 2; d.site.asked.length = 0; await back(d.p);
      ok('update: published within 10 minutes of the last opening, it starts by itself in the new version', await isNext(d.p) && await running(d.p) === NEXT);
      const changed = [...Object.keys(next).filter((f) => f !== 'sw.js'), 'js/version.js', 'js/version.js'].sort().join(), came = d.site.asked.filter((f) => f !== 'sw.js' && !f.startsWith('notes/')).sort().join();
      ok('update: only what changed is downloaded (asked again while the site still gives the old file)', came === changed, `${came} for ${changed}`);
      const others = await foreign(d.p); // Safari went on with the program files of the page before, until the app was closed
      ok('update: every program file of the page that restarted is the new version\'s', others.length === 0, others.join());
      ok('update: it says so once', await waits(d.p, () => document.querySelector('.toast-msg')?.textContent === 'Updated to version 9.9.9.'), await toast(d.p));
      await d.offline(true); await d.p.reload(); await d.p.waitForSelector('#mtable tr', { state: 'attached' });
      ok('update: the new version works offline', await running(d.p) === NEXT);
      await d.end();
    },
    async 'in use'() {
      const d = await device1({ clock: true });
      await d.p.click('#btn-about'); d.publish(); await back(d.p);
      const waiting = await downloaded(d.p);
      await d.p.waitForFunction(() => !document.getElementById('update-now').hidden, null, { timeout: 5000 }).catch(() => {});
      ok('update: with a sheet open it downloads and waits; About says it is ready', waiting && await running(d.p) === VERSION && await d.p.isVisible('#update-now')
        && (await d.p.textContent('#update-status')).startsWith('Version 9.9.9 is ready. It starts by itself'), await d.p.textContent('#update-status'));
      await d.p.click('#sheet-about [data-close]');
      await d.p.click('.tab[data-view="view-steps"]');
      await d.p.clock.fastForward(60e3); await d.p.waitForTimeout(300);
      ok('update: a minute later, still in use: nothing restarts, nothing is asked', await running(d.p) === VERSION && !/9\.9\.9/.test(await toast(d.p)));
      // half a form typed in the Studio: never lost
      await d.p.click('.tab[data-view="view-measure"]'); await d.p.click('#view-measure .seg-mode button[data-v="studio"]'); await d.p.click('.tab[data-view="view-st-clients"]');
      const name = d.p.locator('#st-clients input[name="name"]').first(); await name.waitFor({ state: 'attached' });
      await name.evaluate((e) => { for (let x = e.closest('details'); x; x = x.parentElement?.closest('details')) x.open = true; });
      await name.fill('Half a na');
      await d.p.clock.fastForward(20 * 60e3); await d.p.waitForTimeout(500);
      ok('update: a form half typed keeps it waiting, however long', await running(d.p) === VERSION && await name.inputValue() === 'Half a na');
      await name.fill('');
      await d.p.clock.fastForward(11 * 60e3);
      ok('update: left alone for 10 minutes with nothing typed, it starts', await isNext(d.p));
      await d.end();
    },
    async 'closed and opened'() {
      const d = await device1();
      await d.p.click('#btn-about'); d.publish(); await back(d.p); const waiting = await downloaded(d.p);
      const other = await d.ctx.newPage(); await other.goto('about:blank'); await d.p.close(); // the app closed while a version waits
      await d.offline(true); d.site.asked.length = 0; const p = await d.open();
      ok('update: closed while a version waited: the next opening is the new version, also without a connection', waiting && await isNext(p) && d.site.asked.length === 0, d.site.asked.join());
      await d.end();
    },
    async 'turned off'() {
      const d = await device1({ init: () => localStorage.setItem('bodice-auto-update', '{"on":false}') });
      d.publish(); await back(d.p);
      const said = await waits(d.p, () => document.querySelector('.toast-msg')?.textContent === 'Version 9.9.9 is ready.');
      await back(d.p); await back(d.p); await d.p.waitForTimeout(800);
      ok('update: turned off, it is offered and never restarts by itself', said && await running(d.p) === VERSION && (await d.p.textContent('.toast-action')) === 'Restart now', await toast(d.p));
      await d.p.click('.toast-action');
      ok('update: Restart now starts the new version', await isNext(d.p));
      await d.end();
    },
    async 'on the lock screen'() {
      const d = await device1();
      await d.p.click('#btn-about'); await d.p.check('#lock-app'); await d.p.fill('#lock-name', 'Ana'); await d.p.fill('#lock-new-pass', 'made up phrase'); await d.p.click('#lock-enable');
      await waits(d.p, () => /locked|lock is on|asks/i.test(document.querySelector('.toast-msg')?.textContent ?? '') || document.getElementById('lock-app').checked);
      await d.p.click('#sheet-about [data-close]');
      await d.p.fill('#m-bust', '37').catch(() => {}); // a change, kept encrypted
      await d.p.reload(); await d.p.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
      await d.p.fill('#lock-pass', 'made up'); d.publish(); await back(d.p); await downloaded(d.p); await d.p.waitForTimeout(500);
      ok('update: a passphrase half typed on the lock screen is not interrupted', await running(d.p) === VERSION && (await d.p.inputValue('#lock-pass')) === 'made up');
      await d.p.fill('#lock-pass', ''); await back(d.p);
      ok('update: on the lock screen, with nothing typed, it starts before anything is opened', await isNext(d.p) && await d.p.isVisible('#app-lock'));
      await d.p.fill('#lock-pass', 'made up phrase'); await d.p.click('#lock-unlock'); await d.p.waitForSelector('#app-lock', { state: 'hidden' });
      ok('update: the lock opens the same data in the new version', (await d.p.evaluate(() => window.__bodice.data().profiles.length)) >= 1);
      await d.end();
    },
    async 'over a version before 1.54'() {
      const d = await device1({ sw: readFileSync(new URL('../fixtures/sw-1.53.1.js.txt', import.meta.url)) }); // its worker, which knows nothing of waiting
      await d.p.click('#btn-about'); // in use
      d.publish(); await back(d.p);
      ok('update: over the worker of 1.53.1, the new one takes its place at once', await until(d.p, async () => { const all = await caches.keys(); return all.some((n) => n.startsWith('bodice-9.9.9')) && !all.includes('bodice-1.53.1'); }));
      await d.p.click('#sheet-about [data-close]'); await d.p.reload();
      ok('update: and the next start is the new version, whole', await isNext(d.p));
      await d.end();
    },
  };
  await Promise.all(Object.entries(checks).map(async ([name, run]) => { try { await run(); } catch (e) { ok(`update, ${name}: ran to the end`, false, e.message.split('\n').slice(0, 3).join(' ')); } }));
}
