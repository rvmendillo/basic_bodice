import { DEFAULTS, FIELDS, compute, fmt, parseInches } from './calc.js';
import { buildOps, toSVG, boundsOf } from './draw.js';
import { pdfFit, pdfTiled, pdfText } from './pdf.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const KEY = 'bodice.v1';

const state = {
  m: { ...DEFAULTS },
  raw: {},
  den: 8,
  removeSecondDart: false,
  labels: true,
  grid: true,
  zoom: 1,
  paper: 'letter',
  result: null,
};

// ---------- persistence ----------
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!s) return;
    for (const [k] of FIELDS) if (Number.isFinite(s.m?.[k]) && s.m[k] > 0) state.m[k] = s.m[k];
    if (s.den === 16) state.den = 16;
    state.removeSecondDart = !!s.removeSecondDart;
    if (s.paper === 'a4') state.paper = 'a4';
  } catch { /* ignore */ }
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ m: state.m, den: state.den, removeSecondDart: state.removeSecondDart, paper: state.paper }));
  } catch { /* ignore */ }
}

// ---------- measurements view ----------
function buildFields() {
  const g = $('#fields');
  g.innerHTML = '';
  for (const [k, label] of FIELDS) {
    const cell = document.createElement('label');
    cell.className = 'cell';
    cell.innerHTML = `<span class="cell-label">${label}</span><input type="text" inputmode="decimal" autocomplete="off" spellcheck="false" id="f-${k}" data-k="${k}">`;
    g.appendChild(cell);
    const inp = cell.querySelector('input');
    inp.value = fmt(state.m[k], 16);
    inp.addEventListener('input', () => {
      const v = parseInches(inp.value);
      const ok = Number.isFinite(v) && v > 0;
      inp.classList.toggle('invalid', !ok);
      if (ok) { state.m[k] = v; update(); }
    });
    inp.addEventListener('blur', () => { inp.value = fmt(state.m[k], 16); inp.classList.remove('invalid'); });
  }
}

function renderTable(t) {
  const f = (v) => fmt(v, state.den);
  const sign = (v, s) => (s > 0 ? '+' : '−') + f(v);
  const rows = [
    ['Bust', t.bust, +1], ['Waist', t.waist, +1], ['Hip (H2)', t.hip, -1],
  ];
  $('#mtable').innerHTML = '<tr><th></th><th>Exact</th><th>+1</th><th>½</th><th>¼</th><th>F (2/8)</th><th>B (2/8)</th></tr>' +
    rows.map(([n, r, s]) => `<tr><td>${n}</td><td>${f(r.exact)}</td><td>${f(r.plus1)}</td><td>${f(r.half)}</td><td>${f(r.quarter)}</td><td>${sign(r.F, s)}</td><td>${sign(r.B, -s)}</td></tr>`).join('');
}

// ---------- steps view ----------
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function renderSteps(c) {
  $('#steps').innerHTML = c.steps.map((s) => `
    <div class="step" id="step-${esc(s.n)}">
      <div class="step-head"><span class="step-num">${esc(s.n)}</span><span class="step-title">${esc(s.title)}</span></div>
      <div class="step-text">${esc(s.text)}</div>
      ${s.lines.map((l) => `<div class="step-line"><span>${esc(l.label)}<span class="f">${esc(l.formula)}</span>${l.extra ? `<span class="x">${esc(l.extra)}</span>` : ''}</span><span class="v">${esc(l.display)}${l.display ? '"' : ''}</span></div>`).join('')}
    </div>`).join('');
}

// ---------- pattern view ----------
function patternSVG(c, o = {}) {
  const ops = buildOps(c, { labels: o.labels ?? state.labels });
  return toSVG(ops, boundsOf(c), { pxPerIn: o.pxPerIn || 40, grid: o.grid ?? state.grid, title: o.title, testSquare: o.testSquare });
}
function renderPattern(c) {
  const wrap = $('#pattern');
  wrap.innerHTML = patternSVG(c, { pxPerIn: 40 * state.zoom });
  $('#zoom-v').textContent = Math.round(state.zoom * 100) + '%';
}

// ---------- main update ----------
function update() {
  save();
  const err = $('#error');
  try {
    state.result = compute(state.m, { den: state.den, removeSecondDart: state.removeSecondDart });
    err.hidden = true;
  } catch (e) {
    err.textContent = e.message;
    err.hidden = false;
    return;
  }
  renderTable(state.result.table);
  renderSteps(state.result);
  renderPattern(state.result);
  const t = tileCount();
  $('#tile-info').textContent = `Full-size pattern: ${t.w.toFixed(1)}" × ${t.h.toFixed(1)}" — ${t.pages} ${state.paper === 'a4' ? 'A4' : 'Letter'} pages (${t.rows} rows × ${t.cols} columns).`;
}

function tileCount() {
  const b = boundsOf(state.result);
  const [W, H] = state.paper === 'a4' ? [595.28, 841.89] : [612, 792];
  const tw = (W - 72) / 72, th = (H - 72) / 72;
  const w = b.maxX - b.minX, h = b.maxY - b.minY;
  const cols = Math.ceil(w / tw), rows = Math.ceil(h / th);
  return { w, h, cols, rows, pages: cols * rows };
}

// ---------- export ----------
function title() {
  return `Basic Bodice Block${state.removeSecondDart ? ' (one front dart)' : ''} - Bust ${fmt(state.m.bust, 16)}, Waist ${fmt(state.m.waist, 16)}, Hip ${fmt(state.m.hip, 16)}`;
}
function stamp() { return new Date().toISOString().slice(0, 10); }

// Inside a Claude artifact the frame blocks normal downloads: use its downloads capability.
let claudeDl = null;
if (window.claude && typeof window.claude.use === 'function') {
  window.claude.use('downloads').then((d) => { claudeDl = d; }).catch(() => {});
}

async function deliver(blob, filename) {
  if (claudeDl) {
    try { await claudeDl.save({ filename, data: blob }); status(`Saved ${filename}`); }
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
function status(msg) { const s = $('#ex-status'); s.textContent = msg; }

function svgBlob() {
  const svg = patternSVG(state.result, { pxPerIn: 72, title: title(), testSquare: true });
  return new Blob([svg], { type: 'image/svg+xml' });
}

export function pngBlob(pxPerIn = 100) {
  const svg = patternSVG(state.result, { pxPerIn, title: title(), testSquare: true });
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = img.naturalWidth || img.width; cv.height = img.naturalHeight || img.height;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      cv.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png');
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not render image')); };
    img.src = url;
  });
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

export function stepsPdf() {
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
  return pdfText(items, state.paper);
}

function bindExports() {
  const guard = (fn) => async () => {
    if (!state.result) return;
    try { await fn(); } catch (e) { status('Export failed: ' + e.message); }
  };
  $('#ex-png').onclick = guard(async () => deliver(await pngBlob(100), `bodice-${stamp()}.png`));
  $('#ex-svg').onclick = guard(async () => deliver(svgBlob(), `bodice-${stamp()}.svg`));
  $('#ex-pdf-fit').onclick = guard(async () => {
    const c = state.result;
    deliver(pdfBlob(pdfFit(buildOps(c), boundsOf(c), title(), state.paper, summaryLines())), `bodice-fit-${stamp()}.pdf`);
  });
  $('#ex-pdf-tiled').onclick = guard(async () => {
    const c = state.result;
    const r = pdfTiled(buildOps(c), boundsOf(c), title(), state.paper);
    deliver(pdfBlob(r.pdf), `bodice-1to1-${state.paper}-${stamp()}.pdf`);
  });
  $('#ex-pdf-steps').onclick = guard(async () => deliver(pdfBlob(stepsPdf()), `bodice-steps-${stamp()}.pdf`));
  $('#btn-share-top').onclick = () => showView('view-export');
}

// ---------- chrome ----------
function showView(id) {
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === id));
  $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === id));
  window.scrollTo(0, 0);
  onScroll();
}
function onScroll() {
  const y = window.scrollY;
  $$('.view.active .nav').forEach((n) => n.classList.toggle('scrolled', y > 30));
}

function segmented(sel, get, set) {
  const el = $(sel);
  const sync = () => el.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(get())));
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
  $('#opt-labels').addEventListener('change', (e) => { state.labels = e.target.checked; renderPattern(state.result); });
  $('#opt-grid').addEventListener('change', (e) => { state.grid = e.target.checked; renderPattern(state.result); });
  $('#zoom-in').onclick = () => { state.zoom = Math.min(4, state.zoom * 1.25); renderPattern(state.result); };
  $('#zoom-out').onclick = () => { state.zoom = Math.max(0.25, state.zoom / 1.25); renderPattern(state.result); };
  $('#btn-reset').onclick = () => {
    const b = $('#btn-reset');
    if (!b.dataset.armed) {
      b.dataset.armed = '1'; b.textContent = 'Tap again to reset all measurements';
      setTimeout(() => { delete b.dataset.armed; b.textContent = 'Reset to Size 8'; }, 3000);
      return;
    }
    delete b.dataset.armed; b.textContent = 'Reset to Size 8';
    state.m = { ...DEFAULTS }; buildFields(); update();
  };
  bindExports();
  try {
    const b = boundsOf(compute(state.m));
    const fit = Math.min(window.innerWidth, 900) - 32;
    state.zoom = Math.min(1, Math.max(0.25, fit / ((b.maxX - b.minX) * 40)));
  } catch { /* invalid saved data: error shown by update() */ }
  update();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
}

window.__bodice = { state, compute, pngBlob, stepsPdf };
init();
