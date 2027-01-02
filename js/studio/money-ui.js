// What was paid and is owed, one by one (story 11.0 Phase 3, 11.2, 11.4, 11.7; spec studio-accounting): payments from customers,
// expenses, bills and what was paid of them, each with its page and its form. A wrong record is voided, with the reason, or
// deleted; one that is changed is put right by a new one. Their lists: sales-ui.js, expenses-ui.js.
import { php, fixed, toJSON, fromJSON, add, sub, cmp, ZERO } from './money.js';
import { methodName, EXPENSES, categoryName } from './settings.js';
import { billsOf } from './export.js';
import { today, h, paidAmount, onDay, field, input, number, text, date, select, suggest, section, to, adds, page, line, facts, note, empty, need, formPage, voidAndDelete, choose, orderOptions, shortDay } from './kit.js';

const newest = (a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created), more = (a, b) => cmp(a, b) > 0, gone = (r) => (r.archived ? ' st-gone st-void' : '');
/** An amount in a list, and what is said of one that is void: it counts for nothing, and the list still says what it was. */
const worth = (r, a = fromJSON(r.amount)) => php(r.archived ? ZERO : a), wasVoid = (r, a = fromJSON(r.amount)) => (r.archived ? `void, was ${php(a)}` : '');
export const OWN = ['owner', 'Your own money'];
const voidLine = (r, D) => ['Void', r.voided ? `${shortDay(r.voided.at, D.day)}: ${r.voided.why}` : ''];

/** What each order still owes, the one that was due first before the others: [[order, receivable]]. */
const owing = (D) => D.orders().map((o) => [o, D.owed().get(o.id)]).filter(([, r]) => r && more(r.balance, ZERO)).sort(([, x], [, y]) => (x.due || '9999').localeCompare(y.due || '9999'));

// ---------- payments from customers ----------
/** A payment in a list; `on`: the page of its customer, or of its invoice, which says the rest. */
export const paymentRow = (S, D, p, { on = '' } = {}) => {
  const o = D.get(D.idOf(p)), day = shortDay(p.date, D.day), what = on === 'invoice' ? [] : on ? [o?.garment ?? p.order] : [o?.garment, day];
  return to(S, { title: on ? day : o?.clientName ?? p.order, sub: [...what, methodName(D.allMethods(), p.method), wasVoid(p)].filter(Boolean).join(' · '), value: worth(p) }, 'payment', { id: p.id }, `st-payment${gone(p)}`);
};
/** Said on the page of a record that is on a statement that was reconciled. */
const onStatement = (S, D, r) => { const day = D.onStatement(r); return day ? note(`It is on the statement of ${shortDay(day, D.day)}, which was reconciled. A change shows in the next one.`, 'st-on-statement') : null; };
/**
 * Keep what was changed in a money record: words are changed in it; an amount, a day, or what it was for makes a new record in its
 * place, and the old one is voided, so that what was in the books stays there.
 */
async function replace(S, old, fields, words) {
  const same = (k) => JSON.stringify(old[k] ?? '') === JSON.stringify(fields[k] ?? ''), changed = Object.keys(fields).filter((k) => !same(k));
  if (!changed.length) return;
  if (changed.every((k) => words.includes(k))) { await S.store.update(old.id, Object.fromEntries(changed.map((k) => [k, fields[k]]))); return; }
  const closing = (await S.data()).closing(), made = await S.store.putRight(old.id, { ...fields, ...(closing && fields.date <= closing.to ? { booked: today() } : {}) }, today()); // a closed month stays as it is: the difference is today's
  S.became(old.id, made.id);
}
/**
 * The form of a payment: a new one (for order `first`), with what is left, today and the method used last filled in; or changing `p`.
 */
function paymentForm(S, D, key, title, { p = null, first = null } = {}) {
  const orders = orderOptions(D, null);
  if (!orders.length) return page(title, '', section('', [empty('No invoices yet: an approved estimate becomes an order, with its invoice.')]));
  const chosen = p ? D.idOf(p) : first ?? owing(D)[0]?.[0].id ?? orders[0][0], said = h('p', { class: 'footnote st-pay-owed' }), order = select('order', orders, chosen, 'Order');
  const open = (id) => { const r = D.owed().get(id); return r && more(r.balance, ZERO) ? fixed(r.balance, 2) : ''; }, amount = number('amount', p ? fixed(fromJSON(p.amount), 2) : open(chosen));
  const last = D.live('payment').sort((a, b) => b.created.localeCompare(a.created))[0]?.method, used = D.methods().some(([k]) => k === last) ? last : 'cash';
  const says = (id) => { const r = D.owed().get(id); said.textContent = r ? `${php(r.total)} agreed, ${php(r.paid)} received, ${php(r.balance)} left${r.deposit && !r.deposit.paid ? `. The deposit is ${php(r.deposit.amount)}` : ''}.` : 'This order has no price yet.'; };
  order.addEventListener('change', () => { says(order.value); if (!p && amount.value === amount.defaultValue) amount.value = amount.defaultValue = open(order.value); }); says(chosen); // an amount one typed stays
  return formPage(S, key, title, { sub: p ? `${php(fromJSON(p.amount))}, ${shortDay(p.date, D.day)}` : '', cls: 'st-payment-form', save: p ? 'Save the change' : 'Record the payment', saveCls: 'st-pay-save', books: p ? '' : 'date', run: async (v, now) => {
    const a = paidAmount(v), o = now.get(v.order), r = now.owed().get(o.id), was = p && now.idOf(p) === o.id ? fromJSON(p.amount) : ZERO, left = r ? add(r.balance, was) : ZERO;
    if (more(a, left) && !confirm(`${php(a)} is more than the ${php(left)} left on this order. Record it?`)) return null;
    const fields = { order: o.number, orderId: o.id, amount: toJSON(a), method: v.method, date: onDay(v), ref: v.ref, notes: v.notes };
    if (p) await replace(S, p, fields, ['ref', 'notes']); else await S.store.create('payment', fields);
    return `${php(a)} from ${o.clientName}: recorded.${p || !r ? '' : more(left, a) ? ` ${php(sub(left, a))} is left.` : ' Paid in full.'}`;
  } }, h('div', { class: 'group' }, field('Invoice', order), field('Amount (₱)', amount), field('Paid by', select('method', D.methodsWith(p?.method ?? used), p?.method ?? used)), field('Day', date('date', p?.date ?? D.day)), field('Reference', input('ref', { value: p?.ref ?? '' })), field('Notes', text('notes', p?.notes ?? ''))), said, p || !first || S.under()[0]?.page === 'order-pay' ? null : section('', [to(S, 'The invoice', 'order-pay', { id: first })]));
}

// ---------- expenses ----------
const expenseForm = (S, D, key, title, { e = null, first = '' } = {}) => formPage(S, key, title, { sub: e ? `${categoryName(e.category)}, ${php(fromJSON(e.amount))}, ${shortDay(e.date, D.day)}` : '', cls: 'st-expense-form', save: e ? 'Save the change' : 'Record the expense', saveCls: 'st-exp-save', books: e ? '' : 'date', run: async (v, now) => {
  const a = paidAmount(v), o = now.get(v.order), s = now.live('supplier').find((x) => x.name.toLowerCase() === v.supplier.toLowerCase()), fields = { category: v.category, amount: toJSON(a), method: v.method, date: onDay(v), memo: v.memo, supplier: s?.name ?? v.supplier, supplierId: s?.id ?? null, order: o?.number ?? null, orderId: o?.id ?? null };
  if (e) await replace(S, e, fields, ['memo', 'supplier', 'supplierId']); else await S.store.create('expense', fields);
  return `${categoryName(v.category)}, ${php(a)}: recorded.`;
} }, h('div', { class: 'group' }, field('What for', select('category', EXPENSES, e?.category ?? 'rent')), field('Amount (₱)', number('amount', e ? fixed(fromJSON(e.amount), 2) : '')), field('Paid by', select('method', [...D.methodsWith(e?.method ?? 'cash').filter(([k]) => k !== OWN[0]), OWN], e?.method ?? 'cash')), field('Day', date('date', e?.date ?? D.day)), field('Payee', suggest('supplier', D.live('supplier').map((s) => s.name), { value: e?.supplier ?? '' })), field('Notes', text('memo', e?.memo ?? '')),
  field('Only for one order', select('order', orderOptions(D, 'No: for the atelier'), e ? D.idOf(e) ?? '' : first))), note('An expense for one order is part of what that order cost.'));

// ---------- bills ----------
const billOf = (D, id) => billsOf(D).find((b) => b.id === id);
/** The bills that are void. */
export const voidBills = (D) => D.all('payable').filter((b) => b.kind === 'bill' && b.archived);
export const moneyPages = {
  payment(S, D, { id }) {
    const p = D.get(id), o = p && D.get(D.idOf(p));
    if (!p) return null;
    return page(php(fromJSON(p.amount)), `Payment from ${o?.clientName ?? 'a customer'}`, section('', [line('Day', shortDay(p.date, D.day)), line('Paid by', methodName(D.allMethods(), p.method)), ...facts([['Reference', p.ref], ['Notes', p.notes], voidLine(p, D)]), o && !o.archived ? to(S, { title: 'Invoice', value: `${o.number}, ${o.garment}` }, 'order-pay', { id: o.id }) : line('Invoice', o?.garment ?? p.order)]), onStatement(S, D, p),
      p.archived ? null : section('', [to(S, 'Change this payment', 'payment-edit', { id })]), ...voidAndDelete(S, p));
  },
  'payment-new': (S, D, { order }) => paymentForm(S, D, `payment-new:${order ?? ''}`, 'Receive payment', { first: order }),
  'payment-edit': (S, D, { id }) => paymentForm(S, D, `payment-edit:${id}`, 'Change this payment', { p: D.get(id) }),
  expense(S, D, { id }) {
    const e = D.get(id), o = e && D.get(D.idOf(e));
    if (!e) return null;
    return page(php(fromJSON(e.amount)), categoryName(e.category), section('', [line('Day', shortDay(e.date, D.day)), line('Paid by', e.method === 'owner' ? OWN[1] : methodName(D.allMethods(), e.method)), ...facts([['Payee', D.supplierOf(e)?.name ?? e.supplier], ['Notes', e.memo], voidLine(e, D)]), e.plan ? line('Planned for', shortDay(e.planned, D.day)) : null, o ? to(S, { title: 'Only for', value: o.garment }, 'order', { id: o.id }) : null]),
      onStatement(S, D, e), e.archived ? null : section('', [to(S, 'Change this expense', 'expense-edit', { id })]), ...voidAndDelete(S, e));
  },
  'expense-new': (S, D, { order }) => expenseForm(S, D, `expense-new:${order ?? ''}`, 'Expense', { first: order ?? '' }),
  'expense-edit': (S, D, { id }) => expenseForm(S, D, `expense-edit:${id}`, 'Change this expense', { e: D.get(id) }),
  bill(S, D, { id }) {
    const b = billOf(D, id), gone_ = voidBills(D).find((x) => x.id === id);
    if (gone_) return page(`Bill from ${gone_.supplier || 'a vendor'}`, gone_.ref ?? '', section('', [line('Owed', php(ZERO)), ...facts([['It was', php(fromJSON(gone_.owed))], voidLine(gone_, D)]), line('Date of the bill', shortDay(gone_.date, D.day))]), ...voidAndDelete(S, gone_));
    if (!b) return null;
    const pays = D.all('payable').filter((p) => p.bill === id).sort(newest), stock = D.get(b.stock), s = D.supplierOf(b);
    return page(`Bill from ${b.supplier || 'a vendor'}`, [b.ref, b.status === 'overdue' ? 'late' : b.status === 'paid' ? 'paid' : ''].filter(Boolean).join(' · '), section('', [line('Owed', php(b.owed)), line('Paid', php(b.paid)), line('Left', php(b.balance), `st-total${b.status === 'overdue' ? ' st-late' : ''}`)]),
      b.status === 'paid' ? null : section('', [adds(S, 'Pay this bill', 'bill-pay', { id })]),
      section('', [line('Date of the bill', shortDay(b.date, D.day)), ...facts([['Pay by', shortDay(b.due, D.day)]]), stock ? to(S, { title: 'For', value: D.get(stock.material)?.name ?? 'Materials' }, 'batch', { id: stock.batch }) : line('For', b.category ? categoryName(b.category) : 'Materials'), s ? to(S, { title: 'Vendor', value: s.name }, 'supplier', { id: s.id }) : null]),
      pays.length ? section('Payments', pays.map((p) => to(S, { title: shortDay(p.date, D.day), sub: [p.method === 'owner' ? OWN[1] : methodName(D.allMethods(), p.method), wasVoid(p)].filter(Boolean).join(' · '), value: worth(p) }, 'bill-paid', { id: p.id }, `st-billpaid${gone(p)}`))) : null,
      stock ? note('Its purchase makes this bill: void or delete the purchase, and the bill goes with it.') : pays.some((p) => !p.archived) ? note('To void the bill, void its payments first.') : null, ...voidAndDelete(S, D.get(id), { may: !stock && !pays.some((p) => !p.archived) }));
  },
  'bill-new': (S, D, { supplier }) => formPage(S, `bill-new:${supplier ?? ''}`, 'Bill', { cls: 'st-bill-form', save: 'Record the bill', saveCls: 'st-bill-add', books: 'date', run: async (v, now) => {
    need(v.supplier, 'supplier', 'Type who sent the bill.');
    const a = paidAmount(v), s = now.live('supplier').find((x) => x.name.toLowerCase() === v.supplier.toLowerCase());
    await S.store.create('payable', { kind: 'bill', supplier: s?.name ?? v.supplier, supplierId: s?.id ?? null, ref: v.ref, owed: toJSON(a), category: v.category, due: v.due, date: onDay(v) });
    return `Bill of ${php(a)} from ${v.supplier}: recorded.`;
  } }, h('div', { class: 'group' }, field('From', suggest('supplier', D.live('supplier').map((s) => s.name), { placeholder: 'Required', value: D.get(supplier)?.name ?? '' })), field('Amount (₱)', number('amount')), field('What for', select('category', EXPENSES, 'other')), field('Invoice or reference', input('ref')), field('Date of the bill', date('date', D.day)), field('Pay by', date('due'))),
  note('For something that is no material: a repair, dyeing, electricity. Materials you bought on account make their bill by themselves, when you record the purchase.')),
  'bill-pay'(S, D, p) {
    const open = billsOf(D).filter((b) => b.status !== 'paid' && (!p.supplier || D.supplierOf(b)?.id === p.supplier)), b = open.find((x) => x.id === p.id);
    if (!b) return p.id ? null : choose(S, p, 'Pay a bill', open.map((x) => ({ id: x.id, title: x.supplier || 'Vendor', sub: [x.ref, x.due ? `due ${shortDay(x.due, D.day)}` : ''].filter(Boolean).join(' · '), value: php(x.balance) })), { what: 'bills', none: 'No unpaid bills.' });
    return formPage(S, `bill-pay:${b.id}`, 'Pay this bill', { sub: [b.supplier, b.ref].filter(Boolean).join(' · '), cls: 'st-billpay-form', save: 'Record the payment', saveCls: 'st-billpay-add', books: 'date', run: async (v, now) => {
      const x = billOf(now, b.id), a = paidAmount(v);
      need(!more(a, x.balance), 'amount', `That is more than the ${php(x.balance)} left.`);
      await S.store.create('payable', { kind: 'pay', bill: b.id, amount: toJSON(a), method: v.method, date: onDay(v) });
      return `${php(a)} paid to ${b.supplier}.`;
    } }, h('div', { class: 'group' }, field('Amount (₱)', number('amount', fixed(b.balance, 2))), field('Paid by', select('method', [...D.methods(), OWN], 'cash')), field('Day', date('date', D.day))), note(`${php(b.balance)} is left.`));
  },
  'bill-paid'(S, D, { id }) {
    const p = D.get(id), b = p && D.get(p.bill);
    if (!b) return null;
    return page(php(fromJSON(p.amount)), `Paid to ${b.supplier || 'a vendor'}`, section('', [line('Day', shortDay(p.date, D.day)), line('Paid by', p.method === 'owner' ? OWN[1] : methodName(D.allMethods(), p.method)), ...facts([voidLine(p, D)]), b.archived ? null : to(S, { title: 'The bill', value: b.ref || shortDay(b.date, D.day) }, 'bill', { id: b.id })]), onStatement(S, D, p),
      ...voidAndDelete(S, p));
  },
};
