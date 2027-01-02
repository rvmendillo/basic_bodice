// Lists as an accountant knows them (story 11.7; spec studio-screens): filtered by status, period and person, sorted by any column,
// searched, and added up. On a wide screen a table, with what one can do at the end of each line; on a narrower one the rows one
// knows, with the same filters above them and the total under them.
import { cmp, php, sum } from './money.js';
import { PERIODS, periodOf } from './books.js';
import { h, button, empty, put } from './kit.js';

/** Whether there is room for tables now, as for the menu on the left (css/styles.css); ui.js draws the tab again when that changes (an iPad is turned). */
export const WIDE = matchMedia('(min-width: 900px) and (min-height: 501px)');
const PAGE = 50, FEW = 8;

/** The filter of a period, by the day `day(x)` of each line. */
export const byPeriod = (D, day, name = 'Dates') => ({ id: 'period', name, options: [['', 'All dates'], ...PERIODS.filter(([k]) => k !== 'all')], test: (x, v) => { const p = periodOf(v, D.day), d = day(x); return d >= p.from && d <= p.to; } });
/** The filter of one of those who are in the lines: `who(x)` gives [id, name], or null. */
export const byWho = (rows, who, name, all) => ({ id: 'who', name, options: [['', all], ...[...new Map(rows.map(who).filter(Boolean))].sort(([, a], [, b]) => a.localeCompare(b))], test: (x, v) => who(x)?.[0] === v });
/** The filter of a state: `options` [[value, name]], and whether a line is in one. */
export const byState = (options, test, name = 'Status', all = 'All', id = 'state') => ({ id, name, options: [['', all], ...options], test });

/** Two values of a column: exact amounts, numbers, or words. What is empty comes last, whichever way the list is sorted. */
const order = (a, b, down) => {
  const none = (v) => v === '' || v == null;
  if (none(a) || none(b)) return none(a) - none(b);
  const d = typeof a === 'object' ? cmp(a, b) : typeof a === 'number' ? a - b : String(a).localeCompare(String(b), undefined, { numeric: true });
  return down ? -d : d;
};
const key = ([page, args]) => `to:${page}:${args.id ?? args.order ?? ''}`;
/** What can be done with a line: the likeliest as a button, the others in the device's own menu. `list`: [[what, page, args]]. */
function actions(S, name, [first, ...more]) {
  if (!first) return null;
  const menu = more.length ? h('select', { class: 'st-do-more', 'aria-label': `More for ${name}` }, h('option', { value: '' }, '▾'), ...more.map(([what], i) => h('option', { value: String(i) }, what))) : null;
  menu?.addEventListener('change', () => { const [, ...to] = more[menu.value]; menu.value = ''; S.tapped = menu; return S.go(...to); });
  return h('span', { class: 'st-do' }, button(first[0], () => S.go(...first.slice(1)), 'nav-text st-do-first'), menu);
}

/**
 * A list `id` of lines `rows`. `cols`: [{ id, name, text(x), by(x) (what it is sorted by; the text, when left out), money (an exact
 * amount: at the right, and added up), num (at the right, not added up), day (the newest first), short (on one line), tone(x) }];
 * the first names a line. `open(x)`: [page, args]; `row(x)`: the line on a phone; `acts(x)`: [[what, page, args]]; `gone(x)`: it
 * counts for nothing any more; `sort`: [column, downwards]. `filters`: byPeriod, byWho, byState; `start`: what is chosen in them at
 * first; `what`, `one`: "invoices", "invoice"; `none`: said when there is nothing; `before`: rows that are always there.
 */
export function table(S, id, { rows, cols, filters = [], open, row, acts = null, gone = () => false, sort, start = {}, what, one = what.slice(0, -1), none, before = [], cls = '' }) {
  const now = (S.shown.lists[id] ??= { find: '', n: PAGE, by: sort[0], down: sort[1], on: { ...start } }), box = h('div', { class: `st-table-box ${cls}`.trim() }), sums = cols.filter((c) => c.money), right = (c) => (c.money || c.num ? 'st-num' : c.day || c.short ? 'st-short' : null), falls = (c) => !!(c.money || c.num || c.day);
  const said = new Map(rows.map((x) => [x, cols.map((c) => c.text(x)).join(' ').toLowerCase()])), by = (c) => c.by ?? c.text, chosen = () => filters.filter((f) => now.on[f.id]);
  const asTable = (shown, count, total) => {
    const col = cols.find((c) => c.id === now.by), first = cols.findIndex((c) => c.money), till = first < 0 ? cols.length : first;
    return h('div', { class: 'group table-wrap', tabindex: 0, role: 'region', 'aria-label': `All ${what}` }, h('table', { class: 'st-table' },
      h('thead', {}, h('tr', {}, ...cols.map((c) => h('th', { scope: 'col', class: right(c), 'aria-sort': c === col ? (now.down ? 'descending' : 'ascending') : null }, h('button', { type: 'button', class: 'sort', name: `sort-${c.id}`, onclick: () => { now.down = c === col ? !now.down : falls(c); now.by = c.id; draw(); } }, c.name, h('span', { 'aria-hidden': 'true', text: c === col ? (now.down ? ' ↓' : ' ↑') : '' })))), acts ? h('th', { scope: 'col', class: 'st-num' }, 'Action') : null)),
      h('tbody', {}, ...shown.map((x) => { const to = open(x); return h('tr', { class: gone(x) ? 'st-gone' : null, 'data-k': key(to), onclick: (e) => { if (e.target.closest('button, select')) return; S.tapped = e.currentTarget; S.go(...to); } },
        ...cols.map((c, i) => h('td', { class: [right(c), c.tone?.(x)].filter(Boolean).join(' ') || null }, i ? c.text(x) : button(c.text(x), () => S.go(...to), `st-open st-to-${to[0]}`))), acts ? h('td', { class: 'st-num st-act-cell' }, actions(S, cols[0].text(x), acts(x))) : null); })),
      h('tfoot', {}, h('tr', {}, h('th', { scope: 'row', colspan: till }, sums.length ? `Total, ${count}` : count), ...cols.slice(till).map((c) => h('td', { class: 'st-num', text: c.money ? total[sums.indexOf(c)] : '' })), acts ? h('td') : null))));
  };
  const draw = () => {
    const words = now.find.toLowerCase().split(/\s+/).filter(Boolean), col = cols.find((c) => c.id === now.by);
    const found = rows.filter((x) => chosen().every((f) => f.test(x, now.on[f.id])) && words.every((w) => said.get(x).includes(w))).sort((a, b) => order(by(col)(a), by(col)(b), now.down));
    const shown = found.slice(0, now.n), total = sums.map((c) => php(sum(found.filter((x) => !gone(x)).map(by(c))))), count = `${found.length} ${found.length === 1 ? one : what}`;
    const more = found.length > now.n ? button(`Show ${Math.min(PAGE, found.length - now.n)} more of ${found.length}`, () => { now.n += PAGE; draw(); }, 'cell cell-button st-show-more') : null;
    put(S, box, WIDE.matches && found.length ? [asTable(shown, count, total), more ? h('div', { class: 'group' }, more) : null]
      : [h('div', { class: 'group' }, ...shown.map(row), more, found.length ? null : empty(rows.length ? 'Nothing like that in the list.' : none), found.length && sums.length ? h('div', { class: 'cell st-total st-table-sum' }, h('span', { class: 'cell-label', text: `Total, ${count}` }), h('span', { class: 'cell-value', text: sums.map((c, i) => (sums.length > 1 ? `${c.name} ${total[i]}` : total[i])).join('\n') })) : null)]);
    clear.hidden = !chosen().length && !now.find;
  };
  const pick = (name, options, value, set) => h('label', { class: 'st-filter' }, h('span', { text: name }), h('select', { name: `f-${name.toLowerCase().replace(/\W+/g, '-')}`, onchange: (e) => { set(e.target.value); now.n = PAGE; draw(); } }, ...options.map(([v, t]) => h('option', { value: v, selected: v === value }, t))));
  const clear = button('Clear', () => { now.on = {}; now.find = ''; return S.redraw(); }, 'nav-text st-clear');
  const find = rows.length > FEW || now.find ? h('input', { type: 'search', class: 'st-find', 'aria-label': `Search ${what}`, placeholder: `Search ${what}`, value: now.find, oninput: (e) => { now.find = e.target.value.trim(); now.n = PAGE; draw(); } }) : null;
  const ways = () => cols.flatMap((c) => { const d = falls(c) ? ['down', 'up'] : ['up', 'down']; return [[`${c.id} ${d[0]}`, c.name], [`${c.id} ${d[1]}`, `${c.name}, ${c.day ? 'oldest first' : falls(c) ? 'smallest first' : 'Z to A'}`]]; });
  const few = !WIDE.matches && !now.more && filters.length > 1 && !filters.slice(1).some((f) => now.on[f.id]), more_ = few ? button('More filters', () => { now.more = true; return S.redraw(); }, 'nav-text st-more-filters') : null; // on a phone the first one, and the others when asked for
  const bar = rows.length ? h('div', { class: 'st-filters', role: 'group', 'aria-label': `Filter the ${what}` }, ...(few ? filters.slice(0, 1) : filters).map((f) => pick(f.name, f.options, now.on[f.id] ?? '', (v) => { now.on[f.id] = v; })),
    WIDE.matches ? null : pick('Sort by', ways(), `${now.by} ${now.down ? 'down' : 'up'}`, (v) => { const [c, way] = v.split(' '); now.by = c; now.down = way === 'down'; }), more_, clear) : null;
  draw();
  return [before.some(Boolean) ? h('div', { class: 'group st-before' }, ...before) : null, bar, find, box];
}
/** List `id` with these filters, from a figure that counts them: { state: 'late' }. */
export const filtered = (S, id, on, sort) => { S.shown.lists[id] = { find: '', n: PAGE, by: sort[0], down: sort[1], on }; };
