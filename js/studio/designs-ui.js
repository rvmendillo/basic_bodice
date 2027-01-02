// The design library (story 11.0 §1D; spec studio-atelier): every design with its category, details and photos or sketches,
// for a client or for no one yet. A design can be used for any client's quotation. Photos are redrawn without their metadata
// and kept encrypted, each as a record of its own.
import { photosOf, photoField } from './photos.js';
import { today, clientOptions, h, field, input, text, area, select, section, to, adds, page, facts, button, changedIn, need, formPage, archived, archiveButton, list, picture, photosFor, pickFiles, photo, thumbOf } from './kit.js';

/** The kinds of design (§1D). */
export const DESIGN_CATEGORIES = Object.freeze(['Evening gowns', 'Cocktail dresses', 'Bridal and entourage', 'Formal wear', 'Corsetry', 'Menswear', 'Casual wear', 'Custom projects']);
const DETAILS = [['silhouette', 'Silhouette'], ['neckline', 'Neckline'], ['sleeves', 'Sleeves'], ['skirt', 'Skirt'], ['fabrics', 'Fabrics'], ['colours', 'Colours'], ['embellishment', 'Embellishment'], ['time', 'Time to make']];
const TEXTS = [['description', 'Description'], ['construction', 'Construction notes'], ['notes', 'Notes']];
const FIELDS = (D, d = {}, client = d.client ?? '') => [h('div', { class: 'group' }, field('Name', input('name', { value: d.name ?? '', placeholder: 'Ivory column gown' })), field('Category', select('category', [['', '—'], ...DESIGN_CATEGORIES.map((c) => [c, c])], d.category ?? '')), field('For', select('client', clientOptions(D, 'No one yet'), client))),
  h('div', { class: 'group' }, ...DETAILS.map(([k, t]) => field(t, text(k, d[k] ?? '')))), h('div', { class: 'group' }, ...TEXTS.map(([k, t]) => field(t, area(k, d[k] ?? '', { rows: 2 }))))];
const named = (v) => need(v.name, 'name', 'Name the design.');
/** What a design says, for its page and the order's. */
export const designFacts = (d) => facts([...DETAILS, ...TEXTS].map(([k, t]) => [t, d[k]]));
/** A design's picture for a list, or null. */
export const thumb = (d) => (d.thumb || d.image?.url ? h('img', { class: 'st-thumb-img', src: d.thumb ?? d.image.url, alt: '' }) : null);

/** The library. */
export function designs(S, D) {
  const { shown } = S, all = D.live('design').sort((a, b) => a.name.localeCompare(b.name)), name = (id) => D.get(id)?.name ?? '', seen = shown.category ? all.filter((d) => d.category === shown.category) : all;
  const pick = select('category', [['', `All designs (${all.length})`], ...DESIGN_CATEGORIES.map((c) => [c, all.filter((d) => d.category === c).length]).filter(([, n]) => n).map(([c, n]) => [c, `${c} (${n})`])], shown.category ?? '', 'Category');
  pick.addEventListener('change', () => { shown.category = pick.value; S.redraw(); });
  return [list(S, 'designs', seen.map((d) => ({ text: [d.name, d.category, name(d.client), ...DETAILS.map(([k]) => d[k]), d.description, d.notes].join(' '),
    make: () => to(S, { title: d.name, sub: [d.category, name(d.client), d.colours].filter(Boolean).join(' · '), image: thumb(d) }, 'design', { id: d.id }, 'st-design') })),
  { cls: 'st-design-list', what: 'designs', none: S.word('No designs yet: keep sketches and photos here, for a client or for later.'), before: [adds(S, 'Add a design', 'design-new'), all.length ? field('Show', pick) : null] }),
  archived(S, 'old-designs', D.all('design').filter((d) => d.archived), (d) => d.name, 'st-restore-design', 'design')];
}

export const designPages = {
  'design-list': (S, D) => page('Designs', '', ...designs(S, D)),
  'design-new'(S, D, { client = '' }) {
    const photos = photosFor(S, 'Add photos or sketches', 'st-design-photo');
    return formPage(S, `design-new:${client}`, 'New design', { cls: 'st-design-form', save: 'Save the design', saveCls: 'st-design-save', run: async (v) => {
      named(v);
      const d = await S.store.create('design', { ...v, client: v.client || null, date: today(), thumb: await photos.thumb(), ...await photos.keep(S.store) });
      return [`Design ${v.name} saved.`, 'design', { id: d.id }];
    } }, h('div', { class: 'group' }, ...photos.cells), ...FIELDS(D, {}, client));
  },
  'design-edit': (S, D, { id }) => formPage(S, `design-edit:${id}`, 'Change the design', { sub: D.get(id)?.name, cls: 'st-design-edit', save: 'Save the design', run: async (v, _, el) => {
    named(v);
    const what = changedIn(el);
    if ('client' in what) what.client ||= null;
    if (Object.keys(what).length) await S.store.update(id, what);
    return `${v.name}: saved.`;
  } }, ...FIELDS(D, D.get(id))),
  design(S, D, { id }) {
    const d = D.get(id);
    if (!d) return null;
    const pics = photosOf(d), client = D.get(d.client), more = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, 'aria-label': 'More photos or sketches' });
    const save = async (patch, says) => { await S.store.update(id, patch); await S.redraw(); S.ctx.toast(says); };
    const remove = (p, i) => button('Remove', async () => {
      if (!confirm('Remove this picture from the design?')) return;
      const next = i === 0 ? pics[1] : null;
      if (p.file) await S.store.remove([p.file]);
      await save({ [p.key]: null, ...(i === 0 ? { thumb: next ? await thumbOf({ url: next.url ?? (await S.store.get(next.file)).url }) : null } : {}) }, 'Picture removed.');
    }, 'nav-text danger st-pic-remove');
    const add = async () => {
      const got = [];
      for (const f of await pickFiles(more)) got.push(await photo(f));
      if (!got.length) return;
      const patch = d.thumb ? {} : { thumb: await thumbOf(got[0]) };
      for (const p of got) { const f = await S.store.create('file', { kind: 'image', ...p }); Object.assign(patch, photoField(f.id, p)); }
      await save(patch, got.length > 1 ? `${got.length} pictures added.` : 'Picture added.');
    };
    return page(d.name, d.category, pics.length ? h('div', { class: 'st-pics' }, ...pics.map((p, i) => h('figure', { class: 'st-figure' }, picture(S, p, `${d.name}, picture ${i + 1}`), remove(p, i)))) : null,
      section('', [button(pics.length ? 'Add more pictures' : 'Add a photo or sketch', add, 'cell cell-button st-more-photos'), more]),
      section('', [client ? to(S, { title: 'For', value: client.name }, 'client', { id: client.id }) : null, S.store.finance ? adds(S, 'Work out its price', 'sheet', { id: 'new', design: id }, 'st-design-cost') : null]),
      section('', [...designFacts(d), to(S, client ? 'Change the design' : S.word('Change the design, or choose a client'), 'design-edit', { id })]),
      archiveButton(S, d, 'design', { cls: 'st-design-archive' }));
  },
};
