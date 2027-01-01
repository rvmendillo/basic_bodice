// Small helpers the Studio's screens share (story 11.0): DOM building without HTML strings, form fields, exact amounts,
// dates, and images redrawn without metadata. Loaded with the screens, on demand.
import { R, cmp, fromJSON, toJSON, round, ZERO } from './money.js';
import { replay } from './inventory.js';
import { receivable } from './ledger.js';

/** An element: h('div', { class, text, onclick, … }, ...children). Never HTML strings (the CSP's Trusted Types). */
export const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  if (tag === 'form') e.addEventListener('submit', (s) => s.preventDefault()); // the keyboard's Go in a form with one field would load the page again
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter((x) => x != null && x !== false).map((x) => (typeof x === 'string' ? document.createTextNode(x) : x)));
  return e;
};
export const field = (label, input) => h('label', { class: 'cell' }, h('span', { class: 'cell-label', text: label }), input);
export const input = (name, props = {}) => h('input', { name, type: 'text', autocomplete: 'off', ...props });
export const area = (name, value = '', props = {}) => h('textarea', { name, rows: 3, ...props }, value);
export const select = (name, options, value, label = null) => h('select', { name, 'aria-label': label }, ...options.map(([v, t]) => h('option', { value: v, selected: v === value }, t)));
export const group = (title, ...cells) => [title ? h('div', { class: 'group-title', text: title }) : null, h('div', { class: 'group' }, ...cells)];
/** A button that does one thing at a time: a tap while it still works is ignored, so nothing is recorded twice. */
export const button = (text, onclick, cls = 'cell cell-button') => h('button', { class: cls, type: 'button', onclick: async (e) => {
  const b = e.currentTarget; if (b.hasAttribute('aria-busy')) return;
  b.setAttribute('aria-busy', 'true'); try { await onclick(e); } finally { b.removeAttribute('aria-busy'); }
} }, text);
export const empty = (text) => h('div', { class: 'cell muted', text });
export const valuesOf = (root) => Object.fromEntries([...root.querySelectorAll('[name]')].map((x) => [x.name, x.type === 'checkbox' ? x.checked : x.value.trim()]));
/** Whether a field was changed since it was drawn. */
const touched = (x) => (x.type === 'checkbox' ? x.checked !== x.defaultChecked : x.tagName === 'SELECT' ? [...x.options].some((o) => o.selected !== o.defaultSelected) : x.value !== x.defaultValue);
/** Only the fields changed in a form drawn with a record's values: the others may be newer on another device by now. */
export const changedIn = (root) => { const v = valuesOf(root); return Object.fromEntries([...root.querySelectorAll('[name]')].filter(touched).map((x) => [x.name, v[x.name]])); };
export { today } from '../day.js';
/** A typed amount as an exact value ("1,250.50" → 2501/2); refused when not a number or negative. */
export function amount(s, what = 'An amount') {
  let r;
  try { r = R(String(s || '0')); } catch { throw new Error(`${what}: type a number.`); }
  if (cmp(r, ZERO) < 0) throw new Error(`${what} cannot be negative.`);
  return r;
}
/** A typed amount of money that changes hands: whole centavos, never nothing. */
export function paidAmount(s) {
  const a = round(amount(s, 'The amount'));
  if (cmp(a, ZERO) === 0) throw new Error('Type the amount.');
  return a;
}
/** Lines of a textarea, trimmed, without the empty ones. */
export const linesOf = (s) => String(s ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
/**
 * A photo or sketch as a JPEG data URL, redrawn (so no location or camera details go with it), at most `max` px:
 * { url, w, h }. Refused with a plain message when the browser cannot read it (HEIC on some phones).
 */
export async function photo(file, max = 1200) {
  let bm;
  try { bm = await createImageBitmap(file); } catch { throw new Error(`${file.name || 'The image'} could not be read here: choose a JPEG or PNG.`); }
  const k = Math.min(1, max / Math.max(bm.width, bm.height)), w = Math.round(bm.width * k), hh = Math.round(bm.height * k);
  const c = document.createElement('canvas'); c.width = w; c.height = hh;
  c.getContext('2d').drawImage(bm, 0, 0, w, hh); bm.close?.();
  return { url: c.toDataURL('image/jpeg', 0.85), w, h: hh };
}
/** A file picker for one image: resolves to photo() of the chosen file, or null (nothing chosen). */
export const pickImage = (inputEl) => new Promise((ok, no) => {
  inputEl.oncancel = () => ok(null);
  inputEl.onchange = async () => { const f = inputEl.files?.[0]; inputEl.value = ''; if (!f) { ok(null); return; } try { ok(await photo(f)); } catch (e) { no(e); } };
  inputEl.click();
});

/**
 * The order each record belongs to (a payment, a stock move, a fitting, hours): the order's id. By its number for a record
 * from before 1.54; two devices offline can give two orders the same number.
 */
export function orderIds(orders) {
  const byNumber = new Map([...orders].reverse().map((o) => [o.number, o.id]));
  return (x) => x.orderId ?? byNumber.get(x.order) ?? null;
}
/** A recorded stock move with exact amounts, as inventory.js reads it. */
export const fromStock = (e) => ({ ...e, qty: fromJSON(e.qty), ...(e.price ? { price: fromJSON(e.price) } : {}) });
/** The stock as its recorded moves make it, each move with the id of its order. */
export async function stockState(st, orders = null) {
  const idOf = orderIds(orders ?? await st.list('order'));
  return replay((await st.list('stock')).map((e) => ({ ...fromStock(e), order: idOf(e) })));
}
/**
 * Orders with their price joined back from the finance scope (constitution VII: an order record, which every role
 * reads, never holds money), in whole centavos: one agreed before 1.54.1 may keep a fraction of a centavo, which nobody
 * can pay. An order that still carries a price from before 1.50 has it moved out, once, by a role that holds the finance
 * key. Without that key the price is null.
 */
export async function priced(st, orders) {
  const idOf = orderIds(orders), costs = new Map((await st.list('costing')).filter((c) => c.kind === 'order').map((c) => [idOf(c), c])), out = [];
  for (const o of orders) {
    let c = costs.get(o.id);
    if (o.price != null) {
      try {
        c ??= await st.create('costing', { kind: 'order', order: o.number, orderId: o.id, price: o.price, schedule: o.schedule ?? [] });
        await st.update(o.id, { price: null, schedule: null });
      } catch { /* no finance key here: leave it for the owner's device */ }
    }
    out.push({ ...o, price: c?.price == null ? null : toJSON(round(fromJSON(c.price))), schedule: c?.schedule ?? null });
  }
  return out;
}
/** What was paid for each order that has a price (`orders`: from priced()): Map(order id → { total, paid, balance, status, pays }). */
export async function receivables(st, orders) {
  const idOf = orderIds(orders), all = await st.list('payment');
  return new Map(orders.filter((o) => o.price).map((o) => {
    const pays = all.filter((p) => idOf(p) === o.id).sort((a, b) => a.date.localeCompare(b.date));
    return [o.id, { ...receivable({ total: fromJSON(o.price), payments: pays.map((p) => ({ amount: fromJSON(p.amount) })) }), pays }];
  }));
}
