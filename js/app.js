import { DEFAULTS, FIELDS, compute, fmt, parseInches } from './calc.js';
import { buildOps, toSVG, contentBounds, placeLabels, applyPlacement, withLabelsPlaced, helveticaEm, FONT_STACK } from './draw.js';
import { assemble, fitPage, tiledPages, textPages, tilePlan, patternBounds } from './pdf.js';
import { pngWithDpi } from './png.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const KEY = 'bodice.v1';
const DONE_KEY = 'bodice.done.v1';
const VIEWS = { measure: 'view-measure', steps: 'view-steps', pattern: 'view-pattern', export: 'view-export' };
/** View id named by the URL hash (#pattern), or null. Own keys only: "#constructor" must not match Object.prototype. */
const viewFromHash = () => {
  const k = location.hash.slice(1);
  return Object.prototype.hasOwnProperty.call(VIEWS, k) ? VIEWS[k] : null;
};

const state = {
  m: { ...DEFAULTS },
  den: 8,
  removeSecondDart: false,
  labels: true,
  grid: true,
  zoom: 1,
  paper: 'letter',
  upto: null, // step shown on the Pattern tab; null = finished pattern
  done: new Set(), // steps ticked off on the Steps tab
  result: null,
  view: null, // { bounds, S } of the pattern on screen
};

// ---------- persistence ----------
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s) {
      for (const [k] of FIELDS) if (Number.isFinite(s.m?.[k]) && s.m[k] > 0) state.m[k] = s.m[k];
      if (s.den === 16) state.den = 16;
      state.removeSecondDart = !!s.removeSecondDart;
      if (s.paper === 'a4') state.paper = 'a4';
    }
    const d = JSON.parse(localStorage.getItem(DONE_KEY) || '[]');
    if (Array.isArray(d)) state.done = new Set(d.map(String));
  } catch { /* storage unavailable or corrupt: start from defaults */ }
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ m: state.m, den: state.den, removeSecondDart: state.removeSecondDart, paper: state.paper }));
  } catch { /* ignore */ }
}
function saveDone() {
  try { localStorage.setItem(DONE_KEY, JSON.stringify([...state.done])); } catch { /* ignore */ }
}

// ---------- measurements view ----------
function buildFields() {
  const g = $('#fields');
  g.innerHTML = '';
  for (const [k, label] of FIELDS) {
    const cell = document.createElement('label');
    cell.className = 'cell';
    // No inputmode="decimal": the iPhone decimal pad has no space or "/", so fractions like "35 4/8" could not be typed.
    cell.innerHTML = `<span class="cell-label">${label}</span><input type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="next" id="f-${k}" data-k="${k}">`;
    g.appendChild(cell);
    const inp = cell.querySelector('input');
    inp.value = fmt(state.m[k], 16);
    inp.addEventListener('input', () => {
      const v = parseInches(inp.value);
      const ok = Number.isFinite(v) && v > 0;
      inp.classList.toggle('invalid', !ok);
      inp.setAttribute('aria-invalid', String(!ok));
      if (ok) { state.m[k] = v; update(); }
    });
    inp.addEventListener('blur', () => { inp.value = fmt(state.m[k], 16); inp.classList.remove('invalid'); inp.removeAttribute('aria-invalid'); });
    inp.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const all = $$('#fields input');
      const next = all[all.indexOf(inp) + 1];
      if (next) next.focus(); else inp.blur();
    });
  }
}

function renderTable(t) {
  const f = (v) => fmt(v, state.den);
  const sign = (v, s) => (s > 0 ? '+' : '−') + f(v);
  const rows = [['Bust', t.bust, +1], ['Waist', t.waist, +1], ['Hip (H2)', t.hip, -1]];
  $('#mtable').innerHTML = '<tr><th></th><th>Exact</th><th>+1</th><th>½</th><th>¼</th><th>F (2/8)</th><th>B (2/8)</th></tr>' +
    rows.map(([n, r, s]) => `<tr><td>${n}</td><td>${f(r.exact)}</td><td>${f(r.plus1)}</td><td>${f(r.half)}</td><td>${f(r.quarter)}</td><td>${sign(r.F, s)}</td><td>${sign(r.B, -s)}</td></tr>`).join('');
}

// ---------- steps view ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const stepLines = (s) => s.lines.map((l) => `<div class="step-line"><span>${esc(l.label)}<span class="f">${esc(l.formula)}</span>${l.extra ? `<span class="x">${esc(l.extra)}</span>` : ''}</span><span class="v">${esc(l.display)}${l.display ? '"' : ''}</span></div>`).join('');

function renderSteps(c) {
  const keys = c.steps.map((s) => s.n);
  const doneCount = keys.filter((k) => state.done.has(k)).length;
  $('#steps-list').innerHTML = `
    <div class="progress" role="status"><div class="bar"><span style="width:${(100 * doneCount / keys.length).toFixed(1)}%"></span></div>
      <span class="progress-label">${doneCount} of ${keys.length} steps drafted</span></div>` +
    c.steps.map((s) => {
      const done = state.done.has(s.n);
      return `
    <div class="step${done ? ' done' : ''}" id="step-${esc(s.n)}">
      <div class="step-head">
        <button class="step-check" data-step="${esc(s.n)}" aria-pressed="${done}" aria-label="Mark step ${esc(s.n)} as drafted"><span class="step-num">${done ? '✓' : esc(s.n)}</span></button>
        <span class="step-title">${esc(s.title)}</span>
      </div>
      <div class="step-text">${esc(s.text)}</div>
      ${stepLines(s)}
      <button class="step-show" data-step="${esc(s.n)}">Show on pattern <span class="chev">›</span></button>
    </div>`;
    }).join('') +
    `<div class="group"><button class="cell cell-button destructive" id="btn-clear-done"${doneCount ? '' : ' disabled'}>Clear checkmarks</button></div>`;
}

// ---------- pattern view ----------
/** Label size on screen: readable at every zoom (10-14 px), expressed in pattern inches. */
function screenText(S) { return Math.max(10, Math.min(14, S * 0.26)) / S; }

/** Label width in em, measured in the font this browser draws labels with (memoized). */
const measureCtx = document.createElement('canvas').getContext('2d');
const emCache = new Map();
function screenEm(text, bold) {
  const k = (bold ? 'b' : 'r') + text;
  let w = emCache.get(k);
  if (w === undefined) {
    let px = 0;
    if (measureCtx) { measureCtx.font = `${bold ? '700 ' : ''}100px ${FONT_STACK}`; px = measureCtx.measureText(text).width; }
    w = px > 0 ? px / 100 : helveticaEm(text, bold);
    emCache.set(k, w);
  }
  return w;
}
/** Exported images may be opened elsewhere: leave room for whichever font is wider. */
const exportEm = (text, bold) => Math.max(screenEm(text, bold), helveticaEm(text, bold));

/**
 * Screen layout for the current result, zoom and label setting: labels placed once over every mark
 * any step draws (so they stay put while stepping), colliding labels dropped, and the bounds of it all
 * (so the drawing does not move either). Memoized: zooming and stepping reuse it.
 */
let layoutCache = null;
function screenLayout(c, S) {
  const textIn = screenText(S);
  const key = `${S.toFixed(4)}|${state.labels}`;
  if (layoutCache && layoutCache.c === c && layoutCache.key === key) return layoutCache;
  const all = buildOps(c, { labels: state.labels, all: true });
  const placement = placeLabels(all, textIn, { drop: true, measure: screenEm });
  const bounds = contentBounds(applyPlacement(all, placement), textIn, 0.3, screenEm);
  layoutCache = { c, key, textIn, placement, bounds };
  return layoutCache;
}

function renderPattern() {
  const c = state.result;
  const wrap = $('#pattern-canvas');
  renderStepper();
  if (!c) {
    wrap.innerHTML = `<div class="error">${esc($('#error').textContent)}</div>`;
    state.view = null;
    return;
  }
  const S = 40 * state.zoom;
  const { textIn, placement, bounds } = screenLayout(c, S);
  const ops = applyPlacement(buildOps(c, { labels: state.labels, upto: state.upto }), placement);
  wrap.innerHTML = toSVG(ops, bounds, { pxPerIn: S, textIn, strokeScale: Math.max(S / 40, 0.9), grid: state.grid });
  const svg = wrap.querySelector('svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', state.upto ? `Pattern after step ${state.upto}` : 'Finished bodice block pattern');
  state.view = { bounds, S };
  $('#zoom-v').textContent = Math.round(state.zoom * 100) + '%';
}

let captionHTML = null; // what #step-caption holds, so zooming or toggling the grid does not re-announce it
function setCaption(cap, html) {
  if (html === captionHTML) return;
  captionHTML = html;
  cap.innerHTML = html;
}
function renderStepper() {
  const c = state.result;
  const sel = $('#step-select');
  const cap = $('#step-caption');
  if (!c) { sel.innerHTML = ''; setCaption(cap, ''); return; }
  if (state.upto != null && !c.steps.some((s) => s.n === state.upto)) state.upto = null; // e.g. step R after turning the option off
  const opts = [['', 'Finished pattern'], ...c.steps.map((s) => [s.n, `${s.n} · ${s.title}`])];
  sel.innerHTML = opts.map(([v, t]) => `<option value="${esc(v)}"${(state.upto ?? '') === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const i = state.upto == null ? -1 : c.steps.findIndex((s) => s.n === state.upto);
  $('#step-prev').disabled = i === 0;
  $('#step-next').disabled = i === -1;
  if (i < 0) {
    setCaption(cap, '<p class="cap-text">Back in blue, front in red, guides dashed. Step through the draft with ‹ ›, or tap <b>Show on pattern</b> on any step.</p>');
  } else {
    const s = c.steps[i];
    setCaption(cap, `<div class="cap-head"><span class="step-num hl">${esc(s.n)}</span><b>${esc(s.title)}</b></div><p class="cap-text">${esc(s.text)}</p>${stepLines(s)}`);
  }
}

function setStep(n) {
  state.upto = n === '' || n == null ? null : String(n);
  renderPattern();
}
function stepBy(d) {
  const c = state.result;
  if (!c) return;
  const keys = c.steps.map((s) => s.n);
  const i = state.upto == null ? keys.length : keys.indexOf(state.upto);
  const j = i + d;
  setStep(j >= keys.length ? null : keys[Math.max(0, j)]);
}

/** Change zoom keeping the pattern point under (clientX, clientY) in place. */
function setZoom(z, clientX, clientY) {
  z = Math.min(4, Math.max(0.25, z));
  const wrap = $('#pattern-canvas');
  const v = state.view;
  if (!v || Math.abs(z - state.zoom) < 1e-4) { $('#pattern-canvas svg')?.style.removeProperty('transform'); return; }
  const r = wrap.getBoundingClientRect();
  const ax = clientX == null ? wrap.clientWidth / 2 : clientX - r.left;
  const ay = clientY == null ? wrap.clientHeight / 2 : clientY - r.top;
  const ix = v.bounds.minX + (wrap.scrollLeft + ax) / v.S;
  const iy = v.bounds.maxY - (wrap.scrollTop + ay) / v.S;
  state.zoom = z;
  renderPattern();
  const nv = state.view;
  wrap.scrollLeft = (ix - nv.bounds.minX) * nv.S - ax;
  wrap.scrollTop = (nv.bounds.maxY - iy) * nv.S - ay;
}

function bindPinch() {
  const wrap = $('#pattern-canvas');
  const preview = (scale, cx, cy) => {
    const svg = wrap.querySelector('svg');
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    svg.style.transformOrigin = `${cx - r.left}px ${cy - r.top}px`;
    svg.style.transform = `scale(${scale})`;
  };
  // iOS Safari: gesture events
  let g0 = null;
  wrap.addEventListener('gesturestart', (e) => { e.preventDefault(); g0 = { z: state.zoom, x: e.clientX, y: e.clientY }; });
  wrap.addEventListener('gesturechange', (e) => { e.preventDefault(); if (g0) preview(Math.min(4, Math.max(0.25, g0.z * e.scale)) / g0.z, g0.x, g0.y); });
  wrap.addEventListener('gestureend', (e) => { e.preventDefault(); if (g0) { const g = g0; g0 = null; setZoom(g.z * e.scale, g.x, g.y); } });
  // Other touch screens: two pointers
  const pts = new Map();
  let p0 = null;
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const midp = () => { const [a, b] = [...pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  wrap.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { const m = midp(); p0 = { d: dist(), z: state.zoom, x: m.x, y: m.y, s: 1 }; }
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (p0 && pts.size === 2) { p0.s = dist() / p0.d; preview(Math.min(4, Math.max(0.25, p0.z * p0.s)) / p0.z, p0.x, p0.y); }
  });
  const end = (e) => {
    if (!pts.delete(e.pointerId)) return;
    if (p0 && pts.size < 2) { const p = p0; p0 = null; setZoom(p.z * p.s, p.x, p.y); }
  };
  wrap.addEventListener('pointerup', end);
  wrap.addEventListener('pointercancel', end);
  // Trackpad pinch / ctrl+scroll
  wrap.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    setZoom(state.zoom * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
  }, { passive: false });
}

// ---------- main update ----------
function update() {
  save();
  const err = $('#error');
  try {
    state.result = compute(state.m, { den: state.den, removeSecondDart: state.removeSecondDart });
    err.hidden = true;
  } catch (e) {
    // Drop the previous result: it no longer matches the measurements, so it must not be shown or exported.
    state.result = null;
    err.textContent = e.message;
    err.hidden = false;
    $('#mtable').innerHTML = '';
    $('#steps-list').innerHTML = `<div class="error">${esc(e.message)}</div>`;
    renderPattern();
    renderTileInfo();
    return;
  }
  renderTable(state.result.table);
  renderSteps(state.result);
  renderPattern();
  renderTileInfo();
}

/** Page count of the 1:1 tiled PDF, laid out exactly as the export lays it out (labels follow the Labels switch). */
function renderTileInfo() {
  if (!state.result) { $('#tile-info').textContent = ''; return; }
  const t = tilePlan(patternBounds(buildOps(state.result, { labels: state.labels })), state.paper);
  $('#tile-info').textContent = `Full-size pattern: ${t.w.toFixed(1)}" × ${t.h.toFixed(1)}" on ${t.tiles} ${state.paper === 'a4' ? 'A4' : 'Letter'} pages, ${t.orientation} (${t.rows} rows × ${t.cols} columns), plus a cover page with the assembly map and a 1" test square.`;
}

// ---------- export ----------
function title() {
  return `Basic Bodice Block${state.removeSecondDart ? ' (one front dart)' : ''} - Bust ${fmt(state.m.bust, 16)}, Waist ${fmt(state.m.waist, 16)}, Hip ${fmt(state.m.hip, 16)}`;
}
function stamp() {
  const d = new Date(); // local date, not UTC
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Inside a Claude artifact the frame blocks normal downloads: use its downloads capability.
// Resolves to the namespace, or null when this view cannot save files.
const claudeDl = window.claude && typeof window.claude.use === 'function'
  ? Promise.resolve().then(() => window.claude.use('downloads')).catch(() => null)
  : null;

async function deliver(blob, filename) {
  if (claudeDl) {
    const dl = await claudeDl;
    if (!dl) { status('Saving files is not available in this view.'); return; }
    try { await dl.save({ filename, data: blob }); status(`Saved ${filename}`); }
    catch (e) { status(e && e.code === 'declined' ? 'Save cancelled' : `Could not save: ${e && (e.message || e.code)}`); }
    return;
  }
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document) {
    try { await navigator.share({ files: [file], title: filename }); status(`Shared ${filename}`); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  status(`Saved ${filename}`);
}
function status(msg) { $('#ex-status').textContent = msg; }

const EXPORT_TEXT_IN = 0.2; // label height on exported images, in inches at full size

/** Exported pattern as SVG markup at `S` units per inch (strokes match the PDF at any S). */
function exportSVG(S, physical) {
  const ops = withLabelsPlaced(buildOps(state.result, { labels: state.labels }), EXPORT_TEXT_IN, exportEm);
  const bounds = contentBounds(ops, EXPORT_TEXT_IN, 0.3, exportEm);
  return { svg: toSVG(ops, bounds, { pxPerIn: S, textIn: EXPORT_TEXT_IN, strokeScale: 0.9 * S / 72, grid: state.grid, title: title(), testSquare: true, physical }), bounds };
}

function svgBlob() {
  return new Blob([exportSVG(72, true).svg], { type: 'image/svg+xml' });
}

const MAX_CANVAS_AREA = 16e6; // below the iOS Safari canvas limit (16,777,216 px)
export async function pngBlob(maxDpi = 150) {
  const b0 = exportSVG(1, false).bounds;
  const wIn = b0.maxX - b0.minX, hIn = b0.maxY - b0.minY + 0.9 + 1.7; // + title and test-square bands
  const dpi = Math.floor(Math.min(maxDpi, Math.sqrt(MAX_CANVAS_AREA / (wIn * hIn))));
  const { svg } = exportSVG(dpi, false);
  const blob = await new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    img.onload = () => {
      try {
        const cv = document.createElement('canvas');
        cv.width = img.naturalWidth || img.width; cv.height = img.naturalHeight || img.height;
        const ctx = cv.getContext('2d');
        if (!ctx) throw new Error('Pattern is too large to render as PNG');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.drawImage(img, 0, 0);
        cv.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png');
      } catch (e) {
        reject(e);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not render image')); };
    img.src = url;
  });
  return new Blob([pngWithDpi(await blob.arrayBuffer(), dpi)], { type: 'image/png' });
}

const pdfBlob = (s) => {
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i) & 255;
  return new Blob([bytes], { type: 'application/pdf' });
};

function summaryLines() {
  const s = state.result.summary, f = (v) => fmt(v, state.den);
  return [
    `1/2 Hip: ${f(s.halfHip)}`, `Back Hip: ${f(s.backHip)}`, `Front Hip: ${f(s.frontHip)}`,
    `BSS from NCB: ${f(s.bssDist)}`, `FSS from CF: ${f(s.fssDist)}`, `FNW: ${f(s.fnw)}  FNH: ${f(s.fnh)}  FSL: ${f(s.fsl)}`,
    `BNW: ${f(s.bnw)}  BNH: ${f(s.bnh)}  BSL: ${f(s.bsl)}`, `Front Chest: ${f(s.fcDist)}  Back Chest: ${f(s.bcDist)}`,
    `Front Bust: ${f(s.frontBust)}  Back Bust: ${f(s.backBust)}`, `USL: ${f(s.usl)}`,
  ];
}

function stepsItems() {
  const c = state.result;
  const items = [{ text: title(), size: 15, bold: true }, { text: `Generated ${stamp()} - all values in inches, rounded to 1/${state.den}".`, size: 9, color: '#666666' }];
  items.push({ text: 'Measurements', size: 12, bold: true, gap: 10 });
  for (const [k, label] of FIELDS) items.push({ text: `${label}: ${fmt(state.m[k], 16)}`, size: 10, indent: 10 });
  items.push({ text: 'Measurement table (Exact / +1 / 1/2 / 1/4 / F / B)', size: 12, bold: true, gap: 10 });
  for (const [n, r] of [['Bust', c.table.bust], ['Waist', c.table.waist], ['Hip (H2)', c.table.hip]]) {
    items.push({ text: `${n}: ${[r.exact, r.plus1, r.half, r.quarter, r.F, r.B].map((v) => fmt(v, state.den)).join('  /  ')}`, size: 10, indent: 10 });
  }
  items.push({ text: 'Procedure', size: 12, bold: true, gap: 10 });
  for (const s of c.steps) {
    items.push({ text: `${s.n}. ${s.title}`, size: 11, bold: true, gap: 6 });
    items.push({ text: s.text, size: 9, indent: 14, color: '#444444' });
    for (const l of s.lines) items.push({ text: `${l.label}: ${l.formula}${l.display ? ` = ${l.display}"` : ''}${l.extra ? ` (${l.extra})` : ''}`, size: 10, indent: 14 });
  }
  return items;
}
export const stepsPdf = () => assemble(textPages(stepsItems(), state.paper));

/** Plain-text summary of the measurements and every step, for pasting into a message or notes. */
export function calculationsText() {
  const c = state.result;
  const out = [title(), `Inches, rounded to 1/${state.den}".`, '', 'MEASUREMENTS'];
  for (const [k, label] of FIELDS) out.push(`${label}: ${fmt(state.m[k], 16)}`);
  for (const s of c.steps) {
    out.push('', `${s.n}. ${s.title.toUpperCase()}`);
    for (const l of s.lines) out.push(`  ${l.label}: ${l.formula}${l.display ? ` = ${l.display}"` : ''}${l.extra ? ` (${l.extra})` : ''}`);
  }
  return out.join('\n');
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for browsers without async clipboard access.
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

function bindExports() {
  const guard = (fn) => async () => {
    if (!state.result) { status(`Fix the measurements first: ${$('#error').textContent}`); return; }
    try { await fn(); } catch (e) { status('Export failed: ' + e.message); }
  };
  const ops = () => buildOps(state.result, { labels: state.labels });
  $('#ex-png').onclick = guard(async () => deliver(await pngBlob(), `bodice-${stamp()}.png`));
  $('#ex-svg').onclick = guard(async () => deliver(svgBlob(), `bodice-${stamp()}.svg`));
  $('#ex-pdf-fit').onclick = guard(async () =>
    deliver(pdfBlob(assemble([fitPage(ops(), title(), state.paper, summaryLines())])), `bodice-fit-${stamp()}.pdf`));
  $('#ex-pdf-tiled').onclick = guard(async () =>
    deliver(pdfBlob(assemble(tiledPages(ops(), title(), state.paper).pages)), `bodice-1to1-${state.paper}-${stamp()}.pdf`));
  $('#ex-pdf-steps').onclick = guard(async () => deliver(pdfBlob(stepsPdf()), `bodice-steps-${stamp()}.pdf`));
  $('#ex-pdf-all').onclick = guard(async () => {
    const pages = [...textPages(stepsItems(), state.paper), fitPage(ops(), title(), state.paper, summaryLines()), ...tiledPages(ops(), title(), state.paper).pages];
    await deliver(pdfBlob(assemble(pages)), `bodice-complete-${state.paper}-${stamp()}.pdf`);
  });
  $('#ex-copy').onclick = guard(async () => status(await copyText(calculationsText()) ? 'Calculations copied' : 'Could not copy'));
  $('#btn-share-top').onclick = () => showView('view-export');
}

// ---------- chrome ----------
function showView(id, { scroll = true } = {}) {
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === id));
  $$('.tab').forEach((t) => {
    const on = t.dataset.view === id;
    t.classList.toggle('active', on);
    t.setAttribute('aria-selected', String(on));
  });
  const name = Object.keys(VIEWS).find((k) => VIEWS[k] === id);
  try { history.replaceState(null, '', `#${name}`); } catch { /* sandboxed frames may refuse */ }
  if (scroll) window.scrollTo(0, 0);
  onScroll();
}
function onScroll() {
  const y = window.scrollY;
  $$('.view.active .nav').forEach((n) => n.classList.toggle('scrolled', y > 30));
}

function segmented(sel, get, set) {
  const el = $(sel);
  const sync = () => el.querySelectorAll('button').forEach((b) => {
    const on = b.dataset.v === String(get());
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; set(b.dataset.v); sync(); update(); });
  sync();
}

function init() {
  load();
  buildFields();
  $$('.tab').forEach((t) => t.addEventListener('click', () => showView(t.dataset.view)));
  window.addEventListener('scroll', onScroll, { passive: true });
  segmented('#seg-den', () => state.den, (v) => { state.den = +v; });
  segmented('#seg-paper', () => state.paper, (v) => { state.paper = v; });
  const rm = $('#opt-remove'); rm.checked = state.removeSecondDart;
  rm.addEventListener('change', () => { state.removeSecondDart = rm.checked; update(); });
  $('#opt-labels').addEventListener('change', (e) => { state.labels = e.target.checked; renderPattern(); renderTileInfo(); });
  $('#opt-grid').addEventListener('change', (e) => { state.grid = e.target.checked; renderPattern(); });
  $('#zoom-in').onclick = () => setZoom(state.zoom * 1.25);
  $('#zoom-out').onclick = () => setZoom(state.zoom / 1.25);
  $('#step-prev').onclick = () => stepBy(-1);
  $('#step-next').onclick = () => stepBy(+1);
  $('#step-select').addEventListener('change', (e) => setStep(e.target.value));
  document.addEventListener('keydown', (e) => {
    if (!$('#view-pattern').classList.contains('active') || e.target.closest('input, select, textarea')) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return; // leave browser shortcuts (e.g. Alt+← for Back) alone
    if (e.key === 'ArrowLeft') { e.preventDefault(); stepBy(-1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); stepBy(+1); }
  });
  $('#steps-list').addEventListener('click', (e) => {
    const chk = e.target.closest('.step-check');
    if (chk) {
      const k = chk.dataset.step;
      if (state.done.has(k)) state.done.delete(k); else state.done.add(k);
      saveDone();
      const y = window.scrollY;
      renderSteps(state.result);
      window.scrollTo(0, y);
      // The list was rebuilt: put focus back on the same checkmark so keyboard users keep their place.
      $(`.step-check[data-step="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
      return;
    }
    const show = e.target.closest('.step-show');
    if (show) { state.upto = show.dataset.step; showView('view-pattern'); renderPattern(); return; }
    if (e.target.closest('#btn-clear-done')) {
      state.done.clear(); saveDone(); renderSteps(state.result);
      $('.step-check')?.focus(); // the clear button is now disabled; continue from the first step
    }
  });
  let resetTimer = 0;
  $('#btn-reset').onclick = () => {
    const b = $('#btn-reset');
    if (!b.dataset.armed) {
      b.dataset.armed = String(Date.now()); b.textContent = 'Tap again to reset all measurements';
      resetTimer = setTimeout(() => { delete b.dataset.armed; b.textContent = 'Reset to Size 8'; }, 3000);
      return;
    }
    if (Date.now() - Number(b.dataset.armed) < 500) return; // an accidental double-tap is not a confirmation
    clearTimeout(resetTimer);
    delete b.dataset.armed; b.textContent = 'Reset to Size 8';
    state.m = { ...DEFAULTS }; buildFields(); update();
  };
  bindExports();
  bindPinch();
  try {
    // Largest zoom (up to 100%) whose drawing fits the screen width. Labels keep a readable pixel size,
    // so they take more pattern-inches when zoomed out: search rather than divide.
    const c = compute(state.m, { den: state.den, removeSecondDart: state.removeSecondDart });
    const fit = Math.min(window.innerWidth, 900) - 32 - 4;
    const widthPx = (z) => { const b = screenLayout(c, 40 * z).bounds; return (b.maxX - b.minX) * 40 * z; };
    let lo = 0.25, hi = 1;
    if (widthPx(hi) <= fit) lo = hi;
    else for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; if (widthPx(mid) <= fit) lo = mid; else hi = mid; }
    state.zoom = lo;
    layoutCache = null;
  } catch { /* invalid saved data: error shown by update() */ }
  update();
  const start = viewFromHash();
  if (start) showView(start, { scroll: false });
  window.addEventListener('hashchange', () => {
    const v = viewFromHash();
    if (v && !document.getElementById(v).classList.contains('active')) showView(v);
  });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
}

window.__bodice = { state, compute, pngBlob, stepsPdf, calculationsText, setZoom, setStep };
init();
