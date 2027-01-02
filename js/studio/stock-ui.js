// Materials and suppliers (story 11.0 §1D–H, 11.2; spec studio-inventory): each material with what is on hand, its purchase
// batches and everything recorded, and the suppliers with what was bought from them. Moves are recorded, never edited
// (inventory.js): a wrong one is voided or deleted, when nothing recorded later needs it.
import { php, short, amount, toJSON, fromJSON, round, mul, sub, cmp, sum, ZERO } from './money.js';
import { stockOf, batchesOf, takeFrom, neededBy, refused, lowStock, USABILITY } from './inventory.js';
import { UNITS, unitOf, unitsFor, amountOf, inPurchaseUnits, purchaseUnit } from './units.js';
import { saveMaterialPricing } from './settings.js';
import { supplierComparison } from './reports.js';
import { draftFor, needLine } from './draft-ui.js';
import { table, byState } from './table.js';
import { b64, unb64 } from './store.js';
import { today, orderOptions, h, field, two, input, number, area, text, date, select, suggest, section, to, adds, page, line, facts, note, empty, button, changedIn, need, at, formPage, voidAndDelete, archived, archiveButton, choose, list, few, picture, photo, pickFiles, shortDay } from './kit.js';

/** The kinds of material (§1D–E). */
export const CATEGORIES = Object.freeze(['Chiffon', 'Organza', 'Duchess satin', 'Silk charmeuse', 'Crepe', 'Tulle', 'Mesh', 'Lace', 'Lining', 'Coutil', 'Gina fabric', 'Other fabric', 'Zipper', 'Buttons', 'Eyelets', 'Hooks', 'Boning', 'Horsehair braid', 'Elastic', 'Bias tape', 'Thread', 'Beads', 'Pearls', 'Rhinestones', 'Sequins', 'Embroidery appliqués', 'Other accessory']);
export const STOCK_KINDS = Object.freeze({ purchase: 'Bought', withdrawal: 'Used', remnant: 'Left over, back in stock', wastage: 'Wasted or damaged', adjustment: 'Counted' });
const UNIT_NAMES = Object.entries(UNITS).map(([k, u]) => [k, u.name]), single = (m) => Number(m.unitQty || 1) === 1;
/** What a price is for ("yd", "100 g"), and what stands after a number of them ("yd", "× 100 g"). */
const per = (m) => (single(m) ? m.unit : `${m.unitQty} ${m.unit}`), times = (m) => (single(m) ? m.unit : `× ${per(m)}`);
export const nameOf = (m) => `${m.name}${m.colour ? `, ${m.colour}` : ''}`;
const byName = (a, b) => a.name.localeCompare(b.name), has = (s) => cmp(s, ZERO) > 0;
const stockEvents = (D, m) => { const own = new Set(batchesOf(D.state(), m.id, { all: true }).map((b) => b.id)); return D.all('stock').filter((e) => e.material === m.id || own.has(e.batch)).sort((a, b) => b.at.localeCompare(a.at) || b.created.localeCompare(a.created)); };

// ---------- the lists ----------
export function materials(S, D) {
  const state = D.state(), rows = D.live('material').map((m) => ({ m, s: stockOf(state, m.id) })), few_ = new Set(lowStock(state, rows.map(({ m }) => m)).map((x) => x.material)), low = ({ m }) => few_.has(m.id), kinds = [...new Set(rows.map(({ m }) => m.category).filter(Boolean))].sort();
  return [table(S, 'materials', { rows, what: 'materials', none: 'No materials yet: add what you bought, and what it cost.', sort: ['name', false], cls: 'st-material-list', before: [adds(S, 'Add a material', 'material-new')], open: ({ m }) => ['material', { id: m.id }],
    row: ({ m, s }) => to(S, { title: nameOf(m), sub: [m.category, has(s.value) ? php(s.value) : ''].filter(Boolean).join(' · '), value: `${low({ m }) ? 'Low: ' : ''}${amountOf(m, s.usable)}`, tone: low({ m }) ? 'st-late' : '' }, 'material', { id: m.id }, 'st-material'),
    acts: ({ m }) => [['Buy more', 'buy', { id: m.id }], ['Use for an order', 'use', { id: m.id }], ['Count', 'count', { id: m.id }], ['Wasted or damaged', 'waste', { id: m.id }]],
    filters: [byState([['low', 'Running low'], ['none', 'None left']], (x, v) => (v === 'low' ? low(x) : !has(x.s.qty)), 'Stock'), byState(kinds.map((k) => [k, k]), ({ m }, v) => m.category === v, 'Category', 'All categories', 'kind')],
    cols: [{ id: 'name', name: 'Material', text: ({ m }) => nameOf(m) }, { id: 'kind', name: 'Category', text: ({ m }) => m.category ?? '' }, { id: 'supplier', name: 'Vendor', text: ({ m }) => m.supplier ?? '' }, { id: 'left', name: 'On hand', text: (x) => `${amountOf(x.m, x.s.usable)}${low(x) ? ', low' : ''}`, by: ({ s }) => s.usable, num: true, tone: (x) => (low(x) ? 'st-late' : '') },
      { id: 'value', name: 'At cost', text: ({ s }) => php(s.value), by: ({ s }) => s.value, money: true }] }),
  archived(S, 'old-materials', D.all('material').filter((m) => m.archived), nameOf, 'st-restore-material', 'material')];
}
/** The materials that run low, for Today: one row each. */
export const lowRows = (S, D) => lowStock(D.state(), D.live('material')).map((x) => { const m = D.get(x.material); return () => to(S, { title: nameOf(m), sub: m.supplier ?? '', value: `${amountOf(m, x.qty)} left` }, 'material', { id: m.id }, 'st-low'); });
const comparison = (D) => new Map(supplierComparison({ purchases: bought(D), materials: D.all('material'), suppliers: D.all('supplier') }).map((s) => [s.name, s]));
export const bought = (D) => D.purchases().map((e) => ({ ...e, price: fromJSON(e.price), total: fromJSON(e.total) }));
/** The materials bought from more than one supplier: [[material, [[supplier, their last price]]]]. */
export const compared = (D) => { const by = [...comparison(D).values()]; return D.live('material').sort(byName).map((m) => [m, by.map((s) => [s.name, s.prices.find((p) => p.id === m.id)]).filter(([, p]) => p)]).filter(([, ps]) => ps.length > 1); };
// ---------- buying ----------
const paidBy = (D) => [...D.methods(), ['account', 'On account: pay later'], ['owner', 'Owned already, or your own money']];
/** The fields of a purchase of `m`; `m` null: of a material that is being added, whose unit `priced` and `counted` follow. */
function PURCHASE(D, m, { priced = null, counted = null } = {}) {
  const how = select('method', paidBy(D), 'cash'), due = field('Pay the vendor by', date('due')), follow = () => { due.hidden = how.value !== 'account'; };
  how.addEventListener('change', follow); follow();
  const units = m && [...(single(m) ? [] : [['', times(m)]]), ...unitsFor({ ...m, useUnit: m.unit })];
  return [m ? field(`Price per ${per(m)} (₱)`, number('price')) : h('label', { class: 'cell' }, priced, number('price')), field('How much was bought', two(number('qty'), m ? select('qtyUnit', units, units[0][0], 'Unit bought') : counted)),
    field('Bought on', date('at', D.day)), field('Paid by', how), due, field('Batch or lot', input('lot')), field('Kept where', input('location'))];
}
const SUPPLIER = (D, value = '', label = 'Vendor') => field(label, suggest('supplier', D.live('supplier').map((s) => s.name), { value }));
/** The supplier typed: their record, made when they are new. */
async function supplierNamed(st, D, name) {
  if (!name) return {};
  const s = D.live('supplier').find((x) => [x.name, ...(x.aka ?? [])].some((n) => n.toLowerCase() === name.toLowerCase())) ?? await st.create('supplier', { name });
  return { supplier: s.name, supplierId: s.id };
}
/** Record a purchase as typed: its batch, and the supplier's bill when it was on account. */
async function buy(S, D, m, v) {
  const price = at('price', () => amount(v.price, 'The price')), typed = at('qty', () => amount(v.qty, 'The quantity')), qty = v.qtyUnit ? inPurchaseUnits(unitOf(m), typed, v.qtyUnit) : typed;
  need(has(qty), 'qty', 'Type how much was bought.'); need(v.at, 'at', 'Choose the day it was bought.'); need(v.at <= today(), 'at', 'That day is still to come.');
  need(v.method !== 'account' || v.supplier, 'supplier', 'Type the vendor the money is owed to.');
  const who = await supplierNamed(S.store, D, v.supplier), total = toJSON(round(mul(price, qty))); // what is paid or owed is whole centavos
  const e = await S.store.create('stock', { kind: 'purchase', material: m.id, batch: crypto.randomUUID(), qty: toJSON(qty), price: toJSON(price), total, at: v.at, method: v.method, lot: v.lot, location: v.location, ...who });
  if (v.method === 'account') await S.store.create('payable', { kind: 'bill', stock: e.id, ref: v.lot, owed: total, due: v.due, date: v.at, ...who });
  return `${amountOf(m, qty)} of ${m.name} bought for ${php(fromJSON(total))}.`;
}

// ---------- a material's form ----------
const FACTS = ['name', 'category', 'colour', 'description', 'width', 'reorder', 'notes'];
/** The fields of a material: { about, sold (what it is sold and used by), more }. What is sold by stays once something was bought: everything recorded is counted in it. */
function FIELDS(D, m = {}, { fixed = false, follows = () => {} } = {}) {
  const unit = select('unit', UNIT_NAMES, m.unit ?? 'yd', 'Unit it is sold in'), qty = number('unitQty', m.unitQty ?? '1'), use = select('useUnit', unitsFor({ unit: 'yd', ...m }), m.useUnit, 'Unit it is used in');
  const size = field('Length of one, if it is cut (in)', number('size', m.size ?? '')), width = field('Fabric width (in)', number('width', m.width ?? '')), after = h('span', { class: 'st-unit' });
  const show = () => { const now = { unit: unit.value, unitQty: qty.value || '1' }; size.hidden = now.unit !== 'piece'; width.hidden = UNITS[now.unit].dim !== 'length'; after.textContent = times(now); follows(now); };
  use.dataset.own = ''; show();
  unit.addEventListener('change', () => { use.replaceChildren(...unitsFor({ unit: unit.value, size: unit.value === 'piece' }).map(([k, t]) => h('option', { value: k }, t))); show(); });
  qty.addEventListener('input', show);
  return { about: [field('Name', input('name', { value: m.name ?? '', autocapitalize: 'sentences', placeholder: 'Required' })), field('Category', select('category', CATEGORIES.map((c) => [c, c]), m.category ?? 'Chiffon')), field('Colour', input('colour', { value: m.colour ?? '' })), SUPPLIER(D, m.supplier ?? '', 'Usual vendor')],
    sold: [...(fixed ? [] : [field('Sold by', two(qty, unit)), field('Used in', use), size]), width],
    more: [field('Reorder when down to', two(number('reorder', m.reorder ?? ''), after)), field('Its own markup (%)', number('markup', m.id ? D.material(m.id).markup ?? '' : '', { placeholder: D.pricing().materialMarkup })), field('Description', text('description', m.description ?? '')), field('Notes', area('notes', m.notes ?? '', { rows: 2 }))] };
}
/** What is typed about a material, checked. */
function readMaterial(v) {
  need(v.name, 'name', 'Type the material\'s name.');
  for (const [k, what] of [['width', 'The width'], ['reorder', 'The amount'], ['size', 'The length']]) if (v[k]) at(k, () => amount(v[k], what));
  if (v.unitQty !== undefined) at('unitQty', () => purchaseUnit({ qty: v.unitQty || '1', unit: v.unit }));
  return { ...Object.fromEntries(FACTS.map((k) => [k, v[k]])), ...(v.unit ? { unit: v.unit, unitQty: v.unitQty || '1', useUnit: v.useUnit, size: v.unit === 'piece' ? v.size || null : null } : {}), width: v.width || null, reorder: v.reorder || null };
}

// ---------- recording a move ----------
const much = (label, m) => field(label, two(number('qty'), select('qtyUnit', unitsFor(m), undefined, 'Unit'))), day = (D) => field('Day', date('at', D.day));
const typed = (m, v) => inPurchaseUnits(unitOf(m), at('qty', () => amount(v.qty, 'The quantity')), v.qtyUnit), onDay = (v) => { need(v.at, 'at', 'Choose the day.'); need(v.at <= today(), 'at', 'That day is still to come.'); return v.at; };
const batchName = (D, m, b) => `${shortDay(b.at, D.day)}${b.lot ? ` · ${b.lot}` : ''} · ${amountOf(m, b.left)} left`;
const pickBatch = (D, m, bs) => field('Batch', select('batch', bs.map((b) => [b.id, batchName(D, m, b)]), bs.at(-1).id, 'Batch'));
/** Record moves of a material, refused when the stock does not allow them on that day. */
async function record(S, m, events) {
  const now = await S.data(), bad = refused(now.moves(), events.map((e, i) => ({ id: `new-${i}`, ...e })));
  need(!bad, 'qty', bad);
  for (const e of events) await S.store.create('stock', { material: m.id, ...e, qty: toJSON(e.qty), order: e.order ? now.get(e.order).number : null, orderId: e.order ?? null });
}
/** A page that records a move of material `p.id` (`p.order`: for which order); without one it is chosen first, from those that `fits` says. */
const move = (title, what, fits, none, make) => (S, D, p) => {
  const m = D.get(p.id);
  if (m) return make(S, D, m, p);
  return choose(S, p, title, D.live('material').filter((x) => fits(D, x, p)).sort(byName).map((x) => ({ id: x.id, title: nameOf(x), sub: x.category, value: amountOf(x, stockOf(D.state(), x.id).usable) })), { what, none });
};
const stockForm = (S, kind, m, title, options, ...cells) => formPage(S, `${kind}:${m.id}`, title, { sub: nameOf(m), cls: `st-stock-form st-${kind}-form`, saveCls: 'st-stock-record', books: 'at', ...options }, h('div', { class: 'group' }, ...cells));
/** What each order still has of a material (`only`: that order), by batch: [{ order, batch, qty }]: taken, less what came back. */
function usedFor(D, material, only = null) {
  const state = D.state(), out = new Map();
  for (const x of state.moves) {
    if (!x.order || !['withdrawal', 'remnant'].includes(x.kind) || state.batches.get(x.batch)?.material !== material) continue;
    const k = `${x.order}|${x.batch}`, was = out.get(k) ?? { order: x.order, batch: x.batch, qty: ZERO };
    out.set(k, { ...was, qty: x.kind === 'withdrawal' ? sum([was.qty, x.qty]) : sub(was.qty, x.qty) });
  }
  return [...out.values()].filter((u) => has(u.qty) && D.get(u.order) && (!only || u.order === only));
}
const inStock = (D, m) => batchesOf(D.state(), m.id).length > 0, everBought = (D, m) => batchesOf(D.state(), m.id, { all: true }).length > 0;

// ---------- receipts ----------
const DOC = 'doc:', PDF_MOST = 1.5e6;
/** A receipt or invoice for a batch: a photo of it (redrawn), or a PDF as it is. */
async function readReceipt(f) {
  if (f.type !== 'application/pdf') return { name: f.name || 'Receipt', mime: 'image/jpeg', ...(await photo(f, 1600)) };
  if (f.size > PDF_MOST) throw new Error('The PDF is larger than 1.5 MB: take a photo of it instead.');
  return { name: f.name, mime: f.type, url: `data:application/pdf;base64,${b64(new Uint8Array(await f.arrayBuffer()))}` };
}
function receipts(S, D, m, b) {
  const docs = Object.entries(D.get(b.id) ?? {}).filter(([k, v]) => k.startsWith(DOC) && v).map(([k, v]) => ({ file: k.slice(DOC.length), ...v })), picker = h('input', { type: 'file', accept: 'image/*,application/pdf', hidden: true, 'aria-label': 'Receipt' });
  const away = (d) => button('Delete', async () => {
    if (!confirm(`Delete ${d.name}?`)) return;
    await S.store.save('batch', b.id, { [`${DOC}${d.file}`]: null }); await S.store.remove([d.file]); await S.redraw(); S.ctx.toast('Receipt deleted.');
  }, 'nav-text danger st-receipt-away');
  return section('Receipts', [...docs.flatMap((d) => [(d.mime === 'application/pdf' ? button(`Open ${d.name}`, async () => { const f = await S.store.get(d.file); await S.ctx.deliver(new Blob([unb64(f.url.split(',')[1])], { type: d.mime }), d.name); }, 'cell cell-button st-receipt') : h('div', { class: 'cell st-receipt' }, picture(S, d, d.name, 'st-pic st-pic-wide'))), h('div', { class: 'cell st-receipt-name' }, h('span', { class: 'cell-label', text: d.name }), away(d))]),
    button(docs.length ? 'Add another receipt' : 'Add the receipt (photo or PDF)', async () => {
      const [f] = await pickFiles(picker);
      if (!f) return;
      const { url, ...r } = await readReceipt(f), doc = await S.store.create('document', { of: b.id, url, ...r });
      await S.store.save('batch', b.id, { [`${DOC}${doc.id}`]: r }); await S.redraw(); S.ctx.toast('Receipt kept, encrypted.');
    }, 'cell cell-button st-receipt-add'), picker]);
}
/** Voiding a move, when nothing recorded later needs it (a purchase with its bill), and deleting it. */
const undone = (S, D, e) => voidAndDelete(S, e, { run: async (voided, now) => {
  const why = neededBy(now.moves(), e.id), bill = now.live('payable').find((p) => p.stock === e.id);
  need(!why, 'why', `It cannot be voided: something recorded later needs it. ${why}`);
  need(!bill || !now.live('payable').some((p) => p.bill === bill.id), 'why', 'A payment for its bill is recorded: void that first, under Expenses › Bills.');
  if (bill) await S.store.archive(bill.id, { voided });
} });
const payName = (D, id) => [...D.allMethods(), ...paidBy({ methods: () => [] })].find(([k]) => k === (id || 'cash'))?.[1] ?? 'Other';
const voided = (e, D) => ['Void', e.voided ? `${shortDay(e.voided.at, D.day)}: ${e.voided.why}` : ''];

// ---------- suppliers ----------
const RATING = [['', '—'], ...[5, 4, 3, 2, 1].map((n) => [String(n), '★'.repeat(n)])];
const SFIELDS = (s = {}) => h('div', { class: 'group' }, field('Name', input('name', { value: s.name ?? '', placeholder: 'Required' })), field('Contact', input('contact', { value: s.contact ?? '' })), field('Address', text('address', s.address ?? '')), field('What they supply', text('supplies', s.supplies ?? '')), field('Rating', select('rating', RATING, s.rating ? String(s.rating) : '', 'Rating')), field('Quality, reliability, availability', area('notes', s.notes ?? '', { rows: 2 })));
const readSupplier = (v) => { need(v.name, 'name', 'Type the vendor\'s name.'); return { name: v.name, contact: v.contact, address: v.address, supplies: v.supplies, rating: v.rating ? Number(v.rating) : null, notes: v.notes }; };

export const stockPages = {
  'material-list': (S, D) => page('Materials', '', ...materials(S, D)),
  /** What was recorded that the stock did not have on that day (inventory.js replay). */
  problems: (S, D) => page('Stock moves to check', '', section('', D.state().problems.length ? D.state().problems.map(({ event: e, message }) => to(S, { title: D.get(e.material) ? nameOf(D.get(e.material)) : 'Material', sub: message, value: shortDay(e.at, D.day) }, 'move', { id: e.id }, 'st-stock-check')) : [empty('Everything fits.')]),
    note('Something was recorded that the stock did not have on that day. Open it: void or delete it if it is wrong, or count what is left.')),
  'low-list': (S, D) => page('Materials running low', '', section('', lowRows(S, D).length ? lowRows(S, D).map((make) => make()) : [empty('Nothing runs low.')]), note('A material is here when it is down to the amount you gave it under "Reorder when down to".')),
  material(S, D, { id }) {
    const m = D.get(id);
    if (!m) return null;
    const state = D.state(), s = stockOf(state, id), own = D.material(id), all = batchesOf(state, id, { all: true }).reverse(), n = stockEvents(D, m).length, usual = D.supplierOf({ supplier: m.supplier });
    const left = (b) => () => to(S, { title: `Bought ${shortDay(b.at, D.day)}`, sub: [b.supplier, b.lot, b.status === 'usable' ? '' : USABILITY.find(([k]) => k === b.status)[1].toLowerCase()].filter(Boolean).join(' · '), value: `${amountOf(m, b.left)} left` }, 'batch', { id: b.id }, 'st-batch');
    return page(nameOf(m), m.category, section('', [line('On hand', amountOf(m, s.usable), 'st-on-hand'), cmp(s.qty, s.usable) > 0 ? line('Not usable', amountOf(m, sub(s.qty, s.usable))) : null, line('Worth, at cost', php(s.value))]),
      m.archived ? null : section('', [adds(S, 'Buy more', 'buy', { id }), inStock(D, m) ? adds(S, 'Use it for an order', 'use', { id }) : null, usedFor(D, id).length ? adds(S, 'Put back what was left over', 'remnant', { id }) : null, ...(all.length ? [adds(S, 'Wasted or damaged', 'waste', { id }), adds(S, 'Count what is left', 'count', { id })] : [])]),
      few(S, `batches:${id}`, `Batches (${all.length})`, all.map(left), { none: 'Nothing bought yet.', after: n ? [to(S, { title: 'Everything recorded', value: String(n) }, 'moves', { id })] : [] }),
      section('About it', [line('Charged at', `cost + ${own.markup ?? D.pricing().materialMarkup}%`), ...facts([['Sold by', `${per(m)}${m.size ? ` of ${m.size} in` : ''}`], ['Fabric width', m.width ? `${m.width} in` : ''], ['Reorder when down to', m.reorder ? amountOf(m, m.reorder) : '']]), usual ? to(S, { title: 'Usual vendor', value: usual.name }, 'supplier', { id: usual.id }) : null,
        ...facts([['Description', m.description], ['Notes', m.notes]]), to(S, 'Change the material', 'material-edit', { id })]),
      archiveButton(S, m, 'material', { cls: 'st-material-archive', ask: has(s.qty) ? `There is still ${amountOf(m, s.qty)} of it. Archive it?` : '' }));
  },
  'material-new'(S, D) {
    const priced = h('span', { class: 'cell-label' }), counted = h('span', { class: 'st-unit' }), f = FIELDS(D, {}, { follows: (m) => { priced.textContent = `Price per ${per(m)} (₱)`; counted.textContent = times(m); } });
    return formPage(S, 'material-new', 'New material', { id: 'st-material-form', save: 'Add material', saveCls: 'st-material-add', books: 'at', run: async (v, now) => {
      const fields = readMaterial(v), first = v.price || v.qty;
      if (first) { at('price', () => amount(v.price, 'The price')); at('qty', () => amount(v.qty, 'The quantity')); need(v.method !== 'account' || v.supplier, 'supplier', 'Type the vendor the money is owed to.'); }
      const who = await supplierNamed(S.store, now, v.supplier), m = await S.store.create('material', { ...fields, supplier: who.supplier ?? '' });
      if (v.markup) await at('markup', () => saveMaterialPricing(S.store, m, { markup: v.markup, price: null }));
      if (first) await buy(S, await S.data(), m, v);
      return [`Added ${v.name}.`, 'material', { id: m.id }];
    } }, h('div', { class: 'group' }, ...f.about), h('div', { class: 'group' }, ...f.sold), section('First purchase', PURCHASE(D, null, { priced, counted }), note('Nothing bought yet? Leave this empty.')), section('More', f.more));
  },
  'material-edit'(S, D, { id }) {
    const m = D.get(id), all = batchesOf(D.state(), id, { all: true }), f = FIELDS(D, m, { fixed: all.length > 0 }), price = D.material(id).price;
    return formPage(S, `material-edit:${id}`, 'Change the material', { sub: nameOf(m), cls: 'st-material-edit', save: 'Save the material', run: async (v, now, el) => {
      const fields = readMaterial(v), what = changedIn(el), who = 'supplier' in what ? await supplierNamed(S.store, now, v.supplier) : {};
      const patch = Object.fromEntries(Object.entries(fields).filter(([k]) => k in what));
      if ('supplier' in what) patch.supplier = who.supplier ?? '';
      if (Object.keys(patch).length) await S.store.update(id, patch);
      if ('markup' in what || 'expected' in what) await at('markup', () => saveMaterialPricing(S.store, m, { markup: v.markup, price: v.expected ? at('expected', () => amount(v.expected, 'The price')) : null }));
      return `${v.name}: saved.`;
    } }, h('div', { class: 'group' }, ...f.about), h('div', { class: 'group' }, ...f.sold), h('div', { class: 'group' }, all.length ? null : field(`Expected price per ${per(m)} (₱)`, number('expected', price ? short(price) : '')), ...f.more),
    all.length ? note(`It is sold by the ${per(m)}: that stays, because everything recorded is counted in it.`) : null);
  },
  buy: move('Buy a material', 'materials', () => true, 'No materials yet: add the material first.', (S, D, m) => stockForm(S, 'buy', m, 'Buy more', { save: 'Record the purchase', run: async (v, now) => buy(S, now, m, v) }, ...PURCHASE(D, m), SUPPLIER(D, m.supplier ?? ''))),
  use: move('Use a material', 'materials', inStock, 'Nothing is in stock: record a purchase first.', (S, D, m, p) => {
    const making = orderOptions(D, null);
    if (!making.length) return page('Use it for an order', nameOf(m), section('', [empty('No orders yet: an approved estimate becomes an order.')]));
    const whose = select('order', making, making.some(([k]) => k === p.order) ? p.order : making[0][0], 'Order'), how = much('How much', m), takes = needLine(how.querySelector('input'), how.querySelector('select'), 'cell cell-button'), ofOrder = async () => takes.follow(await draftFor(S, D.get(whose.value).client), m);
    whose.addEventListener('change', ofOrder); ofOrder();
    return stockForm(S, 'use', m, 'Use it for an order', { save: 'Take it from stock', run: async (v, now) => {
      const qty = typed(m, v), when = onDay(v), left = stockOf(now.state(), m.id).usable;
      need(has(qty), 'qty', 'Type how much was used.'); need(v.batch || cmp(qty, left) <= 0, 'qty', `Only ${amountOf(m, left)} is left.`);
      await record(S, m, (v.batch ? [{ batch: v.batch, qty }] : takeFrom(now.state(), m.id, qty)).map((t) => ({ kind: 'withdrawal', batch: t.batch, qty: t.qty, order: v.order, at: when })));
      return `${amountOf(m, qty)} of ${m.name} taken for ${now.get(v.order).garment}.`;
    } }, field('For', whose), how, takes, field('From', select('batch', [['', 'The oldest first'], ...batchesOf(D.state(), m.id).map((b) => [b.id, batchName(D, m, b)])], '')), day(D));
  }),
  remnant: move('Put back what was left over', 'materials', (D, m, p) => usedFor(D, m.id, p.order).length > 0, 'Nothing was used for an order yet.', (S, D, m, p) => {
    const used = usedFor(D, m.id, p.order);
    if (!used.length) return null;
    return stockForm(S, 'remnant', m, 'Put back what was left over', { save: 'Put it back in stock', run: async (v, now) => {
      const qty = typed(m, v), [order, from] = v.from.split('|'), had = usedFor(now, m.id).find((u) => u.order === order && u.batch === from), when = onDay(v);
      need(has(qty), 'qty', 'Type how much was left over.'); need(had && cmp(qty, had.qty) <= 0, 'qty', `Only ${amountOf(m, had?.qty ?? ZERO)} was taken from that batch for the order.`);
      await record(S, m, [{ kind: 'remnant', batch: from, qty, order, at: when }]);
      return `${amountOf(m, qty)} of ${m.name} is back in its batch.`;
    } }, field('From', select('from', used.map((u) => [`${u.order}|${u.batch}`, `${D.get(u.order).garment}: ${amountOf(m, u.qty)} taken`]), undefined)), much('What was left over', m), day(D));
  }),
  waste: move('Wasted or damaged', 'materials', everBought, 'Nothing was bought yet.', (S, D, m) => stockForm(S, 'waste', m, 'Wasted or damaged', { save: 'Record it', run: async (v) => {
    const qty = typed(m, v), when = onDay(v);
    need(has(qty), 'qty', 'Type how much.');
    await record(S, m, [{ kind: 'wastage', batch: v.batch, qty, reason: v.reason, fromStock: v.where === 'stock', order: v.order || null, at: when }]);
    return `${amountOf(m, qty)} of ${m.name}: recorded.`;
  } }, field('What happened', select('reason', [['damaged', 'Damaged'], ['wastage', 'Cutting waste'], ['unusable', 'No longer usable']], 'damaged')), field('Where it was', select('where', [['stock', 'In storage'], ['cut', 'Taken for an order already']], 'stock')), much('How much', m), pickBatch(D, m, batchesOf(D.state(), m.id, { all: true })), field('Order', select('order', orderOptions(D), '')), day(D))),
  count: move('Count a material', 'materials', everBought, 'Nothing was bought yet.', (S, D, m) => stockForm(S, 'count', m, 'Count what is left', { save: 'Record the count', run: async (v, now) => {
    const b = now.state().batches.get(v.batch), diff = sub(typed(m, v), b.left), when = onDay(v);
    if (cmp(diff, ZERO) === 0) return 'The count is right: nothing to change.';
    need(v.note, 'note', 'Say why it is different: it is kept in the history.');
    await record(S, m, [{ kind: 'adjustment', batch: b.id, qty: diff, note: v.note, at: when }]);
    return `Counted: ${amountOf(m, has(diff) ? diff : mul(diff, -1))} ${has(diff) ? 'more' : 'less'} than recorded.`;
  } }, pickBatch(D, m, batchesOf(D.state(), m.id, { all: true })), much('What is really there', m), field('Why it is different', text('note', '', { placeholder: 'counted; cut without recording…' })), day(D))),
  moves(S, D, { id }) {
    const m = D.get(id);
    if (!m) return null;
    return page('Everything recorded', nameOf(m), list(S, `moves:${id}`, stockEvents(D, m).map((e) => ({ text: `${STOCK_KINDS[e.kind]} ${D.get(D.idOf(e))?.garment ?? ''} ${e.order ?? ''} ${e.note ?? ''} ${e.supplier ?? ''}`, make: () => moveRow(S, D, e) })), { what: 'what was recorded', none: 'Nothing yet.' }));
  },
  move(S, D, { id }) {
    const e = D.get(id), m = e && D.get(e.material), order = e && D.get(D.idOf(e));
    if (!m) return null;
    const qty = fromJSON(e.qty);
    return page(STOCK_KINDS[e.kind], nameOf(m), section('', [line('How much', `${amountOf(m, has(qty) ? qty : mul(qty, -1))}${e.kind === 'adjustment' ? (has(qty) ? ' more' : ' less') : ''}`), line('Day', shortDay(e.at, D.day)), order ? to(S, { title: 'For', value: order.garment }, 'order', { id: order.id }) : null,
      ...facts([['Supplier', e.supplier], ['Price', e.price ? `${php(fromJSON(e.price))} per ${per(m)}` : ''], ['Total', e.total ? php(fromJSON(e.total)) : ''], ['Reason', e.reason], ['Note', e.note], voided(e, D)]), to(S, { title: 'The material', value: m.name }, 'material', { id: m.id })]),
    ...undone(S, D, e));
  },
  batch(S, D, { id }) {
    const b = D.state().batches.get(id), e = D.live('stock').find((x) => x.kind === 'purchase' && x.batch === id), m = e && D.get(e.material), s = e && D.supplierOf(e);
    if (!b || !m) return null;
    return page(`Bought ${shortDay(b.at, D.day)}`, nameOf(m), section('', [line('Left', `${amountOf(m, b.left)} of ${amountOf(m, b.bought)}`), line(`Price per ${per(m)}`, php(b.price)), line('Total', php(fromJSON(e.total))), line('Paid by', payName(D, e.method)), s ? to(S, { title: 'Vendor', value: s.name }, 'supplier', { id: s.id }) : line('Vendor', e.supplier || '—'), to(S, { title: 'The material', value: m.name }, 'material', { id: m.id })]),
      section('', [...facts([['Its use', USABILITY.find(([k]) => k === b.status)[1]], ['Batch or lot', b.lot], ['Kept', b.location], ['Note', b.note]]), to(S, 'Change its use, lot or place', 'batch-edit', { id })]),
      receipts(S, D, m, b), ...undone(S, D, e));
  },
  'batch-edit'(S, D, { id }) {
    const b = D.state().batches.get(id);
    if (!b) return null;
    return formPage(S, `batch-edit:${id}`, 'Change this batch', { sub: `${nameOf(D.get(b.material))}, bought ${shortDay(b.at, D.day)}`, cls: 'st-batch-form', save: 'Save the batch', run: async (v) => { await S.store.save('batch', id, { material: b.material, lot: v.lot, location: v.location, status: v.status, note: v.note }); return 'Batch saved.'; } },
      h('div', { class: 'group' }, field('Its use', select('status', USABILITY, b.status)), field('Batch or lot', input('lot', { value: b.lot })), field('Kept where', input('location', { value: b.location })), field('Note', text('note', b.note ?? ''))));
  },
  supplier(S, D, { id }) {
    const s = D.get(id);
    if (!s) return null;
    const phone = /^[+\d][\d\s()-]{5,}$/.test(s.contact ?? '') ? s.contact.replace(/[^+\d]/g, '') : '', from = bought(D).filter((e) => e.supplierId === id);
    return page(s.name, [s.supplies, s.rating ? '★'.repeat(s.rating) : ''].filter(Boolean).join(' · '), phone ? h('div', { class: 'st-acts' }, h('a', { class: 'st-act st-call', href: `tel:${phone}`, text: `Call ${s.contact}` })) : null,
      few(S, `bought:${id}`, `Bought from them (${from.length})`, from.map((e) => () => { const m = D.get(e.material); return to(S, { title: m ? nameOf(m) : 'Material', sub: [shortDay(e.at, D.day), m ? amountOf(m, fromJSON(e.qty)) : '', e.lot].filter(Boolean).join(' · '), value: php(e.total) }, 'batch', { id: e.batch }); }), { none: 'Nothing yet.', after: from.length ? [line('In all', php(sum(from.map((e) => e.total))), 'st-total')] : [] }),
      section('', [...facts([['Contact', phone ? '' : s.contact], ['Address', s.address], ['Quality, reliability', s.notes]]), to(S, 'Change the vendor', 'supplier-edit', { id })]), archiveButton(S, s, 'supplier', { cls: 'st-supplier-archive' }));
  },
  'supplier-new': (S) => formPage(S, 'supplier-new', 'New vendor', { id: 'st-supplier-form', save: 'Add vendor', saveCls: 'st-supplier-add', run: async (v, now) => {
    const s = readSupplier(v);
    need(!now.live('supplier').some((x) => x.name.toLowerCase() === s.name.toLowerCase()), 'name', `${s.name} is in the list already.`);
    const made = await S.store.create('supplier', s);
    return [`Added ${s.name}.`, 'supplier', { id: made.id }];
  } }, SFIELDS()),
  'supplier-edit'(S, D, { id }) {
    const s = D.get(id);
    return formPage(S, `supplier-edit:${id}`, 'Change the vendor', { sub: s.name, cls: 'st-supplier-edit', save: 'Save the vendor', run: async (v, _, el) => {
      const fields = readSupplier(v), what = changedIn(el), patch = Object.fromEntries(Object.entries(fields).filter(([k]) => k in what));
      if (patch.name) patch.aka = [...new Set([...(s.aka ?? []), s.name])]; // what was bought under the old name stays theirs
      if (Object.keys(patch).length) await S.store.update(id, patch);
      return `${v.name}: saved.`;
    } }, SFIELDS(s));
  },
  prices: (S, D) => page('Compare prices', 'What each vendor last asked', ...compared(D).map(([m, ps]) => section(`${nameOf(m)}, per ${per(m)}`, ps.sort(([, a], [, b]) => cmp(a.price, b.price)).map(([name, p]) => line(name, `${php(p.price)} (${shortDay(p.at, D.day)})`)))), compared(D).length ? null : section('', [empty('Nothing to compare yet: no material was bought from more than one vendor.')])),
};
/** A line for one recorded move (`named`: with its material, not its order): a purchase opens its batch, anything else what was recorded. */
export function moveRow(S, D, e, { named = false, value = '' } = {}) {
  const m = D.get(e.material), qty = fromJSON(e.qty), order = D.get(D.idOf(e)), live = e.kind === 'purchase' && !e.archived;
  const much_ = `${m ? amountOf(m, has(qty) ? qty : mul(qty, -1)) : ''}${e.kind === 'adjustment' ? (has(qty) ? ' more' : ' less') : ''}`;
  return to(S, { title: named && m ? nameOf(m) : STOCK_KINDS[e.kind], sub: [shortDay(e.at, D.day), ...(named ? [`${STOCK_KINDS[e.kind].toLowerCase()}: ${much_}`] : [order?.garment ?? e.supplier]), e.archived ? 'void' : ''].filter(Boolean).join(' · '), value: value || much_ },
    live ? 'batch' : 'move', { id: live ? e.batch : e.id }, `st-move${e.archived ? ' st-gone' : ''}`);
}
