// Quotations in the Studio (story 11.0 Appendix A; spec studio-quotations): made from the approved costing, edited
// before sending (garment details, services, inclusions, terms, payment schedule, validity, a design photo or sketch),
// kept as versions with their status, printed, emailed or shared (Messenger through the share sheet), and an approved
// one made into the production order. The client sees the final price and what is included, never the internals.
import { php, toJSON, fromJSON, fixed, round } from './money.js';
import * as Q from './quote.js';
import { h, field, input, area, group, button, empty, valuesOf, today, amount, linesOf, pickImage } from './kit.js';

/** The newest version of a quotation record. */
export const latest = (rec) => rec.versions[rec.versions.length - 1];
/** A version as quote.js reads it: exact amounts, the client's name and contact. */
export const view = (rec, v = latest(rec)) => ({ ...v, price: fromJSON(v.price), services: (v.services ?? []).map((s) => ({ name: s.name, amount: fromJSON(s.amount) })),
  client: { name: rec.clientName, contact: rec.contact ?? '' } });
/** The version's PDF as a Blob. */
export async function pdfOf(st, rec, v = latest(rec)) {
  const im = v.image?.file ? { ...v.image, url: (await st.get(v.image.file))?.url } : v.image; // the photo is its own record (one copy, not one per version)
  return new Blob([Q.quotationPdf(view(rec, v), im?.url ? Q.jpegFromDataUrl(im.url, im.w, im.h) : null)], { type: 'application/pdf' });
}

/**
 * A new quotation from a costing: its first version, a draft with the chosen price (to the centavo), the sample's inclusions and terms,
 * 50/30/20, valid 10 days. The costing's inputs are kept with it for the owner (never on what the client sees).
 */
export async function createQuote(st, { client, garment, price, method, inputs, date = today() }) {
  const all = await st.list('quotation', { archived: true }), year = Number(date.slice(0, 4)), seq = Math.max(0, ...all.filter((q) => q.year === year).map((q) => q.seq ?? 0)) + 1;
  const number = Q.quoteNumber(year, seq);
  const v = { rev: 0, number, date, status: 'draft', garment: { name: garment || 'Custom garment' }, price: toJSON(round(price)), services: [], inclusions: [...Q.DEFAULT_INCLUSIONS],
    terms: [...Q.DEFAULT_TERMS], shares: [...Q.DEFAULTS.shares], validDays: Q.DEFAULTS.validDays, image: null };
  return st.create('quotation', { number, year, seq, client: client.id, clientName: client.name, contact: client.phone || client.email || '', email: client.email || '', status: 'draft', versions: [v], method, inputs });
}

/** The services typed one per line ("Rush finishing = 1500"), each with its exact amount. */
export function parseServices(text) {
  return linesOf(text).map((ln) => {
    const m = ln.match(/^(.*?)\s*[=:]\s*₱?\s*([\d,.]+)\s*$/);
    if (!m || !m[1]) throw new Error(`"${ln}": type a service as Name = amount.`);
    return { name: m[1], amount: toJSON(round(amount(m[2].replace(/,/g, ''), m[1]))) };
  });
}
/** The payment shares typed as "50/30/20": they must add up to 100. */
export function parseShares(text) {
  const s = String(text).split(/[/,\s]+/).filter(Boolean);
  if (!s.length || s.some((x) => !/^\d+(\.\d+)?$/.test(x)) || Math.abs(s.reduce((a, x) => a + Number(x), 0) - 100) > 1e-9) throw new Error('The payment shares must add up to 100 (for example 50/30/20).');
  return s;
}

/**
 * Two devices offline can each make TDR-2027-001. After sync, the later of two drafts with one number takes the next
 * free number (a sent one keeps its number: the client has it).
 */
export async function renumber(st) {
  const all = (await st.list('quotation', { archived: true })).sort((a, b) => String(a.created).localeCompare(String(b.created))), seen = new Set();
  for (const r of all) {
    if (seen.has(r.number) && r.versions.every((v) => v.status === 'draft')) {
      const seq = Math.max(...all.filter((q) => q.year === r.year).map((q) => q.seq ?? 0)) + 1, number = Q.quoteNumber(r.year, seq);
      await st.update(r.id, { number, seq, versions: r.versions.map((v) => ({ ...v, number: v.number.replace(r.number, number) })) });
      Object.assign(r, { number, seq });
    }
    seen.add(r.number);
  }
}
/** The quotations list and the editor (the Orders tab, for roles with finance access). `onChange()` draws the tab again: the open quotation stays open. */
export async function quotesSection(S, onChange) {
  const st = S.store;
  await renumber(st);
  const recs = (await st.list('quotation')).sort((a, b) => String(b.number).localeCompare(String(a.number)));
  const editor = h('div', { id: 'st-quote-edit' });
  if (S.shown.quote) await openQuote(S, S.shown.quote, editor, onChange);
  const rows = recs.map((r) => button(`${r.number} · ${r.clientName} · ${latest(r).garment?.name ?? ''} · ${php(Q.figures(view(r)).total)} · ${r.status}${r.versions.length > 1 ? ` · ${r.versions.length} versions` : ''}`,
    () => openQuote(S, r.id, editor, onChange, true), 'cell cell-button st-quote-row'));
  return [...group('Quotations', ...(rows.length ? rows : [empty('No quotations yet: make one from Costing.')])), editor];
}

/** The editor for quotation `id`, drawn in `box`. `go`: bring it into view. */
export async function openQuote(S, id, box, onChange, go = false) {
  const st = S.store, rec = await st.get(id).catch(() => null);
  S.shown.quote = rec && !rec.archived ? id : null;
  if (!S.shown.quote) { box.replaceChildren(); return; }
  const v = latest(rec), f = Q.figures(view(rec, v)), locked = v.status !== 'draft';
  let image = v.image?.file ? { ...v.image, url: (await st.get(v.image.file))?.url } : v.image;
  const g = v.garment ?? {};
  const form = h('form', { class: 'st-form', id: 'st-quote-form' },
    ...group('Garment details', field('Garment', input('name', { value: g.name ?? '' })), field('Silhouette', input('silhouette', { value: g.silhouette ?? '' })), field('Neckline', input('neckline', { value: g.neckline ?? '' })),
      field('Fabric', input('fabric', { value: g.fabric ?? '' })), field('Details', input('details', { value: g.details ?? '' })), field('Length', input('length', { value: g.length ?? '' })), field('Includes', input('includes', { value: g.includes ?? '' }))),
    ...group('Price', field('Garment design and construction (₱)', input('price', { value: fixed(fromJSON(v.price), 2), inputmode: 'decimal' })),
      field('Additional services, one per line (Name = amount)', area('services', v.services.map((s) => `${s.name} = ${fixed(fromJSON(s.amount), 2)}`).join('\n'))),
      field('Payment shares (%)', input('shares', { value: v.shares.join('/') })), field('Valid for (days)', input('validDays', { value: String(v.validDays), inputmode: 'numeric' }))),
    ...group('What the client gets', field('Inclusions, one per line', area('inclusions', v.inclusions.join('\n'))), field('Terms and conditions, one per line', area('terms', v.terms.join('\n'), { rows: 4 }))));
  const picker = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': 'Design photo or sketch' });
  const thumb = h('div', { class: 'st-thumb' });
  const drawThumb = () => thumb.replaceChildren(...(image ? [h('img', { src: image.url, alt: 'The design photo or sketch' })] : [h('span', { class: 'muted small', text: 'No design photo yet: the PDF shows the Insert image box.' })]));
  drawThumb();
  const photoCells = [button(image ? 'Change the design photo or sketch' : 'Add a design photo or sketch', async () => {
    try { const p = await pickImage(picker); if (p) { image = p; drawThumb(); S.ctx.toast('Photo added: save to keep it (redrawn, without location or camera details).'); } } catch (e) { S.ctx.toast(e.message); }
  }, 'cell cell-button st-photo'), button('Remove the photo', () => { image = null; drawThumb(); }, 'cell cell-button st-photo-remove')];
  const read = () => {
    const x = valuesOf(form), days = Number(x.validDays);
    if (!Number.isInteger(days) || days < 1) throw new Error('Valid for: a whole number of days.');
    return { garment: Object.fromEntries(['name', 'silhouette', 'neckline', 'fabric', 'details', 'length', 'includes'].filter((k) => x[k]).map((k) => [k, x[k]])),
      price: toJSON(round(amount(x.price, 'The price'))), services: parseServices(x.services), shares: parseShares(x.shares), validDays: days,
      inclusions: linesOf(x.inclusions), terms: linesOf(x.terms) };
  };
  const save = async () => {
    const changes = read();
    if (image?.url && !image.file) { const f = await st.create('file', { kind: 'image', url: image.url, w: image.w, h: image.h }); image = { file: f.id, w: image.w, h: image.h, url: image.url }; }
    changes.image = image ? { file: image.file, w: image.w, h: image.h } : null;
    const versions = locked ? Q.revise(rec.versions, { ...changes, date: today() }) : [...rec.versions.slice(0, -1), { ...v, ...changes }];
    await st.update(id, { versions, status: 'draft' });
    await onChange();
    S.ctx.toast(locked ? `Saved as a new version, ${versions.at(-1).number}; the sent one is kept.` : 'Quotation saved.');
  };
  const status = async (to) => {
    const versions = [...rec.versions.slice(0, -1), Q.setStatus(v, to, today())];
    await st.update(id, { versions, status: to }); await onChange(); S.ctx.toast(`${v.number}: ${to}.`);
  };
  const name = `${v.number}.pdf`, text = Q.clientText(view(rec, v));
  const share = async () => {
    const file = new File([await pdfOf(st, rec, v)], name, { type: 'application/pdf' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: `Quotation ${v.number}`, text: `${Q.BUSINESS}: your quotation ${v.number}, ${php(f.total)}.` }); } catch (e) { if (e?.name !== 'AbortError') S.ctx.toast(e.message); return; }
    } else { S.ctx.deliver(file, name); S.ctx.toast('Sharing is not offered here: the PDF was saved; attach it in Messenger.'); }
    if (v.status === 'draft') await status('sent');
  };
  const print = async () => { const pdf = await pdfOf(st, rec, v), url = URL.createObjectURL(pdf), w = window.open(url, '_blank'); if (!w) S.ctx.deliver(pdf, name); setTimeout(URL.revokeObjectURL, 60000, url); };
  const mail = h('a', { class: 'cell cell-button st-mail', href: `mailto:${encodeURIComponent(rec.email ?? '')}?subject=${encodeURIComponent(`${Q.BUSINESS} quotation ${v.number}`)}&body=${encodeURIComponent(text)}` }, 'Email the quotation');
  const order = (await st.list('order')).find((o) => (o.quotationId ? o.quotationId === id : o.quotation === rec.number));
  const actions = [
    button(locked ? 'Save as a new version' : 'Save changes', () => save().catch((e) => S.ctx.toast(e.message)), 'cell cell-button st-quote-save'),
    button('Preview the PDF', async () => S.ctx.deliver(await pdfOf(st, rec, v), name), 'cell cell-button st-quote-pdf'),
    button('Print', print, 'cell cell-button st-quote-print'), mail,
    button('Share (Messenger, Viber, …)', () => share().catch((e) => S.ctx.toast(e.message)), 'cell cell-button st-quote-share'),
    v.status === 'draft' ? button('Mark as sent', () => status('sent'), 'cell cell-button st-quote-sent') : null,
    ['draft', 'sent'].includes(v.status) ? button('The client approved it', () => status('approved'), 'cell cell-button st-quote-approve') : null,
    ['draft', 'sent'].includes(v.status) ? button('The client declined it', () => status('declined'), 'cell cell-button st-quote-decline') : null,
    v.status === 'approved' && !order ? button('Make the production order', async () => {
      const number = rec.number.replace(/^TDR-/, 'ORD-');
      const o = await st.create('order', { number, quotation: rec.number, quotationId: id, version: v.number, client: rec.client, clientName: rec.clientName, garment: v.garment?.name ?? 'Custom garment', date: today(), stage: 'Design approval' });
      await st.create('costing', { kind: 'order', order: number, orderId: o.id, price: toJSON(f.total), schedule: f.schedule.map((s) => ({ share: s.share, stage: s.stage, amount: toJSON(s.amount) })) }); // money apart, sealed with the finance key
      await onChange(); S.ctx.toast(`Order ${number} made from ${v.number}.`);
    }, 'cell cell-button st-quote-order') : null,
    order ? h('div', { class: 'cell muted', text: `Production order ${order.number} (${order.stage}).` }) : null,
  ];
  const history = rec.versions.map((x) => h('div', { class: 'cell st-quote-v' }, h('span', { class: 'cell-label', text: x.number }),
    h('span', { class: 'cell-value muted', text: `${x.date} · ${php(Q.figures(view(rec, x)).total)} · ${x.status}` })));
  box.replaceChildren(h('h2', { class: 'st-h', text: `${v.number} · ${rec.clientName}` }),
    h('p', { class: 'footnote', text: `${php(f.total)} · ${f.schedule.map((s) => `${s.share}% ${php(s.amount)}`).join(' · ')} · valid until ${Q.longDate(f.validUntil)} · ${v.status}${locked ? '. Saving changes makes a new version; this one is kept.' : ''}` }),
    form, ...group('Design photo or sketch', thumb, ...photoCells), picker, ...group('Send', ...actions), ...group(`Versions (${rec.versions.length})`, ...history),
    rec.inputs ? h('p', { class: 'footnote st-internal', text: `For you only, never on the quotation: ${rec.method ?? ''} pricing; material ${php(fromJSON(rec.inputs.material))}, labor ${fixed(fromJSON(rec.inputs.hours), 2)} h ${php(fromJSON(rec.inputs.labor))}.` }) : null);
  if (go) box.scrollIntoView?.({ block: 'nearest' });
}
