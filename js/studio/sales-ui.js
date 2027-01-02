// Sales (story 11.7; spec studio-screens), as QuickBooks Online has it: invoices (every order with its price), estimates (the
// quotations), customers (the clients) and the payments received, each a list that is filtered, sorted and added up. An invoice is
// what the app calls an order with a price: a client gets a quotation and a statement of account, never a paper that says invoice.
import { php, fromJSON, cmp, sum, ZERO } from './money.js';
import { figures } from './quote.js';
import { view } from './versions.js';
import { methodName } from './settings.js';
import { quotesOf, garmentOf, totalOfQuote } from './quotes-ui.js';
import { paymentRow } from './money-ui.js';
import { table, byPeriod, byWho, byState, filtered } from './table.js';
import { LOCAL } from './org-ui.js';
import { myName, several, shownAs, SHOW } from './whose.js';
import { h, card, to, adds, page, section, segments, archived, plural, plusDays, shortDay } from './kit.js';

const open = (x) => cmp(x.balance, ZERO) > 0, days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5), worth = (xs, k = 'balance') => php(sum(xs.map((x) => x[k])));
/** Every order with a price as an invoice, the cancelled ones too: [{ o, state: 'void' | 'paid' | 'late' | 'partial' | 'open', total, paid, balance, due }]. */
export const invoicesOf = (D) => D.allOrders().filter((o) => o.price).map((o) => {
  const r = D.owed().get(o.id);
  return r ? { o, ...r, state: r.status === 'unpaid' ? 'open' : r.status } : { o, state: 'void', total: ZERO, paid: ZERO, balance: ZERO, due: '' };
});
/** How an invoice stands, in words: "Overdue 12 days". */
export function standsAt(x, day) {
  if (x.state === 'void') return 'Cancelled';
  if (x.state === 'paid') return 'Paid';
  if (x.state === 'late') return `Overdue ${plural(days(x.due, day), 'day')}`;
  return [x.state === 'partial' ? 'Partly paid' : 'Open', x.due ? `due ${shortDay(x.due, day)}` : ''].filter(Boolean).join(', ');
}
const INVOICE = [['unpaid', 'Unpaid'], ['late', 'Overdue'], ['notdue', 'Not due yet'], ['partial', 'Partly paid'], ['paid', 'Paid'], ['void', 'Cancelled']];
const inState = (x, v) => (v === 'unpaid' ? open(x) : v === 'notdue' ? open(x) && x.state !== 'late' : x.state === v);
/** An invoice's own page; a cancelled one has the order's, which says why. */
const opens = (x) => [x.state === 'void' ? 'order' : 'order-pay', { id: x.o.id }];
const invoiceActs = (x) => [...(open(x) ? [['Receive payment', 'payment-new', { order: x.o.id }]] : []), ['Open the order', 'order', { id: x.o.id }], ...(x.o.client ? [['Statement', 'statement', { id: x.o.client }], ['Customer', 'client', { id: x.o.client }]] : [])];
/** An invoice in a list; `alone`: on its customer's page. */
export const invoiceRow = (S, D, x, { alone = false } = {}) => to(S, { title: alone ? x.o.garment : x.o.clientName, sub: [alone ? '' : x.o.garment, `${x.o.number} · ${standsAt(x, D.day)}`].filter(Boolean).join('\n'), value: php(open(x) ? x.balance : x.total), tone: x.state === 'late' ? 'st-late' : '' }, ...opens(x), `st-invoice${x.state === 'void' ? ' st-gone st-void' : ''}`);
const DUE = ['due', false]; // what is overdue longest comes first
export function invoices(S, D, id = 'invoices') {
  const rows = invoicesOf(D);
  return table(S, id, { rows, what: 'invoices', none: 'No invoices yet: an approved estimate becomes an order, with its invoice.', sort: DUE, cls: 'st-invoice-list', open: opens, row: (x) => invoiceRow(S, D, x), acts: invoiceActs, gone: (x) => x.state === 'void',
    filters: [byState(INVOICE, inState), byPeriod(D, (x) => x.o.date), byWho(rows, (x) => x.o.client && [x.o.client, x.o.clientName], 'Customer', 'All customers')],
    cols: [{ id: 'number', name: 'No.', text: (x) => x.o.number, short: true }, { id: 'date', name: 'Date', text: (x) => shortDay(x.o.date, D.day), by: (x) => x.o.date, day: true }, { id: 'who', name: 'Customer', text: (x) => x.o.clientName }, { id: 'what', name: 'Garment', text: (x) => x.o.garment },
      { id: 'due', name: 'Status', text: (x) => standsAt(x, D.day), by: (x) => (open(x) ? x.due || '9998' : ''), tone: (x) => (x.state === 'late' ? 'st-late' : '') }, { id: 'total', name: 'Amount', text: (x) => php(x.total), by: (x) => x.total, money: true }, { id: 'balance', name: 'Balance', text: (x) => php(x.balance), by: (x) => x.balance, money: true }] });
}
/** What is overdue, not due yet, and was paid lately, above the invoices: a tap lists those. */
function standing(S, D) {
  const all = invoicesOf(D), late = all.filter((x) => inState(x, 'late')), rest = all.filter((x) => inState(x, 'notdue')), from = plusDays(D.day, -30), got = D.live('payment').filter((p) => p.date > from && p.date <= D.day).map((p) => ({ balance: fromJSON(p.amount) }));
  const list = (state) => () => { filtered(S, 'invoices', { state }, DUE); return S.redraw(); };
  return all.length ? h('div', { class: 'st-cards st-standing' }, card(`Overdue (${late.length})`, worth(late), list('late')), card(`Not due yet (${rest.length})`, worth(rest), list('notdue')), card('Paid in 30 days', worth(got), () => S.go('payments'))) : null;
}

// ---------- estimates ----------
const ESTIMATE = [['open', 'Open'], ['draft', 'Draft'], ['sent', 'Waiting for approval'], ['approved', 'Approved'], ['declined', 'Declined'], ['expired', 'Expired'], ['ordered', 'An order now']], STATE = Object.fromEntries(ESTIMATE), NEWEST = ['date', true];
const estimateState = (x) => (x.order && !x.order.archived ? 'ordered' : x.status);
export const estimateRow = (S, x) => to(S, { title: garmentOf(x.v), sub: [view(x.q, x.v).client.name, STATE[estimateState(x)], x.vs.length > 1 ? plural(x.vs.length, 'version') : ''].filter(Boolean).join(' · '), value: php(totalOfQuote(x.q, x.v)) }, 'quote', { id: x.q.id }, 'st-quote-row');
/** The next thing to do with an estimate, by how it stands. */
const NEXT = { draft: 'Send it', sent: 'Approved?', approved: 'Make the order' };
function estimates(S, D, id = 'estimates') {
  const rows = quotesOf(D).map((x) => ({ ...x, state: estimateState(x), who: view(x.q, x.v).client.name, total: totalOfQuote(x.q, x.v), until: figures(view(x.q, x.v)).validUntil }));
  return table(S, id, { rows, what: 'estimates', none: 'No estimates yet. Work out a price first: each price can be quoted.', sort: NEWEST, cls: 'st-quote-list', open: (x) => ['quote', { id: x.q.id }], gone: (x) => x.state === 'declined',
    before: [adds(S, 'Work out a price to quote', 'sheet', { id: 'new' }, 'st-quote-new')], row: (x) => estimateRow(S, x),
    acts: (x) => [[NEXT[x.state] ?? 'Open', 'quote', { id: x.q.id }], x.state === 'ordered' ? ['Its invoice', 'order-pay', { id: x.order.id }] : ['Change it', 'quote-edit', { id: x.q.id }], ...(x.q.client ? [['Customer', 'client', { id: x.q.client }]] : [])],
    filters: [byState(ESTIMATE, (x, v) => (v === 'open' ? ['draft', 'sent', 'expired'].includes(x.state) : x.state === v)), byPeriod(D, (x) => x.v.date), byWho(rows, (x) => x.q.client && [x.q.client, x.q.clientName], 'Customer', 'All customers')],
    cols: [{ id: 'number', name: 'No.', text: (x) => x.v.number, short: true }, { id: 'date', name: 'Date', text: (x) => shortDay(x.v.date, D.day), by: (x) => x.v.date, day: true }, { id: 'who', name: 'Customer', text: (x) => x.who }, { id: 'what', name: 'Garment', text: (x) => garmentOf(x.v) },
      { id: 'state', name: 'Status', text: (x) => STATE[x.state] }, { id: 'until', name: 'Valid until', text: (x) => shortDay(x.until, D.day), by: (x) => x.until, day: true }, { id: 'total', name: 'Amount', text: (x) => php(x.total), by: (x) => x.total, money: true }] });
}

// ---------- customers ----------
const owes = (D, o) => { const r = D.owed().get(o.id); return r && open(r) ? r : null; };
/** What customer `id` still owes, over all their invoices. */
export const owedBy = (D, id) => sum(D.orders().filter((o) => o.client === id).map((o) => owes(D, o)?.balance ?? ZERO));
/** Which of `orders` a payment is for: the one that was due first. */
export const nextToPay = (D, orders) => orders.filter((o) => owes(D, o)).sort((a, b) => (owes(D, a).due || '9').localeCompare(owes(D, b).due || '9'))[0]?.id;
function customers(S, D, id = 'customers') {
  const rows = D.live('client').map((c) => { const own = D.orders().filter((o) => o.client === c.id); return { c, own, owes: owedBy(D, c.id), last: own.reduce((d, o) => (o.date > d ? o.date : d), '') }; }), due = (x) => cmp(x.owes, ZERO) > 0, quote = (x) => ['Estimate', 'sheet', { id: 'new', client: x.c.id }];
  return [table(S, id, { rows, what: 'customers', none: 'No customers yet: add the first one, here or in the Dressmaker.', sort: ['name', false], cls: 'st-client-list', open: (x) => ['client', { id: x.c.id }],
    before: [adds(S, 'Add a customer', 'client-new')], row: (x) => to(S, { title: x.c.name, sub: [x.c.local ? LOCAL : '', x.c.phone || x.c.email, x.own.length ? plural(x.own.length, 'order') : ''].filter(Boolean).join(' · '), value: due(x) ? php(x.owes) : '' }, 'client', { id: x.c.id }, 'st-client'),
    acts: (x) => [due(x) ? ['Receive payment', 'payment-new', { order: nextToPay(D, x.own) }] : quote(x), ...(x.own.length ? [['Statement', 'statement', { id: x.c.id }]] : []), ...(due(x) ? [quote(x)] : []), ['Change the details', 'client-edit', { id: x.c.id }]],
    filters: [...(several(D.live('client'), myName(S)) ? [byState(SHOW, (x, v) => shownAs(x.c, v, myName(S)), 'Whose', 'All', 'whose')] : []), byState([['owes', 'With a balance'], ['none', 'Nothing owed']], (x, v) => due(x) === (v === 'owes'), 'Balance')],
    cols: [{ id: 'name', name: 'Customer', text: (x) => (x.c.local ? `${x.c.name} (${LOCAL.toLowerCase()})` : x.c.name), by: (x) => x.c.name }, { id: 'phone', name: 'Phone', text: (x) => x.c.phone ?? '', short: true }, { id: 'email', name: 'Email', text: (x) => x.c.email ?? '' }, { id: 'orders', name: 'Orders', text: (x) => String(x.own.length), by: (x) => x.own.length, num: true }, { id: 'last', name: 'Last order', text: (x) => shortDay(x.last, D.day), by: (x) => x.last, day: true },
      { id: 'owes', name: 'Open balance', text: (x) => php(x.owes), by: (x) => x.owes, money: true }] }), archived(S, 'old-clients', D.all('client').filter((c) => c.archived).sort((a, b) => a.name.localeCompare(b.name)), (c) => c.name, 'st-restore-client', 'client')];
}

// ---------- payments received ----------
function payments(S, D) {
  const rows = D.all('payment').map((p) => { const o = D.get(D.idOf(p)); return { p, o, who: o?.clientName ?? '', amount: p.archived ? ZERO : fromJSON(p.amount) }; });
  return table(S, 'payments', { rows, what: 'payments', none: 'No payments yet.', sort: NEWEST, cls: 'st-payment-list', before: [adds(S, 'Receive payment', 'payment-new')], open: (x) => ['payment', { id: x.p.id }], row: (x) => paymentRow(S, D, x.p), gone: (x) => x.p.archived,
    acts: (x) => (x.p.archived ? [] : [['Change', 'payment-edit', { id: x.p.id }], ...(x.o ? [['Its invoice', 'order-pay', { id: x.o.id }]] : [])]),
    filters: [byState(D.allMethods(), (x, v) => (x.p.method || 'cash') === v, 'Paid by', 'Any way'), byPeriod(D, (x) => x.p.date), byWho(rows, (x) => x.o?.client && [x.o.client, x.who], 'Customer', 'All customers')],
    cols: [{ id: 'date', name: 'Date', text: (x) => shortDay(x.p.date, D.day), by: (x) => `${x.p.date} ${x.p.created}`, day: true }, { id: 'who', name: 'Customer', text: (x) => x.who }, { id: 'what', name: 'Invoice', text: (x) => [x.o?.number ?? x.p.order, x.o?.garment].filter(Boolean).join(', ') }, { id: 'how', name: 'Paid by', text: (x) => `${methodName(D.allMethods(), x.p.method)}${x.p.archived ? ', void' : ''}` }, { id: 'ref', name: 'Reference', text: (x) => x.p.ref ?? '' },
      { id: 'amount', name: 'Amount', text: (x) => php(x.amount), by: (x) => x.amount, money: true }] });
}

/** A list as a page of its own; opened from a figure it is filtered to what that counts (`id`: a state). */
const listed = (name, states, make, key, sort) => (S, D, { id = '' }) => { const k = id ? `${key}:${id}` : key; if (id && !S.shown.lists[k]) filtered(S, k, { state: id }, sort); return page(name, states[id] ?? '', ...make(S, D, k)); };
export const salesPages = {
  invoices: listed('Invoices', Object.fromEntries(INVOICE), invoices, 'invoices', DUE), 'quote-list': listed('Estimates', STATE, estimates, 'estimates', NEWEST),
  payments: (S, D) => page('Payments received', '', ...payments(S, D)),
};
export const customerPage = (S, D) => page('Customers', '', ...customers(S, D));
export const sales = (S, D) => segments(S, 'sales', 'Invoices, estimates or customers', [
  ['invoices', 'Invoices', () => [standing(S, D), ...invoices(S, D), section('', [to(S, { title: 'Payments received', value: String(D.live('payment').length) }, 'payments'), to(S, { title: 'Statement of account', sub: 'For a customer, to send or print' }, 'statement')])]],
  ['estimates', 'Estimates', () => estimates(S, D)], ['customers', 'Customers', () => customers(S, D)]]);
