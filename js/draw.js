// Turns computed geometry into a list of drawing ops (inches, y-up),
// rendered to SVG (screen/PNG) and to PDF (vector, true scale).

const BACK = '#0a84ff';
const FRONT = '#ff375f';
const GUIDE = '#8e8e93';
const DART = '#30b0c7';

function cubicFromCatmull(points) {
  // Centripetal-ish uniform Catmull-Rom -> cubic beziers through all points.
  const segs = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] || points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;
    segs.push([
      { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
      { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
      p2,
    ]);
  }
  return segs;
}

/** Neckline: from neck-height point down/across to the 3/8 marking on the center line (quarter-ellipse). */
function neckCurve(from, to) {
  const corner = { x: from.x, y: to.y };
  const k = 0.552;
  return [[
    { x: from.x + (corner.x - from.x) * k, y: from.y + (corner.y - from.y) * k },
    { x: to.x + (corner.x - to.x) * k, y: to.y + (corner.y - to.y) * k },
    to,
  ]];
}

/** Waist-to-hip curve that arrives vertically at the hip. */
function hipCurve(waistPt, hipPt) {
  const L = waistPt.y - hipPt.y;
  return [[
    { x: waistPt.x + (hipPt.x - waistPt.x) * 0.7, y: waistPt.y - L * 0.3 },
    { x: hipPt.x, y: hipPt.y + L * 0.45 },
    hipPt,
  ]];
}

/** Armhole: shoulder tip -> chest point -> USL top, leaving the shoulder along its 3/8
 * perpendicular guide and arriving at the USL along its 3/8 perpendicular guide. */
function armhole(tip, tipGuide, chest, top, topGuide) {
  const u = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy); return { x: dx / l, y: dy / l }; };
  const t0 = u(tip, tipGuide), t2 = u(topGuide, top), t1 = u(tip, top);
  const seg = (a, ta, b, tb) => { const k = Math.hypot(b.x - a.x, b.y - a.y) * 0.4;
    return [{ x: a.x + ta.x * k, y: a.y + ta.y * k }, { x: b.x - tb.x * k, y: b.y - tb.y * k }, b]; };
  return [seg(tip, t0, chest, t1), seg(chest, t1, top, t2)];
}

export function buildOps(c, opts = {}) {
  const { pts: p, darts } = c;
  const ops = [];
  const lineOp = (a, b, style) => ops.push({ t: 'path', d: [{ M: a }, { L: b }], ...style });
  const poly = (arr, style) => ops.push({ t: 'path', d: [{ M: arr[0] }, ...arr.slice(1).map((q) => ({ L: q }))], ...style });
  const curve = (start, segs, style) => ops.push({ t: 'path', d: [{ M: start }, ...segs.map((s) => ({ C: s }))], ...style });
  const label = (pt, text, dx = 0.12, dy = 0.12, color = '#1c1c1e', anchor = 'start') =>
    ops.push({ t: 'text', x: pt.x + dx, y: pt.y + dy, text, color, anchor });
  const dot = (pt, color = '#1c1c1e') => ops.push({ t: 'dot', x: pt.x, y: pt.y, color });

  const guide = { stroke: GUIDE, width: 0.6, dash: true };
  const back = { stroke: BACK, width: 1.4 };
  const front = { stroke: FRONT, width: 1.4 };
  const dartS = (color) => ({ stroke: color, width: 1 });

  // --- foundation guides ---
  poly([p.CBH, p.CFH, p.CFW, p.CBW, p.CBH], guide); // waist-hip square
  lineOp(p.CBChest, p.CFChest, guide); // chest level
  lineOp(p.CBBust, p.CFBust, guide); // bust level
  lineOp(p.CBW, p.BWL, guide);
  lineOp(p.CFW, p.FWL, guide);
  lineOp(p.FWL, p.FNW, guide);
  lineOp(p.FNW, p.FNH, guide);
  lineOp(p.fslLeft, p.fslRight, guide);
  lineOp(p.BWL, p.BNW, guide);
  lineOp(p.BNW, p.BNH, guide);
  lineOp(p.BC, p.bslLeft, guide);
  lineOp(p.bslLeft, p.bslRight, guide);
  lineOp(p.dart1Top, { x: darts.front1.x, y: 0 }, guide); // 1st dart line extended to shoulder
  lineOp(p.backShoulderMid, p.backDartLoc, guide); // back dart guide line
  if (c.removeSecondDart) lineOp(p.FSSorig, { x: p.FSSorig.x, y: 0.6 }, guide);

  // --- BACK bodice ---
  curve(p.NCB, hipCurve(p.NCB, p.CBH), back); // NCB to CB-Hip
  lineOp(p.CBH, p.sideHip, back);
  curve(p.BSS, hipCurve(p.BSS, p.sideHip), back);
  lineOp(p.NCB, p.CBChest, back); // 17a
  lineOp(p.CBChest, p.backNeckMark, back);
  curve(p.BNH, neckCurve(p.BNH, p.backNeckMark), back);
  lineOp(p.BNH, p.BSP, back);
  lineOp(p.BSS, p.backUSLTop, back); // back USL
  curve(p.BSP, armhole(p.BSP, p.backShoulderGuide, p.BC, p.backUSLTop, p.backUSLGuide), back);
  lineOp(p.BSS, p.NCB, { stroke: BACK, width: 1 });
  poly([darts.back.l, darts.back.apex, darts.back.r], dartS(BACK));
  lineOp(p.BSP, p.backShoulderGuide, guide);
  lineOp(p.backUSLTop, p.backUSLGuide, guide);

  // --- FRONT bodice ---
  curve(p.FSS, hipCurve(p.FSS, p.sideHip), front);
  lineOp(p.sideHip, p.CFH, front);
  lineOp(p.CFH, p.frontNeckMark, front);
  curve(p.FNH, neckCurve(p.FNH, p.frontNeckMark), front);
  lineOp(p.FNH, p.FSP, front);
  lineOp(p.FSS, p.frontUSLTop, front);
  curve(p.FSP, armhole(p.FSP, p.frontShoulderGuide, p.FC, p.frontUSLTop, p.frontUSLGuide), front);
  lineOp(p.FSS, p.CFW, { stroke: FRONT, width: 1 });
  poly([darts.front1.l, darts.front1.apex, darts.front1.r], dartS(FRONT));
  if (darts.front1.base) {
    poly([darts.front1.l, darts.front1.base, darts.front1.r], { stroke: GUIDE, width: 0.6, dash: true });
  }
  if (darts.front2) poly([darts.front2.l, darts.front2.apex, darts.front2.r], dartS(FRONT));
  lineOp(p.FSP, p.frontShoulderGuide, guide);
  lineOp(p.frontUSLTop, p.frontUSLGuide, guide);

  // --- points & labels ---
  if (opts.labels !== false) {
    const L = [
      [p.CBW, 'CB-Waist', -0.15, 0.2, 'end'], [p.CFW, 'CF-Waist', 0.15, 0.2],
      [p.CBH, 'CB-Hip', -0.15, -0.35, 'end'], [p.CFH, 'CF-Hip', 0.15, -0.35],
      [p.sideHip, 'Side Hip', 0, -0.4, 'middle'],
      [p.NCB, 'NCB', 0.1, -0.35], [p.BSS, 'BSS', -0.15, -0.35, 'end'], [p.FSS, 'FSS', 0.15, -0.35],
      [p.FWL, 'FWL', 0.15, 0], [p.FNW, 'FNW', 0.12, -0.32], [p.FNH, 'FNH', 0.1, 0.15],
      [p.fslLeft, 'FSL', -0.1, -0.3, 'end'],
      [p.BWL, 'BWL', -0.15, 0, 'end'], [p.BNW, 'BNW', 0.12, -0.32], [p.BNH, 'BNH', -0.1, 0.15, 'end'],
      [p.bslRight, 'BSL', 0.12, 0.05],
      [p.CBChest, 'CB-Chest', -0.15, 0, 'end'], [p.CFChest, 'CF-Chest', 0.15, 0],
      [p.FC, 'FC', 0.1, 0.15], [p.BC, 'BC', -0.1, 0.15, 'end'],
      [p.CBBust, 'CB-Bust', -0.15, 0, 'end'], [p.CFBust, 'CF-Bust', 0.15, 0],
      [p.BustPt, 'Bust Point', 0.15, 0.12],
      [p.frontUSLTop, 'Front USL', 0.2, 0.25], [p.backUSLTop, 'Back USL', -0.2, 0.25, 'end'],
      [p.FSP, 'Front Shoulder', 0.2, 0.3, 'start'], [p.BSP, 'Back Shoulder', -0.2, 0.3, 'end'],
    ];
    for (const [pt, t, dx, dy, a] of L) { dot(pt); label(pt, t, dx, dy, '#3a3a3c', a || 'start'); }
    label({ x: c.width * 0.22, y: -c.summary.bustY * 0 - 4.4 }, 'BACK', 0, 0, BACK, 'middle');
    label({ x: c.width * 0.78, y: -4.4 }, 'FRONT', 0, 0, FRONT, 'middle');
  }
  return ops;
}

export const COLORS = { BACK, FRONT, GUIDE };

// ---------------- SVG ----------------
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

/**
 * @param ops drawing ops
 * @param bounds {minX,maxX,minY,maxY} inches
 * @param o { pxPerIn, grid, title, background }
 */
export function toSVG(ops, bounds, o = {}) {
  const S = o.pxPerIn || 40;
  const W = (bounds.maxX - bounds.minX) * S;
  const H = (bounds.maxY - bounds.minY) * S;
  const X = (x) => ((x - bounds.minX) * S).toFixed(2);
  const Y = (y) => ((bounds.maxY - y) * S).toFixed(2);
  const lw = (w) => (w * S / 40).toFixed(2);
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W.toFixed(1)}" height="${H.toFixed(1)}" viewBox="0 0 ${W.toFixed(1)} ${H.toFixed(1)}" font-family="-apple-system, Helvetica, Arial, sans-serif">`);
  out.push(`<rect width="100%" height="100%" fill="${o.background || '#ffffff'}"/>`);
  if (o.grid !== false) {
    out.push('<g stroke="#e5e5ea" stroke-width="' + lw(0.5) + '">');
    for (let x = Math.ceil(bounds.minX); x <= bounds.maxX; x++) out.push(`<line x1="${X(x)}" y1="0" x2="${X(x)}" y2="${H.toFixed(1)}"/>`);
    for (let y = Math.ceil(bounds.minY); y <= bounds.maxY; y++) out.push(`<line x1="0" y1="${Y(y)}" x2="${W.toFixed(1)}" y2="${Y(y)}"/>`);
    out.push('</g>');
  }
  for (const op of ops) {
    if (op.t === 'path') {
      const d = op.d.map((s) => s.M ? `M${X(s.M.x)} ${Y(s.M.y)}` : s.L ? `L${X(s.L.x)} ${Y(s.L.y)}`
        : `C${s.C.map((q) => `${X(q.x)} ${Y(q.y)}`).join(' ')}`).join(' ');
      out.push(`<path d="${d}" fill="none" stroke="${op.stroke}" stroke-width="${lw(op.width)}" stroke-linecap="round" stroke-linejoin="round"${op.dash ? ` stroke-dasharray="${lw(4)} ${lw(3)}"` : ''}/>`);
    } else if (op.t === 'dot') {
      out.push(`<circle cx="${X(op.x)}" cy="${Y(op.y)}" r="${lw(2.2)}" fill="${op.color}"/>`);
    } else if (op.t === 'text') {
      out.push(`<text x="${X(op.x)}" y="${Y(op.y)}" fill="${op.color}" font-size="${(S * 0.26).toFixed(1)}" text-anchor="${op.anchor}"${op.text === 'BACK' || op.text === 'FRONT' ? ' font-weight="700"' : ''}>${esc(op.text)}</text>`);
    }
  }
  if (o.title) out.push(`<text x="${(S * 0.3).toFixed(1)}" y="${(S * 0.5).toFixed(1)}" font-size="${(S * 0.32).toFixed(1)}" font-weight="600" fill="#1c1c1e">${esc(o.title)}</text>`);
  if (o.testSquare) {
    const x0 = S * 0.3, y0 = H - S * 1.5;
    out.push(`<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${S}" height="${S}" fill="none" stroke="#000" stroke-width="${lw(1)}"/>`);
    out.push(`<text x="${(x0 + S * 1.15).toFixed(1)}" y="${(y0 + S * 0.6).toFixed(1)}" font-size="${(S * 0.22).toFixed(1)}" fill="#000">1 inch test square</text>`);
  }
  out.push('</svg>');
  return out.join('');
}

export function boundsOf(c, margin = 1.5) {
  return { minX: -margin - 0.8, maxX: c.width + margin + 0.8, minY: c.bottom - margin, maxY: c.top + margin };
}
