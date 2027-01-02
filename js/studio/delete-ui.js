// Deleting (story 11.4; specs studio-data, studio-screens): one page for every kind of record. It says what goes with it and
// asks about what may stay; then all of that is gone from the lists, the totals and the books at once. Undo brings it back as
// it was, and so does the Audit log later.
import { thisOne } from './words.js';
import { belongings, called, mayDelete } from './belongs.js';
import { linkProfiles, profileOf } from './people.js';
import { can } from './roles.js';
import { moveRow } from './stock-ui.js';
import { h, field, input, check, page, section, line, note, formPage, overClosed } from './kit.js';

const MEANT = { order: 'This is for an order recorded by mistake. When a client cancels, use “Cancel this order” instead: the books then show what happened.', payment: 'This is for a payment recorded by mistake. To keep it in the list at ₱0.00 with a reason, void it instead.' };
/** What the person was told of what goes, to see whether it is still so. */
const told = (b) => JSON.stringify([b.goes.map(([t]) => t), b.may.map((m) => m.says)]);
/** The Dressmaker's clients follow when one of the records `ids`, deleted or back, is a client or their measurements. */
const follow = async (S, D, ids) => { if (can(S.role, 'designs') && ids.some((i) => ['client', 'measurement'].includes(D.kept(i)?.type))) await linkProfiles(S); };
/** Bring deleted records back, all together. */
export async function bringBack(S, ids, name, why = '') {
  await overClosed(S, () => S.store.bringBack(ids), why); await follow(S, await S.data(), ids); await S.redraw();
  S.ctx.toast(`${name}: back as it was.`);
}

export const deletePages = {
  async delete(S, D, { id }) {
    const r = D.get(id);
    if (!r || !mayDelete(S.role, r)) return null;
    const name = called(D, r), title = `Delete ${S.word(thisOne(r))}?`, b = belongings(D, r), drafts = r.type === 'client' && S.ctx.profiles && await profileOf(S, id);
    if (b.stops) return page(title, name, section('', [h('div', { class: 'cell st-stops', text: S.word(b.stops) })]), b.way.length ? section('What needs it', b.way.map((e) => moveRow(S, D, e))) : null);
    return formPage(S, `delete:${id}`, title, { sub: name, cls: 'st-delete-form', save: 'Delete', saveCls: 'danger st-delete-go', run: async (v, now) => {
      const x = belongings(now, now.get(id) ?? r);
      if (x.stops) throw new Error(x.stops);
      if (told(x) !== told(b)) throw new Error('Something was recorded for it meanwhile. Go back, and open this page again.');
      const all = [...new Set([id, ...x.goes.flatMap(([, list]) => list), ...x.may.filter((m) => v[`also-${m.key}`]).flatMap((m) => m.ids)])];
      await S.store.remove(all, v.why); for (const i of all) S.drop(i);
      await follow(S, now, all);
      return { text: `Deleted: ${name}.`, undo: () => bringBack(S, all, name, 'Undone') };
    } },
    b.goes.some(([t]) => t) ? section('Deleted with it', b.goes.filter(([t]) => t).map(([t]) => line(S.word(t), '', 'st-goes'))) : null, b.may.length ? section('Delete these too?', b.may.map((m) => check(`also-${m.key}`, S.word(m.says), m.on))) : null,
    h('div', { class: 'group' }, field('Why', input('why', { placeholder: 'Optional' }))),
    note([S.word(b.stays), drafts ? 'Their drafts in the Dressmaker stay.' : '', S.word(MEANT[r.type] ?? ''), 'It leaves every list and total at once. Who deleted it, when and why is kept in the Audit log, and it can be brought back.'].filter(Boolean).join(' ')));
  },
};
