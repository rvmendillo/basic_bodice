// Everything out of the Studio (story 11.2; G3, G5; spec studio-data): each table as a CSV file, all of them in one .zip, and
// every record as JSON. The atelier's data is the owner's own. These files are not encrypted, and the app says so.
import { fixed, fromJSON, mul } from './money.js';
import { figures } from './quote.js';
import { csv, journalCsv, payables } from './reports.js';
import { USABILITY } from './inventory.js';
import { view, statusOf } from './versions.js';
import { MEASURES, inOrder, measureName } from './measures.js';
import { methodName } from './settings.js';
import { actionName, fieldName, kindName, reasonOf, titleOf, valueText } from './words.js';
import * as L from './ledger.js';

const money = (s) => (s == null || s === '' ? '' : fixed(typeof s === 'string' ? fromJSON(s) : s, 2)), number = (s, places = 4) => (s == null || s === '' ? '' : fixed(typeof s === 'string' ? fromJSON(s) : s, places).replace(/\.?0+$/, ''));
const yes = (x) => (x ? 'yes' : ''), state = (r) => (r.archived ? (r.voided ? `${r.type === 'order' ? 'cancelled' : 'void'} ${r.voided.at}${r.voided.why ? `: ${r.voided.why}` : ''}` : 'put away') : '');
/** Fields of a record as they are: [[heading, field]]. */
const plain = (type, cols) => (D) => [[...cols.map(([t]) => t), 'state'], ...D.all(type).map((r) => [...cols.map(([, k]) => (typeof k === 'function' ? k(r, D) : r[k] ?? '')), state(r)])];
/** The name of record `id` (a client, a material). */
const named = (id, D) => D.get(id)?.name ?? '';
const orderOf = (r, D) => D.get(D.idOf(r))?.number ?? r.order ?? '';

/** Every table: [{ id, name, money (only for roles that see it), rows(D) }], `D` as records.js reads it. The first row has the headings. */
export const TABLES = Object.freeze([
  ['clients', 'Customers', false, plain('client', [['name', 'name'], ['phone', 'phone'], ['email', 'email'], ['address', 'address'], ['preferences', 'prefs'], ['colours', 'colours'], ['dates', 'dates'], ['next fitting', 'fitting'], ['notes', 'notes'], ['since', 'created']])],
  ['measurements', 'Measurements', false, (D) => {
    const keys = inOrder(new Set([...MEASURES.map(([k]) => k), ...D.all('measurement').flatMap((m) => Object.keys(m.values))])); // the Studio's, then those of the drafting and of their own that were measured
    return [['customer', 'date', 'unit', 'order', ...keys.map(measureName), 'state'], ...D.all('measurement').map((m) => [named(m.client, D), m.date, m.unit, orderOf(m, D), ...keys.map((k) => number(m.values[k])), state(m)])];
  }],
  ['designs', 'Designs', false, plain('design', [['name', 'name'], ['category', 'category'], ['customer', (r, D) => named(r.client, D)], ['description', 'description'], ['fabrics', 'fabrics'], ['colours', 'colours'], ['silhouette', 'silhouette'], ['neckline', 'neckline'], ['sleeves', 'sleeves'], ['skirt', 'skirt'], ['embellishment', 'embellishment'], ['construction notes', 'construction'], ['production time', 'time'], ['notes', 'notes'], ['date', 'date']])],
  ['orders', 'Orders', false, plain('order', [['number', 'number'], ['customer', 'clientName'], ['garment', 'garment'], ['date', 'date'], ['stage', 'stage'], ['assigned to', 'assigned'], ['delivery date', 'due'], ['estimated completion', 'completion'], ['delivered', 'deliveredAt'], ['quotation', 'quotation'], ['references', 'refs'], ['construction notes', 'construction']])],
  ['fittings', 'Fittings', false, plain('fitting', [['order', orderOf], ['date', 'date'], ['seen', 'notes'], ['changes', 'changes'], ['next', 'next'], ['time', 'nextTime']])],
  ['checks', 'Quality checks', false, plain('qc', [['order', orderOf], ['date', 'date'], ['passed', (r) => yes(r.passed)], ['checked', (r) => Object.entries(r.items).filter(([, on]) => on).map(([k]) => k).join(' ')], ['notes', 'notes']])],
  ['materials', 'Materials', false, (D) => [['name', 'category', 'colour', 'description', 'vendor', 'bought per', 'unit', 'used in', 'width (in)', 'piece length (in)', 'reorder at', 'notes', 'state'], ...D.all('material').map((m) => [m.name, m.category, m.colour, m.description, m.supplier, m.unitQty, m.unit, m.useUnit, m.width, m.size, m.reorder, m.notes, state(m)])]],
  ['suppliers', 'Vendors', false, plain('supplier', [['name', 'name'], ['contact', 'contact'], ['address', 'address'], ['supplies', 'supplies'], ['rating', 'rating'], ['notes', 'notes']])],
  ['stock', 'Stock moves', true, (D) => [['date', 'what', 'material', 'quantity', 'batch', 'price', 'total', 'vendor', 'paid by', 'order', 'reason', 'note', 'state'], ...D.all('stock').map((e) => [e.at, e.kind, named(e.material, D), number(e.qty), e.batch, money(e.price), money(e.total), e.supplier, e.kind === 'purchase' ? methodName(D.allMethods(), e.method || 'cash') : '', orderOf(e, D), e.reason, e.note, state(e)])]],
  ['batches', 'Batches in stock', true, (D) => [['material', 'bought on', 'batch', 'lot', 'place', 'use', 'bought', 'left', 'price', 'value'], ...[...D.state().batches.values()].map((b) => [named(b.material, D), b.at, b.id, b.lot, b.location, USABILITY.find(([k]) => k === b.status)?.[1], number(b.bought), number(b.left), money(b.price), money(mul(b.left, b.price))])]],
  ['rates', 'Labor rates', true, (D) => [['activity', 'rate an hour', 'state'], ...D.rates().filter((r) => !r.gone).map((r) => [r.name, money(r.rate), r.archived ? 'put away' : ''])]],
  ['labor', 'Hours logged', true, (D) => [['date', 'order', 'activity', 'hours', 'rate', 'state'], ...D.all('costing').filter((c) => c.kind === 'labor').map((l) => [l.date, orderOf(l, D), D.rates().find((r) => r.id === l.activity)?.name ?? l.activity, number(l.hours), money(l.rate), state(l)])]],
  ['costings', 'Costings kept', true, (D) => [['date', 'name', 'customer', 'materials', 'labor', 'other', 'state'], ...D.all('costing').filter((c) => c.kind === 'sheet').map((c) => [c.date, c.name, named(c.client, D), money(c.material), money(c.laborCost), money(c.other), state(c)])]],
  ['quotations', 'Estimates', true, (D) => [['number', 'date', 'customer', 'garment', 'total', 'status', 'valid until', 'estimated completion', 'fittings', 'sent', 'approved', 'declined'], ...D.live('quotation').flatMap((q) => D.versions(q).map((v) => { const f = figures(view(q, v)); return [v.number, v.date, view(q, v).client.name, v.garment?.name, money(f.total), statusOf(q, v, D.day), f.validUntil, v.completion, v.fittings, v.sentAt, v.approvedAt, v.declinedAt]; }))]],
  ['receivables', 'Invoices', true, (D) => [['order', 'customer', 'total', 'paid', 'balance', 'due', 'status'], ...D.orders().filter((o) => D.owed().has(o.id)).map((o) => { const r = D.owed().get(o.id); return [o.number, o.clientName, money(r.total), money(r.paid), money(r.balance), r.due, r.status]; })]],
  ['payments', 'Payments', true, plain('payment', [['date', 'date'], ['order', orderOf], ['customer', (p, D) => D.get(D.idOf(p))?.clientName ?? ''], ['amount', (p) => money(p.amount)], ['method', (p, D) => methodName(D.allMethods(), p.method)], ['reference', 'ref'], ['notes', 'notes']])],
  ['expenses', 'Expenses', true, plain('expense', [['date', 'date'], ['category', 'category'], ['amount', (e) => money(e.amount)], ['paid by', (e, D) => methodName(D.allMethods(), e.method)], ['order', orderOf], ['for', 'memo']])],
  ['bills', 'Bills', true, (D) => [['vendor', 'reference', 'date', 'owed', 'paid', 'balance', 'due', 'status'], ...billsOf(D).map((b) => [b.supplier, b.ref, b.date, money(b.owed), money(b.paid), money(b.balance), b.due, b.status])]],
  ['journal', 'Journal', true, (D) => D.journal()],
  ['campaigns', 'Campaigns', false, plain('campaign', [['name', 'name'], ['channel', 'channel'], ['plan', 'notes'], ['start', 'start']])],
  ['posts', 'Posts', false, plain('post', [['date', 'date'], ['channel', 'channel'], ['text', 'text'], ['campaign', (p, D) => D.get(p.campaign)?.name ?? ''], ['status', 'status']])],
  ['inquiries', 'Inquiries', false, plain('inquiry', [['date', 'date'], ['name', 'name'], ['contact', 'contact'], ['asked', 'message'], ['campaign', (i, D) => D.get(i.campaign)?.name ?? ''], ['status', 'status']])],
].map(([id, name, fin, rows]) => Object.freeze({ id, name, money: fin, rows })));

/** The suppliers' bills with what was paid and what is left, the oldest first. */
export function billsOf(D) {
  const rows = D.live('payable'), bills = rows.filter((r) => r.kind === 'bill');
  const owed = payables(bills.map((b) => ({ ...b, owed: fromJSON(b.owed) })), rows.filter((r) => r.kind === 'pay').map((p) => ({ ...p, amount: fromJSON(p.amount) })), D.day);
  return owed.map((x, i) => ({ ...bills[i], ...x }));
}
/** One table as CSV text. */
export const tableCsv = (t, D) => (t.id === 'journal' ? journalCsv(t.rows(D), L.CHART) : csv(t.rows(D)));
/** Whether a table has anything but its headings. */
export const filled = (t, D) => t.rows(D).length > (t.id === 'journal' ? 0 : 1);

/** The audit log as a table (`log`: store.js history()): a line for each thing that was done, in words. */
export const logTable = (log) => Object.freeze({ id: 'audit', name: 'Audit log', money: true, rows: (D) => {
  const nameOf = (id) => { const r = D.kept(id); return r ? titleOf(r.type, r) || kindName(r.type, r.kind) : null; }, one = (x) => [x.at, x.name ?? x.user ?? '', x.role ?? '', x.where ?? x.device, actionName(x.action), x.type ? kindName(x.type, x.kind).toLowerCase() : '', x.title ?? nameOf(x.id) ?? '',
    (x.changes ?? []).map(([k, was, now]) => `${fieldName(k)}: ${was === null ? '' : `${valueText(x.type, k, was, { nameOf })} → `}${valueText(x.type, k, now, { nameOf })}`).join('; '), reasonOf(x)];
  return [['time', 'person', 'role', 'device', 'done', 'what', 'name', 'before and after', 'why'], ...log.flatMap((x) => (x.action === 'before' ? x.old.map(([at, user, action, type, id]) => ({ at, user, device: x.device, action, type, id })) : [x])).map(one)];
} });

/** Everything as one JSON text: every record the person may see, photos and documents too, and the log. What was deleted is only in the log. */
export async function everything(st, types, now = new Date().toISOString()) {
  return JSON.stringify({ kind: 'tdr-studio-export', made: now, records: await st.lists(types, { archived: true }), history: await st.history() }, null, 1);
}

// ---------- a .zip of the tables (stored, not compressed: they are small) ----------
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (u) => { let c = 0xffffffff; for (const b of u) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** Files as a .zip: [{ name, text }] → bytes. `at`: their date. */
export function zip(files, at = new Date()) {
  const enc = new TextEncoder(), parts = [], dir = [], time = (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1), date = ((at.getFullYear() - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate();
  let offset = 0;
  const bytes = (...fields) => { const u = new Uint8Array(fields.reduce((n, [size]) => n + size, 0)), v = new DataView(u.buffer); let i = 0; for (const [size, x] of fields) { if (size === 2) v.setUint16(i, x, true); else v.setUint32(i, x, true); i += size; } return u; };
  for (const f of files) {
    const name = enc.encode(f.name), data = enc.encode(f.text), common = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, date], [4, crc32(data)], [4, data.length], [4, data.length], [2, name.length], [2, 0]]; // 0x800: names in UTF-8
    const head = bytes([4, 0x04034b50], ...common);
    parts.push(head, name, data);
    dir.push(bytes([4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]), name);
    offset += head.length + name.length + data.length;
  }
  const size = dir.reduce((n, u) => n + u.length, 0), all = [...parts, ...dir, bytes([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, offset], [2, 0])];
  const out = new Uint8Array(all.reduce((n, u) => n + u.length, 0));
  let i = 0;
  for (const u of all) { out.set(u, i); i += u.length; }
  return out;
}
