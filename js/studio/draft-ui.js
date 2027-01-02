// What a client has in the Dressmaker on this device, on the Studio's screens (story 11.5; spec studio-atelier): their draft
// on their page, each row opening its place there, and offered where a garment is named or a fabric is counted. It is
// offered, and never filled in by itself: the person taps it, and may type something else afterwards.
import { profileOf } from './people.js';
import { draftedFrom, needOf, sheetLines } from './drafted.js';
import { FABRIC_WIDTHS, eighths } from '../cutting.js';
import { h, say, row, section, facts, button, plural } from './kit.js';

/** Whether somebody chose or began something in profile `p`: until then it is only the block every new client has. */
const begun = (p) => !!p.style || p.garment === 'skirt' || p.done.length > 0 || sheetLines(p).length > 0;
/** Client `id`'s draft on this device: { p (their profile), … } (drafted.js), or null when none was begun here. */
export async function draftFor(S, id) {
  const p = id ? await profileOf(S, id) : null;
  return p && begun(p) ? { p, ...await draftedFrom(p) } : null;
}
const drawn = (d) => (d.drawing ? h('img', { class: 'st-thumb-img st-drawn', alt: '', src: `data:image/svg+xml,${encodeURIComponent(d.drawing)}` }) : null);
const far = (d) => d.why || (d.done ? `${d.done} of ${d.steps} steps drafted` : 'Not begun yet');
const fabric = (d) => d.need && FABRIC_WIDTHS.map((w) => `${eighths(d.need(w).yards)} yd of ${w}″`).join(', ');

/** On a client's page: what they have in the Dressmaker here. */
export async function draftBox(S, id) {
  const p = await profileOf(S, id);
  if (!p) return null;
  const d = { p, ...await draftedFrom(p) }, at = (view) => () => S.ctx.openProfile(p.id, view), listed = sheetLines(p);
  return section('In the Dressmaker, on this device', [row({ k: 'in:steps', cls: 'st-draft-at', title: d.style, sub: far(d), image: drawn(d), onclick: at('view-steps') }),
    d.need && begun(p) ? row({ k: 'in:cut', cls: 'st-draft-cut', title: 'Fabric it needs', sub: fabric(d), onclick: at('view-cut') }) : null,
    p.client?.notes ? row({ k: 'in:notes', cls: 'st-draft-notes', title: 'Notes', sub: p.client.notes, onclick: at('view-clients') }) : null,
    listed.length ? row({ k: 'in:spec', cls: 'st-draft-spec', title: 'Materials on the spec sheet', sub: listed.join(', '), onclick: at('view-spec') }) : null]);
}

/** A button that fills `field` with what the draft calls the garment, for as long as something else stands there. */
export function callIt(d, field) {
  const b = button(`Call it “${d.garment}”, as in the draft`, () => { field.value = d.garment; field.dispatchEvent(new Event('input', { bubbles: true })); }, 'cell cell-button st-from-name');
  const follow = () => { b.hidden = field.value.trim() === d.garment; };
  field.addEventListener('input', follow); follow();
  return b;
}
/** What a new costing offers from draft `d`: what it is and the fabric it needs, its name for `field`, the client's notes, and the spec sheet's materials to tick off. */
export function offered(d, field) {
  const listed = sheetLines(d.p);
  return section('From the draft', [row({ cls: 'st-from-draft', title: d.style, sub: far(d), image: drawn(d) }), ...facts([['Fabric it needs', fabric(d)], ['Notes in the Dressmaker', d.p.client?.notes]]), callIt(d, field),
    listed.length ? h('details', { class: 'st-fold st-from-sheet' }, h('summary', { class: 'cell cell-button' }, h('span', { class: 'cell-label', text: `Spec sheet: ${plural(listed.length, 'material')} to check` }), h('span', { class: 'chev st-here', 'aria-hidden': 'true', text: '›' })),
      ...listed.map((t) => h('label', { class: 'cell st-check' }, h('input', { type: 'checkbox' }), h('span', { class: 'cell-label', text: t })))) : null]);
}
/**
 * The line under a quantity of fabric: how much of it the draft needs, and a tap types that. `qty`, `unit`: the fields. Its
 * `follow(draft, material)` is called when one of those, or what is typed, is another one.
 */
export function needLine(qty, unit, cls) {
  let n = null;
  const b = button('', () => { qty.value = n.qty; unit.value = n.unit; qty.dispatchEvent(new Event('input', { bubbles: true })); }, `${cls} st-need`);
  b.hidden = true;
  const typed = () => { b.hidden = !n || (qty.value.trim() === n.qty && unit.value === n.unit); };
  b.follow = (draft, m) => {
    n = needOf(draft, m);
    if (n) say(b, `The draft needs ${n.qty} ${n.unit} at ${m.width}″${n.wide.length ? `, and more for ${n.wide.join(' and ')}, wider than the folded fabric` : ''}: use it`);
    typed();
  };
  for (const el of [qty, unit]) { el.addEventListener('input', typed); el.addEventListener('change', typed); }
  return b;
}
