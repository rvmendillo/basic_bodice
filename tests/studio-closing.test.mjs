// Closing the books (story 11.7; spec studio-accounting, constitution VII): a closed month stays as it was, whatever is written, unless
// the owner says why; and what another device recorded for it is shown. Made-up amounts only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOSING, closingOf, changedSince, closedError, sumsOn, upTo } from '../js/studio/closing.js';
import { openEntry } from '../js/studio/audit.js';
import { php } from '../js/studio/money.js';
import { winter, atelier } from './helpers/atelier.mjs';

const JAN = '2027-01-31', close = async ({ st, read }, to = JAN) => st.save('setting', CLOSING, { kind: 'closing', to, at: '2027-02-20', why: null, sums: sumsOn((await read()).journal(), to) });
const closed = { message: /The books are closed up to 2027-01-31\. Choose a later day, or let the owner do it, who says why\./ };
const books = async (a) => upTo((await a.read()).journal(), JAN);
test('after closing, nothing in the closed time is added, changed, voided back or deleted; each refusal says up to when', async () => {
  const a = await winter(), { st } = a; assert.equal(closingOf(await a.read()), null); await close(a); const before = await books(a);
  const tries = { 'an expense of January': () => st.create('expense', { category: 'rent', amount: '1', method: 'cash', date: '2027-01-20' }), 'another amount': () => st.update('rent', { amount: '6001' }), 'another day, from February into January': () => st.update('light', { date: '2027-01-08' }),
    'another day, out of January': () => st.update('rent', { date: '2027-02-05' }), 'deleting a payment': () => st.remove(['p2'], 'made-up'), 'deleting an order with all of its': () => st.remove(['column', 'price-column', 'p1', 'p2', 'use']), 'the price of an order from then': () => st.update('price-veil', { price: '6000' }),
    'a cheaper purchase of then': () => st.update('cloth', { price: '200', total: '2000' }), 'cloth used then': () => st.create('stock', { kind: 'withdrawal', material: 'satin', batch: 'b1', qty: '1', at: '2027-01-15', orderId: 'veil' }), 'a journal entry of one\'s own': () => st.create('journal', { date: JAN, memo: 'x', lines: [{ account: 1000, debit: '1' }, { account: 3000, credit: '1' }] }) };
  for (const [what, go] of Object.entries(tries)) { await assert.rejects(go, (e) => { assert.match(e.message, closed.message, what); assert.equal(e.closed, JAN, what); return true; }); }
  assert.equal(await books(a), before); assert.equal((await st.list('expense')).length, 3, 'nothing was written');
});
test('what does not change the closed time goes on: later days, notes and names, voiding now what was recorded then', async () => {
  const a = await winter(), { st } = a; await close(a); const before = await books(a);
  await st.create('expense', { category: 'rent', amount: '6000', method: 'bank', date: '2027-02-05' }); await st.update('rent', { memo: 'The shop, January' }); await st.update('column', { construction: 'Boned bodice' }); await st.update('satin', { name: 'Duchess satin, heavy' }); await st.update('mara', { phone: '0900 000 0009' });
  await st.archive('p2', { voided: { at: '2027-02-20', why: 'Typed twice' } }); await st.restore('p5', { voided: null }); await st.create('stock', { kind: 'withdrawal', material: 'satin', batch: 'b1', qty: '2', at: '2027-02-10', orderId: 'veil' });
  const right = await st.putRight('wages', { category: 'wages', amount: '1600', method: 'cash', date: JAN, booked: '2027-02-20' }, '2027-02-20'); assert.equal(right.replaces, 'wages'); assert.equal((await st.get('wages')).voided.why, 'Put right by a new entry');
  assert.equal(await books(a), before, 'January as it was'); const j = (await a.read()).journal(); assert.deepEqual(j.filter((e) => e.id === `exp:${right.id}` || e.id === 'void:exp:wages').map((e) => e.date), ['2027-02-20', '2027-02-20'], 'taken back and recorded anew on the day it was put right');
});
test('the owner may, and says why: the log keeps it with what was changed', async () => {
  const a = await winter(), { st, who } = a; await close(a); who.why = 'The receipt came late'; await st.update('rent', { amount: '6100' }); who.why = ''; await assert.rejects(st.update('rent', { amount: '6200' }), closed);
  const entries = (await st.backend.entries()).sort((x, y) => x.n - y.n), last = await openEntry(a.keys, entries.at(-1)); assert.equal(last.action, 'update'); assert.equal(last.closed, 'The receipt came late');
  assert.deepEqual(changedSince((await a.read()).journal(), closingOf(await a.read())).map((x) => [x.account, php(x.was), php(x.now)]), [[1010, '−₱3,500.00', '−₱3,600.00'], [6000, '₱6,000.00', '₱6,100.00']]);
});
test('only the owner opens closed books again, or closes them up to an earlier day; anyone who keeps them may close further', async () => {
  const a = await winter(), { st, who } = a; await close(a); who.manage = false;
  for (const go of [() => st.update(CLOSING, { to: null, why: 'x' }), () => st.update(CLOSING, { to: '2026-12-31' }), () => st.remove([CLOSING])]) await assert.rejects(go, /Only the owner opens closed books again\./);
  await close(a, '2027-02-15'); assert.equal(closingOf(await a.read()).to, '2027-02-15'); who.manage = true; await st.update(CLOSING, { to: '2026-12-31', why: 'January was not done' }); await st.update('rent', { amount: '6001' });
  await st.update(CLOSING, { to: null, why: 'Everything again' }); assert.equal(closingOf(await a.read()), null); await st.update('p1', { amount: '9000' }); assert.deepEqual(changedSince([], { to: JAN, sums: {} }), []);
});
test('what a device that did not know yet recorded in the closed time is taken in, and shown with both figures', async () => {
  const a = await winter(), { st } = a; await close(a);
  await st.applyRemote({ kind: 'set', id: 'late', type: 'expense', fields: { category: 'water', amount: '350', method: 'cash', date: '2027-01-09', memo: '' }, hlc: '999999999999999-000000-ipad', at: '2027-02-20T01:00:00Z' });
  assert.deepEqual(changedSince((await a.read()).journal(), closingOf(await a.read())).map((x) => [x.account, php(x.was), php(x.now)]), [[1000, '₱32,500.00', '₱32,150.00'], [6020, '₱0.00', '₱350.00']]);
});
test('with open books nothing is asked, and the error names the day in words', async () => {
  const { st } = await atelier(); await st.create('expense', { category: 'rent', amount: '1', method: 'cash', date: '2020-01-01' }); await st.create('client', { name: 'Made-up' });
  const e = closedError(JAN, 'Jan 31'); assert.equal(e.closed, JAN); assert.match(e.message, /closed up to Jan 31\./);
});
