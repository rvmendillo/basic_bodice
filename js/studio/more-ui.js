// More of the Studio's screens (story 11.0 §1B designs, §1D suppliers, §1G stock moves, §1H fittings, §1I QC, §1J
// actual costing, §2 reports, Phase 4 4A–4D): drawn into the tabs by ui.js. Stock moves are immutable events
// (inventory.js); every figure is derived (reports.js); money only for roles that hold the finance key.
import { php, fixed, toJSON, fromJSON, mul, add, sub, cmp, round, ZERO } from './money.js';
import { applyEvents, stockOf, valuation } from './inventory.js';
import { DEFAULT_RATES } from './costing.js';
import { ROLES } from './roles.js';
import { currentOf, profileOf } from './people.js';
import * as L from './ledger.js';
import * as Rp from './reports.js';
import { h, field, input, area, select, group, button, empty, valuesOf, changedIn, today, amount, paidAmount, pickImage, priced, receivables, orderIds, fromStock, stockState } from './kit.js';

const byDate = (a, b) => String(a.at ?? a.date).localeCompare(String(b.at ?? b.date));
export const STOCK_KINDS = Object.freeze([['purchase', 'Buy more'], ['withdrawal', 'Use for an order'], ['remnant', 'Remnant back to its batch'], ['wastage', 'Wastage or damage'], ['adjustment', 'Counted correction']]);
export const QC_ITEMS = Object.freeze([['fit', 'Fit'], ['seams', 'Seams'], ['zipper', 'Zipper'], ['lining', 'Lining'], ['hem', 'Hem'], ['embellishment', 'Embellishment secure'], ['finishing', 'Finishing'], ['pressing', 'Pressing'], ['appearance', 'Final appearance']]); // story 11.0 2E
export const METHODS = Object.freeze([['cash', 'Cash'], ['bank', 'Bank transfer'], ['gcash', 'GCash'], ['maya', 'Maya'], ['other', 'Other']]);
export const INQUIRY = Object.freeze([['new', 'New'], ['replied', 'Replied'], ['won', 'Became a client'], ['lost', 'Did not proceed']]);

// ---------- Costing: stock moves and suppliers ----------
/** Buy more, use for an order, remnants, wastage, corrections, and the suppliers. */
export async function stockSection(S, redraw) {
  const st = S.store, mats = await st.list('material'), raw = (await st.list('stock')).sort(byDate), orders = await st.list('order'), state = await stockState(st, orders), sups = await st.list('supplier');
  const batchesOf = (m) => [...state.batches.values()].filter((b) => b.material === m);
  const batch = select('batch', [], '', 'Batch');
  const fillBatches = (m) => batch.replaceChildren(h('option', { value: '' }, 'Oldest first (FIFO)'), ...batchesOf(m).map((b) => h('option', { value: b.id }, `${b.at}${b.lot ? ` · lot ${b.lot}` : ''} · ${fixed(b.left, 2)} left at ${php(b.price)}`)));
  const mat = select('material', mats.map((m) => [m.id, m.name]), mats[0]?.id, 'Material');
  mat.addEventListener('change', () => fillBatches(mat.value)); fillBatches(mats[0]?.id);
  const form = h('form', { class: 'st-form', id: 'st-stock-form' }, ...group('Stock moves', field('Material', mat), field('What happened', select('kind', STOCK_KINDS, 'purchase', 'Kind of stock move')), field('Batch', batch),
    field('Quantity (purchase units)', input('qty', { inputmode: 'decimal' })), field('Price per unit, when buying (₱)', input('price', { inputmode: 'decimal' })),
    field('Supplier, when buying', select('supplier', [['', '—'], ...sups.map((s) => [s.name, s.name])], '', 'Supplier')),
    field('For order', select('order', [['', '—'], ...orders.map((o) => [o.id, `${o.number} · ${o.clientName}`])], '', 'Order')),
    field('Wastage reason', select('reason', [['wastage', 'Cutting wastage'], ['damaged', 'Damaged'], ['unusable', 'Unusable']], 'wastage', 'Wastage reason')),
    h('label', { class: 'cell st-whole' }, h('input', { type: 'checkbox', name: 'fromStock' }), 'Damaged in storage (take it out of stock)'),
    h('label', { class: 'cell st-whole' }, h('input', { type: 'checkbox', name: 'onAccount' }), 'Bought on account (pay the supplier later)'), field('Note (needed for a correction)', input('note')),
    button('Record the stock move', async () => {
      const v = valuesOf(form);
      try {
        if (!v.material) throw new Error('Add a material first.');
        const qty = amount(v.qty, 'The quantity'), e = { id: crypto.randomUUID(), kind: v.kind, material: v.material, qty: toJSON(qty), at: today(), ...(v.batch ? { batch: v.batch } : {}), ...(v.order ? { order: orders.find((o) => o.id === v.order).number, orderId: v.order } : {}) };
        if (v.kind === 'purchase') { const price = amount(v.price, 'The price'); Object.assign(e, { batch: crypto.randomUUID(), price: toJSON(price), total: toJSON(round(mul(price, qty))), supplier: v.supplier }); } // what is paid or owed is whole centavos
        if (v.kind === 'withdrawal' && !v.order) throw new Error('Choose the order the material is for.');
        if (['remnant', 'wastage', 'adjustment'].includes(v.kind) && !v.batch) throw new Error('Choose the batch.');
        if (v.kind === 'wastage') Object.assign(e, { reason: v.reason, fromStock: v.fromStock });
        if (v.kind === 'adjustment') e.note = v.note;
        applyEvents([fromStock(e)], state); // refused here, as it would be anywhere: never below zero, never more than bought
        if (v.kind === 'purchase' && v.onAccount) e.method = 'account'; // posted to accounts payable, not cash
        await st.create('stock', e);
        if (e.method === 'account') await st.create('payable', { kind: 'bill', stock: e.id, supplier: v.supplier || 'Supplier', ref: '', owed: e.total, due: '', date: today() });
        await redraw(); S.ctx.toast(`${STOCK_KINDS.find(([k]) => k === v.kind)[1]}: recorded.`);
      } catch (err) { S.ctx.toast(err.message); }
    }, 'cell cell-button st-stock-record')));
  const what = (e) => `${e.at} · ${STOCK_KINDS.find(([k]) => k === e.kind)?.[1]} · ${mats.find((m) => m.id === e.material)?.name ?? ''}`;
  const moves = raw.slice(-8).reverse().map((e) => h('div', { class: 'cell st-move' }, h('span', { class: 'cell-label', text: what(e) }),
    h('span', { class: 'cell-value muted', text: `${fixed(fromJSON(e.qty), 2)}${e.order ? ` · ${e.order}` : ''}${e.total ? ` · ${php(fromJSON(e.total))}` : ''}` })));
  const sform = h('form', { class: 'st-form', id: 'st-supplier-form' }, ...group('New supplier', field('Name', input('name')), field('Contact', input('contact')), field('Rating (1–5)', select('rating', [['', '—'], ...[1, 2, 3, 4, 5].map((n) => [String(n), '★'.repeat(n)])], '', 'Rating')),
    field('Quality, reliability, availability', input('notes')),
    button('Add supplier', async () => { const v = valuesOf(sform); if (!v.name) { S.ctx.toast('Type the supplier\'s name.'); return; } await st.create('supplier', { ...v, rating: v.rating ? Number(v.rating) : null }); await redraw(); S.ctx.toast(`Added ${v.name}.`); }, 'cell cell-button st-supplier-add')));
  const check = state.problems.map(({ event: e, message }) => h('div', { class: 'cell st-stock-check' }, h('span', { class: 'cell-label', text: what(e) }), h('span', { class: 'cell-value muted', text: message })));
  return [...(check.length ? [...group('Stock moves to check', ...check), h('p', { class: 'footnote', text: 'Two devices used the same material before they synced: count it, then record a counted correction.' })] : []), form, ...group('Latest stock moves', ...(moves.length ? moves : [empty('None yet.')])), sform,
    ...group('Stock by material', ...(mats.length ? mats.map((m) => { const s = stockOf(state, m.id); return h('div', { class: 'cell' }, h('span', { class: 'cell-label', text: m.name }), h('span', { class: 'cell-value muted', text: `${fixed(s.qty, 2)} ${m.unit} · ${php(s.value)}` })); }) : [empty('No materials yet.')]))];
}

// ---------- Payments from clients ----------
const owes = (r) => cmp(r.balance, ZERO) > 0, methodName = (id) => METHODS.find(([k]) => k === id)?.[1] ?? id;
/** Receive a payment for order `o` (`r`: from receivables()): what is left, today and the way the last one came in are filled in, so one tap records it. */
async function payForm(S, o, r, done) {
  const st = S.store, last = (await st.list('payment')).sort((a, b) => a.created.localeCompare(b.created)).at(-1);
  const form = h('form', { class: 'st-form st-pay-form' }, field('Amount (₱)', input('amount', { inputmode: 'decimal', value: fixed(r.balance, 2) })), field('Date', input('date', { type: 'date', value: today() })),
    field('Method', select('method', METHODS, last?.method ?? 'cash')), field('Reference', input('ref')), field('Notes', input('notes')),
    button('Record payment', async () => {
      const v = valuesOf(form);
      try {
        const a = paidAmount(v.amount), left = sub(r.balance, a);
        if (cmp(left, ZERO) < 0 && !confirm(`${php(a)} is more than the ${php(r.balance)} left on this order. Record it?`)) return;
        await st.create('payment', { order: o.number, orderId: o.id, amount: toJSON(a), method: v.method, ref: v.ref, notes: v.notes, date: v.date || today() });
        S.shown.pay = null; await done();
        S.ctx.toast(`Recorded ${php(a)} from ${o.clientName}: ${cmp(left, ZERO) > 0 ? `${php(left)} left` : 'paid in full'}.`);
      } catch (e) { S.ctx.toast(e.message); }
    }, 'cell cell-button st-pay-record'));
  return form;
}
/**
 * What one order owes, as a row that starts with `label`; with money left, Receive payment opens its form under it, one at a
 * time. It stays open while the tab is drawn again (S.shown.pay). `done()`: draw the tab again, once a payment is recorded.
 */
export async function owedRow(S, o, r, label, done) {
  const row = h('div', { class: 'cell st-ar' }, h('span', { class: 'cell-label', text: label }), h('span', { class: 'cell-value muted', text: `${php(r.total)} · paid ${php(r.paid)} · ${php(r.balance)} left · ${r.status}` }));
  if (!owes(r)) return [row];
  const toggle = button('Receive payment', async () => {
    const mine = toggle.getAttribute('aria-expanded') === 'true';
    for (const f of document.querySelectorAll('.st-pay-form')) { f.previousElementSibling?.querySelector('.st-receive')?.setAttribute('aria-expanded', 'false'); f.remove(); }
    S.shown.pay = mine ? null : o.id;
    if (mine) return;
    const form = await payForm(S, o, r, done);
    row.after(form); toggle.setAttribute('aria-expanded', 'true'); form.scrollIntoView?.({ block: 'nearest' });
  }, 'nav-text st-receive');
  const open = S.shown.pay === o.id;
  toggle.setAttribute('aria-expanded', String(open)); row.append(toggle);
  return open ? [row, await payForm(S, o, r, done)] : [row];
}

// ---------- Orders: fittings, QC, labor and actual cost ----------
/** Order `id` is delivered. With money still owed (for a role that sees it), its page opens with Receive payment. */
export async function delivered(S, id, redraw) {
  const st = S.store, o = await st.update(id, { stage: 'Delivered', deliveredAt: today() });
  const all = ROLES[S.role].finance ? await priced(st, await st.list('order')) : [], r = (await receivables(st, all)).get(id), left = r && owes(r);
  if (left) S.shown.order = S.shown.pay = id;
  await redraw();
  if (left) document.querySelector('#st-order-detail .st-owed')?.scrollIntoView?.({ block: 'start' });
  S.ctx.toast(`${o.number} delivered.${left ? ` ${php(r.balance)} is still owed: record it when it is paid.` : ''}`);
}
/** One order's production: fittings, the QC checklist, labor logged and (with money) its payments and actual cost. `go`: bring it into view. */
export async function orderDetail(S, id, box, redraw, go = false) {
  const st = S.store, o = await st.get(id).catch(() => null), fin = ROLES[S.role].finance;
  S.shown.order = o && !o.archived ? id : null;
  if (!S.shown.order) { box.replaceChildren(); return; }
  const orders = await st.list('order'), idOf = orderIds(orders), its = async (type) => (await st.list(type)).filter((x) => idOf(x) === id), of = { order: o.number, orderId: id };
  const fits = (await its('fitting')).sort(byDate), qc = (await its('qc')).at(-1);
  const again = () => orderDetail(S, id, box, redraw);
  let fitPhoto = null;
  const fpicker = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': 'Fitting photo' });
  const fform = h('form', { class: 'st-form st-fit-form' }, ...group('Add a fitting', field('Date', input('date', { type: 'date', value: today() })), field('What was seen', input('notes')), field('Changes to make', input('changes')),
    field('Next appointment', input('next', { type: 'date' })),
    button('Add a photo', async () => { try { fitPhoto = await pickImage(fpicker); if (fitPhoto) S.ctx.toast('Photo ready: saved with the fitting (redrawn, encrypted).'); } catch (e) { S.ctx.toast(e.message); } }, 'cell cell-button st-fit-photo'),
    button('Save the fitting', async () => { const v = valuesOf(fform); if (!v.notes && !v.changes) { S.ctx.toast('Say what was seen or what to change.'); return; } await st.create('fitting', { ...of, client: o.client, ...v, image: fitPhoto }); await again(); S.ctx.toast('Fitting saved.'); }, 'cell cell-button st-fit-save')), fpicker);
  const qform = h('form', { class: 'st-form st-qc-form' }, ...group('Quality check', ...QC_ITEMS.map(([k, t]) => h('label', { class: 'cell st-whole' }, h('input', { type: 'checkbox', name: k, checked: !!qc?.items?.[k] }), t)),
    field('Notes', input('notes', { value: qc?.notes ?? '' })),
    button('Save the check', async () => {
      const v = valuesOf(qform), items = Object.fromEntries(QC_ITEMS.map(([k]) => [k, !!v[k]])), passed = Object.values(items).every(Boolean);
      await st.create('qc', { ...of, items, notes: v.notes, passed, date: today() });
      if (passed && o.stage === 'Quality inspection') await st.update(id, { stage: 'Ready for release' });
      await redraw(); S.ctx.toast(passed ? 'Passed: ready for release.' : 'Saved: not everything is checked yet.');
    }, 'cell cell-button st-qc-save')));
  const oform = h('form', { class: 'st-form st-order-form' }, ...group('Order', field('Delivery date', input('due', { type: 'date', value: o.due ?? '' })), field('Design references', input('refs', { value: o.refs ?? '' })),
    field('Construction notes', area('construction', o.construction ?? '')),
    button('Save the order', async () => { await st.update(id, changedIn(oform)); await again(); S.ctx.toast('Order saved.'); }, 'cell cell-button st-order-save'),
    button('Draft the pattern from the client\'s measurements', async () => {
      const sets = (await st.list('measurement')).filter((m) => m.client === o.client);
      if (!sets.length) { S.ctx.toast('Take the client\'s measurements first (Clients).'); return; }
      S.ctx.draft?.(o.clientName, currentOf(sets), await profileOf(S, o.client));
    }, 'cell cell-button st-order-draft')));
  const out = [h('h2', { class: 'st-h', text: `${o.number} · ${o.clientName} · ${o.garment}` }), h('p', { class: 'footnote', text: `Stage: ${o.stage}${o.deliveredAt ? ` · delivered ${o.deliveredAt}` : ''}${qc ? ` · QC ${qc.passed ? 'passed' : 'not passed yet'} (${qc.date})` : ''}` }),
    ...group(`Fittings (${fits.length})`, ...(fits.length ? fits.map((f) => h('div', { class: 'cell st-fit' }, f.image ? h('img', { class: 'st-design-img', src: f.image.url, alt: `Fitting ${f.date}` }) : null, h('span', { class: 'cell-label', text: f.date }),
      h('span', { class: 'cell-value muted', text: [f.notes, f.changes && `change: ${f.changes}`, f.next && `next ${f.next}`].filter(Boolean).join(' · ') }))) : [empty('None yet.')])),
    oform, fform, qform];
  if (o.stage !== 'Delivered') out.push(button('Delivered to the client', () => delivered(S, id, redraw), 'cell cell-button st-deliver'));
  if (fin) {
    const logs = (await its('costing')).filter((c) => c.kind === 'labor'), state = await stockState(st, orders);
    const q = (await st.list('quotation')).find((x) => (o.quotationId ? x.id === o.quotationId : x.number === o.quotation)); // the costing it was quoted from: materials and labor
    const all = await priced(st, orders), po = all.find((x) => x.id === id), r = (await receivables(st, all)).get(id);
    if (r) out.splice(2, 0, h('div', { class: 'st-owed' }, ...group('Payment', ...await owedRow(S, o, r, 'Agreed price', again), // what it owes comes first, under its name and stage
      ...r.pays.map((p) => h('div', { class: 'cell st-paid' }, h('span', { class: 'cell-label', text: p.date }), h('span', { class: 'cell-value muted', text: [php(fromJSON(p.amount)), methodName(p.method), p.ref, p.notes].filter(Boolean).join(' · ') }))))));
    const a = Rp.actualCost({ order: { ...o, price: po.price ? fromJSON(po.price) : '0' }, state, labor: logs.map((l) => ({ hours: fromJSON(l.hours), rate: fromJSON(l.rate) })),
      estimate: q?.inputs ? add(fromJSON(q.inputs.material), fromJSON(q.inputs.labor)) : null });
    const lform = h('form', { class: 'st-form st-labor-form' }, ...group('Log labor', field('Activity', select('activity', DEFAULT_RATES.map((r) => [r.id, `${r.name} (₱${fixed(r.rate, 0)}/h)`]), 'construction', 'Labor activity')), field('Hours', input('hours', { inputmode: 'decimal' })),
      button('Log the hours', async () => {
        const v = valuesOf(lform);
        try { const hrs = amount(v.hours, 'Hours'); if (!hrs.n) throw new Error('Type the hours.'); await st.create('costing', { ...of, kind: 'labor', activity: v.activity, hours: toJSON(hrs), rate: toJSON(DEFAULT_RATES.find((r) => r.id === v.activity).rate), date: today() }); await again(); S.ctx.toast('Hours logged.'); } catch (e) { S.ctx.toast(e.message); }
      }, 'cell cell-button st-labor-log')));
    const line = (t, v) => h('div', { class: 'cell' }, h('span', { class: 'cell-label', text: t }), h('span', { class: 'cell-value', text: v }));
    out.push(lform, ...group('Actual cost (for you only)', line('Materials used (net of remnants)', php(a.material)), line(`Labor, ${fixed(a.hours, 2)} h`, php(a.labor)), line('Actual cost', php(a.total)),
      line('Price agreed', php(a.price)), line('Profit', `${php(a.profit)}${a.margin ? ` · ${fixed(mul(a.margin, 100), 1)}% of the price` : ''}`),
      ...(a.estimate ? [line('Estimated cost (materials and labor)', php(a.estimate)), line('Over or under the estimate', php(a.diff))] : [])));
  }
  box.replaceChildren(...out);
  if (go) box.scrollIntoView?.({ block: 'nearest' });
}

// ---------- Clients: designs and relationships ----------
/** A client's designs (with a photo or sketch), their preferences and important dates, and their history. */
export async function clientExtras(S, c, again) {
  const st = S.store, fin = ROLES[S.role].finance, designs = (await st.list('design')).filter((d) => d.client === c.id), all = (await st.list('order')).filter((o) => o.client === c.id), orders = fin ? await priced(st, all) : all;
  const hist = Rp.clientHistory(c, { orders: orders.map((o) => ({ ...o, price: o.price ? fromJSON(o.price) : '0' })), designs });
  let image = null;
  const picker = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': 'Design photo or sketch' });
  const dform = h('form', { class: 'st-form st-design-form' }, ...group('New design', field('Design', input('name')), field('Fabric and colours', input('colours')), field('Notes', area('notes')),
    button('Add a photo or sketch', async () => { try { image = await pickImage(picker); if (image) S.ctx.toast('Photo ready: it is saved with the design (redrawn, encrypted).'); } catch (e) { S.ctx.toast(e.message); } }, 'cell cell-button st-design-photo'),
    button('Save the design', async () => { const v = valuesOf(dform); if (!v.name) { S.ctx.toast('Name the design.'); return; } await st.create('design', { client: c.id, ...v, image, date: today() }); await again(); S.ctx.toast(`Design ${v.name} saved.`); }, 'cell cell-button st-design-save')), picker);
  const crm = h('form', { class: 'st-form st-crm-form' }, ...group('Preferences and important dates', field('Preferred colours', input('colours', { value: c.colours ?? '' })), field('Important dates', input('dates', { value: c.dates ?? '', placeholder: 'birthday 3 May; wedding 14 Feb' })),
    button('Save', async () => { await st.update(c.id, changedIn(crm)); await again(); S.ctx.toast('Saved.'); }, 'cell cell-button st-crm-save')));
  return [...group(`Designs (${designs.length})`, ...(designs.length ? designs.map((d) => h('div', { class: 'cell st-design' }, d.image ? h('img', { class: 'st-design-img', src: d.image.url, alt: d.name }) : null,
    h('span', { class: 'cell-label', text: d.name }), h('span', { class: 'cell-value muted', text: [d.colours, d.notes].filter(Boolean).join(' · ') }))) : [empty('None yet.')])), dform, crm,
  ...group(`History: ${hist.orders.length} order${hist.orders.length === 1 ? '' : 's'}${hist.repeat ? ' · a repeat client' : ''}${fin ? ` · ${php(hist.spent)}` : ''}`,
    ...(hist.orders.length ? hist.orders.map((o) => h('div', { class: 'cell' }, h('span', { class: 'cell-label', text: `${o.number} · ${o.garment}` }), h('span', { class: 'cell-value muted', text: `${o.date} · ${o.stage}` }))) : [empty('No orders yet.')]))];
}

// ---------- Money: reports, suppliers, exports, marketing ----------
/** Reports and growth for roles with money: monthly figures, best sellers, fabrics, production, suppliers, CSV, marketing. */
export async function growthSection(S, journal, redraw) {
  const st = S.store, all = await priced(st, await st.list('order')), orders = all.filter((o) => o.price), idOf = orderIds(all), owed = await receivables(st, all), pays = await st.list('payment'), exps = await st.list('expense'), mats = await st.list('material');
  const stock = (await st.list('stock')).sort(byDate), state = await stockState(st, all);
  const money = (xs, k) => xs.map((x) => ({ ...x, [k]: fromJSON(x[k]) }));
  const line = (t, v) => h('div', { class: 'cell' }, h('span', { class: 'cell-label', text: t }), h('span', { class: 'cell-value muted', text: v }));
  const months = Rp.monthly({ orders: money(orders, 'price'), payments: money(pays, 'amount'), expenses: money(exps, 'amount') });
  const best = Rp.bestSellers(money(orders, 'price')), used = Rp.mostUsed(state, mats), rep = Rp.repeatRate(orders), prod = Rp.production(orders, (await st.list('config')).find((c) => c.key === 'stages')?.list ?? STAGES_ALL);
  const sups = Rp.supplierComparison({ purchases: stock.filter((e) => e.kind === 'purchase').map((e) => ({ ...e, price: fromJSON(e.price), total: fromJSON(e.total) })), materials: mats, suppliers: await st.list('supplier') });
  const save = (rows, name) => { S.ctx.deliver(new Blob([rows], { type: 'text/csv' }), name); S.ctx.toast(`${name} saved: it is not encrypted, so keep it safe.`); };
  const camps = await st.list('campaign'), inqs = await st.list('inquiry');
  const cform = h('form', { class: 'st-form', id: 'st-campaign-form' }, ...group('New campaign', field('Name', input('name')), field('Channel', input('channel', { placeholder: 'Facebook, Instagram, bridal fair…' })), field('Plan and offer', input('notes')),
    button('Add campaign', async () => { const v = valuesOf(cform); if (!v.name) { S.ctx.toast('Name the campaign.'); return; } await st.create('campaign', { ...v, start: today() }); await redraw(); S.ctx.toast(`Campaign ${v.name} added.`); }, 'cell cell-button st-campaign-add')));
  const iform = h('form', { class: 'st-form', id: 'st-inquiry-form' }, ...group('New inquiry', field('Name', input('name')), field('Contact', input('contact')), field('Asked about', input('message')),
    field('From campaign', select('campaign', [['', '—'], ...camps.map((c) => [c.id, c.name])], '', 'Campaign')),
    button('Add inquiry', async () => { const v = valuesOf(iform); if (!v.name) { S.ctx.toast('Type who asked.'); return; } await st.create('inquiry', { ...v, status: 'new', date: today() }); await redraw(); S.ctx.toast('Inquiry added.'); }, 'cell cell-button st-inquiry-add')));
  const irows = inqs.map((i) => {
    const s = select('status', INQUIRY, i.status, `Status of ${i.name}`);
    s.addEventListener('change', async () => {
      await st.update(i.id, { status: s.value });
      if (s.value === 'won' && !i.client) { const c = await st.create('client', { name: i.name, phone: i.contact, notes: i.message, created: today() }); await st.update(i.id, { client: c.id }); await redraw(); S.ctx.toast(`${i.name} is now a client.`); } else { await redraw(); S.ctx.toast(`${i.name}: ${INQUIRY.find(([k]) => k === s.value)[1]}.`); }
    });
    return h('div', { class: 'cell st-inquiry' }, h('span', { class: 'cell-label', text: `${i.name}${i.message ? ` · ${i.message}` : ''}` }), s);
  });
  return [h('h2', { class: 'st-h', text: 'Reports and growth' }),
    ...group('By month', ...(months.length ? months.map((m) => line(m.month, `sales ${php(m.sales)} · received ${php(m.received)} · expenses ${php(m.expenses)} · net cash ${php(m.net)}`)) : [empty('Nothing yet.')])),
    ...group('Sales and expenses by category', ...Rp.expensesBy(money(exps, 'amount')).map((e) => line(`Expenses: ${e.category}`, php(e.amount))), line('Inventory value at batch cost', php(valuation(state)))),
    ...group('Profitability by garment type', ...(orders.length ? Rp.profitability(money(orders, 'price'), state, (await st.list('costing')).filter((c) => c.kind === 'labor').map((l) => ({ order: idOf(l), hours: fromJSON(l.hours), rate: fromJSON(l.rate) })))
      .map((p) => line(p.name, `${p.orders} · sales ${php(p.sales)} · cost ${php(p.cost)} · profit ${php(p.profit)}`)) : [empty('No orders yet.')])),
    ...group('Best sellers', ...(best.length ? best.slice(0, 5).map((b) => line(b.name, `${b.count} · ${php(b.sales)}`)) : [empty('No orders yet.')])),
    ...group('Most used materials', ...(used.length ? used.slice(0, 5).map((u) => line(u.name, `${fixed(u.qty, 2)} · ${php(u.cost)}`)) : [empty('No material used yet.')])),
    ...group('Production', line('Active', String(prod.active)), line('Delivered', String(prod.delivered)), line('Average days to deliver', prod.avgDays == null ? '—' : String(prod.avgDays)),
      line('Repeat clients', rep.rate ? `${rep.repeat} of ${rep.clients} (${fixed(mul(rep.rate, 100), 0)}%)` : '—')),
    ...group('Suppliers side by side', ...(sups.length ? sups.map((s) => line(`${s.name}${s.rating ? ` ${'★'.repeat(s.rating)}` : ''}`, `${s.purchases} purchase${s.purchases === 1 ? '' : 's'} · ${php(s.spent)}${s.last ? ` · last ${s.last}` : ''}${s.prices.length ? ` · ${s.prices.map((p) => `${p.material} ${php(p.price)}/${p.unit}`).join(', ')}` : ''}${s.notes ? ` · ${s.notes}` : ''}`)) : [empty('No suppliers yet.')])),
    ...group('Export for your accountant (CSV)', button('Journal', () => save(Rp.journalCsv(journal, L.CHART), `tdr-journal-${today()}.csv`), 'cell cell-button st-csv-journal'),
      button('Orders and payments', () => save(Rp.csv([['order', 'client', 'garment', 'date', 'stage', 'price', 'paid'], ...orders.map((o) => [o.number, o.clientName, o.garment, o.date, o.stage, fixed(fromJSON(o.price), 2), fixed(owed.get(o.id).paid, 2)])]), `tdr-orders-${today()}.csv`), 'cell cell-button st-csv-orders'),
      button('Expenses', () => save(Rp.csv([['date', 'category', 'amount', 'paid by', 'memo'], ...exps.map((e) => [e.date, e.category, fixed(fromJSON(e.amount), 2), e.method, e.memo])]), `tdr-expenses-${today()}.csv`), 'cell cell-button st-csv-expenses')),
    cform, ...group('Campaigns', ...(camps.length ? Rp.campaignResults(camps, inqs).map((c) => line(c.name, `${c.inquiries} inquir${c.inquiries === 1 ? 'y' : 'ies'} · ${c.won} became clients`)) : [empty('None yet.')])),
    iform, ...group('Inquiries', ...(irows.length ? irows : [empty('None yet.')])),
    h('p', { class: 'footnote', text: 'Messenger: share quotations through the share sheet; replying to Messenger from here comes later (Phase 4E).' })];
}
let STAGES_ALL = [];
/** The order stages, from ui.js (one list). */
export const useStages = (s) => { STAGES_ALL = s; };

// ---------- Money: payables (§3C) ----------
/** Supplier bills and payments to them, with balance and status. */
export async function payablesSection(S, redraw) {
  const st = S.store, rows = await st.list('payable'), bills = rows.filter((r) => r.kind === 'bill'), pays = rows.filter((r) => r.kind === 'pay'), sups = await st.list('supplier');
  const ap = Rp.payables(bills.map((b) => ({ ...b, owed: fromJSON(b.owed) })), pays.map((p) => ({ ...p, amount: fromJSON(p.amount) })), today());
  const bform = h('form', { class: 'st-form', id: 'st-bill-form' }, ...group('A supplier bill', field('Supplier', select('supplier', [['', '—'], ...sups.map((x) => [x.name, x.name])], '', 'Supplier')), field('Invoice or reference', input('ref')),
    field('Amount owed (₱)', input('owed', { inputmode: 'decimal' })), field('Due date', input('due', { type: 'date' })),
    button('Record the bill', async () => {
      const v = valuesOf(bform);
      try { if (!v.supplier) throw new Error('Choose the supplier.'); const a = paidAmount(v.owed); await st.create('payable', { kind: 'bill', supplier: v.supplier, ref: v.ref, owed: toJSON(a), due: v.due, date: today() }); await redraw(); S.ctx.toast(`Bill from ${v.supplier} recorded.`); } catch (e) { S.ctx.toast(e.message); }
    }, 'cell cell-button st-bill-add')));
  const open = ap.filter((x) => x.status !== 'paid');
  const pform = h('form', { class: 'st-form', id: 'st-billpay-form' }, ...group('Pay a supplier', field('Bill', select('bill', open.map((x) => [x.id, `${x.supplier}${x.ref ? ` · ${x.ref}` : ''} · ${php(x.balance)} left`]), open[0]?.id, 'Bill')),
    field('Amount (₱)', input('amount', { inputmode: 'decimal' })), field('Paid by', select('method', METHODS, 'cash', 'Paid by')),
    button('Record the payment', async () => {
      const v = valuesOf(pform);
      try {
        const bill = ap.find((x) => x.id === v.bill);
        if (!bill) throw new Error('Choose the bill.');
        const a = paidAmount(v.amount);
        if (cmp(a, bill.balance) > 0) throw new Error(`That is more than the ${php(bill.balance)} left.`);
        await st.create('payable', { kind: 'pay', bill: bill.id, amount: toJSON(a), method: v.method, date: today() }); await redraw(); S.ctx.toast(`Paid ${php(a)} to ${bill.supplier}.`);
      } catch (e) { S.ctx.toast(e.message); }
    }, 'cell cell-button st-billpay-add')));
  return [bform, pform, ...group('Payables', ...(ap.length ? ap.map((x) => h('div', { class: 'cell st-ap' }, h('span', { class: 'cell-label', text: `${x.supplier}${x.ref ? ` · ${x.ref}` : ''}${x.due ? ` · due ${x.due}` : ''}` }),
    h('span', { class: 'cell-value muted', text: `${php(x.owed)} · paid ${php(x.paid)} · ${php(x.balance)} left · ${x.status}` }))) : [empty('No bills.')]))];
}
