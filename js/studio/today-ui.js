// Today (story 11.0 §1A, 11.2; spec studio-atelier): the figures of the atelier, each opening what it counts; the work assigned
// to the person; the fittings and deliveries of the next two weeks and the late ones; and, for a role that sees money, the
// late balances, the materials running low and the latest purchases. Settings is its last row.
import { php, fromJSON } from './money.js';
import { totalOf } from './books.js';
import { can } from './roles.js';
import { orderRow } from './orders-ui.js';
import { lowRows, nameOf } from './stock-ui.js';
import { lateRows } from './money-ui.js';
import { asking } from './devices-ui.js';
import { h, section, card, row, to, note, few, shortDay, clockTime, plusDays } from './kit.js';

const AHEAD = 14;
/** What is next: [{ day, time, what, order or client }], the soonest first: each order's next appointment and delivery, and a fitting arranged for a client alone. */
export function planOf(D) {
  return [...D.active().flatMap((o) => { const f = D.nextFitting(o.id); return [...(f ? [{ day: f.next, time: f.nextTime ?? '', what: 'Fitting', order: o }] : []), ...(o.due ? [{ day: o.due, time: '', what: 'Delivery', order: o }] : [])]; }),
    ...D.live('client').filter((c) => c.fitting >= D.day).map((c) => ({ day: c.fitting, time: '', what: 'Fitting', client: c }))]
    .sort((a, b) => a.day.localeCompare(b.day) || a.time.localeCompare(b.time));
}
export function today(S, D) {
  const { role } = S, fin = S.store.finance, me = S.ctx.people().find((p) => p.id === S.user)?.name;
  const opens = (tab, page, args) => (can(role, tab) ? () => S.go(page, args) : null);
  const cards = [card('Active clients', D.live('client').length, opens('clients', 'client-list')), card('Garments being made', D.active().length, opens('orders', 'order-list'))];
  const plan = planOf(D), late = plan.filter((x) => x.day < D.day), soon = plan.filter((x) => x.day >= D.day && x.day <= plusDays(D.day, AHEAD)), mine = D.active().filter((o) => (o.assigned ?? []).includes(me));
  const planned = (x) => () => {
    const says = { title: `${x.what}: ${x.order?.clientName ?? x.client.name}`, sub: x.order?.garment ?? '', value: `${shortDay(x.day, D.day)}${x.time ? `, ${clockTime(x.time)}` : ''}`, tone: x.day < D.day ? 'st-late' : '' };
    if (x.order) return to(S, says, x.what === 'Fitting' ? 'order-fittings' : 'order', { id: x.order.id }, 'st-plan');
    return can(role, 'clients') ? to(S, says, 'client', { id: x.client.id }, 'st-plan') : row({ ...says, cls: 'st-plan' });
  };
  const parts = [];
  if (fin) {
    const quotes = D.live('quotation').map((q) => D.versions(q).at(-1).status), low = lowRows(S, D), bought = D.purchases(), { problems } = D.state(), behind = lateRows(S, D);
    cards.push(card('Quotations open', quotes.filter((s) => ['draft', 'sent'].includes(s)).length, opens('orders', 'quote-list', { id: 'open' })), card('Waiting for approval', quotes.filter((s) => s === 'sent').length, opens('orders', 'quote-list', { id: 'sent' })),
      card('Materials running low', low.length, opens('costing', 'low-list')), card('Outstanding balances', php(totalOf([...D.owed().values()]).balance), opens('money', 'owed-list')));
    parts.push(problems.length ? section('Stock moves to check', problems.map(({ event: e, message }) => to(S, { title: D.get(e.material) ? nameOf(D.get(e.material)) : 'Material', sub: message, value: shortDay(e.at, D.day) }, 'move', { id: e.id }, 'st-stock-check')),
      note('Something was recorded that the stock did not have on that day. Open it: void or delete it if it is wrong, or count what is left.')) : null,
    behind.length ? few(S, 'late-balances', 'Balances that are late', behind, { cls: 'st-late-balances' }) : null, low.length ? few(S, 'low', 'Materials running low', low) : null,
    bought.length ? few(S, 'bought', 'Latest purchases', bought.slice(0, 5).map((e) => () => to(S, { title: D.get(e.material) ? nameOf(D.get(e.material)) : 'Material', sub: [shortDay(e.at, D.day), e.supplier].filter(Boolean).join(' · '), value: php(fromJSON(e.total)) }, 'batch', { id: e.batch }, 'st-bought'))) : null);
  }
  const fresh = can(role, 'costing') && !['material', 'quotation', 'order'].some((t) => D.all(t).length); // the Dressmaker's clients are here already
  return [asking(S) ? section('', [to(S, { title: 'Devices in the Studio', value: asking(S), tone: 'st-late' }, 'devices', {}, 'st-asking')]) : null, h('div', { class: 'st-cards' }, ...cards),
    fresh ? section('Start here', [can(role, 'clients') ? to(S, { title: 'Add a client', sub: 'Name, contact, measurements' }, 'client-new', {}, 'st-start') : null,
      to(S, { title: 'Add a material', sub: 'What you bought, and what it cost' }, 'material-new', {}, 'st-start'), to(S, { title: 'Work out a price', sub: 'Materials and labor, three ways to price' }, 'sheet', { id: 'new' }, 'st-start')]) : null,
    mine.length ? few(S, 'mine', 'Assigned to you', mine.map((o) => () => orderRow(S, D, o, 'st-mine'))) : null,
    late.length ? few(S, 'late', 'Late', late.map(planned)) : null, few(S, 'plan', 'Next two weeks', soon.map(planned), { none: 'No fittings or deliveries planned.' }),
    ...parts, section('', [to(S, { title: 'Settings', sub: can(role, 'costing') ? 'Prices, stages, devices, backup' : 'Your role, and the sync' }, 'settings')])];
}
