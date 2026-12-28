// Parts of the app that load when they are first needed (js/ondemand.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { onDemand } from '../js/ondemand.js';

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
