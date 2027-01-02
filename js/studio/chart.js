// The Dashboard's charts (story 11.7; spec studio-screens): columns for what came and went each month, a line for the money there is.
// One axis that begins at zero, a colour for each thing that is always the same one (css/styles.css), and the exact figures of a
// month above the chart: of the last one, or of the one that is tapped, pointed at, or reached with the keyboard. Nothing is
// only in the drawing: each month's button says its figures, and the report with the same figures is a tap away.
import { php } from './money.js';
import { h } from './kit.js';

const NS = 'http://www.w3.org/2000/svg', HIGH = 168, TOP = 10, BOTTOM = 24, AXIS = 44, THICK = 24, GAP = 2, ROUND = 4;
/** An exact amount as a number to draw with: every figure that is read comes from the exact one. */
export const size = (x) => Number(x.n) / Number(x.d);
/** The round steps of an axis from `min` to `max` (zero is always one of them): about four of them. */
export function steps(min, max) {
  const low = Math.min(0, min), high = Math.max(0, max), span = high - low || 1, rough = span / 3, ten = 10 ** Math.floor(Math.log10(rough)), step = [1, 2, 2.5, 5, 10].map((k) => k * ten).find((s) => s >= rough), out = [];
  for (let v = Math.floor(low / step) * step; v < high + step; v += step) out.push(Math.round(v * 100) / 100);
  return out.length > 1 ? out : [0, 1]; // nothing yet: a flat chart
}
/** A figure on an axis that reaches `most`: 0, 2,000; 20K; 1.5M. */
export function short(v, most) {
  const [by, letter] = most >= 1e6 ? [1e6, 'M'] : most >= 1e4 ? [1e3, 'K'] : [1, ''], x = Math.abs(v) / by;
  return v === 0 ? '0' : `${v < 0 ? '−' : ''}${x.toLocaleString('en-US', { maximumFractionDigits: 2 })}${letter}`;
}
/** A column from the zero line `zero` to `y`, rounded at the end that says how much. */
export function column(x, y, w, zero) {
  const r = Math.min(ROUND, Math.abs(zero - y), w / 2), up = y <= zero ? 1 : -1;
  return `M${x},${zero}V${y + up * r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + up * r}V${zero}Z`;
}
/**
 * Where everything stands in a chart `width` wide: { bands: [{ x, w, mid }], lines: [{ y, text }], zero, marks: [the path of each
 * value, by series and month] (columns), path, area, dots: [{ x, y }] (line) }. `series`: [[a number for each month]].
 */
export function layout({ kind, series, width }) {
  const all = series.flat(), ticks = steps(Math.min(...all), Math.max(...all)), low = ticks[0], high = ticks.at(-1), n = series[0].length, w = (width - AXIS) / n, most = Math.max(high, -low);
  const y = (v) => Math.round((TOP + (HIGH - TOP - BOTTOM) * (1 - (v - low) / (high - low))) * 10) / 10, bands = Array.from({ length: n }, (_, i) => ({ x: AXIS + i * w, w, mid: AXIS + (i + 0.5) * w })), out = { bands, lines: ticks.map((v) => ({ y: y(v), text: most === 1 && v ? '' : short(v, most) })), zero: y(0) };
  if (kind === 'columns') {
    const thick = Math.min(THICK, (w * 0.72 - GAP * (series.length - 1)) / series.length), wide = thick * series.length + GAP * (series.length - 1);
    return { ...out, marks: series.map((vs, s) => vs.map((v, i) => (v === 0 ? '' : column(Math.round((bands[i].mid - wide / 2 + s * (thick + GAP)) * 10) / 10, y(v), thick, out.zero)))) };
  }
  const dots = series[0].map((v, i) => ({ x: bands[i].mid, y: y(v) })), path = `M${dots.map((d) => `${d.x},${d.y}`).join('L')}`;
  return { ...out, dots, path, area: `${path}L${dots.at(-1).x},${out.zero}L${dots[0].x},${out.zero}Z` };
}

const svg = (tag, props, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); e.append(...kids.filter(Boolean)); return e; };
/**
 * A chart of months: `months` [{ name ("Dec"), full ("December 2026"), values (exact amounts, one for each of `series`), more ([[name,
 * amount]], said and not drawn), open (what a tap on the figures opens) }], `series` [{ name, tone }] (its colour), `kind`:
 * 'columns' or 'line'. `id`: which month is chosen stays through a redraw.
 */
export function chart(S, id, { kind, months, series }) {
  const last = months.length - 1, chosen = ((S.shown.charts ??= {}).at ??= {}), plot = h('div', { class: 'st-plot' }), says = h('button', { type: 'button', class: 'cell st-chart-says', 'data-k': `chart:${id}`, 'aria-live': 'polite', onclick: () => months[now()].open() }), now = () => Math.min(chosen[id] ?? last, last);
  const key = (tone) => h('span', { class: `st-key ${tone}`, 'aria-hidden': 'true' }), named = (m) => [...series.map((s, i) => [s.name, m.values[i], s.tone]), ...(m.more ?? []).map(([name, x]) => [name, x, ''])];
  const tell = () => { const m = months[now()]; says.replaceChildren(h('span', { class: 'st-chart-when' }, m.full, h('span', { class: 'chev', 'aria-hidden': 'true', text: '›' })), h('span', { class: 'st-chart-figures' }, ...named(m).map(([name, x, tone]) => h('span', { class: 'st-chart-figure' }, h('span', { class: 'st-chart-v', text: php(x) }), h('span', { class: 'st-chart-n' }, tone ? key(tone) : null, name))))); };
  const pick = (i) => { chosen[id] = i; tell(); plot.querySelectorAll('.st-band').forEach((b, j) => { b.setAttribute('aria-pressed', String(j === i)); }); plot.querySelectorAll('[data-i]').forEach((e) => { e.classList.toggle('on', e.dataset.i === String(i)); }); };
  const draw = (width) => {
    const at = layout({ kind, width, series: series.map((_, s) => months.map((m) => size(m.values[s]))) }), here = (i) => (i === now() ? ' on' : '');
    const shades = at.bands.map((b, i) => svg('rect', { class: `st-shade${here(i)}`, 'data-i': i, x: b.x, y: 0, width: b.w, height: HIGH - BOTTOM, rx: 6 })), grid = at.lines.flatMap((l) => [svg('line', { class: l.y === at.zero ? 'st-zero' : 'st-grid', x1: AXIS, x2: width, y1: l.y, y2: l.y }), Object.assign(svg('text', { class: 'st-tick', x: AXIS - 8, y: l.y + 4, 'text-anchor': 'end' }), { textContent: l.text })]);
    const names = at.bands.map((b, i) => Object.assign(svg('text', { class: 'st-tick', x: b.mid, y: HIGH - 6, 'text-anchor': 'middle' }), { textContent: months[i].name }));
    const marks = kind === 'columns' ? at.marks.flatMap((ds, s) => ds.map((d) => d && svg('path', { class: `st-mark ${series[s].tone}`, d }))) : [svg('path', { class: `st-area ${series[0].tone}`, d: at.area }), svg('path', { class: `st-line ${series[0].tone}`, d: at.path }), ...at.dots.map((d, i) => svg('circle', { class: `st-dot ${series[0].tone}${here(i)}`, 'data-i': i, cx: d.x, cy: d.y, r: 5 }))];
    const bands = at.bands.map((b, i) => { const e = h('button', { type: 'button', class: 'st-band', 'aria-pressed': String(i === now()), 'aria-label': `${months[i].full}: ${named(months[i]).map(([name, x]) => `${name} ${php(x)}`).join(', ')}`, onclick: () => pick(i), onfocus: () => pick(i), onpointerenter: (ev) => { if (ev.pointerType === 'mouse') pick(i); } }); e.style.left = `${b.x}px`; e.style.width = `${b.w}px`; return e; });
    plot.replaceChildren(svg('svg', { width, height: HIGH, viewBox: `0 0 ${width} ${HIGH}`, 'aria-hidden': 'true' }, ...shades, ...grid, ...marks, ...names), ...bands);
  };
  let wide = 0;
  new ResizeObserver(([{ contentRect: { width } }]) => { const w = Math.floor(width); if (w && w !== wide) { wide = w; draw(w); } }).observe(plot); // drawn for the room it has, and again when the phone is turned
  tell();
  return h('div', { class: 'group st-chart' }, says, plot);
}
