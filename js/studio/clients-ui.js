// Clients (story 11.0 §1B–C, 4C; spec studio-atelier): the list, and for one of them a page with their contact, details,
// designs and orders, or for who keeps the books their invoices, estimates and payments; and one with their dated measurement sets.
// The clients are the Dressmaker's too (people.js). The design library is the tab's second part.
import { php, fromJSON, short, cmp, ZERO } from './money.js';
import { can } from './roles.js';
import { inOrder, measureName } from './measures.js';
import { parted } from './drafting.js';
import { draftBox } from './draft-ui.js';
import { currentOf, linkProfiles, profileOf } from './people.js';
import { everyone, myName, several, shownAs, SHOW } from './whose.js';
import { LOCAL, localPart } from './org-ui.js';
import { invoicesOf, invoiceRow, nextToPay, owedBy, estimateRow } from './sales-ui.js';
import { quotesOf } from './quotes-ui.js';
import { paymentRow } from './money-ui.js';
import { fmt } from '../calc.js';
import { designs, thumb } from './designs-ui.js';
import { today, h, field, input, area, text, date, check, section, to, adds, page, line, facts, note, empty, button, clockTime, changedIn, need, formPage, choose, fold, few, archived, archiveButton, deleteRow, list, segments, plural, shortDay } from './kit.js';

const byName = (a, b) => a.name.localeCompare(b.name), newest = (a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created);
/** The fields about a client; `meet`: the day of their next fitting is theirs to change here, not an order's. */
const FIELDS = (c = {}, meet = true) => [h('div', { class: 'group' }, field('Name', input('name', { value: c.name ?? '', autocapitalize: 'words', placeholder: 'Full name' })), field('Phone', input('phone', { type: 'tel', value: c.phone ?? '' })), field('Email', input('email', { type: 'email', value: c.email ?? '' })), meet ? field('Next fitting', date('fitting', c.fitting ?? '')) : null),
  h('div', { class: 'group' }, field('Address', text('address', c.address ?? '')), field('Important dates', text('dates', c.dates ?? '', { placeholder: 'Birthday, wedding…' })),
    field('Preferred colours', text('colours', c.colours ?? '')), field('Design preferences', text('prefs', c.prefs ?? '')), field('Notes', area('notes', c.notes ?? '', { rows: 2 })))];
const named = (v) => need(v.name, 'name', 'Type the name.');
/** Whose client it is: a tick for each person there is to choose from, where there are several. */
const OF = 'whose:';
const whoseFields = (S, D, c) => { const all = everyone([c, ...D.live('client')], [myName(S), ...(S.ctx.owners?.() ?? [])]); return all.length > 1 ? [h('h3', { class: 'group-title', text: S.word('Whose client') }), h('div', { class: 'group' }, ...all.map((n) => check(`${OF}${n}`, n, (c.whose ?? []).includes(n))))] : []; };
/** What was typed, without the ticks: they are one field, when one of them was changed. */
const withWhose = (v, all) => { const ticks = Object.keys(all).filter((k) => k.startsWith(OF)), rest = Object.fromEntries(Object.entries(v).filter(([k]) => !k.startsWith(OF))); return ticks.some((k) => k in v) ? { ...rest, whose: ticks.filter((k) => all[k]).map((k) => k.slice(OF.length)) } : rest; };
/** The people on screen: all clients, one's own, or those in common, where that is a difference. Chosen once, it stays. */
function whoseBar(S, clients) {
  if (!several(clients, myName(S))) return null;
  const now = S.shown.whose ?? '';
  return h('div', { class: 'segmented segmented-full st-seg st-whose', role: 'group', 'aria-label': 'Whose clients' }, ...[['', 'All'], ...SHOW].map(([k, name]) => h('button', { type: 'button', 'data-v': k, class: k === now ? 'on' : null, 'aria-pressed': String(k === now), onclick: () => { S.shown.whose = k; return S.redraw(); } }, name)));
}

export const clients = (S, D) => segments(S, 'clients', 'Clients or designs', [['clients', 'Clients', () => clientList(S, D)], ['designs', 'Designs', () => designs(S, D)]]);

function clientList(S, D) {
  const orders = new Map();
  for (const o of D.orders()) orders.set(o.client, [...(orders.get(o.client) ?? []), o]);
  const says = (c) => { const os = orders.get(c.id) ?? [], now = os.filter((o) => o.stage !== 'Delivered').length; return [c.local ? LOCAL : '', c.phone || c.email, now ? `${plural(now, 'garment')} being made` : os.length ? plural(os.length, 'order') : ''].filter(Boolean).join(' · '); };
  const all = D.live('client'), me = myName(S), bar = whoseBar(S, all), v = bar ? S.shown.whose : '';
  return [bar, list(S, 'clients', all.filter((c) => shownAs(c, v, me)).sort(byName).map((c) => ({ text: [c.name, c.phone, c.email, c.address].join(' '), make: () => to(S, { title: c.name, sub: says(c) }, 'client', { id: c.id }, 'st-client') })),
    { cls: 'st-client-list', what: 'clients', none: v ? 'None.' : 'No clients yet: add the first one, here or in the Dressmaker.', before: [adds(S, 'Add a client', 'client-new')] }),
  archived(S, 'old-clients', D.all('client').filter((c) => c.archived).sort(byName), (c) => c.name, 'st-restore-client', 'client')];
}

const digits = (s) => s.replace(/[^+\d]/g, '');
/** Call, text or write to someone, side by side. */
const reach = (c) => (c.phone || c.email ? h('div', { class: 'st-acts' }, ...[[c.phone && `tel:${digits(c.phone)}`, 'Call', 'st-call'], [c.phone && `sms:${digits(c.phone)}`, 'Text', 'st-text-to'], [c.email && `mailto:${encodeURIComponent(c.email)}`, 'Email', 'st-email']]
  .map(([href, t, cls]) => (href ? h('a', { class: `st-act ${cls}`, href, text: t }) : null))) : null);
const byDressmaker = (m) => (m.from ? ', in the Dressmaker' : '');
const setsOf = (D, id) => D.all('measurement').filter((m) => m.client === id);

export const clientPages = {
  'client-list': (S, D) => page('Clients', '', ...clientList(S, D)),
  'client-new': (S) => formPage(S, 'client-new', S.word('New client'), { id: 'st-client-form', save: S.word('Add client'), run: async (v) => {
    named(v);
    const me = myName(S), c = await S.store.create('client', { ...v, created: today(), ...(me ? { whose: [me] } : {}) }); await linkProfiles(S);
    return [`Added ${v.name}${can(S.role, 'designs') ? ': also in the Dressmaker\'s clients' : ''}.`, 'client', { id: c.id }];
  } }, ...FIELDS()),
  'client-edit': (S, D, { id }) => D.get(id) && formPage(S, `client-edit:${id}`, 'Change the details', { sub: D.get(id).name, cls: 'st-client-edit', save: 'Save the details', saveCls: 'st-client-save', run: async (v, _, el) => {
    named(v);
    const what = withWhose(changedIn(el), v);
    if (Object.keys(what).length) { await S.store.update(id, what); await linkProfiles(S); }
    return `${v.name}: saved.`;
  } }, ...FIELDS(D.get(id), !D.fittingOf(D.get(id))?.order), ...whoseFields(S, D, D.get(id))), // one that an order arranges is changed there
  async client(S, D, { id }) {
    const c = D.get(id);
    if (!c) return null;
    const may = can(S.role, 'designs'), draft = may ? await draftBox(S, id) : null, meets = D.fittingOf(c);
    const fin = S.store.finance, now = setsOf(D, id).filter((m) => !m.archived).sort(newest)[0], mine = D.live('design').filter((d) => d.client === id), orders = D.orders().filter((o) => o.client === id);
    const quotes = fin ? quotesOf(D).filter((x) => x.q.client === id && !x.order) : [], invoices = fin ? invoicesOf(D).filter((x) => x.o.client === id).sort((a, b) => b.o.number.localeCompare(a.o.number)) : [], pays = fin ? D.live('payment').filter((p) => orders.some((o) => o.id === D.idOf(p))).sort((a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created)) : [], owes = fin ? owedBy(D, id) : ZERO;
    const known = facts([['Phone', c.phone], ['Email', c.email], ['Address', c.address], ['Important dates', c.dates], ['Preferred colours', c.colours], ['Design preferences', c.prefs], ['Notes', c.notes], [S.word('Whose client'), S.org || several(D.live('client'), myName(S)) ? (c.whose ?? []).join(', ') : ''], [S.word('Client since'), shortDay(String(c.created).slice(0, 10), D.day)]]);
    return page(c.name, [c.local ? LOCAL : '', orders.length > 1 ? S.word('Repeat client') : '', orders.length ? plural(orders.length, 'order') : ''].filter(Boolean).join(' · '), reach(c),
      fin ? section('', [line('Open balance', php(owes), cmp(owes, ZERO) > 0 ? 'st-total' : ''), cmp(owes, ZERO) > 0 ? adds(S, 'Receive payment', 'payment-new', { order: nextToPay(D, orders) }, 'st-receive') : null, adds(S, 'Estimate', 'sheet', { id: 'new', client: id }), invoices.length ? to(S, { title: 'Statement of account', sub: 'To send or print' }, 'statement', { id }) : null]) : null,
      section('', [meets ? to(S, { title: 'Next fitting', sub: meets.order?.garment ?? '', value: [shortDay(meets.on, D.day), clockTime(meets.time)].filter(Boolean).join(', ') }, ...(meets.order ? ['order-fittings', { id: meets.order.id }] : ['client-edit', { id }]), 'st-client-meets') : null,
        to(S, { title: 'Measurements', value: now ? shortDay(now.date, D.day) : 'none yet' }, 'measures', { id })]), draft,
      section('', [...known, to(S, known.length > 1 ? 'Change the details' : 'Add their contact and details', 'client-edit', { id })]),
      ...(fin ? [few(S, `invoices:${id}`, `Invoices (${invoices.length})`, invoices.map((x) => () => invoiceRow(S, D, x, { alone: true })), { none: 'None yet.' }), quotes.length ? few(S, `estimates:${id}`, `Estimates (${quotes.length})`, quotes.map((x) => () => estimateRow(S, x))) : null, pays.length ? few(S, `payments:${id}`, `Payments (${pays.length})`, pays.map((p) => () => paymentRow(S, D, p, { on: 'customer' }))) : null]
        : [section(`Orders (${orders.length})`, [...orders.map((o) => to(S, { title: o.garment, sub: `${o.number} · ${o.stage}`, value: shortDay(o.date, D.day) }, 'order', { id: o.id }, 'st-client-order')), orders.length ? null : empty('None yet.')])]),
      may ? section(`Designs (${mine.length})`, [...mine.map((d) => to(S, { title: d.name, sub: [d.category, d.colours].filter(Boolean).join(' · '), image: thumb(d) }, 'design', { id: d.id }, 'st-design')), adds(S, 'Add a design', 'design-new', { id: '', client: id })]) : null,
      await localPart(S, D, c), archiveButton(S, c, 'client', { cls: 'st-client-archive' }));
  },
  /** A client's measurements as the Dressmaker has them, here or on another device, and what they were before. They are taken there and nowhere else. */
  measures(S, D, p) {
    const { id } = p, c = D.get(id);
    if (!id) return choose(S, p, 'Whose measurements', D.live('client').sort(byName).map((x) => ({ id: x.id, title: x.name, sub: x.phone || x.email })), { what: S.word('clients'), none: S.word('No clients yet: add the client first.') });
    if (!c) return null;
    const sets = setsOf(D, id).sort(newest), live = sets.filter((m) => !m.archived), now = live[0], earlier = sets.filter((m) => m !== now), shows = now ? latest(live, D.day) : [], may = can(S.role, 'designs');
    return page('Measurements', c.name,
      now ? section('', shows.length ? [line('Last taken', `${shortDay(now.date, D.day)}${byDressmaker(now)}`), h('div', { class: 'cell st-values' }, ...shows)] : [empty(`None now: reset in the Dressmaker, ${shortDay(now.date, D.day)}.`)]) : null,
      may ? section('', [takeThere(S, c, live), now ? button('Leave these out: they were a mistake', () => leaveOut(S, now), 'cell cell-button st-set-away') : null, now ? deleteRow(S, now) : null]) : null, note('Measurements are taken in the Dressmaker. What is typed there is here at once, and the earlier ones are kept with their day.'),
      earlier.length ? section(`Earlier (${earlier.length})`, earlier.map((m) => fold(S, `set:${m.id}`, { title: shortDay(m.date, D.day), sub: [m.order, m.from ? 'from the Dressmaker' : '', m.archived ? 'left out' : ''].filter(Boolean).join(' · ') }, () => [h('div', { class: 'cell st-values' }, ...valueList(m)),
        !may ? null : m.archived ? button('Count them again', () => countAgain(S, m), 'cell cell-button st-set-back') : button('Leave these out: they were a mistake', () => leaveOut(S, m), 'cell cell-button st-set-away'), deleteRow(S, m)], `st-mset${m.archived ? ' st-gone' : ''}`))) : null);
  },
};

/** The way to where measurements are taken: the client in the Dressmaker, with what is known of them when this device has no profile of theirs any more. */
export const takeThere = (S, c, live) => button(live.length ? 'Measure in the Dressmaker' : 'Take their measurements in the Dressmaker', async () => {
  const p = await profileOf(S, c.id);
  if (p) S.ctx.openProfile(p.id, 'view-measure'); else S.ctx.draft(c.name, parted(currentOf(live)));
}, 'cell cell-button st-measure-there');
/** A size as the Dressmaker writes it: 28 2/8"; in centimetres for a set that was taken in them. */
const sizeOf = (m, k) => { const v = fromJSON(m.values[k]); return m.unit === 'cm' ? `${short(v)} cm` : `${fmt(Number(v.n) / Number(v.d), 16)}"`; };
/** A set's measurements, as small figures side by side, in the order they are taken. */
const figure = (k, m, day = '') => h('span', { class: 'st-value' }, h('span', { class: 'st-value-n', text: [measureName(k), day].filter(Boolean).join(', ') }), h('span', { text: sizeOf(m, k) }));
export const valueList = (m) => inOrder(Object.keys(m.values).filter((k) => m.values[k])).map((k) => figure(k, m));
/** Every measurement as it is now, each from the newest of the sets `live` (newest first) that says something of it; an earlier one says from which day, and one that was taken out is not there. */
export function latest(live, today_) {
  const from = new Map();
  for (const m of live) for (const k of Object.keys(m.values)) if (!from.has(k)) from.set(k, m);
  return inOrder([...from.keys()].filter((k) => from.get(k).values[k])).map((k) => figure(k, from.get(k), from.get(k).date === live[0].date ? '' : shortDay(from.get(k).date, today_)));
}
const countAgain = async (S, m) => { await S.store.restore(m.id); await linkProfiles(S); await S.redraw(); S.ctx.toast('The measurements count again.'); };
async function leaveOut(S, m) {
  await S.store.archive(m.id); await linkProfiles(S); await S.redraw();
  S.ctx.toast('Left out: these measurements no longer count.', 'Undo', () => countAgain(S, m));
}
