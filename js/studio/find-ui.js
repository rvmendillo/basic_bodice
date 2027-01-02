// Find and Add, at the top of every tab (story 11.2; spec studio-screens): Find looks through the records and the Studio's
// places as one types, and shows the last opened records with nothing typed; Add has every form in one place, those for what
// is open first. What they offer: find.js.
import { find, named, remembered, placesFor, addsFor, addsHere } from './find.js';
import { h, section, row, to, page, few, put, empty } from './kit.js';

const LAST = 8, key = (S) => `recent:${S.user}`;
/** Remember on this device that a record was opened: its page and its id, nothing of what it says. */
export async function opened(S, { page: name, id }) {
  if (!remembered(name, id)) return;
  const was = (await S.box.get(key(S))) ?? [], next = [`${name}:${id}`, ...was.filter((x) => x !== `${name}:${id}`)].slice(0, LAST * 2);
  await S.box.put(key(S), next);
}
const lastOpened = async (S, D) => ((await S.box.get(key(S))) ?? []).map((x) => { const i = x.indexOf(':'); return named(D, S.role, x.slice(0, i), x.slice(i + 1)); }).filter(Boolean).slice(0, LAST);
const place = (S) => (p) => to(S, p.title, p.page, p.args, 'st-place');

export const findPages = {
  async find(S, D) {
    const box = h('div', { class: 'st-found' }), last = await lastOpened(S, D);
    const draw = () => {
      const text = S.shown.find ?? '', { places, kinds } = find(D, S.role, text);
      put(S, box, text ? [...kinds.map((k) => few(S, `found:${k.page}`, `${k.name} (${k.found.length})`, k.found.map((x) => () => to(S, { title: x.title, sub: x.sub }, k.page, { id: x.id }, 'st-found-row')))), places.length ? section('In the Studio', places.map(place(S))) : null, kinds.length || places.length ? null : section('', [empty(`Nothing found for "${text}".`)])]
        : [last.length ? section('Last opened', last.map((x) => to(S, { title: x.title, sub: x.sub }, x.page, { id: x.id }, 'st-found-row'))) : null, ...placesFor(S.role).map(([part, all]) => section(part, all.map(place(S))))]);
    };
    draw();
    return page('Find', '', h('input', { type: 'search', class: 'st-find st-find-all', 'data-search': true, enterkeyhint: 'search', 'aria-label': 'Find anything in the Studio', placeholder: 'Name, number, fabric, place', value: S.shown.find ?? '', oninput: (e) => { S.shown.find = e.target.value.trim(); for (const k of Object.keys(S.shown.lists)) if (k.startsWith('found:')) delete S.shown.lists[k]; draw(); } }), box);
  },
  add(S, D) {
    const now = addsHere(D, S.role, S.under()), open = (a, cls) => row({ title: a.title, sub: a.sub, k: `add:${a.page}:${a.args.id ?? ''}`, cls: `st-to-${a.page} ${cls}`, onclick: () => S.done(a.page, a.args) }); // the form takes this page's place: once saved, one is back where one was
    return page('Add', '', now ? section(now.title, now.adds.map((a) => open(a, 'st-add-here'))) : null, ...addsFor(S.role).map(([part, all]) => section(part, all.map((a) => open(a, 'st-add-any')))));
  },
};
