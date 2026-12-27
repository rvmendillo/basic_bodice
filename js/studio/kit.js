// Small helpers the Studio's screens share (story 11.0): DOM building without HTML strings, form fields, exact amounts,
// dates, and images redrawn without metadata. Loaded with the screens, on demand.
import { R, cmp, ZERO } from './money.js';

/** An element: h('div', { class, text, onclick, … }, ...children). Never HTML strings (the CSP's Trusted Types). */
export const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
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
export const area = (name, value = '', props = {}) => { const t = h('textarea', { name, rows: 3, ...props }); t.value = value; return t; };
export const select = (name, options, value, label = null) => h('select', { name, 'aria-label': label }, ...options.map(([v, t]) => h('option', { value: v, selected: v === value }, t)));
export const group = (title, ...cells) => [title ? h('div', { class: 'group-title', text: title }) : null, h('div', { class: 'group' }, ...cells)];
export const button = (text, onclick, cls = 'cell cell-button') => h('button', { class: cls, type: 'button', onclick }, text);
export const empty = (text) => h('div', { class: 'cell muted', text });
export const valuesOf = (root) => Object.fromEntries([...root.querySelectorAll('[name]')].map((x) => [x.name, x.type === 'checkbox' ? x.checked : x.value.trim()]));
export const today = () => new Date().toISOString().slice(0, 10);
/** A typed amount as an exact value ("1,250.50" → 2501/2); refused when not a number or negative. */
export function amount(s, what = 'An amount') {
  let r;
  try { r = R(String(s || '0')); } catch { throw new Error(`${what}: type a number.`); }
  if (cmp(r, ZERO) < 0) throw new Error(`${what} cannot be negative.`);
  return r;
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
/** A file picker for one image: resolves to photo() of the chosen file, or null. */
export const pickImage = (inputEl) => new Promise((ok, no) => {
  inputEl.onchange = async () => { const f = inputEl.files?.[0]; inputEl.value = ''; if (!f) { ok(null); return; } try { ok(await photo(f)); } catch (e) { no(e); } };
  inputEl.click();
});

/**
 * Orders with their price joined back from the finance scope (constitution VII: an order record, which every role
 * reads, never holds money). An order that still carries a price from before 1.50 has it moved out, once, by a
 * role that holds the finance key. Without that key the price is null.
 */
export async function priced(st, orders) {
  const costs = new Map((await st.list('costing')).filter((c) => c.kind === 'order').map((c) => [c.order, c])), out = [];
  for (const o of orders) {
    let c = costs.get(o.number);
    if (o.price != null) {
      try {
        c ??= await st.create('costing', { kind: 'order', order: o.number, price: o.price, schedule: o.schedule ?? [] });
        await st.update(o.id, { price: null, schedule: null });
      } catch { /* no finance key here: leave it for the owner's device */ }
    }
    out.push({ ...o, price: c?.price ?? null, schedule: c?.schedule ?? null });
  }
  return out;
}
