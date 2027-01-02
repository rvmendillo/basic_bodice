// The Studio's screens (story 11.0, 11.2, 11.7; spec studio-screens), loaded on demand when the Studio layout opens: Today, Clients
// and Orders for who makes the garments; Dashboard, Sales, Expenses, Reports and Atelier, as QuickBooks Online has them, for who
// keeps the books. A tab is its list, and the pages opened over it (nav.js): on a phone the page takes the list's place, on a wide
// screen they stand side by side, or, where the lists are tables, the page has all the room. Everything is drawn from one reading of the records (records.js), aside, and
// then put in place; forms that are half typed are carried over (kit.js put). At the top of every tab: Back and where it goes,
// Find and Add (find-ui.js). Each role sees only its tabs, and only the pages it may open (find.js).
import { session } from './session.js';
import { statusLine, devicePages } from './devices-ui.js';
import { orgPages, orgLine } from './org-ui.js';
import { deletePages } from './delete-ui.js';
import { auditPages } from './audit-ui.js';
import { ROLES, can, keepsBooks } from './roles.js';
import { inTerms, termsFor } from './terms.js';
import { mayOpen } from './find.js';
import { movePrices } from './records.js';
import { renumber } from './versions.js';
import { linkProfiles, linkDue } from './people.js';
import { trail } from './nav.js';
import { h, note, put, failsTo, overClosed } from './kit.js';
import { WIDE } from './table.js';
import { today, todayPages } from './today-ui.js';
import { dashboard } from './dashboard-ui.js';
import { clients, clientPages } from './clients-ui.js';
import { designPages } from './designs-ui.js';
import { costingPages } from './costing-ui.js';
import { stockPages } from './stock-ui.js';
import { orders, orderPages } from './orders-ui.js';
import { atelier, atelierPages } from './atelier-ui.js';
import { sales, salesPages, customerPage } from './sales-ui.js';
import { quotePages } from './quotes-ui.js';
import { statementPages } from './statement-ui.js';
import { expenses, expensePages } from './expenses-ui.js';
import { moneyPages } from './money-ui.js';
import { recurringPages } from './recurring-ui.js';
import { reports, reportPages } from './reports-ui.js';
import { bookPages } from './books-ui.js';
import { reconcilePages } from './reconcile-ui.js';
import { closingPages } from './closing-ui.js';
import { growthPages } from './growth-ui.js';
import { settingsPages } from './settings-ui.js';
import { findPages, opened } from './find-ui.js';
export { studioDesk } from './devices-ui.js';

const TABS = { today: ['Today', today], clients: ['Clients', clients], orders: ['Orders', orders], sales: ['Sales', sales], expenses: ['Expenses', expenses], reports: ['Reports', reports], atelier: ['Atelier', atelier] }, DASHBOARD = ['Dashboard', dashboard];
/** A tab's name and its list: the first is the Dashboard for who keeps the books. */
const tabOf = (S, tab) => (tab === 'today' && keepsBooks(S.role) ? DASHBOARD : TABS[tab]);
/** Every page: page(S, D, { id, … }) gives { title, sub, nodes }, or null when what it shows is not there (any more). */
const PAGES = { ...todayPages, ...clientPages, ...designPages, ...costingPages, ...stockPages, ...orderPages, ...salesPages, ...quotePages, ...statementPages, ...expensePages, ...moneyPages, ...recurringPages, ...reportPages, ...bookPages, ...reconcilePages, ...closingPages, ...growthPages, ...settingsPages, ...devicePages, ...orgPages, ...findPages, ...deletePages, ...auditPages };
/** The pages that are tables for who keeps the books. */
const AS_TABLE = { ...atelierPages, 'client-list': customerPage }, pageOf = (S, name) => (keepsBooks(S.role) && AS_TABLE[name]) || PAGES[name];
const TOOLS = ['find', 'add'];
const nothingShown = () => ({ seg: {}, open: new Set(), lists: {} });
const HOUR = 3600000;
const TAP = 300; // ms after a finger is lifted in which an iPhone may still send its tap
let pressed = 0; // until when what is on screen may be tapped: for ever while a finger or the mouse button is down
for (const [type, more] of [['pointerdown', Infinity], ['pointerup', TAP], ['pointercancel', 0]]) window.addEventListener(type, () => { pressed = Date.now() + more; }, { capture: true, passive: true });
/** Someone types in `root`, or is about to tap: what is there stays where it is until they are done. */
const atWork = (root) => Date.now() < pressed || (root.contains(document.activeElement) && document.activeElement.matches('input:not([type=checkbox], [type=radio]), select, textarea'));

let seen = null; // the Studio on screen
let turn = 0; // counts the tabs asked for: one that is still opening when another is tapped, or when they leave, is not shown any more
const nav = trail({ hist: history, address: () => seen.ctx.address(), moved: async (closed) => { await seen.redraw(); land(seen, closed); } });
window.addEventListener('popstate', (e) => { if (seen) nav.turned(e.state); });
WIDE.addEventListener('change', () => { if (seen?.on && !seen.on.left && keepsBooks(seen.role)) seen.redraw(); }); // an iPad was turned: rows are a table, or the other way round

/** What was opened starts at its top, with a screen reader at its name. What one goes back to (`closed`: the page that closed) is as it was left, at the row that was tapped. */
function land(S, closed) {
  const { root } = S.on, key = closed?.from && `[data-k="${CSS.escape(closed.from)}"]`, row = key && (root.querySelector(`.st-main ${key}`) ?? root.querySelector(key));
  window.scrollTo(0, closed?.top ?? 0);
  const to = row ? (row.matches('details') ? row.firstElementChild : row) : root.querySelector('.st-main .st-h');
  if (to && !to.matches('button, summary, a')) to.setAttribute('tabindex', '-1');
  to?.focus({ preventScroll: true });
}

/** Give the session what the screens need: opening a page and going back, drawing again, and forgetting a half-typed form. */
function ready(S) {
  if (S.go) return;
  S.shown = nothingShown(); S.pictures = new Map(); S.untidy = true;
  /** A text of the app in the words this role knows (terms.js). */
  S.word = (text) => inTerms(termsFor(S.role), text);
  S.attic = h('div', { class: 'st-attic', hidden: true }); // half-typed forms whose place is not on screen wait here (kit.js put)
  document.querySelectorAll('.st-attic').forEach((a) => a.remove());
  document.body.append(S.attic);
  failsTo((why) => S.ctx.toast(why), (fn) => overClosed(S, fn));
  S.redraw = () => draw(S, S.on.tab, S.on.root);
  /** Whether page `page` of record `id`, or for order `order`, is what is open from the list. */
  S.shows = (page, { id, order }) => { const p = nav.pages[0]; return p?.page === page && p.id === id && p.order === order; };
  /** Open a page over what is on screen; from the list (beside the page, on a wide screen) in the place of the one that is open. */
  S.go = async (page, args = {}) => {
    const tapped = S.tapped?.isConnected ? S.tapped : null, p = { page, ...args, back: S.name, top: window.scrollY, from: tapped?.closest('[data-k]')?.dataset.k ?? null };
    S.tapped = null;
    if (tapped?.closest('.st-side')) nav.only(p); else nav.open(p);
    await S.redraw(); land(S, null); await opened(S, p);
  };
  /** The page on screen is done with: what it was opened from is back, or `page` takes its place. */
  S.done = async (page = null, args = {}) => {
    const closed = page ? null : nav.back();
    if (page) nav.swap({ page, ...args });
    await S.redraw(); land(S, closed);
    if (page) await opened(S, { page, ...args });
  };
  S.became = (was, id) => nav.became(was, id);
  /** Another part of the tab. */
  S.part = async (tab, seg) => { S.shown.seg[tab] = seg; nav.only(); await S.redraw(); };
  /** The pages under the one on screen, the nearest first: what Add offers for. */
  S.under = () => nav.pages.slice(0, -1).reverse();
  /** A record was archived: what was half typed for it is not kept. */
  S.drop = (id) => { for (const el of document.querySelectorAll(`.st-root [data-k$=":${CSS.escape(id)}"], .st-attic [data-k$=":${CSS.escape(id)}"]`)) if (S.attic.contains(el)) el.remove(); else el.removeAttribute('data-k'); };
}
/** What only a device that has the records can put right, once after opening and after each sync: prices kept in an order from before 1.50, and two quotations with one number. */
async function tidy(S) {
  if (!S.untidy) return;
  S.untidy = false;
  if (!S.store.finance) return;
  await movePrices(S.store, await S.data());
  const D = await S.data();
  await renumber(S.store, D.all('quotation'), D.versions, D.ever);
}

const ICONS = { find: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.4 15.4 20.5 20.5', add: 'M12 4.5v15M4.5 12h15', settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4zM9 14.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4z' };
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}
/** Find's field takes the keyboard: an iPhone brings it up only for a field that gets the focus in the tap itself, so one stands in until the page is drawn. */
async function openFind() {
  const hold = h('input', { class: 'st-hold', tabindex: -1, 'aria-hidden': 'true' });
  document.body.append(hold); hold.focus({ preventScroll: true });
  seen.tapped = null; seen.shown.find = '';
  try { await seen.go('find'); seen.on.root.querySelector('.st-find-all')?.focus({ preventScroll: true }); } finally { hold.remove(); }
}
/** The bar of the tab: Back with the name of the place it goes to, the name of what is open, and Find and Add. */
function bar(tab, root, at) {
  const view = root.closest('.view'), box = view.querySelector('.nav-bar'), p = nav.page;
  if (!box.querySelector('.st-tools')) {
    const tool = (name, label, onclick) => h('button', { class: `st-tool st-tool-${name}`, type: 'button', 'aria-label': label, title: label, onclick }, icon(name));
    box.prepend(h('button', { class: 'nav-back st-back', type: 'button', onclick: () => seen.done() }), ...(tab === 'today' ? [tool('settings', 'Settings', () => { seen.tapped = null; return seen.go('settings'); })] : []));
    box.append(h('span', { class: 'st-tools' }, tool('find', 'Find', openFind), tool('add', 'Add', () => { seen.tapped = null; return seen.go('add'); })));
  }
  const back = box.querySelector('.st-back');
  back.hidden = !p; back.textContent = `‹ ${p?.back ?? 'Back'}`; back.setAttribute('aria-label', p?.back ? `Back to ${p.back}` : 'Back');
  view.classList.toggle('st-paged', !!p); view.classList.toggle('st-deep', nav.pages.length > 1); // deep: Back goes to another page, not to the list that a wide screen shows anyway
  box.querySelector('.st-tools').hidden = TOOLS.includes(p?.page);
  box.querySelector('.nav-small').textContent = at?.title ?? tabOf(seen, tab)[0]; view.querySelector('.large-title').textContent = tabOf(seen, tab)[0];
}

/** Draw `tab` in `root` with the records as they are now. */
async function draw(S, tab, root) {
  const run = root.run = (root.run ?? 0) + 1;
  await tidy(S);
  if (can(S.role, 'designs') && linkDue(S)) await linkProfiles(S); // a client, measurements or a fitting was recorded: in the Dressmaker too
  const D = await S.data();
  let p, at = null;
  while ((p = nav.page) && !(at = PAGES[p.page] && mayOpen(S.role, p.page) ? await pageOf(S, p.page)(S, D, p) : null) && run === root.run) nav.back(); // archived meanwhile, here or on another device: what it was opened from
  if (run !== root.run) return; // drawn again meanwhile
  const [name, make] = tabOf(S, tab);
  S.here = name;
  const list = await make(S, D);
  if (run !== root.run) return;
  S.name = at?.title ?? S.here;
  if (root.session !== S) { root.session = S; root.replaceChildren(statusLine(S), h('div', { class: 'st-body' })); }
  const body = root.querySelector('.st-body'), side = h('div', { class: 'st-side' }, ...list.flat(3).filter(Boolean)), top = body.querySelector('.st-side')?.scrollTop ?? 0; // on a wide screen the list has its own scroll
  side.querySelectorAll('h3').forEach((t) => t.setAttribute('aria-level', '2')); // the list stands under the tab's name, a page's parts under the page's
  put(S, body, [h('div', { class: `st-split${at ? ' has-page' : ''}` }, side,
    at ? h('div', { class: 'st-main', 'data-page': p.page }, h('h2', { class: 'st-h', text: at.title }), at.sub ? h('p', { class: 'st-h-sub', text: at.sub }) : null, ...at.nodes.flat(3).filter(Boolean))
      : h('div', { class: 'st-main st-none', text: 'Open something from the list, or use Find and Add above.' }))]);
  body.querySelector('.st-side').scrollTo(0, top);
  bar(tab, root, at);
  await orgLine(S, root);
}

/**
 * Show Studio tab `tab` in `root` for the app's current user, with what other tabs or devices wrote meanwhile. ctx: { user,
 * toast(text, action, fn), deliver(blob, name), token(), repo(), address(), refresh(): draw the tab on screen again, … }.
 */
export async function render(tab, root, ctx) {
  const mine = ++turn, S = await session(ctx);
  if (mine !== turn) return;
  if (!(Date.now() - S.seen < HOUR)) { S.seen = Date.now(); S.looked().catch(() => {}); } // the screen does not wait for it
  ready(S);
  if (S.drawnAs !== S.role || (seen && seen !== S)) { // another person or another role: nothing of the last one stays on screen
    if (S.drawnAs || seen) { nav.forget(); S.shown = nothingShown(); S.attic.replaceChildren(); document.querySelectorAll('.st-root').forEach((r) => { r.session = null; r.replaceChildren(); }); }
    S.drawnAs = S.role;
  }
  seen = S;
  if (!ROLES[S.role].tabs.includes(tab)) { root.session = null; root.replaceChildren(note(`${TABS[tab][0]} is not for your role here (${ROLES[S.role].name}).`)); return; }
  if (root.session === S && S.on.root === root && !S.on.left && atWork(root)) { // drawn again once they are done, and a tap that left the field has done its work
    root.later ??= setInterval(() => { if (atWork(root)) return; clearInterval(root.later); root.later = null; if (root.offsetParent) render(tab, root, ctx); }, 400);
    return;
  }
  if (!root.heard) { root.heard = true; root.addEventListener('click', (e) => { seen.tapped = e.target.closest('button, a, summary'); }, true); } // where a page is opened from: an iPhone gives a tapped button no focus
  S.on = { tab, root };
  nav.show(tab);
  S.renew();
  if (can(S.role, 'designs') && (tab === 'clients' || linkDue(S))) await linkProfiles(S); // the Dressmaker's clients are the same ones, in every list, whichever tab is opened first
  if (mine !== turn) return;
  await draw(S, tab, root);
  S.touch();
}
/** The tab on screen is tapped again: its pages close, and its list is where it was left. With none open the list goes to its top. */
export async function home() {
  const low = nav.pages[0];
  if (low) { nav.only(); await seen.redraw(); land(seen, low); return; }
  window.scrollTo(0, 0); seen.on.root.querySelector('.st-side')?.scrollTo(0, 0);
}
/** Every tab shows its list (the guided tour points at them); what is half typed waits where it was. */
export async function lists() { nav.forget(); if (seen?.on) await seen.redraw(); }
/** Another part of the app is on screen. */
export function left() { turn += 1; if (seen?.on) seen.on.left = true; nav.leave(); }
/** The tabs the current user may open, and whether they have the layout of who keeps the books. */
export async function tabsFor(ctx) { const { role } = await session(ctx); return { tabs: ROLES[role].tabs, books: keepsBooks(role) }; }
/** Open a page of the Studio from elsewhere in the app, once a tab of it is on screen. Returns whether it did. */
export async function openPage(name) { if (!seen?.on || seen.on.left) return false; seen.tapped = null; await seen.go(name); return true; }
/** + New, in the menu on the left: everything that can be added, over what is on screen. */
export async function addNew() { if (!seen?.on || seen.on.left || nav.page?.page === 'add') return; seen.tapped = null; await seen.go('add'); }
