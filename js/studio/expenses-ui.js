// Expenses (story 11.7; spec studio-screens), as QuickBooks Online has them: what left a pocket (expenses, materials paid at once,
// payments of bills), the bills that wait, and the vendors (the suppliers), each a list that is filtered, sorted and added up.
// The pages of one expense, bill or payment are in money-ui.js, those of a vendor in stock-ui.js.
import { php, fromJSON, cmp, sum, ZERO } from './money.js';
import { categoryName, methodName, EXPENSES } from './settings.js';
import { billsOf } from './export.js';
import { supplierComparison } from './reports.js';
import { voidBills, OWN } from './money-ui.js';
import { nameOf, compared, bought } from './stock-ui.js';
import { table, byPeriod, byWho, byState, filtered } from './table.js';
import { to, adds, page, archived, segments, plural, shortDay } from './kit.js';

const TYPES = [['expense', 'Expense'], ['material', 'Materials'], ['bill', 'Bill payment'], ['void', 'Void']], TYPE = Object.fromEntries(TYPES), STOCK = ['stock', 'Inventory (materials)'], NEWEST = ['date', true];
/** Everything that was paid out, whatever for: [{ id, type, date, made, who, what, category, kind, method, amount, page, gone }]. */
export function spentOf(D) {
  const how = (m) => (m === OWN[0] ? OWN[1] : methodName(D.allMethods(), m || 'cash')), one = (r, type, more) => ({ id: r.id, type, made: r.created, who: D.supplierOf(r)?.name ?? r.supplier ?? '', what: '', method: how(r.method), gone: !!r.archived, ...more, amount: r.archived ? ZERO : more.amount });
  return [...D.all('expense').map((e) => one(e, 'expense', { date: e.date, category: categoryName(e.category), kind: e.category, what: e.memo ?? '', amount: fromJSON(e.amount), page: ['expense', { id: e.id }] })),
    ...D.all('stock').filter((e) => e.kind === 'purchase' && e.method !== 'account' && cmp(fromJSON(e.total), ZERO) > 0).map((e) => one(e, 'material', { date: e.at, category: STOCK[1], kind: STOCK[0], what: D.kept(e.material) ? nameOf(D.kept(e.material)) : 'Material', amount: fromJSON(e.total), page: e.archived ? ['move', { id: e.id }] : ['batch', { id: e.batch }] })),
    ...D.all('payable').filter((p) => p.kind === 'pay').map((p) => { const b = D.kept(p.bill) ?? {}; return one(p, 'bill', { date: p.date, who: b.supplier ?? '', category: 'Accounts payable', what: b.ref ? `Bill ${b.ref}` : 'Bill', amount: fromJSON(p.amount), page: ['bill-paid', { id: p.id }] }); })];
}
function spending(S, D, id = 'spending') {
  const rows = spentOf(D), due = D.due().length, plans = D.live('recurring').length;
  return table(S, id, { rows, what: 'expenses', none: 'No expenses yet.', sort: NEWEST, cls: 'st-expense-list', open: (x) => x.page, gone: (x) => x.gone,
    before: [adds(S, 'Record an expense', 'expense-new'), to(S, { title: 'Recurring expenses', value: due ? `${due} to confirm` : plans ? String(plans) : '', tone: due ? 'st-late' : '' }, 'recurring')],
    row: (x) => to(S, { title: x.type === 'expense' ? x.category : x.what, sub: [shortDay(x.date, D.day), x.type === 'expense' ? [x.who, x.what].filter(Boolean).join(', ') : x.who, x.gone ? 'void' : ''].filter(Boolean).join(' · '), value: php(x.amount) }, ...x.page, `st-expense${x.gone ? ' st-gone st-void' : ''}`),
    acts: (x) => (x.gone ? [] : x.type === 'expense' ? [['Change', 'expense-edit', { id: x.id }], ['Open', ...x.page]] : [['Open', ...x.page]]),
    filters: [byState(TYPES, (x, v) => (v === 'void' ? x.gone : !x.gone && x.type === v), 'Type'), byPeriod(D, (x) => x.date), byState([...EXPENSES, STOCK], (x, v) => x.kind === v, 'Category', 'All categories', 'kind'), byWho(rows, (x) => x.who && [x.who, x.who], 'Payee', 'All payees')],
    cols: [{ id: 'date', name: 'Date', text: (x) => shortDay(x.date, D.day), by: (x) => `${x.date} ${x.made}`, day: true }, { id: 'type', name: 'Type', text: (x) => (x.gone ? `${TYPE[x.type]}, void` : TYPE[x.type]) }, { id: 'who', name: 'Payee', text: (x) => x.who }, { id: 'category', name: 'Category', text: (x) => x.category }, { id: 'what', name: 'For', text: (x) => x.what }, { id: 'method', name: 'Paid by', text: (x) => x.method, short: true },
      { id: 'amount', name: 'Amount', text: (x) => php(x.amount), by: (x) => x.amount, money: true }] });
}

// ---------- bills ----------
const BILL = [['unpaid', 'Unpaid'], ['overdue', 'Overdue'], ['partial', 'Partly paid'], ['paid', 'Paid'], ['void', 'Void']], owing = (x) => cmp(x.balance, ZERO) > 0, DUE = ['due', false];
const says = (x, day) => ({ void: 'Void', paid: 'Paid', overdue: `Overdue, due ${shortDay(x.due, day)}` }[x.status] ?? [x.status === 'partial' ? 'Partly paid' : 'Open', x.due ? `due ${shortDay(x.due, day)}` : ''].filter(Boolean).join(', '));
function bills(S, D, id = 'bills') {
  const rows = [...billsOf(D), ...voidBills(D).map((b) => ({ ...b, status: 'void', owed: ZERO, balance: ZERO }))], vendor = (x) => D.supplierOf(x);
  return table(S, id, { rows, what: 'bills', none: 'No bills yet.', sort: DUE, cls: 'st-bill-list', open: (x) => ['bill', { id: x.id }], gone: (x) => x.status === 'void', before: [adds(S, 'Record a bill', 'bill-new')],
    row: (x) => to(S, { title: x.supplier || 'Vendor', sub: [x.ref, says(x, D.day)].filter(Boolean).join(' · '), value: php(owing(x) ? x.balance : x.owed), tone: x.status === 'overdue' ? 'st-late' : '' }, 'bill', { id: x.id }, `st-ap${x.status === 'void' ? ' st-gone st-void' : ''}`),
    acts: (x) => [...(owing(x) ? [['Pay this bill', 'bill-pay', { id: x.id }]] : []), ['Open', 'bill', { id: x.id }], ...(vendor(x) ? [['Vendor', 'supplier', { id: vendor(x).id }]] : [])],
    filters: [byState(BILL, (x, v) => (v === 'unpaid' ? owing(x) : x.status === v)), byPeriod(D, (x) => x.date), byWho(rows, (x) => x.supplier && [x.supplier, x.supplier], 'Vendor', 'All vendors')],
    cols: [{ id: 'who', name: 'Vendor', text: (x) => x.supplier || 'Vendor' }, { id: 'ref', name: 'No.', text: (x) => x.ref ?? '', short: true }, { id: 'date', name: 'Date', text: (x) => shortDay(x.date, D.day), by: (x) => x.date, day: true }, { id: 'due', name: 'Status', text: (x) => says(x, D.day), by: (x) => (owing(x) ? x.due || '9998' : ''), tone: (x) => (x.status === 'overdue' ? 'st-late' : '') },
      { id: 'owed', name: 'Amount', text: (x) => php(x.owed), by: (x) => x.owed, money: true }, { id: 'balance', name: 'Balance', text: (x) => php(x.balance), by: (x) => x.balance, money: true }] });
}

// ---------- vendors ----------
function vendors(S, D, id = 'vendors') {
  const by = new Map(supplierComparison({ purchases: bought(D), materials: [], suppliers: D.all('supplier') }).map((s) => [s.name, s])), open = billsOf(D).filter(owing), due = (x) => cmp(x.owes, ZERO) > 0;
  const rows = D.live('supplier').map((s) => ({ s, had: by.get(s.name), owes: sum(open.filter((b) => D.supplierOf(b)?.id === s.id).map((b) => b.balance)) }));
  return [...table(S, id, { rows, what: 'vendors', none: 'No vendors yet: add one here, or type the name when you record a purchase.', sort: ['name', false], cls: 'st-supplier-list', open: (x) => ['supplier', { id: x.s.id }],
    before: [adds(S, 'Add a vendor', 'supplier-new'), compared(D).length ? to(S, 'Compare their prices', 'prices') : null],
    row: (x) => to(S, { title: x.s.name, sub: [x.s.supplies, x.had.purchases ? `${plural(x.had.purchases, 'purchase')}, ${php(x.had.spent)}` : 'nothing bought yet'].filter(Boolean).join(' · '), value: due(x) ? php(x.owes) : '' }, 'supplier', { id: x.s.id }, 'st-supplier'),
    acts: (x) => [due(x) ? ['Pay a bill', 'bill-pay', { supplier: x.s.id }] : ['Record a bill', 'bill-new', { supplier: x.s.id }], ['Open', 'supplier', { id: x.s.id }], ...(due(x) ? [['Record a bill', 'bill-new', { supplier: x.s.id }]] : [])],
    filters: [byState([['owes', 'With a balance'], ['none', 'Nothing owed']], (x, v) => due(x) === (v === 'owes'), 'Balance')],
    cols: [{ id: 'name', name: 'Vendor', text: (x) => x.s.name }, { id: 'contact', name: 'Contact', text: (x) => x.s.contact ?? '' }, { id: 'supplies', name: 'Supplies', text: (x) => x.s.supplies ?? '' }, { id: 'rating', name: 'Rating', text: (x) => (x.s.rating ? '★'.repeat(x.s.rating) : ''), by: (x) => x.s.rating ?? 0, num: true },
      { id: 'spent', name: 'Bought', text: (x) => php(x.had.spent), by: (x) => x.had.spent, money: true }, { id: 'owes', name: 'You owe', text: (x) => php(x.owes), by: (x) => x.owes, money: true }] }),
  archived(S, 'old-suppliers', D.all('supplier').filter((s) => s.archived), (s) => s.name, 'st-restore-supplier', 'supplier')];
}

export const expensePages = {
  expenses: (S, D) => page('Expenses', '', ...spending(S, D)), 'supplier-list': (S, D) => page('Vendors', '', ...vendors(S, D)),
  bills(S, D, { id = '' }) { const k = id ? `bills:${id}` : 'bills'; if (id && !S.shown.lists[k]) filtered(S, k, { state: id }, DUE); return page('Bills', Object.fromEntries(BILL)[id] ?? '', ...bills(S, D, k)); },
};
export const expenses = (S, D) => segments(S, 'expenses', 'Expenses, bills or vendors', [['expenses', 'Expenses', () => spending(S, D)], ['bills', 'Bills', () => bills(S, D)], ['vendors', 'Vendors', () => vendors(S, D)]]);
