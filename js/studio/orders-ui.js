// Orders (story 11.0 §1H–J, §2B, 2E, 11.2; spec studio-production): the garments being made by delivery date. An order is one
// page of rows, each with its state, and each part a page of its own: its design and notes, measurements, fittings with
// photos, the quality check, a message to the client, and, for a role that sees money, its payments, hours, materials and
// what it really cost. What an order costs its client is its invoice, for who keeps the books.
import { php, short, fixed, amount, toJSON, fromJSON, mul, cmp, sum, R, ZERO } from './money.js';
import { can } from './roles.js';
import { currentOf, profileOf } from './people.js';
import { photosOf } from './photos.js';
import { KINDS, messageOf } from './message.js';
import { designFacts, thumb } from './designs-ui.js';
import { moveRow } from './stock-ui.js';
import { latest, takeThere } from './clients-ui.js';
import { parted } from './drafting.js';
import { estimateOf } from './quotes-ui.js';
import { notOfficial } from './books-ui.js';
import { standsAt, invoicesOf } from './sales-ui.js';
import { paymentRow } from './money-ui.js';
import { draftBox } from './draft-ui.js';
import { today, h, field, input, number, area, text, fillIn, date, select, check, section, to, adds, page, line, facts, note, empty, button, changedIn, need, at, formPage, earlier, choose, fold, archiveButton, deleteRow, list, picture, photosFor, plural, shortDay, clockTime } from './kit.js';

export const orders = (S, D) => orderList(S, D);

/** The last stage of every order. */
export const LAST = 'Delivered';
const byDate = (a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created);
const soonest = (a, b) => (a.due || '9999').localeCompare(b.due || '9999') || a.number.localeCompare(b.number);
/** An order in a list: what it is, whose, its stage, and when it is due. */
export const orderRow = (S, D, o, cls = 'st-order') => to(S, { title: o.garment, sub: `${o.clientName} · ${o.archived ? 'cancelled' : o.stage}`, value: shortDay(o.stage === LAST ? o.deliveredAt : o.due, D.day), tone: !o.archived && o.stage !== LAST && o.due && o.due < D.day ? 'st-late' : '' }, 'order', { id: o.id }, cls);
function orderList(S, D) {
  const done = D.allOrders().filter((o) => o.archived || o.stage === LAST).sort((a, b) => b.number.localeCompare(a.number)), item = (o) => ({ text: [o.number, o.clientName, o.garment, o.stage, ...(o.assigned ?? [])].join(' '), make: () => orderRow(S, D, o) });
  return [list(S, 'orders', [...D.active()].sort(soonest).map(item), { cls: 'st-order-list', what: 'orders', none: S.word('Nothing is being made now. An approved quotation becomes an order.') }),
    done.length ? fold(S, 'done-orders', `Delivered and cancelled (${done.length})`, () => list(S, 'done-orders', done.map(item), { what: 'finished orders', none: '' }), 'st-old') : null];
}
/** A page of order `p.id`; opened without one, the order is chosen first. */
const ofOrder = (title, make) => (S, D, p) => {
  const o = p.id ? D.orders().find((x) => x.id === p.id) : null;
  if (o) return make(S, D, o, p);
  return p.id ? null : choose(S, p, title, [...D.active()].sort(soonest).map((x) => ({ id: x.id, title: x.garment, sub: `${x.clientName} · ${x.number}`, value: shortDay(x.due, D.day) })), { what: 'orders', none: S.word('Nothing is being made now. An approved quotation becomes an order.') });
};
const whose = (o) => `${o.garment}, ${o.clientName}`;
/** The measurement sets of an order's client, the newest first, and the one the order is made with. */
const setsOf = (D, o) => { const all = D.live('measurement').filter((m) => m.client === o.client).sort(byDate); return { all, own: all.find((m) => m.id === o.measurement) ?? all[0] }; };

/** An order that was cancelled: why, and bringing it back with the payments that were given back then. */
const cancelled = (S, D, o) => page(o.garment, `${o.clientName} · ${o.number}`, section('', [...facts([['Cancelled', shortDay(o.voided?.at, D.day)], ['Why', o.voided?.why]]), button('Bring this order back', async () => {
  const st = S.store, now = await S.data(), with_ = (t) => now.all(t).filter((r) => r.voided?.order === o.id);
  await st.restore(o.id, { voided: null });
  if (st.finance) {
    for (const p of with_('payment')) await st.restore(p.id, { voided: null });
    for (const j of now.live('journal').filter((x) => x.kept === o.id)) await st.archive(j.id, { voided: { at: today(), why: 'The order was brought back' } });
  }
  await S.redraw(); S.ctx.toast(`${whose(o)} is back.`);
}, 'cell cell-button st-order-back'), deleteRow(S, o)]));

/** The people an order can be given to: those on this phone, and those other orders are given to. */
const people = (S, D) => [...new Set([...S.ctx.people().map((p) => p.name), ...D.live('order').flatMap((o) => o.assigned ?? [])])].sort((a, b) => a.localeCompare(b));

// ---------- fittings and the quality check ----------
const FIT = (f, D) => [field('Day', date('date', f?.date ?? D.day)), field('What was seen', area('notes', f?.notes ?? '', { rows: 2 })), field('Changes to make', area('changes', f?.changes ?? '', { rows: 2 })), field('Next appointment', date('next', f?.next ?? '')), field('At', input('nextTime', { type: 'time', value: f?.nextTime ?? '' }))];
const checkedFit = (v) => { need(v.date, 'date', 'Choose the day of the fitting.'); need(v.notes || v.changes || v.next, 'notes', 'Say what was seen, what to change, or when the next one is.'); return { date: v.date, notes: v.notes, changes: v.changes, next: v.next, nextTime: v.nextTime }; };
const nextDay = (f, D) => (f?.next ? `${shortDay(f.next, D.day)}${f.nextTime ? `, ${clockTime(f.nextTime)}` : ''}` : '');
/** What is looked at before a garment is released (§2E). */
export const QC_ITEMS = Object.freeze([['fit', 'Fit'], ['seams', 'Seams'], ['zipper', 'Zipper'], ['lining', 'Lining'], ['hem', 'Hem'], ['embellishment', 'Embellishment secure'], ['finishing', 'Finishing'], ['pressing', 'Pressing'], ['appearance', 'Final appearance']]);
const CHECKING = 'Quality inspection', lastCheck = (D, id) => D.of('qc', id).sort(byDate)[0], ticked = (qc) => QC_ITEMS.filter(([k]) => qc.items[k]).length;
const hoursOf = (D, id) => D.of('costing', id).filter((c) => c.kind === 'labor').sort(byDate);
const PAID = [['open', 'Not decided yet'], ['back', 'Given back to the client'], ['kept', 'Kept, as agreed']];

export const orderPages = {
  'order-list': (S, D) => page('Orders', '', ...orderList(S, D)),
  order(S, D, { id }) {
    const o = D.allOrders().find((x) => x.id === id);
    if (!o) return null;
    if (o.archived) return cancelled(S, D, o);
    const { store: st } = S, stages = D.stages(), next = stages[stages.indexOf(o.stage) + 1], { own } = setsOf(D, o), design = D.get(o.design), fits = D.of('fitting', id).length, coming = D.nextFitting(id), qc = lastCheck(D, id), late = o.due && o.due < D.day && o.stage !== LAST;
    const owed = st.finance ? D.owed().get(id) : null, cost = st.finance ? D.costOf(o) : null, twins = D.orders().filter((x) => x.id !== id && x.quotationId && x.quotationId === o.quotationId);
    const left = owed && cmp(owed.balance, ZERO) > 0 ? php(owed.balance) : '';
    const toStage = async (stage) => { // delivered with money owed: how much, and the payment ready to be recorded
      await st.update(id, { stage, ...(stage === LAST ? { deliveredAt: today() } : o.deliveredAt ? { deliveredAt: null } : {}) });
      if (stage === LAST && left) { S.tapped = null; await S.go('payment-new', { order: id }); } else await S.redraw();
      S.ctx.toast(`${o.garment}: ${stage}.${stage === LAST && left ? ` ${left} is still owed: record it when it is paid.` : ''}`);
    };
    const pick = select('stage', [...stages.map((s) => [s, s]), ...(stages.includes(o.stage) ? [] : [[o.stage, `${o.stage} (not in your list now)`]])], o.stage, 'Stage');
    pick.addEventListener('change', () => toStage(pick.value));
    const part = (title, name, value = '', tone = '') => to(S, { title, value, tone }, name, { id });
    return page(o.garment, `${o.clientName} · ${o.number}`, twins.length ? note(`Another order was made from the same ${S.word('quotation')} (${twins.map((x) => `${x.number}, ${x.stage}`).join('; ')}): cancel the one you do not need.`, 'st-twins') : null,
      section('', [field('Stage', pick), next ? button(next === LAST ? S.word('Delivered to the client') : `Next: ${next}`, () => toStage(next), `cell cell-button ${next === LAST ? 'st-deliver' : 'st-next'}`) : null,
        o.stage === LAST ? line('Delivered', shortDay(o.deliveredAt, D.day)) : line('Delivery', shortDay(o.due, D.day) || 'no date yet', late ? 'st-late' : ''), (o.assigned ?? []).length ? line('Made by', o.assigned.join(', ')) : null]),
      section('', [can(S.role, 'clients') && D.get(o.client) ? to(S, { title: S.word('Client'), value: o.clientName }, 'client', { id: o.client }) : null, part('Design and notes', 'order-about', design?.name ?? ''), part('Measurements', 'order-measures', own ? shortDay(own.date, D.day) : 'none yet'),
        part('Fittings', 'order-fittings', coming ? `next ${shortDay(coming.next, D.day)}` : fits ? String(fits) : 'none yet'), part('Quality check', 'order-qc', qc ? (qc.passed ? 'passed' : `${ticked(qc)} of ${QC_ITEMS.length}`) : 'not yet'), part(S.word('Write to the client'), 'order-write')]),
      cost ? section('For you only', [part('Invoice and payments', 'order-pay', owed ? (left ? `${left} left` : 'paid') : 'no price yet', owed?.late ? 'st-late' : ''), left ? adds(S, 'Receive payment', 'payment-new', { order: id }, 'st-receive') : null, part('Hours', 'order-hours', cmp(cost.hours, ZERO) ? `${short(cost.hours)} h` : 'none yet'), part('Materials used', 'order-materials', cmp(cost.material, ZERO) ? php(cost.material) : 'none yet'), part('What it really cost', 'order-cost', php(cost.total))]) : null,
      section('', [to(S, 'Change the order', 'order-edit', { id }), st.finance ? to(S, 'Cancel this order', 'order-cancel', { id }, 'danger') : null, deleteRow(S, o)]));
  },
  'order-about': ofOrder('Design and notes', (S, D, o) => {
    const d = D.get(o.design), pics = d ? photosOf(d) : [];
    return page('Design and notes', whose(o), pics.length ? h('div', { class: 'st-pics' }, ...pics.map((p, i) => picture(S, p, `${d.name}, picture ${i + 1}`))) : null,
      section('', [d ? (can(S.role, 'designs') ? to(S, { title: d.name, sub: 'The design', image: thumb(d) }, 'design', { id: d.id }) : line('Design', d.name)) : null, ...facts([['Construction notes', o.construction], ['Design references', o.refs], ['Ordered', shortDay(o.date, D.day)], ['Estimated completion', o.completion]]), to(S, 'Change the order', 'order-edit', { id: o.id })]),
      d && designFacts(d).length ? section('From the design', designFacts(d)) : null);
  }),
  /** What the client measured when the set that counts for this order was taken, each from the newest set up to that day. */
  'order-measures': ofOrder('Measurements', async (S, D, o) => {
    const { all, own } = setsOf(D, o), client = can(S.role, 'designs') && D.get(o.client), then = own && all.filter((m) => m.date <= own.date);
    return page('Measurements', whose(o), own ? section('', [line('Taken', shortDay(own.date, D.day)), h('div', { class: 'cell st-values' }, ...latest(then, D.day)), client ? button('Draft the pattern from these', async () => S.ctx.draft(o.clientName, parted(currentOf(then)), (await profileOf(S, o.client))?.id ?? null), 'cell cell-button st-order-draft') : null], note(own.id === o.measurement ? 'The set chosen for this order.' : S.word('The client\'s latest.'))) : section('', [empty(S.word('No measurements of this client yet.'))]),
      client ? section('', [takeThere(S, client, all)]) : null, client ? await draftBox(S, o.client) : null);
  }),
  'order-edit': ofOrder('Change an order', (S, D, o) => {
    const names = people(S, D), designs = D.live('design').filter((d) => !d.client || d.client === o.client || d.id === o.design), { all } = setsOf(D, o);
    return formPage(S, `order-edit:${o.id}`, 'Change the order', { sub: whose(o), cls: 'st-order-form', save: 'Save the order', saveCls: 'st-order-save', run: async (v, now, el) => {
      need(v.garment, 'garment', 'Type what the garment is.');
      const what = changedIn(el), patch = Object.fromEntries(Object.entries(what).filter(([k]) => !k.startsWith('who')));
      if (Object.keys(what).some((k) => k.startsWith('who'))) patch.assigned = [...names.filter((_, i) => v[`who${i}`]), ...v.whoElse.split(',').map((x) => x.trim()).filter(Boolean)];
      for (const k of ['design', 'measurement']) if (k in patch) patch[k] ||= null;
      if (Object.keys(patch).length) await S.store.update(o.id, patch);
      return `${v.garment}: saved.`;
    } }, h('div', { class: 'group' }, field('Garment', input('garment', { value: o.garment, placeholder: 'Required' })), field('Delivery', date('due', o.due ?? '')), field('Estimated completion', text('completion', o.completion ?? '', { placeholder: 'three weeks after the deposit' })), field('Design', select('design', [['', '—'], ...designs.map((d) => [d.id, d.name])], o.design ?? '')),
      field('Measurements', select('measurement', [['', 'Their latest'], ...all.map((m) => [m.id, `Taken ${shortDay(m.date, D.day)}`])], o.measurement ?? ''))),
    section('Made by', [...names.map((n, i) => check(`who${i}`, n, (o.assigned ?? []).includes(n))), field('Someone else', input('whoElse', { autocapitalize: 'words' }))]),
    h('div', { class: 'group' }, field('Construction notes', area('construction', o.construction ?? '')), field('Design references', area('refs', o.refs ?? '', { rows: 2 }))));
  }),
  'order-fittings': ofOrder('Fittings', (S, D, o) => {
    const all = D.of('fitting', o.id).sort(byDate), next = D.nextFitting(o.id), client = D.get(o.client), theirs = !next && client?.fitting >= D.day ? client.fitting : null;
    return page('Fittings', whose(o), next ? section('', [line('Next appointment', nextDay(next, D), 'st-next-fitting')]) : null,
      theirs ? section('', [line(`${o.clientName} comes on`, shortDay(theirs, D.day)), button('It is a fitting of this order', async () => {
        await S.store.create('fitting', { order: o.number, orderId: o.id, client: o.client, date: D.day, notes: '', changes: '', next: theirs, nextTime: '' }); await S.store.update(client.id, { fitting: null });
        await S.redraw(); S.ctx.toast(`${o.garment}: next fitting ${shortDay(theirs, D.day)}.`);
      }, 'cell cell-button st-fit-take')], note(S.word('A day arranged for the client, in the Dressmaker or with their details.'))) : null,
      section('', [adds(S, 'Record a fitting', 'fitting-new', { id: o.id }), ...all.map((f) => to(S, { title: shortDay(f.date, D.day), sub: f.changes || f.notes, value: photosOf(f).length ? plural(photosOf(f).length, 'photo') : '' }, 'fitting', { id: f.id }, 'st-fit')), all.length ? null : empty('None recorded yet.')]));
  }),
  'fitting-new': ofOrder('Record a fitting', (S, D, o) => {
    const photos = photosFor(S, 'Add photos', 'st-fit-photo');
    return formPage(S, `fitting-new:${o.id}`, 'Record a fitting', { sub: whose(o), cls: 'st-fit-form', save: 'Save the fitting', saveCls: 'st-fit-save', run: async (v) => {
      await S.store.create('fitting', { order: o.number, orderId: o.id, client: o.client, ...checkedFit(v), ...await photos.keep(S.store) });
      return 'Fitting saved.';
    } }, h('div', { class: 'group' }, ...FIT(null, D)), h('div', { class: 'group' }, ...photos.cells));
  }),
  fitting(S, D, { id }) {
    const f = D.get(id), o = f && D.get(D.idOf(f));
    if (!o) return null;
    const pics = photosOf(f);
    return page(`Fitting, ${shortDay(f.date, D.day)}`, whose(o), section('', [...facts([['What was seen', f.notes], ['Changes to make', f.changes], ['Next appointment', nextDay(f, D)]]), to(S, 'Change this fitting', 'fitting-edit', { id })]),
      pics.length ? h('div', { class: 'st-pics' }, ...pics.map((p, i) => picture(S, p, `Fitting ${shortDay(f.date, D.day)}, photo ${i + 1}`))) : null, archiveButton(S, { ...f, name: 'The fitting' }, 'fitting', { cls: 'st-fit-away' }));
  },
  'fitting-edit'(S, D, { id }) {
    const f = D.get(id), o = f && D.get(D.idOf(f));
    return o && formPage(S, `fitting-edit:${id}`, 'Change this fitting', { sub: `${whose(o)}, ${shortDay(f.date, D.day)}`, cls: 'st-fit-edit', save: 'Save the fitting', run: async (v, _, el) => { checkedFit(v); await S.store.update(id, changedIn(el)); return 'Fitting saved.'; } }, h('div', { class: 'group' }, ...FIT(f, D)));
  },
  'order-qc': ofOrder('Quality check', (S, D, o) => {
    const last = lastCheck(D, o.id), photos = photosFor(S, 'Add photos of the garment', 'st-qc-photo'), pics = D.of('qc', o.id).sort(byDate).flatMap(photosOf);
    return formPage(S, `order-qc:${o.id}`, 'Quality check', { sub: whose(o), cls: 'st-qc-form', save: 'Save the check', saveCls: 'st-qc-save', run: async (v, now) => {
      const items = Object.fromEntries(QC_ITEMS.map(([k]) => [k, v[k]])), passed = Object.values(items).every(Boolean), stages = now.stages(), after = stages[stages.indexOf(CHECKING) + 1];
      await S.store.create('qc', { order: o.number, orderId: o.id, items, notes: v.notes, passed, date: today(), ...await photos.keep(S.store) });
      const on = passed && now.get(o.id).stage === CHECKING && after !== LAST;
      if (on) await S.store.update(o.id, { stage: after });
      return passed ? `Passed${on ? `: ${after.toLowerCase()}` : ''}.` : 'Saved: not everything is checked yet.';
    } }, last ? note(`Last checked ${shortDay(last.date, D.day)}: ${last.passed ? 'passed' : `${ticked(last)} of ${QC_ITEMS.length}`}.`) : null, h('div', { class: 'group' }, ...QC_ITEMS.map(([k, t]) => check(k, t, !!last?.items[k])), field('Notes', area('notes', last?.notes ?? '', { rows: 2 }))), h('div', { class: 'group' }, ...photos.cells), pics.length ? h('div', { class: 'st-pics' }, ...pics.map((p, i) => picture(S, p, `The garment, photo ${i + 1}`))) : null);
  }),
  /** A message to the client: written from the order, read and changed by the person, and sent from the share sheet. */
  'order-write': ofOrder('Write to a client', (S, D, o) => {
    const fitting = D.nextFitting(o.id), owed = S.store.finance ? D.owed().get(o.id) : null, client = D.get(o.client), kind = select('kind', KINDS.filter(([k]) => k !== 'balance' || owed), fitting ? 'reminder' : 'update', 'What it is about'), words = area('text', '', { rows: 6, 'aria-label': 'The message' });
    const fill = () => fillIn(words, messageOf(kind.value, o, { fitting, owed })), sent = () => { words.defaultValue = words.value; S.store.note('message', { type: 'order', id: o.id, title: whose(o), why: KINDS.find(([k]) => k === kind.value)[1] }); };
    kind.addEventListener('change', fill); fill();
    return page(S.word('Write to the client'), whose(o), h('div', { class: 'st-write', 'data-k': `order-write:${o.id}` }, earlier(S), h('div', { class: 'group' }, field('About', kind), h('label', { class: 'cell st-long' }, words)), h('div', { class: 'group' },
      navigator.share ? button('Send it (Messenger, Viber, Messages…)', async () => { try { await navigator.share({ text: words.value }); sent(); } catch (e) { if (e.name !== 'AbortError') throw e; } }, 'cell cell-button st-write-share') : null,
      button('Copy the text', async () => { await navigator.clipboard.writeText(words.value); sent(); S.ctx.toast('Copied: paste it in Messenger, Viber or a text message.'); }, 'cell cell-button st-write-copy'),
      client?.email ? button(`Email it to ${client.email}`, () => { sent(); window.open(`mailto:${encodeURIComponent(client.email)}?subject=${encodeURIComponent(`Your order ${o.number}`)}&body=${encodeURIComponent(words.value)}`, '_self'); }, 'cell cell-button st-write-mail') : null)));
  }),
  /** What the order costs its client, as an accountant has it: the invoice, what was received for it, and what is left. */
  'order-pay': ofOrder('Invoice', (S, D, o) => {
    const x = invoicesOf(D).find((i) => i.o.id === o.id), r = D.owed().get(o.id), from = estimateOf(D, o), pays = D.of('payment', o.id).sort(byDate);
    return page(`Invoice ${o.number}`, whose(o), x ? section('', [line('Status', standsAt(x, D.day), x.state === 'late' ? 'st-late' : ''), line('Date', shortDay(o.date, D.day)), r.due ? line('Due', shortDay(r.due, D.day)) : null, line('Amount', php(r.total)), r.deposit ? line(`Deposit, ${php(r.deposit.amount)}`, r.deposit.paid ? 'received' : 'not received yet', r.deposit.paid ? '' : 'st-deposit-due') : null, line('Received', php(r.paid)), line('Balance', php(r.balance), `st-total st-balance${r.late ? ' st-late' : ''}`)]) : note('This order has no price yet.'),
      section('Payments', [adds(S, 'Receive payment', 'payment-new', { order: o.id }), ...pays.map((p) => paymentRow(S, D, p, { on: 'invoice' })), pays.length ? null : empty('None yet.')]),
      section('', [to(S, { title: 'The order', value: o.stage }, 'order', { id: o.id }), D.get(o.client) ? to(S, { title: 'Customer', value: o.clientName }, 'client', { id: o.client }) : null, from ? to(S, { title: `Estimate ${from.v.number}`, value: from.says }, 'quote', { id: from.q.id }) : null, D.get(o.client) ? to(S, 'Statement of account', 'statement', { id: o.client }) : null]), ...notOfficial().slice(1));
  }),
  'order-hours': ofOrder('Hours', (S, D, o) => {
    const logs = hoursOf(D, o.id), nameIt = (id) => D.rates().find((r) => r.id === id)?.name ?? 'Labor', a = D.costOf(o);
    return page('Hours', whose(o), section('', [adds(S, 'Log hours', 'hours-new', { id: o.id }), ...logs.map((l) => fold(S, `hours:${l.id}`, { title: nameIt(l.activity), sub: `${shortDay(l.date, D.day)} · ${short(fromJSON(l.hours))} h at ${php(fromJSON(l.rate))}`, value: php(mul(fromJSON(l.hours), fromJSON(l.rate))) },
      () => deleteRow(S, l), 'st-labor-line')), logs.length ? line(`${short(a.hours)} h in all`, php(a.labor), 'st-total') : empty('None logged yet.')]));
  }),
  'hours-new': ofOrder('Log hours', (S, D, o) => {
    const rates = D.rates().filter((r) => !r.archived), act = select('activity', rates.map((r) => [r.id, r.name]), 'construction'), rate = number('rate', short(rates.find((r) => r.id === act.value)?.rate ?? ZERO));
    act.addEventListener('change', () => { rate.value = rate.defaultValue = short(rates.find((r) => r.id === act.value).rate); });
    return formPage(S, `hours-new:${o.id}`, 'Log hours', { sub: whose(o), cls: 'st-labor-form', save: 'Log the hours', saveCls: 'st-labor-log', run: async (v, now) => {
      const hours = at('hours', () => amount(v.hours, 'Hours')), per = at('rate', () => amount(v.rate, 'The rate'));
      need(R(hours).n > 0n, 'hours', 'Type how many hours.'); need(v.date, 'date', 'Choose the day.');
      await S.store.create('costing', { kind: 'labor', order: o.number, orderId: o.id, activity: v.activity, hours: toJSON(hours), rate: toJSON(per), date: v.date });
      return `${short(hours)} h of ${now.rates().find((r) => r.id === v.activity).name.toLowerCase()} logged.`;
    } }, h('div', { class: 'group' }, field('What was done', act), field('Hours', number('hours')), field('An hour costs (₱)', rate), field('Day', date('date', D.day))));
  }),
  'order-materials': ofOrder('Materials used', (S, D, o) => {
    const moves = D.of('stock', o.id).sort((a, b) => b.at.localeCompare(a.at) || b.created.localeCompare(a.created)), cost = new Map();
    for (const m of D.state().moves) cost.set(m.event, sum([cost.get(m.event) ?? ZERO, m.cost]));
    return page('Materials used', whose(o), section('', [adds(S, 'Use a material', 'use', { order: o.id }), moves.some((e) => e.kind === 'withdrawal') ? adds(S, 'Put back what was left over', 'remnant', { order: o.id }) : null, ...moves.map((e) => moveRow(S, D, e, { named: true, value: php(cost.get(e.id) ?? ZERO) })),
      moves.length ? line('In all, less what was left over', php(D.costOf(o).material), 'st-total') : empty('None recorded yet.')]));
  }),
  'order-cost': ofOrder('What it really cost', (S, D, o) => {
    const a = D.costOf(o), over = a.estimate && cmp(a.diff, ZERO) > 0;
    return page('What it really cost', whose(o), section('', [line('Materials, less what was left over', php(a.material)), line(`Labor, ${short(a.hours)} h`, php(a.labor)), line('Overhead', php(a.overhead)), line('Expenses for this order', php(a.extra)), line('Actual cost', php(a.total), 'st-total st-actual')]),
      section('', [line('Price', php(o.price ? fromJSON(o.price) : ZERO)), line('Profit', php(a.profit), 'st-total st-profit'), a.margin ? line('Of the price', `${fixed(mul(a.margin, 100), 1)}%`) : null]),
      a.estimate ? section('', [line('Estimated when it was quoted', php(a.estimate)), line(over ? 'Over the estimate' : 'Under the estimate', php(over ? a.diff : mul(a.diff, -1)), 'st-diff')]) : null, note('Only you see these figures.'));
  }),
  /** Cancelling an order: why, and what becomes of the money that was received. It stays in the history, and can be brought back. */
  'order-cancel': ofOrder('Cancel an order', (S, D, o) => {
    const owed = D.owed().get(o.id), paid = owed && cmp(owed.paid, ZERO) > 0 ? owed.paid : null;
    return formPage(S, `order-cancel:${o.id}`, 'Cancel this order', { sub: whose(o), cls: 'st-order-cancel', save: 'Cancel this order', saveCls: 'danger st-order-cancel-go', run: async (v, now) => {
      need(v.why, 'why', 'Say why: it is kept in the history.');
      const st = S.store, voided = { at: today(), why: v.why };
      if (v.paid === 'back') for (const p of now.of('payment', o.id)) await st.archive(p.id, { voided: { ...voided, why: `Given back: ${v.why}`, order: o.id } });
      if (v.paid === 'kept') await st.create('journal', { date: today(), memo: `Kept from order ${o.number}, cancelled`, kept: o.id, lines: [{ account: 1100, debit: toJSON(paid) }, { account: 4000, credit: toJSON(paid) }] });
      await st.archive(o.id, { voided });
      return `${whose(o)}: cancelled. It stays in the history.`;
    } }, h('div', { class: 'group' }, field('Why', text('why')), paid ? field(`The ${php(paid)} received`, select('paid', PAID.map(([k, says]) => [k, S.word(says)]), 'open')) : null), note('It stays in the history, and can be brought back.'));
  }),
};
