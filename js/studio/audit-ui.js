// The Audit log on screen (story 11.4; spec studio-audit-log), for the owner and accounting: everything that was done in the
// Studio, the newest first, by person, kind of record, action and period, and by words. An entry opens with what was there
// before and after; what was deleted is brought back from here. Nothing on these pages changes an entry.
import { checked, logKey } from './audit.js';
import { GROUPS, ACTION_NAMES, actionName, fieldName, kindName, reasonOf, thisOne, valueText } from './words.js';
import { ROLES } from './roles.js';
import { periodOf } from './books.js';
import { called, mayDelete } from './belongs.js';
import { mayOpen } from './find.js';
import { bringBack } from './delete-ui.js';
import { today, plusDays, h, field, select, section, to, page, facts, note, empty, button, plural, shortDay, put } from './kit.js';

const PAGE = 30;
const SPANS = [['all', 'Any time'], ['day', 'Today'], ['week', 'The last 7 days'], ['month', 'This month'], ['last-month', 'Last month'], ['year', 'This year'], ['last-year', 'Last year']];
/** The first and last day of a span. */
const within = (span, day) => ({ day: { from: day, to: day }, week: { from: plusDays(day, -6), to: day } }[span] ?? periodOf(span, day));
/** The page that shows a record of each type. */
const SHOWN_ON = { client: 'client', design: 'design', order: 'order', quotation: 'quote', material: 'material', supplier: 'supplier', payment: 'payment', expense: 'expense', fitting: 'fitting', campaign: 'campaign', inquiry: 'inquiry', post: 'post' };
const shownOn = (r) => SHOWN_ON[r.type] ?? { stock: r.kind === 'purchase' ? null : 'move', payable: r.kind === 'bill' ? 'bill' : 'bill-paid', costing: r.kind === 'sheet' ? 'sheet' : null }[r.type] ?? null;
const clock = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), dayIn = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const when = (iso, D) => (iso ? `${dayIn(iso) === today() ? 'today' : shortDay(dayIn(iso), D.day)}, ${clock(iso)}` : 'on a day that is not known');

/**
 * The log as lines, the newest first: [{ key, d, n, at, user, name, role, where, action, type, kind, id, title, changes, why,
 * group, with }], with { devices: Map(device → its entries), sealed: how many cannot be read }. Opened once; then only what is new.
 */
async function readLog(S, D) {
  const be = S.store.backend, kept = (S.logged ??= new Map()), lines = [], devices = new Map();
  let sealed = 0;
  for (const e of await be.entries()) {
    const key = logKey(e.d, e.n);
    if (kept.get(key)?.ct !== e.ct) kept.set(key, { ct: e.ct, body: await S.store.readEntry(e) });
    devices.set(e.d, [...(devices.get(e.d) ?? []), e]);
    const { body } = kept.get(key), name = (id, title) => { const r = D.kept(id); return r ? called(D, r, title) : title ?? ''; };
    if (!body) sealed++;
    else if (body.action === 'before') body.old.forEach(([at, user, action, type, id], i) => lines.push({ key: `${key}/${i}`, d: e.d, n: e.n, at, user, action, type, id, kind: D.kept(id)?.kind, title: name(id), old: true }));
    else lines.push({ key, d: e.d, n: e.n, ...body, title: name(body.id, body.title) });
  }
  // changes that came from a device with an earlier version: it writes no log, so only the last one of each record is known
  for (const r of await be.all({ large: false })) {
    const [ms, , ...of] = String(r.hlc).split('-'), d = of.join('-');
    if (d && !devices.has(d) && Number(ms) > 0) { const rec = D.kept(r.id); if (rec) lines.push({ key: `${d}/${r.id}`, d, at: new Date(Number(ms)).toISOString(), action: 'update', type: r.type, kind: rec.kind, id: r.id, title: called(D, rec), old: true, earlier: true }); }
  }
  return { lines: lines.sort((a, b) => String(b.at).localeCompare(String(a.at)) || (b.n ?? 0) - (a.n ?? 0)), devices, sealed };
}
/** Who did it, as the people here are called; the device where no name is known. */
const personOf = (S, x) => x.name || S.ctx.people().find((p) => p.id === x.user)?.name || (x.earlier || (x.user && x.user !== 'owner' && !x.role) ? 'Someone' : ROLES[x.role]?.name ?? 'The owner');
const deviceOf = (S, x) => (x.d === S.device ? 'this device' : x.where || `device ${x.d.slice(0, 6)}`);
/** What was done, in a line: "Deleted payment: ₱5,000.00, order ORD-2027-001". */
const doneIn = (S, x) => { const what = x.type ? kindName(x.type, x.kind).toLowerCase() : ''; return [S.word(`${actionName(x.action)}${what ? ` ${what}` : ''}`), x.title].filter(Boolean).join(what ? ': ' : ' '); };
const lineRow = (S, D, x) => to(S, { title: doneIn(S, x), sub: `${personOf(S, x)} · ${when(x.at, D)}${reasonOf(x) ? ` · ${reasonOf(x)}` : ''}` }, 'audit-entry', { id: x.key }, `st-log${x.action === 'delete' ? ' st-log-deleted' : ''}`);

/** Whether the log is whole, in words; what is wrong is said in red. */
async function wholeness(S, log) {
  const wrong = [], of = (d) => (d === S.device ? 'this device' : log.lines.find((x) => x.d === d && x.where)?.where ?? `device ${d.slice(0, 6)}`);
  for (const [d, entries] of log.devices) {
    const { missing, changed } = await checked(entries);
    if (missing) wrong.push(`${plural(missing, 'entry', 'entries')} of ${of(d)} ${missing === 1 ? 'is' : 'are'} missing.`);
    if (changed.length) wrong.push(`${changed.length === 1 ? `Entry ${changed[0]}` : `Entries ${changed.join(', ')}`} of ${of(d)} ${changed.length === 1 ? 'was' : 'were'} changed outside the app.`);
  }
  if (log.sealed) wrong.push(`${plural(log.sealed, 'entry', 'entries')} cannot be read with the keys on this device.`);
  const n = [...log.devices.values()].reduce((k, l) => k + l.length, 0);
  return wrong.length ? note(wrong.join(' '), 'st-wrong st-log-state') : note(`Complete: ${plural(n, 'entry', 'entries')} from ${plural(log.devices.size, 'device')}, none missing and none changed. Nobody can change or delete an entry in the app.`, 'st-log-state');
}

export const auditPages = {
  async audit(S, D, { show = '' }) {
    const now = ((S.shown.audit ??= {})[show] ??= { who: '', what: '', done: show, span: 'all', find: '', n: PAGE }), log = await readLog(S, D), people = [...new Set(log.lines.map((x) => personOf(S, x)))].sort((a, b) => a.localeCompare(b)), box = h('div', { class: 'group st-log-list' });
    const text = (x) => [doneIn(S, x), personOf(S, x), reasonOf(x), ...(x.changes ?? []).flat()].filter((v) => v !== null && v !== undefined).map(String).join(' ').toLowerCase();
    const draw = () => {
      const { from, to: until } = within(now.span, D.day), types = GROUPS.find(([k]) => k === now.what)?.[2], words = now.find.toLowerCase().split(/\s+/).filter(Boolean), narrow = !!(types || words.length);
      const some = log.lines.filter((x) => (narrow || !x.with) && (!now.who || personOf(S, x) === now.who) && (!types || (types.length ? types.includes(x.type) : !x.type)) && (!now.done || x.action === now.done) && dayIn(x.at) >= from && dayIn(x.at) <= until && words.every((w) => text(x).includes(w)));
      put(S, box, [...some.slice(0, now.n).map((x) => lineRow(S, D, x)), some.length > now.n ? button(`Show more (${some.length - now.n})`, () => { now.n += PAGE; draw(); }, 'cell cell-button st-show-more') : null, some.length ? null : empty(log.lines.length ? 'Nothing like that in the log.' : 'Nothing was done yet.')]);
    };
    const pick = (key, label, options) => { const s = select(key, options, now[key], label); s.addEventListener('change', () => { now[key] = s.value; now.n = PAGE; draw(); }); return field(label, s); }, state = h('div', {});
    draw(); wholeness(S, log).then((el) => state.replaceChildren(el));
    return page(show === 'delete' ? 'Deleted records' : 'Audit Log', show === 'delete' ? 'Open one to bring it back' : 'Everything done in the Studio', h('div', { class: 'group st-log-filter' }, pick('who', 'Who', [['', 'Everyone'], ...people.map((p) => [p, p])]), pick('what', 'What', [['', 'Everything'], ...GROUPS.map(([k, t]) => [k, S.word(t)])]), pick('done', 'Done', [['', 'Any action'], ...ACTION_NAMES]), pick('span', 'When', SPANS)),
      h('input', { type: 'search', class: 'st-find', 'data-search': true, 'aria-label': 'Search the log', placeholder: 'Search the log', value: now.find, oninput: (e) => { now.find = e.target.value.trim(); now.n = PAGE; draw(); } }), box, state);
  },
  async 'audit-entry'(S, D, { id }) {
    const log = await readLog(S, D), x = log.lines.find((l) => l.key === id);
    if (!x) return null;
    const rec = x.id && D.kept(x.id), gone = rec && D.gone.has(x.id), open = rec && !gone && shownOn(rec), others = x.group ? log.lines.filter((l) => l.group === x.group && l.key !== x.key) : [], how = { nameOf: (v) => { const r = D.kept(v); return r ? called(D, r) || kindName(r.type, r.kind) : null; }, dayOf: (v) => (v.length > 10 ? when(v, D) : shortDay(v, D.day)) };
    const back = gone && mayDelete(S.role, rec) ? [rec, ...[...D.gone.values()].filter((r) => r !== rec && r.deleted.group === rec.deleted.group)] : [];
    return page(doneIn(S, x), `${personOf(S, x)}, ${when(x.at, D)}`,
      section('', [...facts([['Role', x.name && ROLES[x.role]?.name], ['On', deviceOf(S, x)], ['Why', reasonOf(x)]]), open && mayOpen(S.role, open) ? to(S, S.word(`Open ${thisOne(rec)}`), open, { id: x.id }, 'st-log-open') : null,
        back.length ? button('Bring it back', () => bringBack(S, back.map((r) => r.id), called(D, rec)), 'cell cell-button st-log-back') : null]),
      x.changes?.length ? section(x.action === 'create' ? 'What was recorded' : 'Before and after', x.changes.map(([k, was, now]) => h('div', { class: 'cell st-long st-log-change' }, h('span', { class: 'cell-label', text: S.word(fieldName(k)) }), x.action === 'create' ? null : h('span', { class: 'st-was', text: `was ${valueText(x.type, k, was, how)}` }), h('span', { class: 'st-now', text: valueText(x.type, k, now, how) })))) : null,
      others.length ? section(x.with ? 'Done together with' : 'Together with it', others.map((l) => lineRow(S, D, l))) : null,
      note(x.earlier ? 'This change came from a device with an earlier version of the app, which keeps no log: only the last change of each record is known.' : x.old ? 'This was done before version 1.56.0, which was the first to keep the details.' : `Entry ${x.n} of ${deviceOf(S, x)}.`));
  },
};
