// Today (story 11.0 §1A, 11.2; spec studio-atelier), for who makes the garments: how many are being made, the work assigned to the
// person, and the fittings and deliveries of the next two weeks and the late ones. Settings is its last row. Who keeps the books has the
// Dashboard in its place (dashboard-ui.js), with the same plan.
import { can } from './roles.js';
import { orderRow } from './orders-ui.js';
import { h, page, section, card, row, to, few, empty, shortDay, clockTime, plusDays } from './kit.js';

/** How many days ahead the plan is shown. */
export const AHEAD = 14;
/** What is next: [{ day, time, what, order or client }], the soonest first: each order's next appointment and delivery, and a fitting arranged for a client alone. */
export function planOf(D) {
  return [...D.active().flatMap((o) => { const f = D.nextFitting(o.id); return [...(f ? [{ day: f.next, time: f.nextTime ?? '', what: 'Fitting', order: o }] : []), ...(o.due ? [{ day: o.due, time: '', what: 'Delivery', order: o }] : [])]; }),
    ...D.live('client').filter((c) => c.fitting >= D.day).map((c) => ({ day: c.fitting, time: '', what: 'Fitting', client: c }))]
    .sort((a, b) => a.day.localeCompare(b.day) || a.time.localeCompare(b.time));
}
/** One of these in a list. */
export function plannedRow(S, D, x) {
  const says = { title: `${x.what}: ${x.order?.clientName ?? x.client.name}`, sub: x.order?.garment ?? '', value: `${shortDay(x.day, D.day)}${x.time ? `, ${clockTime(x.time)}` : ''}`, tone: x.day < D.day ? 'st-late' : '' };
  if (x.order) return to(S, says, x.what === 'Fitting' ? 'order-fittings' : 'order', { id: x.order.id }, 'st-plan');
  return can(S.role, 'clients') ? to(S, says, 'client', { id: x.client.id }, 'st-plan') : row({ ...says, cls: 'st-plan' });
}
export function today(S, D) {
  const { role } = S, me = S.ctx.people().find((p) => p.id === S.user)?.name, cards = [card('Garments being made', D.active().length, () => S.go('order-list'))];
  if (can(role, 'clients')) cards.unshift(card('Active clients', D.live('client').length, () => S.go('client-list')));
  const plan = planOf(D), late = plan.filter((x) => x.day < D.day), soon = plan.filter((x) => x.day >= D.day && x.day <= plusDays(D.day, AHEAD)), mine = D.active().filter((o) => (o.assigned ?? []).includes(me)), planned = (x) => () => plannedRow(S, D, x);
  return [h('div', { class: 'st-cards' }, ...cards), mine.length ? few(S, 'mine', 'Assigned to you', mine.map((o) => () => orderRow(S, D, o, 'st-mine'))) : null,
    late.length ? few(S, 'late', 'Late', late.map(planned)) : null, few(S, 'plan', 'Next two weeks', soon.map(planned), { none: 'No fittings or deliveries planned.' }),
    section('', [to(S, { title: 'Settings', sub: 'Your role, and the sync' }, 'settings')])];
}
export const todayPages = {
  /** Everything that is planned: what is late, and what comes, however far ahead. */
  plan(S, D) {
    const all = planOf(D), late = all.filter((x) => x.day < D.day), soon = all.filter((x) => x.day >= D.day);
    return page('Fittings and deliveries', '', late.length ? section('Late', late.map((x) => plannedRow(S, D, x))) : null, section('Planned', soon.length ? soon.map((x) => plannedRow(S, D, x)) : [empty('No fittings or deliveries planned.')]));
  },
};
