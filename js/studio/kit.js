// What the Studio's screens are made of (story 11.0, 11.2): DOM building without HTML strings, rows that open a page (›) or open
// in place (⌄), forms, lists that can be searched, and drawing a tab again without losing what is half typed. Loaded on demand.
import { today, shortDay, clockTime, plusDays } from '../day.js';
import { photoField } from './photos.js';
export { today, shortDay, clockTime, plusDays };
import { amount, round, cmp, ZERO } from './money.js';
import { mayDelete } from './belongs.js';
import { thisOne } from './words.js';
import { ROLES } from './roles.js';
import { CLOSING, closedError, sumsOn } from './closing.js';
export { amount };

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
/**
 * Write `text` in `el`: its text node stays. On an iPhone the field one typed in reports its change in the tap on a button, and
 * the tap is lost when what was touched is replaced, or moves, before the finger is up.
 */
export const say = (el, text) => { if (el.firstChild) el.firstChild.data = text; else el.textContent = text; };
export const field = (label, input) => h('label', { class: `cell${input.matches('textarea') ? ' st-long' : ''}` }, h('span', { class: 'cell-label', text: label }), input);
export const input = (name, props = {}) => h('input', { name, type: 'text', autocomplete: 'off', ...props });
/** Two things in the place of one field: an amount and its unit. */
export const two = (...els) => h('span', { class: 'st-two' }, ...els);
/** Fields for amounts and dates, with the keyboard each needs. */
export const number = (name, value = '', props = {}) => input(name, { inputmode: 'decimal', value, placeholder: '0', ...props });
export const date = (name, value = '', props = {}) => input(name, { type: 'date', value, ...props });
/** An area as tall as its text; for one that was filled in by the app. */
export const grow = (el) => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; };
/** A field for a text that may be long: it stands under its name, and grows with what is in it. */
export const area = (name, value = '', props = {}) => {
  const el = h('textarea', { name, rows: 3, oninput: (e) => grow(e.target), ...props }, value);
  let wide = 0; // as tall as its text once it is on the page, and again when the phone is turned
  new ResizeObserver(([{ contentRect: { width } }]) => { if (width && width !== wide) { wide = width; requestAnimationFrame(() => grow(el)); } }).observe(el);
  return el;
};
export const text = (name, value = '', props = {}) => area(name, value, { rows: 1, ...props });
/** Put a text in an area that the person did not type: it does not count as half typed. */
export const fillIn = (el, value) => { el.value = el.defaultValue = value; grow(el); };
export const select = (name, options, value, label = null) => h('select', { name, 'aria-label': label }, ...options.map(([v, t]) => h('option', { value: v, selected: v === value }, t)));
/** A field for a file: its name stands there once it is chosen. */
export const fileField = (label, name, props = {}) => {
  const what = h('span', { class: 'st-file', text: 'Choose' });
  return h('label', { class: 'cell' }, h('span', { class: 'cell-label', text: label }), what, h('input', { type: 'file', name, class: 'st-hidden', onchange: (e) => { what.textContent = e.target.files[0]?.name ?? 'Choose'; }, ...props }));
};
/** One of several, all of them on screen: `options` [[value, text]]. */
export const choice = (name, label, options, value) => h('div', { class: 'group st-choice', role: 'radiogroup', 'aria-label': label }, ...options.map(([v, text]) => h('label', { class: 'cell st-check' }, h('input', { type: 'radio', name, value: v, checked: v === value }), h('span', { class: 'cell-label', text }))));
export const check = (name, label, checked = false) => h('label', { class: 'cell st-check' }, h('input', { type: 'checkbox', name, checked }), h('span', { class: 'cell-label', text: label }));
/** A text field that offers what was used before, and takes anything. */
export const suggest = (name, options, props = {}) => { const id = `st-list-${crypto.randomUUID()}`; return h('span', { class: 'st-suggest' }, input(name, { list: id, ...props }), h('datalist', { id }, ...[...new Set(options)].filter(Boolean).map((o) => h('option', { value: o })))); };

let sayWhy = null, over = null;
/** Set once, before the first screen: where an action that fails says why (ui.js: the app's toast), and what runs it (`around`: one that would change closed books is asked about first, overClosed). */
export const failsTo = (say, around) => { sayWhy = say; over = around; };
const busyOnce = async (b, fn) => { if (b.hasAttribute('aria-busy')) return; b.setAttribute('aria-busy', 'true'); try { await over(fn); } catch (e) { sayWhy(e.message); } finally { b.removeAttribute('aria-busy'); } };
/** A button that does one thing at a time: a tap while it still works is ignored, so nothing is recorded twice. */
export const button = (text, onclick, cls = 'cell cell-button') => h('button', { class: cls, type: 'button', onclick: (e) => busyOnce(e.currentTarget, () => onclick(e)) }, text);
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const empty = (text) => h('div', { class: 'cell muted', text });
export const note = (text, cls = '') => h('p', { class: `footnote ${cls}`.trim(), text });
/** A part of a tab: its title, its cells in one group, and elements that stand under the group. */
export const section = (title, cells, ...below) => h('section', { class: 'st-part' }, title ? h('h3', { class: 'group-title', text: title }) : null, h('div', { class: 'group' }, ...cells), ...below);
/** The same without the section around it. */
export const group = (title, ...cells) => [title ? h('h3', { class: 'group-title', text: title }) : null, h('div', { class: 'group' }, ...cells)];
const chev = (cls = '') => h('span', { class: `chev ${cls}`.trim(), 'aria-hidden': 'true', text: '›' });
const inRow = ({ title, sub = '', value = '', image = null, tone = '' }, opens) => [image, h('span', { class: 'st-row-m' }, h('span', { class: 'st-row-t', text: title }), sub ? h('span', { class: 'st-row-s', text: sub }) : null),
  value ? h('span', { class: `st-row-v ${tone}`.trim(), text: value }) : null, opens];
/** A line of a list: a title, more about it under it, a value at its end. With `onclick` it is a button that goes somewhere (›); `k` is its key. */
export const row = ({ k = null, cls = '', onclick = null, ...says }) => h(onclick ? 'button' : 'div', { class: `cell st-row ${cls}`.trim(), type: onclick ? 'button' : null, 'data-k': k, onclick: onclick && ((e) => busyOnce(e.currentTarget, () => onclick(e))) }, inRow(says, onclick ? chev() : null));
/** A row that opens page `page` ({ id, … }): `says` is its title, or { title, sub, value, … }. Its key is not the page's own: what is half typed on the page waits, and never takes the row's place. */
export const to = (S, says, page, args = {}, cls = '') => row({ ...(typeof says === 'string' ? { title: says } : says), k: `to:${page}:${args.id ?? args.order ?? ''}`, cls: `st-to-${page}${S.shows(page, args) ? ' on' : ''} ${cls}`.trim(), onclick: () => S.go(page, args) });
/** The row at the top of a list that adds to it. */
export const adds = (S, title, page, args = {}, cls = '') => to(S, title, page, args, `st-new ${cls}`.trim());
/** What a page gives: its title, more under it, and what is on it. */
export const page = (title, sub, ...nodes) => ({ title, sub, nodes });
/** A figure on a card; with `onclick` it opens what it counts. */
export const card = (name, value, onclick = null) => h(onclick ? 'button' : 'div', { class: 'st-card', type: onclick ? 'button' : null, 'data-k': `card:${name}`, onclick: onclick && ((e) => busyOnce(e.currentTarget, onclick)) }, h('span', { class: 'st-card-v', text: String(value) }), h('span', { class: 'st-card-t', text: name }));
/** A figure with its name. */
export const line = (name, value, cls = '') => h('div', { class: `cell ${cls}`.trim() }, h('span', { class: 'cell-label', text: name }), h('span', { class: 'cell-value', text: value }));

/** What is known, as lines; what was never filled in is left out. A longer text stands under its name. */
export const facts = (pairs) => pairs.filter(([, v]) => v).map(([name, v]) => (String(v).length + name.length > 34 || String(v).includes('\n') ? h('div', { class: 'cell st-long' }, h('span', { class: 'cell-label', text: name }), h('span', { class: 'st-text', text: v })) : line(name, v)));

export const valuesOf = (root) => Object.fromEntries([...root.querySelectorAll('[name]')].filter((x) => x.type !== 'radio' || x.checked).map((x) => [x.name, x.type === 'checkbox' ? x.checked : x.value.trim()]));
/** Whether a field was changed since it was drawn. */
const touched = (x) => (['checkbox', 'radio'].includes(x.type) ? x.checked !== x.defaultChecked : x.tagName === 'SELECT' ? [...x.options].some((o) => o.selected !== o.defaultSelected) : x.value !== x.defaultValue);
/** Only the fields changed in a form drawn with a record's values: the others may be newer on another device by now. */
export const changedIn = (root) => { const v = valuesOf(root); return Object.fromEntries([...root.querySelectorAll('[name]')].filter(touched).map((x) => [x.name, v[x.name]])); };
const mark = (e, name) => { e.field ??= name; throw e; };
/** Read or check something typed in field `name` (at once, or a promise): what is wrong with it is said at that field. */
export const at = (name, fn) => { try { const r = fn(); return r instanceof Promise ? r.catch((e) => mark(e, name)) : r; } catch (e) { return mark(e, name); } };
/** Refuse what is typed: `need(v.name, 'name', 'Type the name.')`. */
export const need = (ok, name, message) => { if (!ok) throw Object.assign(new Error(message), { field: name }); };
/** The amount of money typed in a form (`v`: its values): more than nothing, in whole centavos. */
export const paidAmount = (v, name = 'amount') => { const a = round(at(name, () => amount(v[name], 'The amount'))); need(cmp(a, ZERO) > 0, name, 'Type the amount.'); return a; };
/** The day typed in a form. */
export const onDay = (v) => { need(v.date, 'date', 'Choose the day.'); return v.date; };

/** Read something typed in one of several alike lines (`el`), at its field `name`: what is wrong is said there. */
export const here = (el, name, fn) => { try { return fn(); } catch (e) { e.input ??= el.querySelector(`[name="${name}"]`); throw e; } };

// ---------- choices ----------
/** The clients to choose from; `none`: what choosing none is called. */
export const clientOptions = (D, none = '—') => [['', none], ...D.live('client').sort((a, b) => a.name.localeCompare(b.name)).map((c) => [c.id, c.name])];
/** The orders to choose from: those being made first, then the delivered ones, the newest first. */
export const orderOptions = (D, none = '—', orders = D.orders()) => [...(none == null ? [] : [['', none]]), ...[...orders].sort((a, b) => (a.stage === 'Delivered') - (b.stage === 'Delivered') || b.number.localeCompare(a.number)).map((o) => [o.id, `${o.clientName}, ${o.garment} (${o.number})`])];

// ---------- closed books ----------
/**
 * Do `fn`, which writes. When that would change a closed month the owner is asked why (or has said `why`), and it is done with that:
 * the log keeps the reason, and the closing what the accounts come to now. Anyone else is refused (closing.js).
 */
export async function overClosed(S, fn, why = '') {
  try { return await fn(); } catch (e) {
    if (!e.closed || !ROLES[S.role].manage) throw e;
    S.why = why || (prompt(`The books are closed up to ${shortDay(e.closed)}. Why do you change them all the same? The Audit log keeps it.`) ?? '').trim();
    if (!S.why) throw new Error(`Nothing was changed: the books are closed up to ${shortDay(e.closed)}.`, { cause: e });
    try {
      const done = await fn(), D = await S.data();
      await S.store.update(CLOSING, { sums: sumsOn(D.journal(), D.closing().to) });
      return done;
    } finally { S.why = ''; }
  }
}
/** Refuse a day in the closed time before anything is written, at the field that has it. */
const dayOpen = (S, D, day, name) => { const c = D.closing(); if (c && !S.why && day && day <= c.to) throw Object.assign(closedError(c.to, shortDay(c.to, D.day)), { field: name }); };

// ---------- forms ----------
/** Shown on what was left half typed and is opened again: it can be begun again (put, below, brings it out). */
export const earlier = (S) => h('div', { class: 'st-again', hidden: true }, h('span', { text: 'You began this earlier.' }), button('Start over', (e) => { e.currentTarget.closest('[data-k]').removeAttribute('data-k'); return S.redraw(); }, 'nav-text'));
/**
 * A form with one button. `run(values, D, form)` checks and writes, and returns what to say (or { text, undo }: with Undo); then the form closes and the tab is
 * drawn again. What is wrong is said under the button, at its field. `key` names it: half typed, it stays through every redraw,
 * and when it is opened again later it says so and can be begun again. `whole`: it is a page of its own (formPage). `books`: the name
 * of the field with the day on which it goes into the books.
 */
export function form(S, key, { id = null, cls = '', save, saveCls = '', whole = false, books = '', run }, ...cells) {
  const wrong = h('p', { class: 'footnote st-wrong', role: 'alert', hidden: true });
  const go = h('button', { class: `cell cell-button ${saveCls}`.trim(), type: 'submit' }, save);
  const el = h('form', { class: `st-form ${cls}`.trim(), id, 'data-form': key, 'data-k': whole ? key : null, novalidate: true, onsubmit: (e) => {
    e.preventDefault();
    busyOnce(go, async () => {
      wrong.hidden = true; el.querySelectorAll('[aria-invalid]').forEach((f) => f.removeAttribute('aria-invalid'));
      const deep = S.under().length; // how many pages are under this one
      try {
        const done = await overClosed(S, async () => { const v = valuesOf(el), D = await S.data(); dayOpen(S, D, v[books], books); return run(v, D, el); });
        if (done == null) return; // not after all (they said no)
        const [says, ...next] = [done].flat();
        shut(S, el); await (whole && (next.length || S.under().length === deep) ? S.done(...next) : S.redraw()); // the page may have closed by itself: what it was about is gone
        if (says.undo) S.ctx.toast(says.text, 'Undo', says.undo); else S.ctx.toast(says); // said once the screen shows it
      } catch (err) {
        wrong.textContent = err.message; wrong.hidden = false;
        const f = err.input ?? (err.field && el.querySelector(`[name="${err.field}"]`));
        if (f) { f.setAttribute('aria-invalid', 'true'); f.focus(); } else wrong.scrollIntoView?.({ block: 'nearest' });
      }
    });
  } }, earlier(S), ...cells.flat(), h('div', { class: 'group' }, go), wrong);
  return el;
}
/** A page that is one form. Once saved the person is back where they were, or on the page that `run` names: [what to say, page, { id }]. */
export const formPage = (S, key, title, { sub = '', ...options }, ...cells) => page(title, sub, form(S, key, { ...options, whole: true }, ...cells));
/**
 * A page that needs to know for whom or for what first (`p`: the page as it was opened, without its id): `items` ({ id, title,
 * sub, value }) to choose from. Then the page itself takes its place.
 */
export const choose = (S, { page: name, ...p }, title, items, { what, none }) => page(title, items.length ? 'Choose first' : '',
  ...list(S, `choose-${name}`, items.map(({ id, ...says }) => ({ text: [says.title, says.sub].join(' '), make: () => row({ ...says, k: `choose:${id}`, cls: 'st-choose', onclick: () => S.done(name, { ...p, id }) }) })), { what, none }));
/** The form is done with: its fold closes, and the next drawing makes a new one. */
export function shut(S, el) { const box = el.closest('[data-k]'); if (box) { S.shown.open.delete(box.dataset.k); box.removeAttribute('data-k'); } }
/**
 * A row that opens in place: what is in it is made when it is first opened. `key` keeps it open, and half typed, through a
 * redraw. `says`: what the row does ("Add a stage"), or { title, sub, value, tone } for a line of a list.
 */
export function fold(S, key, says, make, cls = '') {
  const line_ = typeof says === 'object', el = h('details', { class: `st-fold ${cls}`.trim(), 'data-k': key, open: S.shown.open.has(key) }, h('summary', { class: line_ ? 'cell st-row' : 'cell cell-button' }, ...(line_ ? inRow(says, chev('st-here')) : [h('span', { class: 'cell-label', text: says }), chev('st-here')])));
  let made = false;
  const fill = () => { if (el.open && !made) { made = true; el.append(...[make()].flat().filter(Boolean)); } };
  el.addEventListener('toggle', () => { if (el.dataset.k !== key) return; if (el.open) S.shown.open.add(key); else S.shown.open.delete(key); fill(); });
  fill();
  return el;
}
/** "Void it": what happened otherwise, or not at all, no longer counts from today on. It stays in the list at ₱0.00, with why, and the books take it back. */
export const voidForm = (S, r, run = null) => fold(S, `void:${r.id}`, `Void ${S.word(thisOne(r))}`, () => form(S, `void:${r.id}`, { cls: 'st-void-form', save: `Void ${S.word(thisOne(r))}`, saveCls: 'danger st-void', run: async (v, D) => {
  need(v.why, 'why', 'Say why: it is kept with it.');
  const voided = { at: today(), why: v.why };
  await run?.(voided, D); await S.store.archive(r.id, { voided });
  return `Void: ${S.word(thisOne(r))} no longer counts, and stays in the list at ₱0.00.`;
} }, h('div', { class: 'group' }, field('Why', input('why', { placeholder: 'Required' })))), 'st-add st-undo');
/** The row that opens a record's deleting (delete-ui.js), for whoever may change it. */
export const deleteRow = (S, r) => (mayDelete(S.role, r) ? to(S, `Delete ${S.word(thisOne(r))}`, 'delete', { id: r.id }, 'danger') : null);
/** At the end of a record's page: voiding it, unless it is void already or something else makes it (`may`), and deleting it. */
export const voidAndDelete = (S, r, { may = true, run = null } = {}) => [r.archived || !may ? null : voidForm(S, r, run), section('', [deleteRow(S, r)])];

// ---------- drawing again ----------
const FOCUS = 'input, select, textarea, button, summary, a[href]';
/** Where the focus is, so it can be found again in a new drawing. */
function focusIn(root) {
  const a = document.activeElement;
  if (!a || !root.contains(a)) return null;
  const k = a.closest('[data-k]')?.dataset.k ?? null, name = a.getAttribute('name'), cls = [...a.classList].find((c) => c.startsWith('st-'));
  return { a, k, find: name ? `[name="${name}"]` : cls ? `.${cls}` : a.dataset.v ? `[data-v="${a.dataset.v}"]` : null };
}
function refocus(root, was) {
  if (!was || document.activeElement === was.a) return;
  const box = was.k && root.querySelector(`[data-k="${CSS.escape(was.k)}"]`), scope = box || root;
  const to = root.contains(was.a) ? was.a : (was.find && [...(scope.matches?.(was.find) ? [scope] : []), ...scope.querySelectorAll(was.find)][0]) || (box && (box.matches(FOCUS) ? box : box.querySelector(FOCUS))) || root.querySelector('.st-h') || root;
  if (!to.matches(FOCUS)) to.setAttribute('tabindex', '-1');
  to.focus({ preventScroll: true });
}
/**
 * Put `nodes` in `root` in place of what is there. Anything with a key (`data-k`) that is half typed stays the element it is,
 * with its choices brought up to date; when its place is not on screen now it waits in the attic, and is there again when the
 * place is. The focus stays where it was.
 */
export function put(S, root, nodes) {
  const was = focusIn(root), next = document.createDocumentFragment(), waited = new Set(S.attic.children);
  next.append(...nodes.flat(3).filter(Boolean));
  const half = [...root.querySelectorAll('[data-k]')].filter((el) => S.ctx.typing(el));
  S.attic.append(...half.filter((el) => !half.some((x) => x !== el && el.contains(x)))); // the innermost: what is around it is drawn new
  for (const el of [...S.attic.children]) {
    const twin = next.querySelector(`[data-k="${CSS.escape(el.dataset.k)}"]`);
    if (!twin) continue;
    for (const s of el.querySelectorAll('select[name]:not([data-own])')) { // a material added meanwhile can be chosen (data-own: its choices follow another field)
      const now = twin.querySelector(`select[name="${s.name}"]`), v = s.value;
      if (now && [...now.options].some((o) => o.value === v)) { s.replaceChildren(...[...now.options].map((o) => o.cloneNode(true))); s.value = v; }
    }
    if (waited.has(el)) for (const f of [el, ...el.querySelectorAll('form')]) f.querySelector(':scope > .st-again')?.removeAttribute('hidden');
    twin.replaceWith(el);
  }
  root.style.minHeight = `${root.offsetHeight}px`; // Safari lays a page with container queries out once before their contents are there: short for that instant, it would go to its top
  root.replaceChildren(next); root.getBoundingClientRect(); root.style.minHeight = '';
  for (const f of S.attic.querySelectorAll('[type=password]')) f.value = f.defaultValue; // a passphrase does not wait there
  refocus(root, was);
}

const MANY = 8, PAGE = 20, FEW = 6;
/**
 * A list: `items` are { text (what a search looks in), make() }. Longer than eight it can be searched, and it shows twenty at a
 * time (`first`: fewer to begin with). `key` keeps the search and how far it was opened; `none`: said when there is nothing;
 * `what`: "clients", for the search ('': it is not searched); `before`, `after`: rows that are always there.
 */
export function list(S, key, items, { none, what = '', cls = '', before = [], after = [], first = PAGE }) {
  const now = (S.shown.lists[key] ??= { find: '', n: first }), box = h('div', { class: `group ${cls}`.trim() });
  const draw = () => {
    const words = now.find.toLowerCase().split(/\s+/).filter(Boolean), found = items.filter((x) => words.every((w) => x.text.toLowerCase().includes(w)));
    put(S, box, [...before, ...found.slice(0, now.n).map((x) => x.make()), found.length > now.n ? button(found.length - now.n > PAGE ? `Show ${PAGE} more of ${found.length}` : `Show all ${found.length}`, () => { now.n += PAGE; draw(); }, 'cell cell-button st-show-more') : null,
      found.length ? null : empty(items.length ? `Nothing found for "${now.find}".` : none), ...after]);
  };
  draw();
  const find = what && (items.length > MANY || now.find) ? h('input', { type: 'search', class: 'st-find', 'data-search': true, 'aria-label': `Search ${what}`, placeholder: `Search ${what}`, value: now.find, oninput: (e) => { now.find = e.target.value.trim(); now.n = PAGE; draw(); } }) : null;
  return [find, box];
}
/** A few lines under a title, with "Show all" when there are more. */
export const few = (S, key, title, rows, { none = '', cls = '', after = [] } = {}) => h('section', { class: 'st-part' }, h('h3', { class: 'group-title', text: title }), ...list(S, key, rows.map((make) => ({ text: '', make })), { none, cls, after, first: FEW }).filter(Boolean));
/** The parts of a tab, one at a time: [[key, name, make]]. With one part there is nothing to choose. */
export function segments(S, tab, label, parts) {
  const on = parts.find(([k]) => k === S.shown.seg[tab]) ?? parts[0];
  S.here = on[1];
  const bar = parts.length > 1 ? h('div', { class: 'segmented segmented-full st-seg', role: 'group', 'aria-label': label }, ...parts.map(([k, name]) => h('button', { type: 'button', 'data-v': k, class: k === on[0] ? 'on' : null, 'aria-pressed': String(k === on[0]), onclick: () => S.part(tab, k) }, name))) : null;
  return [bar, on[2]()].flat();
}

/** Give a file of the records out of the Studio: it is not encrypted any more, and the app says so; the log says that it was made. */
export async function keepFile(S, data, type, name) {
  await S.ctx.deliver(new Blob([data], { type }), name); await S.store.note('export', { scope: 'finance', title: name });
  S.ctx.toast(`${name}: saved. It is not encrypted, so keep it safe.`);
}
/** Send a document with the phone's share sheet; where there is none it is saved, and the person told. Gives how it went for the log ('share', 'pdf'), or '' when they changed their mind. */
export async function handOver(S, file, says) {
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], ...says }); return 'share'; } catch (e) { if (e.name === 'AbortError') return ''; throw e; } }
  await S.ctx.deliver(file, file.name); S.ctx.toast('Sharing is not offered here: the PDF was saved. Attach it in Messenger.');
  return 'pdf';
}
/** Open a document in a tab of its own, where it can be printed; where no tab opens it is saved. */
export async function printed(S, file) { const url = URL.createObjectURL(file), tab = window.open(url, '_blank'); if (!tab) await S.ctx.deliver(file, file.name); setTimeout(URL.revokeObjectURL, 60000, url); }
/** Put a record away: it is only out of use. Offers to take that back at once. `leave`: its own page closes. */
export async function putAway(S, id, name, { leave = false } = {}) {
  await S.store.archive(id); S.drop(id);
  await (leave ? S.done() : S.redraw());
  S.ctx.toast(`${name}: archived.`, 'Undo', async () => { await S.store.restore(id); await S.redraw(); S.ctx.toast(`${name} is back.`); });
}
/** At the end of a record's page: archive it (`ask`: what to confirm first), or, when it is archived, bring it back; and delete it. */
export const archiveButton = (S, r, what, { cls = '', ask = '' } = {}) => section('', [r.archived
  ? button(`This ${S.word(what)} is archived. Bring it back`, async () => { await S.store.restore(r.id); await S.redraw(); S.ctx.toast(`${r.name ?? `The ${S.word(what)}`} is back in the list.`); }, 'cell cell-button st-bring-back')
  : button(`Archive this ${S.word(what)}`, () => (!ask || confirm(ask) ? putAway(S, r.id, r.name ?? `The ${what}`, { leave: true }) : null), `cell cell-button ${cls}`.trim()), deleteRow(S, r)]);
/** What was archived, under a row that opens: each can be brought back, and its name opens it (`page`), or its deleting. */
export const archived = (S, key, items, nameOf, cls = 'st-restore', page = 'delete') => (items.length ? fold(S, key, `Archived (${items.length})`, () => items.map((r) => h('div', { class: 'cell st-archived' }, button(nameOf(r), () => S.go(page, { id: r.id }), 'cell-label nav-text st-archived-open'),
  button('Restore', async () => { await S.store.restore(r.id); await S.redraw(); S.ctx.toast(`${nameOf(r)} is back in the list.`); }, `nav-text ${cls}`))), 'st-old') : null);

// ---------- photos ----------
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
/** The files chosen in a picker: resolves to them, or to none. */
export const pickFiles = (inputEl) => new Promise((ok) => {
  inputEl.oncancel = () => ok([]);
  inputEl.onchange = () => { const fs = [...inputEl.files]; inputEl.value = ''; ok(fs); };
  inputEl.click();
});
/** A file picker for one image: photo() of the chosen file, or null (nothing chosen). */
export const pickImage = async (inputEl) => { const [f] = await pickFiles(inputEl); return f ? photo(f) : null; };
/** A photo small enough to stand in a list and to travel with its record. */
export async function thumbOf(p, size = 144) {
  const im = new Image(); im.src = p.url; await im.decode();
  const k = Math.min(1, size / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7);
}
const PICTURES = 40;
/** A photo of a record on screen. It is a record of its own (`p.file`), opened when it is first shown and kept for the next drawing. */
export function picture(S, p, alt, cls = 'st-pic') {
  const el = h('img', { class: cls, alt, width: p.w, height: p.h }), have = p.url ?? S.pictures.get(p.file);
  if (have) el.src = have;
  else S.store.get(p.file).then((f) => { if (!f) return; el.src = f.url; S.pictures.set(p.file, f.url); if (S.pictures.size > PICTURES) S.pictures.delete(S.pictures.keys().next().value); });
  return el;
}
/** A hidden field that says "something was changed here" where that is not typing: a photo chosen, a line taken out. */
export function marker() {
  const el = h('input', { type: 'text', hidden: true, tabindex: -1, 'aria-hidden': 'true' }); // no name: not one of the form's values
  return { el, set: () => { el.value = `${Number(el.value) + 1}`; el.dispatchEvent(new Event('input', { bubbles: true })); } };
}
/** The button that takes a line out of a form; `what` it says to a screen reader. */
export const cross = (what, onclick, cls = '') => { const b = button('', onclick, `st-x ${cls}`.trim()); b.setAttribute('aria-label', `Remove ${what}`); return b; };
/**
 * Alike lines in a form, each with its fields, that can be added to and taken out: `make(values)` gives one line's fields.
 * `cells`: for the form; `read()`: [{ el, v }], each line with what is typed in it. `what`: one of them, "this service".
 */
export function lines({ rows, make, more, what, cls }) {
  const m = marker(), box = h('div', { class: 'st-lines' });
  const one = (v) => { const el = h('div', { class: `cell ${cls}` }, ...make(v), cross(what, () => { el.remove(); m.set(); }, `${cls}-remove`)); return el; };
  box.append(...rows.map(one));
  return { cells: [box, button(more, () => { const el = one({}); box.append(el); m.set(); el.querySelector('input, select').focus(); }, `cell cell-button ${cls}-add`), m.el], read: () => [...box.children].map((el) => ({ el, v: valuesOf(el) })) };
}
/**
 * Photos for a form: chosen now, shown small, kept as records when the form is saved. `keep(st)` makes the records and gives
 * the fields that name them ({} for none); `thumb()`: the first one small, for a list.
 */
export function photosFor(S, label = 'Add photos or sketches', cls = 'st-add-photos') {
  const chosen = [], m = marker(), strip = h('div', { class: 'cell st-strip', hidden: true }), picker = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, 'aria-label': label });
  const draw = () => { strip.hidden = !chosen.length; strip.replaceChildren(...chosen.map((p, i) => h('span', { class: 'st-strip-i' }, h('img', { class: 'st-pic', src: p.url, alt: `Photo ${i + 1}` }), button('Remove', () => { chosen.splice(i, 1); m.set(); draw(); }, 'nav-text')))); };
  const add = button(label, async () => {
    const before = chosen.length;
    try { for (const f of await pickFiles(picker)) chosen.push(await photo(f)); } catch (e) { S.ctx.toast(e.message); }
    if (chosen.length > before) { m.set(); draw(); }
  }, `cell cell-button ${cls}`);
  return { cells: [strip, add, picker, m.el], thumb: async () => (chosen.length ? thumbOf(chosen[0]) : null),
    keep: async (st) => { const out = {}; for (const { url, w, h: hh } of chosen) Object.assign(out, photoField((await st.create('file', { kind: 'image', url, w, h: hh })).id, { w, h: hh })); return out; } };
}
