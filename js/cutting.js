// The dressmaker's Cut tab (1.39.0): the cutting list of a draft and its pieces laid on fabric folded selvage to
// selvage, for the yardage. Pure: the pieces come from the DXF export's list (js/dxf.js), so both always agree.
import { dxfPieces } from './dxf.js';

export const FABRIC_WIDTHS = Object.freeze([45, 54, 60]); // inches, the usual bolt widths
export const EXTRA = 0.1; // added to the length: shrinkage, straightening the ends and matching

/**
 * The cutting list of computed block `c`: [{ name, qty, fold, w, h, pts }] in inches. `w` × `h` is the cut line's
 * bounding box, `h` along the straight grain (a piece's centre line; a band's length, js/dxf.js); `pts` the cut line
 * from that box's corner, turned over so an on-fold piece has its fold on the left (x = 0).
 */
export function cuttingList(c) {
  return dxfPieces(c).map((p0) => {
    const swap = (q) => ({ x: q.y, y: q.x }), p = p0.grain === 'x' ? { ...p0, cut: p0.cut.map(swap), fold: p0.fold?.map(swap) } : p0; // a band: its length along the grain
    const xs = p.cut.map((q) => q.x), ys = p.cut.map((q) => q.y), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0;
    const flip = !!p.fold && (p.fold[0].x + p.fold[1].x) / 2 - x0 > w / 2; // the fold on the right: turned over
    return { name: p.name, qty: p.qty, fold: !!p.fold, w, h: Math.max(...ys) - y0, pts: p.cut.map((q) => ({ x: flip ? x0 + w - q.x : q.x - x0, y: q.y - y0 })) };
  });
}

/** In which order the pieces are laid: on the fold first, then the tallest; the tallest; the widest; the largest. */
const ORDERS = [(a, b) => Number(b.fold) - Number(a.fold) || b.h - a.h, (a, b) => b.h - a.h, (a, b) => b.w - a.w, (a, b) => b.w * b.h - a.w * a.h];
/**
 * The pieces of `list` laid on fabric `width` inches wide, folded selvage to selvage (so half as wide): each piece
 * once (a pair cut through both layers; an on-fold piece against the fold, x = 0), its grain along the length (no
 * turning), `gap` inches apart. Laid in several orders, and as if the fabric were one of the narrower widths, because one
 * order can waste length on wider fabric; the shortest layout counts. Returns { length (inches), placed: [{ …piece, x, y,
 * fits }] }; `fits` is false for a piece wider than the folded fabric (cut it from open fabric).
 */
export function layOut(list, width, { gap = 0.5 } = {}) {
  const halves = [width, ...FABRIC_WIDTHS.filter((w) => w < width)].map((w) => w / 2), wide = (r) => r.placed.filter((p) => !p.fits).length;
  const better = (a, b) => { const d = wide(a) - wide(b); return d < 0 || (!d && a.length < b.length - 1e-9); };
  return halves.flatMap((half) => ORDERS.map((order) => pack(list, half, order, gap))).reduce((a, b) => (better(b, a) ? b : a));
}
/** One layout: a skyline packing of the pieces in an order, a too-wide piece last. */
function pack(list, half, before, gap) {
  const placed = [], wide = (p) => Number(p.w > half + 1e-9); // too wide for the folded fabric: after the rest
  let sky = [{ x: 0, w: half, y: 0 }];
  for (const p of [...list].sort((a, b) => wide(a) - wide(b) || before(a, b) || a.name.localeCompare(b.name))) {
    let best = null;
    for (const s of sky) {
      if (p.fold && s.x > 0) break; // on the fold: against the fold only
      if (s.x + p.w > half + 1e-9) continue;
      const y = Math.max(...sky.filter((t) => t.x < s.x + p.w - 1e-9 && t.x + t.w > s.x + 1e-9).map((t) => t.y));
      if (!best || y < best.y - 1e-9) best = { x: s.x, y };
    }
    const fits = !!best;
    best ??= { x: 0, y: Math.max(...sky.map((t) => t.y)) }; // too wide: after everything
    placed.push({ ...p, x: best.x, y: best.y, fits });
    sky = raise(sky, best.x, Math.min(best.x + p.w + gap, half), best.y + p.h + gap);
  }
  return { length: placed.reduce((m, p) => Math.max(m, p.y + p.h), 0), placed };
}

/** The skyline with [a, b) raised to `top`: segments cut where they overlap it, neighbours of the same height joined. */
function raise(sky, a, b, top) {
  const out = [];
  for (const s of sky) {
    const e = s.x + s.w;
    if (e <= a + 1e-9 || s.x >= b - 1e-9) { out.push(s); continue; }
    if (s.x < a) out.push({ x: s.x, w: a - s.x, y: s.y });
    if (e > b) out.push({ x: b, w: e - b, y: s.y });
  }
  out.push({ x: a, w: b - a, y: top });
  out.sort((p, q) => p.x - q.x);
  return out.reduce((m, s) => { const l = m.at(-1); if (l && Math.abs(l.y - s.y) < 1e-9 && Math.abs(l.x + l.w - s.x) < 1e-9) l.w += s.w; else m.push({ ...s }); return m; }, []);
}

/** The fabric to buy for `length` inches of layout: plus EXTRA, rounded up to 1/8 yard; { yards, metres } (metres to 0.1 up). */
export function yardage(length) {
  const yards = Math.max(0, Math.ceil(((length * (1 + EXTRA)) / 36) * 8 - 1e-9)) / 8;
  return { yards, metres: Math.max(0, Math.ceil(yards * 0.9144 * 10 - 1e-9)) / 10 };
}

/** Yards as a dressmaker writes them: "1 5/8", "3/4", "2". */
export function eighths(v) {
  const n = Math.round(v * 8), whole = Math.floor(n / 8), r = n % 8;
  if (!r) return String(whole);
  const g = r % 4 === 0 ? 4 : r % 2 === 0 ? 2 : 1, frac = `${r / g}/${8 / g}`;
  return whole ? `${whole} ${frac}` : frac;
}
