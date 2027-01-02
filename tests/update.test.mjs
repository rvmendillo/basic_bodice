// The app's own updates (js/update.js): when a new version starts by itself, when it is offered, and that a version that
// does not start is never a loop. A made-up service worker container stands for the browser's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { goodMoment, isNewer, updates, workerVersion, TIMES } from '../js/update.js';

const tick = (ms = 5) => new Promise((ok) => { setTimeout(ok, ms); });
/** Wait for `seen()`, for as long as a busy computer may need; what never happens is given 40 looks. */
const until = async (seen) => { for (let i = 0; i < 40 && !seen(); i++) await tick(); };
const calm = { busy: false, locked: false, hasLock: true, touched: true, openFor: 1e6, awayFor: 0, idleFor: 0 };

test('a good moment: the lock screen, just opened, left alone, or back after a while with no lock; never when busy', () => {
  assert.equal(goodMoment(calm), false, 'in use');
  assert.equal(goodMoment({ ...calm, locked: true }), true);
  assert.equal(goodMoment({ ...calm, locked: true, busy: true }), false, 'a request or a passphrase half typed on the lock screen');
  assert.equal(goodMoment({ ...calm, touched: false, openFor: 1000 }), true, 'just opened');
  assert.equal(goodMoment({ ...calm, touched: false, openFor: TIMES.fresh }), false);
  assert.equal(goodMoment({ ...calm, awayFor: TIMES.away }), false, 'with a lock, coming back would ask for Face ID again');
  assert.equal(goodMoment({ ...calm, hasLock: false, awayFor: TIMES.away }), true);
  assert.equal(goodMoment({ ...calm, idleFor: TIMES.idle }), true);
  assert.equal(goodMoment({ ...calm, idleFor: TIMES.idle, busy: true }), false);
});

test('versions compare as numbers', () => {
  assert.ok(isNewer('1.10.0', '1.9.2') && isNewer('2.0', '1.99.99') && isNewer('1.0.1', '1.0'));
  assert.ok(!isNewer('1.9.2', '1.10.0') && !isNewer('1.0', '1.0.0'));
});

/** A worker that says it is `v` (null: it never answers) and, told to take over, becomes the controller and, a moment later, active (`slow`: only when told). */
function madeWorker(v, sw) {
  const w = new EventTarget();
  w.state = 'installed'; w.said = [];
  w.postMessage = (m, ports) => {
    w.said.push(m.type);
    if (m.type === 'version' && v !== null) ports[0].postMessage(v);
    if (m.type === 'take-over' && !w.stuck) { w.state = 'activating'; sw.controller = w; sw.dispatchEvent(new Event('controllerchange')); if (!w.slow) setTimeout(w.active, 2); }
  };
  w.active = () => { w.state = 'activated'; w.dispatchEvent(new Event('statechange')); };
  return w;
}
/** An open app of version 1.54.0 with a made-up browser around it. */
function app({ controller = true, on = true, moment = calm, session = new Map(), fails = false, version = '1.54.0' } = {}) {
  const sw = new EventTarget(), reg = new EventTarget(), log = { restarts: 0, offers: [], looks: 0 }, a = { sw, reg, log, on, moment, clock: 0, session };
  sw.controller = controller ? {} : null;
  Object.assign(reg, { installing: null, waiting: null, update: async () => { log.looks++; if (a.updateFails) throw new Error('offline'); if (a.updateHangs) await new Promise(() => {}); } });
  sw.register = async () => { if (fails) throw new Error('blocked'); return reg; };
  a.up = updates({ sw, version, auto: () => a.on, state: () => a.moment, restart: () => { log.restarts++; }, now: () => a.clock, waits: { look: 5, lock: 20, asked: 40, active: 60, answer: 30 },
    offer: (v, go) => { log.offers.push(v); a.tap = go; },
    session: { getItem: (k) => session.get(k) ?? null, setItem: (k, v) => session.set(k, v), removeItem: (k) => session.delete(k) } });
  /** A new version arrives: found, downloaded, waiting. */
  a.arrives = async (v) => {
    const w = madeWorker(v, sw); w.state = 'installing'; reg.installing = w; reg.dispatchEvent(new Event('updatefound'));
    w.state = 'installed'; reg.installing = null; reg.waiting = w; w.dispatchEvent(new Event('statechange'));
    await until(() => a.up.waiting === v || log.restarts > 0); return w;
  };
  return a;
}

test('by itself: it waits while the app is in use, and starts at the first good moment', async () => {
  const a = app(); await a.up.start();
  assert.equal(a.up.waiting, null); assert.equal(a.up.settle(), false);
  const w = await a.arrives('1.55.0');
  assert.equal(a.up.waiting, '1.55.0');
  assert.deepEqual([a.log.restarts, a.log.offers, w.said], [0, [], ['version']], 'nothing said, nothing lost');
  a.moment = { ...calm, locked: true };
  assert.equal(a.up.settle(), true);
  assert.deepEqual(w.said, ['version', 'take-over']);
  await until(() => a.log.restarts); assert.equal(a.log.restarts, 1);
  assert.equal(a.up.settle(), true); a.up.go(); a.up.leave(); a.sw.dispatchEvent(new Event('controllerchange')); await tick(30);
  assert.equal(a.log.restarts, 1, 'once');
  // the page that comes up says so, once
  const after = app({ session: a.session, version: '1.55.0' });
  assert.equal(after.up.updated(), '1.55.0'); assert.equal(after.up.updated(), null);
});

/** A new version that is slow to take over: the old worker is still busy. */
async function busyWorker(a, v = '1.55.0') {
  const w = madeWorker(v, a.sw); w.stuck = true; a.reg.installing = w; a.reg.dispatchEvent(new Event('updatefound')); w.dispatchEvent(new Event('statechange'));
  await until(() => a.up.waiting === v || w.said.includes('take-over')); return w;
}
test('the old worker is still busy: by itself the page waits until the new one has taken over, then restarts, if nothing was begun meanwhile', async () => {
  const lock = { ...calm, locked: true }, a = app({ moment: lock }); await a.up.start();
  const w = await busyWorker(a); await tick(60);
  assert.deepEqual([w.said, a.log.restarts, a.session.size], [['version', 'take-over'], 0, 0], 'a restart now would open the old version again');
  assert.equal(a.up.settle(), true); a.up.settle(); assert.equal(w.said.length, 2, 'asked once');
  w.state = 'activated'; await until(() => a.log.restarts); // it does not even say so
  assert.equal(a.log.restarts, 1); assert.equal(a.session.get('bodice-updated'), '1.55.0');
  const b = app({ moment: lock }); await b.up.start(); const x = await busyWorker(b);
  b.moment = { ...calm, busy: true }; x.state = 'activated'; b.sw.controller = x; b.sw.dispatchEvent(new Event('controllerchange')); await tick(30); // they began to type
  assert.equal(b.log.restarts, 0); assert.equal(b.up.settle(), false); assert.equal(b.session.size, 0);
  b.moment = lock; assert.equal(b.up.settle(), true); await until(() => b.log.restarts); assert.equal(b.log.restarts, 1);
});
test('the page restarts only once the new worker is fully in charge: before that, Safari would load it past the worker, which offline is an error page', async () => {
  const lock = { ...calm, locked: true }, a = app(); await a.up.start(); const w = await a.arrives('1.55.0'); w.slow = true;
  a.moment = lock; a.up.settle(); await tick(20); assert.deepEqual([w.state, a.log.restarts, a.session.size], ['activating', 0, 0]);
  w.active(); await until(() => a.log.restarts); assert.deepEqual([a.log.restarts, a.session.get('bodice-updated')], [1, '1.55.0']);
  const b = app(); await b.up.start(); const x = await b.arrives('1.55.0'); x.slow = true; // the browser never says that it is active
  b.moment = lock; b.up.settle(); await until(() => b.log.restarts); assert.deepEqual([x.state, b.log.restarts], ['activating', 1], 'not for ever');
  const c = app(); await c.up.start(); const y = await c.arrives('1.55.0'); y.slow = true; c.moment = lock; c.up.settle(); await tick();
  c.moment = calm; y.active(); await tick(); assert.equal(c.log.restarts, 0, 'used again in that moment'); c.up.go(); await until(() => c.log.restarts); assert.equal(c.log.restarts, 1);
});
test('the old worker stays busy: asked for, or when the app locks, the page restarts all the same, and tries again', async () => {
  const a = app({ on: false }); await a.up.start(); const w = await busyWorker(a); await until(() => a.tap); a.tap();
  await until(() => a.log.restarts); assert.deepEqual([a.log.restarts, w.said.at(-1), a.session.size], [1, 'take-over', 0], 'it did not start, so it is not said, and not given up');
  const b = app({ moment: { ...calm, locked: true } }); await b.up.start(); await busyWorker(b); await tick(30); assert.equal(b.log.restarts, 0);
  b.up.leave(); await until(() => b.log.restarts); assert.equal(b.log.restarts, 1, 'locking does not wait for long');
  await tick(30); assert.equal(b.log.restarts, 1);
});
test('a version that did not start is offered, never tried again by itself', async () => {
  const a = app({ moment: { ...calm, locked: true } }); await a.up.start(); await a.arrives('1.55.0'); await until(() => a.log.restarts); assert.equal(a.log.restarts, 1);
  const again = app({ session: a.session, moment: { ...calm, locked: true } }); // the old version came up again
  assert.equal(again.up.updated(), null, 'it does not say it was updated');
  again.reg.waiting = madeWorker('1.55.0', again.sw); await again.up.start();
  assert.deepEqual([again.log.restarts, again.log.offers], [0, ['1.55.0']]);
  again.tap(); await until(() => again.log.restarts); assert.equal(again.log.restarts, 1);
});

test('downloaded the last time the app was open: started as the app opens', async () => {
  const a = app({ moment: { ...calm, touched: false, openFor: 100 } });
  a.reg.waiting = madeWorker('1.55.0', a.sw); await a.up.start(); await until(() => a.log.restarts);
  assert.equal(a.log.restarts, 1);
});

test('turned off: offered once with its version, started only when asked; never by coming back or being left alone', async () => {
  const a = app({ on: false, moment: { ...calm, locked: true, idleFor: 1e9 } }); await a.up.start();
  await a.arrives('1.55.0');
  a.up.settle(); a.up.settle();
  assert.deepEqual([a.log.restarts, a.log.offers], [0, ['1.55.0']]);
  a.up.leave(); assert.equal(a.log.restarts, 1, 'the app locks itself: it restarts as it is'); assert.equal(a.session.size, 0);
  a.tap(); await until(() => a.log.restarts > 1); assert.equal(a.log.restarts, 2); assert.equal(a.session.get('bodice-updated'), '1.55.0');
});

test('the same version published again: started quietly, never announced', async () => {
  const a = app({ on: false }); await a.up.start();
  await a.arrives('1.54.0');
  assert.deepEqual([a.up.waiting, a.log.offers], [null, []]);
  const b = app({ moment: { ...calm, locked: true } }); await b.up.start(); await b.arrives('1.54.0'); await until(() => b.log.restarts);
  assert.equal(b.log.restarts, 1); assert.equal(b.up.updated(), null, 'nothing to say');
  const c = app(); await c.up.start(); const w = madeWorker(null, c.sw); // a worker that does not say its version in time
  assert.equal(await workerVersion(w, 10), null);
});

test('leaving anyway (the app locks): into the new version when one waits', async () => {
  const a = app(); await a.up.start(); a.up.leave(); assert.equal(a.log.restarts, 1);
  const b = app(); await b.up.start(); const w = await b.arrives('1.55.0'); b.up.leave(); await until(() => b.log.restarts);
  assert.ok(w.said.includes('take-over')); assert.equal(b.log.restarts, 1);
});

test('another tab started it, or the first install: only the first is an update', async () => {
  const a = app({ moment: { ...calm, locked: true } }); await a.up.start();
  const w = madeWorker('1.55.0', a.sw); w.state = 'activated'; a.sw.controller = w; a.sw.dispatchEvent(new Event('controllerchange')); await until(() => a.log.restarts);
  assert.equal(a.log.restarts, 1); assert.deepEqual(w.said, ['version'], 'it has taken over already');
  const b = app({ controller: false, moment: { ...calm, locked: true } }); await b.up.start();
  const first = madeWorker('1.54.0', b.sw); b.reg.installing = first; b.reg.dispatchEvent(new Event('updatefound')); first.dispatchEvent(new Event('statechange'));
  b.sw.controller = first; b.sw.dispatchEvent(new Event('controllerchange')); await tick();
  assert.equal(b.log.restarts, 0);
});

test('the very first worker, in charge before it says that it is installed (Safari on a slow phone): no update, and no restart', async () => {
  const a = app({ controller: false, moment: { ...calm, touched: false, openFor: 1000 } }), first = madeWorker('1.54.0', a.sw); first.state = 'installing'; a.reg.installing = first; await a.up.start();
  first.state = 'installed'; a.sw.controller = first; first.dispatchEvent(new Event('statechange')); a.sw.dispatchEvent(new Event('controllerchange')); first.active(); await tick(40);
  assert.equal(a.log.restarts, 0); assert.ok(!first.said.includes('take-over')); assert.equal(a.up.waiting, null);
  await a.arrives('1.54.1'); await until(() => a.log.restarts); assert.equal(a.log.restarts, 1, 'the next one is an update');
});

test('looking for updates: not too often, now when asked; offline or blocked is no error', async () => {
  const a = app(); await a.up.check(); assert.equal(a.log.looks, 0, 'not registered yet');
  await a.up.start(); await a.up.check(); await a.up.check(); assert.equal(a.log.looks, 1);
  a.clock = TIMES.check; await a.up.check(); assert.equal(a.log.looks, 2);
  a.updateFails = true; await a.up.check(true); assert.equal(a.log.looks, 3);
  a.updateFails = false; a.updateHangs = true; assert.equal((await a.up.look(async () => '1.54.0')).state, 'latest', 'a browser that never answers does not leave the button waiting');
  const none = app({ fails: true }); await none.up.start();
  assert.deepEqual(await none.up.look(async () => '9'), { state: 'none', version: '1.54.0' });
});

test('About › Check for updates: the latest, downloading, ready, or offline', async () => {
  const a = app(); await a.up.start();
  assert.deepEqual(await a.up.look(async () => '1.54.0'), { state: 'latest', version: '1.54.0' });
  assert.deepEqual(await a.up.look(async () => '1.55.0'), { state: 'downloading', version: '1.55.0' });
  assert.deepEqual(await a.up.look(async () => { throw new TypeError('offline'); }), { state: 'offline', version: '1.54.0' });
  await a.arrives('1.55.0');
  assert.deepEqual(await a.up.look(async () => '1.55.0'), { state: 'ready', version: '1.55.0' });
});
