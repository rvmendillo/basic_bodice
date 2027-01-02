// A made-up atelier for the tests of the books (stories 11.2, 11.7): its records in a store of its own, which asks before it writes
// into closed books, as the app's does (js/studio/session.js). Made-up people, shops and amounts only (constitution VII).
import { openStore, memoryBackend, newScopeKey } from '../../js/studio/store.js';
import { readAll } from '../../js/studio/records.js';
import { guard } from '../../js/studio/closing.js';

export const DAY = '2027-02-20';
/** An empty one: { st, keys, who (manage: the owner is at work; why: the reason they gave), read() }. */
export async function atelier({ day = DAY } = {}) {
  const keys = { studio: await newScopeKey(), finance: await newScopeKey() }, who = { manage: true, why: '' }, read = (instead = []) => readAll(st, { day, instead });
  const st = openStore({ backend: memoryBackend(), keys, guard: (changes) => guard(changes, { read, why: () => who.why, says: (to) => to, manage: () => who.manage }) });
  return { st, keys, who, read: () => read() };
}
/**
 * One with two customers and a winter of work: Mara's two orders (the first at a new price since 20 January), Tala's (cancelled in
 * February, with 3,000 kept), what they paid, a bill of cloth half paid and one for dyeing, cloth used, the rent, and money of the owner's.
 */
export async function winter() {
  const a = await atelier(), { st } = a, id = {}, make = async (k, type, fields) => { id[k] = k; await st.create(type, { id: k, ...fields }); };
  const order = async (k, number, fields, price, changes = []) => { await make(k, 'order', { number, ...fields }); await make(`price-${k}`, 'costing', { kind: 'order', order: number, orderId: k, price, schedule: [], changes }); };
  await make('mara', 'client', { name: 'Mara Halimbawa', phone: '0900 000 0001', email: 'mara@example.com', address: '12 Sampaguita Street, Quezon City' }); await make('tala', 'client', { name: 'Tala Kathang-Isip' });
  await make('tela', 'supplier', { name: 'Tela House' }); await make('satin', 'material', { name: 'Duchess satin', colour: 'Ivory', category: 'Duchess satin', unit: 'yd', unitQty: '1' });
  await order('column', 'ORD-2026-001', { client: 'mara', clientName: 'Mara Halimbawa', garment: 'Ivory column gown', date: '2026-12-10', due: '2027-01-15', stage: 'Construction' }, '20000', [{ at: '2027-01-20', from: '18000', version: 'TDR-2026-001-r1' }]);
  await order('veil', 'ORD-2027-002', { client: 'mara', clientName: 'Mara Halimbawa', garment: 'Cathedral veil', date: '2027-01-12', due: '2027-03-01', stage: 'Fitting' }, '5000');
  await order('ball', 'ORD-2027-003', { client: 'tala', clientName: 'Tala Kathang-Isip', garment: 'Emerald ball gown', date: '2027-01-05', due: '2027-02-28', stage: 'Fitting' }, '9000');
  const paid = (k, orderId, order_, amount, method, date, more = {}) => make(k, 'payment', { orderId, order: order_, amount, method, date, ...more });
  await paid('p1', 'column', 'ORD-2026-001', '10000', 'gcash', '2026-12-11'); await paid('p2', 'column', 'ORD-2026-001', '2500', 'bank', '2027-01-18', { ref: 'BDO 77' }); await paid('p3', 'veil', 'ORD-2027-002', '1000', 'cash', '2027-01-12');
  await paid('p4', 'ball', 'ORD-2027-003', '3000', 'cash', '2027-01-06'); await paid('p5', 'veil', 'ORD-2027-002', '500', 'gcash', '2027-01-30'); await st.archive('p5', { voided: { at: '2027-02-03', why: 'It bounced' } });
  await st.archive('ball', { voided: { at: '2027-02-02', why: 'The wedding is off' } }); await make('kept', 'journal', { date: '2027-02-02', memo: 'Kept from order ORD-2027-003, cancelled', kept: 'ball', lines: [{ account: 1100, debit: '3000' }, { account: 4000, credit: '3000' }] });
  await make('put', 'journal', { date: '2026-12-01', memo: 'Money the owner put in', lines: [{ account: 1000, debit: '30000' }, { account: 3000, credit: '30000' }] });
  await make('cloth', 'stock', { kind: 'purchase', material: 'satin', batch: 'b1', qty: '10', price: '250', total: '2500', at: '2027-01-03', supplier: 'Tela House', supplierId: 'tela', method: 'account' }); await make('cloth-bill', 'payable', { kind: 'bill', stock: 'cloth', supplier: 'Tela House', supplierId: 'tela', owed: '2500', date: '2027-01-03', due: '2027-01-31' });
  await make('half', 'payable', { kind: 'pay', bill: 'cloth-bill', amount: '1000', method: 'bank', date: '2027-02-01' }); await make('dye', 'payable', { kind: 'bill', supplier: 'Dye Works', ref: 'D-77', category: 'other', owed: '800', date: '2027-01-07', due: '2027-02-25' });
  await make('use', 'stock', { kind: 'withdrawal', material: 'satin', batch: 'b1', qty: '3', at: '2027-01-10', order: 'ORD-2026-001', orderId: 'column' });
  await make('rent', 'expense', { category: 'rent', amount: '6000', method: 'bank', date: '2027-01-05', memo: 'The shop' }); await make('light', 'expense', { category: 'electricity', amount: '3701/2', method: 'gcash', date: '2027-02-08', memo: '' }); await make('wages', 'expense', { category: 'wages', amount: '1500', method: 'cash', date: '2027-01-31', memo: '' });
  return { ...a, id, D: await a.read() };
}
