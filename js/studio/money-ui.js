// Money (story 11.0 Phase 3, 11.2, 11.4; spec studio-accounting): what clients owe and pay, bills and expenses. A wrong record
// is voided, with the reason, or deleted; one that is changed is put right by a new one. The tab's other parts:
// the books and the statements (books-ui.js), reports and marketing (growth-ui.js).
import { php, fixed, toJSON, fromJSON, add, sub, cmp, ZERO } from './money.js';
import * as L from './ledger.js';
import { periodOf, totalOf } from './books.js';
import { methodName, EXPENSES, categoryName } from './settings.js';
import { billsOf } from './export.js';
import { books } from './books-ui.js';
import { growth } from './growth-ui.js';
import { today, h, paidAmount, onDay, field, input, number, text, date, select, suggest, section, card, to, adds, page, line, facts, note, empty, need, formPage, voidAndDelete, choose, orderOptions, list, few, segments, shortDay } from './kit.js';

export const money = (S, D) => segments(S, 'money', 'Part of money', [['flow', 'In and out', () => flow(S, D)], ['books', 'Books', () => books(S, D)], ['growth', 'Growth', () => growth(S, D)]]);

const newest = (a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created), more = (a, b) => cmp(a, b) > 0, gone = (r) => (r.archived ? ' st-gone st-void' : '');
/** An amount in a list, and what is said of one that is void: it counts for nothing, and the list still says what it was. */
const worth = (r, a = fromJSON(r.amount)) => php(r.archived ? ZERO : a), wasVoid = (r, a = fromJSON(r.amount)) => (r.archived ? `void, was ${php(a)}` : '');
const OWN = ['owner', 'Your own money'], voidLine = (r, D) => ['Void', r.voided ? `${shortDay(r.voided.at, D.day)}: ${r.voided.why}` : ''];

/** What each order still owes, the late ones first: [[order, receivable]]. */
const owing = (D) => D.orders().map((o) => [o, D.owed().get(o.id)]).filter(([, r]) => r && more(r.balance, ZERO)).sort(([a, x], [b, y]) => y.late - x.late || (a.due || '9999').localeCompare(b.due || '9999'));
/** What an order still owes; a tap receives the payment. */
export const owedRow = (S, D, o, r) => to(S, { title: o.clientName, sub: [o.garment, r.late ? `due ${shortDay(r.due, D.day)}` : r.deposit && !r.deposit.paid ? 'deposit not received yet' : r.due ? `due ${shortDay(r.due, D.day)}` : ''].filter(Boolean).join(' · '), value: php(r.balance), tone: r.late ? 'st-late' : '' }, 'payment-new', { order: o.id }, 'st-ar');
/** The balances that are late, for Today. */
export const lateRows = (S, D) => owing(D).filter(([, r]) => r.late).map(([o, r]) => () => owedRow(S, D, o, r));

function flow(S, D) {
  const owed = owing(D), bills = billsOf(D), open = bills.filter((b) => b.status !== 'paid'), cash = L.cashFlow(D.journal(), periodOf('month', D.day)), n = (type) => String(D.live(type).length);
  return [h('div', { class: 'st-cards' }, card('Owed to you', php(totalOf(owed.map(([, r]) => r)).balance)), card('You owe', php(totalOf(open).balance)), card('In this month', php(cash.inflow)), card('Out this month', php(cash.outflow))),
    section('Record', [adds(S, 'Receive payment', 'payment-new'), adds(S, 'An expense', 'expense-new'), adds(S, 'A supplier\'s bill, to pay later', 'bill-new'), open.length ? adds(S, 'A payment to a supplier', 'bill-pay') : null]),
    few(S, 'owed', `Owed to you (${owed.length})`, owed.map(([o, r]) => () => owedRow(S, D, o, r)), { cls: 'st-owed-list', none: 'Nothing: every order is paid.' }),
    few(S, 'bills', `You owe (${open.length})`, open.map((b) => () => billRow(S, D, b)), { cls: 'st-bill-list', none: 'No unpaid bills.' }),
    section('Everything recorded', [to(S, { title: 'Payments received', value: n('payment') }, 'payments'), to(S, { title: 'Expenses', value: n('expense') }, 'expenses'), to(S, { title: 'Supplier bills', value: String(bills.length) }, 'bills')])];
}

// ---------- payments from clients ----------
/** A payment in a list; `alone`: on its order's page, where the client is known. */
export const paymentRow = (S, D, p, { alone = false } = {}) => { const o = D.get(D.idOf(p)); return to(S, { title: alone ? shortDay(p.date, D.day) : o?.clientName ?? p.order, sub: [...(alone ? [] : [o?.garment, shortDay(p.date, D.day)]), methodName(D.allMethods(), p.method), wasVoid(p)].filter(Boolean).join(' · '), value: worth(p) }, 'payment', { id: p.id }, `st-payment${gone(p)}`); };
/**
 * Keep what was changed in a money record: words are changed in it; an amount, a day, or what it was for makes a new record in its
 * place, and the old one is voided, so that what was in the books stays there.
 */
async function replace(S, type, old, fields, words) {
  const same = (k) => JSON.stringify(old[k] ?? '') === JSON.stringify(fields[k] ?? ''), changed = Object.keys(fields).filter((k) => !same(k));
  if (!changed.length) return;
  if (changed.every((k) => words.includes(k))) { await S.store.update(old.id, Object.fromEntries(changed.map((k) => [k, fields[k]]))); return; }
  const made = await S.store.create(type, { ...fields, replaces: old.id });
  await S.store.archive(old.id, { voided: { at: today(), why: 'Put right by a new entry' } });
  S.became(old.id, made.id);
}
/**
 * The form of a payment: a new one (for order `first`), with what is left, today and the method used last filled in; or changing `p`.
 */
function paymentForm(S, D, key, title, { p = null, first = null } = {}) {
  const orders = orderOptions(D, null);
  if (!orders.length) return page(title, '', section('', [empty('No orders yet: an approved quotation becomes an order.')]));
  const chosen = p ? D.idOf(p) : first ?? owing(D)[0]?.[0].id ?? orders[0][0], said = h('p', { class: 'footnote st-pay-owed' }), order = select('order', orders, chosen, 'Order');
  const open = (id) => { const r = D.owed().get(id); return r && more(r.balance, ZERO) ? fixed(r.balance, 2) : ''; }, amount = number('amount', p ? fixed(fromJSON(p.amount), 2) : open(chosen));
  const last = D.live('payment').sort((a, b) => b.created.localeCompare(a.created))[0]?.method, used = D.methods().some(([k]) => k === last) ? last : 'cash';
  const says = (id) => { const r = D.owed().get(id); said.textContent = r ? `${php(r.total)} agreed, ${php(r.paid)} received, ${php(r.balance)} left${r.deposit && !r.deposit.paid ? `. The deposit is ${php(r.deposit.amount)}` : ''}.` : 'This order has no price yet.'; };
  order.addEventListener('change', () => { says(order.value); if (!p && amount.value === amount.defaultValue) amount.value = amount.defaultValue = open(order.value); }); says(chosen); // an amount one typed stays
  return formPage(S, key, title, { sub: p ? `${php(fromJSON(p.amount))}, ${shortDay(p.date, D.day)}` : '', cls: 'st-payment-form', save: p ? 'Save the change' : 'Record the payment', saveCls: 'st-pay-save', run: async (v, now) => {
    const a = paidAmount(v), o = now.get(v.order), r = now.owed().get(o.id), was = p && now.idOf(p) === o.id ? fromJSON(p.amount) : ZERO, left = r ? add(r.balance, was) : ZERO;
    if (more(a, left) && !confirm(`${php(a)} is more than the ${php(left)} left on this order. Record it?`)) return null;
    const fields = { order: o.number, orderId: o.id, amount: toJSON(a), method: v.method, date: onDay(v), ref: v.ref, notes: v.notes };
    if (p) await replace(S, 'payment', p, fields, ['ref', 'notes']); else await S.store.create('payment', fields);
    return `${php(a)} from ${o.clientName}: recorded.${p || !r ? '' : more(left, a) ? ` ${php(sub(left, a))} is left.` : ' Paid in full.'}`;
  } }, h('div', { class: 'group' }, field('For', order), field('Amount (₱)', amount), field('Paid by', select('method', D.methodsWith(p?.method ?? used), p?.method ?? used)), field('Day', date('date', p?.date ?? D.day)), field('Reference', input('ref', { value: p?.ref ?? '' })), field('Notes', text('notes', p?.notes ?? ''))), said, p || !first || S.under()[0]?.page === 'order-pay' ? null : section('', [to(S, 'Price and payments', 'order-pay', { id: first })]));
}

// ---------- expenses ----------
const expenseRow = (S, D, e) => to(S, { title: categoryName(e.category), sub: [shortDay(e.date, D.day), e.memo, wasVoid(e)].filter(Boolean).join(' · '), value: worth(e) }, 'expense', { id: e.id }, `st-expense${gone(e)}`);
const expenseForm = (S, D, key, title, { e = null, first = '' } = {}) => formPage(S, key, title, { sub: e ? `${categoryName(e.category)}, ${php(fromJSON(e.amount))}, ${shortDay(e.date, D.day)}` : '', cls: 'st-expense-form', save: e ? 'Save the change' : 'Record the expense', saveCls: 'st-exp-save', run: async (v, now) => {
  const a = paidAmount(v), o = now.get(v.order), fields = { category: v.category, amount: toJSON(a), method: v.method, date: onDay(v), memo: v.memo, order: o?.number ?? null, orderId: o?.id ?? null };
  if (e) await replace(S, 'expense', e, fields, ['memo']); else await S.store.create('expense', fields);
  return `${categoryName(v.category)}, ${php(a)}: recorded.`;
} }, h('div', { class: 'group' }, field('What for', select('category', EXPENSES, e?.category ?? 'rent')), field('Amount (₱)', number('amount', e ? fixed(fromJSON(e.amount), 2) : '')), field('Paid by', select('method', [...D.methodsWith(e?.method ?? 'cash').filter(([k]) => k !== OWN[0]), OWN], e?.method ?? 'cash')), field('Day', date('date', e?.date ?? D.day)), field('Notes', text('memo', e?.memo ?? '')),
  field('Only for one order', select('order', orderOptions(D, 'No: for the atelier'), e ? D.idOf(e) ?? '' : first))), note('An expense for one order is part of what that order cost.'));

// ---------- bills ----------
const billRow = (S, D, b) => to(S, { title: b.supplier || 'Supplier', sub: [b.ref, b.due ? `due ${shortDay(b.due, D.day)}` : shortDay(b.date, D.day), { paid: 'paid', overdue: 'late', partial: 'part paid', unpaid: '' }[b.status]].filter(Boolean).join(' · '), value: php(b.status === 'paid' ? b.owed : b.balance), tone: b.status === 'overdue' ? 'st-late' : '' }, 'bill', { id: b.id }, 'st-ap');
const billOf = (D, id) => billsOf(D).find((b) => b.id === id), voidBills = (D) => D.all('payable').filter((b) => b.kind === 'bill' && b.archived);
const voidRow = (S, D, b) => to(S, { title: b.supplier || 'Supplier', sub: [b.ref, shortDay(b.date, D.day), wasVoid(b, fromJSON(b.owed))].filter(Boolean).join(' · '), value: php(ZERO) }, 'bill', { id: b.id }, 'st-ap st-gone st-void');

export const moneyPages = {
  'owed-list'(S, D) {
    const owed = owing(D);
    return page('Owed to you', php(totalOf(owed.map(([, r]) => r)).balance), list(S, 'owed-all', owed.map(([o, r]) => ({ text: `${o.clientName} ${o.garment} ${o.number}`, make: () => owedRow(S, D, o, r) })), { cls: 'st-ar-list', what: 'what is owed', none: 'Nothing: every order is paid.' }));
  },
  payments: (S, D) => page('Payments received', '', list(S, 'payments', D.all('payment').sort(newest).map((p) => ({ text: `${D.get(D.idOf(p))?.clientName ?? ''} ${D.get(D.idOf(p))?.garment ?? ''} ${p.order} ${p.ref ?? ''} ${p.notes ?? ''}`, make: () => paymentRow(S, D, p) })), { cls: 'st-payment-list', what: 'payments', none: 'No payments yet.', before: [adds(S, 'Receive payment', 'payment-new')] })),
  payment(S, D, { id }) {
    const p = D.get(id), o = p && D.get(D.idOf(p));
    if (!p) return null;
    return page(php(fromJSON(p.amount)), `Payment from ${o?.clientName ?? 'a client'}`, section('', [line('Day', shortDay(p.date, D.day)), line('Paid by', methodName(D.allMethods(), p.method)), ...facts([['Reference', p.ref], ['Notes', p.notes], voidLine(p, D)]), o && !o.archived ? to(S, { title: 'For', value: o.garment }, 'order-pay', { id: o.id }) : line('For', o?.garment ?? p.order)]),
      p.archived ? null : section('', [to(S, 'Change this payment', 'payment-edit', { id })]), ...voidAndDelete(S, p));
  },
  'payment-new': (S, D, { order }) => paymentForm(S, D, `payment-new:${order ?? ''}`, 'Receive payment', { first: order }),
  'payment-edit': (S, D, { id }) => paymentForm(S, D, `payment-edit:${id}`, 'Change this payment', { p: D.get(id) }),
  expenses: (S, D) => page('Expenses', '', list(S, 'expenses', D.all('expense').sort(newest).map((e) => ({ text: `${categoryName(e.category)} ${e.memo ?? ''} ${D.get(D.idOf(e))?.garment ?? ''}`, make: () => expenseRow(S, D, e) })), { cls: 'st-expense-list', what: 'expenses', none: 'No expenses yet.', before: [adds(S, 'Record an expense', 'expense-new')] })),
  expense(S, D, { id }) {
    const e = D.get(id), o = e && D.get(D.idOf(e));
    if (!e) return null;
    return page(php(fromJSON(e.amount)), categoryName(e.category), section('', [line('Day', shortDay(e.date, D.day)), line('Paid by', e.method === 'owner' ? OWN[1] : methodName(D.allMethods(), e.method)), ...facts([['Notes', e.memo], voidLine(e, D)]), o ? to(S, { title: 'Only for', value: o.garment }, 'order', { id: o.id }) : null]),
      e.archived ? null : section('', [to(S, 'Change this expense', 'expense-edit', { id })]), ...voidAndDelete(S, e));
  },
  'expense-new': (S, D, { order }) => expenseForm(S, D, `expense-new:${order ?? ''}`, 'An expense', { first: order ?? '' }),
  'expense-edit': (S, D, { id }) => expenseForm(S, D, `expense-edit:${id}`, 'Change this expense', { e: D.get(id) }),
  bills: (S, D) => page('Supplier bills', '', list(S, 'all-bills', [...billsOf(D).map((b) => [b, billRow]), ...voidBills(D).map((b) => [b, voidRow])].sort(([a], [b]) => newest(a, b)).map(([b, make]) => ({ text: `${b.supplier} ${b.ref}`, make: () => make(S, D, b) })), { cls: 'st-bill-list', what: 'bills', none: 'No bills yet.', before: [adds(S, 'Record a bill', 'bill-new')] })),
  bill(S, D, { id }) {
    const b = billOf(D, id), gone_ = voidBills(D).find((x) => x.id === id);
    if (gone_) return page(`Bill from ${gone_.supplier || 'a supplier'}`, gone_.ref ?? '', section('', [line('Owed', php(ZERO)), ...facts([['It was', php(fromJSON(gone_.owed))], voidLine(gone_, D)]), line('Date of the bill', shortDay(gone_.date, D.day))]), ...voidAndDelete(S, gone_));
    if (!b) return null;
    const pays = D.all('payable').filter((p) => p.bill === id).sort(newest), stock = D.get(b.stock), s = D.supplierOf(b);
    return page(`Bill from ${b.supplier || 'a supplier'}`, [b.ref, b.status === 'overdue' ? 'late' : b.status === 'paid' ? 'paid' : ''].filter(Boolean).join(' · '), section('', [line('Owed', php(b.owed)), line('Paid', php(b.paid)), line('Left', php(b.balance), `st-total${b.status === 'overdue' ? ' st-late' : ''}`)]),
      b.status === 'paid' ? null : section('', [adds(S, 'Pay this bill', 'bill-pay', { id })]),
      section('', [line('Date of the bill', shortDay(b.date, D.day)), ...facts([['Pay by', shortDay(b.due, D.day)]]), stock ? to(S, { title: 'For', value: D.get(stock.material)?.name ?? 'Materials' }, 'batch', { id: stock.batch }) : line('For', b.category ? categoryName(b.category) : 'Materials'), s ? to(S, { title: 'Supplier', value: s.name }, 'supplier', { id: s.id }) : null]),
      pays.length ? section('Payments', pays.map((p) => to(S, { title: shortDay(p.date, D.day), sub: [p.method === 'owner' ? OWN[1] : methodName(D.allMethods(), p.method), wasVoid(p)].filter(Boolean).join(' · '), value: worth(p) }, 'bill-paid', { id: p.id }, `st-billpaid${gone(p)}`))) : null,
      stock ? note('Its purchase makes this bill: void or delete the purchase, and the bill goes with it.') : pays.some((p) => !p.archived) ? note('To void the bill, void its payments first.') : null, ...voidAndDelete(S, D.get(id), { may: !stock && !pays.some((p) => !p.archived) }));
  },
  'bill-new': (S, D) => formPage(S, 'bill-new', 'A supplier\'s bill', { cls: 'st-bill-form', save: 'Record the bill', saveCls: 'st-bill-add', run: async (v, now) => {
    need(v.supplier, 'supplier', 'Type who sent the bill.');
    const a = paidAmount(v), s = now.live('supplier').find((x) => x.name.toLowerCase() === v.supplier.toLowerCase());
    await S.store.create('payable', { kind: 'bill', supplier: s?.name ?? v.supplier, supplierId: s?.id ?? null, ref: v.ref, owed: toJSON(a), category: v.category, due: v.due, date: onDay(v) });
    return `Bill of ${php(a)} from ${v.supplier}: recorded.`;
  } }, h('div', { class: 'group' }, field('From', suggest('supplier', D.live('supplier').map((s) => s.name), { placeholder: 'Required' })), field('Amount (₱)', number('amount')), field('What for', select('category', EXPENSES, 'other')), field('Invoice or reference', input('ref')), field('Date of the bill', date('date', D.day)), field('Pay by', date('due'))),
  note('For something that is no material: a repair, dyeing, electricity. Materials you bought on account make their bill by themselves, when you record the purchase.')),
  'bill-pay'(S, D, p) {
    const open = billsOf(D).filter((b) => b.status !== 'paid'), b = open.find((x) => x.id === p.id);
    if (!b) return p.id ? null : choose(S, p, 'A payment to a supplier', open.map((x) => ({ id: x.id, title: x.supplier || 'Supplier', sub: [x.ref, x.due ? `due ${shortDay(x.due, D.day)}` : ''].filter(Boolean).join(' · '), value: php(x.balance) })), { what: 'bills', none: 'No unpaid bills.' });
    return formPage(S, `bill-pay:${b.id}`, 'Pay this bill', { sub: [b.supplier, b.ref].filter(Boolean).join(' · '), cls: 'st-billpay-form', save: 'Record the payment', saveCls: 'st-billpay-add', run: async (v, now) => {
      const x = billOf(now, b.id), a = paidAmount(v);
      need(!more(a, x.balance), 'amount', `That is more than the ${php(x.balance)} left.`);
      await S.store.create('payable', { kind: 'pay', bill: b.id, amount: toJSON(a), method: v.method, date: onDay(v) });
      return `${php(a)} paid to ${b.supplier}.`;
    } }, h('div', { class: 'group' }, field('Amount (₱)', number('amount', fixed(b.balance, 2))), field('Paid by', select('method', [...D.methods(), OWN], 'cash')), field('Day', date('date', D.day))), note(`${php(b.balance)} is left.`));
  },
  'bill-paid'(S, D, { id }) {
    const p = D.get(id), b = p && D.get(p.bill);
    if (!b) return null;
    return page(php(fromJSON(p.amount)), `Paid to ${b.supplier || 'a supplier'}`, section('', [line('Day', shortDay(p.date, D.day)), line('Paid by', p.method === 'owner' ? OWN[1] : methodName(D.allMethods(), p.method)), ...facts([voidLine(p, D)]), b.archived ? null : to(S, { title: 'The bill', value: b.ref || shortDay(b.date, D.day) }, 'bill', { id: b.id })]),
      ...voidAndDelete(S, p));
  },
};
