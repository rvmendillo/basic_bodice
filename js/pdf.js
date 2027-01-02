// Minimal vector PDF writer for the pattern ops (no dependencies).
// 72 pt = 1 inch, so 1:1 output is exact when printed at 100% / "Actual size".

import { contentBounds, textWidth, printable, winCode, withLabelsPlaced } from './draw.js';
import { BRAND, LOGO_BODY } from './brand.js';

export const PAGE = { letter: [612, 792], a4: [595.28, 841.89] };
export const PDF_TEXT_IN = 0.18; // label height in pattern inches, in every PDF
const MARGIN = 36; // 0.5" printable-area margin

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255).toFixed(3)).join(' ');
}
/** A string in a PDF; a letter past ASCII is written by its code, so the file itself stays ASCII. */
const pdfStr = (s) => `(${[...printable(s)].map((ch) => (ch > '\x7e' ? `\\${winCode(ch).toString(8)}` : /[\\()]/.test(ch) ? `\\${ch}` : ch)).join('')})`;
const n = (v) => v.toFixed(2);

const plain = (x, y, size, str, bold, color) => `BT ${rgb(color)} rg /${bold === 'serif' ? 'F3' : bold ? 'F2' : 'F1'} ${n(size)} Tf ${n(x)} ${n(y)} Td ${pdfStr(str)} Tj ET\n`;
/**
 * Text at (x, y) in points; size in pt; bold; color hex. The PDF's Helvetica (WinAnsi) has no peso sign, so ₱ is drawn:
 * a P with its two strokes, the width of a P (never a "?" or a missing-glyph box).
 */
function text(x, y, size, str, bold = false, color = '#000000') {
  if (!String(str).includes('₱')) return plain(x, y, size, str, bold, color);
  let out = '', cx = x;
  for (const part of String(str).split(/(₱)/)) {
    if (!part) continue;
    if (part === '₱') {
      const w = textWidth('P', size, bold), lw = size * (bold ? 0.09 : 0.06);
      out += plain(cx, y, size, 'P', bold, color);
      for (const h of [0.5, 0.62]) out += `${rgb(color)} RG ${n(lw)} w ${n(cx - size * 0.08)} ${n(y + size * h)} m ${n(cx + w * 0.92)} ${n(y + size * h)} l S\n`;
      cx += w;
    } else { out += plain(cx, y, size, part, bold, color); cx += textWidth(part, size, bold); }
  }
  return out;
}
/** Brand mark: blue rounded tile with the white bodice, `sz` points square, lower-left corner at (x, y). */
export function logo(x, y, sz) {
  const k = sz / 100, X = (v) => n(x + v * k), Y = (v) => n(y + sz - v * k);
  const r = 22 * k, q = r * 0.4477; // rounded rectangle from four cubic corners
  let c = `${rgb(BRAND.blue)} rg ${n(x + r)} ${n(y)} m ${n(x + sz - r)} ${n(y)} l ${n(x + sz - q)} ${n(y)} ${n(x + sz)} ${n(y + q)} ${n(x + sz)} ${n(y + r)} c `
    + `${n(x + sz)} ${n(y + sz - r)} l ${n(x + sz)} ${n(y + sz - q)} ${n(x + sz - q)} ${n(y + sz)} ${n(x + sz - r)} ${n(y + sz)} c `
    + `${n(x + r)} ${n(y + sz)} l ${n(x + q)} ${n(y + sz)} ${n(x)} ${n(y + sz - q)} ${n(x)} ${n(y + sz - r)} c `
    + `${n(x)} ${n(y + r)} l ${n(x)} ${n(y + q)} ${n(x + q)} ${n(y)} ${n(x + r)} ${n(y)} c f\n1 1 1 rg `;
  for (const [cmd, ...v] of LOGO_BODY) {
    if (cmd === 'Z') c += 'h ';
    else if (cmd === 'C') c += `${X(v[0])} ${Y(v[1])} ${X(v[2])} ${Y(v[3])} ${X(v[4])} ${Y(v[5])} c `;
    else c += `${X(v[0])} ${Y(v[1])} ${cmd === 'M' ? 'm' : 'l'} `;
  }
  return c + 'f\n';
}
let version = '';
/** The app's version, for the small print of a page. Told, not imported: a new number alone would otherwise make a new file of this one and of all that use it. */
export const printedBy = (v) => { version = v; };
const brandLine = () => `${BRAND.name} ${version}`.trim();

/** Font size that fits `str` in `maxW` points, at most `size`. */
const fitSize = (str, size, maxW, bold) => Math.min(size, maxW / textWidth(str, 1, bold));

/** Render ops into a PDF content stream. map(x,y)->[px,py] in points; s = points per pattern inch;
 *  textIn = label height in pattern inches. */
function opsToStream(ops, map, s, textIn = PDF_TEXT_IN) {
  const out = [];
  for (const op of ops) {
    if (op.t === 'path') {
      out.push(`${rgb(op.stroke)} RG ${n(Math.max(0.35, op.width * s / 72 * 0.9))} w 1 J 1 j ${op.dash ? `[${n(s * 0.06)} ${n(s * 0.045)}] 0 d` : '[] 0 d'}`);
      const parts = op.d.map((seg) => {
        if (seg.M) { const [x, y] = map(seg.M.x, seg.M.y); return `${n(x)} ${n(y)} m`; }
        if (seg.L) { const [x, y] = map(seg.L.x, seg.L.y); return `${n(x)} ${n(y)} l`; }
        return seg.C.map((q) => map(q.x, q.y).map(n).join(' ')).join(' ') + ' c';
      });
      out.push(parts.join(' ') + ' S');
    } else if (op.t === 'dot') {
      const [x, y] = map(op.x, op.y); const r = Math.max(0.8, s * 0.035);
      out.push(`${rgb(op.color)} rg ${n(x - r)} ${n(y - r)} ${n(2 * r)} ${n(2 * r)} re f`);
    } else if (op.t === 'text') {
      const size = textIn * s;
      const [x, y] = map(op.x + op.dx * textIn, op.y + op.dy * textIn);
      const w = textWidth(op.text, size, op.bold);
      const ax = op.anchor === 'end' ? x - w : op.anchor === 'middle' ? x - w / 2 : x;
      out.push(text(ax, y, size, op.text, op.bold, op.color).trimEnd());
    }
  }
  return out.join('\n') + '\n';
}

/** pages: [{ size: [W, H], content }] -> PDF file as a binary string (all text is ASCII). */
export function assemble(pages) {
  const objs = [];
  const add = (s) => { objs.push(s); return objs.length; };
  const catalog = add(null);
  const pagesObj = add(null);
  const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const f3 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>');
  const kids = [];
  for (const pg of pages) {
    const c = add(`<< /Length ${pg.content.length} >>\nstream\n${pg.content}\nendstream`);
    // images (JPEG bytes as a binary string): /Im1, /Im2 … in the page's content
    const ims = (pg.images ?? []).map((im, i) => `/Im${i + 1} ${add(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.jpeg.length} >>\nstream\n${im.jpeg}\nendstream`)} 0 R`);
    kids.push(add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${n(pg.size[0])} ${n(pg.size[1])}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R /F3 ${f3} 0 R >>${ims.length ? ` /XObject << ${ims.join(' ')} >>` : ''} >> /Contents ${c} 0 R >>`));
  }
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R /ViewerPreferences << /PrintScaling /None >> >>`;
  objs[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  let pdf = '%PDF-1.4\n';
  const offs = [];
  objs.forEach((o, i) => { offs.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return pdf;
}

/** Labels laid out at text height textIn, and the bounds of the result. */
function prepare(ops, textIn = PDF_TEXT_IN) {
  const placed = withLabelsPlaced(ops, textIn);
  return { ops: placed, b: contentBounds(placed, textIn, 0.3) };
}
export const patternBounds = (ops, textIn = PDF_TEXT_IN) => prepare(ops, textIn).b;
const MIN_FIT_LABEL_PT = 6;

// ---------------- one page, scaled to fit ----------------
/** One page with the whole pattern scaled to fit, in whichever orientation gives the larger scale. */
export function fitPage(ops, title, size = 'letter', summaryLines = [], { sale = false } = {}) {
  const m = 30, head = 36;
  const [pw, ph] = PAGE[size];
  const choose = (b) => {
    const bw = b.maxX - b.minX, bh = b.maxY - b.minY;
    const plan = (W, H, cols) => {
      const rows = Math.ceil(summaryLines.length / cols);
      const foot = rows ? rows * 12 + 10 : 0;
      const s = Math.min((W - 2 * m) / bw, (H - 2 * m - head - foot) / bh);
      return { W, H, cols, foot, s, bw, bh };
    };
    const portrait = plan(pw, ph, 2), landscape = plan(ph, pw, 3);
    return landscape.s > portrait.s ? landscape : portrait;
  };
  // Labels at least MIN_FIT_LABEL_PT on paper: their size in pattern inches depends on the scale, which depends on them.
  let textIn = PDF_TEXT_IN, prep, pick;
  for (let k = 0; k < 10; k++) {
    prep = prepare(ops, textIn);
    pick = choose(prep.b);
    if (textIn * pick.s >= MIN_FIT_LABEL_PT - 1e-9) break;
    textIn = Math.max(PDF_TEXT_IN, MIN_FIT_LABEL_PT / pick.s) * 1.002; // a hair over, so the fixed point lands at or above the minimum
  }
  const { b, ops: placed } = prep;
  const { W, H, cols, foot, s, bw, bh } = pick;
  const ox = m + ((W - 2 * m) - bw * s) / 2;
  const oy = m + foot + ((H - 2 * m - head - foot) - bh * s) / 2;
  const map = (x, y) => [ox + (x - b.minX) * s, oy + (y - b.minY) * s];
  let c = opsToStream(placed, map, s, textIn);
  if (!sale) { // For sale: only the lines and the size line drawn on the pattern
    c += logo(m, H - m - 20, 20);
    c += text(m + 28, H - m - 14, fitSize(title, 14, W - 2 * m - 28, true), title, true);
    c += text(W - m - textWidth(brandLine(), 7), m - 18, 7, brandLine(), false, '#8e8e93');
    c += text(m, H - m - 28, 8, `Scaled to fit: ${(s / 72 * 100).toFixed(1)}% of full size. For a full-size pattern use the 1:1 tiled PDF.`);
  }
  const colW = (W - 2 * m) / cols;
  summaryLines.forEach((l, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    c += text(m + col * colW, m + foot - 12 - row * 12, fitSize(l, 8, colW - 6, false), l);
  });
  return { size: [W, H], content: c, scale: s / 72, labelPt: textIn * s };
}

export function pdfFit(ops, title, size = 'letter', summaryLines = []) {
  return assemble([fitPage(ops, title, size, summaryLines)]);
}

// ---------------- full size (1:1), tiled ----------------
const rowName = (r) => (r < 26 ? String.fromCharCode(65 + r) : `R${r + 1}`);
export const tileName = (r, c) => `${rowName(r)}${c + 1}`;

/** Grid of printable tiles covering `b` (inches) at 1:1; picks the orientation with fewer pages (portrait on a tie). */
export function tilePlan(b, size = 'letter') {
  const [pw, ph] = PAGE[size];
  const w = b.maxX - b.minX, h = b.maxY - b.minY;
  const opt = (W, H, orientation) => {
    const tw = (W - 2 * MARGIN) / 72, th = (H - 2 * MARGIN) / 72;
    const cols = Math.ceil(w / tw - 1e-9), rows = Math.ceil(h / th - 1e-9);
    return { W, H, orientation, tw, th, cols, rows, tiles: rows * cols, w, h };
  };
  const p = opt(pw, ph, 'portrait'), l = opt(ph, pw, 'landscape');
  return l.tiles < p.tiles ? l : p;
}

/** Cover page (instructions, test square, assembly map) followed by the 1:1 tiles. */
export function tiledPages(rawOps, title, size = 'letter', { sale = false } = {}) {
  const { ops, b } = prepare(rawOps);
  const plan = tilePlan(b, size);
  const { W, H, tw, th, rows, cols } = plan;
  const pages = [];

  // --- cover (portrait) ---
  const [CW, CH] = PAGE[size];
  const m = 48;
  let y = CH - m;
  let c = '';
  if (!sale) {
    c += logo(m, y - 30, 30);
    c += text(m + 40, y - 13, 12, BRAND.name, true, BRAND.blue);
    c += text(m + 40, y - 27, 9, BRAND.tagline, false, '#8e8e93');
    y -= 44;
  }
  const fs = fitSize(title, 16, CW - 2 * m, true);
  c += text(m, (y -= fs), fs, title, true);
  const info = `Full-size pattern: ${plan.w.toFixed(1)} x ${plan.h.toFixed(1)} in on ${plan.tiles} ${plan.orientation} pages (${rows} rows x ${cols} columns), plus this cover.`;
  for (const ln of wrapText(info, 10, CW - 2 * m)) c += text(m, (y -= 14), 10, ln);
  y -= 8;
  const steps = [
    ['1.', 'Print every page at 100% / "Actual size". Turn off "Fit to page" or "Scale to fit".'],
    ['2.', 'Measure the test square below. It must be exactly 1 inch on each side; if it is not, check the print settings and print again.'],
    ['3.', 'Trim each page on its dashed line.'],
    ['4.', 'Lay the pages out as in the map below, A1 at the top left. Match the half-diamonds on the edges, butt the edges so the lines meet, and tape.'],
  ];
  for (const [num, s] of steps) {
    wrapText(s, 10, CW - 2 * m - 16, false).forEach((ln, i) => {
      y -= 13;
      if (i === 0) c += text(m, y, 10, num);
      c += text(m + 16, y, 10, ln);
    });
  }
  y -= 18;
  c += `0 0 0 RG 1 w [] 0 d ${n(m)} ${n(y - 72)} 72 72 re S\n`;
  c += text(m + 84, y - 30, 10, '1 inch test square', true);
  c += text(m + 84, y - 44, 9, 'Measure it before you cut or tape.');
  y -= 72 + 28;
  c += text(m, (y -= 12), 11, 'Assembly map', true);
  y -= 10;
  // map: the whole pattern with the tile grid over it
  const gw = cols * tw, gh = rows * th; // grid size in inches (>= pattern)
  const ms = Math.min((CW - 2 * m) / gw, (y - m) / gh);
  const mx = m + ((CW - 2 * m) - gw * ms) / 2, myTop = y;
  const mapPt = (px, py) => [mx + (px - b.minX) * ms, myTop - (b.maxY - py) * ms];
  c += opsToStream(ops.filter((op) => op.t !== 'text'), mapPt, ms);
  c += '0.55 0.55 0.55 RG 0.6 w [] 0 d\n';
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const x0 = mx + k * tw * ms, y0 = myTop - (r + 1) * th * ms;
      c += `${n(x0)} ${n(y0)} ${n(tw * ms)} ${n(th * ms)} re S\n`;
      const name = tileName(r, k);
      const tsz = Math.min(18, th * ms * 0.3);
      c += text(x0 + (tw * ms - textWidth(name, tsz, true)) / 2, y0 + th * ms / 2 - tsz / 3, tsz, name, true, '#8e8e93');
    }
  }
  pages.push({ size: [CW, CH], content: c });

  // --- tiles ---
  const total = rows * cols;
  const pw = W - 2 * MARGIN, ph = H - 2 * MARGIN;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const x0 = b.minX + k * tw;
      const yTop = b.maxY - r * th;
      const map = (x, yy) => [MARGIN + (x - x0) * 72, H - MARGIN - (yTop - yy) * 72];
      let t = `q ${MARGIN} ${MARGIN} ${n(pw)} ${n(ph)} re W n\n${opsToStream(ops, map, 72)}Q\n`;
      // trim line
      t += `0.6 0.6 0.6 RG 0.5 w [3 3] 0 d ${MARGIN} ${MARGIN} ${n(pw)} ${n(ph)} re S\n[] 0 d\n`;
      // half-diamond alignment marks on edges shared with a neighbour; they make whole diamonds when butted
      const tri = (ax, ay, bx, by, cx, cy) => `0.35 0.35 0.35 rg ${n(ax)} ${n(ay)} m ${n(bx)} ${n(by)} l ${n(cx)} ${n(cy)} l f\n`;
      const cxm = MARGIN + pw / 2, cym = MARGIN + ph / 2, d = 7;
      if (k + 1 < cols) t += tri(W - MARGIN, cym - d, W - MARGIN, cym + d, W - MARGIN - d, cym);
      if (k > 0) t += tri(MARGIN, cym - d, MARGIN, cym + d, MARGIN + d, cym);
      if (r > 0) t += tri(cxm - d, H - MARGIN, cxm + d, H - MARGIN, cxm, H - MARGIN - d);
      if (r + 1 < rows) t += tri(cxm - d, MARGIN, cxm + d, MARGIN, cxm, MARGIN + d);
      // neighbour names in the margins, hugging the trim line: printers cannot print the outer ~1/4" of the sheet
      const nb = (str, x, yy) => text(x, yy, 8, str, true, '#8e8e93');
      if (k + 1 < cols) t += nb(`${tileName(r, k + 1)} >`, W - MARGIN + 3, cym + 12);
      if (k > 0) { const s = `< ${tileName(r, k - 1)}`; t += nb(s, MARGIN - 3 - textWidth(s, 8, true), cym + 12); }
      if (r > 0) t += nb(`^ ${tileName(r - 1, k)}`, cxm + 12, H - MARGIN + 4);
      if (r + 1 < rows) t += nb(`v ${tileName(r + 1, k)}`, cxm + 12, MARGIN - 12);
      // header, footer, tile name
      const name = tileName(r, k);
      const head = `${name} - page ${r * cols + k + 1} of ${total} (row ${r + 1}, column ${k + 1})`;
      t += text(MARGIN, H - MARGIN + 14, 9, head, true);
      t += text(MARGIN, H - MARGIN + 4, fitSize(title, 7, pw * 0.6, false), title);
      t += text(MARGIN, MARGIN - 14, 8, 'Print at 100% / Actual size. Trim on the dashed line.');
      t += `BT 0.85 0.85 0.85 rg /F2 28 Tf ${n(W - MARGIN - 8 - textWidth(name, 28, true))} ${n(MARGIN + 8)} Td ${pdfStr(name)} Tj ET\n`;
      pages.push({ size: [W, H], content: t });
    }
  }
  return { pages, plan };
}

export function pdfTiled(ops, title, size = 'letter') {
  const { pages, plan } = tiledPages(ops, title, size);
  return { pdf: assemble(pages), pages: pages.length, rows: plan.rows, cols: plan.cols, orientation: plan.orientation, plan };
}

/** Split `str` into lines no wider than maxW points. */
export function wrapText(str, size, maxW, bold = false) {
  const words = String(str).split(' '); const lines = []; let l = '';
  for (const w of words) {
    const cand = l ? `${l} ${w}` : w;
    if (l && textWidth(cand, size, bold) > maxW) { lines.push(l); l = w; } else l = cand;
    while (textWidth(l, size, bold) > maxW && l.length > 1) { // one word longer than the line (an address, a link): broken where it is full
      let n = l.length - 1;
      while (n > 1 && textWidth(l.slice(0, n), size, bold) > maxW) n--;
      lines.push(l.slice(0, n)); l = l.slice(n);
    }
  }
  if (l) lines.push(l);
  return lines;
}

// ---------------- text pages ----------------
/** Plain text pages. items: [{ text, size, bold, indent, color, gap }]; `brand`: the name at the top (the app's own by default). */
export function textPages(items, size = 'letter', brand = BRAND.name) {
  const [W, H] = PAGE[size];
  const m = 50;
  const pages = [];
  // First page carries the brand mark; every page a small footer.
  let cur = logo(m, H - m - 24, 24) + text(m + 32, H - m - 16, 11, brand, true, BRAND.blue), y = H - m - 36;
  const footer = () => text(W - m - textWidth(brandLine(), 7), m - 22, 7, brandLine(), false, '#8e8e93');
  for (const it of items) {
    const fs = it.size || 10, ind = it.indent || 0;
    if (it.gap) y -= it.gap;
    for (const ln of wrapText(it.text, fs, W - 2 * m - ind, it.bold)) {
      if (y - fs * 1.35 < m) { pages.push({ size: [W, H], content: cur + footer() }); cur = ''; y = H - m; }
      y -= fs * 1.35;
      cur += text(m + ind, y, fs, ln, it.bold, it.color || '#000000');
    }
  }
  pages.push({ size: [W, H], content: cur + footer() });
  return pages;
}

export function pdfText(items, size = 'letter') {
  return assemble(textPages(items, size));
}

// ---------------- drawing, for laid-out documents (the Studio's quotation, story 11.0 Appendix A) ----------------
/** Text at (x, y) in points; bold: true, false or 'serif' (Times-Bold); align 'left' | 'center' | 'right' at x. */
export function drawText(x, y, size, str, { bold = false, color = '#000000', align = 'left' } = {}) {
  const w = textWidth(String(str), size * (bold === 'serif' ? 1.02 : 1), bold === true);
  return text(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x, y, size, str, bold, color);
}
/** A filled (and optionally stroked) rectangle. */
export const drawRect = (x, y, w, h, fill, stroke = null) => `${rgb(fill)} rg ${stroke ? `${rgb(stroke)} RG 0.6 w ` : ''}${n(x)} ${n(y)} ${n(w)} ${n(h)} re ${stroke ? 'B' : 'f'}\n`;
/** A line. */
export const drawLine = (x1, y1, x2, y2, color = '#dddddd', width = 0.6) => `${rgb(color)} RG ${n(width)} w ${n(x1)} ${n(y1)} m ${n(x2)} ${n(y2)} l S\n`;
/** Image /Im<k> drawn in the box (x, y, w, h). */
export const drawImage = (k, x, y, w, h) => `q ${n(w)} 0 0 ${n(h)} ${n(x)} ${n(y)} cm /Im${k} Do Q\n`;
/** Lines of text wrapped to a width. */
export const wrapLines = (str, size, width, bold = false) => wrapText(str, size, width, bold);
