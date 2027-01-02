// Parts of the app that load when they are first needed (js/ondemand.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { onDemand, stopped } from '../js/ondemand.js';

test('a part loads once, however often it is needed', async () => {
  const asked = [], part = onDemand(async (again) => { asked.push(again); return { n: asked.length }; });
  const [a, b] = await Promise.all([part(), part()]);
  assert.equal(a, b); assert.equal(await part(), a);
  assert.deepEqual(asked, ['']);
});
test('a load that failed is not kept: the next one asks at an address of its own, as a browser may remember the one that failed', async () => {
  const asked = []; let online = false;
  const part = onDemand(async (again) => { asked.push(again); if (!online) throw new Error('offline'); return 'loaded'; });
  await assert.rejects(part(), /offline/); await assert.rejects(Promise.all([part(), part()]), /offline/);
  online = true;
  assert.equal(await part(), 'loaded'); assert.equal(await part(), 'loaded');
  assert.deepEqual(asked, ['', '?again=1', '?again=2']);
});
test('a real file loads at such an address', async () => {
  let first = true;
  const part = onDemand((again) => (first ? (first = false, Promise.reject(new Error('offline'))) : import(`../js/day.js${again}`)));
  await assert.rejects(part());
  assert.match((await part()).today(), /^\d{4}-\d\d-\d\d$/);
});
test('what the part itself imports is fetched first: without it nothing is imported, and the next time works', async (t) => {
  let online = false, imported = 0;
  t.mock.method(globalThis, 'fetch', async (f) => { if (!online) throw new TypeError('Failed to fetch'); return { ok: f !== 'gone.js', status: f === 'gone.js' ? 404 : 200 }; });
  const part = onDemand(async () => ++imported, ['three.js', 'two.js']);
  await assert.rejects(part(), /Failed to fetch/); assert.equal(imported, 0);
  online = true; assert.equal(await part(), 1); assert.equal(await part(), 1);
  await assert.rejects(onDemand(async () => ++imported, ['gone.js'])(), /could not be loaded \(404\)/); assert.equal(imported, 1);
});
test('why a part did not load: in words, whatever the browser calls it', () => {
  for (const m of ['Failed to fetch dynamically imported module: https://x/js/studio/ui.js', 'Importing a module script failed.', 'Load failed', 'error loading dynamically imported module']) assert.match(stopped(new TypeError(m)), /^a part of the app could not be loaded\. Connect/);
  assert.equal(stopped(new Error('This pattern has no front.')), 'This pattern has no front.'); assert.match(stopped(new Event('error')), /^it stopped/); assert.match(stopped(null), /^it stopped/);
});
