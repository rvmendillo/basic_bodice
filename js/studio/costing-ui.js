// Garment costing (story 11.0 §1I–J, 11.2; spec studio-costing): what a garment takes in materials and labor, and what to
// charge for it, three ways side by side, worked out while typing, each with how it is made up. A costing can be kept, opened
// again and quoted. Rates and percentages: settings-ui.js.
import { php, fixed, short, amount, toJSON, fromJSON, mul, cmp, ZERO } from './money.js';
import { costSheet, breakdownOf } from './costing.js';
import { costFrom, stockOf, batchesOf } from './inventory.js';
import { UNITS, unitOf, unitsFor, amountOf } from './units.js';
import { readPricing } from './settings.js';
import { createQuote, fromDesign } from './versions.js';
import { nameOf } from './stock-ui.js';
import { table, byPeriod, byWho } from './table.js';
import { draftFor, offered, needLine } from './draft-ui.js';
import { today, clientOptions, h, say, field, input, area, select, suggest, check, section, to, adds, page, note, button, valuesOf, need, here, shut, earlier, archived, archiveButton, lines, shortDay } from './kit.js';

/** Whether a new costing is half typed. */
const begun = (S) => [...document.querySelectorAll('[data-k="sheet:new"]')].some((el) => S.ctx.typing(el));
export function costings(S, D) {
  const rows = D.live('costing').filter((c) => c.kind === 'sheet').map((c) => ({ c, who: D.get(c.client)?.name ?? '', price: c.price ? fromJSON(c.price) : ZERO }));
  return [table(S, 'sheets', { rows, what: 'costings', none: 'No costings kept yet. A costing works out what a garment costs and what to charge.', sort: ['date', true], cls: 'st-sheet-list', before: [adds(S, begun(S) ? 'Go on with the costing you began' : 'New costing', 'sheet', { id: 'new' }, 'st-sheet-new')], open: ({ c }) => ['sheet', { id: c.id }],
    row: ({ c, who, price }) => to(S, { title: c.name, sub: [who, shortDay(c.date, D.day)].filter(Boolean).join(' · '), value: c.price ? php(price) : '' }, 'sheet', { id: c.id }, 'st-sheet'), filters: [byPeriod(D, ({ c }) => c.date), byWho(rows, ({ c, who }) => who && [c.client, who], 'Customer', 'All customers')],
    cols: [{ id: 'name', name: 'Garment', text: ({ c }) => c.name }, { id: 'who', name: 'Customer', text: ({ who }) => who }, { id: 'date', name: 'Date', text: ({ c }) => shortDay(c.date, D.day), by: ({ c }) => `${c.date} ${c.created}`, day: true }, { id: 'price', name: 'Price', text: ({ c, price }) => (c.price ? php(price) : ''), by: ({ price }) => price, num: true }] }),
  archived(S, 'old-sheets', D.all('costing').filter((c) => c.kind === 'sheet' && c.archived), (c) => c.name, 'st-restore', 'sheet')];
}

export const costingPages = {
  'sheet-list': (S, D) => page('Costings', '', ...costings(S, D)),
  sheet(S, D, p) {
    const c = p.id === 'new' ? {} : D.get(p.id);
    return c && page(p.id === 'new' ? 'New costing' : c.name, D.get(c.client)?.name ?? '', calculator(S, D, p, c));
  },
};

/** The calculator for a new costing (`p`: for which client or design), or one that was kept (`c`). */
function calculator(S, D, p, c) {
  const { id } = p, design = D.get(p.design ?? c.design), result = h('div', { class: 'st-result', 'aria-live': 'polite' }), wrong = h('p', { class: 'footnote st-wrong', role: 'alert', hidden: true });
  const own = D.live('material').sort((a, b) => a.name.localeCompare(b.name)), set = { ...D.pricing(), ...c.settings }, rates = D.rates();
  let draft = null; // what the client has in the Dressmaker here
  const drafts = [];
  const material = (l) => {
    const old = l.material && D.kept(l.material), choice = old?.archived ? [old, ...own] : own, first = old ?? choice[0], units = (x) => unitsFor(x); // one that was archived or deleted since stays what this costing used
    const mat = select('material', choice.map((x) => [x.id, nameOf(x)]), first.id, 'Material'), unit = select('unit', units(first), l.unit, 'Unit used'), whole = h('span', { class: 'cell-label' }), more = h('details', { class: 'st-line-more', open: !!(l.cost || l.whole) });
    const says = (x) => { whole.textContent = `Charge whole ${UNITS[x.unit].name}s: what is left over is paid too`; };
    unit.dataset.own = ''; says(first);
    more.append(h('summary', { class: 'nav-text' }, 'More'), h('label', { class: 'st-check' }, h('input', { type: 'checkbox', name: 'whole', checked: !!l.whole }), whole), field('Another cost (₱)', input('cost', { value: l.cost ? fixed(fromJSON(l.cost), 2) : '', inputmode: 'decimal' })), field('Why', input('note', { value: l.note ?? '' })));
    const qty = input('qty', { value: l.qty ?? '', inputmode: 'decimal', placeholder: 'Qty', 'aria-label': 'Quantity used' }), takes = needLine(qty, unit, 'nav-text'); // how much of it the draft needs
    const follow = async () => takes.follow(draft, (await S.data()).kept(mat.value));
    drafts.push(follow); follow();
    mat.addEventListener('change', async () => { const x = (await S.data()).kept(mat.value); unit.replaceChildren(...units(x).map(([k, t]) => h('option', { value: k }, t))); says(x); follow(); work(); });
    return [mat, h('span', { class: 'st-line-q' }, qty, unit), takes, h('span', { class: 'st-line-cost muted' }), more];
  };
  const activity = (l) => {
    const use = l.activity ?? 'construction', known = rates.filter((r) => !r.archived || r.id === use), act = select('activity', known.map((r) => [r.id, r.name]), known.some((r) => r.id === use) ? use : known[0]?.id, 'Labor activity');
    const rate = input('rate', { value: short(l.rate ? fromJSON(l.rate) : rates.find((r) => r.id === act.value)?.rate ?? ZERO), inputmode: 'decimal', 'aria-label': 'Rate an hour, in pesos' });
    act.addEventListener('change', async () => { rate.value = rate.defaultValue = short((await S.data()).rates().find((r) => r.id === act.value).rate); work(); });
    return [act, h('span', { class: 'st-line-q' }, input('hours', { value: l.hours ? short(fromJSON(l.hours), 4) : '', inputmode: 'decimal', placeholder: 'Hours', 'aria-label': 'Hours' }), h('span', { class: 'muted', text: 'h at ₱' }), rate), h('span', { class: 'st-line-cost muted' })];
  };
  const mats = lines({ cls: 'st-line', what: 'this material', more: 'Add a material', rows: c.lines?.length ? c.lines : [{}], make: own.length || c.lines?.length ? material : () => [] }), labor = lines({ cls: 'st-labor', what: 'this labor', more: 'Add labor', rows: c.labor?.length ? c.labor : [{}], make: activity });
  const head = h('div', { class: 'group st-sheet-head' }, field('Garment', suggest('garment', D.live('design').map((d) => d.name), { value: c.name ?? design?.name ?? '', placeholder: 'Required' })), field('Customer', select('client', clientOptions(D), p.client ?? c.client ?? design?.client ?? '')));
  const garment = head.querySelector('[name=garment]'), whose = head.querySelector('[name=client]'), from = h('div', { class: 'st-from' });
  /** The client is another one: what their draft offers. */
  const ofClient = async () => { const id_ = whose.value, d = await draftFor(S, id_); if (whose.value !== id_) return; draft = d; from.replaceChildren(...(d ? [offered(d, garment)] : [])); for (const f of drafts) f(); };
  whose.addEventListener('change', ofClient); ofClient();
  const settings = h('div', { class: 'group st-sheet-set' }, field('Other direct costs (₱)', input('other', { value: c.other ? fixed(fromJSON(c.other), 2) : '0', inputmode: 'decimal' })), field('Material markup (%)', input('materialMarkup', { value: set.materialMarkup, inputmode: 'decimal' })), field('Overhead (% of labor)', input('overhead', { value: set.overhead, inputmode: 'decimal' })),
    field('Profit (% of production cost)', input('profit', { value: set.profit, inputmode: 'decimal' })), field('Labor multipliers', input('multipliers', { value: set.multipliers.join(', ') })), check('overheadOnMultiplier', 'Add overhead to the multiplier prices too', set.overheadOnMultiplier));
  const notes = area('notes', c.notes ?? '', { rows: 2 });
  const el = h('div', { class: 'st-form st-sheet-form', 'data-k': `sheet:${id}` }, earlier(S), head, from,
    own.length || c.lines?.length ? section('Materials', mats.cells) : section('Materials', [button('No materials yet: add what you bought', () => S.go('material-new'), 'cell cell-button st-no-materials')]), section('Labor', labor.cells),
    h('details', { class: 'st-fold st-sheet-more' }, h('summary', { class: 'cell cell-button' }, h('span', { class: 'cell-label', text: 'Other costs and percentages' }), h('span', { class: 'chev st-here', 'aria-hidden': 'true', text: '›' })), settings, note('For this costing only: your usual ones are in Settings. A material with its own markup keeps it.')),
    result, wrong, h('div', { class: 'group' }, field('Notes for you', notes)), h('div', { class: 'group' }, button(id === 'new' ? 'Keep this costing' : 'Save the changes', () => said(keep), 'cell cell-button st-sheet-keep')));

  /** What is typed, worked out with today's stock and rates: { sheet, lines, labor, pricing, other }. A line without a quantity is left out; what is wrong is said at its field. */
  const read = async () => {
    const now = await S.data(), typed = valuesOf(settings), pricing = readPricing(typed), other = amount(typed.other || '0', 'Other costs');
    const ls = mats.read().filter(({ v }) => v.qty).map(({ el: x, v }) => {
      const mat = now.kept(v.material), its = now.material(mat.id), qty = here(x, 'qty', () => amount(v.qty, 'How much')), pu = unitOf(mat);
      if (v.cost && !v.note) here(x, 'note', () => { throw new Error('Say why this cost is used.'); });
      const override = v.cost ? { cost: here(x, 'cost', () => amount(v.cost, 'The cost')), note: v.note } : null;
      const costOf = (units) => costFrom(now.state(), mat.id, units, its.price)?.cost ?? here(x, 'qty', () => { throw new Error(`${mat.name} has no price yet: record a purchase, or type its price under Materials.`); });
      return { x, mat, v, unit: pu, qty, qtyUnit: v.unit, whole: v.whole, override, markup: its.markup, costOf };
    });
    const hs = labor.read().filter(({ v }) => v.hours).map(({ el: x, v }) => ({ x, v, hours: here(x, 'hours', () => amount(v.hours, 'Hours')), rate: here(x, 'rate', () => amount(v.rate, 'The rate')) }));
    return { now, sheet: costSheet({ lines: ls, labor: hs, other, settings: pricing }), lines: ls, labor: hs, pricing, other };
  };
  const clear = () => { wrong.hidden = true; el.querySelectorAll('[aria-invalid]').forEach((f) => f.removeAttribute('aria-invalid')); };
  /** The prices as they are with what is typed now. */
  const work = async () => {
    let w;
    clear();
    try { w = await read(); } catch (e) { wrong.textContent = e.message; wrong.hidden = false; e.input?.setAttribute('aria-invalid', 'true'); return; }
    const costs = new Map();
    w.sheet.lines.forEach((l) => { const left = stockOf(w.now.state(), l.mat.id).usable, over = !l.override && cmp(l.units, left) > 0 && batchesOf(w.now.state(), l.mat.id, { all: true }).length; costs.set(l.x, `${php(l.cost)} + ${l.percent}% = ${php(l.selling)}${over ? ` · only ${amountOf(l.mat, left)} in stock` : ''}`); });
    w.labor.forEach((l) => costs.set(l.x, php(mul(l.hours, l.rate))));
    for (const x of el.querySelectorAll('.st-line')) say(x.querySelector('.st-line-cost'), costs.get(x) ?? '');
    const some = w.lines.length > 0 || w.labor.length > 0 || cmp(w.other, ZERO) > 0, boxes = w.sheet.methods.map((x) => priced(x, w.pricing));
    say(sums, `Materials ${php(w.sheet.material)} at cost, labor ${short(w.sheet.labor.hours)} h for ${php(w.sheet.labor.cost)}. Only you see these figures.`);
    if (boxes.length !== methods.children.length || boxes.some((x, i) => x !== methods.children[i])) methods.replaceChildren(...boxes);
    if (result.firstChild !== (some ? title : hint)) result.replaceChildren(...(some ? [title, methods, sums] : [hint]));
  };
  const title = h('h3', { class: 'group-title', text: 'What to charge' }), methods = h('div', { class: 'st-methods' }), sums = note(''), hint = note('Type how much material and how many hours: the prices appear here.'), shown = new Map();
  /** A method's price. It stays the same element while one types: "How it is made up" stays open, and a tap on its button right after typing counts. */
  const priced = (x, pricing) => {
    let m = shown.get(x.id);
    if (!m) {
      m = Object.fromEntries(['st-method-n', 'st-method-p', 'muted small', 'st-how-ls'].map((c) => [c, h('div', { class: c })])); m.go = button('', () => said(() => quote(x.id)), 'cell cell-button st-quote');
      m.el = h('div', { class: 'st-method' }, m['st-method-n'], m['st-method-p'], m['muted small'], h('details', { class: 'st-how' }, h('summary', { class: 'nav-text' }, 'How it is made up'), m['st-how-ls']), m.go);
      shown.set(x.id, m);
    }
    say(m['st-method-n'], x.name); say(m['st-method-p'], php(x.price)); say(m.go, `Quote at ${php(x.price)}`);
    say(m['muted small'], `Profit ${php(x.profit)}: ${fixed(mul(x.margin, 100), 1)}% of the price, ${fixed(mul(x.markupOnCost, 100), 1)}% on the cost`);
    const ls = breakdownOf(x, pricing), box = m['st-how-ls'];
    if (box.children.length !== ls.length) box.replaceChildren(...ls.map((b) => h('div', { class: `st-how-l${b.total ? ' total' : ''}` }, h('span'), h('span'))));
    ls.forEach((b, i) => { const [what, much] = box.children[i].children; say(what, b.text); say(much, php(b.amount)); });
    return m.el;
  };
  /** Run what was tapped; what is wrong is said here. */
  const said = async (fn) => {
    clear();
    try { await fn(); } catch (e) {
      const f = e.input ?? (e.field && el.querySelector(`[name="${e.field}"]`));
      f?.focus(); // first: a tap on a button leaves the focus where it was on an iPhone, so that field changes only now, and `work` clears what is said
      wrong.textContent = e.message; wrong.hidden = false;
      if (f) f.setAttribute('aria-invalid', 'true'); else wrong.scrollIntoView({ block: 'nearest' });
    }
  };
  const snapshot = (w, x) => ({ material: toJSON(w.sheet.material), labor: toJSON(w.sheet.labor.cost), hours: toJSON(w.sheet.labor.hours), other: fixed(w.other, 2), overhead: w.pricing.overhead, profit: w.pricing.profit,
    lines: w.sheet.lines.map((l) => ({ name: l.mat.name, qty: toJSON(l.qty), unit: l.v.unit, whole: l.whole, cost: toJSON(l.cost), markup: l.percent, note: l.note })), labors: w.labor.map((l) => ({ name: w.now.rates().find((r) => r.id === l.v.activity)?.name ?? '', hours: toJSON(l.hours), rate: toJSON(l.rate) })),
    breakdown: breakdownOf(x, w.pricing).map((b) => ({ ...b, amount: toJSON(b.amount) })) });
  const keep = async () => {
    const w = await read(), v = valuesOf(head);
    need(v.garment, 'garment', 'Type what the garment is.');
    const fields = { kind: 'sheet', name: v.garment, client: v.client || null, date: today(), notes: notes.value.trim(), settings: w.pricing, other: toJSON(w.other), material: toJSON(w.sheet.material), laborCost: toJSON(w.sheet.labor.cost), price: toJSON(w.sheet.methods[0].price), design: design?.id ?? null,
      lines: w.lines.map((l) => ({ material: l.mat.id, qty: l.v.qty, unit: l.v.unit, whole: l.whole, ...(l.override ? { cost: toJSON(l.override.cost), note: l.override.note } : {}) })), labor: w.labor.map((l) => ({ activity: l.v.activity, hours: toJSON(l.hours), rate: toJSON(l.rate) })) };
    const r = id === 'new' ? await S.store.create('costing', fields) : await S.store.update(id, fields);
    shut(S, el); // what is typed is recorded: the next drawing makes a new one
    await (id === 'new' ? S.done('sheet', { id: r.id }) : S.redraw()); S.ctx.toast(`${v.garment}: kept.`);
  };
  const quote = async (method) => {
    const w = await read(), v = valuesOf(head), client = w.now.get(v.client), x = w.sheet.methods.find((y) => y.id === method);
    need(client, 'client', 'Choose the customer first.');
    const q = await createQuote(S.store, w.now.ever('quotation'), { client, garment: v.garment, price: x.price, method: x.id, inputs: snapshot(w, x), date: today(), ...await fromDesign(S.store, design) });
    if (id === 'new') { shut(S, el); await S.done('quote', { id: q.id }); } else await S.go('quote', { id: q.id });
    S.ctx.toast(`Estimate ${q.number} made (${x.name}): check it, then send it.`);
  };
  el.addEventListener('input', work); el.addEventListener('change', work); work();
  return [el, id === 'new' ? null : archiveButton(S, c, 'costing')];
}
