// Neckline and sleeve variations that are NOT from the class notes (story 10.8): common shapes drafted by standard
// pattern-making practice, offered until the class notes for them arrive; each is marked `fromNotes: false`, shown as
// "Not from class notes". Necklines are cut into the basic bodice block (Pattern 2); sleeves are made from the basic
// sleeve block on the drafted armhole.
import { P, smooth, untag } from './ops.js';
import { blockEdges, makePiece, BODICE_ALLOWANCES } from './bodice.js';
import { band } from './bustier.js';
import { armholeOf, sleeveBlock, SLEEVE_ALLOWANCES } from './sleeves.js';
import { step, fmtIn } from './skirts.js';

const curve = (...pts) => smooth(pts, 8);
/** y on a polyline at x (x increasing or not), +∞ outside its span (nothing cut there). */
function over(line) {
  const pts = line[0].x <= line[line.length - 1].x ? line : [...line].reverse();
  return (x) => {
    if (x < pts[0].x - 1e-9 || x > pts[pts.length - 1].x + 1e-9) return Infinity;
    for (let i = 1; i < pts.length; i++) if (x <= pts[i].x + 1e-12) { const a = pts[i - 1], b = pts[i]; return a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x || 1); }
    return pts[pts.length - 1].y;
  };
}
const along = (a, b, d) => { const L = Math.hypot(b.x - a.x, b.y - a.y); return P(a.x + (b.x - a.x) * d / L, a.y + (b.y - a.y) * d / L); };

/** The neckline shapes: how far out along the shoulder, how deep at CF and CB, and the line between. */
export const NECKLINES = Object.freeze({
  scoop: Object.freeze({ name: 'Scoop neckline', wide: 1, depth: 3, back: 0.75, shape: 'round' }),
  v: Object.freeze({ name: 'V neckline', wide: 0.75, depth: 5, back: 0.5, shape: 'v' }),
  square: Object.freeze({ name: 'Square neckline', wide: 1.25, depth: 2.5, back: 0.75, shape: 'square' }),
  sweetheart: Object.freeze({ name: 'Sweetheart neckline', wide: 1, depth: 3.5, back: 0.5, shape: 'sweetheart' }),
  boat: Object.freeze({ name: 'Boat (bateau) neckline', wide: 2.5, depth: 0.5, back: 0.5, shape: 'boat' }),
  keyhole: Object.freeze({ name: 'Keyhole neckline', wide: 0.25, depth: 0.5, back: 0.25, shape: 'keyhole' }),
});
function neckLine(side, centre, shape) {
  const dx = centre.x - side.x, at = (t, dy = 0) => P(side.x + dx * t, side.y + (centre.y - side.y) * t + dy);
  switch (shape) {
    case 'v': return [side, centre];
    case 'square': return [side, P(side.x + dx * 0.02, centre.y), centre]; // straight down, then straight across
    case 'sweetheart': return curve(side, at(0.35, 0.5), at(0.65, 1.1), P(centre.x - dx * 0.08, centre.y + 0.6), centre); // rising over the bust, dipping at CF
    case 'boat': return curve(side, at(0.5, -0.15), centre);
    default: return curve(side, at(0.55, -0.55 * (centre.y - side.y) * 0.4 / Math.max(1, Math.abs(dx))), at(0.85, -0.1), centre);
  }
}
function neckline(c, m, kind) {
  const n = NECKLINES[kind], p = c.pts, e = blockEdges(c);
  const fSide = along(p.FNH, p.FSP, n.wide), fCentre = P(p.FWL.x, p.FWL.y - n.depth);
  const bSide = along(p.BNH, p.BSP, n.wide), bCentre = P(p.BWL.x, p.BWL.y - n.back);
  const front = over(neckLine(fSide, fCentre, n.shape)), back = over(neckLine(bSide, bCentre, n.shape === 'v' || n.shape === 'keyhole' ? 'round' : n.shape));
  const mid = (p.BSS.x + p.FSS.x) / 2, bottom = () => -1e9;
  const pieces = [
    band(makePiece('Bodice back', e.back, 'Cut 2', 'back'), (x) => (x < mid ? back(x) : Infinity), bottom),
    band(makePiece('Bodice front', e.front, 'Cut 1 on fold', 'front'), (x) => (x > mid ? front(x) : Infinity), bottom),
  ];
  if (n.shape === 'keyhole') { // the keyhole: a teardrop opening below the CF neck, cut and faced (drawn on the front)
    const t = Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * 2 * Math.PI; return P(fCentre.x - 0.45 * Math.abs(Math.sin(a)) * (1 - Math.cos(a)) / 2 * 2, fCentre.y - 1.5 + 1.5 * Math.cos(a)); });
    pieces[1].lines = t.slice(1).map((q, i) => [t[i], q]);
  }
  const steps = [
    step('X1', n.name, `Not from class notes (standard practice). On the basic bodice: mark ${fmtIn(n.wide)} out along the shoulder from the neck point, ${fmtIn(n.depth)} down at CF and ${fmtIn(n.back)} at CB; draw the new neckline between (${n.shape}); trace the front and back; face the neckline with a 2" facing.`),
  ];
  return { pieces, steps, allowances: BODICE_ALLOWANCES };
}

/** The sleeve shapes on the basic sleeve block: shortened and flared by slash-and-spread (standard practice). */
export const SLEEVES = Object.freeze({
  cap: Object.freeze({ name: 'Cap sleeve', length: 3, flare: 0, puff: 0 }),
  puff: Object.freeze({ name: 'Puff sleeve', length: 6, flare: 0.3, puff: 1 }),
  bishop: Object.freeze({ name: 'Bishop sleeve', length: null, flare: 0.6, puff: 0, drop: 1 }),
  bell: Object.freeze({ name: 'Bell sleeve', length: null, flare: 0.8, puff: 0 }),
  flutter: Object.freeze({ name: 'Flutter sleeve', length: 5, flare: 1, puff: 0 }),
});
function sleeve(c, m, kind) {
  const v = SLEEVES[kind], a = armholeOf(c), s = sleeveBlock(a, m, 'loose');
  const { pts: raw, kinds } = untag(s.poly), cx = s.W / 2, A = s.A;
  const L = v.length == null ? s.L : A + v.length;
  // shorten: cut at L below the top; then flare: points below the cap spread away from the centre, more toward the hem
  const cut = band({ name: v.name, pts: raw, kinds, darts: [], notches: [] }, () => 1e9, () => -L);
  const pts = cut.pts.map((q) => {
    const t = Math.max(0, Math.min(1, (-A - q.y) / Math.max(1e-6, L - A))), k = 1 + v.flare * t;
    const y = q.y <= -L + 1e-6 && v.drop ? q.y - v.drop * Math.max(0, (cx - q.x) / cx) : q.y;
    return P(cx + (q.x - cx) * k, q.y > -A ? q.y + v.puff * Math.max(0, 1 - Math.abs(q.x - cx) / cx) : y);
  });
  const pc = { ...cut, pts, name: v.name, cut: 'Cut 2', color: 'front', lines: [] };
  const steps = [step('Y1', v.name, `Not from class notes (standard practice). From the basic sleeve block: ${v.length == null ? 'full length' : `${fmtIn(v.length)} below the cap`}; ${v.flare ? `slash and spread the lower sleeve to ${Math.round(v.flare * 100)}% more width at the hem` : 'no spread'}${v.puff ? `; raise the crown ${fmtIn(v.puff)} and gather it into the armhole` : ''}${v.drop ? `; drop the back hem ${fmtIn(v.drop)} and gather it to a cuff` : ''}.`)];
  return { pieces: [pc], steps, allowances: SLEEVE_ALLOWANCES };
}

export const VARIATION_STYLES = Object.freeze([
  ...Object.entries(NECKLINES).map(([k, n]) => ({ id: `neck-${k}`, name: n.name, base: 'bodice-basic', fromNotes: false, family: 'neckline', make: (c, m) => neckline(c, m, k) })),
  ...Object.entries(SLEEVES).map(([k, v]) => ({ id: `sleeve-${k}`, name: v.name, base: 'sleeve-basic', fromNotes: false, family: 'sleeve', make: (c, m) => sleeve(c, m, k) })),
]);
