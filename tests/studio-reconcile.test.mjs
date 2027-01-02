// Reconciling an account with its statement (story 11.7; spec studio-accounting): where the next one begins, the difference down to
// zero, and what is no longer as it was on a finished one. Made-up amounts only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/studio/reconcile.js';
import { php, R, amount, toJSON, ZERO } from '../js/studio/money.js';
import { winter } from './helpers/atelier.mjs';

const figures = (moves) => moves.map((m) => `${m.date} ${php(m.amount)}`);
test('what moved in an account: each entry that touched it, what came in above zero and what went out below', async () => {
  const { D } = await winter();
  assert.deepEqual(figures(C.movesOn(D.journal(), 1020)), ['2026-12-11 ₱10,000.00', '2027-01-30 ₱500.00', '2027-02-03 −₱500.00', '2027-02-08 −₱1,850.50'], 'the payment that bounced went in, and out again when it was voided');
  assert.deepEqual(figures(C.movesOn(D.journal(), '1010')), ['2027-01-05 −₱6,000.00', '2027-01-18 ₱2,500.00', '2027-02-01 −₱1,000.00'], 'an account by its number or its text');
  assert.deepEqual(C.movesOn(D.journal(), 1030), []); assert.deepEqual(C.PLACES, [1000, 1010, 1020, 1030, 1040]);
});
test('a statement is finished when nothing is different; the next one begins with its balance, without what was on it', async () => {
  const { st, read } = await winter(), at = async () => { const D = await read(); return C.standing(D.journal(), D.live('reconcile'), 1020); };
  const first = await at(); assert.equal(first.last, null); assert.equal(php(first.begin), '₱0.00'); assert.equal(first.open.length, 4); assert.deepEqual(first.drift, []);
  const [deposit, bounced] = first.open, end = R('10500');
  assert.deepEqual(Object.fromEntries(Object.entries(C.tally(first.begin, [deposit], end)).map(([k, v]) => [k, php(v)])), { inn: '₱10,000.00', out: '₱0.00', balance: '₱10,000.00', left: '₱500.00' });
  assert.equal(php(C.tally(first.begin, [deposit, bounced], end).left), '₱0.00');
  const id = C.statementId(1020, '2027-01-31'), ticked = Object.fromEntries([deposit, bounced].map((m) => [m.id, C.tick(m)]));
  await st.create('reconcile', { id, account: 1020, to: '2027-01-31', end: toJSON(end), ticked: {}, done: null }); assert.equal((await at()).last, null, 'one that is only begun is not a last one');
  await st.update(id, { ticked, begin: '0', done: '2027-02-20' });
  const next = await at(); assert.equal(next.last.id, 'reconcile-1020-2027-01-31'); assert.equal(php(next.begin), '₱10,500.00'); assert.deepEqual(figures(next.open), ['2027-02-03 −₱500.00', '2027-02-08 −₱1,850.50']);
  const two = C.tally(next.begin, next.open, amount('8149.50', 'The balance')); assert.equal(php(two.out), '₱2,350.50'); assert.equal(php(two.left), '₱0.00');
  const on = (await read()).reconciled(); assert.equal(on.get('1020|pay:p1'), '2027-01-31'); assert.equal(on.get('1020|exp:light'), undefined);
  const D = await read(); assert.equal(D.onStatement(D.get('p1')), '2027-01-31', 'a payment says that it is on a statement'); assert.equal(D.onStatement(D.get('rent')), ''); assert.equal(D.onStatement(D.get('mara')), '', 'nothing that is not in the books is');
});
test('something on a finished statement that is changed, voided or deleted later is said at the next one', async () => {
  const { st, read } = await winter(), D0 = await read(), moves = C.movesOn(D0.journal(), 1010), all = Object.fromEntries(moves.map((m) => [m.id, C.tick(m)]));
  await st.create('reconcile', { id: C.statementId(1010, '2027-02-01'), account: 1010, to: '2027-02-01', end: '-4500', ticked: all, begin: '0', done: '2027-02-20' });
  const at = async () => { const D = await read(); return C.standing(D.journal(), D.live('reconcile'), 1010); };
  assert.deepEqual((await at()).drift, []); await st.update('rent', { amount: '6500' }); await st.remove(['p2'], 'twice');
  const { drift, apart } = await at();
  assert.deepEqual(drift.map((x) => [x.memo, php(x.was), php(x.now), x.gone]), [['Rent: The shop', '−₱6,000.00', '−₱6,500.00', false], ['Payment, order ORD-2026-001', '₱2,500.00', '₱0.00', true]]);
  assert.equal(php(apart), '−₱3,000.00', 'how far the beginning is off'); await st.bringBack(['p2']); await st.update('rent', { amount: '6000' }); assert.deepEqual((await at()).drift, [], 'brought back and put right: nothing to say');
  assert.deepEqual(C.finished((await read()).live('reconcile'), 1010).map((r) => r.to), ['2027-02-01']); assert.deepEqual(C.finished((await read()).live('reconcile'), 1000), []); assert.equal(C.tally(ZERO, [], ZERO).left.n, 0n);
});
