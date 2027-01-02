// Finding one's way in the Studio (story 11.2; spec studio-screens): who may open each page, the places under the words people
// use, records found by any word known of them, and what can be added to what is open. Made-up people only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore, memoryBackend, newScopeKey } from '../js/studio/store.js';
import { ROLES, can } from '../js/studio/roles.js';
import { readAll } from '../js/studio/records.js';
import { R } from '../js/studio/money.js';
import * as F from '../js/studio/find.js';
import * as V from '../js/studio/versions.js';

const day = '2027-02-20';
async function business() {
  const st = openStore({ backend: memoryBackend(), keys: { studio: await newScopeKey(), finance: await newScopeKey() } }), id = {};
  const make = async (k, type, fields) => { id[k] = (await st.create(type, fields)).id; };
  await make('mara', 'client', { name: 'Mara Halimbawa', phone: '0900 000 0001', email: 'mara@example.com', prefs: 'Clean lines', notes: 'Left shoulder lower' });
  await make('ligaya', 'client', { name: 'Ligaya Demo' }); await make('gone', 'client', { name: 'Former Mara' }); await st.archive(id.gone);
  await make('tela', 'supplier', { name: 'Tela House', aka: ['Tela Haus'], supplies: 'Satin', contact: '0900 111 0001' });
  await make('satin', 'material', { name: 'Duchess satin', category: 'Duchess satin', colour: 'Ivory', unit: 'yd', unitQty: '1', supplier: 'Tela House' });
  await make('column', 'design', { name: 'Ivory column gown', category: 'Bridal', client: id.mara, fabrics: 'Duchess satin' }); await make('barong', 'design', { name: 'Modern barong', category: 'Menswear' });
  const q = await V.createQuote(st, [], { client: await st.get(id.mara), garment: 'Ivory column gown', price: R(27171), method: 'x2.5', inputs: {}, date: '2027-01-05' }), v = V.versionsOf(q, [])[0];
  id.quote = q.id; await V.mark(st, q, v, 'sent', '2027-01-06'); id.order = (await V.makeOrder(st, q, v, { date: '2027-01-08', stage: 'Fitting' })).id;
  await st.update(id.order, { assigned: ['Made-up Seamstress'] });
  await make('free', 'quotation', { client: null, clientName: 'Someone', number: 'TDR-2027-009', status: 'draft', versions: [{ rev: 0, number: 'TDR-2027-009', price: '100', status: 'draft', date: '2027-01-07' }] });
  await make('sheet', 'costing', { kind: 'sheet', name: 'Bolero idea', client: id.ligaya, notes: 'Ask about the lace' }); await make('hours', 'costing', { kind: 'labor', activity: 'construction', hours: '1', rate: '250', orderId: id.order, date: day });
  await make('ana', 'inquiry', { name: 'Ana Tanong', contact: 'ana@example.com', message: 'Bridesmaids, five dresses', date: day }); await make('fair', 'campaign', { name: 'Bridal fair', channel: 'In person' });
  await make('bill', 'payable', { kind: 'bill', supplier: 'Dye Works', owed: '800', date: day }); await make('nameless', 'payable', { kind: 'bill', owed: '1', date: day });
  return { st, id, D: await readAll(st, { day }) };
}
const { id, D } = await business();
/** What is found, as "page: title". */
const got = (role, text) => { const { places, kinds } = F.find(D, role, text); return [...kinds.flatMap((k) => k.found.map((x) => `${k.page}: ${x.title}`)), ...places.map((p) => `> ${p.title}`)]; };

test('every page has a screen, every screen a rule for who may open it, and every place, form and record found leads to one', async () => {
  globalThis.document = { addEventListener() {} }; globalThis.window = { addEventListener() {} }; globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
  try {
    const names = ['today', 'clients', 'designs', 'costing', 'stock', 'orders', 'sales', 'quotes', 'statement', 'expenses', 'money', 'recurring', 'reports', 'books', 'reconcile', 'closing', 'growth', 'settings', 'devices', 'org', 'find', 'delete', 'audit'], pages = [];
    for (const n of names) { const m = await import(`../js/studio/${n}-ui.js`); pages.push(...Object.keys(m[Object.keys(m).find((k) => k.endsWith('Pages'))])); }
    assert.equal(new Set(pages).size, pages.length, 'no two screens under one name');
    assert.deepEqual([...F.PAGE_NAMES].sort(), pages.sort());
    for (const [, all] of [...F.placesFor('owner'), ...F.addsFor('owner')]) for (const p of all) assert.ok(pages.includes(p.page), p.page);
  } finally { delete globalThis.document; delete globalThis.window; delete globalThis.matchMedia; }
});
test('each role opens its own pages only: no money, prices or settings of the owner for the others', () => {
  for (const role of Object.keys(ROLES)) {
    const open = F.PAGE_NAMES.filter((p) => F.mayOpen(role, p)), has = (p) => open.includes(p);
    assert.equal(has('payments'), can(role, 'money'), role); assert.equal(has('quote'), can(role, 'costing'), role); assert.equal(has('order-pay'), can(role, 'costing'), role); assert.equal(has('material'), can(role, 'costing'), role);
    assert.equal(has('client'), can(role, 'clients'), role); assert.equal(has('backup'), role === 'owner', role); assert.ok(has('find') && has('add') && has('settings') && has('order'), role);
    for (const [, all] of [...F.placesFor(role), ...F.addsFor(role)]) assert.ok(all.length && all.every((p) => has(p.page)), role);
  }
  assert.equal(F.mayOpen('owner', 'no-such-page'), false);
  assert.deepEqual(F.placesFor('seamstress').map(([part, all]) => [part, all.map((p) => p.title)]), [['Orders', ['Orders', 'Fittings and deliveries']], ['Settings', ['Settings', 'Organizations']]]);
  assert.deepEqual(F.addsFor('seamstress').map(([part, all]) => [part, all.map((a) => a.page)]), [['Orders', ['fitting-new', 'order-qc']]]);
});
test('a record is found by any word known of it: part of a name, a number, a phone as digits, a fabric, a note', () => {
  assert.deepEqual(got('owner', 'mara'), ['client: Mara Halimbawa', 'order: Ivory column gown', 'quote: Ivory column gown', 'design: Ivory column gown'], 'and not the archived one');
  assert.deepEqual(got('owner', '09000000001'), ['client: Mara Halimbawa']); assert.deepEqual(got('owner', 'SHOULDER left'), ['client: Mara Halimbawa'], 'words in any order');
  assert.deepEqual(got('owner', 'haus'), ['supplier: Tela House'], 'under its earlier name'); assert.deepEqual(got('owner', 'seamstress'), ['order: Ivory column gown'], 'who makes it');
  assert.deepEqual(got('owner', 'ORD-2027-001'), ['order: Ivory column gown']); assert.deepEqual(got('owner', 'TDR-2027-001'), ['quote: Ivory column gown']);
  assert.deepEqual(got('owner', 'tdr-2027-009'), ['quote: Custom garment']); assert.deepEqual(got('owner', 'about lace'), ['sheet: Bolero idea'], 'hours worked are no costing');
  assert.deepEqual(got('owner', 'bridesmaids'), ['inquiry: Ana Tanong']); assert.deepEqual(got('owner', 'zzz'), []); assert.deepEqual(got('owner', '  '), []);
  assert.deepEqual(F.find(D, 'owner', 'barong').kinds[0].found, [{ id: id.barong, title: 'Modern barong', sub: 'Menswear' }]);
  assert.deepEqual(F.find(D, 'owner', 'ligaya').kinds[0].found, [{ id: id.ligaya, title: 'Ligaya Demo', sub: '' }]);
});
test('what one looks for comes first: a name that begins so, then a word in it, then the rest; a role finds only what it may open', () => {
  assert.deepEqual(got('owner', 'satin'), ['design: Ivory column gown', 'material: Duchess satin, Ivory', 'supplier: Tela House']);
  assert.deepEqual(got('designer', 'satin'), ['design: Ivory column gown'], 'no material, no supplier');
  assert.deepEqual(got('seamstress', 'mara'), ['order: Ivory column gown'], 'the order, not the client');
  const two = { ...D, live: (t) => (t === 'client' ? [{ id: '3', name: 'Zed', notes: 'ana' }, { id: '2', name: 'Bea Ana' }, { id: '1', name: 'Ana B' }, { id: '4', name: 'Ana A' }] : []), orders: () => [] };
  assert.deepEqual(F.find(two, 'owner', 'ana').kinds[0].found.map((x) => x.id), ['4', '1', '2', '3']);
});
test('a place is found by the words people use for it, an accountant\'s and an atelier\'s', () => {
  assert.deepEqual(got('owner', 'gcash'), ['> Payments received', '> Reconcile', '> Ways people pay']); assert.deepEqual(got('owner', 'balance sheet'), ['> Balance Sheet']); for (const w of ['estimates', 'quotations']) assert.deepEqual(got('owner', w), ['> Estimates', '> Waiting for approval'], w); for (const w of ['vendors', 'suppliers']) assert.equal(got('accounting', w)[0], '> Vendors', w);
  assert.deepEqual(got('owner', 'p&l'), ['> Profit and Loss']); assert.deepEqual(got('accounting', 'aging'), ['> A/R Aging', '> A/P Aging']); assert.deepEqual(got('owner', 'rent'), ['> Expenses', '> Recurring expenses']); assert.equal(got('owner', 'github')[0], '> Save a backup'); assert.deepEqual(got('accounting', 'github'), [], 'only the owner saves the Studio\'s backup');
  assert.equal(got('owner', 'reports')[0], '> Profit and Loss'); assert.deepEqual(got('seamstress', 'gcash'), []); assert.deepEqual(got('seamstress', 'late'), ['> Fittings and deliveries']); assert.equal(F.find(D, 'owner', 'waiting').places[0].args.id, 'sent'); assert.equal(F.find(D, 'owner', 'overdue').places[0].args.id, 'late');
});
test('what was opened last: the kinds of records Find knows; gone when archived or for another role', () => {
  assert.ok(F.remembered('client', id.mara) && F.remembered('quote', id.quote)); assert.ok(!F.remembered('sheet', 'new') && !F.remembered('client', undefined) && !F.remembered('payment', 'x'));
  assert.deepEqual(F.named(D, 'owner', 'client', id.mara), { page: 'client', id: id.mara, title: 'Mara Halimbawa', sub: '0900 000 0001' }); assert.equal(F.named(D, 'owner', 'design', id.barong).sub, 'Menswear');
  assert.equal(F.named(D, 'owner', 'client', id.gone), null); assert.equal(F.named(D, 'owner', 'client', 'never'), null); assert.equal(F.named(D, 'seamstress', 'client', id.mara), null); assert.equal(F.named(D, 'owner', 'payment', 'x'), null);
});
test('Add offers first what belongs to what is open, by the nearest page that takes something', () => {
  const at = (role, ...under) => { const a = F.addsHere(D, role, under.map(([page, x]) => ({ page, id: x }))); return a && [a.title, ...a.adds.map((x) => x.page)]; };
  assert.deepEqual(at('owner', ['order', id.order]), ['Ivory column gown, Mara Halimbawa', 'payment-new', 'fitting-new', 'hours-new', 'use', 'order-qc', 'expense-new', 'measures']);
  assert.deepEqual(at('seamstress', ['order-qc', id.order]), ['Ivory column gown, Mara Halimbawa', 'fitting-new', 'order-qc'], 'an order\'s pages are about the order; a role adds what it may');
  assert.deepEqual(at('owner', ['measures', id.mara]), ['Mara Halimbawa', 'sheet', 'statement', 'measures', 'design-new']); assert.deepEqual(at('designer', ['client', id.mara]), ['Mara Halimbawa', 'measures', 'design-new']); assert.deepEqual(at('accounting', ['statement', id.mara]), ['Mara Halimbawa', 'sheet', 'statement', 'measures'], 'accounting has no designs');
  assert.deepEqual(at('owner', ['design', id.barong], ['client', id.mara]), ['Modern barong', 'sheet']); assert.deepEqual(at('designer', ['design', id.barong], ['client', id.mara]), ['Mara Halimbawa', 'measures', 'design-new'], 'the next one, when the nearest takes nothing');
  assert.deepEqual(at('owner', ['material', id.satin]), ['Duchess satin', 'buy', 'use', 'count', 'waste']); assert.deepEqual(at('owner', ['campaign', id.fair]), ['Bridal fair', 'inquiry-new', 'post-new']);
  assert.deepEqual(at('owner', ['bill', id.bill]), ['Bill from Dye Works', 'bill-pay']); assert.deepEqual(at('accounting', ['supplier', id.tela]), ['Tela House', 'bill-new']); assert.deepEqual(at('owner', ['bill', id.nameless])[0], 'This');
  assert.equal(at('owner', ['client', id.gone]), null); assert.equal(at('owner', ['order-list', undefined], ['settings', undefined]), null); assert.equal(at('owner'), null);
  assert.equal(F.addsHere(D, 'owner', [{ page: 'order', id: id.order }]).adds.at(-1).args.id, id.mara, 'measurements are the client\'s');
});
