// Expenses that come back (story 11.7; spec studio-accounting): their days, what is due, and that two devices that confirm the same one
// make one expense. Made-up plans only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { daysOf, nextAfter, expenseId, skipOf, dueNow, EVERY } from '../js/studio/recurring.js';
import { atelier, DAY } from './helpers/atelier.mjs';

const plan = (from, every, more = {}) => ({ id: 'rent', from, every, until: '', created: '2027-01-01', ...more });
test('the days of a plan: the same day of each month, or its last when the month is shorter', () => {
  assert.deepEqual(daysOf(plan('2026-10-31', 'month'), '2027-03-31'), ['2026-10-31', '2026-11-30', '2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31'], 'and back to the 31st after a short one');
  assert.deepEqual(daysOf(plan('2027-12-31', 'month'), '2028-02-29').at(-1), '2028-02-29', 'a leap year');
  assert.deepEqual(daysOf(plan('2026-11-30', 'quarter'), '2027-06-01'), ['2026-11-30', '2027-02-28', '2027-05-30']); assert.deepEqual(daysOf(plan('2024-02-29', 'year'), '2026-12-31'), ['2024-02-29', '2025-02-28', '2026-02-28']);
  assert.deepEqual(daysOf(plan('2026-12-28', 'week'), '2027-01-12'), ['2026-12-28', '2027-01-04', '2027-01-11']); assert.deepEqual(daysOf(plan('2026-12-28', 'two-weeks'), '2027-01-12'), ['2026-12-28', '2027-01-11']);
  assert.deepEqual(daysOf(plan('2027-01-05', 'month', { until: '2027-03-04' }), '2027-12-31'), ['2027-01-05', '2027-02-05'], 'not after its own last day'); assert.deepEqual(daysOf(plan('2027-02-01', 'month'), '2027-01-31'), [], 'not begun yet');
  for (const [every] of EVERY) assert.equal(daysOf(plan('2027-01-15', every), '2027-01-15').length, 1, every);
});
test('the next day of a plan, and none when it is over', () => {
  assert.equal(nextAfter(plan('2027-01-31', 'month'), '2027-01-31'), '2027-02-28'); assert.equal(nextAfter(plan('2027-05-01', 'month'), '2027-01-31'), '2027-05-01');
  assert.equal(nextAfter(plan('2027-01-05', 'month', { until: '2027-02-05' }), '2027-02-05'), null);
});
test('what is due: what was neither recorded nor left out, the longest waiting first; a void one was recorded', () => {
  const rent = plan('2026-12-05', 'month'), net = { ...plan('2027-01-05', 'month'), id: 'net', created: '2027-01-02' }, days = (l) => l.map((x) => `${x.plan.id} ${x.day}`);
  assert.deepEqual(days(dueNow([net, rent], [], '2027-02-04')), ['rent 2026-12-05', 'rent 2027-01-05', 'net 2027-01-05'], 'of two on one day the older plan first');
  assert.deepEqual(days(dueNow([rent], [{ id: 'x', plan: 'rent', planned: '2026-12-05', archived: true }, { id: 'y' }], '2027-02-04')), ['rent 2027-01-05']);
  assert.deepEqual(days(dueNow([{ ...rent, [skipOf('2026-12-05')]: true, [skipOf('2027-01-05')]: null }], [], '2027-02-04')), ['rent 2027-01-05'], 'left out, and proposed again');
  assert.equal(expenseId('rent', '2027-01-05'), 'recurring-rent-2027-01-05');
});
test('two devices that confirm the same one make one expense; deleted, it can be confirmed again', async () => {
  const { st, read } = await atelier(), { id } = await st.create('recurring', { category: 'rent', amount: '12000', method: 'bank', memo: '', every: 'month', from: '2027-02-01', until: '' });
  const due = async () => (await read()).due().map((x) => x.day), one = expenseId(id, '2027-02-01'), fields = { category: 'rent', amount: '12000', method: 'bank', date: DAY, plan: id, planned: '2027-02-01' };
  assert.deepEqual(await due(), ['2027-02-01']); await st.make('expense', one, fields); await st.make('expense', one, { ...fields, amount: '12500' });
  assert.deepEqual(await due(), []); const all = await st.list('expense'); assert.deepEqual(all.map((e) => [e.id, e.amount]), [[one, '12500']]);
  await st.remove([one]); assert.deepEqual(await due(), ['2027-02-01']); await st.make('expense', one, fields); assert.equal((await st.list('expense')).length, 1);
});
