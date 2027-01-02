// Atelier (story 11.7; spec studio-screens): the work itself, for the owner and accounting: orders, designs, costings, materials and
// growth, each as a list one can filter and sort. Who makes the garments has the orders as a tab of its own (orders-ui.js).
import { can } from './roles.js';
import { orderRow, LAST } from './orders-ui.js';
import { designs } from './designs-ui.js';
import { costings } from './costing-ui.js';
import { materials } from './stock-ui.js';
import { growth } from './growth-ui.js';
import { table, byPeriod, byWho, byState, filtered } from './table.js';
import { page, segments, shortDay } from './kit.js';

const STATES = [['now', 'Being made'], ['late', 'Late'], ['done', 'Delivered'], ['void', 'Cancelled']], late = (o, day) => !o.archived && o.stage !== LAST && !!o.due && o.due < day;
const inState = (D) => (o, v) => (v === 'void' ? o.archived : !o.archived && (v === 'done' ? o.stage === LAST : v === 'late' ? late(o, D.day) : o.stage !== LAST));
const SOONEST = ['due', false];
function orders(S, D, id = 'orders') {
  const rows = D.allOrders(), by = (o) => (o.assigned ?? []).join(', ');
  return table(S, id, { rows, what: 'orders', none: 'No orders yet: an approved estimate becomes an order.', sort: SOONEST, start: { state: 'now' }, cls: 'st-order-list', open: (o) => ['order', { id: o.id }], row: (o) => orderRow(S, D, o), gone: (o) => o.archived,
    acts: (o) => (o.archived ? [] : [['Open', 'order', { id: o.id }], ['Record a fitting', 'fitting-new', { id: o.id }], ['Log hours', 'hours-new', { id: o.id }], ['Use a material', 'use', { order: o.id }], ['Invoice', 'order-pay', { id: o.id }], ['Write to the customer', 'order-write', { id: o.id }]]),
    filters: [byState(STATES, inState(D)), byState(D.stages().map((s) => [s, s]), (o, v) => o.stage === v, 'Stage', 'All stages', 'stage'), byPeriod(D, (o) => o.due || '', 'Delivery'), byWho(rows, (o) => o.client && [o.client, o.clientName], 'Customer', 'All customers')],
    cols: [{ id: 'number', name: 'No.', text: (o) => o.number, short: true }, { id: 'what', name: 'Garment', text: (o) => o.garment }, { id: 'who', name: 'Customer', text: (o) => o.clientName }, { id: 'stage', name: 'Stage', text: (o) => (o.archived ? 'Cancelled' : o.stage) },
      { id: 'due', name: 'Delivery', text: (o) => shortDay(o.stage === LAST ? o.deliveredAt : o.due, D.day), by: (o) => (o.stage === LAST ? o.deliveredAt : o.due) ?? '', tone: (o) => (late(o, D.day) ? 'st-late' : ''), day: true }, { id: 'by', name: 'Made by', text: by }] });
}
/** The orders on a page of their own; from the Dashboard those at one stage (`id`). */
export const atelierPages = { 'order-list'(S, D, { id = '' }) { const k = id ? `orders:${id}` : 'orders'; if (id && !S.shown.lists[k]) filtered(S, k, { state: 'now', stage: id }, SOONEST); return page('Orders', id, ...orders(S, D, k)); } };
export const atelier = (S, D) => segments(S, 'atelier', 'Part of the atelier', [['orders', 'Orders', () => orders(S, D)], ...(can(S.role, 'designs') ? [['designs', 'Designs', () => designs(S, D)]] : []), ['costing', 'Costing', () => costings(S, D)], ['materials', 'Materials', () => materials(S, D)], ['growth', 'Growth', () => growth(S, D)]]);
