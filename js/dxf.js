// DXF-AAMA export: the drafted pieces in the format CLO3D, Style3D and most pattern CAD import.
// ASCII DXF (R12 entities), inches. One BLOCK per piece, inserted at the origin, on the AAMA layers:
// 1 cut line (boundary), 14 sew line (when there is seam allowance), 7 grain line, 6 mirror line (the fold),
// 15 annotation text (piece name, size, quantity). Pure: works in the browser and in Node.
import { pieceOutlines, offsetOutline } from './draw.js';

/** A style's piece names, with a skirt's waist band. */
export const styleNames = (c) => [...c.pieces.map((pc) => pc.name), ...(c.garment === 'skirt' ? ['Waist band'] : [])];

export const AAMA = Object.freeze({ CUT: 1, NOTCH: 4, MIRROR: 6, GRAIN: 7, INTERNAL: 8, SEW: 14, TEXT: 15 });
const n = (v) => (Math.round(v * 10000) / 10000).toString(); // 4 decimals, no exponent
const pair = (code, value) => `${code}\n${value}`;

function polyline(pts, layer) {
  const out = [pair(0, 'POLYLINE'), pair(8, layer), pair(66, 1), pair(70, 1)];
  for (const p of pts) out.push(pair(0, 'VERTEX'), pair(8, layer), pair(10, n(p.x)), pair(20, n(p.y)));
  out.push(pair(0, 'SEQEND'));
  return out;
}
const line = (a, b, layer) => [pair(0, 'LINE'), pair(8, layer), pair(10, n(a.x)), pair(20, n(a.y)), pair(11, n(b.x)), pair(21, n(b.y))];
const text = (at, s, layer, h = 0.25) => [pair(0, 'TEXT'), pair(8, layer), pair(10, n(at.x)), pair(20, n(at.y)), pair(40, n(h)), pair(1, String(s).replace(/[\r\n]/g, ' '))];

/**
 * The pieces to export: [{ name, qty, cut, sew?, fold?, grain }], points in inches, Y up. `grain` is the axis the
 * straight grain runs along: 'y' (the centre lines) for most pieces, 'x' for a band over three times longer than it is
 * wide (a waist band is cut with its length along the grain).
 */
export function dxfPieces(c) {
  const names = c.pieces ? styleNames(c) : c.garment === 'skirt' ? ['Skirt back', 'Skirt front', 'Waist band'] : ['Bodice back', 'Bodice front'];
  return pieceOutlines(c).map((piece, i) => {
    const seamed = c.seam > 0 && piece.sa.some((a) => a > 0);
    const fi = piece.kinds ? piece.kinds.indexOf('fold') : (piece.sa[0] === 0 && piece.sa.some((a) => a > 0) ? 0 : -1); // CF on the fold
    const fold = fi >= 0 ? [piece.pts[fi], piece.pts[(fi + 1) % piece.pts.length]] : null;
    const qty = piece.cut ? Number(/\d+/.exec(piece.cut)?.[0] ?? 1) : fold ? 1 : 2;
    const xs = piece.pts.map((q) => q.x), ys = piece.pts.map((q) => q.y), grain = Math.max(...xs) - Math.min(...xs) > 3 * (Math.max(...ys) - Math.min(...ys)) ? 'x' : 'y';
    return { name: names[i], qty, grain, cut: seamed ? offsetOutline(piece) : piece.pts, ...(seamed ? { sew: piece.pts } : {}), ...(fold ? { fold } : {}), notches: c.pieces?.[i]?.notches ?? [], lines: c.pieces?.[i]?.lines ?? [] };
  });
}

/** The DXF-AAMA text for computed block `c`; `size` (e.g. "8") and `style` name the pieces. */
export function toDXF(c, { size = '', style = 'Basic Bodice Block' } = {}) {
  const blocks = [], inserts = [];
  for (const [i, p] of dxfPieces(c).entries()) {
    const id = `P${i + 1}`;
    const xs = p.cut.map((q) => q.x), ys = p.cut.map((q) => q.y);
    const mid = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }, h = Math.max(...ys) - Math.min(...ys), w = Math.max(...xs) - Math.min(...xs);
    const body = [
      pair(0, 'BLOCK'), pair(8, 0), pair(2, id), pair(70, 0), pair(10, 0), pair(20, 0),
      ...polyline(p.cut, AAMA.CUT),
      ...(p.sew ? polyline(p.sew, AAMA.SEW) : []),
      ...(p.grain === 'x' ? line({ x: mid.x - w * 0.3, y: mid.y }, { x: mid.x + w * 0.3, y: mid.y }, AAMA.GRAIN) // a band: along its length
        : line({ x: mid.x, y: mid.y - h * 0.3 }, { x: mid.x, y: mid.y + h * 0.3 }, AAMA.GRAIN)), // straight grain: along the centre lines
      ...(p.fold ? line(p.fold[0], p.fold[1], AAMA.MIRROR) : []),
      ...p.lines.flatMap(([a, z]) => line(a, z, AAMA.INTERNAL)), // pleat folds and other inner lines
      ...p.notches.flatMap((q) => line({ x: q.x - 0.15, y: q.y }, { x: q.x + 0.15, y: q.y }, AAMA.NOTCH)), // a style's notches (panel, godet)
      ...text({ x: mid.x - 1, y: mid.y + 0.6 }, `Piece Name: ${p.name}`, AAMA.TEXT),
      ...text({ x: mid.x - 1, y: mid.y + 0.2 }, `Size: ${size || '-'}`, AAMA.TEXT),
      ...text({ x: mid.x - 1, y: mid.y - 0.2 }, `Quantity: ${p.qty}`, AAMA.TEXT),
      ...text({ x: mid.x - 1, y: mid.y - 0.6 }, `Style Name: ${style}`, AAMA.TEXT),
      pair(0, 'ENDBLK'), pair(8, 0),
    ];
    blocks.push(...body);
    inserts.push(pair(0, 'INSERT'), pair(8, 0), pair(2, id), pair(10, 0), pair(20, 0));
  }
  return [
    pair(0, 'SECTION'), pair(2, 'HEADER'), pair(9, '$ACADVER'), pair(1, 'AC1009'), pair(9, '$MEASUREMENT'), pair(70, 0), pair(9, '$INSUNITS'), pair(70, 1), pair(0, 'ENDSEC'),
    pair(0, 'SECTION'), pair(2, 'BLOCKS'), ...blocks, pair(0, 'ENDSEC'),
    pair(0, 'SECTION'), pair(2, 'ENTITIES'), ...inserts, pair(0, 'ENDSEC'),
    pair(0, 'EOF'),
  ].join('\n') + '\n';
}
