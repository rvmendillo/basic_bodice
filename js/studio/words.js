// The Studio's records in words, for the audit log (story 11.4; spec studio-audit-log): what kind of record it is, what it
// is called, what was done, and its fields with their values as the screens show them. Pure: nothing here reads the store.
import { fromJSON, php, short } from './money.js';
import { categoryName } from './settings.js';
import { measureName } from './measures.js';

/** The kinds of record, by type; where one type has several, by its `kind`. */
const KINDS = Object.freeze({
  client: 'Client', measurement: 'Measurements', design: 'Design', supplier: 'Supplier', material: 'Material', order: 'Order', stage: 'Production stage', config: 'Production stages', fitting: 'Fitting', qc: 'Quality check',
  file: 'Photo', document: 'Receipt', campaign: 'Campaign', inquiry: 'Inquiry', post: 'Post', batch: 'Batch', rate: 'Labor activity', quotation: 'Quotation', version: 'Quotation version', payment: 'Payment', expense: 'Expense', journal: 'Journal entry',
  stock: { purchase: 'Purchase', withdrawal: 'Material used', remnant: 'Material put back', wastage: 'Material wasted', adjustment: 'Stock count' }, costing: { sheet: 'Costing', labor: 'Hours', order: 'Price of an order' },
  payable: { bill: 'Supplier bill', pay: 'Payment to a supplier' }, setting: { pricing: 'Pricing settings', method: 'Payment method', material: 'Price of a material' },
});
/** A record's own `kind`, where its type has several. */
export const kindOf = (type, f) => (typeof KINDS[type] === 'object' && Object.hasOwn(KINDS[type], f.kind) ? f.kind : undefined);
export const kindName = (type, kind) => { const k = KINDS[type]; return typeof k === 'object' ? k[kind] ?? { stock: 'Stock move', costing: 'Costing', payable: 'Supplier bill', setting: 'Setting' }[type] : k ?? 'Record'; };
/** A record pointed at, in a sentence: "this payment", "these hours". */
const POINTED = Object.freeze({ measurement: 'these measurements', rate: 'this activity', version: 'this version', journal: 'this entry', stock: { withdrawal: 'this use of material', remnant: 'this return to stock', wastage: 'this waste', adjustment: 'this count' }, costing: { labor: 'these hours' }, payable: { bill: 'this bill', pay: 'this payment' }, setting: { method: 'this way to pay' } });
export const thisOne = ({ type, kind }) => { const p = POINTED[type]; return (typeof p === 'object' ? p[kind] : p) ?? `this ${kindName(type, kind).toLowerCase()}`; };
/** The kinds one can choose between in the log: [[id, name, the types]]. */
export const GROUPS = Object.freeze([['clients', 'Clients and measurements', ['client', 'measurement']], ['designs', 'Designs and photos', ['design', 'file']], ['orders', 'Orders, fittings, checks', ['order', 'fitting', 'qc', 'config', 'stage']],
  ['quotations', 'Quotations', ['quotation', 'version']], ['payments', 'Payments received', ['payment']], ['expenses', 'Expenses and bills', ['expense', 'payable']], ['stock', 'Materials and stock', ['material', 'stock', 'batch', 'supplier', 'document']],
  ['costings', 'Costings, prices, hours', ['costing', 'rate', 'setting']], ['journal', 'Journal entries', ['journal']], ['growth', 'Posts, inquiries, campaigns', ['post', 'inquiry', 'campaign']], ['studio', 'Documents, devices, backups', []]].map(Object.freeze));

/** What was done: [in a list, in a sentence]. */
const ACTIONS = Object.freeze({
  create: 'Added', update: 'Changed', archive: 'Put away', restore: 'Brought back', void: 'Voided', unvoid: 'No longer void', delete: 'Deleted', bringback: 'Brought back after deleting', before: 'Done before 1.56.0', unreadable: 'Cannot be read any more',
  pdf: 'Made the PDF of', share: 'Shared', print: 'Printed', mail: 'Wrote an e-mail with', message: 'Wrote to the client of', export: 'Exported', backup: 'Saved a backup', restored: 'Restored a backup', role: 'Gave a role to', admit: 'Let in', takeout: 'Took out', open: 'Opened the Studio', mended: 'Put the log on GitHub right',
});
export const ACTION_NAMES = Object.freeze(Object.entries(ACTIONS).filter(([k]) => !['unreadable', 'before'].includes(k)));
export const actionName = (a) => ACTIONS[a] ?? a;

const peso = (v) => { try { return php(fromJSON(v)); } catch { return ''; } };
/** What a record is called, by its type. */
const TITLES = {
  measurement: (f) => [f.date], order: (f) => [f.garment, f.clientName], quotation: (f) => [f.number, f.clientName], version: (f) => [f.number, f.clientName], config: () => [], file: () => [], document: () => [], batch: (f) => [f.lot, f.location],
  payment: (f) => [peso(f.amount), f.order && `order ${f.order}`], expense: (f) => [peso(f.amount), categoryName(f.category), f.memo], payable: (f) => [peso(f.owed ?? f.amount), f.supplier, f.ref], journal: (f) => [f.memo], material: (f) => [f.name, f.colour],
  stock: (f) => [f.total && peso(f.total), f.supplier, f.at], costing: (f) => (f.kind === 'sheet' ? [f.name] : [f.order && `order ${f.order}`, f.date]), fitting: (f) => [f.date, f.order && `order ${f.order}`], qc: (f) => [f.date, f.order && `order ${f.order}`], post: (f) => [f.text],
};
/** A record's name as it is now: "Ivory column gown, Mara", "₱5,000.00, order 2026-004". */
export const titleOf = (type, f) => (TITLES[type] ?? ((x) => [x.name]))(f).filter(Boolean).join(', ').slice(0, 140);

const FIELDS = Object.freeze({
  clientName: 'Client', colours: 'Colours', colour: 'Colour', prefs: 'Preferences', dates: 'Important dates', created: 'Since', supplierId: 'Supplier', orderId: 'Order', quotationId: 'Quotation', ref: 'Reference', memo: 'For', method: 'Paid by', due: 'Due', completion: 'Estimated completion', deliveredAt: 'Delivered on',
  at: 'Day', qty: 'Quantity', unit: 'Unit', useUnit: 'Used in', width: 'Width (in)', length: 'Piece length (in)', reorder: 'Reorder at', lot: 'Lot', location: 'Place', laborCost: 'Labor', other: 'Other costs', owed: 'Owed', list: 'Stages', thumb: 'Small picture', next: 'Next fitting', fitting: 'Next fitting', nextTime: 'Time', assigned: 'Made by', refs: 'References',
  sentAt: 'Sent on', approvedAt: 'Approved on', declinedAt: 'Declined on', validDays: 'Valid for (days)', shares: 'Payment parts (%)', fittings: 'Fittings', price: 'Price', schedule: 'Payment schedule', inputs: 'What it was worked out from', aka: 'Also called', replaces: 'In place of',
});
/** A field's name: "Estimated completion", "Bust" (values.bust), "Silhouette" (garment.silhouette). */
export function fieldName(key) {
  const [head, ...rest] = key.split('.'), part = rest.join('.');
  if (head === 'values') return measureName(part);
  if (/^p:/.test(head)) return 'Photo';
  const name = part || head, known = Object.hasOwn(FIELDS, name) ? FIELDS[name] : name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return known[0].toUpperCase() + known.slice(1);
}
const PESOS = new Set(['amount', 'price', 'total', 'owed', 'laborCost', 'other', 'cost', 'debit', 'credit']), UUID = /^(file-)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/**
 * A field's value as one reads it. `nameOf(id)`: what the record with that id is called, or null; `dayOf(iso)`: a day as the
 * screens write it.
 */
export function valueText(type, key, v, { nameOf = () => null, dayOf = (d) => d } = {}) {
  const field = key.split('.').at(-1), pesos = PESOS.has(field) || (type === 'costing' && field === 'material') || (['rate', 'costing'].includes(type) && field === 'rate');
  const one = (x) => {
    if (x === null || x === undefined || x === '') return '—';
    if (typeof x === 'boolean') return x ? 'yes' : 'no';
    if (typeof x === 'number') return String(x);
    if (typeof x === 'string') {
      if (pesos && /^-?\d+(\/\d+)?$/.test(x)) return php(fromJSON(x));
      if (/^-?\d+\/\d+$/.test(x)) return short(fromJSON(x), 4);
      if (/^\d{4}-\d{2}-\d{2}(T|$)/.test(x)) return dayOf(x);
      return nameOf(x) ?? (UUID.test(x) ? 'another record' : x);
    }
    if (Array.isArray(x)) return x.every((y) => y === null || typeof y !== 'object') ? x.map(one).join(', ') || '—' : `${x.length} ${x.length === 1 ? 'line' : 'lines'}: ${x.map((y) => Object.values(y).filter((z) => z !== null && typeof z !== 'object').map(one).join(' ')).join('; ')}`;
    return Object.entries(x).map(([k, y]) => `${fieldName(k)}: ${one(y)}`).join(', ');
  };
  return one(v);
}
