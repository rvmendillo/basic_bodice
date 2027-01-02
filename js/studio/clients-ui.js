// Clients (story 11.0 §1B–C, 4C; spec studio-atelier): the list, and for one of them a page with their contact, details,
// designs, quotations and orders, and one with their dated measurement sets. The clients are the Dressmaker's too (people.js).
// The design library is the tab's second part.
import { php, fromJSON, toJSON, amount, sum, short } from './money.js';
import { MEASURE_GROUPS, MEASURES, measureName } from './measures.js';
import { currentOf, linkProfiles, profileOf } from './people.js';
import { statusOf } from './versions.js';
import { designs, thumb } from './designs-ui.js';
import { today, h, field, input, area, text, date, select, section, to, adds, page, line, facts, empty, button, changedIn, need, at, here, formPage, choose, fold, archived, archiveButton, list, lines, segments, plural, shortDay } from './kit.js';

const byName = (a, b) => a.name.localeCompare(b.name), newest = (a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created);
const FIELDS = (c = {}) => [h('div', { class: 'group' }, field('Name', input('name', { value: c.name ?? '', autocapitalize: 'words', placeholder: 'Full name' })), field('Phone', input('phone', { type: 'tel', value: c.phone ?? '' })), field('Email', input('email', { type: 'email', value: c.email ?? '' }))),
  h('div', { class: 'group' }, field('Address', text('address', c.address ?? '')), field('Important dates', text('dates', c.dates ?? '', { placeholder: 'Birthday, wedding…' })),
    field('Preferred colours', text('colours', c.colours ?? '')), field('Design preferences', text('prefs', c.prefs ?? '')), field('Notes', area('notes', c.notes ?? '', { rows: 2 })))];
const named = (v) => need(v.name, 'name', 'Type the client\'s name.');

export const clients = (S, D) => segments(S, 'clients', 'Clients or designs', [['clients', 'Clients', () => clientList(S, D)], ['designs', 'Designs', () => designs(S, D)]]);

function clientList(S, D) {
  const orders = new Map();
  for (const o of D.orders()) orders.set(o.client, [...(orders.get(o.client) ?? []), o]);
  const says = (c) => { const os = orders.get(c.id) ?? [], now = os.filter((o) => o.stage !== 'Delivered').length; return [c.phone || c.email, now ? `${plural(now, 'garment')} being made` : os.length ? plural(os.length, 'order') : ''].filter(Boolean).join(' · '); };
  return [list(S, 'clients', D.live('client').sort(byName).map((c) => ({ text: [c.name, c.phone, c.email, c.address].join(' '), make: () => to(S, { title: c.name, sub: says(c) }, 'client', { id: c.id }, 'st-client') })),
    { cls: 'st-client-list', what: 'clients', none: 'No clients yet: add the first one, here or in the Dressmaker.', before: [adds(S, 'Add a client', 'client-new')] }),
  archived(S, 'old-clients', D.all('client').filter((c) => c.archived).sort(byName), (c) => c.name, 'st-restore-client')];
}

const digits = (s) => s.replace(/[^+\d]/g, '');
/** Call, text or write to someone, side by side. */
const reach = (c) => (c.phone || c.email ? h('div', { class: 'st-acts' }, ...[[c.phone && `tel:${digits(c.phone)}`, 'Call', 'st-call'], [c.phone && `sms:${digits(c.phone)}`, 'Text', 'st-text-to'], [c.email && `mailto:${encodeURIComponent(c.email)}`, 'Email', 'st-email']]
  .map(([href, t, cls]) => (href ? h('a', { class: `st-act ${cls}`, href, text: t }) : null))) : null);
const setsOf = (D, id) => D.all('measurement').filter((m) => m.client === id);

export const clientPages = {
  'client-list': (S, D) => page('Clients', '', ...clientList(S, D)),
  'client-new': (S) => formPage(S, 'client-new', 'New client', { id: 'st-client-form', save: 'Add client', run: async (v) => {
    named(v);
    const c = await S.store.create('client', { ...v, created: today() }); await linkProfiles(S);
    return [`Added ${v.name}: also in the Dressmaker's clients.`, 'client', { id: c.id }];
  } }, ...FIELDS()),
  'client-edit': (S, D, { id }) => formPage(S, `client-edit:${id}`, 'Change the details', { sub: D.get(id)?.name, cls: 'st-client-edit', save: 'Save the details', saveCls: 'st-client-save', run: async (v, _, el) => {
    named(v);
    const what = changedIn(el);
    if (Object.keys(what).length) { await S.store.update(id, what); await linkProfiles(S); }
    return `${v.name}: saved.`;
  } }, ...FIELDS(D.get(id))),
  client(S, D, { id }) {
    const c = D.get(id);
    if (!c) return null;
    const fin = S.store.finance, now = setsOf(D, id).filter((m) => !m.archived).sort(newest)[0], mine = D.live('design').filter((d) => d.client === id), orders = D.orders().filter((o) => o.client === id);
    const quotes = D.live('quotation').filter((q) => q.client === id && !orders.some((o) => o.quotationId === q.id || o.quotation === q.number)), spent = sum(orders.filter((o) => o.price).map((o) => fromJSON(o.price)));
    const known = facts([['Phone', c.phone], ['Email', c.email], ['Address', c.address], ['Important dates', c.dates], ['Preferred colours', c.colours], ['Design preferences', c.prefs], ['Notes', c.notes], ['Client since', shortDay(String(c.created).slice(0, 10), D.day)]]);
    return page(c.name, [orders.length > 1 ? 'Repeat client' : '', orders.length ? plural(orders.length, 'order') : '', fin && orders.length ? php(spent) : ''].filter(Boolean).join(' · '), reach(c),
      section('', [to(S, { title: 'Measurements', value: now ? shortDay(now.date, D.day) : 'none yet' }, 'measures', { id }), fin ? adds(S, 'Work out a price for them', 'sheet', { id: 'new', client: id }) : null]),
      section('', [...known, to(S, known.length > 1 ? 'Change the details' : 'Add their contact and details', 'client-edit', { id })]),
      section(`Orders and quotations (${orders.length + quotes.length})`, [...orders.map((o) => to(S, { title: o.garment, sub: `${o.number} · ${o.stage}`, value: shortDay(o.date, D.day) }, 'order', { id: o.id }, 'st-client-order')),
        ...quotes.map((q) => { const v = D.versions(q).at(-1); return to(S, { title: v.garment?.name ?? 'Custom garment', sub: `${v.number} · quotation, ${statusOf(q, v, D.day)}`, value: shortDay(v.date, D.day) }, 'quote', { id: q.id }); }), quotes.length || orders.length ? null : empty('None yet.')]),
      section(`Designs (${mine.length})`, [...mine.map((d) => to(S, { title: d.name, sub: [d.category, d.colours].filter(Boolean).join(' · '), image: thumb(d) }, 'design', { id: d.id }, 'st-design')), adds(S, 'Add a design', 'design-new', { id: '', client: id })]),
      archiveButton(S, c, 'client', { cls: 'st-client-archive' }));
  },
  measures(S, D, { id }) {
    const c = D.get(id), sets = setsOf(D, id).sort(newest), live = sets.filter((m) => !m.archived), now = live[0], earlier = sets.filter((m) => m !== now);
    if (!c) return null;
    return page('Measurements', c.name,
      now ? section('', [line('Taken', shortDay(now.date, D.day)), h('div', { class: 'cell st-values' }, ...valueList(now)), button('Draft from these measurements', async () => S.ctx.draft(c.name, currentOf(live), await profileOf(S, id)), 'cell cell-button st-draft')]) : null,
      section('', [adds(S, now ? 'Take new measurements' : 'Take their measurements', 'measure', { id }), now ? button('Leave these out: they were a mistake', () => leaveOut(S, now), 'cell cell-button st-set-away') : null]),
      earlier.length ? section(`Earlier (${earlier.length})`, earlier.map((m) => fold(S, `set:${m.id}`, { title: shortDay(m.date, D.day), sub: [m.order, m.archived ? 'left out' : ''].filter(Boolean).join(' · ') }, () => [h('div', { class: 'cell st-values' }, ...valueList(m)),
        m.archived ? button('Count them again', () => countAgain(S, m), 'cell cell-button st-set-back') : button('Leave these out: they were a mistake', () => leaveOut(S, m), 'cell cell-button st-set-away')], `st-mset${m.archived ? ' st-gone' : ''}`))) : null);
  },
  measure(S, D, p) {
    const { id } = p, c = D.get(id);
    if (!id) return choose(S, p, 'Whose measurements', D.live('client').sort(byName).map((x) => ({ id: x.id, title: x.name, sub: x.phone || x.email })), { what: 'clients', none: 'No clients yet: add the client first.' });
    if (!c) return null;
    const last = setsOf(D, id).filter((m) => !m.archived).sort(newest)[0], orders = D.orders().filter((o) => o.client === id), was = (k) => (last?.values[k] ? short(fromJSON(last.values[k])) : '');
    const others = lines({ cls: 'st-other', what: 'this measurement', more: 'Add another measurement', rows: Object.keys(last?.values ?? {}).filter((k) => k.startsWith('custom:')).map((k) => ({ name: k.slice(7), was: was(k) })),
      make: (o) => [input('other', { value: o.name ?? '', placeholder: 'Its name', 'aria-label': 'Name of the measurement' }), input('size', { onkeydown: onward, placeholder: o.was || '—', 'aria-label': o.name ? `Size: ${o.name}` : 'Its size' })] });
    return formPage(S, `measure:${id}`, 'New measurements', { sub: c.name, cls: 'st-measure-form', save: 'Save these measurements', saveCls: 'st-measure-save', run: async (v, D2) => {
      need(v.date, 'date', 'Choose the day they were taken.');
      const values = {};
      for (const [k, t] of MEASURES) if (v[k]) values[k] = toJSON(at(k, () => amount(v[k], t)));
      for (const { el, v: o } of others.read()) if (o.size) { if (!o.other) here(el, 'other', () => { throw new Error('Name this measurement.'); }); values[`custom:${o.other}`] = toJSON(here(el, 'size', () => amount(o.size, o.other))); }
      need(Object.keys(values).length, 'bust', 'Type at least one measurement.');
      const o = D2.get(v.order);
      await S.store.create('measurement', { client: id, date: v.date, unit: v.unit, values, ...(o ? { order: o.number, orderId: o.id } : {}) }); await linkProfiles(S);
      return 'Measurements saved; the earlier ones are kept.';
    } }, h('div', { class: 'group' }, field('Taken on', date('date', D.day)), field('In', select('unit', [['in', 'Inches'], ['cm', 'Centimetres']], last?.unit ?? 'in')), orders.length ? field('For the order', select('order', [['', '—'], ...orders.map((o) => [o.id, o.garment])], '')) : null),
    h('p', { class: 'footnote', text: `Write 35.5 or 35 4/8. ${last ? 'In grey: the last ones. Leave out what you did not measure: the earlier value stays.' : 'Leave out what you did not measure.'}` }),
    ...MEASURE_GROUPS.map(([name, ks]) => section(name, ks.map(([k, t]) => field(t, input(k, { enterkeyhint: 'next', onkeydown: onward, placeholder: was(k) || '—' }))))), section('Others', others.cells)); // no number pad: an iPhone's has no space and no /
  },
};

/** The keyboard's Next goes to the next measurement: the form is saved by its button, not halfway. */
const onward = (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const all = [...e.target.form.querySelectorAll('input:not([type=date]), [type=submit]')]; all[all.indexOf(e.target) + 1].focus();
};
const unitMark = (m) => (m.unit === 'cm' ? ' cm' : '"');
/** A set's measurements, as small figures side by side, in the order they are taken. */
export const valueList = (m) => [...MEASURES.map(([k]) => k).filter((k) => m.values[k]), ...Object.keys(m.values).filter((k) => k.startsWith('custom:'))]
  .map((k) => h('span', { class: 'st-value' }, h('span', { class: 'st-value-n', text: measureName(k) }), h('span', { text: `${short(fromJSON(m.values[k]))}${unitMark(m)}` })));
const countAgain = async (S, m) => { await S.store.restore(m.id); await linkProfiles(S); await S.redraw(); S.ctx.toast('The measurements count again.'); };
async function leaveOut(S, m) {
  await S.store.archive(m.id); await linkProfiles(S); await S.redraw();
  S.ctx.toast('Left out: these measurements no longer count.', 'Undo', () => countAgain(S, m));
}
