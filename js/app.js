import './tt.js'; // first: the Trusted Types policy must exist before any innerHTML
import { cadReport } from './cad.js';
import { OFFLINE_FILES, OFFLINE_MB, PACKAGES, downloadAll, offlineStatus, removeFiles, autoDownload } from './offline.js';
import { bookChapters, bookPages, styleChapters, voiceName, VOICE_TYPE, VOICE_UNSUPPORTED, voiceUnsupported, comicVoiceName, comicName, COMIC_TYPE } from './ebook.js';
import { DEFAULTS, fieldsFor, compute, fmt, parseInches, CURVE_FIELDS, CURVE_DEFAULTS, cleanCurves } from './calc.js';
import { computeSkirt } from './skirt.js';
import { STYLES, FAMILIES, styleById, styleFields, loadStyles, garmentOf } from './styles/index.js';
import { smallDrawing, buildOps, saleOps, saleSizeLine, toSVG, contentBounds, placeLabels, applyPlacement, withLabelsPlaced, helveticaEm, FONT_STACK } from './draw.js';
import { assemble, fitPage, tiledPages, textPages, tilePlan, patternBounds, printedBy } from './pdf.js';
import { pngWithDpi } from './png.js';
import { toDXF } from './dxf.js';
import { VERSION } from './version.js';
import { updates } from './update.js';
import { BRAND, logoSVG } from './brand.js';
import { makeBackup, readBackup, restoreInto, backupKeyFrom, copyKeyFrom, makeFaceBackup, readFaceBackup, backupInfo, keepAutoBackup, autoBackups, dropAutoBackups } from './backup.js';
import { readJSON, writeJSON, storageAvailable, protect, unprotect, prime, removeKey } from './store.js';
import { today, shortDay } from './day.js';
import { onDemand, stopped, view3dModule } from './ondemand.js';
import { LOCK_KEY, LOCK_ERROR, USERS_KEY, loadUsers, newUserId, cleanUserName, makeLock, openLock, openLocal, sealLocal, isOpenUser, needsLockScreen, rewrapPass, LOCK_PIN_ERROR } from './applock.js';
import { openVault, openPart, changeVault, vaultRecipients, passkeyRecipients, tagRecipients, needsCode, vaultHasTotp, vaultTotp, newRecoveryCode, b64ToBytes, NOTES_ERROR, retiredCreds, withApprovers, openApprovers } from './vault.js';
import { newTotpSecret, checkCode, otpauthURI } from './totp.js';
import { enrollCode, codeShare } from './codeserver.js';
import { newTag, readTagHash, unlockWithTag, webNfc, writeTag, scanTag, altForTag, rewrapTag, tagLink } from './tag.js';
import { asking, faceIdAvailable, usableHere, credOf, wrapKey, rewrapEntry, approveDevice, unlockWithFaceId, altFor, faceBoth, notesKeyFromPrf, registerDevice, approveRequest, convertRequestEntry, canBindHere, bindable, markQueued, REG_KEY, forgetRetired, canForgetPasskeys, restoreHere, restorable, NATIVE_PLACE, openRequest, requestSafetyCode, renewRequest, pendingRequests } from './faceid.js';
import { parseMarkdown } from './md.js';
import { deviceKey, useDeviceSlot } from './devicekey.js';
import { putDraft } from './drafts.js';
import { chooseRoom, isShared, openRoom, rooms } from './studio/rooms.js';
import { cleanLook, HAIRSTYLES, PRESETS } from './look.js';
import {
  DATA_KEY, LEGACY_KEY, LEGACY_DONE_KEY, MIN_IN, MAX_IN,
  sanitize, migrateV1, defaultData, SAMPLE_NAME, PROFILES_MAX, makeProfile, uniqueName, cleanName, encodeShare, decodeShare, validMeasurement, cleanClient, cleanBody, give, take, daysTo, clientOrder, stepKey,
} from './profiles.js';
import { MORE, OWN } from './measures.js';
import { cuttingList, layOut, yardage, eighths } from './cutting.js';
import { SIZES, DEFAULT_RULES, cleanRules, grade, baseSize } from './grading.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
printedBy(VERSION);
const VIEWS = { clients: 'view-clients', measure: 'view-measure', steps: 'view-steps', pattern: 'view-pattern', export: 'view-export', cut: 'view-cut', styles: 'view-styles', '3d': 'view-design3d', spec: 'view-spec',
  'studio-today': 'view-st-today', 'studio-clients': 'view-st-clients', 'studio-orders': 'view-st-orders', 'studio-sales': 'view-st-sales', 'studio-expenses': 'view-st-expenses', 'studio-reports': 'view-st-reports', 'studio-atelier': 'view-st-atelier' };
/** View id named by the URL hash (#pattern), or null (the Studio's only in the Studio layout). Own keys only: "#constructor" must not match Object.prototype. */
const viewFromHash = () => {
  const k = location.hash.slice(1);
  return Object.prototype.hasOwnProperty.call(VIEWS, k) && (!k.startsWith('studio-') || state.layout === 'studio') ? VIEWS[k] : null;
};

const state = {
  m: { ...DEFAULTS },
  den: 8,
  removeSecondDart: true,
  garment: 'bodice', // 'bodice' or 'skirt'
  style: '', // a style from js/styles (not a block), or '' for the garment's block
  curves: { ...CURVE_DEFAULTS },
  seam: 0,
  labels: true,
  grid: true,
  guides: true,
  lengths: false,
  forSale: false,
  saleSize: '',
  zoom: 1,
  paper: 'letter',
  upto: null, // step shown on the Pattern tab; null = finished pattern
  done: new Set(), // steps ticked off on the Steps tab
  result: null,
  view: null, // { bounds, S } of the pattern on screen
};

// ---------- persistence: profiles (schema v2) ----------
let data = null; // { v, current, profiles, prefs }, see profiles.js
const current = () => data.profiles.find((p) => p.id === data.current);
/** The organization that is open (js/studio/rooms.js), and the profiles that are in it: the others are not shown. */
const roomNow = () => openRoom(lockRec?.id ?? 'owner'), here = (room = roomNow()) => data.profiles.filter((p) => (p.org ?? '') === room);
/** One of them to show; where there is none yet, the class sample. */
function someone() {
  const [p] = here().sort((a, b) => b.updated - a.updated);
  if (p) return p;
  const made = { ...makeProfile(SAMPLE_NAME), ...(roomNow() ? { org: roomNow() } : {}) };
  data.profiles.push(made);
  return made;
}
/** Profiles of an organization that is not on this phone (from a backup of another one) belong to none: they stay here. And one of those that are shown is the current one. */
function settleRooms() {
  const all = rooms();
  for (const p of data.profiles) if (p.org && !all.includes(p.org)) { delete p.org; p.private = true; }
  if (!here().some((p) => p.id === data.current)) data.current = someone().id;
}

function load() {
  const raw = readJSON(DATA_KEY);
  data = raw ? sanitize(raw) : (migrateV1(readJSON(LEGACY_KEY), readJSON(LEGACY_DONE_KEY)) || defaultData());
  settleRooms();
  const pr = data.prefs;
  Object.assign(state, { paper: pr.paper, labels: pr.labels, grid: pr.grid, guides: pr.guides, seam: pr.seam, lengths: pr.lengths, forSale: pr.forSale, fabric: pr.fabric, layout: pr.layout });
  applyProfile();
  if (!raw) save(); // first run of v1.1: keep the migrated data
}
/** Copy the current profile into the working state. */
function applyProfile() {
  const p = current();
  state.m = { ...p.m };
  state.den = p.den;
  state.removeSecondDart = p.removeSecondDart;
  state.garment = p.garment === 'skirt' ? 'skirt' : 'bodice';
  state.style = styleById(p.style) && garmentOf(styleById(p.style).family) === state.garment && !styleById(p.style).block ? p.style : ''; // '' : the block itself
  state.curves = cleanCurves(p.curves);
  state.done = new Set(p.done);
  state.saleSize = p.saleSize || '';
  state.upto = null;
}
function save() {
  const p = current();
  Object.assign(p, { m: { ...state.m }, den: state.den, removeSecondDart: state.removeSecondDart, garment: state.garment, style: state.style, curves: { ...state.curves }, done: [...state.done], saleSize: state.saleSize, updated: Date.now() });
  data.prefs = { ...data.prefs, paper: state.paper, labels: state.labels, grid: state.grid, guides: state.guides, seam: state.seam, lengths: state.lengths, forSale: state.forSale, fabric: state.fabric, layout: state.layout };
  writeJSON(DATA_KEY, data);
  scheduleBackup(); orgSoon();
}
const saveDone = save;

// ---------- measurements view ----------
function buildFields() {
  const g = $('#fields'), p = current(), sample = p.name === SAMPLE_NAME;
  g.innerHTML = '';
  for (const [k, label, dflt] of [...fieldsFor(state.garment, !!styleById(state.style)?.bodice), ...styleFields(state.style)]) {
    if (dflt != null && !(k in state.m)) state.m[k] = dflt; // a style's own measure starts at the notes' example
    const cell = document.createElement('label');
    cell.className = 'cell';
    // No inputmode="decimal": the iPhone decimal pad has no space or "/", so fractions like "35 4/8" could not be typed.
    cell.innerHTML = `<span class="cell-label">${label}</span><input type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="next" id="f-${k}" data-k="${k}">`;
    g.appendChild(cell);
    const inp = cell.querySelector('input');
    inp.value = fmt(state.m[k], 16);
    inp.classList.toggle('not-taken', !sample && !p.taken?.includes(k) && state.m[k] === (dflt ?? DEFAULTS[k])); // only what a draft begins with
    inp.setAttribute('aria-describedby', 'field-msg');
    inp.addEventListener('input', () => {
      const v = parseInches(inp.value);
      const ok = validMeasurement(v);
      inp.classList.toggle('invalid', !ok);
      inp.setAttribute('aria-invalid', String(!ok));
      $('#field-msg').textContent = ok || !inp.value.trim() ? ''
        : `${label}: enter ${MIN_IN} to ${MAX_IN} inches, like 35 4/8, 35.5 or 90 cm.`;
      if (ok) { state.m[k] = v; take(p, [k]); inp.classList.remove('not-taken'); update(); }
    });
    inp.addEventListener('blur', () => {
      inp.value = fmt(state.m[k], 16); inp.classList.remove('invalid'); inp.removeAttribute('aria-invalid');
      $('#field-msg').textContent = '';
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const all = $$('#fields input');
      const next = all[all.indexOf(inp) + 1];
      if (next) next.focus(); else inp.blur();
    });
  }
}

/**
 * More measurements (js/measures.js): those the drafting does not ask for, in the same inches, kept with the client and in the
 * Studio. One that the chosen style asks for stands among the others above, and not here too. Made when they are opened.
 */
function buildMore() {
  const box = $('#more-fields'), p = current(), taken = Object.values(p.body ?? {}).filter((v) => v != null).length;
  $('#more-count').textContent = taken ? `${taken} taken` : ''; box.replaceChildren(); $('#more-msg').textContent = '';
  if (!$('#more').open) return;
  const asked = new Set(styleFields(state.style).map(([k]) => k)), parts = {};
  const keep = (k, v) => { p.body = cleanBody({ ...p.body, [k]: v }); save(); };
  const group = (title) => {
    const t = document.createElement('div'), g = document.createElement('div');
    t.className = 'group-title'; t.textContent = title; g.className = 'group'; box.append(t, g);
    return g;
  };
  const field = (to, label, get, set) => {
    const cell = document.createElement('label'), name = document.createElement('span'), inp = document.createElement('input');
    cell.className = 'cell'; name.className = 'cell-label'; name.textContent = label;
    Object.assign(inp, { type: 'text', autocomplete: 'off', spellcheck: false, enterKeyHint: 'next', placeholder: '—' });
    inp.setAttribute('aria-describedby', 'more-msg');
    const show = () => { const v = get(); inp.value = v == null ? '' : fmt(v, 16); inp.classList.remove('invalid'); inp.removeAttribute('aria-invalid'); };
    inp.addEventListener('input', () => {
      const typed = inp.value.trim(), v = parseInches(typed), ok = !typed || validMeasurement(v);
      inp.classList.toggle('invalid', !ok); inp.setAttribute('aria-invalid', String(!ok));
      $('#more-msg').textContent = ok ? '' : badSize(label);
      if (ok && (typed || get() != null)) set(typed ? v : null); // emptied: it is none of theirs any more
    });
    inp.addEventListener('blur', () => { show(); $('#more-msg').textContent = ''; });
    inp.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const all = $$('#more-fields input'), next = all[all.indexOf(inp) + 1];
      if (next) next.focus(); else inp.blur();
    });
    show(); cell.append(name, inp); to.append(cell);
  };
  for (const [k, label, part, drafted] of MORE) {
    if (drafted?.some((d) => asked.has(d))) continue;
    const g = (parts[part] ??= group(part));
    if (drafted) field(g, label, () => drafted.map((d) => state.m[d]).find((v) => v != null), (v) => { for (const d of drafted) if (v == null) delete state.m[d]; else state.m[d] = v; take(p, drafted); save(); });
    else field(g, label, () => p.body?.[k], (v) => keep(k, v));
  }
  const own = Object.keys(p.body ?? {}).filter((k) => k.startsWith(OWN) && p.body[k] != null);
  if (own.length) { const g = group('Your own'); for (const k of own) field(g, k.slice(OWN.length), () => p.body?.[k], (v) => keep(k, v)); }
}
const badSize = (label) => `${label}: enter ${MIN_IN} to ${MAX_IN} inches, like 14 4/8, 14.5 or 37 cm.`;
/** Another measurement, by a name of one's own. */
function addMeasure() {
  const name = $('#more-name'), size = $('#more-size'), called = cleanName(name.value, ''), v = parseInches(size.value), p = current();
  if (!called) { $('#more-msg').textContent = 'Type what you measured.'; name.focus(); return; }
  if (!validMeasurement(v)) { $('#more-msg').textContent = badSize(called); size.focus(); return; }
  p.body = cleanBody({ ...p.body, [OWN + called]: v }); save(); buildMore();
  name.value = size.value = ''; name.focus();
}

/** Curve settings: standard values, editable per profile. */
function buildCurves() {
  const g = $('#curves');
  g.innerHTML = '';
  $('#curve-msg').textContent = ''; // rebuilt from new values (reset, other profile): an old message no longer applies
  const skirt = state.garment === 'skirt';
  $('#curves-note').hidden = skirt;
  for (const [k, label, lo, hi, unitTxt] of CURVE_FIELDS) {
    if (skirt && k !== 'hip') continue; // the skirt has no armhole or neckline
    const cell = document.createElement('label');
    cell.className = 'cell';
    // Text, not type="number": a number field drops a decimal comma ("0,3" becomes 3) and is not styled like the other cells.
    cell.innerHTML = `<span class="cell-label">${label}${unitTxt ? ' (in)' : ''}</span><input type="text" inputmode="decimal" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" id="c-${k}">`;
    g.appendChild(cell);
    const inp = cell.querySelector('input');
    const shown = () => String(Math.round(state.curves[k] * 1000) / 1000);
    const show = () => { inp.value = shown(); };
    show();
    inp.addEventListener('input', () => {
      const s = inp.value.trim().replace(',', '.'); // decimal comma (keyboards in comma-decimal locales)
      const v = Number(s);
      const ok = s !== '' && Number.isFinite(v) && v >= lo && v <= hi;
      inp.classList.toggle('invalid', !ok);
      inp.setAttribute('aria-invalid', String(!ok));
      $('#curve-msg').textContent = ok ? '' : `${label}: enter ${lo} to ${hi}.`;
      if (ok) { state.curves = { ...state.curves, [k]: v }; update(); }
    });
    inp.addEventListener('blur', () => {
      if (inp.classList.contains('invalid')) $('#curve-msg').textContent = `${label}: not changed, kept ${shown()}. Enter ${lo} to ${hi}.`;
      show(); inp.classList.remove('invalid'); inp.removeAttribute('aria-invalid');
    });
  }
}

function renderTable(t) {
  const f = (v) => fmt(v, state.den);
  $('#table-note').hidden = t.garment === 'skirt';
  if (t.garment === 'skirt') {
    $('#mtable').innerHTML = '<tr><th><span class="sr-only">Measurement</span></th><th>Exact</th><th>+1</th><th>½</th><th>¼</th></tr>' +
      skirtTableRows(t).map((r) => `<tr>${r.map((v, i) => (i === 0 ? `<td>${v}</td>` : `<td>${v == null ? '' : f(v)}</td>`)).join('')}</tr>`).join('');
    return;
  }
  const sign = (v, s) => (s > 0 ? '+' : '−') + f(v);
  const rows = [['Bust', t.bust, +1], ['Waist', t.waist, +1], ['Hip (H2)', t.hip, -1]];
  $('#mtable').innerHTML = `<tr><th><span class="sr-only">Measurement</span></th><th>Exact</th><th>+${t.ease ?? 1}</th><th>½</th><th>¼</th><th>F (2/8)</th><th>B (2/8)</th></tr>` +
    rows.map(([n, r, s]) => `<tr><td>${n}</td><td>${f(r.exact)}</td><td>${f(r.plus1)}</td><td>${f(r.half)}</td><td>${f(r.quarter)}</td><td>${sign(r.F, s)}</td><td>${sign(r.B, -s)}</td></tr>`).join('');
}

/** Skirt table rows: [name, exact, +1, ½, ¼] (null = not used). */
const skirtTableRows = (t) => [
  ['Waist', t.waist.exact, null, t.waist.half, t.waist.quarter],
  ['Hip', t.hip.exact, t.hip.plus1, t.hip.half, t.hip.quarter],
  ['Bust Distance', t.bustDistance.exact, null, t.bustDistance.half, null],
  ['Skirt Length', t.skirtLength, null, null, null],
];

// ---------- steps view ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const stepLines = (s) => s.lines.map((l) => `<div class="step-line"><span>${esc(l.label)}<span class="f">${esc(l.formula)}</span>${l.extra ? `<span class="x">${esc(l.extra)}</span>` : ''}</span><span class="v">${esc(l.display)}${l.display ? '"' : ''}</span></div>`).join('');

/** Tick key of a step: skirt steps are kept apart from bodice steps of the same number. */
const tick = (n) => stepKey(state, n);
const expanded = new Set(); // finished steps opened again on the Steps tab (this session only)
/** Smooth scrolling, unless the user asked for reduced motion. */
const scrollBehavior = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
function renderSteps(c) {
  const keys = c.steps.map((s) => s.n);
  const doneCount = keys.filter((k) => state.done.has(tick(k))).length;
  $('#steps-list').innerHTML = `
    <div class="progress"><div class="bar"><span></span></div>
      <span class="progress-label" role="status">${doneCount} of ${keys.length} steps drafted</span>
      <button class="continue-btn" id="btn-continue"${doneCount === keys.length ? ' disabled' : ''}>Continue</button></div>` +
    c.steps.map((s) => {
      const done = state.done.has(tick(s.n));
      const open = done && expanded.has(tick(s.n));
      const id = `step-${esc(s.n)}`;
      return `
    <div class="step${done ? ' done' : ''}${open ? ' open' : ''}" id="${id}">
      <div class="step-head">
        <button class="step-check" data-step="${esc(s.n)}" aria-pressed="${done}" aria-label="Mark step ${esc(s.n)} as drafted"><span class="step-num">${done ? '✓' : esc(s.n)}</span></button>
        ${done ? `<button class="step-title step-expand" data-step="${esc(s.n)}" aria-expanded="${open}" aria-controls="${id}-body">${esc(s.title)}</button>` : `<span class="step-title">${esc(s.title)}</span>`}
      </div>
      <div id="${id}-body">
      <div class="step-text">${esc(s.text)}</div>
      ${stepLines(s)}
      <button class="step-show" data-step="${esc(s.n)}">Show on pattern <span class="chev">›</span></button>
      ${done ? '' : `<button class="step-next" data-step="${esc(s.n)}">Done &amp; next</button>`}
      </div>
    </div>`;
    }).join('') +
    `<div class="group"><button class="cell cell-button destructive" id="btn-clear-done"${doneCount ? '' : ' disabled'}>Clear checkmarks</button></div>`;
  $('#steps-list .progress .bar span').style.width = `${(100 * doneCount / keys.length).toFixed(1)}%`;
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
  const key = `${S.toFixed(4)}|${state.labels}|${state.guides}|${state.lengths}`;
  if (layoutCache && layoutCache.c === c && layoutCache.key === key) return layoutCache;
  const all = buildOps(c, { labels: state.labels, guides: state.guides, lengths: state.lengths, all: true });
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
    $('#geo-check').textContent = '';
    state.view = null;
    return;
  }
  const S = 40 * state.zoom;
  const { textIn, placement, bounds } = screenLayout(c, S);
  const ops = applyPlacement(buildOps(c, { labels: state.labels, guides: state.guides, lengths: state.lengths, upto: state.upto }), placement);
  wrap.innerHTML = toSVG(ops, bounds, { pxPerIn: S, textIn, strokeScale: Math.max(S / 40, 0.9), grid: state.grid });
  const svg = wrap.querySelector('svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', state.upto ? `Pattern after step ${state.upto}` : `Finished ${state.garment} block pattern`);
  state.view = { bounds, S };
  renderGeometry(c);
  $('#zoom-v').textContent = Math.round(state.zoom * 100) + '%';
}

const geoCache = new WeakMap();
// The geometry libraries (FreeSewing, JSTS, Clipper2: about 95 KB gzipped) load with the first pattern, not at startup.
const geometry = onDemand((again) => import(`./geometry.js${again}`));
/** Geometry check of the drafted pieces (js/geometry.js), shown under the pattern. */
async function renderGeometry(c) {
  const el = $('#geo-check'), lib = await geometry().catch(() => null);
  if (c !== state.result) return; // a newer pattern came meanwhile
  if (!lib) { el.classList.remove('geo-bad'); el.textContent = 'Geometry check: not done, it needs a connection the first time.'; return; }
  if (!geoCache.has(c)) geoCache.set(c, lib.geometryReport(c));
  const { ok, failed } = geoCache.get(c);
  if (cadFor && cadFor !== c) { cadFor = null; $('#cad-out').replaceChildren(); } // a new pattern: an old CAD result no longer applies
  el.classList.toggle('geo-bad', !ok);
  el.textContent = !failed.length ? 'Geometry check: every piece is closed, nothing crosses, seams and dart legs match.'
    : `Geometry check: ${failed.map((x) => `${x.level === 'error' ? 'Error' : 'True before cutting'}: ${x.label} (${x.detail})`).join('; ')}.`;
}

// Full CAD check: OpenCascade and ezdxf in a worker (js/cadworker.js), loaded only when asked (about 17 MB once).
let cadWorker = null, cadFor = null;
async function runCadCheck() {
  const c = state.result, out = $('#cad-out'), btn = $('#cad-run');
  const fail = (e) => { btn.disabled = false; cadWorker?.terminate(); cadWorker = null; out.replaceChildren(elem('li', [txt(`The CAD check could not run: ${stopped(e)}`)], 'geo-bad')); };
  btn.disabled = true; cadFor = c;
  out.replaceChildren(elem('li', [txt('Loading the CAD engines (the first time: about 17 MB)…')]));
  let cadPieces;
  try { ({ cadPieces } = await geometry()); } catch (e) { fail(e); return; }
  cadWorker ??= new Worker(new URL('./cadworker.js', import.meta.url), { type: 'module' });
  cadWorker.onerror = (e) => { e.preventDefault?.(); fail(e); };
  cadWorker.onmessage = ({ data: r }) => {
    if (r.stage) { out.replaceChildren(elem('li', [txt(`Checking with ${r.stage}…`)])); return; }
    btn.disabled = false;
    out.replaceChildren(...(r.error ? [elem('li', [txt(`The CAD check could not run: ${r.error}`)], 'geo-bad')]
      : cadReport(r).map((l) => elem('li', [txt(`${l.ok ? '✓' : '✗'} ${l.text}`)], l.ok ? 'geo-ok' : 'geo-bad'))));
  };
  cadWorker.postMessage({ pieces: cadPieces(c), dxf: toDXF(c, { size: state.saleSize || current().name }) });
}

// Offline: everything the app can download (js/offline.js), stored by the service worker.
const sizeText = (mb) => (mb < 1 ? 'under 1 MB' : `${Math.round(mb)} MB`);
async function showOffline() {
  const { stored, total } = await offlineStatus(location.href);
  const used = (await navigator.storage?.estimate?.())?.usage;
  $('#offline-state').textContent = `${stored === total ? 'Everything' : `${stored} of ${total} files`}${used ? `, ${Math.round(used / 1048576)} MB used` : ''}`;
  $('#offline-remove').disabled = stored === 0;
  // Each package: what it is, its size, whether it is stored, and Download or Remove.
  $('#pkg-list').replaceChildren(...await Promise.all(PACKAGES.map(async (p) => {
    const s = await offlineStatus(location.href, globalThis.caches, p.files);
    const state = s.stored === s.total ? 'stored' : s.stored ? `${s.stored} of ${s.total} files stored` : 'not stored';
    const get = elem('button', [txt(s.stored === s.total ? 'Update' : 'Download')], 'nav-text pkg-get');
    const rm = elem('button', [txt('Remove')], 'nav-text pkg-remove');
    get.dataset.id = rm.dataset.id = p.id; rm.disabled = !s.stored;
    get.setAttribute('aria-label', `${get.textContent} ${p.name}`); rm.setAttribute('aria-label', `Remove ${p.name}`);
    const label = elem('span', [elem('span', [txt(p.name)], 'pkg-name'), elem('span', [txt(`${p.about} · ${sizeText(p.mb)} · ${state}`)], 'pkg-sub')], 'cell-label pkg-label');
    const row = elem('div', [label, get, rm], 'cell pkg');
    row.setAttribute('role', 'listitem'); row.dataset.id = p.id;
    return row;
  })));
}
/** Download or remove one package (About › Downloads). */
async function packageAction(e) {
  const b = e.target.closest('button');
  const p = b && PACKAGES.find((x) => x.id === b.dataset.id);
  if (!p) return;
  b.disabled = true;
  try {
    if (b.classList.contains('pkg-remove')) {
      await removeFiles(location.href, p.files);
      toast(`Removed ${p.name}. It downloads again when you use it.`);
    } else {
      await navigator.storage?.persist?.().catch(() => false);
      const { ok, failed } = await during(() => downloadAll(location.href, { files: p.files }));
      toast(ok ? `Stored for offline: ${p.name} (${sizeText(p.mb)}).` : `${p.files.length - failed.length} of ${p.files.length} files of ${p.name} stored. Connect to the internet and try again.`);
    }
  } finally { await showOffline(); }
}
async function removeOffline() {
  if (!window.confirm('Remove every download? The app itself stays; each part downloads again when you use it.')) return;
  await removeFiles(location.href, OFFLINE_FILES);
  toast('Removed all downloads. The app itself still works offline.');
  await showOffline();
}
// Keep everything downloaded (About › Downloads, off unless turned on): what is missing is fetched in the background.
const AUTO_KEY = 'bodice-offline-auto';
const autoStore = { get: () => readJSON(AUTO_KEY), set: (v) => writeJSON(AUTO_KEY, v) };
let autoBusy = false;
async function runAutoDownload() {
  if (autoBusy || !navigator.onLine) return;
  const was = autoStore.get()?.version; // first run after turning it on: no "version" toast
  autoBusy = true;
  try {
    const r = await autoDownload(location.href, VERSION, { store: autoStore });
    if (r?.count && r.ok && r.updated && was) toast(`Stored for offline: version ${VERSION}.`); // filling in missing files stays quiet
  } catch { /* tried again next time */ } finally { autoBusy = false; }
}
function bindAutoDownload() {
  const box = $('#offline-auto');
  box.checked = !!autoStore.get()?.on;
  box.onchange = () => { autoStore.set({ ...(autoStore.get() ?? {}), on: box.checked }); if (box.checked) { navigator.storage?.persist?.().catch(() => false); runAutoDownload().then(showOffline); } };
  addEventListener('online', () => runAutoDownload());
  setTimeout(() => runAutoDownload(), 4000); // after the start has settled (Safari has no idle callback)
}
async function getOffline() {
  const bar = $('#offline-progress'), btn = $('#offline-get');
  btn.disabled = true; bar.hidden = false; bar.value = 0;
  try {
    await navigator.storage?.persist?.().catch(() => false); // ask the browser to keep it (not cleared under storage pressure)
    const { ok, failed } = await during(() => downloadAll(location.href, { onProgress: (d, t) => { bar.value = d / t; } }));
    toast(ok ? `Stored for offline: everything (about ${OFFLINE_MB} MB).` : `${OFFLINE_FILES.length - failed.length} of ${OFFLINE_FILES.length} stored. Connect to the internet and try again.`);
  } finally { btn.disabled = false; bar.hidden = true; }
  await showOffline();
}

// 3D view: three.js, the body and the drape load only when it opens (js/view3d.js, js/drapeworker.js).
let view3d = null, drapeWorker = null, shown3d = []; // shown3d: the names of the pieces in the 3D view
// The person's files: the body (with its shape targets) and its eyes, brows and lashes, loaded and read once; hairstyles as chosen.
const hairFiles = new Map();
const assetBuf = async (f) => { const r = await fetch(new URL(`../assets/${f}`, import.meta.url)); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.arrayBuffer(); };
const personBytes = onDemand(() => Promise.all([assetBuf('avatar.bin'), assetBuf('parts.bin'), assetBuf('arkit.bin').catch(() => null), assetBuf('face-extra.bin').catch(() => null), assetBuf('mouth.bin').catch(() => null)]));
const personFiles = onDemand(async () => {
  const [[a, p, f, x, m], { parseAvatar, parseParts, parseShapes, parseFaceExtra }] = await Promise.all([personBytes(), import('./avatar.js')]);
  const files = { avatar: parseAvatar(a), parts: parseParts(p), shapes: f ? parseShapes(f) : null, // the face shapes: made in Blender (story 10.5)
    faceExtra: x ? parseFaceExtra(x) : null, mouth: m ? parseParts(m) : null }; // story 10.6: every face change, the teeth and tongue
  files.avatar.faceExtra = files.faceExtra ?? [];
  return files;
});
/** The worker that drapes, kept while the app is open. It starts with a copy of the body's file, which is so downloaded once. */
function draper() {
  if (drapeWorker) return drapeWorker;
  const w = drapeWorker = new Worker(new URL('./drapeworker.js', import.meta.url), { type: 'module' });
  w.ready = personBytes().then(([a, , , x]) => { const body = { avatar: a.slice(0), extra: x?.slice(0) ?? null }; w.postMessage({ body }, Object.values(body).filter(Boolean)); });
  return w;
}
async function hairFor(style) {
  if (!style) return null;
  if (!hairFiles.has(style)) hairFiles.set(style, (await import('./avatar.js')).parseParts(await assetBuf(`hair-${style}.bin`)));
  return hairFiles.get(style);
}
/** This profile's look in the 3D view (js/look.js). */
const currentLook = () => cleanLook(current().look);
/** Change this profile's look, keep it, and show it. */
function saveLook(patch) {
  const p = current();
  p.look = cleanLook({ ...currentLook(), ...patch });
  save();
  view3d?.setLook(p.look); // cleaned: a colour the photo could not give falls back, never shows grey
  return p.look;
}
// Customize (like Sims): body, hairstyle, and colours with the sRGB + alpha picker.
let lookTarget = 'fabric';
// Match my face: js/facematch.js, loaded when first used (the photo is never stored or sent unless asked).
const faceModule = onDemand((again) => import(`./facematch.js${again}`));
let faceUi = null;
async function faceMatcher() {
  if (!faceUi) { faceUi = await faceModule(); faceUi.setup({ openSheet, currentLook, measurements: () => state.m, personFiles }); }
  return faceUi;
}
/** Keep the face layer and the 1:1 face shape for this profile, encrypted on this device, and show them. */
async function useFace(layer, exact, expression = null) {
  const { saveFace, saveFaceShape, saveFaceExpression } = await import('./facestore.js'), { packExact } = await import('./facefit.js');
  const blob = await layer.convertToBlob({ type: 'image/webp', quality: 0.9 });
  await saveFace(current().id, new Uint8Array(await blob.arrayBuffer()));
  // a texture is never kept without its 1:1 shape (it was baked on that shape)
  await saveFaceShape(current().id, packExact(exact)).catch(async (e) => { await (await import('./facestore.js')).deleteFace(current().id).catch(() => {}); throw e; });
  if (expression) await saveFaceExpression(current().id, expression).catch(() => {}); // the photo view's expression: a bonus
}
/** The kept photo's expression for this profile (story 10.9), or null. */
async function savedFaceExpression() {
  const { loadFaceExpression } = await import('./facestore.js');
  return loadFaceExpression(current().id).catch(() => null);
}
/** This profile's 1:1 face shape (exactFace offsets), or null: none kept, or it cannot be opened on this device. */
async function savedFaceShape() {
  const { loadFaceShape } = await import('./facestore.js'), { unpackExact } = await import('./facefit.js');
  const bytes = await loadFaceShape(current().id).catch(() => null);
  return bytes ? unpackExact(bytes) : null;
}
/** This profile's face from a photo (an ImageBitmap), or null. */
async function savedFace() {
  const { loadFace } = await import('./facestore.js');
  const bytes = await loadFace(current().id).catch(() => null);
  return bytes ? createImageBitmap(new Blob([bytes], { type: 'image/webp' })) : null;
}
async function showLookPanel() {
  buildFaceControls();
  const lk = currentLook(), kid = styleById(state.style)?.family === 'kids'; // a Kids style is shown on a child (story 10.8)
  $('#seg-sex [data-v=female]').textContent = kid ? 'Girl' : 'Female'; $('#seg-sex [data-v=male]').textContent = kid ? 'Boy' : 'Male';
  pressOnly('#seg-sex', lk.sex);
  $('#hair-styles').replaceChildren(...[['', 'None'], ...Object.entries(HAIRSTYLES)].map(([v, name]) => {
    const b = elem('button', [txt(name)]); b.dataset.v = v; b.type = 'button'; b.setAttribute('aria-pressed', String(v === lk.hair)); return b;
  }));
  pressOnly('#seg-colour', lookTarget);
  const { createColorPicker } = await import('./colorpicker.js');
  createColorPicker($('#look-picker'), { value: lk[lookTarget], label: `${{ skin: 'Skin', hairColor: 'Hair', eyes: 'Eye', fabric: 'Fabric' }[lookTarget]} colour`, presets: PRESETS[lookTarget], onChange: (hex) => saveLook({ [lookTarget]: hex }) });
}
// Face shape (story 10.6): every face change the person has (the 30 the photo fit uses and 51 more), -1..1 each.
const faceLabel = (n) => { const w = n.replace(/-/g, ' ').replace(/\b(incr|decr)\b/g, (m) => (m === 'incr' ? 'more' : 'less')); return w.charAt(0).toUpperCase() + w.slice(1); };
async function buildFaceShape() {
  const files = await personFiles(), face = currentLook().face ?? {};
  const names = [...files.avatar.face, ...(files.faceExtra ?? [])].map((t) => t.name);
  $('#face-shape-sliders').replaceChildren(...names.map((k) => {
    const l = document.createElement('label'), r = document.createElement('input'), t = document.createElement('span');
    r.type = 'range'; r.min = '-1'; r.max = '1'; r.step = '0.05'; r.value = String(face[k] ?? 0); r.dataset.k = k;
    t.textContent = faceLabel(k); l.className = 'face-slider'; l.append(t, r);
    return l;
  }));
  $('#face-shape-count').textContent = String(names.length);
}
function bindFaceShape() {
  $('#face-shape').addEventListener('toggle', () => { if ($('#face-shape').open) buildFaceShape(); });
  $('#face-shape-sliders').addEventListener('change', (e) => { // the body is shaped again when a slider is let go
    const r = e.target.closest('input'); if (!r) return;
    const face = { ...(currentLook().face ?? {}), [r.dataset.k]: Number(r.value) };
    if (!Number(r.value)) delete face[r.dataset.k];
    saveLook({ face }); open3D();
  });
  $('#face-shape-reset').onclick = () => { saveLook({ face: {} }); buildFaceShape(); open3D(); };
}
// Face controls (story 10.5): the 52 ARKit shapes, made in Blender, as an expression, sliders, or live from the camera.
const SHAPE_GROUPS = [['Eyes', /^eye/], ['Brows', /^brow/], ['Jaw', /^jaw/], ['Mouth', /^mouth/], ['Cheeks and nose', /^(cheek|nose|tongue)/]];
const shapeLabel = (n) => { const w = n.replace(/([A-Z])/g, ' $1').toLowerCase(); return w.charAt(0).toUpperCase() + w.slice(1); };
let liveShapes = null; // the camera's scores while Copy my face live is on (not kept)
function showShapes(shape) {
  view3d?.expression(shape);
  for (const r of $$('#face-sliders input')) r.value = String(shape[r.dataset.k] ?? 0);
}
async function buildFaceControls() {
  const { ARKIT, EXPRESSIONS } = await import('./avatar.js');
  const shape = currentLook().shape ?? {};
  $('#face-sliders').replaceChildren(...SHAPE_GROUPS.map(([title, re]) => {
    const g = document.createElement('fieldset'), leg = document.createElement('legend');
    leg.textContent = title; g.append(leg);
    for (const k of ARKIT.filter((n) => re.test(n))) {
      const l = document.createElement('label'), r = document.createElement('input'), t = document.createElement('span');
      r.type = 'range'; r.min = '0'; r.max = '1'; r.step = '0.05'; r.value = String(shape[k] ?? 0); r.dataset.k = k;
      t.textContent = shapeLabel(k); l.className = 'face-slider'; l.append(t, r); g.append(l);
    }
    return g;
  }));
  const match = Object.entries(EXPRESSIONS).find(([, w]) => JSON.stringify(w) === JSON.stringify(shape));
  $('#look-expr').value = match ? match[0] : 'custom';
}
function bindFaceControls() {
  $('#look-expr').onchange = async (e) => {
    const { EXPRESSIONS } = await import('./avatar.js');
    if (!(e.target.value in EXPRESSIONS)) return;
    const lk = saveLook({ shape: { ...EXPRESSIONS[e.target.value] } });
    showShapes(lk.shape ?? {});
  };
  $('#face-sliders').addEventListener('input', (e) => { // live while dragging, kept when let go
    const r = e.target.closest('input'); if (!r) return;
    view3d?.expression({ ...(currentLook().shape ?? {}), [r.dataset.k]: Number(r.value) });
  });
  $('#face-sliders').addEventListener('change', (e) => {
    const r = e.target.closest('input'); if (!r) return;
    const lk = saveLook({ shape: { ...(currentLook().shape ?? {}), [r.dataset.k]: Number(r.value) } });
    $('#look-expr').value = 'custom'; showShapes(lk.shape ?? {});
  });
  $('#face-controls-reset').onclick = () => { const lk = saveLook({ shape: {} }); $('#look-expr').value = 'neutral'; showShapes(lk.shape ?? {}); };
  $('#face-live').onclick = async () => {
    const { startLive, stopLive, isLive } = await import('./facelive.js');
    if (isLive()) { stopLive(); liveShapes = null; $('#face-live').setAttribute('aria-pressed', 'false'); showShapes(currentLook().shape ?? {}); return; }
    try {
      await startLive((s) => { liveShapes = s; view3d?.expression(s); });
      $('#face-live').setAttribute('aria-pressed', 'true');
    } catch (e) { $('#view3d-status').textContent = `The camera is off for this site (${e.message}): allow it to copy your face live.`; }
  };
  $('#sheet-3d').addEventListener('close', async () => { if (liveShapes) { (await import('./facelive.js')).stopLive(); liveShapes = null; $('#face-live').setAttribute('aria-pressed', 'false'); } });
}
let studioBound = false;
function bindLook() {
  bindFaceControls(); bindFaceShape();
  $('#sheet-face').addEventListener('close', () => { const c = $('#face-canvas'); c.width = 0; c.height = 0; faceUi?.clear(); }); // the photo is let go, however the sheet closes (Done, Esc, backdrop)
  $('#face-cloud').onclick = async () => (await faceMatcher()).improveProfile();
  $('#face-pick').onclick = () => $('#face-file').click();
  $('#studio-open').onclick = async () => { // the Studio render (story 10.7), loaded on demand
    const ui = await import('./studioui.js'), P0 = await publisher();
    if (!studioBound) { studioBound = true; ui.setup({ token: () => studioCtx().token(), repo: () => P0.repoOf(), user: () => studioCtx().user, look: currentLook, save: deliver, confirm: (t) => window.confirm(t), during }); }
    openSheet('#sheet-studio'); ui.check();
  };
  $('#face-file').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) (await faceMatcher()).matchFace(f); };
  $('#face-again').onclick = () => $('#face-file').click();
  $('#face-use').onclick = async () => {
    const { layer, exact, expression, ...look } = faceUi.matched();
    const { deleteFace } = await import('./facestore.js');
    await deleteFace(current().id).catch(() => {}); // an older face never stays on with a new match
    if ($('#face-keep').checked) await useFace(layer, exact, expression).catch((e) => toast(`Your face could not be kept on this phone: ${e.message}`));
    saveLook(look); closeSheet('#sheet-face'); await open3D();
  };
  $('#face-delete').onclick = async () => {
    await (await import('./facestore.js')).deleteFace(current().id);
    view3d?.setFace(null); $('#face-delete').hidden = true;
  };
  $('#look-toggle').onclick = async () => {
    const open = $('#look-panel').hidden;
    $('#look-panel').hidden = !open; $('#look-toggle').setAttribute('aria-expanded', String(open));
    if (open) await showLookPanel();
  };
  $('#seg-sex').addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || b.dataset.v === currentLook().sex) return;
    saveLook({ sex: b.dataset.v }); pressOnly('#seg-sex', b.dataset.v);
    await open3D(); // a new body: shaped and draped again
  });
  $('#hair-styles').addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    saveLook({ hair: b.dataset.v });
    $$('#hair-styles button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const hair = await hairFor(b.dataset.v).catch(() => null);
    if (currentLook().hair === b.dataset.v) view3d?.hair(hair); // a later tap wins, whichever file arrives first
  });
  $('#seg-colour').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    lookTarget = b.dataset.v;
    showLookPanel();
  });
}
async function open3D() {
  openSheet('#sheet-3d');
  const status = $('#view3d-status'), lk = currentLook();
  status.hidden = false; status.textContent = 'Sewing the pattern and draping it on the body…';
  // Everything it needs, side by side: three.js and the view, the person's files, the worker (it drapes meanwhile), the hair, the saved face.
  const worker = draper(), hair = hairFor(lk.hair).catch(() => null), face = savedFace().catch(() => null), exact = savedFaceShape();
  const view = view3dModule().then(({ createView }) => { view3d ??= createView($('#view3d-stage')); view3d.setLook(lk); }), files = personFiles();
  const why = (e) => `The 3D view could not be made: ${stopped(e)}`;
  const fail = (e) => { if (drapeWorker !== worker) return; worker.terminate(); drapeWorker = null; status.textContent = why(e); }; // the first of them says why; the next time everything is tried again
  worker.onerror = (e) => { e.preventDefault?.(); fail(e); };
  worker.onmessage = async ({ data: r }) => {
    if (r.error) { status.textContent = why({ message: r.error }); return; }
    if (r.styleError) { status.textContent = `This style can't be shown in 3D yet: ${r.styleError}`; return; } // the view as it was
    const [f] = await Promise.all([files, view]);
    view3d.show(f.avatar, f.parts, r.pos, r.garment, lk, f.shapes, f.mouth); view3d.expression(lk.shape); shown3d = r.garment.pieces.map((x) => x.name);
    view3d.hair(await hair);
    const own = await face;
    view3d.setFace(own); $('#face-delete').hidden = !own;
    status.textContent = ''; status.hidden = true;
    view3d.seams($('#view3d-seams').checked);
    pressOnly('#seg-look', 'front');
  };
  const ask = { garment: state.garment, style: state.style, m: { ...state.m }, opts: { den: state.den, removeSecondDart: state.removeSecondDart, curves: state.curves }, sex: lk.sex, face: lk.face };
  await Promise.all([view, files, Promise.all([exact, worker.ready]).then(([e]) => worker.postMessage({ ...ask, exact: e }))]).catch(fail);
}
// ---------- style picker ----------
// The drafting code of the styles (js/styles/draft.js) loads on first use; until then a style shows "Loading", and
// after a failed load (offline, never stored) it says how to get it. A failed load is retried only when asked again
// (a style chosen, the style sheet opened, the connection back), never in a loop.
const STYLE_LOADING = 'Loading the style…';
const STYLE_OFFLINE = 'This style could not load: connect to the internet once, or use Download everything for offline (About).';
let styleLib = null, styleLoad = null, styleFailed = false;
/** Start loading the styles' drafting code (once at a time); when it settles, redraw with whatever is current then. */
function needStyles(retry = false) {
  if (styleLib || styleLoad || (styleFailed && !retry)) return styleLoad;
  styleFailed = false;
  styleLoad = loadStyles().then((lib) => { styleLib = lib; }, () => { styleFailed = true; }).then(() => {
    styleLoad = null;
    update();
    if ($('#sheet-style').open) renderStyles();
    if ($('#view-styles').classList.contains('active')) renderLookbook(); // the drawings it could not make yet
  });
  return styleLoad;
}
/** Draft a style with the loaded code; throws "Loading" (and starts the load) or the offline message until then. */
/** Where a style comes from: the class notes, standard practice where the notes leave it open, or not from the notes at all. */
const provenance = (s) => (s.fromNotes === true ? 'From the class notes' : s.fromNotes === false ? 'Not from class notes' : 'Standard practice');
function draftStyle(id, m, o) {
  if (!styleLib) { needStyles(); throw new Error(styleFailed ? STYLE_OFFLINE : STYLE_LOADING); }
  return styleLib.draftStyle(id, m, o);
}
const thumbs = new Map(); // style id + measurements -> small SVG of its pieces
/** A small drawing of a style's pieces, from its own draft at the current measurements ('' if it cannot be drafted). */
function styleThumb(id) {
  const key = `${id}|${JSON.stringify(state.m)}|${JSON.stringify(state.curves)}`;
  if (!styleLib && !styleById(id)?.block) { needStyles(); return ''; } // drawn once the drafting code is here
  if (!thumbs.has(key)) {
    const c = draftOf(id, { den: 8, removeSecondDart: true, curves: state.curves, seam: 0 });
    thumbs.set(key, c ? smallDrawing(c) : '');
  }
  return thumbs.get(key);
}
let styleFamily = 'skirt';
/** The style sheet: family tabs, search, and a card per style (live drawing, name, where it comes from). */
function renderStyles() {
  const q = $('#style-search').value.trim().toLowerCase();
  pressOnly('#seg-family', styleFamily);
  const list = STYLES.filter((s) => s.family === styleFamily && (!q || s.name.toLowerCase().includes(q)));
  const current = state.style || (state.garment === 'skirt' ? 'skirt-basic' : 'bodice-basic');
  $('#style-grid').replaceChildren(...list.map((s) => {
    const b = elem('button', []);
    b.type = 'button'; b.className = 'style-card'; b.dataset.id = s.id;
    b.setAttribute('aria-pressed', String(s.id === current));
    b.innerHTML = `<span class="style-thumb">${styleThumb(s.id)}</span><span class="style-name"></span><span class="style-from"></span>`;
    b.querySelector('.style-name').textContent = s.name;
    b.querySelector('.style-from').textContent = provenance(s);
    return b;
  }));
  $('#style-empty').hidden = list.length > 0;
}
function chooseStyle(id) {
  const s = styleById(id);
  state.garment = garmentOf(s.family); state.style = s.block ? '' : s.id; state.upto = null;
  if (!s.block) needStyles(true);
  buildFields(); buildMore(); buildCurves(); update();
  closeSheet('#sheet-style');
  toast(`${s.name}: drafted from your measurements`);
}
function bindStylePicker() {
  $('#btn-style').onclick = () => { styleFamily = styleById(state.style)?.family ?? state.garment; $('#style-search').value = ''; needStyles(true); renderStyles(); openSheet('#sheet-style'); };
  $('#seg-family').replaceChildren(...FAMILIES.map(([v, name]) => { const b = elem('button', [txt(name)]); b.dataset.v = v; b.type = 'button'; return b; }));
  $('#seg-family').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { styleFamily = b.dataset.v; renderStyles(); } });
  $('#style-search').addEventListener('input', renderStyles);
  $('#style-grid').addEventListener('click', (e) => { const b = e.target.closest('.style-card'); if (b) chooseStyle(b.dataset.id); });
}
/** One button of a group pressed. */
function pressOnly(group, v) {
  $$(`${group} button`).forEach((b) => { const on = b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
}
function bind3D() {
  $('#view-3d').onclick = open3D;
  $('#seg-look').addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || !view3d) return;
    const photo = b.dataset.v === 'photo'; // as in the photo (story 10.9): its expression, unlit, a long lens, front on
    pressOnly('#seg-look', b.dataset.v);
    view3d.photoView(photo);
    view3d.expression(photo ? (await savedFaceExpression()) ?? {} : currentLook().shape);
    view3d.look(photo ? 'face' : b.dataset.v);
  });
  bindLook();
  $('#view3d-seams').onchange = (e) => view3d?.seams(e.target.checked);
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
  $('#step-prev').disabled = $('#fs-prev').disabled = i === 0;
  $('#step-next').disabled = $('#fs-next').disabled = i === -1;
  $('#fs-cap').textContent = i < 0 ? 'Finished pattern' : `${c.steps[i].n} · ${c.steps[i].title}`;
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
  // The drawing is centred when smaller than the box: measure from the drawing's own corner.
  const off = () => { const s = wrap.querySelector('svg')?.getBoundingClientRect(), w = wrap.getBoundingClientRect();
    return s ? { x: s.left - w.left + wrap.scrollLeft, y: s.top - w.top + wrap.scrollTop } : { x: 0, y: 0 }; };
  const o = off();
  const ix = v.bounds.minX + (wrap.scrollLeft + ax - o.x) / v.S;
  const iy = v.bounds.maxY - (wrap.scrollTop + ay - o.y) / v.S;
  state.zoom = z;
  renderPattern();
  const nv = state.view, no = off();
  wrap.scrollLeft = (ix - nv.bounds.minX) * nv.S + no.x - ax;
  wrap.scrollTop = (nv.bounds.maxY - iy) * nv.S + no.y - ay;
}

/** Largest zoom (up to maxZ) at which the whole drawing fits the canvas box. */
/** Landscape (not full screen): the pattern fills the width and the canvas grows to its height. */
const wideFit = () => window.matchMedia('(orientation: landscape)').matches && !isFullscreen();
const fitMax = () => (isFullscreen() || wideFit() ? 4 : 1);
function fitZoom(maxZ = 1) {
  const c = state.result;
  if (!c) return state.zoom;
  const wrap = $('#pattern-canvas');
  const W = wrap.clientWidth - 4, H = wideFit() ? 0 : wrap.clientHeight - 4;
  const fits = (z) => {
    const b = screenLayout(c, 40 * z).bounds;
    return (b.maxX - b.minX) * 40 * z <= W && (H <= 0 || (b.maxY - b.minY) * 40 * z <= H);
  };
  let lo = 0.25, hi = maxZ;
  if (fits(hi)) return hi;
  for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
  return lo;
}
function fit(maxZ) {
  setZoom(fitZoom(maxZ));
  const wrap = $('#pattern-canvas');
  wrap.scrollLeft = 0; wrap.scrollTop = 0;
}
/** Double-tap (or double-click): Fit <-> 100% at the tapped point. */
let lastToggle = 0;
function toggleFit(x, y) {
  lastToggle = Date.now();
  const f = fitZoom(fitMax());
  if (Math.abs(state.zoom - f) < 0.01 && Math.abs(f - 1) > 0.01) setZoom(1, x, y);
  else { setZoom(f); const w = $('#pattern-canvas'); w.scrollLeft = 0; w.scrollTop = 0; }
}

// ---------- full-screen pattern ----------
const isFullscreen = () => $('#canvas-box').classList.contains('fs');
let fsZoom = null;
let fsInert = [], fsScroll = 0;
function openFullscreen() {
  const box = $('#canvas-box');
  if (isFullscreen()) return;
  fsZoom = state.zoom;
  fsScroll = window.scrollY;
  box.classList.add('fs');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Pattern, full screen');
  $('#fs-bar').hidden = false;
  document.documentElement.classList.add('fs-open');
  fsInert = $$('.tabbar, #view-pattern > .nav, #view-pattern > .large-title, #view-pattern .content > :not(#canvas-box)').filter((el) => !el.inert);
  for (const el of fsInert) el.inert = true;
  fit(4);
  $('#fs-close').focus();
}
function closeFullscreen() {
  const box = $('#canvas-box');
  if (!isFullscreen()) return;
  box.classList.remove('fs');
  for (const a of ['role', 'aria-modal', 'aria-label']) box.removeAttribute(a);
  $('#fs-bar').hidden = true;
  document.documentElement.classList.remove('fs-open');
  for (const el of fsInert) el.inert = false; // only what openFullscreen made inert
  fsInert = [];
  if (fsZoom != null) setZoom(fsZoom);
  fsZoom = null;
  window.scrollTo(0, fsScroll);
  $('#btn-full').focus({ preventScroll: true });
}
function bindFullscreen() {
  $('#btn-full').onclick = openFullscreen;
  $('#fs-close').onclick = closeFullscreen;
  $('#fs-prev').onclick = () => stepBy(-1);
  $('#fs-next').onclick = () => stepBy(+1);
  $('#zoom-fit').onclick = () => fit(fitMax());
  // turning the phone: fit again (width in landscape, whole drawing in portrait)
  window.matchMedia('(orientation: landscape)').addEventListener('change', () => { if (state.result && !isFullscreen()) requestAnimationFrame(() => fit(fitMax())); });
  document.addEventListener('keydown', (e) => {
    if (!isFullscreen()) return;
    if (e.key === 'Escape') { e.preventDefault(); closeFullscreen(); return; }
    if (e.key !== 'Tab') return;
    // Keep focus inside the full-screen view.
    const f = [...$$('#fs-bar button').filter((b) => !b.disabled), $('#pattern-canvas')];
    const i = f.indexOf(document.activeElement);
    e.preventDefault();
    f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
  });
  const wrap = $('#pattern-canvas');
  wrap.addEventListener('dblclick', (e) => { if (Date.now() - lastToggle > 500) toggleFit(e.clientX, e.clientY); });
  let tap = null, touches = 0, multi = false; // multi: a pinch is under way until every finger lifts
  wrap.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && ++touches > 1) multi = true; });
  wrap.addEventListener('pointercancel', (e) => {
    if (e.pointerType === 'touch') touches = Math.max(0, touches - 1);
    if (!touches) multi = false;
    tap = null;
  });
  wrap.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'touch') return;
    touches = Math.max(0, touches - 1);
    if (multi) { tap = null; if (!touches) multi = false; return; }
    const now = Date.now();
    if (tap && now - tap.t < 300 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 30) {
      tap = null;
      toggleFit(e.clientX, e.clientY);
    } else tap = { t: now, x: e.clientX, y: e.clientY };
  });
  // Swipe the step caption left/right to step.
  const cap = $('#step-caption');
  let sw = null;
  // touch and pen only: a mouse drag here is text selection
  cap.addEventListener('pointerdown', (e) => { sw = e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY }; });
  cap.addEventListener('pointercancel', () => { sw = null; });
  cap.addEventListener('pointerup', (e) => {
    if (!sw) return;
    const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
    sw = null;
    if (String(window.getSelection?.() || '')) return;
    if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) stepBy(dx < 0 ? +1 : -1);
  });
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

/** Brand subtitle and the Steps/Pattern titles name the garment. */
function syncTitles() {
  const g = state.garment === 'skirt' ? 'Skirt' : 'Bodice', st = styleById(state.style);
  $('#brand-tag').textContent = st ? `Draft the ${st.name.toLowerCase()}, step by step.` : `Draft your ${g.toLowerCase()} block, step by step.`;
  $('#style-name').textContent = st ? st.name : `Basic ${g.toLowerCase()} block`;
  $('#seg-pattern').closest('.cell').hidden = !!st; // a style sets its own front darts (from the notes)
  $('#pattern-note').textContent = st ? `${st.name}: its darts follow the class notes, so Pattern 1 or 2 does not apply.` : 'Pattern 1: large bust. Pattern 2: most figures.';
  for (const el of $$('[data-g]')) el.textContent = `${g} ${el.dataset.g}`;
}

// ---------- main update ----------
/** Draft the current garment from the working state (throws on bad measurements). */
function draft() {
  const o = { den: state.den, removeSecondDart: state.removeSecondDart, curves: state.curves, seam: state.seam };
  if (state.style) return draftStyle(state.style, state.m, o);
  return state.garment === 'skirt' ? computeSkirt(state.m, o) : compute(state.m, o);
}
function update() {
  syncTitles(); // depends only on the garment, so also right when the draft fails
  save();
  const err = $('#error');
  try {
    state.result = draft();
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
  syncTitles();
  syncSale();
  renderSteps(state.result);
  renderPattern();
  renderTileInfo();
  if ($('#view-cut').classList.contains('active')) renderCut();
  if ($('#view-spec').classList.contains('active')) renderSpec();
  if ($('#view-styles').classList.contains('active')) renderCompare();
}

/** Page count of the 1:1 tiled PDF, laid out exactly as the export lays it out (labels follow the Labels switch). */
function renderTileInfo() {
  if (!state.result) { $('#tile-info').textContent = ''; return; }
  const t = tilePlan(patternBounds(patternOps()), state.paper);
  $('#tile-info').textContent = `Full-size pattern: ${t.w.toFixed(1)}" × ${t.h.toFixed(1)}" on ${t.tiles} ${state.paper === 'a4' ? 'A4' : 'Letter'} pages, ${t.orientation} (${t.rows} rows × ${t.cols} columns), plus a cover page with the assembly map and a 1" test square.`;
}

// ---------- export ----------
const sizeLine = () => saleSizeLine(state.saleSize || current().name, state.m, state.garment);
/** The finished pattern as every export draws it (Labels and Guides switches applied). */
const patternOps = () => (state.forSale ? saleOps(state.result, sizeLine())
  : buildOps(state.result, { labels: state.labels, guides: state.guides, lengths: state.lengths }));
/** For sale: the size field shows only then, and the buttons for calculations are disabled. */
function syncSale() {
  $('#sale-size-cell').hidden = !state.forSale;
  $('#sale-size').placeholder = current().name;
  if (document.activeElement !== $('#sale-size')) $('#sale-size').value = state.saleSize;
  for (const id of ['#ex-pdf-steps', '#ex-pdf-all', '#ex-copy']) $(id).disabled = state.forSale;
  $('#sale-preview').textContent = state.forSale ? `Prints only the lines and: ${sizeLine()}` : '';
}
function title() {
  if (state.forSale) return ''; // the size line is drawn on the pattern itself
  if (state.garment === 'skirt') {
    return `Basic Skirt Block - Pattern ${state.removeSecondDart ? '2 (1 front dart)' : '1 (2 front darts)'} - ${current().name} - Waist ${fmt(state.m.waist, 16)}, Hip ${fmt(state.m.hip, 16)}, Length ${fmt(state.m.skirtLength, 16)}`;
  }
  return `Basic Bodice Block - Pattern ${state.removeSecondDart ? '2 (1 front dart)' : '1 (2 front darts)'} - ${current().name} - Bust ${fmt(state.m.bust, 16)}, Waist ${fmt(state.m.waist, 16)}, Hip ${fmt(state.m.hip, 16)}`;
}
/** File-name part from the profile name: "Ana's dress" -> "ana-s-dress". */
const slug = () => `pattern${state.removeSecondDart ? 2 : 1}-` + (current().name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'profile');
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
/** Export status: a toast, unless a toast with an action (Undo, Reload) is showing; then a quiet live region. */
function status(msg) {
  if ($('#toast .toast-action')) { $('#ex-status').textContent = msg; return; }
  toast(msg);
}

const EXPORT_TEXT_IN = 0.2; // label height on exported images, in inches at full size

/** Exported pattern as SVG markup at `S` units per inch (strokes match the PDF at any S). */
function exportSVG(S, physical) {
  const ops = withLabelsPlaced(patternOps(), EXPORT_TEXT_IN, exportEm);
  const bounds = contentBounds(ops, EXPORT_TEXT_IN, 0.3, exportEm);
  return { svg: toSVG(ops, bounds, { pxPerIn: S, textIn: EXPORT_TEXT_IN, strokeScale: 0.9 * S / 72, grid: state.grid && !state.forSale, title: title(), testSquare: !state.forSale, physical, logo: state.forSale ? null : logoSVG({ id: 'bbx' }) }), bounds };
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
  if (state.forSale) return [];
  const s = state.result.summary, f = (v) => fmt(v, state.den);
  if (state.result.garment === 'skirt') {
    return [
      `1/2 Hip: ${f(s.halfHip)}`, `1/4 Hip: ${f(s.qHip)}`, `1/4 Waist: ${f(s.qWaist)}`,
      `BSS from NCB: ${f(s.bssDist)}`, `FSS from CF: ${f(s.fssDist)}`, `1st front dart from CF: ${f(s.dart1Loc)}`,
      `Waist band: ${f(s.bandLen)} x ${f(s.bandW)}`,
    ];
  }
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
  for (const [k, label] of fieldsFor(state.garment, !!styleById(state.style)?.bodice)) items.push({ text: `${label}: ${fmt(state.m[k], 16)}`, size: 10, indent: 10 });
  if (c.garment === 'skirt') {
    items.push({ text: 'Measurement table (Exact / +1 / 1/2 / 1/4)', size: 12, bold: true, gap: 10 });
    for (const [n, ...vs] of skirtTableRows(c.table)) {
      items.push({ text: `${n}: ${vs.map((v) => (v == null ? '-' : fmt(v, state.den))).join('  /  ')}`, size: 10, indent: 10 });
    }
  } else {
    items.push({ text: 'Measurement table (Exact / +1 / 1/2 / 1/4 / F / B)', size: 12, bold: true, gap: 10 });
    for (const [n, r] of [['Bust', c.table.bust], ['Waist', c.table.waist], ['Hip (H2)', c.table.hip]]) {
      items.push({ text: `${n}: ${[r.exact, r.plus1, r.half, r.quarter, r.F, r.B].map((v) => fmt(v, state.den)).join('  /  ')}`, size: 10, indent: 10 });
    }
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
  for (const [k, label] of fieldsFor(state.garment, !!styleById(state.style)?.bodice)) out.push(`${label}: ${fmt(state.m[k], 16)}`);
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
    let ok;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

function bindExports() {
  const buttons = () => $$('#view-export .cell-button[id^="ex-"]');
  const guard = (fn, defer = true) => async (e) => {
    if (!state.result) { status(`Fix the measurements first: ${$('#error').textContent}`); return; }
    const btn = e?.currentTarget;
    if (btn?.classList.contains('busy')) return;
    btn?.classList.add('busy'); btn?.setAttribute('aria-busy', 'true');
    for (const b of buttons()) b.disabled = true;
    // Let the busy state paint before the (synchronous) PDF/PNG work starts.
    // Not for Copy: Safari allows clipboard writes only straight from the tap.
    if (defer) await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    try { await fn(); } catch (err) { status('Export failed: ' + err.message); }
    finally {
      btn?.classList.remove('busy'); btn?.removeAttribute('aria-busy');
      const lost = document.activeElement === document.body;
      for (const b of buttons()) b.disabled = false;
      syncSale(); // keeps the For-sale-only buttons disabled
      if (lost && btn && !btn.disabled) btn.focus({ preventScroll: true }); // keyboard users keep their place
    }
  };
  const ops = patternOps;
  $('#ex-png').onclick = guard(async () => deliver(await pngBlob(), `${state.garment}-${slug()}-${stamp()}.png`));
  $('#ex-svg').onclick = guard(async () => deliver(svgBlob(), `${state.garment}-${slug()}-${stamp()}.svg`));
  // DXF-AAMA for CLO3D, Style3D and pattern CAD: the pieces with cut and sew lines, grain, fold and piece text.
  $('#cad-run').onclick = runCadCheck;
  $('#ex-dxf').onclick = guard(async () => deliver(new Blob([toDXF(state.result, { size: state.saleSize || current().name })], { type: 'application/dxf' }), `${state.garment}-${slug()}-${stamp()}.dxf`));
  $('#ex-pdf-fit').onclick = guard(async () =>
    deliver(pdfBlob(assemble([fitPage(ops(), title(), state.paper, summaryLines(), { sale: state.forSale })])), `${state.garment}-fit-${slug()}-${stamp()}.pdf`));
  $('#ex-pdf-tiled').onclick = guard(async () =>
    deliver(pdfBlob(assemble(tiledPages(ops(), title(), state.paper, { sale: state.forSale }).pages)), `${state.garment}-1to1-${state.paper}-${slug()}-${stamp()}.pdf`));
  $('#ex-pdf-steps').onclick = guard(async () => deliver(pdfBlob(stepsPdf()), `${state.garment}-steps-${slug()}-${stamp()}.pdf`));
  $('#ex-pdf-all').onclick = guard(async () => {
    const pages = [...textPages(stepsItems(), state.paper), fitPage(ops(), title(), state.paper, summaryLines()), ...tiledPages(ops(), title(), state.paper).pages];
    await deliver(pdfBlob(assemble(pages)), `${state.garment}-complete-${state.paper}-${slug()}-${stamp()}.pdf`);
  });
  $('#ex-copy').onclick = guard(async () => status(await copyText(calculationsText()) ? 'Calculations copied' : 'Could not copy'), false);
  $('#btn-share-top').onclick = () => showView('view-export');
}

// ---------- chrome ----------
/** The address of the view on screen. */
const addressNow = () => { const { id } = $('.view.active'); return `#${Object.keys(VIEWS).find((k) => VIEWS[k] === id)}`; };
function showView(id, { scroll = true } = {}) {
  if (id !== 'view-pattern') closeFullscreen();
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === id));
  $$('.tab').forEach((t) => {
    const on = t.dataset.view === id || (t.dataset.also ?? '').split(' ').includes(id); // Draft also holds the pattern, Cut the exports
    t.classList.toggle('active', on);
    t.setAttribute('aria-selected', String(on));
  });
  if (id.startsWith('view-st-')) renderStudio(id.slice(8)); // a form left half typed is still there when they come back (js/studio/kit.js put)
  if (id === 'view-clients') renderClients();
  if (id === 'view-cut') renderCut();
  if (id === 'view-styles') renderLookbook();
  if (id === 'view-design3d') renderDesign3D();
  if (id === 'view-spec') renderSpec();
  try { history.replaceState(history.state, '', addressNow()); } catch { /* sandboxed frames may refuse */ } // the state is the Studio's own (js/studio/nav.js)
  if (!id.startsWith('view-st-')) studioUi?.left(); // after the address is written: this may ask the browser to go back
  if (scroll) window.scrollTo(0, 0);
  onScroll();
}
function onScroll() {
  const y = window.scrollY;
  $$('.view.active .nav').forEach((n) => n.classList.toggle('scrolled', y > 30));
}

/** Wire an iOS segmented control; returns its sync function (call after the value changes elsewhere). */
function segmented(sel, get, set) {
  const el = $(sel);
  const sync = () => el.querySelectorAll('button').forEach((b) => {
    const on = b.dataset.v === String(get());
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; set(b.dataset.v); sync(); update(); });
  sync();
  return sync;
}

// ---------- toast ----------
let toastTimer = 0, toastRead = Infinity; // when the next tap may put it away
const hideToast = () => { clearTimeout(toastTimer); toastRead = Infinity; const t = $('#toast'); t.hidden = true; t.innerHTML = ''; };
/** The sheet on top, if one is open: it covers all that is outside it, a message too. */
const topSheet = () => $$('dialog[open]').sort((a, b) => a.openedAt - b.openedAt).at(-1);
/** Short message above the tab bar, with an optional action (Undo, Reload). ms = 0 keeps it until used or closed. A tap beside its buttons reaches what is under it, and puts away a message that only says something, once there was time to read it. */
function toast(msg, action = null, onAction = null, ms = 5000) {
  const t = $('#toast'), home = topSheet() ?? document.body;
  clearTimeout(toastTimer);
  if (t.parentNode !== home) home.append(t);
  t.innerHTML = `<span class="toast-msg">${esc(msg)}</span>${action ? `<button class="toast-action">${esc(action)}</button>` : ''}<button class="toast-close" aria-label="Dismiss">×</button>`;
  t.hidden = false;
  t.querySelector('.toast-close').onclick = hideToast;
  if (action) t.querySelector('.toast-action').onclick = () => { hideToast(); onAction(); };
  if (ms) toastTimer = setTimeout(hideToast, action ? Math.max(ms, 8000) : ms);
  toastRead = ms && !action ? Date.now() + 1000 : Infinity;
}
document.addEventListener('pointerdown', (e) => { if (Date.now() > toastRead && !e.target.closest('#toast')) hideToast(); }, { capture: true, passive: true });

// ---------- sheets (dialogs) ----------
function openSheet(id) {
  const d = $(id);
  if (d.open) return;
  d.openedAt = performance.now();
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
}
/** The message a closed sheet held stays on screen. */
document.addEventListener('close', (e) => { if (e.target.contains($('#toast'))) (topSheet() ?? document.body).append($('#toast')); }, true);
function closeSheet(id) {
  const d = $(id);
  if (!(d.open || d.hasAttribute('open'))) return;
  if (d.close) d.close(); else { d.removeAttribute('open'); d.dispatchEvent(new Event('close')); } // without <dialog>: the attribute, and close fired by hand
  if (id === '#sheet-book') stopBook();
  if (id === '#sheet-notes') lockNotes(); // at once: "close" comes a moment later, after a new unlock may have started
}

// ---------- the dressmaker's screens (1.39.0): clients, the cut, the cutting-table mode ----------
/** A client's fitting, in words: "Fitting Fri, 26 Dec (in 4 days)", "Fitting today", "Last fitting …", "No fitting set". */
function fittingText(d, now) {
  const n = daysTo(d, now);
  if (n == null) return { text: 'No fitting set', kind: 'none' };
  const day = new Date(`${d}T12:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  if (n === 0) return { text: `Fitting today (${day})`, kind: 'next' };
  return n > 0 ? { text: `Fitting ${day} (in ${n} day${n === 1 ? '' : 's'})`, kind: 'next' } : { text: `Last fitting ${day}`, kind: 'past' };
}
const openClients = new Set(); // the clients whose fitting and notes are open (kept open when the list is redrawn)
function renderClients() {
  const now = today();
  orgPick();
  $('#client-list').replaceChildren(...clientOrder(here(), now).map((p) => {
    const fit = fittingText(p.client?.fitting, now), id = p.id;
    const open = elem('button', [elem('span', [txt(p.name)], 'client-name'), elem('span', [txt(fit.text)], `client-fit ${fit.kind}`), elem('span', [txt(summaryOf(p.m, p.garment))], 'client-sum')], 'client-open');
    open.dataset.id = id; // its name, fitting and measurements are its label
    const date = elem('input', [], 'client-date'); date.type = 'date'; date.value = p.client?.fitting ?? ''; date.dataset.id = id;
    const notes = elem('textarea', [], 'client-notes'); notes.maxLength = 1000; notes.value = p.client?.notes ?? ''; notes.dataset.id = id;
    const more = elem('details', [elem('summary', [txt(p.client?.notes ? 'Fitting and notes ✎' : 'Fitting and notes')]), elem('label', [txt('Next fitting'), date]), elem('label', [txt('Notes'), notes]), ...(isShared(roomNow()) || p.private ? [onlyHere(p)] : [])], 'client-more');
    more.open = openClients.has(id); more.dataset.id = id;
    return elem('div', [open, more], `client${id === data.current ? ' current' : ''}`);
  }));
}
/** In an organization: whether this client stays on this phone only (story 11.9). */
function onlyHere(p) {
  const box = elem('input', [], 'client-alone');
  box.type = 'checkbox'; box.checked = !!p.private; box.dataset.id = p.id;
  return elem('label', [box, elem('span', [txt(p.private === 'match' ? 'Only on this phone, until they have this client too' : 'Only on this phone')])], 'client-only');
}
async function setAlone(id, on) {
  try { const S = await studioHere(true); toast(await (await import('./studio/org-ui.js')).shareOne(S, id, !on)); } catch (e) { toast(e.message); }
  renderClients();
}
/** Where this phone has several organizations: whose clients the Dressmaker shows, and the way to the others'. */
async function orgPick() {
  const cell = $('#client-org-cell'), sel = $('#client-org');
  cell.hidden = rooms().length < 2;
  if (cell.hidden) return;
  const names = await (await import('./studio/org-ui.js')).roomNames(studioCtx());
  sel.replaceChildren(...names.map(([room, name]) => { const o = elem('option', [txt(name)]); o.value = room; return o; })); sel.value = roomNow();
}
/** Another organization is open now, in the whole app. */
async function switched() {
  desk = null;
  if (!here().some((p) => p.id === data.current)) switchProfile(someone().id);
  clientsNow(); copies?.soon(); await studioTabs();
}
/** A client's fitting date or notes changed: kept with their profile. */
function editClient(e) {
  const el = e.target, p = data.profiles.find((q) => q.id === el.dataset.id);
  if (!p) return;
  if (el.classList.contains('client-alone')) { setAlone(p.id, el.checked); return; }
  p.client = cleanClient({ ...p.client, [el.classList.contains('client-date') ? 'fitting' : 'notes']: el.value });
  p.updated = Date.now();
  if (p.id === data.current) save(); else { writeJSON(DATA_KEY, data); orgSoon(); }
  if (e.type === 'change' && el.classList.contains('client-date')) renderClients(); // the order follows the fitting
}
function bindClients() {
  $('#client-list').addEventListener('click', (e) => {
    const b = e.target.closest('.client-open');
    if (!b) return;
    if (b.dataset.id !== data.current) switchProfile(b.dataset.id);
    showView('view-measure');
  });
  $('#client-list').addEventListener('change', editClient);
  $('#client-list').addEventListener('toggle', (e) => { const d = e.target; if (d.open) openClients.add(d.dataset.id); else openClients.delete(d.dataset.id); }, true); // toggle does not bubble
  $('#client-list').addEventListener('input', (e) => { if (e.target.classList.contains('client-notes')) editClient(e); });
  $('#client-org').onchange = async (e) => { chooseRoom(lockRec?.id ?? 'owner', e.target.value); await switched(); renderClients(); orgSoon(300); };
  $('#client-new').onclick = () => { const p = addProfile('New client', DEFAULTS); showView('view-measure'); toast(`Added “${p.name}” with the Size 8 values`); $('#profile-name').focus(); };
}
/** The Cut tab: the cutting list, the pieces on the folded fabric, how much to buy. */
function renderCut() {
  const c = state.result;
  if (!c) { $('#cut-table').replaceChildren(); $('#cut-layout').replaceChildren(); $('#cut-need').textContent = $('#error').textContent; return; }
  const list = cuttingList(c), { length, placed } = layOut(list, state.fabric), need = yardage(length), inch = (v) => `${fmt(v, 8)}"`;
  $('#cut-table').replaceChildren(elem('thead', [elem('tr', ['Piece', 'Cut', 'Fold', 'Size'].map((h) => elem('th', [txt(h)])))]),
    elem('tbody', list.map((p) => elem('tr', [elem('td', [txt(p.name)]), elem('td', [txt(String(p.qty))], 'num'), elem('td', [txt(p.fold ? 'On the fold' : '–')]), elem('td', [txt(`${inch(p.w)} × ${inch(p.h)}`)], 'num')]))));
  const tooWide = placed.filter((p) => !p.fits).map((p) => p.name);
  $('#cut-need').textContent = `You need ${eighths(need.yards)} yd (${need.metres.toFixed(1)} m) of ${state.fabric}" fabric.${tooWide.length ? ` ${tooWide.join(', ')}: wider than the folded fabric, cut from open fabric.` : ''}`;
  $('#cut-need').classList.toggle('warn', tooWide.length > 0);
  // the layout, the length running left to right and the fold along the top
  const half = state.fabric / 2, L = Math.max(length, 1), S = 8, pad = 0.5;
  const shapes = placed.map((p) => {
    const d = p.pts.map((q, i) => `${i ? 'L' : 'M'}${((p.y + q.y + pad) * S).toFixed(1)} ${((p.x + q.x + pad) * S).toFixed(1)}`).join('') + 'Z';
    const cx = (p.y + p.h / 2 + pad) * S, cy = (p.x + p.w / 2 + pad) * S;
    const turn = p.w > p.h ? ` transform="rotate(-90 ${cx.toFixed(1)} ${cy.toFixed(1)})"` : ''; // a tall shape: its name along it
    return `<path d="${d}" fill="${p.fits ? 'rgba(0,98,204,.12)' : 'rgba(215,0,21,.12)'}" stroke="${p.fits ? '#0062cc' : '#d70015'}" stroke-width="1.5"/><text x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" font-size="11" text-anchor="middle" dominant-baseline="middle" fill="currentColor"${turn}>${esc(p.name)}${p.qty > 1 ? ` ×${p.qty}` : ''}</text>`;
  }).join('');
  const W = (L + 2 * pad) * S, H = (half + 2 * pad) * S;
  $('#cut-layout').innerHTML = `<svg viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" width="${W.toFixed(0)}" height="${H.toFixed(0)}" role="img" aria-label="${esc(`The pieces on ${state.fabric}" fabric folded in half, ${eighths(need.yards)} yards`)}">`
    + `<rect x="${pad * S}" y="${pad * S}" width="${(L * S).toFixed(1)}" height="${(half * S).toFixed(1)}" fill="none" stroke="#8e8e93"/>`
    + `<line x1="${pad * S}" y1="${pad * S}" x2="${((L + pad) * S).toFixed(1)}" y2="${pad * S}" stroke="#8e8e93" stroke-dasharray="6 4" stroke-width="2"/>${shapes}</svg>`;
}
let tmAt = 0, tmLock = null;
/** The cutting-table mode: one step at a time, large, the pattern beside it; the screen kept awake. */
function openTable() {
  const c = state.result;
  if (!c) { toast($('#error').textContent || 'Nothing to draft yet.'); return; }
  const i = c.steps.findIndex((s) => !state.done.has(tick(s.n)));
  tmAt = i < 0 ? 0 : i;
  openSheet('#sheet-table');
  renderTableMode();
  keepAwake();
}
async function keepAwake() {
  try { tmLock = (await navigator.wakeLock?.request('screen')) ?? null; } catch { tmLock = null; } // refused (low battery) or no Wake Lock: the screen may sleep
}
function renderTableMode() {
  const c = state.result, s = c.steps[tmAt], done = state.done.has(tick(s.n));
  $('#tm-num').textContent = `Step ${tmAt + 1} of ${c.steps.length}`;
  $('#tm-title').textContent = s.title;
  $('#tm-step').textContent = s.text;
  $('#tm-lines').innerHTML = stepLines(s);
  $('#tm-done').setAttribute('aria-pressed', String(done)); $('#tm-done').textContent = done ? 'Drafted ✓' : 'Drafted';
  $('#tm-prev').disabled = tmAt === 0; $('#tm-next').disabled = tmAt === c.steps.length - 1;
  const S = 20, textIn = screenText(S), all = buildOps(c, { labels: true, guides: true, all: true });
  const placement = placeLabels(all, textIn, { drop: true, measure: screenEm }), bounds = contentBounds(applyPlacement(all, placement), textIn, 0.3, screenEm);
  $('#tm-art').innerHTML = toSVG(applyPlacement(buildOps(c, { labels: true, guides: true, upto: s.n }), placement), bounds, { pxPerIn: S, textIn, strokeScale: 1, grid: true });
  $('#tm-art svg').setAttribute('role', 'img'); $('#tm-art svg').setAttribute('aria-label', `Pattern after step ${s.n}`);
}
function bindTableMode() {
  const go = (d) => { const n = state.result.steps.length; tmAt = Math.max(0, Math.min(n - 1, tmAt + d)); renderTableMode(); };
  $('#tm-prev').onclick = () => go(-1);
  $('#tm-next').onclick = () => go(1);
  $('#tm-done').onclick = () => {
    const k = tick(state.result.steps[tmAt].n);
    if (state.done.has(k)) state.done.delete(k); else state.done.add(k);
    save(); renderSteps(state.result); renderTableMode();
  };
  $('#sheet-table').addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1); });
  $('#sheet-table').addEventListener('close', () => { tmLock?.release().catch(() => {}); tmLock = null; });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && $('#sheet-table').open && !tmLock) keepAwake(); }); // the lock ends when the app is hidden
  $('#btn-table').onclick = openTable;
  $('#btn-table-draft').onclick = openTable;
  $('#btn-see-pattern').onclick = () => { state.upto = null; showView('view-pattern'); renderPattern(); };
  $('#pattern-back').onclick = () => showView(state.layout === 'designer' ? 'view-styles' : 'view-steps');
  $('#export-back').onclick = () => showView('view-cut');
  $('#cut-more').onclick = () => showView('view-export');
  $('#cut-pdf').onclick = () => $('#ex-pdf-tiled').click();
  $('#seg-fabric').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    state.fabric = Number(b.dataset.v); save();
    $$('#seg-fabric button').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
    renderCut();
  });
  $$('#seg-fabric button').forEach((x) => { const on = Number(x.dataset.v) === state.fabric; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
}

// ---------- the Designer layout (1.40.0): the switch, the lookbook, the 3D variations, the spec sheet ----------
const FIRST = { dressmaker: 'view-measure', designer: 'view-styles', studio: 'view-st-today' }; // where each layout opens
/** Show the tabs of the current layout (Dressmaker | Designer) and fit the back buttons to it. */
/** The TDR Studio (story 11.0), loaded on demand: its tab, drawn for the app's current user and their role. */
const studioModule = onDemand((again) => import(`./studio/ui.js${again}`)), studio = async () => (studioUi = await studioModule());
let studioUi = null; // once it is loaded
/** The Studio tab on screen ('today', 'orders', …), or '' (another screen, or the app locked). */
const studioTab = () => ($('#app-lock').hidden && $('.view.active')?.id.match(/^view-st-(.+)$/)?.[1]) || '';
const studioCtx = () => ({ version: VERSION, user: lockRec?.id ?? 'owner', deviceId: async () => (await deviceKey()).id, people: () => users.map((u) => ({ id: u.id, name: u.name })),
  toast, address: addressNow, deliver, during, token: githubToken, tokenShared: () => sharedIn(notesText || publishedUsers), repo: async () => (await publisher()).repoOf(), // sync through the app's GitHub token (story 11.0 G2)
  onScreen: () => !!studioTab(), writing, switched, owners: () => vaultRecipients(notesText || publishedUsers).map((d) => d.owner).filter(Boolean), typing: (root) => halfTyped(root), refresh: async () => { await studioTabs(); if (studioTab()) await renderStudio(studioTab()); },
  passkey: { here: () => !!(backupFace || lockRec?.passkey), use: () => lockPasskey().catch(saidOf('the backup')), of: (id) => faceBackupKey(id).catch(saidOf('the backup')) }, // the one that opens the app opens the Studio's backup too (story 11.8)
  copies: { may: () => approvedHere && !!(backupFace || lockRec?.passkey), state: async () => (await ownCopy()).state(), now: async () => (await ownCopy()).now(), open: () => { $('#btn-about').click(); $('#copies').scrollIntoView(); } },
  confirm: (t) => window.confirm(t), openStudio: (page) => { setLayout('studio'); (async () => { const ui = await studio(); for (let n = 0; n < 50 && !(await ui.openPage(page)); n++) await new Promise((ok) => { setTimeout(ok, 100); }); })(); },
  sendText: async (title, text) => { if (navigator.share) { try { await navigator.share({ title, text }); } catch (e) { if (e.name !== 'AbortError') throw e; } } else toast((await copyText(text)) ? 'Copied: paste it into a message.' : text); },
  changed: () => copies?.soon(), deviceName: (dev) => vaultRecipients(notesText || publishedUsers).find((d) => d.dev === dev)?.name, openDevices: () => openNotesSheet('devices'),
  // one list of clients (the Dressmaker's profiles are the Studio's clients, js/studio/people.js): read them, add one, follow a change
  defaults: DEFAULTS, isSample: (p) => p.name === SAMPLE_NAME && Object.keys(DEFAULTS).every((k) => p.m[k] === DEFAULTS[k]),
  profiles: (room) => here(room).map((p) => ({ ...p, m: { ...p.m }, fitting: p.client?.fitting ?? '', seam: state.seam })), // what is on screen is in its profile already: every change saves it
  newProfile: (name, { m, body }, fitting = '', room = '') => {
    if (data.profiles.length >= PROFILES_MAX) return null;
    const p = makeProfile(uniqueName(name, here(room)));
    if (room) p.org = room;
    give(p, m); p.body = cleanBody(body);
    if (fitting) p.client = cleanClient({ fitting });
    data.profiles.push(p); save(); renderProfileHeader(); clientsNow();
    return { id: p.id, name: p.name };
  },
  changeProfile, dropProfile,
  openProfile: (id, view) => { // a client's place in the Dressmaker, or in the Designer's spec sheet
    cameFrom = `view-st-${studioTab()}`; setLayout(view === 'view-spec' ? 'designer' : 'dressmaker'); switchProfile(id);
    if (view === 'view-clients') openClients.add(id);
    showView(view);
  },
  draft: (name, { m, body }, id = null) => { // story 11.0 2B: the client's own profile (one list of clients), with these measurements
    cameFrom = `view-st-${studioTab()}`; setLayout('dressmaker');
    if (data.profiles.some((x) => x.id === id)) { changeProfile(id, { m, body }); switchProfile(id); } else { addProfile(name, { ...DEFAULTS, ...m }); changeProfile(data.current, { body }); }
    showView('view-measure'); toast(`Drafting for ${current().name}: the client's measurements are in Measure.`);
  } });
/** The Dressmaker's list of clients, when it is on screen and nobody is writing in it. */
const clientsNow = () => { if ($('#view-clients').classList.contains('active') && !$('#client-list').contains(document.activeElement)) renderClients(); };
/** A client renamed, measured, drafted or given a fitting in the Studio, or on another device: their profile here follows. `private`: whether it stays on this device. Returns { id, name } as it is now. */
function changeProfile(id, { name, m, body, fitting, draft, private: alone }) {
  save(); // what is on screen goes into its profile first
  const p = data.profiles.find((x) => x.id === id);
  if (name) p.name = uniqueName(name, here(p.org ?? '').filter((x) => x !== p));
  if (m) { give(p, m); p.updated = Date.now(); }
  if (body) p.body = cleanBody({ ...p.body, ...body });
  if (fitting !== undefined) p.client = cleanClient({ ...p.client, fitting });
  if (draft) { putDraft(p, draft); p.updated = Date.now(); }
  if (alone !== undefined) { if (alone) p.private = alone; else delete p.private; }
  if (p === current()) showProfile();
  save(); renderProfileHeader(); clientsNow();
  return { id, name: p.name };
}
/** A profile goes from this phone: whose client it is took it back, or its organization was left. */
function dropProfile(id) {
  if (data.current !== id) save();
  data.profiles = data.profiles.filter((p) => p.id !== id);
  import('./facestore.js').then((f) => f.deleteFace(id)).catch(() => {});
  if (data.current === id) switchProfile(someone().id); else { writeJSON(DATA_KEY, data); renderProfileHeader(); clientsNow(); }
}
async function renderStudio(tab) {
  const root = $(`#st-${tab}`);
  try { const ui = await studio(); if (studioTab() === tab) await ui.render(tab, root, studioCtx()); } catch (e) { root.textContent = `The Studio could not open: ${stopped(e)}`; }
}
/** Only the tabs the user's role opens, in the Studio layout; who keeps the books has them as a menu on the left where there is room (css/styles.css). */
async function studioTabs() {
  if (state.layout !== 'studio') { booksLayout(false); return; }
  try {
    const { tabs, books } = await (await studio()).tabsFor(studioCtx());
    if (state.layout !== 'studio') return;
    $$('.tab[data-st]').forEach((t) => { t.hidden = !tabs.includes(t.dataset.st); });
    $('.tab[data-st=today] span').textContent = books ? 'Dashboard' : 'Today'; booksLayout(books);
    if (studioTab() && !tabs.includes(studioTab())) showView(FIRST.studio); // another person, or another role: their first tab
  } catch { /* the tab says why when opened */ }
}
function booksLayout(on) { document.body.classList.toggle('st-books', on); $('#btn-st-new').hidden = !on; }
function applyLayout() {
  const d = state.layout === 'designer';
  document.body.classList.toggle('designer', d);
  $$('.tab').forEach((t) => { t.hidden = t.dataset.layout !== state.layout; });
  $$('.seg-mode button').forEach((b) => { const on = b.dataset.v === state.layout; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  $('#pattern-back').textContent = d ? '‹ Styles' : '‹ Draft';
  $('#export-back').hidden = d; // the designer's Export is a tab of its own
  const back = $('#measure-back'); // the designer's measurements sit inside Spec; the Studio's clients are measured here
  back.hidden = !d && !cameFrom; back.textContent = d ? '‹ Spec' : '‹ Studio';
  return studioTabs();
}
/** The tabs on screen in words: "Clients, Measure, Draft and Cut". */
const tabNames = () => { const l = $$('.tab').filter((t) => !t.hidden).map((t) => t.textContent.trim()); return `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`; };
let cameFrom = ''; // the Studio's tab that a client was opened from, here or in the Designer: one goes back to it
function setLayout(v) {
  if (v === state.layout) return;
  state.layout = v === 'designer' || v === 'studio' ? v : 'dressmaker';
  touring?.stop(false); // its steps are the other layout's
  const to = (state.layout === 'studio' && cameFrom) || FIRST[state.layout];
  if (state.layout === 'studio') cameFrom = '';
  save(); const ready = applyLayout(), now = state.layout; showView(to);
  if (!offerTour()) ready.then(() => { if (state.layout === now) toast(`${now[0].toUpperCase()}${now.slice(1)}: ${tabNames()}`); });
}
let lbFamily = null;
const compared = []; // up to three style ids, side by side
/** The draft of style `id` at the current measurements (`o`: the options set, when no others are given), or null when it cannot be drafted yet. */
function draftOf(id, o = { den: state.den, removeSecondDart: state.removeSecondDart, curves: state.curves, seam: state.seam }) {
  const s = styleById(id);
  try { return s.block ? (s.family === 'skirt' ? computeSkirt(state.m, o) : compute(state.m, o)) : draftStyle(id, state.m, o); } catch { return null; }
}
function renderLookbook() {
  lbFamily ??= styleById(state.style)?.family ?? state.garment;
  pressOnly('#lb-family', lbFamily);
  const now = state.style || (state.garment === 'skirt' ? 'skirt-basic' : 'bodice-basic');
  $('#lookbook').replaceChildren(...STYLES.filter((s) => s.family === lbFamily).map((s) => {
    const pick = elem('button', [elem('span', [], 'style-thumb'), elem('span', [txt(s.name)], 'style-name'), elem('span', [txt(provenance(s))], 'style-from')], 'look-pick');
    pick.querySelector('.style-thumb').innerHTML = styleThumb(s.id); // our own drawing of the style
    pick.dataset.id = s.id; pick.type = 'button';
    const box = elem('input', []); box.type = 'checkbox'; box.dataset.id = s.id; box.checked = compared.includes(s.id); box.setAttribute('aria-label', `Compare ${s.name}`); // each its own name for screen readers
    const card = elem('div', [pick, elem('label', [box, txt('Compare')], 'look-cmp')], 'look-card');
    card.setAttribute('aria-current', String(s.id === now));
    return card;
  }));
  renderCompare();
}
/** The compared styles side by side: their drawing, pieces and the fabric each needs (45", folded). */
function renderCompare() {
  $('#compare').replaceChildren(...compared.map((id) => {
    const s = styleById(id), c = draftOf(id), th = elem('span', [], 'style-thumb');
    th.innerHTML = styleThumb(id);
    const facts = c ? (() => { const list = cuttingList(c), need = yardage(layOut(list, 45).length); return [`${list.length} pieces, ${list.reduce((n, p) => n + p.qty, 0)} to cut`, `${eighths(need.yards)} yd of 45" fabric`]; })() : [styleFailed ? 'Not available offline yet' : 'Loading…'];
    return elem('div', [th, elem('b', [txt(s.name)]), ...facts.map((f) => elem('span', [txt(f)]))], 'cmp-col');
  }));
}
function bindLookbook() {
  $('#lb-family').replaceChildren(...FAMILIES.map(([v, name]) => { const b = elem('button', [txt(name)]); b.dataset.v = v; b.type = 'button'; return b; }));
  $('#lb-family').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { lbFamily = b.dataset.v; renderLookbook(); } });
  $('#lookbook').addEventListener('click', (e) => {
    const b = e.target.closest('.look-pick');
    if (b) { chooseStyle(b.dataset.id); renderLookbook(); }
  });
  $('#lookbook').addEventListener('change', (e) => {
    const box = e.target, id = box.dataset.id, at = compared.indexOf(id);
    if (box.checked && at < 0) { if (compared.length === 3) { box.checked = false; toast('Up to three styles side by side: untick one first.'); return; } compared.push(id); }
    if (!box.checked && at >= 0) compared.splice(at, 1);
    if (compared.some((x) => !styleById(x).block)) needStyles(true);
    renderCompare();
  });
  $('#btn-see-pattern-d').onclick = () => { state.upto = null; showView('view-pattern'); renderPattern(); };
  $$('.seg-mode').forEach((g) => g.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setLayout(b.dataset.v); }));
  $('#measure-back').onclick = () => (state.layout === 'designer' ? showView('view-spec') : setLayout('studio'));
  for (const at of ['d', 's']) { // the Designer's home (Styles) and the Studio's (Today) have the same About and Class notes
    $(`#btn-about-${at}`).onclick = () => $('#btn-about').click();
    $(`#btn-notes-${at}`).onclick = () => $('#btn-notes').click();
  }
  $('#tour-start').onclick = takeTour; $('#help-tour').onclick = takeTour;
  $('#help-open').onclick = openHelp;
}
// The 3D tab: the style, its length and the fabric colour, then the person.
const SWATCHES = [...PRESETS.fabric, '#1d1d1fff', '#f4f1e8ff', '#1f2a44ff', '#b3261eff', '#d4a017ff', '#2e7d5bff'];
const SWATCH_NAMES = ['Rose', 'Denim', 'Linen', 'Sage', 'Black', 'Ivory', 'Navy', 'Red', 'Mustard', 'Emerald'];
/** The length a style is made to (its own length field, or the skirt's), as [key, label], or null (a bodice block). */
function lengthOf() {
  const own = styleFields(state.style).find(([k]) => /Length$/.test(k));
  if (own) return [own[0], own[1]];
  return state.garment === 'skirt' ? ['skirtLength', 'Skirt length'] : null;
}
function renderDesign3D() {
  const s = styleById(state.style) ?? styleById(state.garment === 'skirt' ? 'skirt-basic' : 'bodice-basic');
  $('#d3-style-name').textContent = s.name;
  const fabric = currentLook().fabric;
  $('#d3-swatches').replaceChildren(...SWATCHES.map((hex, i) => {
    const b = elem('button', [], 'swatch'); b.type = 'button'; b.dataset.v = hex; b.style.background = hex.slice(0, 7);
    b.setAttribute('aria-label', SWATCH_NAMES[i]); b.setAttribute('aria-pressed', String(hex === fabric)); return b;
  }));
  const len = lengthOf(), r = $('#d3-length');
  $('#d3-length-group').hidden = $('#d3-length-title').hidden = !len;
  if (!len) return;
  const v = state.m[len[0]] ?? DEFAULTS[len[0]] ?? styleFields(state.style).find(([k]) => k === len[0])?.[2] ?? 24;
  $('#d3-length-label').textContent = len[1];
  r.min = String(Math.max(4, Math.floor(v - 10))); r.max = String(Math.ceil(v + 10)); r.value = String(v); r.dataset.key = len[0];
  r.setAttribute('aria-valuetext', `${fmt(v, 8)} inches`);
  $('#d3-length-v').textContent = `${fmt(v, 8)}"`;
}
function bindDesign3D() {
  $('#d3-open').onclick = open3D;
  $('#d3-style').onclick = () => $('#btn-style').click();
  $('#d3-swatches').addEventListener('click', (e) => {
    const b = e.target.closest('.swatch');
    if (!b) return;
    saveLook({ fabric: b.dataset.v });
    $$('#d3-swatches .swatch').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  });
  let t = 0;
  $('#d3-length').addEventListener('input', (e) => {
    const r = e.target, v = Number(r.value);
    state.m[r.dataset.key] = v;
    $('#d3-length-v').textContent = `${fmt(v, 8)}"`; r.setAttribute('aria-valuetext', `${fmt(v, 8)} inches`);
    clearTimeout(t); t = setTimeout(() => { buildFields(); update(); }, 150); // redrafted when the slider rests
  });
}
// The spec sheet: points of measure, pieces, fabric, materials, the sizes graded from this block.
const rules = () => cleanRules(data.prefs.gradeRules ?? DEFAULT_RULES);
let specBase = null; // the base size chosen here (else the profile's own)
function renderSpec() {
  const c = state.result, p = current();
  $('#spec-who').textContent = p.name;
  const base = specBase ?? baseSize(state.saleSize, p.name);
  if ($('#spec-base').options.length !== SIZES.length) $('#spec-base').replaceChildren(...SIZES.map((n) => { const o = elem('option', [txt(`Size ${n}`)]); o.value = String(n); return o; }));
  $('#spec-base').value = String(base);
  if (document.activeElement !== $('#spec-materials')) $('#spec-materials').value = p.spec?.materials ?? '';
  $('#spec-pdf').disabled = $('#spec-draft').disabled = !c; // nothing to put on a sheet until the measurements draft
  if (!c) { for (const id of ['#spec-pom', '#spec-pieces', '#spec-grade']) $(id).replaceChildren(); $('#spec-flat').replaceChildren(); $('#spec-fabric').textContent = $('#error').textContent; return; }
  const inch = (v) => `${fmt(v, 8)}"`, row = (cells, cls = []) => elem('tr', cells.map((x, i) => elem(i ? 'td' : 'th', [txt(x)], cls[i] ?? '')));
  const fields = [...fieldsFor(state.garment, !!styleById(state.style)?.bodice), ...styleFields(state.style).map(([k, label]) => [k, label])];
  $('#spec-pom').replaceChildren(elem('thead', [row(['Point of measure', 'Body'])]), elem('tbody', fields.map(([k, label]) => row([label, inch(state.m[k])]))));
  const list = cuttingList(c);
  $('#spec-pieces').replaceChildren(elem('thead', [row(['Piece', 'Cut', 'Fold', 'Size'])]), elem('tbody', list.map((q) => row([q.name, String(q.qty), q.fold ? 'On the fold' : '–', `${inch(q.w)} × ${inch(q.h)}`]))));
  $('#spec-fabric').textContent = `Seam allowance ${state.seam ? inch(state.seam) : 'none (add your own)'}. Fabric, folded: ${[45, 54, 60].map((w) => `${eighths(yardage(layOut(list, w).length).yards)} yd of ${w}"`).join(', ')} (plus 10%).`;
  const S = 6, all = buildOps(c, { labels: false, guides: false, all: true }), bounds = contentBounds(all, 0.2, 0.3, screenEm);
  $('#spec-flat').innerHTML = toSVG(all, bounds, { pxPerIn: S, textIn: 0.2, strokeScale: 0.6, grid: false });
  $('#spec-flat svg').setAttribute('role', 'img'); $('#spec-flat svg').setAttribute('aria-label', `The pattern pieces of ${styleById(state.style)?.name ?? `the ${state.garment} block`}`);
  const sizes = grade(state.m, base, rules()), keys = fieldsFor(state.garment, !!styleById(state.style)?.bodice);
  $('#spec-grade').replaceChildren(elem('thead', [row(['Size', ...sizes.map((x) => String(x.size))], ['', ...sizes.map((x) => (x.size === base ? 'base' : ''))])]),
    elem('tbody', keys.map(([k, label]) => row([label, ...sizes.map((x) => fmt(x.m[k], 8))], ['', ...sizes.map((x) => (x.size === base ? 'base' : ''))]))));
  $('#spec-size').replaceChildren(...sizes.filter((x) => x.size !== base).map((x) => { const o = elem('option', [txt(`Size ${x.size}`)]); o.value = String(x.size); return o; }));
  const rl = rules();
  if ($$('#spec-rules input').map((x) => x.dataset.k).join() !== keys.map(([k]) => k).join()) $('#spec-rules').replaceChildren(...keys.map(([k, label]) => { // the same fields stay: the next one may be under the finger that left the last
    const inp = elem('input', []); inp.type = 'text'; inp.inputMode = 'decimal'; inp.dataset.k = k; inp.setAttribute('aria-label', `${label}: inches per size step`);
    return elem('label', [elem('span', [txt(label)], 'cell-label'), inp], 'cell');
  }));
  for (const x of $$('#spec-rules input')) x.value = fmt(rl[x.dataset.k], 8);
}
/** The spec sheet as a PDF: its tables as text pages, then the pattern on one page. */
function specPdf() {
  const c = state.result, p = current(), base = specBase ?? baseSize(state.saleSize, p.name), list = cuttingList(c);
  const name = styleById(state.style)?.name ?? (state.garment === 'skirt' ? 'Skirt block' : 'Bodice block');
  const it = (text, size = 10, extra = {}) => ({ text, size, ...extra });
  const items = [it(`Spec sheet: ${name}`, 15, { bold: true }), it(`${p.name} · base size ${base} · ${stamp()} · inches`, 9, { color: '#666666' }),
    it('Points of measure', 12, { bold: true, gap: 10 }), ...[...fieldsFor(state.garment, !!styleById(state.style)?.bodice), ...styleFields(state.style)].map(([k, label]) => it(`${label}: ${fmt(state.m[k], 8)}`, 10, { indent: 10 })),
    it('Pieces', 12, { bold: true, gap: 10 }), ...list.map((q) => it(`${q.name}: cut ${q.qty}${q.fold ? ', on the fold' : ''}, ${fmt(q.w, 8)} x ${fmt(q.h, 8)}`, 10, { indent: 10 })),
    it(`Seam allowance: ${state.seam ? `${fmt(state.seam, 8)}"` : 'none'}. Fabric (folded, plus 10%): ${[45, 54, 60].map((w) => `${eighths(yardage(layOut(list, w).length).yards)} yd of ${w}"`).join(', ')}.`, 10, { gap: 6 }),
    it('Materials and notions', 12, { bold: true, gap: 10 }), it(p.spec?.materials?.trim() || '-', 10, { indent: 10 }),
    it(`Grading (base size ${base}; rules per size step: ${fieldsFor(state.garment, !!styleById(state.style)?.bodice).map(([k, label]) => `${label} ${fmt(rules()[k], 8)}`).join(', ')})`, 12, { bold: true, gap: 10 })];
  const sizes = grade(state.m, base, rules());
  items.push(it(`Size: ${sizes.map((x) => x.size).join(' / ')}`, 10, { indent: 10, bold: true }));
  for (const [k, label] of fieldsFor(state.garment, !!styleById(state.style)?.bodice)) items.push(it(`${label}: ${sizes.map((x) => fmt(x.m[k], 8)).join(' / ')}`, 10, { indent: 10 }));
  return assemble([...textPages(items, state.paper), fitPage(patternOps(), title(), state.paper, summaryLines())]);
}
function bindSpec() {
  $('#spec-measure').onclick = () => showView('view-measure');
  $('#spec-base').onchange = (e) => { specBase = Number(e.target.value); renderSpec(); };
  $('#spec-materials').addEventListener('input', (e) => { current().spec = { materials: e.target.value.slice(0, 2000) }; save(); });
  $('#spec-rules').addEventListener('change', (e) => {
    const k = e.target.dataset.k, v = parseInches(e.target.value);
    data.prefs.gradeRules = cleanRules({ ...rules(), [k]: Number.isFinite(v) ? v : -1 }); // a value it cannot read: back to the default
    save(); renderSpec();
  });
  $('#spec-rules-reset').onclick = () => { delete data.prefs.gradeRules; save(); renderSpec(); toast('The common misses\' grade'); };
  $('#spec-draft').onclick = () => {
    const size = Number($('#spec-size').value), g = grade(state.m, specBase ?? baseSize(state.saleSize, current().name), rules()).find((x) => x.size === size);
    if (!g) return;
    const from = current(), p = addProfile(`${from.name} · size ${size}`, g.m, { den: state.den, removeSecondDart: state.removeSecondDart, curves: state.curves, garment: state.garment });
    p.style = from.style; p.saleSize = String(size); applyProfile(); buildFields(); update();
    toast(`Added “${p.name}”: drafted from the size ${size} measurements`);
  };
  $('#spec-pdf').onclick = () => deliver(pdfBlob(specPdf()), `spec-${state.style || state.garment}-${slug()}-${stamp()}.pdf`);
}

// ---------- the walkthrough (1.41.0): a guided tour of each layout, and the same steps as instructions ----------
const TOURED = 'bodice.toured.v1'; // which layouts' tours this device has offered (finished or not)
let touring = null;
/** js/tour.js, loaded on first use (kept for offline with the app's other on-demand files). */
const tourModule = () => import('./tour.js');
async function takeTour() {
  if (touring) return;
  closeSheet('#sheet-about'); closeSheet('#sheet-help');
  hideToast(); // the offer, or any other message, would sit over the card
  let T;
  try { T = await tourModule(); await T.ready; } catch { toast('Connect to the internet once to take the tour.'); return; }
  const layout = state.layout;
  if (layout === 'studio') { await studioTabs(); await studioUi?.lists(); }
  // the Studio's goes by what the person's role opens
  touring = T.startTour(layout === 'studio' && document.body.classList.contains('st-books') ? 'books' : layout, { showView, onEnd: (finished) => {
    touring = null;
    writeJSON(TOURED, { ...(readJSON(TOURED) ?? {}), [layout]: true });
    if (finished) toast('That is the tour. About › Take the tour shows it again.');
  } });
}
async function openHelp() {
  try { const T = await tourModule(); await T.ready; T.renderHelp($('#help-body')); } catch { toast('Connect to the internet once to see how to use it.'); return; }
  closeSheet('#sheet-about'); openSheet('#sheet-help');
}
/** The first time a layout is open: a short tour of it, offered once on this device. Whether it was offered now. */
function offerTour() {
  if (readJSON(TOURED)?.[state.layout]) return false;
  writeJSON(TOURED, { ...(readJSON(TOURED) ?? {}), [state.layout]: true }); // offered once: About › Take the tour any time
  toast('New here? A short tour shows how it works.', 'Take the tour', takeTour, 8000);
  return true;
}

// ---------- profiles ----------
let syncDen, syncPattern; // segmented-control sync functions, set in init()
const summaryOf = (m, garment) => (garment === 'skirt'
  ? `Skirt · Waist ${fmt(m.waist, 16)} · Hip ${fmt(m.hip, 16)} · Length ${fmt(m.skirtLength, 16)}`
  : `Bust ${fmt(m.bust, 16)} · Waist ${fmt(m.waist, 16)} · Hip ${fmt(m.hip, 16)}`);

function renderProfileHeader() {
  const p = current();
  const inp = $('#profile-name');
  if (document.activeElement !== inp) inp.value = p.name;
  $('#profile-count').textContent = String(here().length);
}

function renderProfileSheet() {
  const p = current();
  $('#profile-list').innerHTML = here().map((q) => `
    <button class="cell cell-button profile-row" data-id="${esc(q.id)}" aria-current="${q.id === p.id}">
      <span class="profile-text"><span class="profile-name">${esc(q.name)}</span><span class="profile-sum">${esc(summaryOf(q.m, q.garment))}</span></span>
      <span class="check" aria-hidden="true">${q.id === p.id ? '✓' : ''}</span>
    </button>`).join('');
  $('#btn-dup').textContent = `Duplicate “${p.name}”`;
  $('#btn-del').textContent = `Delete “${p.name}”`;
  $('#btn-del').disabled = here().length < 2;
}

/** Make `id` the current profile and redraw everything from it. */
function switchProfile(id) {
  if (current()) save(); // the current profile may just have been deleted
  data.current = id;
  showProfile();
}
/** Redraw everything from the current profile. */
function showProfile() {
  applyProfile();
  buildFields(); buildMore();
  syncDen();
  syncPattern();
  buildCurves();
  update();
  renderProfileHeader();
  if ($('#sheet-profiles').open) renderProfileSheet();
}

function addProfile(name, m, opts) {
  const p = { ...makeProfile(uniqueName(name, here()), m, opts), ...(roomNow() ? { org: roomNow() } : {}) };
  data.profiles.push(p);
  switchProfile(p.id);
  return p;
}

function bindProfiles() {
  const inp = $('#profile-name');
  inp.addEventListener('input', () => { current().name = cleanName(inp.value, current().name); save(); $('#profile-count').textContent = String(here().length); });
  inp.addEventListener('blur', () => { inp.value = current().name; });
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } });
  $('#btn-profiles').onclick = () => { renderProfileSheet(); openSheet('#sheet-profiles'); };
  $('#profile-list').addEventListener('click', (e) => {
    const row = e.target.closest('.profile-row');
    if (!row) return;
    if (row.dataset.id !== data.current) switchProfile(row.dataset.id);
    closeSheet('#sheet-profiles');
  });
  $('#btn-new').onclick = () => { const p = addProfile('New profile', DEFAULTS); closeSheet('#sheet-profiles'); toast(`Added “${p.name}” with the Size 8 values`); $('#profile-name').focus(); };
  $('#btn-dup').onclick = () => {
    const c = current();
    const p = addProfile(`${c.name} copy`, state.m, { den: state.den, removeSecondDart: state.removeSecondDart, curves: state.curves, garment: state.garment });
    if (c.taken) p.taken = [...c.taken];
    if (c.cleared) p.cleared = true;
    if (c.body) p.body = { ...c.body };
    save(); showProfile();
    closeSheet('#sheet-profiles'); toast(`Added “${p.name}”`);
  };
  $('#btn-del').onclick = () => {
    if (here().length < 2) return;
    save();
    const at = here().indexOf(current()), i = data.profiles.indexOf(current());
    const [gone] = data.profiles.splice(i, 1);
    let undone = false; // the face from a photo goes with the profile once Undo is no longer offered
    setTimeout(() => { if (!undone) import('./facestore.js').then((f) => f.deleteFace(gone.id)).catch(() => {}); }, 5500);
    switchProfile(here()[Math.min(at, here().length - 1)].id);
    closeSheet('#sheet-profiles');
    toast(`Deleted “${gone.name}”`, 'Undo', () => {
      undone = true;
      data.profiles.splice(Math.min(i, data.profiles.length), 0, gone);
      switchProfile(gone.id);
    });
  };
  $('#btn-share-m').onclick = () => shareProfile();
}

// ---------- share link ----------
const framed = (() => { try { return window.self !== window.top; } catch { return true; } })();
function shareURL() {
  const base = framed || claudeDl ? BRAND.url : location.origin + location.pathname;
  const p = { ...current(), m: state.m, den: state.den, removeSecondDart: state.removeSecondDart, curves: state.curves, garment: state.garment };
  return `${base}?${encodeShare(p)}`;
}
async function shareProfile() {
  const url = shareURL();
  const name = current().name;
  if (navigator.share && !framed) {
    try { await navigator.share({ title: `${BRAND.name}: ${name}`, text: `${state.garment === 'skirt' ? 'Skirt' : 'Bodice'} measurements for ${name}`, url }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  if (await copyText(url)) { toast('Link copied. Anyone who opens it can add these measurements.'); return; }
  $('#link-out').value = url;
  openSheet('#sheet-link');
  $('#link-out').select();
}

/** A ?share=1 link: preview it, add it only when asked. */
function openSharedLink() {
  const d = decodeShare(location.search);
  if (!d) return;
  try { history.replaceState(history.state, '', location.pathname + location.hash); } catch { /* sandboxed */ }
  if (!d.ok) { toast(d.error, null, null, 8000); return; }
  const { profile: sp } = d;
  $('#share-name').textContent = sp.name;
  $('#share-values').innerHTML = `<div class="cell"><span class="cell-label">Garment</span><span class="v">${sp.garment === 'skirt' ? 'Skirt' : 'Bodice'}</span></div>`
    + fieldsFor(sp.garment).map(([k, label]) =>
    `<div class="cell"><span class="cell-label">${esc(label)}</span><span class="v">${esc(fmt(sp.m[k], 16))}"</span></div>`).join('')
    + `<div class="cell"><span class="cell-label">Round to</span><span class="v">1/${sp.den}"</span></div>`
    + `<div class="cell"><span class="cell-label">Front darts</span><span class="v">${sp.removeSecondDart ? 'Pattern 2 · one' : 'Pattern 1 · two'}</span></div>`;
  $('#btn-share-add').onclick = () => {
    closeSheet('#sheet-share');
    const p = addProfile(sp.name, sp.m, { den: sp.den, removeSecondDart: sp.removeSecondDart, curves: sp.curves, garment: sp.garment });
    showView('view-measure');
    toast(`Added “${p.name}”`);
  };
  openSheet('#sheet-share');
}

// ---------- class notes: photos and typed notes sealed in notes/notes.enc.json, opened with the passphrase (vault.js) ----------
const NOTES_URL = 'notes/notes.enc.json'; // the whole vault (v3), or since 1.34.0 its notes part (v4, js/vault.js)
const USERS_URL = 'notes/users.enc.json'; // v4: the ways in and the list of parts
const MARKDOWN = 'text/markdown'; // typed notes; every other item is a photo
let noteURLs = []; // blob: URLs of the photos on show
let notesRun = 0; // bumped by every unlock and every close: an unlock that ends after the sheet closed is dropped
let notesFetch = null; // the download in progress: closing the sheet aborts it
let notesKey = null, notesText = '', notesPending = false; // while unlocked: the data key and the vault as changed here; dropped on close
let notesBase = ''; // the users file as published when the notes were opened: a publish from here must start from it
let notesParts = null; // v4 while unlocked: the parts' files from the users file ({ name: { file, size } }); null for a v3 file
const partLoads = new Map(); // a part being fetched and opened: one promise per name
let recoveryCode = ''; // shown while turning the passphrase off
let enrolling = null; // { url, id } of a code-server entry waiting for its first code
// The code server (worker/) is off until one is deployed; entries that already need it still unlock. Tests turn it on.
const codeServer = () => window.__codeServer === true;
// OWASP Mobile M6 / ASVS V14: notes on show are veiled while the app is in the background (the app switcher takes a
// picture), and locked after 5 minutes there; a copied secret is wiped from the clipboard after 60 seconds.
const LOCK_HIDDEN_MS = () => window.__lockAfterMs ?? (data?.prefs.lockAfter ?? 5) * 60 * 1000; // 0: never
const CLEAR_CLIPBOARD_MS = () => window.__clipboardMs ?? 60 * 1000;
let hiddenTimer = 0, hiddenFrom = 0, clipTimer = 0;
/** Away for as long as "Lock after" says: the app locks again (everything is dropped), or the open notes close. */
function lockAgain() {
  hiddenFrom = 0;
  if (lockRec) leaveApp(); else if (notesKey) closeSheet('#sheet-notes');
}
function veilNotes() {
  const hidden = document.visibilityState === 'hidden', after = LOCK_HIDDEN_MS();
  clearTimeout(hiddenTimer);
  if (hidden) {
    hiddenFrom = Date.now();
    if (after) hiddenTimer = setTimeout(lockAgain, after);
  } else if (hiddenFrom && after && Date.now() - hiddenFrom >= after) { // a phone stops timers in the background: checked on return too
    lockAgain();
    if (lockRec) return; // still veiled until the lock screen is up
  }
  document.body.classList.toggle('app-veiled', !!lockRec && hidden);
  $('#sheet-notes').classList.toggle('veiled', hidden);
}
/** ASVS V3 (clickjacking): the notes never unlock inside a frame of another site; the Claude artifact host is allowed. */
const HOSTS = /(^|\.)(claude\.ai|claudeusercontent\.com)$/;
function framedElsewhere() {
  if (window.top === window.self || !location.ancestorOrigins) return false; // no frame, or a browser that cannot say
  return [...location.ancestorOrigins].some((o) => { try { return !HOSTS.test(new URL(o).hostname); } catch { return true; } });
}
/** Copy a secret, then overwrite the clipboard a minute later. */
async function copySecret(text) {
  const ok = await copyText(text);
  clearTimeout(clipTimer);
  if (ok) clipTimer = setTimeout(() => navigator.clipboard?.writeText(' ').catch(() => {}), CLEAR_CLIPBOARD_MS());
  return ok;
}
let totpSecret = ''; // the in-app code being set up
let tagRead = null; // { id, secret } of an NFC tag just read, kept only while the notes sheet is open

/** Draw `text` as a QR code on `canvas`; the link opens the authenticator app on this device; the key is for typing in. */
async function showCode(prefix, uri, secret) {
  $(`#${prefix}-link`).href = uri;
  $(`#${prefix}-key`).textContent = secret.replace(/(.{4})/g, '$1 ').trim();
  await drawQR($(`#${prefix}-qr`), [[uri]]);
}
/** A QR code of `parts` ([text, mode] pairs) on `canvas`, its squares as large as fit (vendor/qrcode, loaded the first time one is shown). */
async function drawQR(canvas, parts, level = 'M') {
  const { default: qrcode } = await import('../vendor/qrcode/qrcode.js');
  const qr = qrcode(0, level);
  for (const [text, mode] of parts) qr.addData(text, mode);
  qr.make();
  const n = qr.getModuleCount(), cell = 8, at = 4 * cell; // the border a reader needs is 4 squares; the style sheet sets the size shown
  canvas.width = canvas.height = (n + 8) * cell;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) g.fillRect(at + c * cell, at + r * cell, cell, cell);
}

let notesPart = 'notes'; // which part of the open notes is on screen: 'notes', or 'devices' (Approved devices)
function showNotesPart(part = notesPart) {
  notesPart = part;
  const devices = !!notesKey && part === 'devices';
  $('#seg-notes').hidden = !notesKey; $('#faceid-manage').hidden = !devices; $('#notes-read').hidden = devices;
  $('#sheet-notes').classList.toggle('at-devices', devices);
  for (const b of $$('#seg-notes button')) { b.classList.toggle('on', b.dataset.v === part); b.setAttribute('aria-pressed', String(b.dataset.v === part)); }
}
/** Open the class notes at one of their parts; they unlock by themselves when the app was unlocked with a way in that opens them. */
function openNotesSheet(part = 'notes') {
  closeSheet('#sheet-about'); notesPart = part; openSheet('#sheet-notes'); syncFaceId();
  if (preNotes || sessionKey()) unlockNotes('pre'); // unlocked at startup or earlier this session: the notes open without asking again
}
function notesBusy(on) {
  const b = $('#notes-unlock');
  b.classList.toggle('busy', on);
  if (on) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
  $('#notes-pass').readOnly = on; // read-only, not disabled: the field keeps focus
}
/** Back to locked: typed notes and photos removed, the photos' URLs revoked, passphrase cleared. */
function lockNotes() {
  notesRun++; desk = null; closeEdit(); notesPart = 'notes';
  notesKey = null; notesText = ''; notesBase = ''; notesPending = false; recoveryCode = ''; notesParts = null; partLoads.clear();
  showNotesPart(); $('#vault-pending').hidden = true;
  for (const d of $$('#faceid-manage details')) d.open = false;
  $('#strict-confirm').hidden = true;
  $('#recovery-code').textContent = '';
  $('#new-pass').value = '';
  notesFetch?.abort();
  for (const u of noteURLs) URL.revokeObjectURL(u);
  noteURLs = [];
  $('#notes-list').replaceChildren();
  closeBook();
  notesBusy(false);
  $('#notes-pass').value = ''; $('#notes-pin').value = ''; $('#faceid-pin').value = ''; $('#notes-code').value = '';
  enrolling = null; totpSecret = ''; tagRead = null;
  $('#notes-search').hidden = true; $('#search-q').value = ''; $('#search-n').textContent = ''; hits = []; hitAt = -1;
  $('#notes-tag').hidden = true; $('#tag-new').hidden = true; $('#tag-url').value = '';
  for (const id of ['code-token', 'code-first', 'totp-first']) $(`#${id}`).value = '';
  $('#code-server-on').checked = false; $('#code-server').hidden = true; $('#code-enroll').hidden = true; $('#totp-setup').hidden = true; $('#totp-key').textContent = '';
  $('#notes-msg').textContent = '';
  $('#notes-lock').hidden = false;
}
/** { text } of the sealed file, or { error } to show: offline before the first load, or an HTTP error. */
async function fetchNotes() {
  notesFetch = new AbortController();
  try {
    const res = await fetch(NOTES_URL, { cache: 'no-cache', signal: notesFetch.signal });
    if (!res.ok) return { error: `Could not load the class notes (error ${res.status}).` };
    const text = await res.text();
    if (!isNotesPart(text)) return { text }; // one file (v3)
    const users = await fetch(USERS_URL, { cache: 'no-cache', signal: notesFetch.signal }); // v4: the ways in are their own file
    if (!users.ok) return { error: `Could not load the class notes (error ${users.status}).` };
    const raw = await users.text(), mine = withRebound(raw);
    return { text: mine, part: text, rebound: mine !== raw, raw }; // a restore not yet published: the file to publish has it
  } catch {
    return { error: 'Connect to the internet once to load the notes.' };
  }
}
/** Whether a notes file is the notes part of split files (v4) rather than a whole vault. */
function isNotesPart(text) {
  try { return JSON.parse(text).part === 'notes'; } catch { return false; }
}
/** A part's file (the book's voice, the comic), fetched while the notes are open; the service worker keeps it offline. */
async function fetchPart(name) {
  const f = notesParts?.[name]?.file;
  if (!f) throw new Error(`These notes have no ${name}.`);
  let res;
  try { res = await fetch(`notes/${f}`, { cache: 'no-cache' }); } catch { throw new Error('Connect to the internet once, or download it for offline in About › Downloads.'); }
  if (!res.ok) throw new Error(`Could not load the ${name} (error ${res.status}).`);
  return res.text();
}
/** The book's voice or the comic, loaded once into the open book (v4); nothing to do for a v3 file or a part already in. */
function ensurePart(name) {
  if (!book?.need.has(name)) return Promise.resolve();
  const run = notesRun, key = notesKey;
  if (!partLoads.has(name)) {
    partLoads.set(name, fetchPart(name).then((text) => openPart(text, key, name)).then((items) => {
      if (run !== notesRun || !book) return; // closed meanwhile
      for (const it of items) (it.type === COMIC_TYPE ? book.comic : book.voice).set(it.name, it.data);
      book.need.delete(name);
    }).finally(() => partLoads.delete(name)));
  }
  return partLoads.get(name);
}

// Typed notes: built from the md.js tree with createElement and text nodes only, so HTML in the text stays text.
const txt = (s) => document.createTextNode(s);
const elem = (tag, kids, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const inlineNodes = (list) => list.map((n) => (n.type === 'text' ? txt(n.text)
  : n.type === 'code' ? elem('code', [txt(n.text)])
  : elem(n.type === 'strong' ? 'strong' : 'em', inlineNodes(n.children))));
/** Blocks as elements. Headings move down by `shift` (h3 to h6: the sheet title is h2); `n` counts the tables. */
function blockNodes(blocks, shift, n) {
  return blocks.map((b) => {
    if (b.type === 'heading') return elem(`h${Math.min(6, Math.max(3, b.level + shift))}`, inlineNodes(b.children));
    if (b.type === 'paragraph') return elem('p', inlineNodes(b.children));
    if (b.type === 'quote') return elem('blockquote', blockNodes(b.blocks, shift, n));
    if (b.type === 'list') {
      const list = elem(b.ordered ? 'ol' : 'ul', b.items.map((it) => elem('li', [...inlineNodes(it.children), ...blockNodes(it.blocks, shift, n)])));
      if (b.start !== 1) list.start = b.start;
      return list;
    }
    // b.type === 'table'
    const row = (cells, tag) => elem('tr', cells.map((c) => elem(c.length ? tag : 'td', inlineNodes(c)))); // an empty corner is no header
    const table = elem('table', [...(b.head ? [elem('thead', [row(b.head, 'th')])] : []), elem('tbody', b.rows.map((r) => row(r, 'td')))]);
    const wrap = elem('div', [table], 'md-table'); // scrolls sideways, so it takes keyboard focus
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', `Table ${++n.tables}`);
    return wrap;
  });
}
/** Typed notes as an open section; its summary is the caption. The document's top heading becomes h3. */
/** The photos by topic, in order: a caption "Topic · Title" names both (older photos without a topic go under Photos). */
function photoTopics(photos) {
  const topics = new Map();
  for (const it of photos) {
    const at = it.caption.indexOf(' · '), topic = at > 0 ? it.caption.slice(0, at) : 'Photos', title = at > 0 ? it.caption.slice(at + 3) : it.caption;
    if (!topics.has(topic)) topics.set(topic, []);
    topics.get(topic).push({ it, title });
  }
  return topics;
}
/** The notes' contents: a button per section (typed notes, each photo topic) that opens it and scrolls to it. */
function notesContents(sections) {
  const items = sections.map((d, i) => {
    d.id = `notes-sec-${i}`;
    const b = elem('button', [txt(d.querySelector('summary').firstChild.textContent)], 'toc-item');
    b.type = 'button';
    b.onclick = () => { d.open = true; d.scrollIntoView({ behavior: scrollBehavior(), block: 'start' }); };
    return elem('li', [b]);
  });
  const nav = elem('nav', [elem('h3', [txt('Contents')]), elem('ol', items)], 'notes-toc');
  nav.setAttribute('aria-label', 'Contents of the notes');
  return nav;
}
function typedNotes(it, n) {
  const blocks = parseMarkdown(new TextDecoder().decode(b64ToBytes(it.data)));
  const top = Math.min(6, ...blocks.filter((b) => b.type === 'heading').map((b) => b.level));
  const chev = elem('span', [txt('›')], 'chev');
  chev.setAttribute('aria-hidden', 'true');
  const d = elem('details', [elem('summary', [txt(it.caption), chev], 'adv-summary'), elem('div', blockNodes(blocks, 3 - top, n), 'md')], 'typed');
  d.open = true;
  return d;
}
// ---------- the notes as an ebook: contents, pages, the app's drafting of each step animated, the sealed voiceover ----------
let book = null; // while unlocked: { chapters, pages, voice: Map(name -> base64), at, url }
const bookPattern = {}; // Size 8 drafts, as in the notes
const draftFor = (garment) => (bookPattern[garment] ??= garment === 'skirt' ? computeSkirt({ ...DEFAULTS }, {}) : compute({ ...DEFAULTS }, {}));
function prepareBook(texts, items) {
  const md = texts.map((it) => new TextDecoder().decode(b64ToBytes(it.data))).join('\n\n');
  const titles = (c) => Object.fromEntries(c.steps.map((s) => [s.n, s.title]));
  const chapters = bookChapters(md, { bodice: titles(draftFor('bodice')), skirt: titles(draftFor('skirt')) });
  book = { chapters, pages: bookPages(chapters), voice: new Map(items.filter((it) => it.type === VOICE_TYPE).map((it) => [it.name, it.data])), at: 0, url: null,
    comic: new Map(items.filter((it) => it.type === COMIC_TYPE).map((it) => [it.name, it.data])),
    need: new Set(Object.keys(notesParts ?? {}).filter((n) => n !== 'notes')) }; // v4: the voice and the comic load when first used
  $('#book-open-g').hidden = !book.pages.length;
  drawToc();
  addStylePages(book); // the newer families' pages, from the app's own drafting (not sealed: nothing private in them)
}
const NEW_FAMILIES = ['pants', 'bustier', 'stretch', 'kids'];
async function addStylePages(b) {
  const lib = await loadStyles().catch(() => null), list = [];
  if (!lib) return; // offline before the styles were stored: the pages come with them
  for (const s of STYLES.filter((x) => NEW_FAMILIES.includes(x.family) && !x.block)) {
    try { list.push({ ...s, familyName: FAMILIES.find(([k]) => k === s.family)[1], steps: lib.draftStyle(s.id, { ...DEFAULTS }, {}).steps }); } catch { /* a style that needs measurements it cannot have here */ }
  }
  if (book !== b || !list.length) return; // the notes closed meanwhile
  b.chapters = [...b.chapters.filter((c) => !c.generated), ...styleChapters(list)];
  b.pages = bookPages(b.chapters); drawToc();
}
function drawToc() {
  const chapters = book.chapters;
  $('#book-toc').replaceChildren(...chapters.map((ch, ci) => elem('section', [elem('h3', [txt(ch.title)]),
    elem('ol', book.pages.map((p, i) => [p, i]).filter(([p]) => p.chapter === ci).map(([p, i]) => {
      const b = elem('button', [txt(p.title)], 'toc-item');
      b.dataset.i = String(i);
      return elem('li', [b]);
    }))])));
}

/** The step's drawing, its new lines drawn in (stroke animation) and its new labels faded in; still if reduced motion is asked. */
function drawBookArt(p) {
  const c = p.step && draftFor(p.garment);
  const fig = $('#book-art');
  fig.hidden = !(c && c.steps.some((s) => s.n === p.step));
  if (fig.hidden) { $('#book-svg').replaceChildren(); return; }
  const S = 20, textIn = screenText(S);
  const all = buildOps(c, { labels: true, guides: true, all: true });
  const placement = placeLabels(all, textIn, { drop: true, measure: screenEm });
  const bounds = contentBounds(applyPlacement(all, placement), textIn, 0.3, screenEm);
  $('#book-svg').innerHTML = toSVG(applyPlacement(buildOps(c, { labels: true, guides: true, upto: p.step }), placement), bounds, { pxPerIn: S, textIn, strokeScale: 1, grid: true });
  const svg = $('#book-svg svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `${p.garment === 'skirt' ? 'Skirt' : 'Bodice'} pattern after step ${p.step}`);
  $('#book-art-cap').textContent = `Step ${p.step}, drawn by the app for Size 8. The new lines are orange.`;
  animateBookArt();
}
function animateBookArt(total = 3000) {
  const svg = $('#book-svg svg');
  if (!svg || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const hl = [...svg.querySelectorAll('[stroke="#ff9500"], [fill="#ff9500"]')];
  hl.forEach((el, i) => {
    const delay = (total * i) / hl.length, duration = Math.max(600, total / hl.length);
    if (el.getAttribute('stroke') === '#ff9500') {
      const L = el.getTotalLength();
      el.animate([{ strokeDasharray: `${L} ${L}`, strokeDashoffset: L }, { strokeDasharray: `${L} ${L}`, strokeDashoffset: 0 }], { duration, delay, fill: 'backwards', easing: 'ease-in-out' });
    } else el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: delay + duration * 0.6, fill: 'backwards' });
  });
}
function showBookPage(i, play = false) {
  book.at = Math.max(0, Math.min(i, book.pages.length - 1));
  const p = book.pages[book.at];
  $('#book-chapter').textContent = book.chapters[p.chapter].title;
  $('#book-title').textContent = p.title;
  const blocks = parseMarkdown(p.md), top = Math.min(6, ...blocks.filter((b) => b.type === 'heading').map((b) => b.level));
  $('#book-text').replaceChildren(...blockNodes(blocks, 4 - top, { tables: 0 }));
  $('#book-n').textContent = `${book.at + 1} of ${book.pages.length}`;
  $('#book-prev').disabled = book.at === 0;
  $('#book-next').disabled = book.at === book.pages.length - 1;
  $$('#book-toc .toc-item').forEach((b) => (Number(b.dataset.i) === book.at ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  stopBook();
  syncBookMode();
  drawBookArt(p);
  if (comicMode()) { showComic(p, play); return; }
  comicQ = null;
  const voice = book.voice.get(voiceName(p.id));
  $('#book-play').disabled = !voice;
  if (!voice && book.need.has('voice')) { // v4: the book's voice is its own file, loaded now
    const at = book.at, again = () => { if (book && book.at === at && !comicMode()) showBookPage(at, play); };
    ensurePart('voice').then(again, (e) => { if (book && book.at === at) toast(`The voice could not load. ${e.message}`); });
  }
  if (voice) {
    book.url = URL.createObjectURL(new Blob([b64ToBytes(voice)], { type: VOICE_TYPE }));
    $('#book-audio').src = book.url;
  }
  $('#book-page').scrollTop = 0;
  if (play && voice) playVoice();
}
// Comic mode: the page as panels (the drawing first, then Tala and the student in speech bubbles), each bubble in its
// character's sealed voice. The choice of Book or Comic lasts for the session.
const BOOK_MODE = 'book-mode';
const comicMode = () => sessionStorage.getItem(BOOK_MODE) === 'comic';
let comicQ = null; // on a comic page: { clips: [{ n, data }], i } — the bubbles with a voice, in order, and the one playing
function syncBookMode() {
  const comic = comicMode();
  $$('#book-mode button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === (comic ? 'comic' : 'book'))));
  $$('#book-mode button').forEach((b) => b.classList.toggle('on', b.getAttribute('aria-pressed') === 'true'));
  $('#book-text').hidden = comic;
  $('#book-comic').hidden = !comic;
  if (comic) $('#book-comic').prepend($('#book-art')); // the drawing is the comic's first panel
  else $('#book-text').before($('#book-art'));
}
// The comic's code (js/comic.js, js/comic-art.js) loads on first use, like the styles.
let comicLib = null, comicLoad = null;
const loadComic = () => (comicLoad ??= Promise.all([import('./comic.js'), import('./comic-art.js')])
  .then(([a, b]) => { comicLib = { ...a, ...b }; }, (e) => { comicLoad = null; throw e; }));
function showComic(p, play) {
  if (!comicLib || book.need.has('comic')) {
    comicQ = null;
    $('#comic-panels').replaceChildren();
    $('#comic-status').textContent = 'Loading the comic…';
    $('#book-play').disabled = true;
    const still = () => book && book.pages[book.at] === p && comicMode(); // the same page, still in Comic
    Promise.all([loadComic(), ensurePart('comic')]).then(() => { if (still()) showComic(p, play); },
      () => { if (still()) $('#comic-status').textContent = 'The comic could not load: connect to the internet once, or download Comic for offline (About › Downloads).'; });
    return;
  }
  const { comicDialogue, readComic, character, poseFor, NAMES } = comicLib;
  const sealed = book.comic.get(comicName(p.id));
  const { sealed: isSealed, bubbles, scene } = comicDialogue(p, sealed ? readComic(new TextDecoder().decode(b64ToBytes(sealed))) : null);
  $('#comic-panels').dataset.scene = scene ?? ''; // the chapter's backdrop: atelier, cutting table, fitting room, night, showcase
  $('#comic-panels').replaceChildren(...bubbles.map((b, i) => {
    const art = elem('span', [], 'comic-art');
    art.innerHTML = character(b.who, poseFor(b.who, i)); // our own constant SVG; the words below are text only
    const bubble = elem('p', [elem('strong', [txt(NAMES[b.who])], 'who'), txt(` ${b.text}`)], 'bubble');
    bubble.dataset.n = String(b.n);
    const panel = elem('div', [art, bubble], `panel panel-${b.who}`);
    panel.style.setProperty('--i', String(Math.min(i, 8))); // the panels come in one after another
    return panel;
  }));
  $('#comic-status').textContent = '';
  // Only sealed bubbles have voices: their `n` names the clip. Fallback bubbles must not pick up stray clips.
  comicQ = { clips: (isSealed ? bubbles : []).map((b) => ({ n: b.n, data: book.voice.get(comicVoiceName(p.id, b.n)) })).filter((c) => c.data), i: 0 };
  $('#book-play').disabled = false; // without voice items, Play says so
  $('#book-page').scrollTop = 0;
  if (play) playComic();
}
/** Play the comic page from its current bubble; with no voice items, say so. */
function playComic() {
  if (!comicQ.clips.length) { $('#comic-status').textContent = 'No voice for this page'; return; }
  playClip(comicQ.i);
}
function playClip(i) {
  stopBook();
  comicQ.i = i;
  const c = comicQ.clips[i];
  book.url = URL.createObjectURL(new Blob([b64ToBytes(c.data)], { type: VOICE_TYPE }));
  $('#book-audio').src = book.url;
  const bubble = $(`#comic-panels .bubble[data-n="${c.n}"]`);
  bubble.classList.add('speaking');
  bubble.closest('.panel').scrollIntoView({ block: 'nearest' }); // the one speaking stays in view
  $('#comic-status').textContent = `Bubble ${i + 1} of ${comicQ.clips.length}`;
  playVoice();
}
/** Play the page's voice; a refusal (no sound allowed yet, a broken file) leaves the button on Play and says so. */
function playVoice() {
  const a = $('#book-audio');
  a.play().catch((e) => voiceFailed(voiceUnsupported(e?.name, a.error?.code)));
}
/** A voice that did not play: a format this device cannot play says so (an older iPhone); anything else, tap Play again. */
function voiceFailed(no) {
  if (!no) { $('#book-play').textContent = 'Play'; toast('The voice could not play. Tap Play again.'); return; }
  stopBook();
  if (comicQ) $('#comic-status').textContent = no;
  toast(no);
}
/** Voice stopped and its blob URL let go. */
function stopBook() {
  const a = $('#book-audio');
  a.pause(); a.removeAttribute('src');
  if (book?.url) { URL.revokeObjectURL(book.url); book.url = null; }
  $('#book-play').textContent = 'Play';
  $$('#comic-panels .speaking').forEach((b) => b.classList.remove('speaking'));
}
function closeBook() {
  closeSheet('#sheet-book');
  stopBook();
  book = null;
  $('#book-open-g').hidden = true;
  $('#book-toc').replaceChildren(); $('#book-text').replaceChildren(); $('#book-svg').replaceChildren(); $('#comic-panels').replaceChildren();
  comicQ = null;
}
function bindBook() {
  const a = $('#book-audio');
  $('#book-open').onclick = () => { openSheet('#sheet-book'); showBookPage(book.at); $('#book-page').focus(); };
  $('#book-prev').onclick = () => showBookPage(book.at - 1, !a.paused);
  $('#book-next').onclick = () => showBookPage(book.at + 1, !a.paused);
  $('#book-toc-btn').onclick = () => {
    const open = $('#book-toc').hidden;
    $('#book-toc').hidden = !open;
    $('#book-toc-btn').setAttribute('aria-expanded', String(open));
  };
  $('#book-toc').addEventListener('click', (e) => {
    const b = e.target.closest('.toc-item');
    if (!b) return;
    $('#book-toc').hidden = true; $('#book-toc-btn').setAttribute('aria-expanded', 'false');
    showBookPage(Number(b.dataset.i));
  });
  $('#book-mode').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    sessionStorage.setItem(BOOK_MODE, b.dataset.v);
    if (b.dataset.v === 'comic') loadComic().catch(() => {}); // showComic says so if it failed
    showBookPage(book.at);
  });
  $('#book-play').onclick = () => {
    if (!a.paused) { a.pause(); return; }
    if (comicQ && !a.getAttribute('src')) playComic(); else playVoice();
    animateBookArt();
  };
  a.onplay = () => { $('#book-play').textContent = 'Pause'; };
  a.onerror = () => { if (a.getAttribute('src') && voiceUnsupported('', a.error?.code)) voiceFailed(VOICE_UNSUPPORTED); }; // the file itself would not decode
  a.onpause = () => { $('#book-play').textContent = 'Play'; };
  a.onended = () => {
    if (comicQ && comicQ.i < comicQ.clips.length - 1) { playClip(comicQ.i + 1); return; }
    if (comicQ) { stopBook(); comicQ.i = 0; $('#comic-status').textContent = ''; }
    if ($('#book-auto').checked && book.at < book.pages.length - 1) showBookPage(book.at + 1, true);
  };
  document.addEventListener('keydown', (e) => { // while the book is open, wherever the focus is (a disabled button drops it)
    if (!$('#sheet-book').open || e.target.closest?.('input, .toc-item')) return;
    if (e.key === 'ArrowRight' && !$('#book-next').disabled) showBookPage(book.at + 1);
    if (e.key === 'ArrowLeft' && !$('#book-prev').disabled) showBookPage(book.at - 1);
  });
}
/** Face ID's errors in words: a cancelled or failed check, or the device's own reason. */
// Never silent: a WebCrypto failure (OperationError) has no message of its own.
/** For a failed face check: says in words why `what` did not open. */
const saidOf = (what) => (e) => { throw new Error(faceError(e, what), { cause: e }); };
const faceError = (e, what = 'the notes') => (e.name === 'NotAllowedError' ? `Face ID did not unlock ${what} (cancelled or not recognised).` : e.message || `That did not unlock ${what}: check and try again.`);
/** Unlock with the passphrase (how = false), Face ID or a security key (true) or the NFC tag just read ('tag'). */
async function unlockNotes(how = false) {
  const face = how === true, tag = how === 'tag', pre = how === 'pre'; // pre: the app lock's Face ID or passphrase
  if ($('#notes-unlock').classList.contains('busy')) return;
  const pass = $('#notes-pass');
  const phrase = pass.value;
  const stop = framedElsewhere() ? 'For safety, the notes do not open inside another site. Open the app itself.'
    : !globalThis.crypto?.subtle ? 'Open the app over HTTPS to unlock the notes.' // Web Crypto needs a secure page
    : !face && !tag && !pre && !phrase ? 'Enter the passphrase.' : ''; // nothing to try: no download
  if (stop) { $('#notes-msg').textContent = stop; pass.focus(); return; }
  const run = ++notesRun;
  notesBusy(true);
  $('#notes-msg').textContent = 'Unlocking…'; // the key takes about a second on a phone
  const got = await fetchNotes();
  let opened = null, error = got.error, applied = null;
  const code = $('#notes-code').value.trim();
  if (got.text != null) {
    try {
      const share = code ? (srv) => codeShare(srv.url, srv.id, code, notesFetch?.signal) : null;
      const by = pre ? await preNotesKey(got.text) : tag ? await unlockWithTag(tagRecipients(got.text), tagRead, $('#notes-pin').value)
        : face ? await unlockWithFaceId(got.text, $('#notes-pin').value, share) : { passphrase: phrase };
      opened = await openVault(got.text, by);
      applied = by.convert ? by : null; // options chosen at registration, applied with this face check
      opened.via = by.id ?? opened.via; // the device, key or tag, or 'passphrase' / 'recovery'
    } catch (e) {
      const stale = pre && sessionKey(); if (stale) sessionNotes = null; // the vault was sealed again: the kept key is no use
      error = stale ? 'Unlock the notes as usual: they were changed.' : tag || pre ? e.message : face ? faceError(e) : NOTES_ERROR;
    }
  }
  let askCode = false;
  // The in-app code: needed for a way in that asks for it; optional for the others, but a typed code is always checked.
  if (opened && vaultHasTotp(got.text) && (code || needsCode(got.text, opened.via)) && !(pre && lockCodeChecked)) { // checked on the lock screen this session (1.44.0)
    const ok = code && await checkCode(await vaultTotp(got.text, opened.key), code);
    if (!ok) {
      const again = tag ? 'Unlock with the NFC tag' : face ? 'Unlock with Face ID or key' : 'Unlock';
      error = code ? 'Wrong authenticator code.' : `Type the current code from Microsoft Authenticator, then tap ${again} again.`;
      opened = null; askCode = true;
    }
  }
  if (opened?.parts) { // v4: the users file opened with the way in; the typed notes and photos are the notes part
    try { opened.items = await openPart(got.part, opened.key, 'notes'); } catch { error = 'The class notes files do not match: reload the page and try again.'; opened = null; }
  }
  if (run !== notesRun) return; // closed meanwhile
  notesBusy(false);
  if (!opened) {
    $('#notes-msg').textContent = error;
    const f = askCode ? $('#notes-code') : /PIN/.test(error) && !$('#notes-pin').hidden ? $('#notes-pin') : pass; // the field the error is about
    f.focus(); f.select();
    return;
  }
  notesKey = opened.key; notesText = got.text; notesBase = got.raw ?? got.text; notesParts = opened.parts ?? null;
  if (got.rebound) notesPending = true; // this device was restored (Face ID + PIN): the users file to publish has it
  sessionNotes = lockRec && !isOpenUser(lockRec) ? { user: lockRec.id, key: new Uint8Array(opened.key), via: opened.via } : null; // only behind the app lock
  const items = opened.items;
  pass.value = ''; $('#notes-pin').value = ''; $('#notes-code').value = '';
  const list = $('#notes-list');
  const texts = items.filter((it) => it.type === MARKDOWN), photos = items.filter((it) => it.type.startsWith('image/')); // audio: the book's voice
  const counter = { tables: 0 };
  const sections = texts.map((it) => typedNotes(it, counter)); // typed notes first, then the photos by topic
  for (const [topic, its] of photoTopics(photos)) {
    const figs = its.map(({ it, title }) => {
      const url = URL.createObjectURL(new Blob([b64ToBytes(it.data)], { type: it.type }));
      noteURLs.push(url);
      const img = document.createElement('img');
      img.alt = it.caption; img.decoding = 'async'; img.loading = 'lazy'; img.src = url;
      return elem('figure', [img, elem('figcaption', [txt(title)])], 'note');
    });
    const chev = elem('span', [txt('›')], 'chev');
    chev.setAttribute('aria-hidden', 'true');
    sections.push(elem('details', [elem('summary', [txt(`${topic} (${figs.length} ${figs.length === 1 ? 'photo' : 'photos'})`), chev], 'adv-summary'), elem('div', figs, 'note-photos')], 'typed photos'));
  }
  list.append(notesContents(sections), ...sections);
  $('#notes-lock').hidden = true;
  const shown = [...(texts.length ? ['typed notes'] : []), ...(photos.length ? [`${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}`] : [])];
  $('#notes-msg').textContent = `Unlocked: ${shown.join(' and ')}.`;
  $('#notes-search').hidden = !texts.length;
  prepareBook(texts, items);
  if (notesPart === 'notes') list.focus({ preventScroll: true });
  await syncFaceId();
  $('#own-more').open = !$('#faceid-list .this-dev'); // not approved yet: that is what one comes for
  if (notesPart === 'devices' && $('#reg-paste').value) await readPasted(); // an approve link opened it: now its name can be read too
  if (applied) {
    const pin = applied.convert.pin ? ` with its PIN${applied.convert.alt ? ' (optional)' : ''}` : '';
    const app = applied.scope === 'app' ? ' To open the whole app with Face ID, choose Face ID opens › Whole app once it is published.' : '';
    await changeNotes(() => ({ convert: applied.convert }), `Applied the options chosen at registration: ${applied.name} opens on this device only${pin}. ${pendingNote}${app}`);
    if (!passkeyRecipients(notesText).find((r) => r.id === applied.id)?.epk) markQueued(applied.cred ?? applied.id); // queued once: later unlocks do not queue it again
  }
}
/** Whether this device holds the sealed request key for a registered entry (it was registered here). */
const regHere = (id) => !!readJSON(REG_KEY)?.[id];
const onlyThere = (d) => `This can only be done on ${d.name}'s device.`;
/** Face ID unlock on devices that have it; while unlocked, the approved devices, the passphrase switch and the pending download. */
const rowActions = new Map(); // a device row's actions, shown in its Edit panel
async function syncFaceId() {
  rowActions.clear();
  showNotesPart();
  const ok = await faceIdAvailable(), keys = !!globalThis.PublicKeyCredential; // security keys need no built-in check
  const totp = vaultHasTotp(notesText);
  $('#notes-faceid-group').hidden = !keys;
  $('#notes-scan').hidden = !webNfc();
  $('#notes-tag-group').hidden = $('#notes-scan').hidden && $('#notes-tag').hidden;
  const rs = vaultRecipients(notesText), v3 = rs.length > 0;
  // The places of one device (Safari and the Home Screen app, joined) are listed together, under the device's name.
  const order = (x) => x.group ?? x.id, devices = rs.filter((x) => x.type === 'passkey' || x.type === 'tag')
    .map((x, i) => [x, i]).sort(([a, i], [b, j]) => (order(a) === order(b) ? i - j : rs.findIndex((y) => y.id === order(a)) - rs.findIndex((y) => y.id === order(b)))).map(([x]) => x);
  const joined = (d) => !!d.group || rs.some((y) => y.group === d.id); // a device with more than one place shows which this is
  const label = (d) => { const head = d.group ? (rs.find((y) => y.id === d.group)?.name ?? d.name) : d.name; return joined(d) && d.place ? `${head} · ${d.place}` : head; };
  const here = (await deviceKey().catch(() => null))?.id; // this device's id: its own approval is marked
  const face = (d) => (d.place === NATIVE_PLACE ? 'Face ID (the iOS app, on its iPhone)' : d.epk ? 'Face ID (registered by request)' : !d.dev ? 'Face ID (synced: any device on the Apple ID)' : 'Face ID');
  const mine = (d) => (d.epk ? regHere(credOf(d)) && (!d.dev || d.dev === here) : !!d.dev && d.dev === here); // a request entry: its sealed key is here
  const rows = devices.map((d) => {
    const remove = elem('button', [txt(`Remove ${label(d)}`)], 'cell cell-button danger faceid-remove');
    remove.dataset.id = d.id;
    const tags = [d.type === 'tag' ? 'NFC tag' : d.kind === 'key' ? 'Security key' : face(d), ...(d.pin ? [d.pinOptional ? 'PIN (optional)' : 'PIN'] : []),
      ...(d.server ? ['code server'] : []), ...(totp ? [d.code !== false ? 'code' : 'code (optional)'] : [])].join(' + ');
    // A PIN entry's PIN can be made optional (a face check, or the tag just read) or required again.
    const canOpt = d.pin && !d.pinOptional && !d.server && (d.type === 'passkey' || tagRead?.id === d.id);
    const pinBtn = d.pin && (d.pinOptional || canOpt) ? elem('button', [txt(d.pinOptional ? 'Ask for its PIN every time' : 'Let it open without its PIN too')], 'cell cell-button pin-toggle') : null;
    if (pinBtn) { pinBtn.dataset.id = d.id; pinBtn.dataset.on = d.pinOptional ? '1' : ''; }
    const who = [d.owner, d.registered && `since ${shortDay(d.registered)}`].filter(Boolean).join(', '); // registered devices: owner and date
    // the row: its name and one summary; the actions are in Edit (tap the row)
    const codeRow = totp ? elem('label', [elem('span', [txt('Also needs the authenticator code')], 'cell-label'), codeSwitch(d.id, d.name, d.code !== false)], 'cell') : null;
    rowActions.set(d.id, { title: label(d), wayIn: [codeRow, pinBtn].filter(Boolean), remove });
    const row = elem('div', [elem('span', [elem('span', [txt(label(d))], 'cell-label'), ...(mine(d) ? [elem('span', [txt('This device')], 'badge this-dev')] : [])], 'faceid-head'),
      elem('span', [...(who ? [elem('span', [txt(who)], 'reg-who')] : []), elem('span', [txt(tags)], 'way-in')], 'faceid-sub'), elem('span', [txt('›')], 'chev')], 'cell faceid-row faceid-edit');
    row.dataset.id = d.id; row.tabIndex = 0; row.setAttribute('role', 'button'); // named by its own text (the device's name and summary)
    return row;
  });
  const typed = rs.find((x) => x.type === 'passphrase') ?? rs.find((x) => x.type === 'recovery');
  $('#totp-typed').hidden = !(totp && typed);
  if (totp && typed) { // the passphrase (or recovery code) can ask for the code too
    const name = typed.type === 'passphrase' ? 'The passphrase' : 'The recovery code';
    $('#totp-typed').replaceChildren(elem('span', [txt(`${name} needs it too`)], 'cell-label'), codeSwitch(typed.type, name, typed.code !== false));
  }
  const on = document.activeElement?.closest('#faceid-list .faceid-row')?.dataset.id;
  $('#faceid-list').replaceChildren(...(rows.length ? rows : [elem('div', [txt(v3 ? 'None yet' : 'Needs the notes sealed again (version 3)')], 'cell muted')]));
  if (on) rows.find((r) => r.dataset.id === on)?.focus({ preventScroll: true });
  $('#faceid-add').disabled = !ok || !v3;
  $('#faceid-key').disabled = !keys || !v3;
  $('#tag-add').disabled = !v3;
  fillJoin('#faceid-group', notesText);
  $('#code-server-cell').hidden = !codeServer(); $('#code-server-note').hidden = !codeServer();
  const hasPass = rs.some((x) => x.type === 'passphrase');
  $('#pass-state').textContent = !v3 ? '' : hasPass ? 'On' : 'Off'; $('#code-state').textContent = totp ? 'On' : 'Off';
  $('#strict-start').hidden = !v3 || !hasPass || !$('#strict-confirm').hidden;
  $('#strict-on').hidden = !v3 || hasPass;
  $('#pass-change').hidden = !v3 || !hasPass;
  $('#recovery-new').hidden = !v3 || hasPass || !$('#strict-confirm').hidden;
  $('#vault-pending').hidden = !notesPending;
  $('#vault-publish').hidden = !canPublish();
  $('#faceid-code-cell').hidden = !totp;
  $('#totp-start').hidden = !v3 || totp || !$('#totp-setup').hidden;
  $('#totp-on').hidden = !v3 || !totp;
  studioBadges();
}
/** The per-way-in "Code" switch: does this way in also need the authenticator code? */
function codeSwitch(ref, name, on) {
  const input = elem('input', [], 'switch code-toggle');
  input.type = 'checkbox'; input.checked = !!on; input.dataset.ref = ref;
  input.setAttribute('aria-label', `${name} also needs the authenticator code`);
  return input;
}
/** Change the vault's recipients here; the result waits as a download until it is published. */
async function changeNotes(make, done) {
  let msg;
  try {
    const change = await make(); // a change, or (from several steps) the changed file itself
    notesText = typeof change === 'string' ? change : await changeVault(notesText, notesKey, change);
    notesText = await withApprovers(notesText, notesKey); // 1.46.0: the approvers' key, added once, so new requests can be sealed to them
    notesPending = true;
    msg = typeof done === 'function' ? done() : done; // a function: the message from what the change turned out to be
    if (canPublish()) { // "auto push": with a token kept for the person in, the change publishes itself
      $('#notes-msg').textContent = 'Publishing…';
      const why = await publishHere();
      msg = msg.replace(` ${pendingNote}`, '') + (why ? ` Not published: ${why} Tap Publish now to try again, or download the updated vault below.` : ` ${PUBLISHED}`);
    }
  } catch (e) { msg = faceError(e); }
  await syncFaceId(); // the list first, then the message: the message says the change is done
  $('#notes-msg').textContent = msg;
}
const pendingNote = 'Download the updated vault below and send it to Claude to publish.';
const PUBLISHED = 'Published: live in about a minute, for every device.';
const NO_NET = 'Connect to the internet once to publish from here.';
const TOKENS = 'bodice.ghToken.v1'; // where js/publish.js keeps each person's GitHub token (encrypted)
/** js/publish.js, loaded on first use: publishing needs the internet anyway (it is kept offline with the notes). */
const publisher = () => import('./publish.js');
const tokenKept = (id) => !!(id && readJSON(TOKENS)?.[id]?.data);
/** The person in and their lock key: a GitHub token is kept for them only, and opens only while they are in. */
const tokenOwner = () => (lockRec && !isOpenUser(lockRec) && curK ? { K: curK, user: lockRec.id } : null);
/** Where this device keeps its copy of the shared token for `user` (js/publish.js keeps both kinds, encrypted, by name). */
const sharedSlot = (user) => `${user}:shared`;
/**
 * The notes' data key without opening the notes or asking for anything: theirs while they are open, this session's, or
 * the one the app's own unlock can open (Face ID's notes secret, or the passphrase when it is the notes' too). Else null.
 */
async function quietNotesKey(text) {
  const now = notesKey ?? sessionKey()?.key, face = preNotes?.prf ? preNotes : facedFor(text);
  if (now || !(face ?? preNotes)) return now ?? null;
  const by = face ? await notesKeyFromPrf(text, face.id, face.prf) : await openVault(text, { passphrase: preNotes.phrase }).catch(() => null);
  return by?.key ?? null;
}
/**
 * The GitHub token, for whatever needs one anywhere in the app (Studio sync and roles, the Studio render): the person's
 * own, or the one shared with every approved device, read from the users file with the notes' key the app's unlock gives.
 * A copy of the shared one is kept here under the person's lock, for a start with no internet; it goes once no longer shared.
 */
async function githubToken() {
  const P = await publisher(), own = tokenOwner(), kept = own && { ...own, user: sharedSlot(own.user) };
  const mine = await P.loadToken(own);
  if (mine) return mine;
  const text = notesText || publishedUsers;
  if (text && !P.isShared(text)) { if (kept) P.forgetToken(kept.user); return null; }
  const of = text && JSON.parse(text).publish.data;
  if (of && sharedOnce.of === of) return sharedOnce.token; // opened already (a passphrase unlock takes a second to derive the key)
  const shared = text ? await P.sharedToken(text, await quietNotesKey(text)) : null;
  if (!shared) return P.loadToken(kept);
  sharedOnce = { of, token: shared };
  if (kept && (await P.loadToken(kept)) !== shared) await P.saveToken(shared, kept);
  return shared;
}
let sharedOnce = { of: '', token: null }; // the shared token as opened in this app session, by the record it came from
/** Whether a users file holds a token shared with every approved device (1.43.0; js/publish.js opens it). */
const sharedIn = (text) => { try { return !!JSON.parse(text)?.publish?.data; } catch { return false; } };
/** Publishing from here: split notes (only the small users file changes) and a token: the person's own, or one shared. */
const canPublish = () => !!notesParts && ((!!tokenOwner() && tokenKept(lockRec.id)) || sharedIn(notesText) || sharedIn(notesBase));
let publishing = Promise.resolve(null); // one publish at a time: each starts from the file the one before published
/**
 * Publish the users file as changed here (story 10.9). Resolves to null once published (or nothing new to publish), or
 * to why it was not. A change made meanwhile waits for the next publish; a publish for notes since closed changes nothing.
 */
function publishHere() {
  const run = notesRun, before = publishing;
  publishing = during(() => before.then(async () => {
    const text = notesText;
    if (run !== notesRun || text === notesBase) return null; // the notes closed meanwhile, or nothing new since the last publish
    try {
      const P = await publisher();
      const token = await P.loadToken(tokenOwner()) ?? await P.sharedToken(text, notesKey) ?? await P.sharedToken(notesBase, notesKey);
      if (!token) return 'the token kept here does not open: keep it again in About › Publishing.';
      await P.publishUsers(text, { base: notesBase, token });
    } catch (e) { return e instanceof TypeError ? NO_NET : e.message; } // a TypeError: the module could not load
    publishedUsers = text;
    if (run === notesRun) { notesBase = text; notesPending = notesText !== text; }
    return null;
  }));
  return publishing;
}
/** With "Also need an authenticator code": the first tap makes the code-server entry and shows it; the next, with a code, approves. */
let lockNote = ''; // what the approval did to the app lock, added to its message
async function approveThisDevice(securityKey = false) {
  const n = vaultRecipients(notesText).filter((x) => x.type === 'passkey').length + 1;
  const typed = $('#faceid-name').value.trim().slice(0, 40), fallback = securityKey ? `Security key ${n}` : `Device ${n}`;
  let name = typed || fallback, updated = false; // the name as approved (this device approved again keeps its own)
  const pin = $('#faceid-pin').value;
  const useCode = $('#code-server-on').checked;
  if (useCode && !enrolling) {
    const url = $('#code-url').value.trim();
    if (!url.startsWith('https://')) { $('#notes-msg').textContent = 'Enter the code server address (https://…).'; return; }
    try {
      const e = await enrollCode(url, $('#code-token').value, name);
      enrolling = { url, id: e.id };
      showCode('code', e.otpauth, e.secret);
      $('#code-enroll').hidden = false;
      $('#notes-msg').textContent = 'Add the entry to Microsoft or Google Authenticator, type the code it shows, then tap Approve again.';
    } catch (e) { $('#notes-msg').textContent = e.message; }
    return;
  }
  let ok = false;
  lockNote = '';
  await changeNotes(async () => {
    const code = $('#code-first').value;
    const server = useCode ? { ...enrolling, share: () => codeShare(enrolling.url, enrolling.id, code) } : undefined;
    // The whole app locks once the approval is published: the next start shows Who's sewing, and this device's Face ID locks it.
    const existing = !securityKey && $('#faceid-existing').checked;
    const addFace = !securityKey && !!lockRec && !isOpenUser(lockRec) && !lockRec.passkey; // a lock with only a passphrase: the same face check adds Face ID
    const { lockFace, ...r } = await approveDevice(typed, notesKey, { pin, securityKey, server, pinOptional: $('#faceid-pinopt').checked, owner: $('#faceid-owner').value.trim().slice(0, 40), text: notesText,
      both: addFace, existing, group: $('#faceid-group').value, fallback }).catch((e) => { throw noExisting(e, existing, '#faceid-existing', 'Approve this device'); });
    ok = true; name = r.name; updated = !!r.replaces;
    if (lockFace) { lockNote = ` ${await enableLock('', lockFace)}`; await useFaceBackups(lockFace); } // the app lock's secret never goes into the notes file
    else if (!securityKey) lockNote = ' Once it is published, the app opens with this device\'s Face ID (Who\'s sewing).'; // dropped below if it published itself
    return asChange(withCode(r));
  }, () => `${updated ? 'Updated' : 'Approved'}: ${name}${pin ? ' (with PIN)' : ''}${useCode ? ' (with authenticator code)' : ''}. ${pendingNote}`);
  if (lockNote && !(lockNote.startsWith(' Once it is published') && !notesPending)) $('#notes-msg').textContent += lockNote;
  $('#code-first').value = '';
  if (!ok) return; // the message says why; the entry and the fields stay for another try
  $('#faceid-name').value = ''; $('#faceid-pin').value = ''; $('#faceid-pinopt').checked = false; $('#faceid-owner').value = '';
  enrolling = null; $('#code-enroll').hidden = true; $('#code-server-on').checked = false; $('#code-server').hidden = true; $('#code-token').value = '';
}
/** A new way in asks for the code as the approve switch says, while the file has one. */
const withCode = (r) => (vaultHasTotp(notesText) ? { ...r, code: $('#faceid-code').checked } : r);
/** An approval as a notes change: a device approved again updates its entry where it is (1.39.1), any other is added. */
const asChange = ({ replaces, ...entry }) => (replaces ? { replace: { id: replaces, entry } } : { addPasskey: entry });
// ---------- Edit an approved device, key or tag, on a page of its own: name and owner (no key needed); the PIN (a new wrap of the key) ----------
let editId = null, editFrom = 0; // the one whose page is open, and how far the list was scrolled
function openEdit(id) {
  const d = vaultRecipients(notesText).find((x) => x.id === id);
  if (!d) return;
  const { title, wayIn, remove } = rowActions.get(id);
  if (!editId) editFrom = $('#sheet-notes').scrollTop;
  editId = id;
  $('#edit-title').textContent = title;
  $('#edit-name').value = d.name; $('#edit-owner').value = d.owner ?? '';
  $('#edit-pin-action').value = 'keep'; $('#edit-pin').value = ''; $('#edit-pin-cell').hidden = true;
  $('#edit-pin-action').querySelector('[value=remove]').disabled = !d.pin;
  const canPin = !d.server && (d.type === 'passkey' || tagRead?.id === d.id);
  $('#edit-pin-group').hidden = !canPin;
  $('#edit-bind').hidden = !bindable(d); // seen on every device; only its own device can do it (others get an error)
  $('#edit-note').textContent = canPin
    ? (d.type === 'tag' ? 'A new PIN uses the tag you just opened the notes with.' : bindable(d) ? `A new or removed PIN, or the update, binds ${d.name} to its own device's ID with Face ID: only on that device.` : 'A new or removed PIN asks for Face ID with this device.')
    : d.type === 'tag' ? 'To change this tag\'s PIN, open the notes with the tag first.' : 'This entry\'s PIN cannot be changed here.';
  $('#edit-tag-link').hidden = !(d.type === 'tag' && tagRead?.id === d.id);
  $('#edit-extra').replaceChildren(...wayIn);
  $('#edit-remove').replaceChildren(remove);
  editStudioRole(d);
  $('#devices-main').hidden = true; $('#edit-panel').hidden = false;
  $('#sheet-notes').scrollTop = 0;
  $('#edit-title').focus({ preventScroll: true }); // not a field: on a phone the keyboard would cover half of the page
}
// ---------- the Studio role and safety code on each approved device's page (story 11.0 §4F, 11.3): always shown; only the Studio's owner changes the role ----------
let desk = null; // while the notes are open: what the Studio says of the devices (js/studio/devices-ui.js studioDesk)
/** Asked once per opening of the notes. Where the Studio was never opened it is not even loaded. */
const studioDesk = () => (desk ??= (async () => (localStorage.getItem('bodice-studio-roles') ? (await studio()).studioDesk(studioCtx())
  : { why: 'The Studio was never opened on this device. Open it, and under Settings tap “Join an organization”, or “Start an organization”.', next: true }))().catch((e) => ({ why: e.message })));
/** Each approved device's place in the Studio, on its row. */
async function studioBadges() {
  const run = notesRun, D = notesKey && await studioDesk();
  if (run !== notesRun) return;
  $('#org-here').hidden = !D?.org?.id; if (D?.org?.id) { const id = spokenId(D.org.id); $('#org-id').textContent = id; $('#org-name').textContent = D.org.name === id ? 'Organization ID' : D.org.name; }
  if (!D?.stateOf) return;
  for (const row of $$('#faceid-list .faceid-row')) {
    const dev = vaultRecipients(notesText).find((x) => x.id === row.dataset.id)?.dev, st = await D.stateOf(dev);
    const says = { in: D.roles[st.role], asking: 'asks to join the organization', preset: `${D.roles[st.role]} (has not joined yet)` }[st.state];
    row.querySelector('.studio-badge')?.remove();
    if (says) row.querySelector('.faceid-head').append(elem('span', [txt(says)], 'badge studio-badge'));
  }
}
/** The Edit panel's Studio part: the role a device has, or gets when it joins, and its safety code. One that asks is let in here. Where that cannot be done, it says why and what to do. */
async function editStudioRole(d) {
  const sel = $('#edit-role'), admit = $('#edit-admit'), note = $('#edit-role-note'), code = $('#edit-code');
  const offer = (all) => sel.replaceChildren(...Object.entries(all).map(([v, t]) => { const o = elem('option', [txt(t)]); o.value = v; return o; }));
  offer({ none: 'Looking…' }); sel.disabled = true; admit.hidden = $('#edit-studio-open').hidden = true; code.textContent = $('#edit-role-says').textContent = ''; note.textContent = 'Looking…';
  const D = d.dev ? await studioDesk() : { why: 'A Studio role belongs to one device, and this way in is not tied to one: a tag, a key, or an approval from before devices had an id of their own.' };
  if (editId !== d.id) return; // another device opened meanwhile
  const own = !!d.dev && d.dev === D.here;
  $('#edit-studio-open').hidden = !D.next; offer({ none: 'None: its own backup only', ...D.roles });
  let st;
  const show = (now) => {
    st = now; sel.value = st.role ?? 'none'; sel.disabled = !D.can || own; admit.hidden = !D.can || st.state !== 'asking';
    code.textContent = st.code ?? (own ? D.code : 'None until it opens the Studio'); $('#edit-role-says').textContent = D.says?.[st.role] ?? '';
    const says = { in: `In the organization as ${D.roles?.[st.role]}.`, none: 'In no organization: it has its own backup only.', known: 'In no organization: it has its own backup only. Its safety code was compared when it was approved: choose a role, and it is in.', asking: `It asks to join. Let it in only if its Studio shows the same safety code: ${st.code}.`,
      preset: `It gets this role when it opens the Studio${D.money?.includes(st.role) ? ': a role that sees money waits for your tap here, with its safety code' : ''}.` }[st.state];
    note.textContent = D.can && own ? 'This device is yours, the organization\'s owner. To change that, make another device owner first.' : [says, !D.can && D.why].filter(Boolean).join(' ');
  };
  const act = async (fn, done) => {
    note.textContent = 'Saving…'; sel.disabled = admit.disabled = true;
    try { show(await fn()); toast(`${d.name}: ${done()}.`); studioBadges(); } catch (e) { show(st); note.textContent = e.message; } finally { admit.disabled = false; }
  };
  sel.onchange = () => {
    const role = sel.value;
    if (role === 'none') {
      if (st.state === 'in' && !confirm(`Take ${d.name} out of the organization? It keeps what it has, but gets nothing new.`)) { show(st); return; }
      act(() => D.takeOut(d.dev), () => (['none', 'known'].includes(st.state) ? 'in no organization' : D.roles[st.role]));
    } else if (st.state !== 'asking') act(() => D.give(d.dev, role), () => D.roles[role]);
  };
  admit.onclick = () => { const role = sel.value === 'none' ? 'seamstress' : sel.value; act(() => D.admit(d.dev, role), () => `in the organization as ${D.roles[role]}`); };
  show(d.dev && D.stateOf ? await D.stateOf(d.dev) : {});
}
/** A device removed from the notes (a lost phone) also leaves the Studio, which gets new keys. Returns what to add to the message. */
async function leaveStudio(d) {
  const D = d?.dev ? await studioDesk() : null;
  if (!D?.stateOf || d.dev === D.here || vaultRecipients(notesText).some((x) => x.dev === d.dev && x.id !== d.id)) return ''; // nothing to leave; or it still has another way in
  try {
    if (['none', 'known'].includes((await D.stateOf(d.dev)).state)) return '';
    if (!D.can) throw new Error(D.why);
    await D.takeOut(d.dev); return ' It is out of the organization too.';
  } catch (e) { return ` Check that it is out of the organization too (Studio › Settings › Devices in the organization): ${e.message}`; }
}
/** Back to the list, at the row one came from. */
function closeEdit() {
  const row = $$('#faceid-list .faceid-row').find((r) => r.dataset.id === editId);
  editId = null; $('#edit-pin').value = '';
  $('#edit-panel').hidden = true; $('#devices-main').hidden = false;
  if (row) { $('#sheet-notes').scrollTop = editFrom; row.focus({ preventScroll: true }); }
}
/** "Update to this device's ID": the entry's key re-wrapped bound to this device, with what Edit says; on any other device, an error and no change. */
async function bindEdit() {
  const d = passkeyRecipients(notesText).find((r) => r.id === editId);
  if (d.pin && $('#edit-pin-action').value === 'keep' && await canBindHere(d)) { // its PIN is part of the wrap
    $('#edit-pin-action').value = 'set'; $('#edit-pin-cell').hidden = false; $('#edit-pin').focus();
    $('#notes-msg').textContent = `Type ${d.name}'s PIN again to keep it (or remove it), then Save.`;
  } else await saveEdit(true);
}
async function saveEdit(bind = false) {
  const id = editId, d = vaultRecipients(notesText).find((x) => x.id === id);
  if (!d) { closeEdit(); return; }
  const action = $('#edit-pin-action').value, pin = $('#edit-pin').value;
  const name = $('#edit-name').value, owner = $('#edit-owner').value;
  let done = false;
  await changeNotes(async () => {
    let t = await changeVault(notesText, notesKey, { edit: { id, name, owner } });
    const full = [...passkeyRecipients(notesText), ...tagRecipients(notesText)].find((r) => r.id === id);
    if (action !== 'keep' || bind) {
      const opts = { pin: action === 'remove' ? '' : pin, pinOptional: !!full.alt && action !== 'remove' };
      if (bindable(full)) { // never re-wrapped unbound: a request-approved or older entry becomes bound to its own device
        if (!(await canBindHere(full))) throw new Error(onlyThere(full));
        t = await changeVault(t, notesKey, { convert: await convertRequestEntry(full, notesKey, opts) });
      } else {
        const w = full.type === 'tag' ? await rewrapTag(tagRead, notesKey, opts) : await rewrapEntry(full, notesKey, opts);
        t = await changeVault(t, notesKey, { rewrap: w });
      }
    }
    done = true;
    return t;
  }, `Saved ${name.trim() || d.name}${action === 'remove' ? ' (PIN removed)' : action === 'set' ? ' (new PIN)' : ''}${bindable(d) && (bind || action !== 'keep') ? ', bound to this device\'s ID' : ''}. ${pendingNote}`);
  if (done) closeEdit();
}
async function addTag() {
  const n = vaultRecipients(notesText).filter((x) => x.type === 'passkey' || x.type === 'tag').length + 1;
  const name = $('#faceid-name').value.trim().slice(0, 40) || `NFC tag ${n}`;
  const pin = $('#faceid-pin').value;
  let url = '';
  await changeNotes(async () => {
    const t = await newTag(name, notesKey, location.origin + location.pathname, { pin, pinOptional: $('#faceid-pinopt').checked });
    url = t.url;
    return { addTag: withCode(t.recipient) };
  }, `Added: ${name}${pin ? ' (with PIN)' : ''}. Write the link below to the tag. ${pendingNote}`);
  if (!url) return;
  $('#faceid-name').value = ''; $('#faceid-pin').value = ''; $('#faceid-pinopt').checked = false;
  $('#tag-url').value = url;
  $('#tag-write').hidden = !webNfc();
  $('#tag-new').hidden = false;
}
/** The link that opens a registration request on an approved device, ready to approve (story 10.2). */
const approveLink = (code) => `${location.origin}${location.pathname}#approve=${code}`;
/** Show a request's link and QR code under its request code. `p`: the id prefix ('reg' or 'lock-reg'). */
async function showRequestLink(p, code) {
  const link = approveLink(code);
  $(`#${p}-link`).href = link;
  $(`#${p}-sas`).textContent = `Safety code ${await requestSafetyCode(code)}: the approving device must show the same code.`;
  $(`#${p}-qr-box`).hidden = false;
  await import('./qrscan.js').then((Q) => drawQR($(`#${p}-qr`), Q.qrParts(link), 'L')).catch(() => { $(`#${p}-qr-box`).hidden = true; }); // on a screen nothing smudges: less repair data, larger squares
}
/**
 * Renew this device's request (1.46.0): the same key and ids with new dates and signature, one face check. Offered while a
 * request made here is not approved yet; `p` is 'reg' or 'lock-reg', `text` the users file.
 */
function offerRenew(p, text, say) {
  const ids = pendingRequests(), b = $(`#${p}-renew`);
  b.hidden = !ids.length;
  b.onclick = async () => {
    try {
      $(`#${p}-code`).value = await renewRequest(ids[ids.length - 1], typeof text === 'function' ? text() : text);
      $(`#${p}-out`).hidden = false; $(`#${p}-form`).hidden = true; b.hidden = true;
      await showRequestLink(p, $(`#${p}-code`).value);
      say('Renewed: send the new request, or show its QR code. It can be approved for 7 days.');
    } catch (e) { say(e.message); }
  };
}
/** An approve link (#approve=…) opened here: the request goes into Add another device, with who it is from. */
async function openApproveLink() {
  if (!location.hash.startsWith('#approve=')) return;
  const hash = location.hash;
  try { history.replaceState(history.state, '', location.pathname + location.search); } catch { /* sandboxed */ }
  const code = (await import('./qrscan.js')).requestFrom(hash);
  let r;
  if (!notesKey) notesPart = 'devices';
  try { r = await openRequest(code, { approvers: notesKey ? await openApprovers(notesText, notesKey) : null }); } catch (e) { openSheet('#sheet-notes'); $('#notes-msg').textContent = e.message; return; }
  openSheet('#sheet-notes');
  await showRequest(code, r);
}
/** A request read (an approve link, or its QR code scanned here): into Add another device, with who it is from and its safety code. */
async function showRequest(code, r) {
  $('#reg-paste').value = code;
  const sas = await requestSafetyCode(code), name = r.sealed ? 'A new device' : `${r.name}${r.owner ? ` (${r.owner})` : ''}`;
  $('#reg-from').textContent = name; $('#reg-code-here').textContent = sas;
  $('#reg-found').hidden = $('#reg-approve').hidden = false;
  $('#notes-msg').textContent = `A registration request from ${r.sealed ? 'a new device (unlock the notes to see whose: its name is sealed for approved devices)' : name}, made ${r.at ? shortDay(r.at) : 'today'}, safety code ${sas}. Approve it only if the new device shows the same safety code${notesKey ? '' : ': unlock the notes, then tap Approve the device'}.`;
  if (notesKey) showNotesPart('devices');
  offered = offerPlace(r);
  $('#reg-found').scrollIntoView?.({ block: 'center' });
}
/** This device's key among an organization's, for its registration request; null where the browser cannot keep one. */
const studioKey = async () => {
  try {
    const [{ selfOf }, { kv }, { url64 }] = await Promise.all([import('./studio/self.js'), import('./kv.js'), import('./studio.js')]), { device, pair } = await selfOf(kv('bodice-studio-sync'), (await deviceKey()).id);
    return { pub: url64(pair.publicRaw), device };
  } catch { return null; }
};
let offered = Promise.resolve(null); // what the device whose request was read can get here: the desk (studioDesk), or null
/**
 * What a device gets with its approval (story 11.9): the organization's owner chooses, here and now, because the safety code of the
 * request covers the device's Studio key too. Nobody else is asked; they are told who gives roles.
 */
async function offerPlace(r) {
  const cell = $('#reg-role-cell'), note = $('#reg-role-note'), sel = $('#reg-role');
  cell.hidden = note.hidden = true;
  const D = notesKey && r.studio ? await studioDesk() : null;
  if (!D?.org) return null;
  note.hidden = false;
  note.textContent = D.can ? `With a role it is in ${D.org.name} as soon as it is approved, also with one that sees prices and money. You compare this one safety code only. Without one it has the app, and its own backup.` : `The owner of ${D.org.name} gives roles there. Approved here, it has the app and its own backup, and can ask to join.`;
  if (!D.can) return null;
  sel.replaceChildren(...[['', 'Choose'], ['own', 'Only its own backup'], ...Object.entries(D.roles)].map(([v, n]) => { const o = elem('option', [txt(n)]); o.value = v; return o; })); cell.hidden = false;
  return D;
}
/** An organization's ID as it is read out. */
const spokenId = (id) => `${id.slice(0, 4)}-${id.slice(4)}`;
/** What was pasted (a request or its approve link): whose it is and its safety code are shown before it is approved, as when scanned. */
async function readPasted() {
  const box = $('#reg-paste'), pasted = box.value;
  $('#reg-found').hidden = $('#reg-role-cell').hidden = $('#reg-role-note').hidden = true; offered = Promise.resolve(null); $('#reg-approve').hidden = !pasted.trim();
  const code = (await import('./qrscan.js')).requestFrom(pasted);
  const r = await openRequest(code, { approvers: notesKey ? await openApprovers(notesText, notesKey) : null }).catch(() => null); // half of one, or none: Approve says why
  if (r && box.value === pasted) await showRequest(code, r);
}
/** The text of a scanned QR code (an approve link) as a request; a QR that is not one says so. */
async function useScanned(text) {
  const Q = await import('./qrscan.js'), code = Q.requestFrom(text);
  let r;
  try { r = await openRequest(code, { approvers: notesKey ? await openApprovers(notesText, notesKey) : null }); } catch { $('#notes-msg').textContent = 'That QR code is not a registration request: scan the QR code the new device shows.'; return; }
  await showRequest(code, r);
}
let scanner = null;
function bindScan() {
  $('#reg-scan').onclick = async () => {
    const Q = await import('./qrscan.js');
    $('#reg-scan-box').hidden = false; $('#notes-msg').textContent = 'Point the camera at the QR code on the new device.';
    scanner = Q.scan($('#reg-video'));
    let text = null, failed = false;
    try { text = await scanner; } catch (e) { failed = true; $('#notes-msg').textContent = e.message; }
    scanner = null; $('#reg-scan-box').hidden = true;
    if (text) await useScanned(text); else if (!failed) $('#notes-msg').textContent = 'Scanning stopped.';
  };
  $('#reg-scan-stop').onclick = () => scanner?.stop();
  $('#reg-photo').onclick = () => $('#reg-photo-file').click();
  $('#reg-paste').oninput = readPasted;
  $('#reg-photo-file').onchange = async () => {
    const f = $('#reg-photo-file').files?.[0]; $('#reg-photo-file').value = '';
    if (!f) return;
    const Q = await import('./qrscan.js');
    const text = await Q.decodePhoto(f).catch(() => null);
    if (text) await useScanned(text); else $('#notes-msg').textContent = 'No QR code found in that photo: try again, closer and in focus.';
  };
}
/** A link from an NFC tag (#tag=…): take the secret out of the address at once, then open the notes with it. */
function openTagLink() {
  const t = readTagHash(location.hash);
  if (!t) return;
  try { history.replaceState(history.state, '', location.pathname + location.search); } catch { /* sandboxed */ }
  closeSheet('#sheet-notes'); // locks any notes on show first
  tagRead = t;
  openSheet('#sheet-notes');
  $('#notes-tag').hidden = false;
  syncFaceId();
  unlockNotes('tag');
}
// The chosen authenticator app's steps. Web pages cannot pick the app an otpauth link opens (iOS sends it to the
// Set Up Codes In app), so for Microsoft and Google the key is copied and pasted instead.
const AUTH_STEPS = {
  microsoft: 'Microsoft Authenticator: tap Copy the key. In Microsoft Authenticator tap +, Other account (Google, Facebook, etc.), Or enter code manually; name it Class notes and paste the key. Or scan the QR code from another device.',
  google: 'Google Authenticator: tap Copy the key. In Google Authenticator tap +, Enter a setup key; name it Class notes, paste the key, choose Time based. Or scan the QR code from another device.',
  passwords: 'Passwords (iPhone): tap Add to the authenticator app, then choose where to save the code.',
  other: 'Any authenticator app: tap Add to the authenticator app, or copy the key and add it by hand (time based, 6 digits, 30 seconds), or scan the QR code.',
};
function syncAuth() {
  const app = data.prefs.authApp;
  $('#totp-link').hidden = app === 'microsoft' || app === 'google'; // the link would open Passwords instead
  $('#totp-steps').textContent = AUTH_STEPS[app];
}
function startTotp() {
  totpSecret = newTotpSecret();
  showCode('totp', otpauthURI('Class notes (app)', totpSecret), totpSecret);
  $('#totp-first-cell').hidden = false; $('#totp-apply').hidden = false;
  $('#totp-setup').hidden = false;
  syncFaceId();
}
/** The key the file already uses, to add it to another authenticator app (every app with it shows the same code). */
async function showTotpKey() {
  const secret = await vaultTotp(notesText, notesKey);
  showCode('totp', otpauthURI('Class notes (app)', secret), secret);
  $('#totp-first-cell').hidden = true; $('#totp-apply').hidden = true;
  $('#totp-setup').hidden = false;
  $('#notes-msg').textContent = 'This is the key the notes use. Add it to Microsoft Authenticator, then delete any other Basic Bodice Block entry.';
}
async function applyTotp() {
  if (!(await checkCode(totpSecret, $('#totp-first').value))) { $('#notes-msg').textContent = 'Wrong authenticator code: type the one the app shows now.'; return; }
  $('#totp-setup').hidden = true; $('#totp-first').value = '';
  const secret = totpSecret; totpSecret = '';
  await changeNotes(() => ({ totp: secret }), `The app now asks for an authenticator code after unlocking. ${pendingNote}`);
}
async function startStrict() {
  recoveryCode = newRecoveryCode();
  $('#recovery-code').textContent = recoveryCode;
  $('#recovery-saved').checked = false;
  $('#strict-apply').disabled = true;
  $('#strict-confirm').hidden = false;
  await syncFaceId();
}
async function applyStrict() {
  $('#strict-confirm').hidden = true;
  await changeNotes(() => ({ strict: recoveryCode }), `The passphrase is off: approved devices and the recovery code still open the notes. ${pendingNote}`);
  $('#recovery-code').textContent = '';
}
function bindNotes() {
  $('#btn-notes').onclick = $('#btn-notes-about').onclick = () => openNotesSheet();
  $('#btn-devices-about').onclick = () => openNotesSheet('devices');
  $('#seg-notes').onclick = (e) => { const b = e.target.closest('button'); if (b) { showNotesPart(b.dataset.v); $('#sheet-notes').scrollTop = 0; } };
  $('#notes-unlock').onclick = () => unlockNotes();
  $('#notes-faceid').onclick = () => unlockNotes(true);
  $('#faceid-add').onclick = () => approveThisDevice();
  $('#faceid-key').onclick = () => approveThisDevice(true);
  $('#code-server-on').onchange = (e) => { $('#code-server').hidden = !e.target.checked; if (!e.target.checked) { enrolling = null; $('#code-enroll').hidden = true; } };
  $('#totp-start').onclick = startTotp;
  segmented('#seg-auth', () => data.prefs.authApp, (v) => { data.prefs.authApp = v; save(); syncAuth(); });
  syncAuth();
  $('#totp-show').onclick = showTotpKey;
  $('#totp-copy').onclick = async () => { $('#notes-msg').textContent = (await copySecret($('#totp-key').textContent.replace(/\s/g, ''))) ? 'Key copied (it is wiped from the clipboard in a minute). Paste it into the authenticator app.' : 'Could not copy: type the key into the app.'; };
  $('#tag-add').onclick = addTag;
  $('#edit-save').onclick = () => saveEdit();
  $('#edit-bind').onclick = bindEdit;
  $('#edit-cancel').onclick = $('#edit-back').onclick = closeEdit;
  $('#edit-studio-open').onclick = () => { closeSheet('#sheet-notes'); setLayout('studio'); showView(FIRST.studio); };
  $('#edit-tag-link').onclick = () => {
    $('#tag-url').value = tagLink(tagRead, location.origin + location.pathname);
    $('#tag-write').hidden = !webNfc(); $('#tag-new').hidden = false;
    $('#notes-msg').textContent = 'The tag link is below: write it to a new tag if you need one.';
  };
  $('#edit-pin-action').onchange = (e) => { $('#edit-pin-cell').hidden = e.target.value !== 'set'; };
  // About › This device: its ID (public: it names the device an approval is bound to, it does not unlock anything).
  deviceKey().then((d) => { $('#device-id').textContent = d.id; }, () => { $('#device-id').textContent = 'Not available in this browser'; $('#device-id-copy').hidden = true; });
  $('#device-id-copy').onclick = async () => toast((await copyText($('#device-id').textContent)) ? 'Device ID copied' : 'Could not copy: select the ID and copy it');
  // Registration: the new device makes a request; an approved device approves it (then the file is published as usual).
  for (const sel of ['#faceid-existing', '#reg-existing']) {
    $(sel).checked = readJSON(PASSKEY_CHOICE) !== 'new';
    $(sel).addEventListener('change', (e) => writeJSON(PASSKEY_CHOICE, e.target.checked ? 'existing' : 'new'));
  }
  $('#reg-box').addEventListener('toggle', async () => { // "This is: Another app on …": the approved devices from the users file
    if (!$('#reg-box').open) return;
    const got = await fetchNotes();
    if (got.text) fillJoin('#reg-group', got.text);
  });
  offerRenew('reg', () => notesText || publishedUsers || '', (t) => { $('#notes-msg').textContent = t; });
  $('#reg-go').onclick = async () => {
    const name = $('#reg-name').value.trim().slice(0, 40) || 'Device', owner = $('#reg-owner').value.trim().slice(0, 40);
    try {
      const opts = { pin: $('#reg-pin').value, pinOptional: $('#reg-pinopt').checked, scope: 'app', existing: $('#reg-existing').checked, group: $('#reg-group').value, studio: await studioKey() };
      $('#reg-code').value = await registerDevice(name, owner, notesText, opts).catch((e) => { throw noExisting(e, opts.existing, '#reg-existing', 'Create a request'); });
      $('#reg-pin').value = '';
      $('#reg-out').hidden = false; $('#reg-form').hidden = true;
      showRequestLink('reg', $('#reg-code').value);
      offerRenew('reg', () => notesText || publishedUsers || '', (t) => { $('#notes-msg').textContent = t; });
      $('#reg-share').hidden = typeof navigator.share !== 'function';
      $('#notes-msg').textContent = 'Send this request to someone with an approved device. Once they approve it and the notes file is published, this device opens the notes with Face ID.';
    } catch (e) { $('#notes-msg').textContent = faceError(e); }
  };
  $('#reg-copy').onclick = async () => { $('#notes-msg').textContent = (await copyText($('#reg-code').value)) ? 'Request copied.' : 'Could not copy: select the request and copy it.'; };
  $('#reg-share').onclick = () => navigator.share({ title: 'Basic Bodice Block: device registration', text: $('#reg-code').value }).catch(() => {});
  bindScan();
  $('#reg-approve').onclick = async () => {
    const D = await offered, place = D && !$('#reg-role-cell').hidden ? $('#reg-role').value : null;
    if (place === '') { $('#notes-msg').textContent = 'Choose first what it gets: only its own backup, or a role in the organization.'; $('#reg-role').focus(); return; }
    let r, studioOf;
    try { r = await approveRequest($('#reg-paste').value, notesKey, notesText); ({ studio: studioOf } = await openRequest($('#reg-paste').value, { approvers: await openApprovers(notesText, notesKey) })); } catch (e) { $('#notes-msg').textContent = e.message; return; }
    const sas = await requestSafetyCode($('#reg-paste').value), was = notesText;
    await changeNotes(() => asChange(withCode(r)), `${r.replaces ? 'Updated' : 'Approved'}: ${r.name}${r.owner ? ` (${r.owner})` : ''}. Safety code ${sas}: check it matches the new device's. ${pendingNote}`);
    if (notesText === was) return; // it did not work: the message says why
    $('#reg-paste').value = ''; $('#reg-paste-box').open = false; $('#reg-found').hidden = $('#reg-approve').hidden = $('#reg-role-cell').hidden = $('#reg-role-note').hidden = true;
    if (place) {
      try { await D.vouch(studioOf, place === 'own' ? null : place); toast(place === 'own' ? `${r.name} is approved, with its own backup only.` : `${r.name} is approved, and in the organization as ${D.roles[place]}.`); studioBadges(); } catch (e) { toast(`${r.name} is approved. Its role could not be saved: ${e.message}`, 'Open its page', () => openEdit(r.id)); }
    } else if ((await studioDesk())?.stateOf) toast(`${r.name} is approved.`, 'Give it a Studio role', () => openEdit(r.id));
  };
  $('#tag-copy').onclick = async () => { $('#notes-msg').textContent = (await copySecret($('#tag-url').value)) ? 'Tag link copied. Paste it into the NFC writer app (it is wiped from the clipboard in a minute).' : 'Could not copy: select the link and copy it.'; };
  $('#tag-write').onclick = async () => {
    $('#notes-msg').textContent = 'Hold the tag to the back of the phone…';
    try { await writeTag($('#tag-url').value); $('#notes-msg').textContent = 'Written to the tag.'; } catch (e) { $('#notes-msg').textContent = `Could not write the tag: ${e.message}`; }
  };
  $('#tag-done').onclick = () => { $('#tag-url').value = ''; $('#tag-new').hidden = true; };
  $('#notes-tag').onclick = () => unlockNotes('tag');
  $('#notes-scan').onclick = async () => {
    $('#notes-msg').textContent = 'Hold the NFC tag to the back of the phone…';
    try { tagRead = await scanTag(); $('#notes-tag').hidden = false; syncFaceId(); unlockNotes('tag'); } catch (e) { $('#notes-msg').textContent = e.message; }
  };
  $('#totp-apply').onclick = applyTotp;
  $('#totp-remove').onclick = () => changeNotes(() => ({ totp: null }), `The app no longer asks for a code. ${pendingNote}`);
  $('#faceid-manage').addEventListener('click', (e) => {
    const b = e.target.closest('.faceid-remove');
    if (!b) return;
    const d = vaultRecipients(notesText).find((x) => x.id === b.dataset.id);
    if (!confirm(`Remove ${d?.name ?? 'this device'}? It can no longer open the notes once this is published.`)) return;
    closeEdit();
    let studioToo = '';
    changeNotes(async () => { studioToo = await leaveStudio(d); return { remove: b.dataset.id }; }, () => `Removed.${studioToo} ${pendingNote}`);
  });
  $('#faceid-list').addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.faceid-row')) { e.preventDefault(); openEdit(e.target.closest('.faceid-row').dataset.id); } });
  $('#faceid-manage').addEventListener('click', (e) => {
    const ed = e.target.closest('.faceid-edit');
    if (ed) { openEdit(ed.dataset.id); return; }
    const b = e.target.closest('.pin-toggle');
    if (!b) return;
    closeEdit();
    const { id } = b.dataset, d = vaultRecipients(notesText).find((x) => x.id === id);
    if (!d) return; // the list changed since it was drawn
    const pk = passkeyRecipients(notesText).find((x) => x.id === id);
    if (!b.dataset.on && bindable(pk)) { // never an unbound wrap: the entry is bound to its device first
      canBindHere(pk).then((ok) => { $('#notes-msg').textContent = ok ? `Update ${d.name} to this device's ID first, then let it open without its PIN.` : onlyThere(d); });
      return;
    }
    if (b.dataset.on) changeNotes(() => ({ dropAlt: id }), `${d.name} needs its PIN again. ${pendingNote}`);
    else changeNotes(async () => ({ setAlt: { id, alt: d.type === 'tag' ? await altForTag(tagRead, notesKey) : await altFor(passkeyRecipients(notesText).find((x) => x.id === id), notesKey) } }), `${d.name} opens with or without its PIN. ${pendingNote}`);
  });
  $('#faceid-manage').addEventListener('change', (e) => {
    const t = e.target.closest('.code-toggle');
    if (t && $('#edit-panel').contains(t)) closeEdit();
    if (t) changeNotes(() => ({ setCode: { ref: t.dataset.ref, on: t.checked } }), `${t.checked ? 'Needs' : 'No longer needs'} the authenticator code. ${pendingNote}`);
  });
  $('#strict-start').onclick = startStrict;
  $('#recovery-new').onclick = startStrict; // the same steps make a new recovery code; the old one stops working
  $('#pass-change-apply').onclick = async () => {
    const v = $('#change-pass').value;
    if (v.length < 8) { $('#notes-msg').textContent = 'Use a passphrase of at least 8 characters.'; return; }
    await changeNotes(() => ({ passphrase: v }), `The passphrase is changed: the old one no longer opens the notes once this is published. ${pendingNote}`);
    if ($('#notes-msg').textContent.startsWith('The passphrase is changed')) $('#change-pass').value = ''; // kept if it did not work
  };
  $('#recovery-saved').onchange = (e) => { $('#strict-apply').disabled = !e.target.checked; };
  $('#recovery-copy').onclick = async () => { $('#notes-msg').textContent = (await copySecret(recoveryCode)) ? 'Recovery code copied (it is wiped from the clipboard in a minute).' : 'Could not copy: write the code down.'; };
  $('#strict-apply').onclick = applyStrict;
  $('#pass-apply').onclick = () => changeNotes(() => ({ passphrase: $('#new-pass').value }), `The passphrase is back on. ${pendingNote}`).then(() => { $('#new-pass').value = ''; });
  $('#vault-download').onclick = () => deliver(new Blob([notesText], { type: 'application/json' }), notesParts ? 'users.enc.json' : 'notes.enc.json'); // split notes: only the small users file changes
  $('#notes-pass').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); unlockNotes(); } });
  // Enter in the code field: Face ID when no passphrase is typed and Face ID is offered, else the passphrase.
  $('#notes-code').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    unlockNotes(!$('#notes-pass').value && !$('#notes-faceid-group').hidden);
  });
  $('#notes-pin').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); unlockNotes(true); } });
  document.addEventListener('visibilitychange', veilNotes);
  $('#sheet-notes').addEventListener('close', () => { if (!$('#sheet-notes').open) lockNotes(); }); // Esc or a tap on the backdrop; skipped if opened again since
}

// ---------- chrome: brand, about, install, updates, errors ----------
let installEvent = null;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

function syncLegend() { $('#legend-guide').hidden = !state.guides; }

function renderInstall() {
  const ios = isIOS && !standalone() && !framed && data.prefs.installHint;
  const card = $('#install-hint');
  card.hidden = !(ios || (installEvent && data.prefs.installHint));
  $('#install-text').textContent = installEvent
    ? 'Install the app for quick, offline access.'
    : 'Install on your iPhone: tap Share, then “Add to Home Screen”. It then works offline.';
  $('#btn-install').hidden = !installEvent;
  $('#btn-install-about').hidden = !installEvent;
}
async function promptInstall() {
  if (!installEvent) return;
  const e = installEvent;
  installEvent = null;
  e.prompt();
  try { await e.userChoice; } catch { /* ignored */ }
  renderInstall();
}

function bindChrome() {
  $$('.brand-logo').forEach((el) => { el.innerHTML = logoSVG({ size: el.dataset.size || 44, id: el.dataset.id ?? `lg${el.dataset.size || 44}` }); }); // each its own gradient id
  $('#about-version').textContent = `Version ${VERSION}`;
  $('#about-storage').hidden = storageAvailable();
  $('#btn-about').onclick = () => { openSheet('#sheet-about'); showUpdates(); showOffline(); };
  $('#offline-get').onclick = getOffline;
  bindAutoDownload();
  $('#offline-remove').onclick = removeOffline;
  $('#pkg-list').addEventListener('click', packageAction);
  $$('dialog').forEach((d) => {
    d.addEventListener('click', (e) => { // a tap on the dimmed backdrop: the dialog is the target, the point is outside its box
      const r = d.getBoundingClientRect();
      if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) closeSheet(`#${d.id}`);
    });
    d.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => closeSheet(`#${d.id}`); });
  });
  $('#btn-link-copy').onclick = async () => { $('#link-out').select(); toast(await copyText($('#link-out').value) ? 'Link copied' : 'Select the link and copy it'); };
  $('#install-close').onclick = () => { data.prefs.installHint = false; save(); renderInstall(); };
  $('#btn-install').onclick = promptInstall;
  $('#btn-install-about').onclick = promptInstall;
  $('#btn-check-updates').onclick = checkUpdates;
  $('#update-now').onclick = () => { showUpdates(`Starting version ${updater.waiting}…`); updater.go(); };
  $('#update-auto').onchange = (e) => { writeJSON(UPDATE_KEY, { on: e.target.checked }); showUpdates(); };
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; renderInstall(); });
  window.addEventListener('appinstalled', () => { installEvent = null; renderInstall(); });
  renderInstall();
  let lastErr = 0;
  const report = (msg) => {
    if (Date.now() - lastErr < 5000) return;
    lastErr = Date.now();
    toast(`Something went wrong (${String(msg).slice(0, 80)}). Your measurements are saved.`, null, null, 8000);
  };
  window.addEventListener('error', (e) => report(e.message || 'error'));
  window.addEventListener('unhandledrejection', (e) => report(e.reason?.message || e.reason || 'error'));
}

// ---------- updates: the service worker (sw.js) downloads a new version, js/update.js chooses the moment to start it ----------
const UPDATE_KEY = 'bodice-auto-update';
/** Update automatically: on unless turned off here (before 1.54 one switch did this and the downloads: off there stays off). */
const autoUpdate = () => readJSON(UPDATE_KEY)?.on ?? autoStore.get()?.on ?? true;
const use = { opened: Date.now(), last: Date.now(), touched: false, hiddenAt: 0, away: 0 }; // how the app is being used
let working = 0; // what a restart would break off: a publish, a sync, a download
/** Run something an update must wait for. */
const during = async (fn) => { working++; try { return await fn(); } finally { working--; } };
// Fields changed in a form that keeps them only once it is saved (the Studio's, the lock screen's); everything else in the app is kept as it is typed.
const typed = new Set();
const asDrawn = (f) => (f.type === 'checkbox' ? f.checked === f.defaultChecked : f.tagName === 'SELECT' ? [...f.options].every((o) => o.selected === o.defaultSelected) : !f.value || f.value === f.defaultValue);
/** Whether something is half typed, in `root` or anywhere. */
function halfTyped(root = document) {
  for (const f of typed) if (!f.isConnected || asDrawn(f) || (f.closest('#app-lock') && $('#app-lock').hidden)) typed.delete(f);
  return [...typed].some((f) => root.contains(f));
}
/** The moment, for js/update.js: whether a restart now would lose or interrupt anything. */
function theMoment() {
  const t = Date.now(), requestShown = !!$('#lock-reg-out').offsetParent; // a registration request on the lock screen, being sent
  return { busy: !!document.querySelector('dialog[open]') || !!notesKey || working > 0 || asking() || requestShown || halfTyped(),
    locked: !$('#app-lock').hidden, hasLock: !!lockRec && !isOpenUser(lockRec), touched: use.touched,
    openFor: t - use.opened, awayFor: use.hiddenAt ? t - use.hiddenAt : use.away, idleFor: t - use.last };
}
/** Restart the app: what was changed is written first (encrypted for a person with a lock, which takes a moment). */
async function restartApp() {
  if (data) save();
  await lockWrites.catch(() => {});
  location.reload();
}
const updater = !('serviceWorker' in navigator) || location.protocol === 'file:' ? null : updates({
  sw: navigator.serviceWorker, version: VERSION, auto: autoUpdate, state: theMoment, session: sessionStorage, restart: restartApp,
  offer: (v, go) => toast(`Version ${v} is ready.`, 'Restart now', () => { toast(`Starting version ${v}…`, null, null, 0); go(); }, 0), ready: () => showUpdates(),
});
/** Back to the start (the app locks itself, or another person signs in): into a new version when one waits. */
const leaveApp = () => (updater ? updater.leave() : restartApp());
function followUpdates() {
  const touch = () => { use.touched = true; use.last = Date.now(); use.away = 0; };
  for (const t of ['pointerdown', 'keydown', 'input']) addEventListener(t, touch, { capture: true, passive: true });
  document.addEventListener('input', (e) => { if (!e.target.matches('[type=search]') && e.target.closest(/^(checkbox|select-one)$/.test(e.target.type) ? '.st-form' : '#app-lock, .st-root')) typed.add(e.target); }); // a search is not something to lose
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { use.hiddenAt = Date.now(); return; }
    use.away = use.hiddenAt ? Date.now() - use.hiddenAt : 0; use.hiddenAt = 0;
    if (!updater?.settle()) updater?.check(); // installed apps stay open for days: look again whenever one comes back to the front
  });
  if (!updater) return;
  addEventListener('online', () => updater.check(true));
  setInterval(() => { if (!updater.settle() && document.visibilityState === 'visible') updater.check(); }, 30e3);
  setTimeout(() => { if (navigator.onLine && !navigator.connection?.saveData) navigator.serviceWorker.controller?.postMessage({ type: 'renew' }); }, 8000); // downloads this version changed
  updater.start();
}
/** About › Updates: whether a new version waits, and what to do about it; `msg` instead, when there is something to say. */
function showUpdates(msg = '') {
  const v = updater?.waiting;
  $('#update-auto').checked = autoUpdate();
  $('#update-now').hidden = !v;
  $('#update-status').textContent = msg || (v ? `Version ${v} is ready.${autoUpdate() ? ' It starts by itself the next time you open the app, or once it has been left alone for a while.' : ''}` : '');
}
/** About › Check for updates: asks the site; the new version downloads in the background. */
async function checkUpdates() {
  const btn = $('#btn-check-updates');
  btn.disabled = true; showUpdates('Checking…');
  try {
    const r = await (updater?.look(async () => {
      if (!navigator.onLine) throw new TypeError('offline');
      const v = (await (await fetch('js/version.js', { cache: 'no-store' })).text()).match(/["'](\d+\.\d+\.\d+)["']/)?.[1]; // the published file is minified: only the number is the same
      if (!v) throw new Error('no version');
      return v;
    }) ?? { state: 'none' });
    showUpdates({ latest: `You have the latest version (${VERSION}).`, downloading: `Downloading version ${r.version}…`, ready: '',
      offline: `Offline: version ${VERSION} is on this device.`, none: 'This browser keeps no copy of the app: reload the page for the latest version.' }[r.state]);
  } finally { btn.disabled = false; }
}

function init() {
  const updated = updater?.updated(); // restarted into a new version
  if (updated) setTimeout(() => toast(`Updated to version ${updated}.`), 500);
  load();
  buildFields(); buildMore();
  $('#more').addEventListener('toggle', buildMore);
  $('#more-add').onclick = addMeasure;
  $('#more-size').addEventListener('keydown', (e) => { if (e.key === 'Enter') addMeasure(); });
  buildCurves();
  $$('.tab').forEach((t) => t.addEventListener('click', () => { if (t.dataset.st && studioUi && $('.view.active').id === t.dataset.view) studioUi.home(); else showView(t.dataset.view); })); // the Studio's tab on screen, tapped again: back to its list
  $('#btn-st-new').onclick = async () => (await studio()).addNew();
  window.addEventListener('scroll', onScroll, { passive: true });
  syncDen = segmented('#seg-den', () => state.den, (v) => { state.den = +v; });
  segmented('#seg-paper', () => state.paper, (v) => { state.paper = v; });
  $('#btn-curves-reset').addEventListener('click', () => { state.curves = { ...CURVE_DEFAULTS }; buildCurves(); update(); toast('Curves set back to the standard'); });
  segmented('#seg-seam', () => state.seam, (v) => { state.seam = Number(v); });
  bindStylePicker();
  syncPattern = segmented('#seg-pattern', () => (state.removeSecondDart ? 2 : 1), (v) => { state.removeSecondDart = v === '2'; });
  $('#opt-labels').checked = state.labels; $('#opt-grid').checked = state.grid; $('#opt-guides').checked = state.guides;
  $('#opt-lengths').checked = state.lengths;
  $('#opt-sale').checked = state.forSale;
  $('#sale-size').value = state.saleSize;
  syncSale();
  $('#opt-sale').addEventListener('change', (e) => { state.forSale = e.target.checked; save(); syncSale(); renderTileInfo(); });
  $('#sale-size').addEventListener('input', (e) => { state.saleSize = e.target.value.slice(0, 40); save(); syncSale(); });
  $('#opt-lengths').addEventListener('change', (e) => { state.lengths = e.target.checked; save(); renderPattern(); renderTileInfo(); });
  $('#opt-guides').addEventListener('change', (e) => { state.guides = e.target.checked; save(); syncLegend(); renderPattern(); renderTileInfo(); });
  syncLegend();
  $('#opt-labels').addEventListener('change', (e) => { state.labels = e.target.checked; save(); renderPattern(); renderTileInfo(); });
  $('#opt-grid').addEventListener('change', (e) => { state.grid = e.target.checked; save(); renderPattern(); });
  $('#zoom-in').onclick = () => setZoom(state.zoom * 1.25);
  $('#zoom-out').onclick = () => setZoom(state.zoom / 1.25);
  $('#step-prev').onclick = () => stepBy(-1);
  $('#step-next').onclick = () => stepBy(+1);
  $('#step-select').addEventListener('change', (e) => setStep(e.target.value));
  document.addEventListener('keydown', (e) => {
    if (!$('#view-pattern').classList.contains('active') || e.target.closest('input, select, textarea, #pattern-canvas')) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return; // leave browser shortcuts (e.g. Alt+← for Back) alone
    if (e.key === 'ArrowLeft') { e.preventDefault(); stepBy(-1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); stepBy(+1); }
  });
  $('#steps-list').addEventListener('click', (e) => {
    const chk = e.target.closest('.step-check');
    if (chk) {
      const k = chk.dataset.step;
      if (state.done.has(tick(k))) state.done.delete(tick(k)); else state.done.add(tick(k));
      saveDone();
      const y = window.scrollY;
      renderSteps(state.result);
      window.scrollTo(0, y);
      // The list was rebuilt: put focus back on the same checkmark so keyboard users keep their place.
      $(`.step-check[data-step="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
      return;
    }
    const exp = e.target.closest('.step-expand');
    if (exp) {
      const k = tick(exp.dataset.step);
      const open = !expanded.has(k);
      if (open) expanded.add(k); else expanded.delete(k);
      exp.closest('.step').classList.toggle('open', open);
      exp.setAttribute('aria-expanded', String(open));
      return;
    }
    const next = e.target.closest('.step-next');
    if (next) {
      const k = next.dataset.step;
      state.done.add(tick(k));
      saveDone();
      const y = window.scrollY;
      renderSteps(state.result);
      window.scrollTo(0, y);
      const keys = state.result.steps.map((s) => s.n);
      const i = keys.indexOf(k);
      // next unticked step after this one, wrapping round to earlier ones
      goToStep([...keys.slice(i + 1), ...keys.slice(0, i)].find((n) => !state.done.has(tick(n))));
      return;
    }
    if (e.target.closest('#btn-continue')) {
      goToStep(state.result.steps.map((s) => s.n).find((n) => !state.done.has(tick(n))));
      return;
    }
    const show = e.target.closest('.step-show');
    if (show) { state.upto = show.dataset.step; showView('view-pattern'); renderPattern(); return; }
    if (e.target.closest('#btn-clear-done')) {
      state.done.clear(); saveDone(); renderSteps(state.result);
      $('.step-check')?.focus(); // the clear button is now disabled; continue from the first step
    }
  });
  const goToStep = (n) => {
    if (n == null) { toast('All steps drafted.'); return; }
    const el = document.getElementById(`step-${n}`);
    el?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    el?.querySelector('.step-check')?.focus({ preventScroll: true });
  };
  const adv = $('#advanced');
  adv.open = !!data.prefs.advancedOpen;
  adv.addEventListener('toggle', () => { if (data.prefs.advancedOpen !== adv.open) { data.prefs.advancedOpen = adv.open; save(); } });
  // Typing replaces the value: select it on focus (after the tap, or iOS drops the selection).
  document.addEventListener('focusin', (e) => {
    const inp = e.target;
    if (!(inp instanceof HTMLInputElement) || inp.type !== 'text' || inp.readOnly) return;
    setTimeout(() => { if (document.activeElement === inp) inp.select(); }, 0);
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
    Object.assign(current(), { taken: [], cleared: true }); // the class's sample is nobody's: what this client had is taken out, in the Studio too
    state.m = { ...DEFAULTS }; buildFields(); buildMore(); update();
  };
  bindExports();
  bindProfiles();
  bindClients();
  bindTableMode();
  bindLookbook();
  bindDesign3D();
  bindSpec();
  applyLayout();
  bindChrome();
  bindNotes();
  bindPinch();
  bindFullscreen();
  addEventListener('online', () => { if (styleFailed) needStyles(true); });
  try {
    // Largest zoom (up to 100%) whose drawing fits the screen width. Labels keep a readable pixel size,
    // so they take more pattern-inches when zoomed out: search rather than divide.
    const c = draft();
    const wide = window.matchMedia('(orientation: landscape)').matches;
    const fit = (wide ? window.innerWidth : Math.min(window.innerWidth, 900)) - 32 - 4;
    const widthPx = (z) => { const b = screenLayout(c, 40 * z).bounds; return (b.maxX - b.minX) * 40 * z; };
    let lo = 0.25, hi = wide ? 4 : 1;
    if (widthPx(hi) <= fit) lo = hi;
    else for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; if (widthPx(mid) <= fit) lo = mid; else hi = mid; }
    state.zoom = lo;
    layoutCache = null;
  } catch { /* invalid saved data: error shown by update() */ }
  update();
  renderProfileHeader();
  openSharedLink();
  openTagLink();
  openApproveLink();
  const start = viewFromHash() ?? (state.layout === 'dressmaker' ? null : FIRST[state.layout]); // the Designer opens on Styles, the Studio on Today
  if (start) showView(start, { scroll: false });
  offerTour();
  window.addEventListener('hashchange', () => {
    if (location.hash.startsWith('#tag=')) { openTagLink(); return; } // a tag read while the app is open
    if (location.hash.startsWith('#approve=')) { openApproveLink(); return; } // a registration's approve link
    const v = viewFromHash();
    if (v && !document.getElementById(v).classList.contains('active')) showView(v);
  });
}

// asDevice: tests stand for several devices (iPhones on one Apple ID) in one browser.
window.__bodice = { asDevice: useDeviceSlot, view3d: () => view3d, shown3d: () => shown3d, state, compute, computeSkirt, pngBlob, stepsPdf, calculationsText, setZoom, setStep, fitZoom, data: () => data, toast, VERSION };
// ---------- users and the app lock (this device): pick a user, then Face ID or their passphrase ----------
// Each user on this device chooses where Face ID asks: "app" (the whole app at launch; their data encrypted) or
// "notes" (the app opens at once; their data plain; Face ID only for the class notes).
const LAST_USER = 'bodice.lastUser'; // which user the lock screen picks first (names show there anyway)
let users = []; // this device's users: { id, name, scope?, ...lock record | data }
let lockRec = null, lockWrites = Promise.resolve(); // lockRec: the user who is in
let curK = null; // the open user's data key while the app is in (to add Face ID to their lock)
let preNotes = null; // { id, prf } or { phrase }: the startup unlock, kept to open the class notes without asking again
let sessionNotes = null; // { user, key, via }: a locked user's notes key, in memory only, for this app session; never stored
/** The session notes key, only while the same locked user is in. */
const sessionKey = () => (sessionNotes && lockRec && !isOpenUser(lockRec) && sessionNotes.user === lockRec.id ? sessionNotes : null);
let lockCodeChecked = false; // the authenticator code was checked on the lock screen (1.44.0): the notes do not ask again this session
const CODE_FIRST = 'Type the current code from Microsoft Authenticator, then tap Unlock with Face ID again.';
let lockIds = []; // approved Face ID devices in the notes file, fetched when a lock is being set up
let approvedHere = false; // this device is approved for the class notes: the whole app always locks (1.35.0)
const saveUsers = () => writeJSON(USERS_KEY, { v: 1, users });
const replaceMe = (patch) => { users = users.map((u) => (u.id === lockRec.id ? (lockRec = { ...u, ...patch }) : u)); saveUsers(); };
/** From now on the user's saved data is written encrypted under K (whole-app users) or plain in their entry (notes-only users). */
function sealData(K) {
  curK = K;
  protect(DATA_KEY, (s) => {
    lockWrites = lockWrites.then(async () => { replaceMe(K ? await sealLocal(K, s) : { data: s }); });
  });
}
/** The class notes' key from the startup unlock: Face ID's notes secret, or the passphrase if it is also the notes passphrase. */
async function preNotesKey(text) {
  const k = sessionKey();
  if (k) return { key: k.key, id: k.via };
  const p = preNotes;
  preNotes = null; // one try: if it does not open, the notes ask as usual
  const by = p.prf ? await notesKeyFromPrf(text, p.id, p.prf) : await openVault(text, { passphrase: p.phrase }).then((o) => ({ key: o.key, via: o.via }), () => null);
  if (!by) throw new Error('Unlock the notes as usual: this device needs more for them.');
  return by;
}
/** Into the app as user `u`: their data in memory, writes sealed (or plain for a notes-only user). */
async function enterAs(u, K, pre) {
  lockRec = u; sessionNotes = null;
  prime(DATA_KEY, K ? await openLocal(K, u) : u.data);
  sealData(K);
  preNotes = pre;
  writeJSON(LAST_USER, u.id);
}
/** The lock screen: resolves once a user is in (a notes-only user at once; others with Face ID or their passphrase). */
/**
 * The lock screen: "Who's sewing?" with a tile per user on this device and per approved device in the notes (all of them,
 * also the ones that cannot open here), then that person's Face ID, PIN or passphrase. `approvals`: { text, mine } from
 * bootApprovals(): the users file and this device's own usable entries.
 */
function appLock(approvals = { text: '', mine: [] }, { register = false } = {}) {
  return new Promise((done) => {
    document.body.classList.add('app-locked', 'lock-open');
    $('#app-lock').hidden = false;
    $('#app-lock').classList.toggle('register-only', register);
    $('#lock-logo').innerHTML = logoSVG({ size: 72, id: 'lglock' });
    const msg = (t) => { $('#lock-msg').textContent = t; };
    if (!register) msg(''); // the page's own first text is for a new device; an approved one gets its own message below
    const finish = async (K, pre) => {
      await enterAs(lockRec, K, pre);
      if (pre?.prf) maintainUsers(approvals, pre); // in the background: what this device fixes in the users file by itself
      $('#lock-pass').value = '';
      document.body.classList.remove('app-locked');
      $('#app-lock').hidden = true;
      done();
    };
    // On an approved device the whole app locks: a user without a lock (notes only) gets one with this device's Face ID.
    const approved = approvals.mine.length > 0, mineCreds = [...new Set(approvals.mine.map(credOf))], mineIds = new Set(approvals.mine.map((r) => r.id));
    let device = null; // an approved device's tile chosen (no user on this device for it yet)
    const pick = (u, tapped = false) => {
      lockRec = u; device = null;
      $$('#lock-users button').forEach((b) => { const on = b.dataset.id === u.id; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('on', on); });
      const open = isOpenUser(u) && !approved;
      $('#lock-face-group').hidden = open || (!u.passkey && !(approved && isOpenUser(u)));
      $('#lock-pin-cell').hidden = !u.passkey?.pin;
      $('#lock-pass-group').hidden = open || !u.pass;
      $('#lock-open-group').hidden = !open;
      msg(open ? `${u.name} opens without a lock; Face ID is asked only for the class notes.` : approved && isOpenUser(u) ? `This device is approved, so the whole app locks: Face ID locks it for ${u.name}.` : '');
      if (open && tapped) finish(null, null);
    };
    // An approved device's tile: its own device's Face ID opens it; on any other device the tile says so and opens nothing.
    const pickDevice = (g) => {
      lockRec = null; device = g;
      $$('#lock-users button').forEach((b) => { const on = b.dataset.device === g.id; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('on', on); });
      const here = g.places.some((r) => mineIds.has(r.id));
      $('#lock-face-group').hidden = !here; $('#lock-pin-cell').hidden = true; $('#lock-pass-group').hidden = true; $('#lock-open-group').hidden = true;
      msg(here ? '' : `${g.owner || g.name}'s Face ID works only on ${g.owner || g.name}'s device.`);
      if (!here) { $('#lock-reg').open = true; $('#lock-reg-group').value = g.id; } // this app on that device: register it as its other place
    };
    // Not registered: an approved device's tile picks it as the device this app joins (Safari and the Home Screen app are one device).
    let restoreIds = null; // the passkeys of the device picked (its restore copies)
    const pickRegister = (id) => {
      $$('#lock-users button').forEach((b) => { const on = b.dataset.device === id; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('on', on); });
      restoreIds = restorable(approvals.text).filter((r) => r.id === id || r.group === id).map(credOf);
      $('#lock-reg').open = true; $('#lock-reg-group').value = id;
      msg('Is this another app on that device (Safari or the Home Screen app)? Register it as that device\'s other place; otherwise choose A new device.');
    };
    // "Who's sewing?": a profile tile per user (like a streaming app's profile screen) and per approved device; a lock badge.
    const linked = (g) => users.some((u) => u.device === g.id || (u.passkey && g.places.some((r) => credOf(r) === u.passkey.id)));
    const devices = approved ? groupsOf(passkeyRecipients(approvals.text).filter((r) => r.kind !== 'key')).filter((g) => !linked(g)) : []; // only an approved device shows them
    const tile = (name, i, locked, data) => {
      const av = elem('span', [txt(name.slice(0, 1).toUpperCase())], `tile-avatar tile-c${i % 6}`);
      av.setAttribute('aria-hidden', 'true');
      const kids = [av, elem('span', [txt(name)], 'tile-name')];
      if (locked) kids.push(elem('span', [txt('Locked')], 'tile-lock'));
      const b = elem('button', kids, 'user-tile');
      Object.assign(b.dataset, data);
      return b;
    };
    const tiles = [...users.map((u, i) => tile(u.name, i, !isOpenUser(u) || approved, { id: u.id })),
      ...devices.map((g, i) => tile(g.owner || g.name, users.length + i, true, { device: g.id }))];
    $('#lock-users').hidden = tiles.length < 2;
    $('#lock-title').textContent = tiles.length < 2 ? BRAND.name : 'Who is sewing?';
    $('#lock-users').replaceChildren(...tiles);
    $('#lock-users').onclick = (e) => {
      const b = e.target.closest('button');
      if (b?.dataset.device) pickDevice(devices.find((g) => g.id === b.dataset.device));
      else if (b) pick(users.find((u) => u.id === b.dataset.id), true);
    };
    const last = users.find((u) => u.id === readJSON(LAST_USER));
    if (register) { // this copy of the app is not registered: the approved devices are listed, and registering is the way in
      $('#lock-users').replaceChildren(...groupsOf(passkeyRecipients(approvals.text).filter((r) => r.kind !== 'key')).map((g, i) => tile(g.owner || g.name, i, true, { device: g.id })));
      $('#lock-users').hidden = false; $('#lock-title').textContent = 'Register this device';
      $('#lock-users').onclick = (e) => { const b = e.target.closest('button'); if (b) pickRegister(b.dataset.device); };
      for (const id of ['#lock-face-group', '#lock-pass-group', '#lock-open-group', '#lock-pin-cell']) $(id).hidden = true;
      const canRestore = restorable(approvals.text).length > 0, needPin = restorable(approvals.text).every((r) => !r.restore);
      $('#lock-restore-code-cell').hidden = !restorable(approvals.text).some((r) => needsCode(approvals.text, r.id)); // 1.44.0: its code too
      $('#lock-restore-group').hidden = !canRestore;
      $('#lock-restore-pin-cell').hidden = !needPin;
      $('#lock-reg').open = !canRestore;
      msg(canRestore ? `This app opens on registered devices only. Was this device approved before its website data was cleared (Safari clears it after 7 days without a visit)? Restore it with Face ID${needPin ? ' and its PIN' : ''}: its approval moves to this device; otherwise register it.`
        : 'This app opens on registered devices only. Register this one, then approve it on one of the devices above.');
    } else if (last || !devices.length) pick(last ?? users[0]);
    else pickDevice(devices.find((g) => g.places.some((r) => mineIds.has(r.id))) ?? devices[0]);
    $('#lock-open').onclick = () => finish(null, null);
    // Restore (Face ID + PIN): the website data was cleared, so a new device key; the approval is bound here again.
    $('#lock-restore').onclick = async () => {
      const code = $('#lock-restore-code').value.trim();
      if (!$('#lock-restore-code-cell').hidden && !code) { msg(CODE_FIRST.replace('Unlock with Face ID', 'Restore this device with Face ID')); $('#lock-restore-code').focus(); return; }
      try {
        const r = await restoreHere(approvals.text, $('#lock-restore-pin').value, restoreIds?.length ? restoreIds : undefined);
        if (needsCode(approvals.text, r.replaces)) { // 1.44.0: the approval needs the authenticator code: nothing is restored without it
          if (!(await checkCode(await vaultTotp(approvals.text, r.key), code))) { msg('Wrong authenticator code.'); $('#lock-restore-code').select(); return; }
          lockCodeChecked = true; $('#lock-restore-code').value = '';
        }
        writeJSON(REBOUND_KEY, { ...(readJSON(REBOUND_KEY) ?? {}), [r.replaces]: r.entry }); // counts here until it is published
        const { record, K } = await makeLock(JSON.stringify(readJSON(DATA_KEY) ?? defaultData()), { face: { id: r.id, prf2: r.prf2 } });
        lockRec = { id: newUserId(), name: cleanUserName(r.entry.owner || r.entry.name, 'Owner'), device: r.entry.group ?? r.entry.id, ...record };
        users = [...users.filter((u) => !isOpenUser(u)), lockRec]; saveUsers(); removeKey(DATA_KEY);
        approvedHere = true; hereName = r.entry.name; $('#lock-restore-pin').value = '';
        await useFaceBackups(r);
        toast('Restored with Face ID.');
        await finish(K, { id: r.id, prf: r.prf });
      } catch (e) { msg(faceError(e, 'this device')); $('#lock-restore-pin').select(); }
    };
    // Register from the lock screen: a request for this device (or for this app as another place of an approved device).
    fillJoin('#lock-reg-group', approvals.text);
    offerRenew('lock-reg', approvals.text, msg);
    $('#lock-reg-existing').checked = readJSON(PASSKEY_CHOICE) !== 'new';
    $('#lock-reg-go').onclick = async () => {
      const existing = $('#lock-reg-existing').checked;
      try {
        $('#lock-reg-code').value = await registerDevice($('#lock-reg-name').value.trim().slice(0, 40) || 'Device', $('#lock-reg-owner').value.trim().slice(0, 40), approvals.text,
          { scope: 'app', existing, group: $('#lock-reg-group').value, studio: await studioKey() }).catch((e) => { throw noExisting(e, existing, '#lock-reg-existing', 'Create a request'); });
        $('#lock-reg-out').hidden = false; $('#lock-reg-form').hidden = true;
        showRequestLink('lock-reg', $('#lock-reg-code').value);
        msg('Send this request to someone with an approved device. Once they approve it and the notes are published, this app opens with Face ID.');
      } catch (e) { msg(faceError(e)); }
    };
    $('#lock-reg-copy').onclick = async () => msg((await copyText($('#lock-reg-code').value)) ? 'Request copied.' : 'Could not copy: select the request and copy it.');
    // 1.44.0: this device's way in needs the authenticator code: the lock screen asks for it, checked right after Face ID.
    const codeWays = approvals.mine.filter((r) => needsCode(approvals.text, r.id));
    $('#lock-code-cell').hidden = !codeWays.length;
    $('#lock-code').onkeydown = (e) => { if (e.key === 'Enter') $('#lock-faceid').click(); };
    const lockCode = async (face) => {
      const entry = codeWays.find((x) => credOf(x) === face.id), found = entry && await notesKeyFromPrf(approvals.text, face.id, face.prf);
      if (!found) return true; // no code for this passkey, or one the notes check when they open (a PIN or a code server)
      if (!(await checkCode(await vaultTotp(approvals.text, found.key), $('#lock-code').value.trim()))) { msg('Wrong authenticator code.'); $('#lock-code').select(); return false; }
      lockCodeChecked = true; $('#lock-code').value = '';
      return true;
    };
    $('#lock-faceid').onclick = async () => {
      if (codeWays.length && !$('#lock-code').value.trim()) { msg(CODE_FIRST); $('#lock-code').focus(); return; }
      if (device || (approved && isOpenUser(lockRec))) { // this device's Face ID locks the app now: a new user for the device, or the notes-only user
        try {
          const r = await faceBoth(mineCreds);
          if (!(await lockCode(r))) return;
          const plain = lockRec ? lockRec.data : users.length ? JSON.stringify(defaultData()) : JSON.stringify(readJSON(DATA_KEY) ?? defaultData());
          const { record, K } = await makeLock(plain, { face: { id: r.id, prf2: r.prf2 } });
          if (lockRec) { const { data: _d, scope: _s, ...rest } = lockRec; lockRec = { ...rest, ...record, device: device?.id ?? rest.device }; users = users.map((u) => (u.id === lockRec.id ? lockRec : u)); } // eslint-disable-line no-unused-vars
          else { lockRec = { id: newUserId(), name: cleanUserName(device.owner || device.name, 'Owner'), device: device.id, ...record }; users = [...users, lockRec]; }
          saveUsers();
          if (!users.some((u) => u.id !== lockRec.id)) removeKey(DATA_KEY); // the plain copy goes: the data is now sealed in the lock
          await useFaceBackups(r);
          await finish(K, { id: r.id, prf: r.prf });
        } catch (e) { msg(faceError(e, 'the app')); }
        return;
      }
      if (!lockRec.passkey) { msg('Face ID is not set up for this user: use the passphrase.'); $('#lock-pass').focus(); return; }
      try {
        const r = await faceBoth([lockRec.passkey.id]);
        if (!(await lockCode(r))) return;
        const K = await openLock(lockRec, { prf2: r.prf2, pin: $('#lock-pin').value });
        await useFaceBackups(r);
        await finish(K, { id: r.id, prf: r.prf });
        $('#lock-pin').value = '';
      } catch (e) { msg(faceError(e, 'the app')); if (e.message === LOCK_PIN_ERROR) $('#lock-pin').select(); }
    };
    const byPass = async () => {
      const phrase = $('#lock-pass').value;
      if (!phrase) { msg('Enter the passphrase.'); return; }
      msg('Unlocking…');
      try { await finish(await openLock(lockRec, { passphrase: phrase }), { phrase }); } catch { msg(LOCK_ERROR); $('#lock-pass').select(); }
    };
    $('#lock-unlock').onclick = byPass;
    $('#lock-pass').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); byPass(); } });
    $('#app-lock').inert = false; // its buttons work from here on (index.html draws them first, before this code is loaded)
  });
}
/** The approved Face ID devices in the notes file (for locks), fetched before the tap that uses them. */
async function fetchLockIds() {
  const got = await fetchNotes();
  lockIds = got.text ? [...new Set((await usableHere(got.text).catch(() => [])).filter((r) => r.kind !== 'key' && !r.server && (!r.epk || regHere(credOf(r)))).map(credOf))] : [];
}
let faceFailed = false; // Face ID was offered for the lock but cancelled or failed
async function faceForLock() {
  faceFailed = false;
  if (!lockIds.length || !(await faceIdAvailable())) return null;
  try { return await faceBoth(lockIds); } catch { faceFailed = true; return null; }
}
const noFaceWhy = () => (faceFailed ? 'Face ID was cancelled or failed, so only the passphrase opens it' : 'this device is not approved for Face ID');

/**
 * Lock the whole app for the current user (or a new first user, `name`): their data encrypted, opened at launch by
 * `face` ({ id, prf2 }) or the passphrase. A whole-app user who has a lock only gains Face ID.
 */
/** A lock needs a passphrase of 8+ characters, or Face ID (then the passphrase may be empty). */
function checkLockPass(passphrase, face) {
  if (passphrase ? passphrase.length < 8 : !face) throw new RangeError(face ? 'Use a lock passphrase of at least 8 characters, or leave it empty to use Face ID only.' : 'Use a lock passphrase of at least 8 characters.');
}
const BACKUP_NOTE = ' Without a passphrase, only a backup restores your profiles if Face ID is lost: make one in About, Backup.';
async function enableLock(passphrase, face, name = 'Owner', pin = '') {
  await lockWrites;
  if (lockRec && !isOpenUser(lockRec)) { // already locked: add Face ID with the key in memory
    replaceMe({ passkey: { id: face.id, ...(await wrapKey(face.prf2, curK)) } });
    return 'Face ID now also opens the app for you.';
  }
  const { record, K } = await makeLock(JSON.stringify(data), { passphrase, face, pin });
  if (lockRec) { // a notes-only user locks the whole app for themselves
    const { data: _plain, scope: _s, ...rest } = lockRec; // eslint-disable-line no-unused-vars
    users = users.map((u) => (u.id === lockRec.id ? (lockRec = { ...rest, ...record }) : u)); saveUsers();
  }
  else { lockRec = { id: newUserId(), name: cleanUserName(name, 'Owner'), ...record }; users = [lockRec]; saveUsers(); }
  writeJSON(LAST_USER, lockRec.id); sealData(K);
  if (face && !passphrase) return `The app now locks at startup for you: Face ID${pin ? ' and your PIN' : ''} only.${BACKUP_NOTE}`;
  return face ? `The app now locks at startup for you: Face ID${pin ? ' and your PIN' : ''} or the passphrase.` : `The app now locks at startup for you: the passphrase (${noFaceWhy()}).`;
}
/** Notes only for the current user: their data plain, no lock at launch for them. With no other users, the lock goes. */
async function disableLock() {
  await lockWrites;
  if (users.length <= 1) {
    unprotect(DATA_KEY); removeKey(USERS_KEY); removeKey(LAST_USER); users = []; lockRec = null; curK = null; preNotes = null; sessionNotes = null;
    writeJSON(DATA_KEY, data);
    return 'The app no longer locks on this device.';
  }
  sessionNotes = null; // no lock now: the notes ask every time
  const { iv: _i, data: _d, pass: _p, passkey: _k, v: _v, ...rest } = lockRec; // eslint-disable-line no-unused-vars
  users = users.map((u) => (u.id === lockRec.id ? (lockRec = { ...rest, scope: 'notes', data: JSON.stringify(data) }) : u)); saveUsers();
  sealData(null);
  return `${lockRec.name} now opens without a lock; Face ID is asked only for the class notes.`;
}
const scopeLabel = (u) => (isOpenUser(u) ? 'Notes only' : u.passkey ? 'Whole app · Face ID' : 'Whole app · passphrase');
/** About: the lock and the users on this device. */
function renderUsers() {
  $('#lock-app').checked = !!lockRec && !isOpenUser(lockRec);
  $('#users-panel').hidden = !users.length;
  $('#users-list').replaceChildren(...users.map((u) => {
    const me = u.id === lockRec?.id;
    const kids = [elem('span', [txt(u.name)], 'cell-label'), elem('span', [txt([me ? 'you' : '', scopeLabel(u)].filter(Boolean).join(' · '))], 'cell-value muted')];
    const e = elem('button', [txt('Edit')], 'nav-text user-edit'); e.dataset.id = u.id; e.setAttribute('aria-label', `Edit ${u.name}`); kids.push(e);
    if (!me) { const b = elem('button', [txt('Remove')], 'nav-text user-remove'); b.dataset.id = u.id; b.setAttribute('aria-label', `Remove ${u.name}`); kids.push(b); }
    return elem('div', kids, 'cell');
  }));
}
/**
 * "Use my existing passkey" found none (or was cancelled: Safari does not say which): the switch goes off for one more
 * tap, which makes a new passkey. Any other error is passed on as it is.
 */
function noExisting(e, existing, sel, button) {
  if (!existing || e?.name !== 'NotAllowedError') return e;
  $(sel).checked = false;
  return new Error(`No existing passkey was chosen, or this device has none for the app yet. Tap ${button} again to make a new one.`);
}
const PASSKEY_CHOICE = 'bodice.passkeyChoice'; // "existing" (the default) or "new": the last choice of Use my existing passkey
/** "This is: A new device / Another app on <device>": Safari and the Home Screen app on one device, joined as one. */
function fillJoin(sel, text) {
  const devices = groupsOf(vaultRecipients(text).filter((r) => r.type === 'passkey' && r.kind !== 'key'));
  const first = elem('option', [txt('A new device')]);
  first.value = '';
  $(sel).replaceChildren(first, ...devices.map((g) => { const o = elem('option', [txt(`Another app on ${g.name}`)]); o.value = g.id; return o; }));
}
/** Approved devices as people see them: the places of one device (Safari, the Home Screen app) together. */
function groupsOf(list) {
  const groups = new Map();
  for (const r of list) {
    const k = r.group ?? r.id;
    if (!groups.has(k)) groups.set(k, { id: k, name: list.find((x) => x.id === k)?.name ?? r.name, owner: r.owner, places: [] });
    groups.get(k).places.push(r);
  }
  return [...groups.values()];
}
// ---------- Search in the typed notes: <mark> wrappers made with the DOM; n of m; next and previous ----------
let hits = [], hitAt = -1;
function clearMarks() {
  for (const m of $$('#notes-list mark.hit')) m.replaceWith(document.createTextNode(m.textContent));
  $('#notes-list').normalize();
  hits = []; hitAt = -1;
}
function searchNotes(q) {
  clearMarks();
  const needle = q.trim().toLowerCase();
  if (needle.length < 2) { $('#search-n').textContent = ''; return; }
  const walker = document.createTreeWalker($('#notes-list'), NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest('.typed') && !n.parentElement.closest('summary') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
  const nodes = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n);
  for (const n of nodes) {
    let node = n, i;
    while ((i = node.textContent.toLowerCase().indexOf(needle)) >= 0) {
      const match = node.splitText(i), rest = match.splitText(needle.length);
      const m = document.createElement('mark'); m.className = 'hit'; m.textContent = match.textContent;
      match.replaceWith(m); hits.push(m); node = rest;
    }
  }
  if (hits.length) stepHit(1); else $('#search-n').textContent = 'No matches';
}
function stepHit(dir) {
  if (!hits.length) return;
  hits[hitAt]?.classList.remove('cur');
  hitAt = (hitAt + dir + hits.length) % hits.length;
  const m = hits[hitAt];
  m.classList.add('cur');
  for (let d = m.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
  m.scrollIntoView({ block: 'center' });
  $('#search-n').textContent = `${hitAt + 1} of ${hits.length}`;
}
// ---------- Backup and restore of this device's profiles and settings (encrypted file) ----------
async function backupNow() {
  const pass = $('#backup-pass').value;
  try {
    const face = pass ? null : await lockPasskey();
    if (!pass && !face) throw new Error('Type a backup passphrase, or lock the app with Face ID for a backup with no passphrase.');
    const text = pass ? await makeBackup(data, pass) : await makeFaceBackup(data, face.key, face.id);
    $('#backup-pass').value = '';
    await deliver(new Blob([text], { type: 'application/json' }), `basic-bodice-backup-${today()}.json`);
    toast(pass ? 'Backup saved. Keep it with its passphrase: without it, the file cannot be opened.' : 'Backup saved. It opens with your Face ID on any device that has your passkey.');
  } catch (err) { toast(err.message); }
}
async function restoreNow() {
  const file = $('#restore-file').files[0];
  if (!file) { toast('Choose a backup file first.'); return; }
  try {
    const text = await file.text(), face = backupInfo(text)?.face;
    const back = face ? await readFaceBackup(text, await faceBackupKey(face)) : await readBackup(text, $('#restore-pass').value);
    if (applyRestore(back, $('#restore-how').value)) { $('#restore-pass').value = ''; $('#restore-file').value = ''; $('#restore-name').textContent = 'Choose'; }
  } catch (err) { toast(faceError(err, 'the backup')); }
}
/** Other saved data take the place of these, on the device and on screen. */
function showData(next) {
  data = next; settleRooms();
  writeJSON(DATA_KEY, data);
  applyProfile(); renderProfileHeader(); buildFields(); buildMore(); buildCurves(); update(); clientsNow();
}
/** Put a backup's profiles in ("replace" asks first); true when done. */
function applyRestore(back, how) {
  if (how === 'replace' && !window.confirm(`Replace your ${data.profiles.length} profile(s) on this device with the ${back.profiles.length} in the backup?`)) return false;
  const next = restoreInto(data, back, how);
  if (!next.profiles.some((p) => p.id === next.current)) next.current = next.profiles[0].id;
  showData(next);
  toast(how === 'replace' ? `Restored ${back.profiles.length} profile(s) from the backup.` : `Added ${back.profiles.length} profile(s) from the backup.`);
  return true;
}
// ---------- Automatic backups (1.36.0): after changes, sealed with the Face ID backup key, the last 10 kept on this device ----------
let backupFace = null; // { key, copy, id } while the app is open after Face ID: the backups' key and the copies' (both from the lock's Face ID secret), and its passkey
let backupTimer = 0, lastBacked = '';
async function useFaceBackups({ id, prf2 }) {
  backupFace = { key: await backupKeyFrom(prf2), copy: await copyKeyFrom(prf2), id };
}
let faced = null; // { id, prf } of a face check made after the lock screen
/** One face check with one of the passkeys `ids` (none: any of this app's): for the backups, and it opens the shared GitHub token as well. */
async function faceNow(ids) { const r = await faceBoth(ids); faced = { id: r.id, prf: r.prf }; return r; }
/** That check, for the users file `text`; null where this way in needs the authenticator code, which only the lock screen and the notes ask for. */
const facedFor = (text) => (faced && !passkeyRecipients(text).some((r) => credOf(r) === faced.id && needsCode(text, r.id)) ? faced : null);
/** The passkey the person opens the app with, for a backup to a file or to GitHub: who came in with the passphrase is asked for it once. Null when their lock has none. */
async function lockPasskey() {
  if (!backupFace && lockRec?.passkey) { await useFaceBackups(await faceNow([lockRec.passkey.id])); renderAutoBackups(); }
  return backupFace;
}
// ---------- the person's own backup on GitHub (1.56.0; js/owncopy.js, js/copies.js) ----------
let copies = null, hereName = ''; // once loaded; what this device is called among the approved ones
/** The Studio of the person in, without its screens; null where nobody has used it on this device, unless `make`. */
async function studioHere(make = false, room = null) {
  if (!make && !(await indexedDB.databases()).some((d) => d.name === 'bodice-studio-data')) return null;
  return (await import('./studio/session.js')).session(studioCtx(), room);
}
async function ownCopy() {
  const { ownCopies } = await import('./owncopy.js');
  return (copies ??= ownCopies({ me: () => (lockRec && (backupFace || lockRec.passkey) ? { user: lockRec.id, passkey: backupFace?.id ?? lockRec.passkey.id, key: backupFace?.copy ?? null } : null), ask: () => lockPasskey().catch(saidOf('the copies')), face: () => faceNow([]).then(async (r) => ({ key: await copyKeyFrom(r.prf2) }), saidOf('the copies')),
    approved: () => approvedHere, token: githubToken, shared: () => sharedIn(notesText || publishedUsers), repo: async () => (await publisher()).repoOf(), data: () => data, put: showData, studio: studioHere, where: () => [hereName, users.length > 1 ? lockRec.name : ''].filter(Boolean).join(', '), version: VERSION, during, toast,
    quiet: () => !theMoment().busy && !touring, sheet: (id, open) => (open ? openSheet : closeSheet)(`#${id}`) }));
}
/** The backup key of passkey `id`: this session's, or one more Face ID with that passkey (a file from another device). */
async function faceBackupKey(id) {
  if (backupFace?.id === id) return backupFace.key;
  return backupKeyFrom((await faceBoth([id])).prf2);
}
/**
 * The organizations, without the Studio open (story 11.9): the Dressmaker's clients and the other devices brought together, soon after
 * the app is opened or unlocked, and after a change here. Once then, and each hour, the other organizations on this phone sync too, and
 * it looks whether somebody let it into one. Nothing is loaded for that before the first screen, and nobody is disturbed who types.
 */
let orgTimer = null, orgRun = null, typedAt = 0, lookedAt = 0;
const HOUR_MS = 3600000;
document.addEventListener('input', () => { typedAt = Date.now(); }, true);
/** Somebody types in the Dressmaker or the Designer; the Studio's forms keep what is half typed by themselves. */
const writing = () => !studioTab() && Date.now() - typedAt < 15000 && !!document.activeElement?.matches('input:not([type=checkbox]):not([type=radio]), select, textarea');
function orgSoon(ms = 20000) { clearTimeout(orgTimer); orgTimer = setTimeout(() => { orgRun ??= orgNow().finally(() => { orgRun = null; }); }, window.__orgMs ?? ms); } // one at a time: the next one comes with the next change
async function orgNow() {
  if (document.visibilityState !== 'visible' || !navigator.onLine || !$('#app-lock').hidden) return; // back on screen, online or unlocked it starts again
  if (writing()) { orgSoon(); return; }
  try {
    const due = approvedHere && Date.now() - lookedAt > HOUR_MS, S = await studioHere(due);
    if (!S) return;
    if (due) { await (await import('./studio/org-ui.js')).around(studioCtx()); lookedAt = Date.now(); } // without a connection: the next time
    if (S.place) await S.quiet();
  } catch { /* the Studio says so when it is opened */ }
}
function scheduleBackup() {
  if (!backupFace || !lockRec) return;
  clearTimeout(backupTimer);
  backupTimer = setTimeout(autoBackup, window.__backupMs ?? 30000); // a pause in the typing, not every key
  copies?.soon();
}
async function autoBackup() {
  const json = JSON.stringify(data);
  if (!backupFace || !lockRec || json === lastBacked) return;
  keepAutoBackup(lockRec.id, await makeFaceBackup(data, backupFace.key, backupFace.id));
  lastBacked = json;
  renderAutoBackups();
}
/** About › Backup: whether automatic backups are on, and the ones kept, each with Restore. */
function renderAutoBackups() {
  const list = lockRec ? autoBackups(lockRec.id) : [];
  $('#auto-backup-state').textContent = backupFace ? `On (Face ID): ${list.length} kept on this device` : 'Off: they need the app lock with Face ID';
  $('#auto-backup-save').disabled = !list.length;
  $('#auto-backup-list').replaceChildren(...list.map((b, i) => {
    const r = elem('button', [txt('Restore')], 'nav-text auto-restore');
    r.dataset.i = String(i); r.disabled = !backupFace;
    r.setAttribute('aria-label', `Restore the backup of ${new Date(b.at).toLocaleString()}`);
    return elem('div', [elem('span', [txt(new Date(b.at).toLocaleString())], 'cell-label'), r], 'cell');
  }));
}
function bindAppLock() {
  $('#search-q').addEventListener('input', (e) => searchNotes(e.target.value));
  $('#search-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); stepHit(e.shiftKey ? -1 : 1); } });
  $('#search-next').onclick = () => stepHit(1);
  $('#search-prev').onclick = () => stepHit(-1);
  $('#backup-go').onclick = backupNow;
  $('#restore-file').onchange = (e) => { $('#restore-name').textContent = e.target.files[0]?.name ?? 'Choose'; };
  $('#restore-go').onclick = restoreNow;
  $('#auto-backup-list').addEventListener('click', async (e) => {
    const b = e.target.closest('.auto-restore');
    if (!b) return;
    try { applyRestore(await readFaceBackup(autoBackups(lockRec.id)[Number(b.dataset.i)].text, backupFace?.key), $('#restore-how').value); } catch (err) { toast(err.message); }
  });
  $('#auto-backup-save').onclick = () => deliver(new Blob([autoBackups(lockRec.id)[0].text], { type: 'application/json' }), `basic-bodice-backup-${today()}.json`);
  segmented('#seg-lockafter', () => data.prefs.lockAfter, (v) => { data.prefs.lockAfter = Number(v); save(); });
  $('#btn-about').addEventListener('click', () => { $('#lock-setup').hidden = true; renderUsers(); renderAutoBackups(); renderOldPasskeys(); renderPublishing(); ownCopy().then((c) => c.draw()).catch(Boolean); if (users.length || $('#lock-app').checked) fetchLockIds(); });
  $('#gh-token-save').onclick = keepGitHubToken;
  $('#gh-token-unshare').onclick = unshareGitHubToken;
  $('#gh-token-forget').onclick = async () => {
    try { const P = await publisher(); P.forgetToken(lockRec?.id); toast('Token forgotten on this device. Revoke it on GitHub too if it is no longer needed.'); } catch { toast(NO_NET); }
    renderPublishing();
  };
  $('#vault-publish').onclick = async () => {
    $('#notes-msg').textContent = 'Publishing…';
    const why = await publishHere();
    await syncFaceId();
    $('#notes-msg').textContent = why ? `Not published: ${why}` : PUBLISHED;
  };
  $('#old-passkeys-go').onclick = forgetOldPasskeys;
  $('#lock-app').onchange = async (e) => {
    if (!e.target.checked && approvedHere) { e.target.checked = true; toast('This device is approved for the class notes, so the whole app stays locked.'); return; }
    if (!e.target.checked) {
      if (!lockRec) { $('#lock-setup').hidden = true; return; }
      if (users.length > 1 && !window.confirm('Open without a lock for you? Your profiles are then kept unencrypted on this device; the other users keep their locks.')) { e.target.checked = true; return; }
      toast(await disableLock()); renderUsers();
      return;
    }
    $('#lock-setup').hidden = false;
    $('#lock-name').closest('.cell').hidden = !!lockRec;
    await fetchLockIds(); // fetched now, so the tap on Turn on goes straight to Face ID
  };
  $('#lock-enable').onclick = async () => {
    const passphrase = $('#lock-new-pass').value, pin = $('#lock-new-pin').value;
    try {
      if (passphrase && passphrase.length < 8) throw new RangeError('Use a lock passphrase of at least 8 characters, or leave it empty to use Face ID only.');
      const face = await faceForLock();
      checkLockPass(passphrase, face);
      toast(await enableLock(passphrase, face, $('#lock-name').value, face ? pin : ''));
      $('#lock-new-pass').value = ''; $('#lock-new-pin').value = ''; $('#lock-name').value = ''; $('#lock-setup').hidden = true;
      renderUsers();
    } catch (err) { toast(err.message); }
  };
  $('#user-add').onclick = async () => {
    const passphrase = $('#user-pass').value, name = cleanUserName($('#user-name').value);
    if (users.some((u) => u.name.toLowerCase() === name.toLowerCase())) { toast(`There is already a user called ${name}.`); return; }
    try {
      const face = await faceForLock(); checkLockPass(passphrase, face);
      const entry = { id: newUserId(), name, ...(await makeLock(JSON.stringify(defaultData()), { passphrase, face })).record }; // their own empty profiles, locked
      users = [...users, entry]; saveUsers();
      $('#user-pass').value = ''; $('#user-name').value = '';
      renderUsers();
      toast(`Added ${name}. To use it, tap Switch user.`);
    } catch (err) { toast(err.message); }
  };
  // Edit a user: anyone's name; for yourself also your passphrase and whether Face ID opens the app.
  let ueId = null;
  const ueClose = () => { ueId = null; $('#user-edit').hidden = true; $('#ue-pass').value = ''; };
  $('#ue-cancel').onclick = ueClose;
  $('#ue-save').onclick = async () => {
    const u = users.find((x) => x.id === ueId);
    if (!u) { ueClose(); return; }
    const name = cleanUserName($('#ue-name').value, u.name), mine = u.id === lockRec?.id, whole = mine && !isOpenUser(u);
    if (users.some((x) => x.id !== u.id && x.name.toLowerCase() === name.toLowerCase())) { toast(`There is already a user called ${name}.`); return; }
    try {
      await lockWrites;
      let patch = { name };
      if (whole && $('#ue-pass').value) patch = { ...patch, ...(await rewrapPass(curK, $('#ue-pass').value)) };
      if (whole && !$('#ue-face').checked && u.passkey && !u.pass && !patch.pass) throw new Error('Set a passphrase first: without Face ID it is your only way in.');
      if (whole && $('#ue-face').checked && !u.passkey) {
        await fetchLockIds();
        if (!lockIds.length || !(await faceIdAvailable())) throw new Error('This device is not approved for Face ID in the class notes.');
        const f = await faceBoth(lockIds);
        patch.passkey = { id: f.id, ...(await wrapKey(f.prf2, curK)) };
      }
      users = users.map((x) => (x.id === u.id ? { ...(whole && !$('#ue-face').checked ? (({ passkey: _k, ...r }) => r)(x) : x), ...patch } : x)); // eslint-disable-line no-unused-vars
      if (mine) lockRec = users.find((x) => x.id === u.id);
      saveUsers(); ueClose(); renderUsers();
      toast(`Saved ${name}.`);
    } catch (err) { toast(faceError(err)); }
  };
  $('#users-list').addEventListener('click', (e) => {
    const ed = e.target.closest('.user-edit');
    if (ed) {
      const u = users.find((x) => x.id === ed.dataset.id), mine = u.id === lockRec?.id;
      ueId = u.id; $('#user-edit-title').textContent = `Edit ${u.name}`; $('#ue-name').value = u.name;
      $('#ue-mine').hidden = !mine || isOpenUser(u); $('#ue-face').checked = !!u.passkey; $('#ue-pass').value = '';
      $('#user-edit').hidden = false; $('#ue-name').focus();
      return;
    }
    const b = e.target.closest('.user-remove');
    if (!b) return;
    const u = users.find((x) => x.id === b.dataset.id);
    if (!window.confirm(`Remove ${u.name} and their saved measurements on this device? This cannot be undone.`)) return;
    users = users.filter((x) => x.id !== u.id); saveUsers(); dropAutoBackups(u.id); import('./owncopy.js').then((m) => m.dropCopies(u.id)).catch(Boolean);
    publisher().then((P) => { P.forgetToken(u.id); P.forgetToken(sharedSlot(u.id)); }).catch(Boolean); // offline before first use: the token stays, but it opened only with their lock key, now gone
    renderUsers();
    toast(`Removed ${u.name}.`);
  });
  $('#user-switch').onclick = () => leaveApp(); // back to the lock screen; nothing stays open
}
/** Start: the who-are-you screen when needed; a lone notes-only user goes straight in. */
/** At startup: the approved devices (users file; offline its stored copy) and this device's own usable ones. */
async function bootApprovals() {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000); // a slow network does not hold the app back
  try {
    const res = await fetch(USERS_URL, { cache: 'no-cache', signal: ctl.signal });
    const raw = res.ok ? await res.text() : '', text = withRebound(raw); // a restore here, not yet published, counts already
    // Only an approval bound to this device (its device ID), or a request registered here, makes this device "approved":
    // an older synced entry with no device ID could be any device's, and must not lock out a visitor.
    const here = (await deviceKey()).id;
    const mine = passkeyRecipients(text).filter((r) => r.kind !== 'key' && !r.server && (r.dev ? r.dev === here : !!r.epk && regHere(credOf(r))));
    const any = passkeyRecipients(text).some((r) => r.kind !== 'key');
    if (any) writeJSON(GATED_KEY, true); // devices are approved: from now on an unregistered copy of the app opens only to register
    return { text, raw, mine, gated: any || readJSON(GATED_KEY) === true };
  } catch { return { text: '', mine: [], gated: readJSON(GATED_KEY) === true }; } finally { clearTimeout(t); }
}
const GATED_KEY = 'bodice.gated.v1'; // devices are approved for this app: kept so an offline start stays locked too
let publishedUsers = ''; // the users file as fetched at startup
/** About › Older passkeys: how many the notes retired, and the button that asks Passwords to remove them (on confirm). */
/** About › Publishing: whether a token is kept for the person in, or shared with every approved device (never shown again). */
function renderPublishing() {
  const kept = !!lockRec && tokenKept(lockRec.id), shared = sharedIn(publishedUsers);
  $('#gh-token-forget').hidden = !kept;
  $('#gh-token-unshare').hidden = !shared;
  $('#gh-token-state').textContent = [shared ? 'A token is shared with every approved device (in the users file, encrypted): changes publish themselves on each.' : '',
    kept ? 'Your own token is kept here, encrypted: changes to the users file publish themselves.' : !tokenOwner() ? 'To keep a token for you only, turn the app lock on: it is kept under your lock.' : '',
    !shared && !kept ? 'No token here: changes are downloaded and sent to be published.' : ''].filter(Boolean).join(' ');
}
async function keepGitHubToken() {
  const typed = $('#gh-token').value;
  $('#gh-token').value = ''; // never left in the page
  try { const r = await (await publisher()).keepToken(typed, { share: $('#gh-token-share').checked, owner: tokenOwner(), users: usersAndKey }); published(r); toast(r.msg); } catch (e) { toast(e instanceof TypeError ? NO_NET : e.message); }
  renderPublishing();
}
/** A users file just published from About (shared or no longer): the notes, when open, go on from it. */
function published({ file, open }) {
  if (!file) return;
  publishedUsers = file;
  if (open) { notesText = file; notesBase = file; notesPending = false; }
}
/**
 * The users file and the notes' data key for a change made outside Class notes: the notes' own while they are open, else
 * the file fetched, with the key kept this session or opened with Face ID.
 */
async function usersAndKey() {
  if (notesKey && notesParts) return { text: notesText, base: notesBase, key: notesKey, open: true };
  const res = await fetch(USERS_URL, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Could not load the users file (error ${res.status}).`);
  const raw = await res.text(), text = withRebound(raw);
  return { text, base: raw, key: sessionKey()?.key ?? (await unlockWithFaceId(text)).key };
}
async function unshareGitHubToken() {
  try { const P = await publisher(); published(await P.setShared(null, { owner: tokenOwner(), users: usersAndKey })); if (lockRec) P.forgetToken(sharedSlot(lockRec.id)); toast('The token is no longer shared. Revoke it on GitHub too if it is no longer needed.'); } catch (e) { toast(e instanceof TypeError ? NO_NET : e.message); }
  renderPublishing();
}
/**
 * After a Face ID unlock (1.43.0): this device's own fixes to the users file, published by themselves (js/publish.js
 * fixUsers): its approval moved to its new device ID after a restore, and a restore copy without a PIN. Quiet unless a
 * move could not be published; tried again at the next unlock.
 */
async function maintainUsers({ raw }, face) {
  if (!raw) return; // offline
  const start = withRebound(raw), moved = start !== raw; // a restore just made here is in it
  try {
    const file = await (await publisher()).fixUsers(start, raw, face, tokenOwner());
    if (file) publishedUsers = file;
    if (file && moved) toast('This device\'s approval moved to its new device ID and was published.');
  } catch (e) { if (moved) toast(`This device's approval moved here but is not published yet: ${e instanceof TypeError ? NO_NET : e.message}`); }
}
function renderOldPasskeys() {
  const n = retiredCreds(publishedUsers).length;
  $('#old-passkeys').hidden = !n;
  $('#old-passkeys-count').textContent = String(n);
}
async function forgetOldPasskeys() {
  const keep = users.map((u) => u.passkey?.id).filter(Boolean); // an app lock here still opens with it: never removed
  if (!canForgetPasskeys()) { toast('This browser cannot remove passkeys: delete the older ones in Settings › Passwords (iOS 26 can do it from here).'); return; }
  if (!window.confirm('Remove the passkeys this app no longer uses from Passwords? They go from every device with the same iCloud Keychain. A passkey an app lock on this device still uses is kept.')) return;
  const { asked, kept } = await forgetRetired(publishedUsers, keep);
  toast(`Asked Passwords to remove ${asked} older passkey${asked === 1 ? '' : 's'}.${kept ? ` ${kept} kept: an app lock here still uses it; it goes after you lock the app with your current passkey.` : ''}`);
}
const REBOUND_KEY = 'bodice.rebound.v1'; // { [replaced entry id]: entry bound here }: a restore (Face ID + PIN) not yet published
/**
 * The users file with this device's restored entries in place of the entries they replace, until it is published with
 * them (then they are forgotten here). An entry removed from the file meanwhile is not brought back.
 */
function withRebound(text) {
  const kept = readJSON(REBOUND_KEY);
  if (!kept || !text) return text;
  try {
    const o = JSON.parse(text), left = {};
    let changed = false;
    for (const [old, entry] of Object.entries(kept)) {
      if (o.recipients.some((r) => r.type === 'passkey' && r.dev === entry.dev)) continue; // published: nothing to keep
      const at = o.recipients.findIndex((r) => r.id === old);
      if (at < 0) continue; // removed meanwhile
      o.recipients[at] = entry; left[old] = entry; changed = true;
    }
    if (Object.keys(left).length) writeJSON(REBOUND_KEY, left); else removeKey(REBOUND_KEY);
    return changed ? JSON.stringify(o) : text;
  } catch { return text; }
}
async function boot() {
  followUpdates(); // before the lock screen: a new version starts there, with nothing open yet
  users = loadUsers(readJSON, (list) => { writeJSON(USERS_KEY, { v: 1, users: list }); removeKey(LOCK_KEY); });
  const approvals = await bootApprovals();
  approvedHere = approvals.mine.length > 0; hereName = approvals.mine[0]?.name ?? '';
  publishedUsers = approvals.text; // About › Older passkeys
  if (approvals.gated && !approvedHere) await appLock(approvals, { register: true }); // not registered: only Register (1.39.1)
  else if (needsLockScreen(users) || approvedHere) await appLock(approvals);
  else if (users.length) await enterAs(users[0], null, null);
  if (!document.body.classList.contains('lock-open')) { document.body.classList.remove('app-locked'); $('#app-lock').hidden = true; } // no lock here: the lock index.html draws first goes
  if (state.style) styleLib = await loadStyles().catch(() => { styleFailed = true; return null; }); // a saved style: its code first, so the first draw fits
  init();
  bindAppLock();
  bindBook();
  bind3D();
  setTimeout(() => ownCopy().then((c) => c.soon()).catch(Boolean), 2000); // after the first screen; what it is for waits longer still
  orgSoon(4000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') orgSoon(1500); });
  window.addEventListener('online', () => orgSoon(1500));
}
boot();
