// Quotations (story 11.0 §1K and Appendix A, 11.2; spec studio-quotations): made from a costing or a design, edited before
// they are sent, kept as versions, shared as a PDF, and, once approved, made into the production order. The client sees the
// price and what is included; how it was worked out stays here, on a page "for you only".
import { php, fixed, short, amount, toJSON, fromJSON, mul, round } from './money.js';
import * as Q from './quote.js';
import { view, statusOf, saveVersion, revise, mark, ordersOf, makeOrder, repriceOrder, fromDesign } from './versions.js';
import { draftFor, callIt } from './draft-ui.js';
import { today, h, field, input, number, area, text, grow, select, section, row, to, adds, page, line, facts, note, button, need, at, here, formPage, fold, archiveButton, deleteRow, list, lines, picture, marker, pickImage, plural, shortDay } from './kit.js';

/** A version's PDF as a file. */
export async function pdfOf(st, rec, v) {
  const im = v.image?.file ? { ...v.image, url: (await st.get(v.image.file))?.url } : v.image; // the photo is a record of its own
  return new File([Q.quotationPdf(view(rec, v), im?.url ? Q.jpegFromDataUrl(im.url, im.w, im.h) : null)], `${v.number}.pdf`, { type: 'application/pdf' });
}
const SAYS = { draft: 'draft', sent: 'sent', expired: 'expired', approved: 'approved', declined: 'declined' }, OPEN = ['draft', 'sent', 'expired'];
const priceOf = (q, v) => php(Q.figures(view(q, v)).total), garmentOf = (v) => v.garment?.name ?? 'Custom garment';

/** Every quotation with its newest version, its status and its order, the newest first. */
const read = (D) => D.live('quotation').map((q) => { const vs = D.versions(q), v = vs.at(-1); return { q, vs, v, status: statusOf(q, v, D.day), order: orderFrom(D, q) }; }).sort((a, b) => b.q.number.localeCompare(a.q.number));
const orderFrom = (D, q) => ordersOf(q, D.allOrders()).sort((a, b) => a.archived - b.archived)[0] ?? null;
const item = (S) => (x) => ({ text: [x.q.number, view(x.q, x.v).client.name, garmentOf(x.v), SAYS[x.status]].join(' '), make: () => to(S, { title: garmentOf(x.v), sub: [view(x.q, x.v).client.name, x.order && !x.order.archived ? 'an order now' : SAYS[x.status], x.vs.length > 1 ? plural(x.vs.length, 'version') : ''].filter(Boolean).join(' · '), value: priceOf(x.q, x.v) }, 'quote', { id: x.q.id }, 'st-quote-row') });
export function quotes(S, D) {
  const all = read(D), over = (x) => x.status === 'declined' || (x.status === 'approved' && x.order), done = all.filter(over);
  return [list(S, 'quotes', all.filter((x) => !over(x)).map(item(S)), { cls: 'st-quote-list', what: 'quotations', none: 'No open quotations. Work out a price first: each price can be quoted.', before: [adds(S, 'Work out a price to quote', 'sheet', { id: 'new' }, 'st-quote-new')] }),
    done.length ? fold(S, 'done-quotes', `Approved and declined (${done.length})`, () => list(S, 'done-quotes', done.map(item(S)), { what: 'finished quotations', none: '' }), 'st-old') : null];
}

export const quotePages = {
  /** All of them, or for Today the open ones (`id`: 'open') and those a client has to answer ('sent'). */
  'quote-list'(S, D, { id }) {
    if (!id) return page('Quotations', '', ...quotes(S, D));
    const some = read(D).filter((x) => (id === 'sent' ? x.v.status === 'sent' : ['draft', 'sent'].includes(x.v.status)));
    return page(id === 'sent' ? 'Waiting for approval' : 'Open quotations', '', list(S, `quotes-${id}`, some.map(item(S)), { what: 'quotations', none: 'None now.' }));
  },
  quote(S, D, { id, version }) {
    const q = D.get(id);
    if (!q) return null;
    const st = S.store, vs = D.versions(q), newest = vs.at(-1), v = vs.find((x) => x.id === version) ?? newest, w = view(q, v), f = Q.figures(w), status = statusOf(q, v, D.day), draft = v.status === 'draft', order = orderFrom(D, q), live = order && !order.archived ? order : null;
    const log = (what) => st.note(what, { scope: 'finance', type: 'quotation', id: q.id, title: `${v.number}, ${w.client.name}` }); // a document that leaves the app
    const mark_ = async (s, says) => { await mark(st, q, v, s, today()); await S.redraw(); S.ctx.toast(says); };
    const made = async () => { const file = await pdfOf(st, q, v), odd = Q.notPrintable(w); if (odd) S.ctx.toast(`The document has no letters for ${odd} and shows "?" there: write it another way.`); return file; };
    const share = async () => {
      const file = await made();
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: `Quotation ${v.number}`, text: `${Q.BUSINESS}: your quotation ${v.number}, ${php(f.total)}.` }); await log('share'); } catch (e) { if (e.name === 'AbortError') return; throw e; }
      } else { await S.ctx.deliver(file, file.name); await log('pdf'); S.ctx.toast('Sharing is not offered here: the PDF was saved. Attach it in Messenger.'); }
      if (draft) await mark_('sent', `${v.number}: sent.`);
    };
    const print = async () => { const file = await made(), url = URL.createObjectURL(file), tab = window.open(url, '_blank'); if (!tab) await S.ctx.deliver(file, file.name); setTimeout(URL.revokeObjectURL, 60000, url); await log('print'); };
    const make = async () => {
      const set = D.live('measurement').filter((m) => m.client === q.client).sort((a, b) => b.date.localeCompare(a.date))[0], o = await makeOrder(st, q, v, { date: today(), stage: D.stages()[0], measurement: set?.id ?? null });
      await S.go('order', { id: o.id }); S.ctx.toast(`Order ${o.number} made from ${v.number}.`);
    };
    const own = D.get(v.id)?.number ? D.get(v.id) : null; // a version of its own; the first one is the quotation itself
    const email = D.get(q.client)?.email || q.email || '', state = { sent: `Sent${v.sentAt ? ` ${shortDay(v.sentAt, D.day)}` : ''}, valid until ${shortDay(f.validUntil, D.day)}`, expired: `Expired on ${shortDay(f.validUntil, D.day)}`, draft: 'A draft: not sent yet', approved: `Approved${v.approvedAt ? ` ${shortDay(v.approvedAt, D.day)}` : ''}`, declined: `Declined${v.declinedAt ? ` ${shortDay(v.declinedAt, D.day)}` : ''}` }[status];
    return page(garmentOf(v), `${w.client.name} · ${v.number}`, h('p', { class: 'footnote st-quote-state', text: `${state}.` }),
      v === newest ? null : section('', [to(S, { title: 'This is an earlier version', sub: `The newest is ${newest.number}` }, 'quote', { id }, 'st-quote-newest')]),
      section('', [OPEN.includes(status) ? button(draft ? 'Send it (Messenger, Viber, email…)' : 'Send it again', share, 'cell cell-button st-quote-share') : null,
        draft ? button('I gave it to the client: mark it as sent', () => mark_('sent', `${v.number}: sent.`), 'cell cell-button st-quote-sent') : null,
        OPEN.includes(status) ? button('The client approved it', () => mark_('approved', `${v.number}: approved. Now make the order.`), 'cell cell-button st-quote-approve') : null,
        ['sent', 'expired'].includes(status) ? button('The client declined it', () => mark_('declined', `${v.number}: declined.`), 'cell cell-button st-quote-decline') : null,
        v.status === 'approved' && !order ? button('Make the production order', make, 'cell cell-button st-quote-order') : null,
        v.status === 'approved' && live && live.version !== v.number ? button(`Give order ${live.number} this price`, async () => { await repriceOrder(st, q, v, live, today()); await S.redraw(); S.ctx.toast(`${live.number} now has the price of ${v.number}.`); }, 'cell cell-button st-quote-reprice') : null,
        order ? to(S, { title: `Order ${order.number}`, sub: order.archived ? 'cancelled: open it to bring it back' : order.stage }, 'order', { id: order.id }, 'st-quote-to-order') : null,
        v === newest ? to(S, draft ? 'Change it' : 'Change it: makes a new version', 'quote-edit', { id }) : null]),
      section('The document', [button('Open the PDF', async () => { const file = await made(); await S.ctx.deliver(file, file.name); await log('pdf'); }, 'cell cell-button st-quote-pdf'), button('Print it', print, 'cell cell-button st-quote-print'),
        h('a', { class: 'cell cell-button st-mail', onclick: () => { log('mail'); }, href: `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(`${Q.BUSINESS} quotation ${v.number}`)}&body=${encodeURIComponent(Q.clientText(w))}` }, 'Email it as text')]),
      section('What the client pays', [line('Design and construction', php(f.base)), ...f.services.map((s) => line(s.name, php(s.amount))), line('Total', php(f.total), 'st-total'), ...f.schedule.map((s) => line(`${s.share}% ${s.stage.toLowerCase()}`, php(s.amount))), ...facts([['Estimated completion', v.completion]]),
        v.inputs ?? q.inputs ? to(S, { title: 'How it was worked out', sub: 'For you only' }, 'quote-inside', { id, version: v.id }) : null]),
      vs.length > 1 ? section(`Versions (${vs.length})`, vs.map((x) => (x === v ? row({ title: x.number, sub: `${shortDay(x.date, D.day)} · ${SAYS[statusOf(q, x, D.day)]} · this one`, value: priceOf(q, x), cls: 'st-quote-v' })
        : to(S, { title: x.number, sub: `${shortDay(x.date, D.day)} · ${SAYS[statusOf(q, x, D.day)]}`, value: priceOf(q, x) }, 'quote', { id, version: x.id }, 'st-quote-v')))) : null,
      own ? section('', [deleteRow(S, own)]) : null, archiveButton(S, { ...q, name: q.number }, 'quotation', { cls: 'st-quote-archive' }));
  },
  /** How the price was worked out, for the owner; never on what the client gets. */
  'quote-inside'(S, D, { id, version }) {
    const q = D.get(id), v = q && D.versions(q).find((x) => x.id === version), x = v?.inputs ?? q?.inputs, method = v?.method ?? q?.method;
    if (!v || !x) return null;
    const said = (x.lines ?? []).filter((l) => l.note).map((l) => ` ${l.name}: ${l.note}.`).join('');
    return page('How it was worked out', `${v.number} · for you only`, section('Materials', [...(x.lines ?? []).map((l) => line(`${l.name}, ${short(fromJSON(l.qty))} ${l.unit}`, `${php(fromJSON(l.cost))} + ${l.markup}%`)), line('At cost', php(fromJSON(x.material)), 'st-total')]),
      section('Labor', [...(x.labors ?? []).map((l) => line(`${l.name}, ${short(fromJSON(l.hours))} h at ${php(fromJSON(l.rate))}`, php(mul(fromJSON(l.hours), fromJSON(l.rate))))), line(`${short(fromJSON(x.hours))} h`, php(fromJSON(x.labor)), 'st-total')]),
      x.breakdown?.length ? section('The price', x.breakdown.map((b) => line(b.text, php(fromJSON(b.amount)), b.total ? 'st-total' : ''))) : null, note(`Priced ${/^x[\d.]+$/.test(method) ? `at labor × ${method.slice(1)}` : 'at cost plus profit'}.${said}`));
  },
  'quote-edit': quoteEdit,
};

// ---------- changing one ----------
const GARMENT = [['name', 'Garment'], ['silhouette', 'Silhouette'], ['neckline', 'Neckline'], ['fabric', 'Fabric'], ['details', 'Details'], ['length', 'Length'], ['includes', 'Includes']];
/** The design photo or sketch of a quotation: chosen, changed or taken out here, and kept when the form is saved. */
function onePhoto(S, current) {
  let image = current ?? null;
  const m = marker(), picker = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': 'Design photo or sketch' }), box = h('div', { class: 'cell st-thumb' });
  const draw = () => { box.replaceChildren(image ? picture(S, image, 'The design photo or sketch') : h('span', { class: 'muted small', text: 'No photo yet: the PDF has an empty box for it.' })); off.hidden = !image; };
  const set = (im) => { image = im; m.set(); draw(); }, off = button('Take the photo out', () => set(null), 'cell cell-button danger st-photo-remove');
  draw();
  return { set, cells: [box, button('Choose a photo or sketch', async () => { const p = await pickImage(picker); if (p) set(p); }, 'cell cell-button st-photo'), off, picker, m.el],
    keep: async () => { if (image && !image.file) image = { file: (await S.store.create('file', { kind: 'image', url: image.url, w: image.w, h: image.h })).id, w: image.w, h: image.h }; return image && { file: image.file, w: image.w, h: image.h }; } };
}
/** Changing a draft, or a new version of one that was sent: the sent one stays as the client has it. */
async function quoteEdit(S, D, { id }) {
  const q = D.get(id);
  if (!q) return null;
  const v = D.versions(q).at(-1), open = v.status === 'draft', fields = GARMENT.map(([k, t]) => [t, text(k, v.garment?.[k] ?? '')]), draft = await draftFor(S, q.client), w = view(q, v), photo = onePhoto(S, v.image);
  const services = lines({ cls: 'st-service', what: 'this service', more: 'Add a service', rows: v.services ?? [], make: (s) => [input('service', { value: s.name ?? '', placeholder: 'Service', 'aria-label': 'Additional service' }), number('amount', s.amount ? fixed(fromJSON(s.amount), 2) : '', { placeholder: '₱', 'aria-label': 'Its price' })] });
  const inclusions = area('inclusions', v.inclusions.join('\n'), { rows: 4 }), fittings = input('fittings', { value: String(Q.fittingsIn(v.inclusions)), inputmode: 'numeric' });
  fittings.addEventListener('input', () => { if (/^\d{1,2}$/.test(fittings.value)) { inclusions.value = Q.withFittings(Q.linesOf(inclusions.value), Number(fittings.value)).join('\n'); grow(inclusions); } });
  inclusions.addEventListener('input', () => { fittings.value = String(Q.fittingsIn(Q.linesOf(inclusions.value))); });
  const designs = D.live('design').filter((d) => !d.client || d.client === q.client), from = select('design', [['', '—'], ...designs.map((d) => [d.id, d.name])], v.design ?? '');
  from.addEventListener('change', async () => {
    const got = await fromDesign(S.store, (await S.data()).get(from.value)), el = from.closest('form');
    for (const [k, t] of Object.entries(got.details ?? {})) { const f = el.querySelector(`[name="${k}"]`); f.value = t; grow(f); }
    if (got.image) photo.set(got.image);
  });
  return formPage(S, `quote-edit:${id}`, open ? 'Change the quotation' : 'A new version', { sub: `${v.garment?.name ?? 'Custom garment'} · ${open ? v.number : `${v.number} stays as the client has it`}`, id: 'st-quote-form', save: open ? 'Save the quotation' : 'Save as a new version', saveCls: 'st-quote-save', run: async (x) => {
    need(x.clientName, 'clientName', 'Type whom it is for.'); need(x.name, 'name', 'Type what the garment is.');
    const changes = { clientName: x.clientName, contact: x.contact, garment: Object.fromEntries(GARMENT.filter(([k]) => x[k]).map(([k]) => [k, x[k]])), price: toJSON(round(at('price', () => amount(x.price, 'The price')))),
      services: services.read().filter(({ v: s }) => s.service || s.amount).map(({ el, v: s }) => ({ name: here(el, 'service', () => { if (!s.service) throw new Error('Name the service.'); return s.service; }), amount: toJSON(round(here(el, 'amount', () => { if (!s.amount) throw new Error(`${s.service}: type its price, or 0.`); return amount(s.amount, s.service); }))) })),
      shares: at('shares', () => Q.parseShares(x.shares)), validDays: at('validDays', () => Q.parseCount(x.validDays, 'Valid for', 1, 365)), completion: x.completion, inclusions: Q.linesOf(x.inclusions), fittings: Q.fittingsIn(Q.linesOf(x.inclusions)), terms: Q.linesOf(x.terms), design: x.design || null, image: await photo.keep() };
    const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    if (open) { await saveVersion(S.store, q, v, Object.fromEntries(Object.entries(changes).filter(([k, val]) => !same(val, v[k])))); return `${v.number}: saved.`; }
    const now = await S.data(), made = await revise(S.store, q, [...now.versions(q), ...now.ever('version').filter((r) => r.quotation === id)], v, changes, today());
    return `Saved as ${made.number}. ${v.number} is kept as the client has it.`;
  } }, section('Prepared for', [field('Name', input('clientName', { value: w.client.name, placeholder: 'Required' })), field('Contact', input('contact', { value: w.client.contact }))]),
  section('The garment', [designs.length ? field('Fill in from a design', from) : h('input', { type: 'hidden', name: 'design', value: v.design ?? '' }), ...fields.map(([t, el]) => field(t, el)), draft ? callIt(draft, fields[0][1]) : null]), section('Its photo or sketch', photo.cells),
  section('The price', [field('Design and construction (₱)', number('price', fixed(fromJSON(v.price), 2))), field('Payment shares (%)', input('shares', { value: v.shares.join('/') })), field('Valid for (days)', input('validDays', { value: String(v.validDays), inputmode: 'numeric' })), field('Estimated completion', text('completion', v.completion ?? '', { placeholder: 'three weeks after the deposit' }))]),
  section('Additional services', services.cells), section('What is included', [field('Fittings', fittings), field('Inclusions, one per line', inclusions), field('Terms and conditions, one per line', area('terms', v.terms.join('\n'), { rows: 5 }))]));
}
