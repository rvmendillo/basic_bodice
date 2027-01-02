// Browser performance: the published (minified) build on an emulated iPhone 13, CPU slowed 4x and a fast 4G network,
// measured with the browser's own timings. Fails when a budget is passed. Run: npm run perf (builds _site first).
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { serve } from '../e2e/server.mjs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const root = new URL('../../', import.meta.url).pathname;
const srv = await serve(join(root, '_site'));
const b = await chromium.launch();
const results = [];
const check = (what, value, budget, unit = 'ms') => results.push({ what, value: Math.round(value), budget, unit, ok: value <= budget });
try {
  const ctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' }); // a first visit: nothing cached
  // The app's own screens are measured: the published users file lists approved devices, so this unregistered browser
  // would open on Register this device (1.39.1). With no users file, nobody is approved yet and the app opens.
  await ctx.route(/\/notes\/users\.enc\.json(\?.*)?$/, (r) => r.fulfill({ status: 404, body: '' }));
  const pg = await ctx.newPage();
  const cdp = await ctx.newCDPSession(pg);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 9e6 / 8, uploadThroughput: 3e6 / 8 });
  await pg.addInitScript(() => {
    window.__perf = { lcp: 0, long: 0 };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.long += Math.max(0, e.duration - 50); }).observe({ type: 'longtask', buffered: true });
  });
  const t0 = Date.now();
  await pg.goto(`${srv.url}index.html`);
  await pg.waitForSelector('#mtable tr', { state: 'attached' });
  const ready = Date.now() - t0;
  await pg.waitForTimeout(500);
  const m = await pg.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0], fcp = performance.getEntriesByName('first-contentful-paint')[0];
    const bytes = performance.getEntriesByType('resource').reduce((n, r) => n + r.transferSize, nav.transferSize);
    return { fcp: fcp.startTime, lcp: window.__perf.lcp, long: window.__perf.long, load: nav.loadEventEnd, bytes };
  });
  check('first contentful paint', m.fcp, 1800);
  check('largest contentful paint', m.lcp, 2500);
  check('ready to type (measurements shown)', ready, 3000);
  check('total blocking time while loading', m.long, 600);
  check('first load transfer (gzipped)', m.bytes / 1024, 300, 'KB');

  // A measurement typed: the pattern is drafted and drawn again (the pattern open). Since 1.39.0 the pattern is inside Draft.
  const toPattern = async () => { await pg.click('.tab[data-view="view-steps"]'); await pg.click('#btn-see-pattern'); };
  await toPattern();
  await pg.waitForSelector('#pattern-canvas svg');
  const tab = await pg.evaluate(async () => {
    const tabs = [...document.querySelectorAll('.tab')], a = performance.now();
    tabs.find((t) => t.dataset.view === 'view-measure').click(); tabs.find((t) => t.dataset.view === 'view-steps').click(); document.getElementById('btn-see-pattern').click();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return performance.now() - a;
  });
  check('open the pattern from Measure (Draft, See the pattern; drawn)', tab, 400);
  const redraw = await pg.evaluate(async () => {
    const f = document.getElementById('f-bust'), a = performance.now();
    f.value = '36'; f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true }));
    window.__bodice.render?.();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return performance.now() - a;
  });
  check('a measurement changed: drafted, checked and drawn', redraw, 300);

  // The 3D view: three.js, the body and the drape, on the slowed phone, until its first picture is on the screen (story 12.1).
  const drawn = async () => { await pg.waitForFunction(() => document.getElementById('view3d-status').hidden, null, { timeout: 120000 }); await pg.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); })); };
  const v0 = Date.now();
  await pg.click('#view-3d'); await drawn();
  check('3D view drawn (body shaped, bodice sewn and draped, CPU 4x slower)', Date.now() - v0, 8000);
  await pg.click('#sheet-3d [data-close]');
  // A complex style in 3D (story 8.6): the mermaid skirt sewn from its own pieces, within the bodice's budget x1.5.
  await pg.click('.tab[data-view=view-measure]'); await pg.click('#btn-style');
  await pg.click('#seg-family button[data-v="skirt"]'); await pg.click('.style-card[data-id="skirt-mermaid"]');
  await pg.waitForFunction(() => window.__bodice.state.result?.style === 'skirt-mermaid');
  await toPattern();
  const s0 = Date.now();
  await pg.click('#view-3d'); await drawn();
  check('3D view of a style drawn (mermaid skirt from its own pieces, CPU 4x slower)', Date.now() - s0, 12000);
  await pg.click('#sheet-3d [data-close]');
  await pg.click('.tab[data-view=view-measure]'); await pg.click('#btn-style');
  await pg.click('#seg-family button[data-v="bodice"]'); await pg.click('.style-card[data-id="bodice-basic"]');
  await pg.waitForFunction(() => window.__bodice.state.style === '');
  await toPattern();

  // The Full CAD check, engines downloaded once on a fast network.
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 20, downloadThroughput: 50e6 / 8, uploadThroughput: 10e6 / 8 });
  const c0 = Date.now();
  await pg.click('#cad-run');
  await pg.waitForFunction(() => document.querySelectorAll('#cad-out li.geo-ok, #cad-out li.geo-bad').length >= 3, null, { timeout: 180000 });
  check('Full CAD check, first time (download about 17 MB at 50 Mbit/s)', Date.now() - c0, 30000);
  const c1 = Date.now();
  await pg.click('#cad-run');
  await pg.waitForFunction(() => document.querySelector('#cad-out li')?.textContent.startsWith('✓'), null, { timeout: 60000 });
  check('Full CAD check again (engines loaded)', Date.now() - c1, 3000);
} finally {
  await b.close(); srv.close();
}
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'} | ${r.what}: ${r.value} ${r.unit} (budget ${r.budget} ${r.unit})`);
const failed = results.filter((r) => !r.ok).length;
console.log(`${failed} over budget of ${results.length}`);
process.exitCode = failed ? 1 : 0;
