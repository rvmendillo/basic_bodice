// Pages over the tab on screen, and the browser's history (story 11.2, spec studio-screens): Back goes where one came from.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trail } from '../js/studio/nav.js';

/**
 * A browser's history: go() is done later, as in a real one, and an entry written meanwhile would be written where it still
 * is. `turn()`: do what was asked. `swipe(n)`: the person goes back (−1) or forward (+1). `link(url)`: a link inside the app.
 */
function browser({ refuse = false, state = null } = {}) {
  const list = [{ state, url: '#studio-today' }], asked = [];
  let at = 0, left = false, told = () => {};
  const land = (i) => { if (i < 0) { left = true; return; } at = Math.min(i, list.length - 1); told(list[at].state); };
  return {
    list, asked, get at() { return at; }, get left() { return left; }, set told(fn) { told = fn; },
    get state() { return list[at].state; }, get length() { return list.length; },
    pushState(s, _, url) { if (refuse) throw new Error('refused'); assert.equal(asked.length, 0, 'nothing is written on the way'); list.splice(at + 1); list.push({ state: structuredClone(s), url }); at++; },
    replaceState(s, _, url) { if (refuse) throw new Error('refused'); assert.equal(asked.length, 0, 'nothing is written on the way'); list[at] = { state: structuredClone(s), url }; },
    go(n) { asked.push(n); },
    turn() { const n = asked.splice(0).reduce((x, y) => x + y, 0); if (n) land(at + n); },
    swipe(n) { land(at + n); },
    link(url) { list.splice(at + 1); list.push({ state: null, url }); at++; told(null); },
  };
}
function studio(options) {
  const hist = browser(options), seen = [];
  let view = '#studio-today';
  const nav = trail({ hist, address: () => view, moved: (closed) => seen.push(closed?.page ?? null) });
  hist.told = (s) => nav.turned(s);
  return { nav, hist, seen, to: (tab) => { view = `#studio-${tab}`; nav.show(tab); }, away: () => { view = '#measure'; nav.leave(); } };
}
const names = (nav) => nav.pages.map((p) => p.id ?? p.page).join(' ');
const p = (id, more = {}) => ({ page: 'order', id, top: 40, from: `order:${id}`, back: 'Orders', ...more });

test('pages: each has an entry, Back on the page closes it and the entry, and the browser\'s Back does the same', () => {
  const { nav, hist, seen, to } = studio();
  to('today'); assert.equal(nav.page, null); assert.deepEqual(hist.state, { st: 0, tab: 'today', pages: [] }); assert.equal(hist.scrollRestoration, 'manual');
  nav.open(p('a')); nav.open(p('b'));
  assert.equal(names(nav), 'a b'); assert.equal(hist.length, 3);
  assert.deepEqual(hist.state, { st: 2, tab: 'today', pages: [{ page: 'order', id: 'a' }, { page: 'order', id: 'b' }] }, 'no names, no places on the screen');
  assert.equal(nav.back().id, 'b'); assert.equal(names(nav), 'a', 'at once, before the browser is there'); assert.deepEqual(hist.asked, [-1]);
  hist.turn(); assert.equal(hist.at, 1); assert.deepEqual(seen, [], 'our own going back is not the person\'s');
  hist.swipe(-1); assert.equal(names(nav), ''); assert.deepEqual(seen, ['order']); assert.equal(hist.at, 0); assert.ok(!hist.left, 'the app stays open');
  assert.equal(nav.back(), null, 'nothing to close');
});
test('pages: forward opens again what a swipe closed', () => {
  const { nav, hist, seen, to } = studio();
  to('today'); nav.open(p('a')); nav.open(p('b')); hist.swipe(-1); hist.swipe(-1); assert.equal(names(nav), '');
  hist.swipe(1); assert.equal(names(nav), 'a'); hist.swipe(1); assert.equal(names(nav), 'a b'); assert.deepEqual(seen, ['order', 'order', null, null]);
  nav.back(); hist.turn(); assert.equal(names(nav), 'a'); assert.equal(hist.at, 1);
});
test('pages: a swipe back over two pages closes both, to the row the lower one was opened from', () => {
  const { nav, hist, to, seen } = studio();
  to('today'); nav.open(p('a')); nav.open({ page: 'quote', id: 'q' }); hist.swipe(-2); assert.equal(names(nav), ''); assert.deepEqual(seen, ['order']);
});
test('pages: two quick taps on Back never leave the app', () => {
  const { nav, hist, seen, to } = studio();
  to('orders'); nav.open(p('a')); nav.open(p('b')); nav.open(p('c'));
  nav.back(); nav.back(); assert.equal(names(nav), 'a'); assert.deepEqual(hist.asked, [-1], 'one at a time');
  hist.turn(); assert.deepEqual(hist.asked, [-1]); hist.turn(); assert.equal(hist.at, 1); assert.ok(!hist.left); assert.deepEqual(seen, []);
  assert.deepEqual(hist.state.pages, [{ page: 'order', id: 'a' }]);
});
test('pages: a page opened before the browser is back is there, and one more Back closes it', () => {
  const { nav, hist, seen, to } = studio();
  to('orders'); nav.open(p('a')); nav.back(); nav.open(p('b')); assert.equal(hist.length, 2);
  hist.turn(); assert.equal(names(nav), 'b'); assert.equal(hist.state.st, 1); assert.equal(hist.state.pages[0].id, 'b'); assert.equal(hist.length, 2); assert.deepEqual(seen, []);
  hist.swipe(-1); assert.equal(names(nav), ''); assert.deepEqual(seen, ['order']); assert.equal(hist.at, 0);
});
test('pages: a browser that is slow, or forgot what it was asked, is not asked twice', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const o = studio(); o.to('orders'); o.nav.open(p('a')); o.nav.open(p('b')); o.nav.back(); o.hist.asked.length = 0; // forgotten
  t.mock.timers.tick(2000); assert.deepEqual(o.hist.asked, [], 'it might still come'); assert.equal(o.hist.at, 2);
  o.nav.open(p('c')); assert.equal(o.hist.at, 2); assert.deepEqual(o.hist.state.pages.map((x) => x.id), ['a', 'c']); o.hist.swipe(-1); assert.equal(names(o.nav), 'a');
  const s = studio(); s.to('orders'); s.nav.open(p('a')); s.nav.back(); s.nav.open(p('b')); s.nav.open(p('c')); s.hist.asked.length = 0;
  t.mock.timers.tick(2000); assert.equal(s.hist.at, 2, 'what was opened meanwhile has its entries'); assert.deepEqual(s.hist.state.pages.map((x) => x.id), ['b', 'c']);
  const l = studio(); l.to('orders'); l.nav.open(p('a')); l.nav.back(); t.mock.timers.tick(2000); l.hist.turn(); assert.equal(names(l.nav), ''); assert.deepEqual(l.seen, [], 'late, and still ours'); assert.equal(l.hist.at, 0);
});
test('pages: each tab keeps its own, and the browser is as deep as the tab on screen', () => {
  const { nav, hist, to } = studio();
  to('today'); nav.open(p('a')); nav.open(p('b'));
  to('clients'); assert.equal(names(nav), ''); hist.turn(); assert.equal(hist.at, 0); assert.equal(hist.list[0].url, '#studio-clients', 'the address is the tab\'s, not what the entry had');
  nav.open({ page: 'client', id: 'mara' }); to('today'); assert.equal(names(nav), 'a b'); assert.equal(hist.at, 2); assert.deepEqual(hist.state.pages.map((x) => x.id), ['a', 'b']);
  hist.swipe(-1); assert.equal(names(nav), 'a'); to('clients'); assert.equal(names(nav), 'mara'); assert.equal(hist.at, 1);
});
test('pages: in the place of others, put right by a new record, and none for another person', () => {
  const { nav, hist, to } = studio();
  to('orders'); nav.open(p('a', { top: 700 })); nav.swap({ page: 'quote', id: 'q' });
  assert.deepEqual(nav.page, { page: 'quote', id: 'q', top: 700, from: 'order:a', back: 'Orders' }); assert.equal(hist.length, 2); assert.equal(hist.state.pages[0].page, 'quote');
  nav.open(p('b')); nav.only(p('c')); assert.equal(names(nav), 'c'); hist.turn(); assert.equal(hist.at, 1); assert.equal(hist.state.pages[0].id, 'c', 'a reload opens what was seen');
  nav.only(); assert.equal(names(nav), ''); hist.turn(); assert.equal(hist.at, 0);
  nav.swap(p('d')); assert.equal(names(nav), 'd');
  to('money'); hist.turn(); nav.open({ page: 'payment', id: 'd' }); nav.open({ page: 'payment-edit', id: 'd' }); nav.became('d', 'e'); assert.equal(names(nav), 'e e'); assert.deepEqual(hist.state.pages.map((x) => x.id), ['e', 'e']); assert.equal(hist.length, 3);
  to('orders'); hist.turn(); assert.equal(names(nav), 'e', 'on every tab that shows it');
  nav.forget(); hist.turn(); assert.equal(names(nav), ''); to('money'); assert.equal(names(nav), '');
});
test('pages: open again after a reload, on their own tab only', () => {
  const kept = { st: 1, tab: 'orders', pages: [{ page: 'order', id: 'a' }] };
  const o = studio({ state: kept }); o.to('orders'); assert.equal(names(o.nav), 'a'); assert.deepEqual(o.hist.asked, []);
  const t = studio({ state: kept }); t.to('today'); assert.equal(names(t.nav), ''); assert.deepEqual(t.hist.asked, [-1], 'the entries left over are gone back over');
  const odd = studio({ state: { st: 2, tab: 'orders', pages: [] } }); odd.to('orders'); assert.equal(names(odd.nav), '');
});
test('pages: another part of the app has its own Back', () => {
  const { nav, hist, seen, to, away } = studio();
  to('today'); nav.open(p('a')); away(); hist.turn(); assert.equal(hist.at, 0); assert.equal(hist.list[0].url, '#measure'); assert.equal(hist.scrollRestoration, 'auto'); away(); assert.deepEqual(hist.asked, [], 'once');
  hist.swipe(1); assert.deepEqual(hist.asked, [-1], 'forward has nothing to show there'); hist.turn(); assert.deepEqual(seen, []);
  to('today'); assert.equal(names(nav), 'a', 'still open when they are back'); assert.equal(hist.at, 1);
});
test('pages: forward to a page of another tab goes nowhere, and a link in the app keeps its address and closes nothing', () => {
  const { nav, hist, seen, to } = studio();
  to('today'); nav.open(p('a')); to('orders'); hist.turn();
  hist.swipe(1); assert.deepEqual(hist.asked, [-1]); hist.turn(); assert.equal(hist.at, 0); assert.equal(names(nav), ''); assert.deepEqual(seen, []);
  nav.open(p('b')); hist.link('#tag=made-up'); assert.equal(hist.list.at(-1).url, '#tag=made-up', 'the app still has to read it'); assert.equal(names(nav), 'b'); assert.deepEqual(seen, []);
  hist.swipe(-1); assert.equal(names(nav), 'b'); assert.deepEqual(seen, []);
});
test('pages: work without entries where the browser refuses them', () => {
  const { nav, seen, to } = studio({ refuse: true });
  to('today'); nav.open(p('a')); nav.open(p('b')); assert.equal(names(nav), 'a b'); assert.equal(nav.back().id, 'b'); assert.equal(names(nav), 'a'); assert.deepEqual(seen, []);
});
