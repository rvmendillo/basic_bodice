// Double-entry accounting (story 11.0 Phase 3; spec studio-accounting). Every financial event posts a balanced journal
// entry (debits = credits) to the chart of accounts; the ledger, trial balance and statements are derived from the
// journal, never typed in. Exact money (money.js): what is agreed, paid, billed or entered is whole centavos, so paying the
// amount shown settles it; costs keep their fractions until then (constitution VII). The design is to be reviewed by a
// qualified Philippine accountant before it is relied on for tax or regulatory reporting; no quotation or receipt here is a
// BIR-compliant invoice.
import { R, add, sub, cmp, sum, ZERO, mul, round, pct } from './money.js';

export const ACCOUNTANT_NOTE = 'Have a qualified Philippine accountant review this accounting before relying on it for tax or regulatory reporting.';
export const BIR_NOTE = 'A quotation, payment record or receipt here is not a BIR-compliant sales invoice.';

/** The default chart of accounts: code → { name, type }. Types: asset, liability, equity, income, expense. */
export const CHART = Object.freeze({
  1000: { name: 'Cash on hand', type: 'asset' }, 1010: { name: 'Bank', type: 'asset' }, 1020: { name: 'GCash', type: 'asset' }, 1030: { name: 'Maya', type: 'asset' },
  1040: { name: 'Other payment channels', type: 'asset' }, 1100: { name: 'Accounts receivable', type: 'asset' }, 1200: { name: 'Inventory (materials)', type: 'asset' },
  2000: { name: 'Accounts payable', type: 'liability' }, 2100: { name: 'Customer deposits', type: 'liability' },
  3000: { name: "Owner's equity", type: 'equity' }, 3100: { name: "Owner's drawings", type: 'equity' },
  4000: { name: 'Sales', type: 'income' }, 5000: { name: 'Cost of goods sold: materials', type: 'expense' }, 5100: { name: 'Direct labor', type: 'expense' }, 5200: { name: 'Stock written off and corrected', type: 'expense' },
  6000: { name: 'Rent', type: 'expense' }, 6010: { name: 'Electricity', type: 'expense' }, 6020: { name: 'Water', type: 'expense' }, 6030: { name: 'Internet', type: 'expense' },
  6040: { name: 'Transportation', type: 'expense' }, 6050: { name: 'Packaging', type: 'expense' }, 6060: { name: 'Machine maintenance', type: 'expense' },
  6070: { name: 'Equipment', type: 'expense' }, 6080: { name: 'Marketing', type: 'expense' }, 6090: { name: 'Office supplies', type: 'expense' }, 6900: { name: 'Other operating expenses', type: 'expense' },
});
/** What kind an account is, as a chart of accounts says it. */
const KINDS = [[1000, 'Bank'], [1100, 'Accounts receivable'], [1200, 'Current asset'], [2000, 'Accounts payable'], [2100, 'Current liability'], [3000, 'Equity'], [4000, 'Income'], [5000, 'Cost of goods sold'], [6000, 'Expense']];
export const ACCOUNT_KINDS = Object.freeze(KINDS.map(([, name]) => name));
export const kindOf = (code) => KINDS.findLast(([from]) => Number(code) >= from)[1];
/** The account each payment method goes through (the owner's own methods: 1040). `owner`: paid with the owner's own money, or owned before. */
export const METHOD_ACCOUNT = Object.freeze({ cash: 1000, bank: 1010, gcash: 1020, maya: 1030, other: 1040, owner: 3000 });
/** The expense categories (§3D), and wages, which are part of what the garments cost. */
export const EXPENSE_ACCOUNT = Object.freeze({ wages: 5100, rent: 6000, electricity: 6010, water: 6020, internet: 6030, transportation: 6040, packaging: 6050, maintenance: 6060, equipment: 6070, marketing: 6080, supplies: 6090, other: 6900 });
const DEBIT_NORMAL = new Set(['asset', 'expense']);

/** One journal entry: lines [{ account, debit?, credit? }]; refused unless balanced and on known accounts. `reverses`: the entry it takes back. */
export function entry({ id, date, memo = '', ref = null, reverses = null, lines }) {
  if (!id || !date) throw new TypeError('An entry needs an id and a date.');
  const ls = lines.map((l) => {
    if (!CHART[l.account]) throw new RangeError(`Not an account: ${l.account}`);
    const d = R(l.debit ?? 0), c = R(l.credit ?? 0);
    if (cmp(d, ZERO) < 0 || cmp(c, ZERO) < 0) throw new RangeError('Amounts are positive; use the other side.');
    return Object.freeze({ account: l.account, debit: d, credit: c });
  });
  if (cmp(sum(ls.map((l) => l.debit)), sum(ls.map((l) => l.credit))) !== 0) throw new RangeError('Debits and credits must balance.');
  if (cmp(sum(ls.map((l) => l.debit)), ZERO) === 0) throw new RangeError('An entry must move something.');
  return Object.freeze({ id, date, memo, ref, reverses, lines: Object.freeze(ls) });
}
/** What takes an entry back: the same amounts on the other side, on the day it was voided (an order: cancelled). The entry itself stays. */
export const reverse = (e, { date, memo = '', word = 'Void' }) => entry({ id: `void:${e.id}`, date: date < e.date ? e.date : date, ref: e.ref, reverses: e.id, memo: `${word}: ${e.memo}${memo ? ` (${memo})` : ''}`,
  lines: e.lines.map((l) => ({ account: l.account, debit: l.credit, credit: l.debit })) });

/** One event's entry: the same amount, in whole centavos, on both sides. */
const posting = ({ id, date, ref = null, memo = '', amount }, debit, credit) => {
  const a = round(amount);
  return entry({ id, date, ref, memo, lines: [{ account: debit, debit: a }, { account: credit, credit: a }] });
};
// The postings for each kind of business event (one entry each; ids from the event, so posting twice is a no-op).
/** A sale, recorded when the order is made (the agreed price): AR up, sales up. */
export const postSale = ({ id, date, order, amount }) => posting({ id: `sale:${id}`, date, ref: order, memo: `Sale, order ${order}`, amount }, 1100, 4000);
/** An order's price changed (the client approved a newer quotation): the difference, on that day. */
export const postPriceChange = ({ id, date, order, version = '', amount }) => { const up = cmp(amount, ZERO) > 0; return posting({ id: `change:${id}`, date, ref: order, memo: `New price, order ${order}${version ? ` (${version})` : ''}`, amount: up ? amount : mul(amount, -1) }, up ? 1100 : 4000, up ? 4000 : 1100); };
/** A payment from a client: cash (or its channel) up, against AR, or against customer deposits before delivery. */
export const postPayment = ({ id, date, order, amount, method = 'cash', deposit = false }) => posting({ id: `pay:${id}`, date, ref: order, memo: `Payment, order ${order}`, amount }, METHOD_ACCOUNT[method] ?? 1040, deposit ? 2100 : 1100);
/** On delivery, deposits received become payments on the receivable. */
export const postDepositApplied = ({ id, date, order, amount }) => posting({ id: `dep:${id}`, date, ref: order, memo: `Deposits applied, order ${order}`, amount }, 2100, 1100);
/** A material purchase: inventory up, paid now (channel) or owed (AP). */
export const postPurchase = ({ id, date, amount, method = null, supplier = '' }) => posting({ id: `buy:${id}`, date, memo: `Purchase ${supplier}`.trim(), amount }, 1200, method ? METHOD_ACCOUNT[method] ?? 1040 : 2000);
/** A supplier's bill for something that is no stock (dyeing, a repair): the expense now, owed until it is paid. */
export const postBill = ({ id, date, amount, category = 'other', supplier = '', memo = '' }) => posting({ id: `bill:${id}`, date, memo: `Bill ${supplier}${memo ? `: ${memo}` : ''}`.trim(), amount }, EXPENSE_ACCOUNT[category] ?? 6900, 2000);
/** Paying a supplier: AP down, cash down. */
export const postPayable = ({ id, date, amount, method = 'cash' }) => posting({ id: `ap:${id}`, date, memo: 'Supplier payment', amount }, 2000, METHOD_ACCOUNT[method] ?? 1040);
/** Stock that came or went without a garment (damaged in storage, a counted correction): `amount` above zero went, below zero was found. */
export const postStockLoss = ({ id, date, amount, memo = '' }) => { const found = cmp(amount, ZERO) < 0; return posting({ id: `loss:${id}`, date, memo, amount: found ? mul(amount, -1) : amount }, found ? 1200 : 5200, found ? 5200 : 1200); };
/** Materials used on an order: COGS up, inventory down (at the batches' own cost). */
export const postMaterialsUsed = ({ id, date, order, amount, memo = `Materials, order ${order}` }) => posting({ id: `use:${id}`, date, ref: order, memo, amount }, 5000, 1200);
/** What was left over goes back into its batch: the garment cost that much less. */
export const postMaterialsBack = ({ id, date, order, amount, memo = `Remnant, order ${order}` }) => posting({ id: `back:${id}`, date, ref: order, memo, amount }, 1200, 5000);
/** An operating expense, paid. */
export const postExpense = ({ id, date, amount, category = 'other', method = 'cash', memo = '' }) => { const account = EXPENSE_ACCOUNT[category] ?? 6900; return posting({ id: `exp:${id}`, date, memo: `${CHART[account].name}${memo ? `: ${memo}` : ''}`, amount }, account, METHOD_ACCOUNT[method] ?? 1040); };

/** The journal, each entry once by id (a replayed event posts nothing more), in date order. */
export function journal(entries) {
  const seen = new Map();
  for (const e of entries) if (!seen.has(e.id)) seen.set(e.id, e);
  return [...seen.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.id.localeCompare(b.id));
}
/** Balances by account (debit-normal accounts positive when debited), within [from, to] dates (inclusive). */
export function balances(entries, { from = '', to = '9999' } = {}) {
  const out = {};
  for (const e of journal(entries)) {
    if (e.date < from || e.date > to) continue;
    for (const l of e.lines) {
      const t = CHART[l.account].type, delta = DEBIT_NORMAL.has(t) ? sub(l.debit, l.credit) : sub(l.credit, l.debit);
      out[l.account] = add(out[l.account] ?? ZERO, delta);
    }
  }
  return out;
}
/** The trial balance up to a date: each account's balance on the side it is on ({ account, debit, credit }, one of the two zero), and whether the sides are equal. */
export function trialBalance(entries, { to = '9999' } = {}) {
  const rows = Object.entries(balances(entries, { to })).map(([account, b]) => {
    const below = cmp(b, ZERO) < 0, x = below ? mul(b, -1) : b, onDebit = DEBIT_NORMAL.has(CHART[account].type) !== below;
    return Object.freeze({ account, debit: onDebit ? x : ZERO, credit: onDebit ? ZERO : x });
  });
  const debit = sum(rows.map((x) => x.debit)), credit = sum(rows.map((x) => x.credit));
  return Object.freeze({ rows, debit, credit, balanced: cmp(debit, credit) === 0 });
}
const ofType = (b, type) => sum(Object.entries(b).filter(([a]) => CHART[a].type === type).map(([, v]) => v));
/** What a garment costs to make: materials, labor, and the stock lost. */
const COST_OF_SALES = [5000, 5100, 5200];
/** Income statement for a period: sales, COGS, gross profit, expenses, net income. */
export function incomeStatement(entries, period = {}) {
  const b = balances(entries, period), sales = ofType(b, 'income'), cogs = sum(COST_OF_SALES.map((a) => b[a] ?? ZERO));
  const opex = sub(ofType(b, 'expense'), cogs), gross = sub(sales, cogs);
  return Object.freeze({ sales, cogs, gross, expenses: opex, net: sub(gross, opex) });
}
/** Balance sheet at a date: assets = liabilities + equity (+ the period's net income, not yet closed). */
export function balanceSheet(entries, { to = '9999' } = {}) {
  const b = balances(entries, { to }), assets = ofType(b, 'asset'), liabilities = ofType(b, 'liability'), equity = ofType(b, 'equity');
  const earnings = sub(ofType(b, 'income'), ofType(b, 'expense'));
  return Object.freeze({ assets, liabilities, equity: add(equity, earnings), balanced: cmp(assets, add(liabilities, add(equity, earnings))) === 0 });
}
/** Cash flow for a period: money in and out through cash, bank and the e-wallets. What was voided comes off the side it was on. */
export function cashFlow(entries, period = {}) {
  const cash = new Set([1000, 1010, 1020, 1030, 1040]);
  let inflow = ZERO, outflow = ZERO;
  for (const e of journal(entries)) {
    if (e.date < (period.from ?? '') || e.date > (period.to ?? '9999')) continue;
    for (const l of e.lines) if (cash.has(l.account)) { if (e.reverses) { inflow = sub(inflow, l.credit); outflow = sub(outflow, l.debit); } else { inflow = add(inflow, l.debit); outflow = add(outflow, l.credit); } }
  }
  return Object.freeze({ inflow, outflow, net: sub(inflow, outflow) });
}
/**
 * Where the money of a period came from and went, by what stands on the other side of each entry: { customers, vendors, expenses,
 * other, putIn, takenOut, begin, end }; what went out is below zero. Money that only moved from one place to another is in none.
 */
export function cashBySource(entries, { from = '', to = '9999' } = {}) {
  const at = (k) => Number(k) >= 1000 && Number(k) <= 1040, out = { customers: ZERO, vendors: ZERO, expenses: ZERO, other: ZERO, putIn: ZERO, takenOut: ZERO, begin: ZERO, end: ZERO };
  for (const e of journal(entries)) {
    const moved = sum(e.lines.filter((l) => at(l.account)).map((l) => sub(l.debit, l.credit)));
    if (e.date > to || cmp(moved, ZERO) === 0) continue;
    out.end = add(out.end, moved);
    if (e.date < from) { out.begin = add(out.begin, moved); continue; }
    const k = Number(e.lines.find((l) => !at(l.account)).account), what = { 1100: 'customers', 2100: 'customers', 1200: 'vendors', 2000: 'vendors', 3000: 'putIn', 3100: 'takenOut' }[k] ?? (CHART[k].type === 'expense' ? 'expenses' : 'other');
    out[what] = add(out[what], moved);
  }
  return Object.freeze(out);
}
/**
 * One account's ledger for a period: { opening, rows: [{ entry, debit, credit, balance }], closing }, the balance after each
 * line on the account's own side (an asset or expense grows with debits, the others with credits).
 */
export function ledgerOf(entries, account, { from = '', to = '9999' } = {}) {
  const side = DEBIT_NORMAL.has(CHART[account].type) ? 1 : -1, rows = [];
  let opening = ZERO, balance = ZERO;
  for (const e of journal(entries)) {
    if (e.date > to) continue;
    for (const l of e.lines) {
      if (Number(l.account) !== Number(account)) continue;
      balance = add(balance, mul(sub(l.debit, l.credit), side));
      if (e.date < from) opening = balance; else rows.push(Object.freeze({ entry: e, debit: l.debit, credit: l.credit, balance }));
    }
  }
  return Object.freeze({ opening, rows: Object.freeze(rows), closing: balance });
}
/** Receivable of an order, in whole centavos: total, paid (payments and deposits), balance, status. Nothing left is paid. */
export function receivable({ total, payments }) {
  const t = round(total), paid = sum(payments.map((p) => round(p.amount))), balance = sub(t, paid);
  const status = cmp(balance, ZERO) <= 0 ? 'paid' : cmp(paid, ZERO) === 0 ? 'unpaid' : 'partial';
  return Object.freeze({ total: t, paid, balance, status });
}
/** The payment plan of a price (default 50 / 30 / 20): each part to the centavo (half up), the last takes the rest of the rounded price. */
export function paymentPlan(price, shares = ['50', '30', '20']) {
  const p = round(price), parts = [];
  let left = p;
  shares.forEach((s, i) => { const amt = i === shares.length - 1 ? left : round(mul(p, pct(s))); parts.push(amt); left = sub(left, amt); });
  return Object.freeze(parts);
}
