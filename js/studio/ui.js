// The Studio's screens (story 11.0): Today, Clients, Costing, Orders and Money, loaded on demand when the Studio
// layout opens. Built from DOM nodes (never HTML strings). Everything is kept in the encrypted store (store.js);
// money is exact (money.js); each role sees only its tabs, and prices and costs only with finance access (roles.js).
import { php, fixed, toJSON, fromJSON, sum, cmp, mul, ZERO } from './money.js';
import { purchaseUnit, UNITS } from './units.js';
import { materialLine, laborTotal, priceMethods, DEFAULT_RATES, DEFAULTS } from './costing.js';
import { stockOf, lowStock, orderCost } from './inventory.js';
import { session } from './session.js';
import { devicesSection, statusLine } from './devices-ui.js';
import { stockSection, orderDetail, clientExtras, growthSection, payablesSection, useStages } from './more-ui.js';
import { ROLES, can } from './roles.js';
import * as L from './ledger.js';

import { h, field, input, area, select, group, button, empty, valuesOf, changedIn, today, amount, priced, orderIds, stockState } from './kit.js';
import { createQuote, quotesSection, latest } from './quotes-ui.js';
import { linkProfiles } from './people.js';
export { amount };
export { rolesFor } from './session.js';
export { ownerDesk } from './devices-ui.js';

// ---------- measurement fields (story 11.0 §1C), with the drafting's own where they are the same ----------
export const MEASURES = Object.freeze([
  ['bust', 'Bust'], ['highBust', 'High bust'], ['underbust', 'Underbust'], ['waist', 'Waist'], ['shoulderWidth', 'Shoulder width'], ['shoulderToBust', 'Shoulder to bust'],
  ['shoulderToWaist', 'Shoulder to waist'], ['backWidth', 'Back width'], ['frontWidth', 'Front width'], ['armholeDepth', 'Armhole depth'], ['neck', 'Neck'],
  ['sleeveLength', 'Sleeve length'], ['upperArm', 'Upper arm'], ['wrist', 'Wrist'], ['highHip', 'High hip'], ['hip', 'Full hip'], ['waistToHip', 'Waist to hip'],
  ['waistToKnee', 'Waist to knee'], ['waistToFloor', 'Waist to floor'], ['crotchDepth', 'Crotch depth'], ['inseam', 'Inseam'], ['outseam', 'Outseam'],
  ['thigh', 'Thigh'], ['knee', 'Knee'], ['hemCirc', 'Hem circumference'],
]);
export const DEFAULT_STAGES = Object.freeze(['Design approval', 'Pattern drafting', 'Toile/mock-up', 'Fitting', 'Pattern adjustment', 'Fabric cutting', 'Construction', 'Embellishment', 'Final fitting', 'Finishing', 'Quality inspection', 'Ready for release', 'Delivered']);
useStages(DEFAULT_STAGES);
export const CATEGORIES = Object.freeze(['Chiffon', 'Organza', 'Duchess satin', 'Silk charmeuse', 'Crepe', 'Tulle', 'Mesh', 'Lace', 'Lining', 'Coutil', 'Gina fabric', 'Other fabric', 'Zipper', 'Buttons', 'Eyelets', 'Hooks', 'Boning', 'Horsehair braid', 'Elastic', 'Bias tape', 'Thread', 'Beads', 'Pearls', 'Rhinestones', 'Sequins', 'Embroidery appliqués', 'Other accessory']);
export const METHODS = Object.freeze([['cash', 'Cash'], ['bank', 'Bank transfer'], ['gcash', 'GCash'], ['maya', 'Maya'], ['other', 'Other']]);
export const EXPENSES = Object.freeze(Object.keys(L.EXPENSE_ACCOUNT));

// ---------- data, derived ----------
async function journalOf(st) {
  const out = [];
  for (const p of await st.list('stock')) if (p.kind === 'purchase') out.push(L.postPurchase({ id: p.id, date: p.at, amount: fromJSON(p.total), method: p.method === 'account' ? null : p.method || 'cash', supplier: p.supplier }));
  for (const b of await st.list('payable')) {
    if (b.kind === 'bill' && !b.stock) out.push(L.postPurchase({ id: b.id, date: b.date, amount: fromJSON(b.owed), method: null, supplier: b.supplier })); // a bill not from a stock purchase
    if (b.kind === 'pay') out.push(L.postPayable({ id: b.id, date: b.date, amount: fromJSON(b.amount), method: b.method }));
  }
  const orders = await priced(st, await st.list('order')), state = await stockState(st, orders);
  for (const o of orders) if (o.price) out.push(L.postSale({ id: o.id, date: o.date, order: o.number, amount: fromJSON(o.price) }));
  for (const p of await st.list('payment')) out.push(L.postPayment({ id: p.id, date: p.date, order: p.order, amount: fromJSON(p.amount), method: p.method }));
  for (const o of orders) { const used = orderCost(state, o.id); if (cmp(used, ZERO) > 0) out.push(L.postMaterialsUsed({ id: o.id, date: o.date, order: o.number, amount: used })); }
  for (const e of await st.list('expense')) out.push(L.postExpense({ id: e.id, date: e.date, amount: fromJSON(e.amount), category: e.category, method: e.method, memo: e.memo }));
  return out;
}

/** Each order with what was paid for it: { total, paid, balance, status }, for the orders that have a price. */
async function receivables(st, orders) {
  const idOf = orderIds(orders), pays = await st.list('payment');
  return new Map(orders.filter((o) => o.price).map((o) => [o.id, L.receivable({ total: fromJSON(o.price), payments: pays.filter((p) => idOf(p) === o.id).map((p) => ({ amount: fromJSON(p.amount) })) })]));
}

// ---------- the tabs ----------
const TABS = {
  async today(root, S) {
    const { store: st, role } = S, fin = ROLES[role].finance, clients = await st.list('client'), orders = fin ? await priced(st, await st.list('order')) : await st.list('order');
    const active = orders.filter((o) => o.stage !== 'Delivered');
    const cards = [['Active clients', clients.length], ['Active garment projects', active.length]];
    if (fin) {
      const quotes = await st.list('quotation'), state = await stockState(st, orders), mats = await st.list('material'), owed = sum([...(await receivables(st, orders)).values()].map((r) => r.balance));
      cards.push(['Current quotations', quotes.filter((q) => ['draft', 'sent'].includes(latest(q).status)).length], ['Pending approvals', quotes.filter((q) => latest(q).status === 'sent').length],
        ['Materials running low', lowStock(state, mats).length], ['Recent purchases', (await st.list('stock')).filter((e) => e.kind === 'purchase').length], ['Outstanding balances', php(owed)]);
      if (state.problems.length) cards.push(['Stock moves to check (Costing)', state.problems.length]);
    }
    root.replaceChildren(h('div', { class: 'st-cards' }, ...cards.map(([t, v]) => h('div', { class: 'st-card' }, h('div', { class: 'st-card-v', text: String(v) }), h('div', { class: 'st-card-t', text: t })))),
      h('p', { class: 'footnote', text: `Signed in as ${ROLES[role].name}. Everything here is encrypted on this device.` }), ...await devicesSection(S));
  },

  async clients(root, S) {
    const st = S.store, open = S.shown;
    await linkProfiles(S);
    const list = h('div', { class: 'group', id: 'st-client-list' }), old = h('div', { id: 'st-client-archived' }), detail = h('div', { id: 'st-client-detail' });
    const byName = (a, b) => a.name.localeCompare(b.name);
    const draw = async () => {
      const all = (await st.list('client', { archived: true })).sort(byName), cs = all.filter((c) => !c.archived), put = all.filter((c) => c.archived);
      list.replaceChildren(...(cs.length ? cs.map((c) => button(`${c.name}${c.phone ? ` · ${c.phone}` : ''}`, () => openClient(c.id, true), 'cell cell-button st-client')) : [empty('No clients yet: add the first one above, or in the Dressmaker.')]));
      old.replaceChildren(...(put.length ? [h('details', { class: 'st-more' }, h('summary', { text: `Archived (${put.length})` }), h('div', { class: 'group' }, ...put.map((c) => h('div', { class: 'cell st-archived' }, h('span', { class: 'cell-label', text: c.name }),
        button('Restore', async () => { await st.restore(c.id); await linkProfiles(S); await draw(); S.ctx.toast(`${c.name} is back in the list.`); }, 'nav-text st-restore-client')))))] : []));
    };
    const form = h('form', { class: 'st-form', id: 'st-client-form' }, ...group('New client', field('Full name', input('name', { required: true })), field('Contact number', input('phone', { inputmode: 'tel' })),
      field('Email', input('email', { inputmode: 'email' })), field('Address (optional)', input('address')), field('Design preferences', input('prefs')), field('Notes', input('notes')),
      button('Add client', async () => {
        const v = valuesOf(form);
        if (!v.name) { S.ctx.toast('Type the client\'s name.'); return; }
        await st.create('client', { ...v, created: today() }); form.reset(); await linkProfiles(S); await draw(); S.ctx.toast(`Added ${v.name}: also in the Dressmaker's clients.`);
      })));
    /** Show a client; `go`: the person opened it, so bring it into view (a redraw after a sync does not move the page). */
    async function openClient(id, go = false) {
      const c = await st.get(id).catch(() => null);
      if (!c || c.archived) { open.client = null; detail.replaceChildren(); return; }
      open.client = id;
      const sets = (await st.list('measurement')).filter((m) => m.client === id).sort((a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created));
      const again = () => openClient(id);
      const cform = h('form', { class: 'st-form st-client-edit' }, ...group('Details', field('Full name', input('name', { value: c.name })), field('Contact number', input('phone', { inputmode: 'tel', value: c.phone ?? '' })), field('Email', input('email', { inputmode: 'email', value: c.email ?? '' })),
        field('Address (optional)', input('address', { value: c.address ?? '' })), field('Design preferences', input('prefs', { value: c.prefs ?? '' })), field('Notes', area('notes', c.notes ?? '')),
        button('Save the details', async () => {
          const v = changedIn(cform);
          if (v.name === '') { S.ctx.toast('Type the client\'s name.'); return; }
          if (Object.keys(v).length) { await st.update(id, v); await linkProfiles(S); await draw(); }
          await again(); S.ctx.toast(`${v.name ?? c.name}: saved.`);
        }, 'cell cell-button st-client-save')));
      const mform = h('form', { class: 'st-form st-measure-form' }, ...group(`New measurements for ${c.name}`, field('Unit', select('unit', [['in', 'Inches'], ['cm', 'Centimetres']], 'in')),
        ...MEASURES.map(([k, t]) => field(t, input(k, { inputmode: 'decimal' }))), field('Custom (name = value; …)', input('custom')),
        button('Save these measurements', async () => {
          const v = valuesOf(mform), values = {};
          try {
            for (const [k, t] of MEASURES) if (v[k]) values[k] = toJSON(amount(v[k], t));
            for (const kv of (v.custom || '').split(';').map((x) => x.trim()).filter(Boolean)) { const [n, val] = kv.split('=').map((x) => x.trim()); if (n && val) values[`custom:${n}`] = toJSON(amount(val, n)); }
            if (!Object.keys(values).length) throw new Error('Type at least one measurement.');
          } catch (e) { S.ctx.toast(e.message); return; }
          await st.create('measurement', { client: id, date: today(), unit: v.unit, values }); await linkProfiles(S); await again(); S.ctx.toast('Measurements saved; the earlier sets are kept.');
        })));
      detail.replaceChildren(h('h2', { class: 'st-h', text: c.name }),
        ...group(`Measurement history (${sets.length})`, ...(sets.length ? sets.map((m) => h('div', { class: 'cell st-mset' }, h('span', { class: 'cell-label', text: m.date }),
          h('span', { class: 'cell-value muted', text: Object.entries(m.values).map(([k, x]) => `${MEASURES.find(([q]) => q === k)?.[1] ?? k.replace('custom:', '')} ${fixed(fromJSON(x), 2)}${m.unit === 'cm' ? ' cm' : '"'}`).join(', ') }))) : [empty('None yet.')])),
        mform, cform, ...await clientExtras(S, c, again), button('Archive this client', async () => {
          if (!confirm(`Archive ${c.name}? Nothing is erased: Restore is under Archived, below the clients.`)) return;
          await st.archive(id); open.client = null; detail.replaceChildren(); await draw();
        }, 'cell cell-button danger st-client-archive'));
      if (go) detail.scrollIntoView?.({ block: 'nearest' });
    }
    await draw();
    if (open.client) await openClient(open.client);
    root.replaceChildren(form, ...group('Clients', list), old, detail);
  },

  async costing(root, S) {
    const st = S.store;
    const state = await stockState(st), mats = await st.list('material');
    // materials and their purchase batches
    const mform = h('form', { class: 'st-form', id: 'st-material-form' }, ...group('New material and its first purchase',
      field('Name', input('name')), field('Category', select('category', CATEGORIES.map((c) => [c, c]), 'Chiffon')), field('Colour', input('colour')),
      field('Bought per', input('unitQty', { value: '1', inputmode: 'decimal' })), field('Unit', select('unit', Object.entries(UNITS).map(([k, u]) => [k, u.name]), 'yd')),
      field('Piece length, if sold by the piece (in)', input('size', { inputmode: 'decimal' })), field('Fabric width (in, kept apart from length)', input('width', { inputmode: 'decimal' })),
      field('Price per purchase unit (₱)', input('price', { inputmode: 'decimal' })), field('Quantity bought (purchase units)', input('qty', { inputmode: 'decimal' })),
      field('Supplier', input('supplier')), field('Batch or lot', input('lot')), field('Material markup (%)', input('markup', { value: DEFAULTS.materialMarkup, inputmode: 'decimal' })),
      field('Reorder level (purchase units)', input('reorder', { inputmode: 'decimal' })),
      button('Add material and purchase', async () => {
        const v = valuesOf(mform);
        if (!v.name) { S.ctx.toast('Type the material\'s name.'); return; }
        try {
          const price = amount(v.price, 'The price'), qty = amount(v.qty, 'The quantity'); purchaseUnit({ qty: v.unitQty || '1', unit: v.unit });
          const m = await st.create('material', { name: v.name, category: v.category, colour: v.colour, unit: v.unit, unitQty: v.unitQty || '1', size: v.size || null, width: v.width || null, markup: v.markup || DEFAULTS.materialMarkup, reorder: v.reorder || null });
          await st.create('stock', { kind: 'purchase', material: m.id, batch: crypto.randomUUID(), qty: toJSON(qty), price: toJSON(price), total: toJSON(mul(price, qty)), at: today(), supplier: v.supplier, lot: v.lot });
          await TABS.costing(root, S); S.ctx.toast(`Added ${v.name}.`);
        } catch (e) { S.ctx.toast(e.message); }
      })));
    const stockRows = mats.map((m) => { const s = stockOf(state, m.id); return h('div', { class: 'cell' }, h('span', { class: 'cell-label', text: `${m.name}${m.colour ? `, ${m.colour}` : ''}` }), h('span', { class: 'cell-value muted', text: `${fixed(s.qty, 2)} × ${m.unitQty} ${m.unit} left in ${s.batches} batch${s.batches === 1 ? '' : 'es'} · ${php(s.value)}` })); });
    // the calculator: material lines, labor lines, other costs → the three methods side by side
    const lines = h('div', { class: 'group', id: 'st-lines' }), labor = h('div', { class: 'group', id: 'st-labor' }), result = h('div', { id: 'st-result' });
    const addLine = () => lines.append(h('div', { class: 'cell st-line' }, select('material', mats.map((m) => [m.id, m.name]), mats[0]?.id, 'Material'), input('qty', { placeholder: 'used', inputmode: 'decimal', 'aria-label': 'Quantity used' }),
      select('qtyUnit', Object.keys(UNITS).map((k) => [k, k]), 'in', 'Unit used'), h('label', { class: 'st-whole' }, h('input', { type: 'checkbox', name: 'whole' }), 'whole')));
    const addLabor = () => labor.append(h('div', { class: 'cell st-labor' }, select('activity', DEFAULT_RATES.map((r) => [r.id, `${r.name} (₱${fixed(r.rate, 0)}/h)`]), 'construction', 'Labor activity'), input('hours', { placeholder: 'hours', inputmode: 'decimal', 'aria-label': 'Hours' })));
    const extra = h('form', { class: 'st-form' }, ...group('Settings', field('Other direct costs (₱)', input('other', { value: '0', inputmode: 'decimal' })), field('Overhead (% of labor)', input('overhead', { value: DEFAULTS.overhead })),
      field('Profit markup (% of production cost)', input('profit', { value: DEFAULTS.profit })), field('Client', select('client', [['', '—'], ...(await st.list('client')).map((c) => [c.id, c.name])], '')), field('Garment', input('garment'))));
    let last = null;
    const compute = () => {
      const priced = [...lines.querySelectorAll('.st-line')].map((row) => valuesOf(row)).filter((v) => v.qty);
      let material = ZERO;
      for (const v of priced) {
        const m = mats.find((x) => x.id === v.material), b = [...state.batches.values()].filter((x) => x.material === m.id && cmp(x.left, ZERO) > 0)[0] ?? [...state.batches.values()].find((x) => x.material === m.id);
        if (!b) throw new Error(`${m.name} has no purchase yet.`);
        material = sum([material, materialLine({ price: b.price, unit: purchaseUnit({ qty: m.unitQty, unit: m.unit, size: m.size }), qty: amount(v.qty, 'A quantity'), qtyUnit: v.qtyUnit, whole: v.whole, markup: '0' }).cost]);
      }
      const lab = laborTotal([...labor.querySelectorAll('.st-labor')].map((row) => valuesOf(row)).filter((v) => v.hours).map((v) => ({ hours: amount(v.hours, 'Hours'), rate: DEFAULT_RATES.find((r) => r.id === v.activity).rate })));
      const ex = valuesOf(extra), markup = mats[0]?.markup ?? DEFAULTS.materialMarkup;
      const methods = priceMethods({ material, labor: lab.cost, other: amount(ex.other, 'Other costs'), settings: { ...DEFAULTS, materialMarkup: markup, overhead: ex.overhead || DEFAULTS.overhead, profit: ex.profit || DEFAULTS.profit } });
      last = { material, labor: lab, methods, ex };
      result.replaceChildren(h('div', { class: 'st-methods' }, ...methods.map((m) => h('div', { class: 'st-method' }, h('div', { class: 'st-method-n', text: m.name }), h('div', { class: 'st-method-p', text: php(m.price) }),
        h('div', { class: 'muted small', text: `profit ${php(m.profit)} · margin ${fixed(mul(m.margin, 100), 1)}% · markup on cost ${fixed(mul(m.markupOnCost, 100), 1)}%` }),
        button(`Quote at ${php(m.price)}`, () => saveQuote(m), 'cell cell-button st-quote')))),
      h('p', { class: 'footnote', text: `Material actual cost ${php(material)} · labor ${fixed(lab.hours, 2)} h, ${php(lab.cost)}. A markup on cost is not the margin on the price: both are shown.` }));
    };
    const saveQuote = async (m) => {
      const ex = { ...last.ex, ...valuesOf(extra) }, client = ex.client ? await st.get(ex.client) : null; // the client and garment as chosen now
      if (!client) { S.ctx.toast('Choose the client first.'); return; }
      const rec = await createQuote(st, { client, garment: ex.garment, price: m.price, method: m.id,
        inputs: { material: toJSON(last.material), labor: toJSON(last.labor.cost), hours: toJSON(last.labor.hours), other: ex.other, overhead: ex.overhead, profit: ex.profit } });
      S.ctx.toast(`Quotation ${rec.number} made (${m.name}): edit and send it in Orders.`);
      const { pdfOf } = await import('./quotes-ui.js');
      S.ctx.deliver(await pdfOf(st, rec), `${rec.number}.pdf`);
    };
    addLine(); addLabor();
    root.replaceChildren(...group('Materials in stock', ...(stockRows.length ? stockRows : [h('div', { class: 'cell muted', text: 'No materials yet.' })])), mform,
      h('div', { class: 'group-title', text: 'Garment costing' }), lines, button('Add a material line', addLine, 'cell cell-button st-add'), labor, button('Add a labor line', addLabor, 'cell cell-button st-add'),
      extra, button('Compare the three methods', () => { try { compute(); } catch (e) { S.ctx.toast(e.message); } }, 'cell cell-button st-compare'), result, ...await stockSection(S, () => TABS.costing(root, S)));
  },

  async orders(root, S) {
    const { store: st, role } = S, fin = ROLES[role].finance, orders = await st.list('order'), cfg = (await st.list('config')).find((c) => c.key === 'stages'), STAGES = cfg?.list ?? DEFAULT_STAGES;
    useStages(STAGES);
    const detail = h('div', { id: 'st-order-detail' }), redraw = () => TABS.orders(root, S);
    const orows = orders.map((o) => h('div', { class: 'cell st-order' }, h('span', { class: 'cell-label', text: `${o.number} · ${o.clientName} · ${o.garment}` }),
      select('stage', [...STAGES.map((s) => [s, s]), ...(STAGES.includes(o.stage) ? [] : [[o.stage, `${o.stage} (not in the list)`]])], o.stage, `${o.number} stage`), button('Details', () => orderDetail(S, o.id, detail, redraw, true), 'nav-text st-order-open')));
    orows.forEach((row, i) => row.querySelector('select').addEventListener('change', async (e) => { await st.update(orders[i].id, { stage: e.target.value }); S.ctx.toast(`${orders[i].number}: ${e.target.value}.`); }));
    const ordersGroup = group('Orders and their stage', ...(orows.length ? orows : [h('div', { class: 'cell muted', text: 'No orders yet.' })]));
    const sform = h('form', { class: 'st-form', id: 'st-stages-form' }, ...group('Production stages (one per line; the last is Delivered)', h('label', { class: 'cell' }, area('stages', STAGES.join('\n'), { rows: 6, 'aria-label': 'Production stages' })),
      button('Save the stages', async () => {
        const list = valuesOf(sform).stages.split('\n').map((x) => x.trim()).filter(Boolean);
        if (list.length < 2 || list.at(-1) !== 'Delivered') { S.ctx.toast('List at least two stages, ending with Delivered.'); return; }
        if (cfg) await st.update(cfg.id, { list }); else await st.create('config', { key: 'stages', list });
        await TABS.orders(root, S); S.ctx.toast('Stages saved.');
      }, 'cell cell-button st-stages-save')));
    if (S.shown.order) await orderDetail(S, S.shown.order, detail, redraw);
    root.replaceChildren(...ordersGroup, detail, ...(ROLES[role].manage ? [sform] : []), ...(fin ? await quotesSection(S, redraw) : []));
  },

  async money(root, S) {
    const st = S.store, all = await priced(st, await st.list('order')), orders = all.filter((o) => o.price), owed = await receivables(st, all);
    const pform = h('form', { class: 'st-form', id: 'st-pay-form' }, ...group('Record a payment', field('Order', select('order', orders.map((o) => [o.id, `${o.number} · ${o.clientName}`]), orders[0]?.id)),
      field('Amount (₱)', input('amount', { inputmode: 'decimal' })), field('Method', select('method', METHODS, 'cash')), field('Reference', input('ref')), field('Notes', input('notes')),
      button('Record payment', async () => {
        const v = valuesOf(pform);
        try {
          const a = amount(v.amount, 'The amount'), o = orders.find((x) => x.id === v.order);
          if (!o || cmp(a, ZERO) === 0) throw new Error('Choose the order and type the amount.');
          await st.create('payment', { order: o.number, orderId: o.id, amount: toJSON(a), method: v.method, ref: v.ref, notes: v.notes, date: today() }); await TABS.money(root, S); S.ctx.toast(`Recorded ${php(a)}.`);
        } catch (e) { S.ctx.toast(e.message); }
      })));
    const eform = h('form', { class: 'st-form', id: 'st-exp-form' }, ...group('Record an expense', field('Category', select('category', EXPENSES.map((c) => [c, c[0].toUpperCase() + c.slice(1)]), 'rent')),
      field('Amount (₱)', input('amount', { inputmode: 'decimal' })), field('Paid by', select('method', METHODS, 'cash')), field('What for', input('memo')),
      button('Record expense', async () => {
        const v = valuesOf(eform);
        try { const a = amount(v.amount, 'The amount'); await st.create('expense', { category: v.category, amount: toJSON(a), method: v.method, memo: v.memo, date: today() }); await TABS.money(root, S); S.ctx.toast(`Recorded ${php(a)}.`); } catch (e) { S.ctx.toast(e.message); }
      })));
    const ar = orders.map((o) => { const r = owed.get(o.id); return h('div', { class: 'cell st-ar' }, h('span', { class: 'cell-label', text: `${o.number} · ${o.clientName}` }), h('span', { class: 'cell-value muted', text: `${php(r.total)} · paid ${php(r.paid)} · ${php(r.balance)} left · ${r.status}` })); });
    const j = await journalOf(st), is = L.incomeStatement(j), bs = L.balanceSheet(j), cf = L.cashFlow(j), tb = L.trialBalance(j);
    const line = (t, v) => h('div', { class: 'cell' }, h('span', { class: 'cell-label', text: t }), h('span', { class: 'cell-value', text: v }));
    root.replaceChildren(pform, ...group('Accounts receivable', ...(ar.length ? ar : [h('div', { class: 'cell muted', text: 'No orders yet.' })])), eform,
      ...group('Income statement', line('Sales', php(is.sales)), line('Cost of materials and labor', php(is.cogs)), line('Gross profit', php(is.gross)), line('Operating expenses', php(is.expenses)), line('Net income', php(is.net))),
      ...group('Balance sheet', line('Assets', php(bs.assets)), line('Liabilities', php(bs.liabilities)), line('Equity and earnings', php(bs.equity)), line('Balanced', bs.balanced ? 'Yes' : 'No')),
      ...group('Cash flow', line('Money in', php(cf.inflow)), line('Money out', php(cf.outflow)), line('Net', php(cf.net))),
      h('p', { class: 'footnote', text: `Trial balance: debits ${php(tb.debit)}, credits ${php(tb.credit)}. ${L.ACCOUNTANT_NOTE} ${L.BIR_NOTE}` }), ...await payablesSection(S, () => TABS.money(root, S)), ...await growthSection(S, j, () => TABS.money(root, S)));
  },
};

/**
 * Show Studio tab `tab` in `root` for the app's current user. ctx: { user, toast(text), deliver(blob, name), token(), repo(),
 * refresh(): draw the tab on screen again, … }.
 */
export async function render(tab, root, ctx) {
  const s = await session(ctx), run = root.run = (root.run ?? 0) + 1;
  if (!can(s.role, tab)) { root.replaceChildren(h('p', { class: 'footnote', text: `${tab[0].toUpperCase()}${tab.slice(1)} is not for your role here (${ROLES[s.role].name}).` })); return; }
  const body = h('div', { class: 'st-body' }); // drawn aside, then put in place at once
  await TABS[tab](body, s);
  s.touch();
  const now = root.session === s && root.querySelector('.st-body');
  if (run !== root.run || (now && ctx.typing(root))) return; // drawn again meanwhile, or a form was begun while this was drawn: it stays
  if (now) now.replaceWith(body); else { root.session = s; root.replaceChildren(statusLine(s), body); }
}
/** The tabs the current user may open. */
export async function tabsFor(ctx) { return ROLES[(await session(ctx)).role].tabs; }
