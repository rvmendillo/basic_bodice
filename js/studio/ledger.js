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
  4000: { name: 'Sales', type: 'income' }, 5000: { name: 'Cost of goods sold: materials', type: 'expense' }, 5100: { name: 'Direct labor', type: 'expense' },
  6000: { name: 'Rent', type: 'expense' }, 6010: { name: 'Electricity', type: 'expense' }, 6020: { name: 'Water', type: 'expense' }, 6030: { name: 'Internet', type: 'expense' },
  6040: { name: 'Transportation', type: 'expense' }, 6050: { name: 'Packaging', type: 'expense' }, 6060: { name: 'Machine maintenance', type: 'expense' },
  6070: { name: 'Equipment', type: 'expense' }, 6080: { name: 'Marketing', type: 'expense' }, 6090: { name: 'Office supplies', type: 'expense' }, 6900: { name: 'Other operating expenses', type: 'expense' },
});
export const METHOD_ACCOUNT = Object.freeze({ cash: 1000, bank: 1010, gcash: 1020, maya: 1030, other: 1040 });
export const EXPENSE_ACCOUNT = Object.freeze({ rent: 6000, electricity: 6010, water: 6020, internet: 6030, transportation: 6040, packaging: 6050, maintenance: 6060, equipment: 6070, marketing: 6080, supplies: 6090, other: 6900 });
const DEBIT_NORMAL = new Set(['asset', 'expense']);

/** One journal entry: lines [{ account, debit?, credit? }]; refused unless balanced and on known accounts. */
export function entry({ id, date, memo = '', ref = null, lines }) {
  if (!id || !date) throw new TypeError('An entry needs an id and a date.');
  const ls = lines.map((l) => {
    if (!CHART[l.account]) throw new RangeError(`Not an account: ${l.account}`);
    const d = R(l.debit ?? 0), c = R(l.credit ?? 0);
    if (cmp(d, ZERO) < 0 || cmp(c, ZERO) < 0) throw new RangeError('Amounts are positive; use the other side.');
    return Object.freeze({ account: l.account, debit: d, credit: c });
  });
  if (cmp(sum(ls.map((l) => l.debit)), sum(ls.map((l) => l.credit))) !== 0) throw new RangeError('Debits and credits must balance.');
  if (cmp(sum(ls.map((l) => l.debit)), ZERO) === 0) throw new RangeError('An entry must move something.');
  return Object.freeze({ id, date, memo, ref, lines: Object.freeze(ls) });
}

/** One event's entry: the same amount, in whole centavos, on both sides. */
const posting = ({ id, date, ref = null, memo = '', amount }, debit, credit) => {
  const a = round(amount);
  return entry({ id, date, ref, memo, lines: [{ account: debit, debit: a }, { account: credit, credit: a }] });
};
// The postings for each kind of business event (one entry each; ids from the event, so posting twice is a no-op).
/** A sale, recorded when the order is made (the agreed price): AR up, sales up. */
export const postSale = ({ id, date, order, amount }) => posting({ id: `sale:${id}`, date, ref: order, memo: `Sale, order ${order}`, amount }, 1100, 4000);
/** A payment from a client: cash (or its channel) up, against AR, or against customer deposits before delivery. */
export const postPayment = ({ id, date, order, amount, method = 'cash', deposit = false }) => posting({ id: `pay:${id}`, date, ref: order, memo: `Payment, order ${order}`, amount }, METHOD_ACCOUNT[method] ?? 1040, deposit ? 2100 : 1100);
/** On delivery, deposits received become payments on the receivable. */
export const postDepositApplied = ({ id, date, order, amount }) => posting({ id: `dep:${id}`, date, ref: order, memo: `Deposits applied, order ${order}`, amount }, 2100, 1100);
/** A material purchase: inventory up, paid now (channel) or owed (AP). */
export const postPurchase = ({ id, date, amount, method = null, supplier = '' }) => posting({ id: `buy:${id}`, date, memo: `Purchase ${supplier}`.trim(), amount }, 1200, method ? METHOD_ACCOUNT[method] ?? 1040 : 2000);
/** Paying a supplier: AP down, cash down. */
export const postPayable = ({ id, date, amount, method = 'cash' }) => posting({ id: `ap:${id}`, date, memo: 'Supplier payment', amount }, 2000, METHOD_ACCOUNT[method] ?? 1040);
/** Materials used on an order: COGS up, inventory down (at the batches' own cost). */
export const postMaterialsUsed = ({ id, date, order, amount }) => posting({ id: `use:${id}`, date, ref: order, memo: `Materials, order ${order}`, amount }, 5000, 1200);
/** An operating expense, paid. */
export const postExpense = ({ id, date, amount, category = 'other', method = 'cash', memo = '' }) => posting({ id: `exp:${id}`, date, memo, amount }, EXPENSE_ACCOUNT[category] ?? 6900, METHOD_ACCOUNT[method] ?? 1040);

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
/** Debits equal credits over the whole journal. */
export function trialBalance(entries) {
  const lines = journal(entries).flatMap((e) => e.lines), debit = sum(lines.map((l) => l.debit)), credit = sum(lines.map((l) => l.credit));
  return Object.freeze({ debit, credit, balanced: cmp(debit, credit) === 0 });
}
const ofType = (b, type) => sum(Object.entries(b).filter(([a]) => CHART[a].type === type).map(([, v]) => v));
/** Income statement for a period: sales, COGS, gross profit, expenses, net income. */
export function incomeStatement(entries, period = {}) {
  const b = balances(entries, period), sales = ofType(b, 'income'), cogs = add(b[5000] ?? ZERO, b[5100] ?? ZERO);
  const opex = sub(ofType(b, 'expense'), cogs), gross = sub(sales, cogs);
  return Object.freeze({ sales, cogs, gross, expenses: opex, net: sub(gross, opex) });
}
/** Balance sheet at a date: assets = liabilities + equity (+ the period's net income, not yet closed). */
export function balanceSheet(entries, { to = '9999' } = {}) {
  const b = balances(entries, { to }), assets = ofType(b, 'asset'), liabilities = ofType(b, 'liability'), equity = ofType(b, 'equity');
  const earnings = sub(ofType(b, 'income'), ofType(b, 'expense'));
  return Object.freeze({ assets, liabilities, equity: add(equity, earnings), balanced: cmp(assets, add(liabilities, add(equity, earnings))) === 0 });
}
/** Cash flow for a period: money in and out through cash, bank and the e-wallets. */
export function cashFlow(entries, period = {}) {
  const cash = new Set([1000, 1010, 1020, 1030, 1040]);
  let inflow = ZERO, outflow = ZERO;
  for (const e of journal(entries)) {
    if (e.date < (period.from ?? '') || e.date > (period.to ?? '9999')) continue;
    for (const l of e.lines) if (cash.has(l.account)) { inflow = add(inflow, l.debit); outflow = add(outflow, l.credit); }
  }
  return Object.freeze({ inflow, outflow, net: sub(inflow, outflow) });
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
