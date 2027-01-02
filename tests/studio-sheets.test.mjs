// The reports line by line (story 11.7; spec studio-accounting): each comes to what the books say, for a month, a year and everything; what
// is owed comes to its account; and a table for a spreadsheet has the same lines. And the months of the Dashboard's charts, with where
// everything stands in a drawing. Made-up amounts only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as Sh from '../js/studio/sheets.js';
import * as L from '../js/studio/ledger.js';
import { periodOf } from '../js/studio/books.js';
import { ageOf } from '../js/studio/reports.js';
import { php, fromJSON, ZERO, sum } from '../js/studio/money.js';
import { winter, atelier, DAY } from './helpers/atelier.mjs';

const { D } = await winter(), JAN = periodOf('month', '2027-01-15'), FEB = periodOf('month', DAY), ALL = periodOf('all', DAY), empty = await (await atelier()).read();
const said = (x) => (x == null || typeof x === 'string' ? x : php(x)), lines = (r) => r.lines.map((l) => [l.kind === 'head' ? `# ${l.name}` : l.name, ...l.amounts.map(said)]), of = (r, name) => r.lines.find((l) => l.name === name).amounts.map(said);

test('Profit and Loss, for a month: each account under its heading, and the same net income as the ledger has', () => {
  assert.deepEqual(lines(Sh.income(D, JAN)), [['# Income'], ['Sales', '₱16,000.00'], ['Total income', '₱16,000.00'], ['# Cost of goods sold'], ['Cost of goods sold: materials', '₱750.00'], ['Direct labor', '₱1,500.00'], ['Total cost of goods sold', '₱2,250.00'], ['Gross profit', '₱13,750.00'],
    ['# Expenses'], ['Rent', '₱6,000.00'], ['Other operating expenses', '₱800.00'], ['Total expenses', '₱6,800.00'], ['Net income', '₱6,950.00']], 'the veil and the ball gown, and the column gown\'s new price');
  assert.deepEqual(of(Sh.income(D, FEB), 'Sales'), ['−₱6,000.00'], 'the ball gown cancelled, 3,000 of it kept');
  for (const p of [JAN, FEB, ALL]) assert.equal(of(Sh.income(D, p), 'Net income')[0], php(L.incomeStatement(D.journal(), p).net)); assert.deepEqual(Sh.income(D, JAN).lines[1].to, ['account', { id: '4000' }]);
});
test('Balance Sheet: what there is, is owed and is worth on a day; both sides are the same', () => {
  for (const to of ['2026-12-31', JAN.to, DAY]) { const r = Sh.balance(D, { from: '', to }); assert.ok(r.balanced, to); assert.equal(of(r, 'Total assets')[0], of(r, 'Total liabilities and equity')[0], to); }
  const r = Sh.balance(D, JAN); assert.deepEqual(of(r, 'Accounts receivable'), ['₱17,000.00']); assert.deepEqual(of(r, 'Accounts payable'), ['₱3,300.00']); assert.deepEqual(of(r, 'Inventory (materials)'), ['₱1,750.00']); assert.deepEqual(of(r, 'Net income so far'), [php(L.incomeStatement(D.journal(), { from: '', to: JAN.to }).net)]);
});
test('Cash Flow: where the money came from and went, and it comes to what is in the places money is kept', () => {
  const r = Sh.cash(D, JAN); assert.deepEqual(lines(r), [['# Operating activities'], ['Received from customers', '₱7,000.00'], ['Expenses paid', '−₱7,500.00'], ['Net cash from operating activities', '−₱500.00'], ['# Financing activities'], ['Net cash from financing activities', '₱0.00'], ['# Cash, bank and e-wallets'], ['At the beginning', '₱40,000.00'], ['Net change', '−₱500.00'], ['At the end', '₱39,500.00']]);
  const all = Sh.cash(D, ALL), by = L.balances(D.journal()); assert.deepEqual(of(all, 'Put in by the owner'), ['₱30,000.00']); assert.deepEqual(of(all, 'Paid to vendors'), ['−₱1,000.00']); assert.equal(of(all, 'At the end')[0], php(sum([1000, 1010, 1020, 1030, 1040].map((k) => by[k] ?? ZERO)))); assert.deepEqual(Sh.moneyBy(D, ['2027-02'])[0].money, sum([1000, 1010, 1020].map((k) => by[k])));
});
test('cash by source: drawings, deposits of customers and what has no source of its own stand apart; a move from one place to another is none', () => {
  const at = (date, a, d, b, c) => L.entry({ id: `${date}${a}${b}`, date, lines: [{ account: a, debit: d }, { account: b, credit: c }] });
  const x = L.cashBySource([at('2027-01-01', 1000, '100', 3000, '100'), at('2027-01-02', 3100, '30', 1000, '30'), at('2027-01-03', 1010, '20', 1000, '20'), at('2027-01-04', 1020, '5', 2100, '5'), at('2027-01-05', 1030, '7', 4000, '7')], { from: '2027-01-02', to: '2027-01-31' });
  assert.deepEqual(Object.fromEntries(Object.entries(x).map(([k, v]) => [k, php(v)])), { customers: '₱5.00', vendors: '₱0.00', expenses: '₱0.00', other: '₱7.00', putIn: '₱0.00', takenOut: '−₱30.00', begin: '₱100.00', end: '₱82.00' });
  assert.deepEqual(['1000', '1040', '1100', '1200', '2000', '2100', '3100', '4000', '5200', '6090'].map(L.kindOf), ['Bank', 'Bank', 'Accounts receivable', 'Current asset', 'Accounts payable', 'Current liability', 'Equity', 'Income', 'Cost of goods sold', 'Expense']); assert.equal(L.ACCOUNT_KINDS.length, 9);
});
test('Trial Balance, General Ledger and Chart of Accounts: debits are credits, and every account ends where the ledger does', () => {
  const t = Sh.trial(D, { from: '', to: DAY }); assert.ok(t.balanced && t.sides); const total = t.lines.at(-1); assert.equal(said(total.amounts[0]), said(total.amounts[1])); assert.ok(t.lines.slice(0, -1).every((l) => l.amounts.filter((x) => x != null).length === 1), 'each account on one side');
  const g = Sh.ledger(D, JAN), by = L.balances(D.journal(), { to: JAN.to }); let at = null, seen = 0;
  for (const l of g.lines) { if (l.kind === 'head') at = l.name.slice(0, 4); else if (l.kind === 'total') { assert.equal(said(l.amounts[2]), php(by[at] ?? ZERO), at); seen++; } } assert.ok(seen >= 9);
  const rent = g.lines.find((l) => l.name === 'Rent: The shop'); assert.deepEqual([rent.day, ...rent.amounts.map(said), rent.to[0]], ['2027-01-05', null, '₱6,000.00', '−₱6,000.00', 'entry']);
  const c = Sh.chart(D); assert.equal(c.lines.length, Object.keys(L.CHART).length); assert.deepEqual([c.lines[1].no, ...c.lines[1].amounts.map(said)], ['1010', 'Bank', '−₱4,500.00']);
});
test('A/R and A/P Aging come to their accounts, whatever the day; entries of one\'s own in them are named', async () => {
  for (const day of ['2026-12-31', JAN.to, '2027-02-02', DAY]) for (const [id, code] of [['ar', 1100], ['ap', 2000]]) { const r = Sh.aging(D, id, day), last = r.lines.at(-1); assert.equal(last ? said(last.amounts.at(-1)) : '₱0.00', php(L.balances(D.journal(), { to: day })[code] ?? ZERO), `${id} ${day}`); }
  assert.deepEqual(lines(Sh.aging(D, 'ar', DAY)), [['Mara Halimbawa', '₱4,000.00', null, '₱7,500.00', null, null, '₱11,500.00'], ['Total', '₱4,000.00', null, '₱7,500.00', null, null, '₱11,500.00']]);
  const ap = Sh.aging(D, 'ap', DAY); assert.deepEqual(lines(ap).slice(0, 2), [['Tela House', null, '₱1,500.00', null, null, null, '₱1,500.00'], ['Dye Works', '₱800.00', null, null, null, null, '₱800.00']]); assert.deepEqual(ap.lines.map((l) => l.to?.[0]), ['supplier', undefined, undefined], 'a shop without a record of its own has no page');
  const own = await winter(); await own.st.create('journal', { date: '2027-02-01', memo: 'Owed from before', lines: [{ account: 1100, debit: '400' }, { account: 3000, credit: '400' }] }); const mine = Sh.aging(await own.read(), 'ar', DAY); assert.deepEqual(lines(mine).at(1), ['Journal entries', '₱400.00', null, null, null, null, '₱400.00']);
  await own.st.update('column', { due: '', stage: 'Delivered', deliveredAt: '2027-01-30' }); assert.deepEqual(Sh.openAr(await own.read(), DAY).map((x) => x.due), ['2027-01-30', '2027-03-01', ''], 'without a day it is due when it was delivered'); assert.deepEqual(Sh.aging(empty, 'ar', DAY).lines, []);
  assert.deepEqual([['', DAY], ['2027-02-20', DAY], ['2027-02-19', DAY], ['2027-01-21', DAY], ['2027-01-20', DAY], ['2026-12-22', DAY], ['2026-12-21', DAY], ['2026-11-22', DAY], ['2026-11-21', DAY]].map(([d, day]) => ageOf(d, day)), ['now', 'now', '30', '30', '60', '60', '90', '90', 'more']);
});
test('the atelier\'s own: by month, by garment, best sellers, materials, expenses, production, stock', () => {
  const m = Sh.months(D, periodOf('last-quarter', DAY)); assert.deepEqual(lines(m), [['December 2026', '₱20,000.00', '₱10,000.00', '₱0.00', '₱10,000.00'], ['Total', '₱20,000.00', '₱10,000.00', '₱0.00', '₱10,000.00']]); assert.deepEqual(Sh.months(D, ALL).lines.map((l) => l.name), ['February 2027', 'January 2027', 'December 2026', 'Total'], 'the newest first');
  const profit = Sh.profit(D, ALL); assert.deepEqual(profit.lines.map((l) => [l.name, l.note]), [['Ivory column gown', '1 order'], ['Cathedral veil', '1 order'], ['Total', undefined]]); assert.equal(said(profit.lines.at(-1).amounts[0]), '₱25,000.00'); assert.deepEqual(Sh.best(D, ALL).lines.map((l) => [l.name, said(l.amounts[0])]), [['Ivory column gown', '₱20,000.00'], ['Cathedral veil', '₱5,000.00'], ['Total', '₱25,000.00']]);
  const used = Sh.used(D, JAN); assert.deepEqual([used.lines[0].name, used.lines[0].note, said(used.lines[0].amounts[0]), used.lines[0].to[0]], ['Duchess satin, Ivory', '3 yd', '₱750.00', 'material']); assert.deepEqual(Sh.used(D, FEB).lines, []);
  assert.deepEqual(lines(Sh.spent(D, FEB)), [['Electricity', '₱1,850.50'], ['Total', '₱1,850.50']]); assert.deepEqual(lines(Sh.made(D, ALL)), [['Being made', '2'], ['Delivered', '0'], ['Days from order to delivery, on average', '—'], ['Customers who came back', '1 of 1 (100%)']]); assert.deepEqual(Sh.made(empty, ALL).lines, []);
  assert.deepEqual(lines(Sh.stock(D, DAY)), [['Duchess satin, Ivory', '₱1,750.00'], ['Total', '₱1,750.00']]); assert.equal(Sh.stock(D, DAY).lines[0].note, '7 yd'); assert.deepEqual(lines(Sh.stock(D, '2027-01-05'))[0], ['Duchess satin, Ivory', '₱2,500.00'], 'before some of it was used'); assert.deepEqual(Sh.stock(D, '2027-01-02').lines, []);
});
test('a report as a table for a spreadsheet: whose it is, for when, and the same lines, with numbers a program can add', () => {
  const t = Sh.rowsOf(Sh.income(D, JAN), 'Profit and Loss', 'Jan 1 to Jan 31'); assert.deepEqual(t.slice(0, 7), [['TDR Atelier'], ['Profit and Loss'], ['Jan 1 to Jan 31'], [], ['No.', '', 'Amount'], ['', 'Income'], ['4000', 'Sales', '16000.00']]); assert.deepEqual(t.at(-1), ['', 'Net income', '6950.00']);
  const g = Sh.rowsOf(Sh.ledger(D, JAN), 'General Ledger', ''); assert.deepEqual(g[4], ['', '', 'Debit', 'Credit', 'Balance']); assert.ok(g.some((r) => r.join('|') === 'Rent: The shop|2027-01-05||6000.00|-6000.00')); assert.deepEqual(Sh.rowsOf(Sh.best(D, ALL), 'x', '')[5], ['Ivory column gown', '1 order', '20000.00']);
});

test('the months of a chart: those of the period when it has from 3 to 12, else six up to its end, never one that has not begun', () => {
  assert.deepEqual(Sh.monthsFor(FEB, DAY), ['2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02']); assert.deepEqual(Sh.monthsFor(periodOf('last-quarter', DAY), DAY), ['2026-10', '2026-11', '2026-12']); assert.equal(Sh.monthsFor(periodOf('last-year', DAY), DAY).length, 12);
  assert.deepEqual(Sh.monthsFor(periodOf('year', DAY), DAY).at(-1), '2027-02', 'this year: six months, as two are few'); assert.equal(Sh.monthsFor(ALL, DAY).length, 6); assert.equal(Sh.monthsFor({ from: '2020-01-01', to: '2026-12-31' }, DAY).at(0), '2026-07'); assert.equal(Sh.monthName('2026-09'), 'September 2026');
});
test('each month has the figures of its Profit and Loss, and the money there was at its end', () => {
  const ms = Sh.monthsFor(FEB, DAY), by = Sh.byMonth(D, ms); assert.deepEqual(by.map((x) => [x.income, x.expenses, x.net].map(php)).slice(-3), [['₱18,000.00', '₱0.00', '₱18,000.00'], ['₱16,000.00', '₱9,050.00', '₱6,950.00'], ['−₱6,000.00', '₱1,850.50', '−₱7,850.50']]);
  assert.equal(php(sum(by.map((x) => x.net))), php(L.incomeStatement(D.journal()).net)); assert.deepEqual(Sh.moneyBy(D, ms).map((x) => php(x.money)), ['₱0.00', '₱0.00', '₱0.00', '₱40,000.00', '₱39,500.00', '₱36,149.50']);
});

test('a chart\'s axis has round steps with zero among them, and short figures; a column and a line stand where their amounts say', async () => {
  globalThis.document = { addEventListener() {} }; globalThis.window = { addEventListener() {} }; const C = await import('../js/studio/chart.js').finally(() => { delete globalThis.document; delete globalThis.window; });
  assert.deepEqual(C.steps(0, 52000), [0, 20000, 40000, 60000]); assert.deepEqual(C.steps(-7850.5, 18000), [-10000, 0, 10000, 20000]); assert.deepEqual(C.steps(0, 0), [0, 1]); assert.deepEqual(C.steps(0, 0.9), [0, 0.5, 1]); assert.deepEqual(C.steps(100, 250), [0, 100, 200, 300], 'from zero, not from the smallest');
  for (const [lo, hi] of [[0, 1], [0, 999], [0, 7300], [-50, 3], [-9e6, 2e6], [0, 123456789]]) { const s = C.steps(lo, hi); assert.ok(s.includes(0) && s[0] <= lo && s.at(-1) >= hi && s.length >= 2 && s.length <= 7, `${lo} ${hi}: ${s}`); }
  assert.deepEqual([C.short(0, 60000), C.short(2000, 6000), C.short(20000, 60000), C.short(-7500, 20000), C.short(1500000, 2e6)], ['0', '2,000', '20K', '−7.5K', '1.5M']); assert.equal(C.size(fromJSON('3701/2')), 1850.5);
  const at = C.layout({ kind: 'columns', series: [[10, 0, 30], [5, 20, -10]], width: 344 }); assert.deepEqual(at.bands.map((b) => [b.x, b.w]), [[44, 100], [144, 100], [244, 100]]); assert.equal(at.marks[0][1], '', 'nothing at zero'); assert.ok(at.marks.flat().every((d) => !/NaN|undefined/.test(d))); const base = at.lines.find((l) => l.text === '0').y; assert.equal(at.zero, base);
  assert.match(at.marks[0][0], new RegExp(`^M[\\d.]+,${base}V`)); assert.ok(Number(/V([\d.]+)Q/.exec(at.marks[0][2])[1]) < Number(/V([\d.]+)Q/.exec(at.marks[0][0])[1]), 'the larger is the higher'); assert.ok(Number(/V([\d.]+)Q/.exec(at.marks[1][2])[1]) > base, 'below zero it hangs down');
  const line = C.layout({ kind: 'line', series: [[0, 40, 20]], width: 344 }); assert.deepEqual(line.dots.map((d) => d.x), [94, 194, 294]); assert.equal(line.dots[0].y, line.zero); assert.ok(line.dots[1].y < line.dots[2].y); assert.ok(line.area.endsWith(`L294,${line.zero}L94,${line.zero}Z`) && line.path.startsWith('M94,'));
});
