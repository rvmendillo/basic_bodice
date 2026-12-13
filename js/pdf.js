// Minimal vector PDF writer for the pattern ops (no dependencies).
// 72 pt = 1 inch, so 1:1 output is exact when printed at 100% / "Actual size".

const PAGE = { letter: [612, 792], a4: [595.28, 841.89] };

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255).toFixed(3)).join(' ');
}
const ASCII = { '½': '1/2', '¼': '1/4', '¾': '3/4', '×': 'x', '−': '-', '—': '-', '–': '-', '→': '->', '“': '"', '”': '"', '″': '"', '’': "'", '‘': "'", '•': '-' };
const pdfStr = (s) => '(' + String(s).replace(/[½¼¾×−—–→“”″’‘•]/g, (c) => ASCII[c]).replace(/[\\()]/g, (c) => '\\' + c).replace(/[^\x20-\x7e]/g, '?') + ')';

/** Render ops into a PDF content stream. map(x,y)->[px,py] in points; s = points per inch. */
function opsToStream(ops, map, s, extra = '') {
  const out = [];
  const n = (v) => v.toFixed(2);
  for (const op of ops) {
    if (op.t === 'path') {
      out.push(`${rgb(op.stroke)} RG ${n(op.width * s / 72 * 0.9)} w 1 J 1 j ${op.dash ? `[${n(s * 0.06)} ${n(s * 0.045)}] 0 d` : '[] 0 d'}`);
      const parts = op.d.map((seg) => {
        if (seg.M) { const [x, y] = map(seg.M.x, seg.M.y); return `${n(x)} ${n(y)} m`; }
        if (seg.L) { const [x, y] = map(seg.L.x, seg.L.y); return `${n(x)} ${n(y)} l`; }
        return seg.C.map((q) => map(q.x, q.y).map(n).join(' ')).join(' ') + ' c';
      });
      out.push(parts.join(' ') + ' S');
    } else if (op.t === 'dot') {
      const [x, y] = map(op.x, op.y); const r = s * 0.035;
      out.push(`${rgb(op.color)} rg ${n(x - r)} ${n(y - r)} ${n(2 * r)} ${n(2 * r)} re f`);
    } else if (op.t === 'text') {
      const [x, y] = map(op.x, op.y);
      const size = s * 0.18;
      const w = op.text.length * size * 0.5;
      const ax = op.anchor === 'end' ? x - w : op.anchor === 'middle' ? x - w / 2 : x;
      const font = op.text === 'BACK' || op.text === 'FRONT' ? '/F2' : '/F1';
      out.push(`BT ${rgb(op.color)} rg ${font} ${n(size)} Tf ${n(ax)} ${n(y)} Td ${pdfStr(op.text)} Tj ET`);
    }
  }
  return out.join('\n') + '\n' + extra;
}

function text(x, y, size, str, bold = false) {
  return `BT 0 0 0 rg /${bold ? 'F2' : 'F1'} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td ${pdfStr(str)} Tj ET\n`;
}

function assemble(streams, [W, H]) {
  const objs = [];
  const add = (s) => { objs.push(s); return objs.length; };
  const catalog = add(null);
  const pages = add(null);
  const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const kids = [];
  for (const st of streams) {
    const c = add(`<< /Length ${st.length} >>\nstream\n${st}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${c} 0 R >>`));
  }
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pages} 0 R /ViewerPreferences << /PrintScaling /None >> >>`;
  objs[pages - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  let pdf = '%PDF-1.4\n';
  const offs = [];
  objs.forEach((o, i) => { offs.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return pdf;
}

/** One page, scaled to fit, landscape, plus the computed values listed beneath. */
export function pdfFit(ops, b, title, size = 'letter', summaryLines = []) {
  const [pw, ph] = PAGE[size];
  const W = ph, H = pw; // landscape
  const m = 30;
  const head = 34, foot = summaryLines.length ? 14 * Math.ceil(summaryLines.length / 3) + 10 : 0;
  const s = Math.min((W - 2 * m) / (b.maxX - b.minX), (H - 2 * m - head - foot) / (b.maxY - b.minY));
  const ox = m + ((W - 2 * m) - (b.maxX - b.minX) * s) / 2;
  const oy = m + foot;
  const map = (x, y) => [ox + (x - b.minX) * s, oy + (y - b.minY) * s];
  let extra = text(m, H - m - 14, 14, title, true);
  extra += text(m, H - m - 28, 8, `Scaled to fit (${(s / 72 * 100).toFixed(1)}% of full size). Use the 1:1 tiled PDF for a full-size pattern.`);
  summaryLines.forEach((l, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    extra += text(m + col * (W - 2 * m) / 3, m + foot - 14 - row * 14, 8, l);
  });
  return assemble([opsToStream(ops, map, s, extra)], [W, H]);
}

/** Full-scale (1:1) pattern tiled across pages with overlap marks. */
export function pdfTiled(ops, b, title, size = 'letter') {
  const [W, H] = PAGE[size];
  const margin = 36; // 0.5"
  const S = 72;
  const tileW = (W - 2 * margin) / S, tileH = (H - 2 * margin) / S; // inches per tile
  const cols = Math.ceil((b.maxX - b.minX) / tileW);
  const rows = Math.ceil((b.maxY - b.minY) / tileH);
  const streams = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = b.minX + c * tileW;
      const yTop = b.maxY - r * tileH;
      const map = (x, y) => [margin + (x - x0) * S, H - margin - (yTop - y) * S];
      let extra = '0.6 0.6 0.6 RG 0.5 w [3 3] 0 d ' + `${margin} ${margin} ${W - 2 * margin} ${H - 2 * margin} re S\n[] 0 d\n`;
      extra += text(margin, H - margin + 12, 8, `${title} - page ${r * cols + c + 1} of ${rows * cols}  (row ${r + 1}, col ${c + 1}). Print at 100% / Actual size. Trim on dashed line and tape edges.`);
      if (r === 0 && c === 0) {
        extra += `0 0 0 RG 1 w [] 0 d ${margin + 18} ${H - margin - 18 - 72} 72 72 re S\n`;
        extra += text(margin + 96, H - margin - 18 - 40, 9, '1 inch test square - measure to check scale');
      }
      // tile label watermark
      extra += `BT 0.85 0.85 0.85 rg /F2 28 Tf ${W / 2 - 30} ${margin + 8} Td ${pdfStr(`${String.fromCharCode(65 + r)}${c + 1}`)} Tj ET\n`;
      // clip to the printable area so lines stop at the trim line
      const body = `q ${margin} ${margin} ${W - 2 * margin} ${H - 2 * margin} re W n\n${opsToStream(ops, map, S)}Q\n`;
      streams.push(body + extra);
    }
  }
  return { pdf: assemble(streams, [W, H]), pages: rows * cols, rows, cols };
}

/** Plain text document (steps & calculations). items: [{text, size, bold, indent, color}] */
export function pdfText(items, size = 'letter') {
  const [W, H] = PAGE[size];
  const m = 50;
  const streams = [];
  let cur = '', y = H - m;
  const wrap = (s, fs, maxW) => {
    const maxC = Math.max(10, Math.floor(maxW / (fs * 0.5)));
    const words = String(s).split(' '); const lines = []; let l = '';
    for (const w of words) { if ((l + ' ' + w).trim().length > maxC) { lines.push(l); l = w; } else l = (l + ' ' + w).trim(); }
    if (l) lines.push(l); return lines;
  };
  for (const it of items) {
    const fs = it.size || 10, ind = it.indent || 0;
    if (it.gap) y -= it.gap;
    for (const ln of wrap(it.text, fs, W - 2 * m - ind)) {
      if (y < m + fs) { streams.push(cur); cur = ''; y = H - m; }
      y -= fs * 1.35;
      cur += `BT ${it.color ? rgb(it.color) : '0 0 0'} rg /${it.bold ? 'F2' : 'F1'} ${fs} Tf ${(m + ind).toFixed(2)} ${y.toFixed(2)} Td ${pdfStr(ln)} Tj ET\n`;
    }
  }
  streams.push(cur);
  return assemble(streams, [W, H]);
}
