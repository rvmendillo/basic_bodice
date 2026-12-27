// The Studio's screens (story 11.0): Today, Clients, Costing, Orders and Money, loaded on demand when the Studio
// layout opens. Built from DOM nodes (never HTML strings). Everything is kept in the encrypted store (store.js);
// money is exact (money.js); each role sees only its tabs, and prices and costs only with finance access (roles.js).
import { R, php, fixed, toJSON, fromJSON, sum, cmp, mul, ZERO } from './money.js';
import { purchaseUnit, UNITS } from './units.js';
import { materialLine, laborTotal, priceMethods, DEFAULT_RATES, DEFAULTS } from './costing.js';
import { applyEvents, stockOf, lowStock } from './inventory.js';
import { openStore, idbBackend, newScopeKey } from './store.js';
import { ROLES, can } from './roles.js';
import * as L from './ledger.js';
import { quotationPdf, quoteNumber, DEFAULT_TERMS } from './quote.js';

// ---------- small DOM helpers ----------
const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter((x) => x != null && x !== false).map((x) => (typeof x === 'string' ? document.createTextNode(x) : x)));
  return e;
};
const field = (label, input) => h('label', { class: 'cell' }, h('span', { class: 'cell-label', text: label }), input);
const input = (name, props = {}) => h('input', { name, type: 'text', autocomplete: 'off', ...props });
const select = (name, options, value, label = null) => h('select', { name, 'aria-label': label }, ...options.map(([v, t]) => h('option', { value: v, selected: v === value }, t)));
const group = (title, ...cells) => [title ? h('div', { class: 'group-title', text: title }) : null, h('div', { class: 'group' }, ...cells)];
const button = (text, onclick, cls = 'cell cell-button') => h('button', { class: cls, type: 'button', onclick }, text);
const valuesOf = (root) => Object.fromEntries([...root.querySelectorAll('[name]')].map((x) => [x.name, x.type === 'checkbox' ? x.checked : x.value.trim()]));
const today = () => new Date().toISOString().slice(0, 10);
/** A typed amount as an exact value ("1,250.50" → 2501/2); refused when not a number or negative. */
export function amount(s, what = 'An amount') {
  let r;
  try { r = R(String(s || '0')); } catch { throw new Error(`${what}: type a number.`); }
  if (cmp(r, ZERO) < 0) throw new Error(`${what} cannot be negative.`);
  return r;
}

// ---------- measurement fields (story 11.0 §1C), with the drafting's own where they are the same ----------
export const MEASURES = Object.freeze([
  ['bust', 'Bust'], ['highBust', 'High bust'], ['underbust', 'Underbust'], ['waist', 'Waist'], ['shoulderWidth', 'Shoulder width'], ['shoulderToBust', 'Shoulder to bust'],
  ['shoulderToWaist', 'Shoulder to waist'], ['backWidth', 'Back width'], ['frontWidth', 'Front width'], ['armholeDepth', 'Armhole depth'], ['neck', 'Neck'],
  ['sleeveLength', 'Sleeve length'], ['upperArm', 'Upper arm'], ['wrist', 'Wrist'], ['highHip', 'High hip'], ['hip', 'Full hip'], ['waistToHip', 'Waist to hip'],
  ['waistToKnee', 'Waist to knee'], ['waistToFloor', 'Waist to floor'], ['crotchDepth', 'Crotch depth'], ['inseam', 'Inseam'], ['outseam', 'Outseam'],
  ['thigh', 'Thigh'], ['knee', 'Knee'], ['hemCirc', 'Hem circumference'],
]);
export const STAGES = Object.freeze(['Design approval', 'Pattern drafting', 'Toile/mock-up', 'Fitting', 'Pattern adjustment', 'Fabric cutting', 'Construction', 'Embellishment', 'Final fitting', 'Finishing', 'Quality inspection', 'Ready for release', 'Delivered']);
export const CATEGORIES = Object.freeze(['Chiffon', 'Organza', 'Duchess satin', 'Silk charmeuse', 'Crepe', 'Tulle', 'Mesh', 'Lace', 'Lining', 'Coutil', 'Gina fabric', 'Other fabric', 'Zipper', 'Buttons', 'Eyelets', 'Hooks', 'Boning', 'Horsehair braid', 'Elastic', 'Bias tape', 'Thread', 'Beads', 'Pearls', 'Rhinestones', 'Sequins', 'Embroidery appliqués', 'Other accessory']);
export const METHODS = Object.freeze([['cash', 'Cash'], ['bank', 'Bank transfer'], ['gcash', 'GCash'], ['maya', 'Maya'], ['other', 'Other']]);
export const EXPENSES = Object.freeze(Object.keys(L.EXPENSE_ACCOUNT));

// ---------- the keys and the store ----------
/** This device's Studio keys, made once and kept in IndexedDB (`bodice-studio-keys`); null where there is none. */
async function localKeys(idb = globalThis.indexedDB) {
  const req = (r) => new Promise((ok, no) => { r.onsuccess = r.onerror = () => (r.error ? no(r.error) : ok(r.result)); });
  const open = idb.open('bodice-studio-keys', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('k');
  const db = await req(open);
  try {
    let keys = await req(db.transaction('k').objectStore('k').get('keys'));
    if (!keys) { keys = { studio: await newScopeKey(), finance: await newScopeKey() }; await req(db.transaction('k', 'readwrite').objectStore('k').put(keys, 'keys')); }
    return keys;
  } finally { db.close(); }
}
const ROLES_KEY = 'bodice-studio-roles';
/** Roles of the app's users: the first to open the Studio is the owner. */
export function rolesFor(user, storage = globalThis.localStorage) {
  const roles = JSON.parse(storage.getItem(ROLES_KEY) ?? '{}');
  if (!Object.values(roles).includes('owner')) { roles[user] = 'owner'; storage.setItem(ROLES_KEY, JSON.stringify(roles)); }
  return roles;
}

let S = null; // { store, role, user, ctx }
async function boot(ctx) {
  if (S) return S;
  const user = ctx.user || 'owner', roles = rolesFor(user), role = roles[user] ?? 'seamstress', keys = await localKeys();
  // a role without finance access is not given the finance key, even on this device
  S = { store: openStore({ backend: idbBackend(), keys: ROLES[role].finance ? keys : { studio: keys.studio }, user, device: 'this' }), role, user, roles, ctx };
  return S;
}

// ---------- data, derived ----------
async function stockState(st) {
  const evs = (await st.list('stock')).map((e) => ({ ...e, qty: fromJSON(e.qty), ...(e.price ? { price: fromJSON(e.price) } : {}) }));
  return applyEvents(evs.sort((a, b) => String(a.at).localeCompare(String(b.at))));
}
async function journalOf(st) {
  const out = [];
  for (const p of await st.list('stock')) if (p.kind === 'purchase') out.push(L.postPurchase({ id: p.id, date: p.at, amount: fromJSON(p.total), method: p.method || 'cash' }));
  for (const o of await st.list('order')) out.push(L.postSale({ id: o.id, date: o.date, order: o.number, amount: fromJSON(o.price) }));
  for (const p of await st.list('payment')) out.push(L.postPayment({ id: p.id, date: p.date, order: p.order, amount: fromJSON(p.amount), method: p.method }));
  for (const e of await st.list('expense')) out.push(L.postExpense({ id: e.id, date: e.date, amount: fromJSON(e.amount), category: e.category, method: e.method, memo: e.memo }));
  return out;
}

// ---------- the tabs ----------
const TABS = {
  async today(root, { store: st, role }) {
    const fin = ROLES[role].finance, clients = await st.list('client'), orders = await st.list('order');
    const active = orders.filter((o) => o.stage !== 'Delivered');
    const cards = [['Active clients', clients.length], ['Active garment projects', active.length]];
    if (fin) {
      const quotes = await st.list('quotation'), state = await stockState(st), mats = await st.list('material');
      const pays = await st.list('payment'), owed = sum(orders.map((o) => L.receivable({ total: fromJSON(o.price), payments: pays.filter((p) => p.order === o.number).map((p) => ({ amount: fromJSON(p.amount) })) }).balance));
      cards.push(['Current quotations', quotes.filter((q) => !q.approved).length], ['Pending approvals', quotes.filter((q) => !q.approved && !q.declined).length],
        ['Materials running low', lowStock(state, mats).length], ['Recent purchases', (await st.list('stock')).filter((e) => e.kind === 'purchase').length], ['Outstanding balances', php(owed)]);
    }
    root.replaceChildren(h('div', { class: 'st-cards' }, ...cards.map(([t, v]) => h('div', { class: 'st-card' }, h('div', { class: 'st-card-v', text: String(v) }), h('div', { class: 'st-card-t', text: t })))),
      h('p', { class: 'footnote', text: `Signed in as ${ROLES[role].name}. Everything here is encrypted on this device.` }));
  },

  async clients(root, { store: st }) {
    const list = h('div', { class: 'group', id: 'st-client-list' });
    const draw = async () => {
      const cs = await st.list('client');
      list.replaceChildren(...(cs.length ? cs.map((c) => button(`${c.name}${c.phone ? ` · ${c.phone}` : ''}`, () => openClient(c.id), 'cell cell-button st-client')) : [h('div', { class: 'cell muted', text: 'No clients yet.' })]));
    };
    const form = h('form', { class: 'st-form', id: 'st-client-form' }, ...group('New client', field('Full name', input('name', { required: true })), field('Contact number', input('phone', { inputmode: 'tel' })),
      field('Email', input('email', { inputmode: 'email' })), field('Address (optional)', input('address')), field('Design preferences', input('prefs')), field('Notes', input('notes')),
      button('Add client', async () => {
        const v = valuesOf(form);
        if (!v.name) { S.ctx.toast('Type the client\'s name.'); return; }
        await st.create('client', { ...v, created: today() }); form.reset(); await draw(); S.ctx.toast(`Added ${v.name}.`);
      })));
    const detail = h('div', { id: 'st-client-detail' });
    async function openClient(id) {
      const c = await st.get(id), sets = (await st.list('measurement')).filter((m) => m.client === id).sort((a, b) => b.date.localeCompare(a.date));
      const mform = h('form', { class: 'st-form' }, ...group(`New measurements for ${c.name}`, field('Unit', select('unit', [['in', 'Inches'], ['cm', 'Centimetres']], 'in')),
        ...MEASURES.map(([k, t]) => field(t, input(k, { inputmode: 'decimal' }))), field('Custom (name = value; …)', input('custom')),
        button('Save these measurements', async () => {
          const v = valuesOf(mform), values = {};
          for (const [k] of MEASURES) if (v[k]) values[k] = toJSON(amount(v[k], 'A measurement'));
          for (const kv of (v.custom || '').split(';').map((x) => x.trim()).filter(Boolean)) { const [n, val] = kv.split('=').map((x) => x.trim()); if (n && val) values[`custom:${n}`] = toJSON(amount(val, n)); }
          await st.create('measurement', { client: id, date: today(), unit: v.unit, values }); S.ctx.toast('Measurements saved; the earlier sets are kept.'); await openClient(id);
        })));
      detail.replaceChildren(h('h2', { class: 'st-h', text: c.name }), h('p', { class: 'footnote', text: [c.phone, c.email, c.address, c.prefs, c.notes].filter(Boolean).join(' · ') }),
        ...group(`Measurement history (${sets.length})`, ...(sets.length ? sets.map((m) => h('div', { class: 'cell st-mset' }, h('span', { class: 'cell-label', text: m.date }),
          h('span', { class: 'cell-value muted', text: Object.entries(m.values).map(([k, x]) => `${MEASURES.find(([q]) => q === k)?.[1] ?? k.replace('custom:', '')} ${fixed(fromJSON(x), 2)}${m.unit === 'cm' ? ' cm' : '"'}`).join(', ') }))) : [h('div', { class: 'cell muted', text: 'None yet.' })])),
        mform, button('Archive this client', async () => { if (!confirm(`Archive ${c.name}? Undo is in Clients › Archived.`)) return; await st.archive(id); detail.replaceChildren(); await draw(); }, 'cell cell-button danger'));
      detail.scrollIntoView?.({ block: 'nearest' });
    }
    root.replaceChildren(form, ...group('Clients', list), detail);
    await draw();
  },

  async costing(root, { store: st }) {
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
          S.ctx.toast(`Added ${v.name}.`); await TABS.costing(root, S);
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
      const n = (await st.list('quotation')).length + 1, q = { number: quoteNumber(new Date().getFullYear(), n), date: today(), client: client.id, clientName: client.name, garment: ex.garment || 'Custom garment',
        method: m.id, price: toJSON(m.price), inputs: { material: toJSON(last.material), labor: toJSON(last.labor.cost), hours: toJSON(last.labor.hours), other: ex.other, overhead: ex.overhead, profit: ex.profit }, terms: { ...DEFAULT_TERMS }, services: ['Pattern drafted to measure'], completion: '' };
      await st.create('quotation', q);
      S.ctx.toast(`Quotation ${q.number} saved (${m.name}).`);
      S.ctx.deliver(new Blob([quotationPdf({ ...q, price: m.price, client: { name: client.name }, completion: q.completion || 'to be agreed' })], { type: 'application/pdf' }), `${q.number}.pdf`); // the price exact, not its stored text
    };
    addLine(); addLabor();
    root.replaceChildren(...group('Materials in stock', ...(stockRows.length ? stockRows : [h('div', { class: 'cell muted', text: 'No materials yet.' })])), mform,
      h('div', { class: 'group-title', text: 'Garment costing' }), lines, button('Add a material line', addLine, 'cell cell-button st-add'), labor, button('Add a labor line', addLabor, 'cell cell-button st-add'),
      extra, button('Compare the three methods', () => { try { compute(); } catch (e) { S.ctx.toast(e.message); } }, 'cell cell-button st-compare'), result);
  },

  async orders(root, { store: st, role }) {
    const fin = ROLES[role].finance, quotes = fin ? await st.list('quotation') : [], orders = await st.list('order');
    const qrows = quotes.filter((q) => !q.approved).map((q) => h('div', { class: 'cell' }, h('span', { class: 'cell-label', text: `${q.number} · ${q.clientName}` }), h('span', { class: 'cell-value muted', text: php(fromJSON(q.price)) }),
      button('Approved: make the order', async () => {
        await st.update(q.id, { approved: today() });
        await st.create('order', { number: q.number.replace(/^Q/, 'O').replace(/-r\d+$/, ''), quotation: q.number, client: q.client, clientName: q.clientName, garment: q.garment, price: q.price, date: today(), stage: STAGES[0] });
        await TABS.orders(root, S);
      }, 'nav-text')));
    const orows = orders.map((o) => h('div', { class: 'cell st-order' }, h('span', { class: 'cell-label', text: `${o.number} · ${o.clientName} · ${o.garment}` }),
      select('stage', STAGES.map((s) => [s, s]), o.stage, `${o.number} stage`)));
    orows.forEach((row, i) => row.querySelector('select').addEventListener('change', async (e) => { await st.update(orders[i].id, { stage: e.target.value }); S.ctx.toast(`${orders[i].number}: ${e.target.value}.`); }));
    root.replaceChildren(...(fin ? group('Quotations waiting for approval', ...(qrows.length ? qrows : [h('div', { class: 'cell muted', text: 'None.' })])) : []),
      ...group('Orders and their stage', ...(orows.length ? orows : [h('div', { class: 'cell muted', text: 'No orders yet.' })])));
  },

  async money(root, { store: st }) {
    const orders = await st.list('order'), pays = await st.list('payment');
    const pform = h('form', { class: 'st-form', id: 'st-pay-form' }, ...group('Record a payment', field('Order', select('order', orders.map((o) => [o.number, `${o.number} · ${o.clientName}`]), orders[0]?.number)),
      field('Amount (₱)', input('amount', { inputmode: 'decimal' })), field('Method', select('method', METHODS, 'cash')), field('Reference', input('ref')), field('Notes', input('notes')),
      button('Record payment', async () => {
        const v = valuesOf(pform);
        try {
          const a = amount(v.amount, 'The amount');
          if (!v.order || cmp(a, ZERO) === 0) throw new Error('Choose the order and type the amount.');
          await st.create('payment', { order: v.order, amount: toJSON(a), method: v.method, ref: v.ref, notes: v.notes, date: today() }); S.ctx.toast(`Recorded ${php(a)}.`); await TABS.money(root, S);
        } catch (e) { S.ctx.toast(e.message); }
      })));
    const eform = h('form', { class: 'st-form', id: 'st-exp-form' }, ...group('Record an expense', field('Category', select('category', EXPENSES.map((c) => [c, c[0].toUpperCase() + c.slice(1)]), 'rent')),
      field('Amount (₱)', input('amount', { inputmode: 'decimal' })), field('Paid by', select('method', METHODS, 'cash')), field('What for', input('memo')),
      button('Record expense', async () => {
        const v = valuesOf(eform);
        try { const a = amount(v.amount, 'The amount'); await st.create('expense', { category: v.category, amount: toJSON(a), method: v.method, memo: v.memo, date: today() }); S.ctx.toast(`Recorded ${php(a)}.`); await TABS.money(root, S); } catch (e) { S.ctx.toast(e.message); }
      })));
    const ar = orders.map((o) => { const r = L.receivable({ total: fromJSON(o.price), payments: pays.filter((p) => p.order === o.number).map((p) => ({ amount: fromJSON(p.amount) })) }); return h('div', { class: 'cell st-ar' }, h('span', { class: 'cell-label', text: `${o.number} · ${o.clientName}` }), h('span', { class: 'cell-value muted', text: `${php(r.total)} · paid ${php(r.paid)} · ${php(r.balance)} left · ${r.status}` })); });
    const j = await journalOf(st), is = L.incomeStatement(j), bs = L.balanceSheet(j), cf = L.cashFlow(j), tb = L.trialBalance(j);
    const line = (t, v) => h('div', { class: 'cell' }, h('span', { class: 'cell-label', text: t }), h('span', { class: 'cell-value', text: v }));
    root.replaceChildren(pform, ...group('Accounts receivable', ...(ar.length ? ar : [h('div', { class: 'cell muted', text: 'No orders yet.' })])), eform,
      ...group('Income statement', line('Sales', php(is.sales)), line('Cost of materials and labor', php(is.cogs)), line('Gross profit', php(is.gross)), line('Operating expenses', php(is.expenses)), line('Net income', php(is.net))),
      ...group('Balance sheet', line('Assets', php(bs.assets)), line('Liabilities', php(bs.liabilities)), line('Equity and earnings', php(bs.equity)), line('Balanced', bs.balanced ? 'Yes' : 'No')),
      ...group('Cash flow', line('Money in', php(cf.inflow)), line('Money out', php(cf.outflow)), line('Net', php(cf.net))),
      h('p', { class: 'footnote', text: `Trial balance: debits ${php(tb.debit)}, credits ${php(tb.credit)}. ${L.ACCOUNTANT_NOTE} ${L.BIR_NOTE}` }));
  },
};

/** Show Studio tab `tab` in `root` for the app's current user. ctx: { user, toast(text), deliver(blob, name) }. */
export async function render(tab, root, ctx) {
  const s = await boot(ctx);
  s.ctx = ctx;
  if (!can(s.role, tab)) { root.replaceChildren(h('p', { class: 'footnote', text: `${ROLES[s.role].name}s do not open ${tab}.` })); return; }
  await TABS[tab](root, s);
}
/** The tabs the current user may open. */
export async function tabsFor(ctx) { return ROLES[(await boot(ctx)).role].tabs; }
