// A colour picker in sRGB with alpha: a saturation-value square, hue and alpha sliders, `#RRGGBBAA` and `rgba()` fields,
// and presets. Every control is a labelled input, so it works with a keyboard and VoiceOver; the square is a quicker way
// to do the same with a finger. (iOS's own colour input has no alpha.) Values are '#rrggbbaa', lower case.

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const hex2 = (n) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, '0');

/** { r, g, b (0..255), a (0..1) } -> '#rrggbbaa'. */
export const toHex = ({ r, g, b, a = 1 }) => `#${hex2(r)}${hex2(g)}${hex2(b)}${hex2(a * 255)}`;

/**
 * A colour typed in any of '#rgb', '#rgba', '#rrggbb', '#rrggbbaa', 'rgb(r, g, b)', 'rgba(r, g, b, a)' (a as 0..1 or a
 * percentage; spaces or commas; a slash before alpha) -> { r, g, b, a }, or null when it is not a colour.
 */
export function parseColor(text) {
  const s = String(text ?? '').trim().toLowerCase();
  let m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s);
  if (m) {
    let h = m[1];
    if (h.length <= 4) h = [...h].map((c) => c + c).join('');
    const n = (i) => parseInt(h.slice(i, i + 2), 16);
    return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) / 255 : 1 };
  }
  m = /^rgba?\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(s);
  if (!m) return null;
  const ch = (v) => (v.endsWith('%') ? (parseFloat(v) / 100) * 255 : parseFloat(v));
  const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
  const c = { r: ch(m[1]), g: ch(m[2]), b: ch(m[3]), a };
  return [c.r, c.g, c.b].every((v) => v <= 255) && a <= 1 ? { r: Math.round(c.r), g: Math.round(c.g), b: Math.round(c.b), a: Math.round(a * 1000) / 1000 } : null;
}
/** The colour as CSS rgba(), alpha to 2 decimals. */
export const toRgbaText = ({ r, g, b, a = 1 }) => `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${Math.round(a * 100) / 100})`;

/** RGB (0..255) -> HSV (h 0..360, s and v 0..1), and back. */
export function rgbToHsv({ r, g, b }) {
  const R = r / 255, G = g / 255, B = b / 255, max = Math.max(R, G, B), d = max - Math.min(R, G, B);
  const h = !d ? 0 : max === R ? ((G - B) / d + 6) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return { h: h * 60, s: max ? d / max : 0, v: max };
}
export function hsvToRgb({ h, s, v }) {
  const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return { r: Math.round(f(5) * 255), g: Math.round(f(3) * 255), b: Math.round(f(1) * 255) };
}

/**
 * A picker in `host`. `onChange(hex)` on every change. Returns { set(hex), value() }.
 * `label` names it for VoiceOver (e.g. "Fabric colour"); `presets` are '#rrggbbaa' values.
 */
export function createColorPicker(host, { value = '#808080ff', onChange = null, label = 'Colour', presets = [] } = {}) {
  const el = (tag, props = {}, kids = []) => { const e = document.createElement(tag); Object.assign(e, props); e.append(...kids); return e; };
  const uid = `cp${Math.random().toString(36).slice(2, 8)}`;
  const square = el('canvas', { className: 'cp-square', width: 240, height: 140 });
  square.setAttribute('aria-hidden', 'true'); // the S and V sliders below do the same for keyboard and VoiceOver
  const slider = (name, max, step) => {
    const input = el('input', { type: 'range', min: 0, max, step, id: `${uid}-${name}`, className: `cp-${name}` });
    return [el('label', { htmlFor: input.id, textContent: name.toUpperCase() === 'A' ? 'Opacity' : { h: 'Hue', s: 'Saturation', v: 'Brightness' }[name] }), input];
  };
  const [lh, h] = slider('h', 360, 1), [ls, sat] = slider('s', 100, 1), [lv, val] = slider('v', 100, 1), [la, alpha] = slider('a', 100, 1);
  const hex = el('input', { type: 'text', id: `${uid}-hex`, className: 'cp-hex', autocomplete: 'off', spellcheck: false, inputMode: 'text' });
  const rgbaText = el('input', { type: 'text', id: `${uid}-rgba`, className: 'cp-rgba', autocomplete: 'off', spellcheck: false });
  const swatch = el('span', { className: 'cp-swatch' }); swatch.setAttribute('aria-hidden', 'true');
  const status = el('span', { className: 'sr-only' }); status.setAttribute('role', 'status');
  const presetsRow = el('div', { className: 'cp-presets' }, presets.map((p) => {
    const b = el('button', { type: 'button', className: 'cp-preset', value: p }); b.setAttribute('aria-label', `${label}: ${p}`);
    b.style.setProperty('--c', p); return b;
  }));
  const group = el('div', { className: 'cp' }, [square,
    el('div', { className: 'cp-sliders' }, [lh, h, ls, sat, lv, val, la, alpha]),
    el('div', { className: 'cp-fields' }, [swatch, el('label', { htmlFor: hex.id, textContent: 'Hex (RRGGBBAA)' }), hex, el('label', { htmlFor: rgbaText.id, textContent: 'rgba()' }), rgbaText]),
    presetsRow, status]);
  group.setAttribute('role', 'group'); group.setAttribute('aria-label', label);
  host.replaceChildren(group);

  let hsv = { h: 0, s: 0, v: 0.5 }, a = 1;
  const current = () => toHex({ ...hsvToRgb(hsv), a });
  const paint = () => { // the square: white to the hue across, black down; a ring where the colour is
    const g = square.getContext('2d'), { width: W, height: H } = square;
    const across = g.createLinearGradient(0, 0, W, 0); across.addColorStop(0, '#fff'); across.addColorStop(1, toHex({ ...hsvToRgb({ h: hsv.h, s: 1, v: 1 }), a: 1 }).slice(0, 7));
    g.fillStyle = across; g.fillRect(0, 0, W, H);
    const down = g.createLinearGradient(0, 0, 0, H); down.addColorStop(0, 'rgba(0,0,0,0)'); down.addColorStop(1, '#000');
    g.fillStyle = down; g.fillRect(0, 0, W, H);
    g.strokeStyle = hsv.v > 0.5 ? '#000' : '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(hsv.s * W, (1 - hsv.v) * H, 7, 0, Math.PI * 2); g.stroke();
  };
  const show = (except) => {
    const c = { ...hsvToRgb(hsv), a }, x = current();
    if (except !== h) h.value = Math.round(hsv.h);
    if (except !== sat) sat.value = Math.round(hsv.s * 100);
    if (except !== val) val.value = Math.round(hsv.v * 100);
    if (except !== alpha) alpha.value = Math.round(a * 100);
    if (except !== hex) hex.value = x.toUpperCase();
    if (except !== rgbaText) rgbaText.value = toRgbaText(c);
    swatch.style.setProperty('--c', x);
    status.textContent = `${label} ${toRgbaText(c)}`;
    paint();
  };
  const changed = (except) => { show(except); onChange?.(current()); };
  const set = (text) => {
    const c = parseColor(text);
    if (!c) return false;
    hsv = rgbToHsv(c); a = c.a; show();
    return true;
  };
  h.oninput = () => { hsv = { ...hsv, h: +h.value }; changed(h); };
  sat.oninput = () => { hsv = { ...hsv, s: sat.value / 100 }; changed(sat); };
  val.oninput = () => { hsv = { ...hsv, v: val.value / 100 }; changed(val); };
  alpha.oninput = () => { a = alpha.value / 100; changed(alpha); };
  for (const f of [hex, rgbaText]) {
    f.oninput = () => { const c = parseColor(f.value); f.toggleAttribute('aria-invalid', !c); if (c) { hsv = rgbToHsv(c); a = c.a; changed(f); } };
    f.onblur = () => { f.removeAttribute('aria-invalid'); show(); };
  }
  presetsRow.onclick = (e) => { const b = e.target.closest('.cp-preset'); if (b && set(b.value)) onChange?.(current()); };
  const pick = (e) => {
    const r = square.getBoundingClientRect();
    hsv = { ...hsv, s: clamp((e.clientX - r.left) / r.width, 0, 1), v: clamp(1 - (e.clientY - r.top) / r.height, 0, 1) };
    changed();
  };
  square.onpointerdown = (e) => { square.setPointerCapture?.(e.pointerId); pick(e); square.onpointermove = pick; };
  square.onpointerup = () => { square.onpointermove = null; };
  set(value);
  return { set, value: current };
}
