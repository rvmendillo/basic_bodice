// Drape any style from the library (js/styles) from its own pieces. Each piece's outline is split into runs where its
// edge kind changes; runs are sewn by kind: side and panel seams to the next piece round the body (CB to CF), the
// centre back, a fold or a CF seam to the piece's own other half, shoulders back to front, darts leg to leg, a yoke,
// a flounce, a godet, a collar or a sleeve to the edge it is set into. The garment is placed by family (skirts hung
// from the waist, bodices and blazers from the shoulders, sleeves round the arms, collars round the neck) and settled
// as the blocks are (js/drape.js). Pure: runs in the worker and in Node.
import { meshPiece, bodyField, clothOf, tethersOf, settle, finish, torsoCentre, SPACING } from './drape.js';
import { makePiece, blockEdges, dartVs } from './styles/bodice.js';
import { blazerOutlines } from './styles/blazer.js';
import { styleById } from './styles/index.js';
import { area } from './styles/ops.js';

const M = 0.0254; // metres per inch
/** Edge kinds that are not side seams: hems, the waist, the neck, armholes, shoulders, collar and lapel edges, a yoke line. */
const FREE = new Set(['hem', 'waist', 'neck', 'armhole', 'shoulder', 'collar', 'lapel', 'yoke', 'mouth', 'join']); // join: a jumpsuit bodice's lower edge
/** Runs of their own, each sewn to one partner: inseams, the two legs of a godet, the slit a godet is set into. */
const OWN = new Set(['inseam', 'godet', 'godet2', 'slit']);
/** Seam kinds sewn to the piece's own other half (cut 2 or on the fold). */
const SELF = new Set(['cb', 'fold', 'front', 'crotch', 'cf']); // a blazer's fronts: buttoned at CF
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const near = (a, b) => dist(a, b) < 1e-6;
const keyOf = (k) => (FREE.has(k) || OWN.has(k) ? k : 'chain'); // side, panel, cb, fold, front, crotch: one seam line
/** About the most mesh points a garment gets (a block has about 1000). */
const MAX_POINTS = 1200;
const count = (len, h) => Math.max(2, Math.ceil(len / h));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };

// ---------- pieces: edges, runs, darts ----------
/** A dart as a hole: a triangle, or a diamond (the waist dart and its part below), its legs sewn in pairs. */
function hole(V, lower, h) {
  const n = count(Math.max(dist(V.l, V.apex), dist(V.r, V.apex)), h), legs = [[V.l, V.apex, n], [V.r, V.apex, n]], poly = [V.l, V.apex, V.r];
  if (lower) { const m = count(Math.max(dist(V.l, lower.apex), dist(V.r, lower.apex)), h); legs.push([V.l, lower.apex, m], [V.r, lower.apex, m]); poly.push(lower.apex); }
  return { poly, legs };
}
/**
 * A style piece ready to mesh: its outline as single edges with kinds (zero-length edges dropped, a dart's mouth on the
 * outline marked 'mouth', a short seam between two runs of the same free kind taken into them), turned to start at a
 * seam, and its darts as holes.
 */
export function prepare(pc, h = SPACING) {
  const n = pc.pts.length, kinds = [...pc.kinds], holes = [], darts = pc.darts;
  for (let i = 0; i < darts.length; i++) {
    const d = darts[i], l = pc.pts.findIndex((q) => near(q, d.l)), r = pc.pts.findIndex((q) => near(q, d.r));
    if (l >= 0 && r >= 0 && ((l + 1) % n === r || (r + 1) % n === l)) { kinds[(l + 1) % n === r ? l : r] = 'mouth'; holes.push(hole(d, null, h)); continue; } // open on the outline
    const lower = darts[i + 1] && near(darts[i + 1].l, d.l) && near(darts[i + 1].r, d.r) ? darts[++i] : null;
    holes.push(hole(d, lower, h));
  }
  let edges = pc.pts.map((a, i) => ({ a, b: pc.pts[(i + 1) % n], kind: kinds[i] })).filter((e) => dist(e.a, e.b) > 1e-6);
  const groups = groupsOf(edges.map((e) => e.kind), (k) => k);
  groups.forEach((g, i) => { // a short seam between two runs of the same free kind (a dart's remnant in a waist): part of them
    const before = groups.at(i - 1).kind, after = groups[(i + 1) % groups.length].kind;
    const len = g.edges.reduce((s, e) => s + dist(edges[e].a, edges[e].b), 0);
    if (keyOf(g.kind) === 'chain' && len < 1.5 && before === after && FREE.has(before) && before !== 'mouth') for (const e of g.edges) edges[e].kind = before;
  });
  const godet = edges.map((e, i) => (e.kind === 'godet' ? i : -1)).filter((i) => i >= 0);
  if (godet.length) { // a godet's two legs: split where the edge turns most (its point)
    const a = edges[godet[0]].a, b = edges[godet.at(-1)].b;
    let at = godet[0], best = -1;
    for (const i of godet) { const q = edges[i].b, d = Math.abs((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)); if (d > best) { best = d; at = i; } }
    for (const i of godet) if (i > at) edges[i].kind = 'godet2';
  }
  const ks = edges.map((e) => keyOf(e.kind));
  let s0 = ks.findIndex((k, i) => k === 'chain' && ks.at(i - 1) !== 'chain');
  if (s0 < 0) s0 = ks.findIndex((k, i) => k !== ks.at(i - 1));
  edges = [...edges.slice(s0), ...edges.slice(0, s0)];
  return { name: pc.name, cut: pc.cut, pts: edges.map((e) => e.a), kinds: edges.map((e) => e.kind), holes, minX: Math.min(...pc.pts.map((q) => q.x)) };
}
/** Consecutive edges with the same key, in order: [{ kind, edges: [edge index …] }]. */
function groupsOf(kinds, key) {
  const out = [];
  kinds.forEach((k, i) => { if (out.length && key(out.at(-1).kind) === key(k)) out.at(-1).edges.push(i); else out.push({ kind: k, edges: [i], kinds: new Set() }); out.at(-1).kinds.add(k); });
  return out;
}
const runsOf = (p) => groupsOf(p.kinds, keyOf).map((g) => ({ ...g, kind: keyOf(g.kind) }));
const has = (p, k) => p.kinds.includes(k);
const edgeLen = (p, e) => dist(p.pts[e], p.pts[(e + 1) % p.pts.length]);
const kindLen = (p, k) => p.kinds.reduce((s, x, e) => s + (x === k ? edgeLen(p, e) : 0), 0);
/** How many of a piece go on each half of the body: on the fold or cut 2, one; cut 4, two; cut 1, the whole round. */
function perSide(cut) {
  const N = +(/Cut (\d+)/.exec(cut)?.[1] ?? 2);
  return /on fold/.test(cut) ? 1 : N >> 1;
}

/**
 * Where a piece's run of kind `K` is (with any dart mouths in it): the runs, the polyline (left end first: the CB
 * side, or the right end when `fwd` is false), and the seams next to its left and right ends (oriented from the run).
 */
function refOf(p, runs, K, fwd = true) {
  let best = null;
  for (let r = 0; r < runs.length; r++) {
    if (runs[r].kind !== K && runs[r].kind !== 'mouth') continue;
    let e = r;
    while (e + 1 < runs.length && (runs[e + 1].kind === K || runs[e + 1].kind === 'mouth')) e++;
    const list = runs.slice(r, e + 1).map((_, i) => r + i), len = list.reduce((s, i) => s + (runs[i].kind === K ? runs[i].edges.reduce((t, x) => t + edgeLen(p, x), 0) : 0), 0);
    if (len > 0 && (!best || len > best.len)) best = { list, len };
    r = e;
  }
  if (!best) return null;
  const e0 = runs[best.list[0]].edges[0], e1 = runs[best.list.at(-1)].edges.at(-1), n = p.pts.length;
  const poly = [];
  for (let e = e0; e <= e1; e++) poly.push(p.pts[e]);
  poly.push(p.pts[(e1 + 1) % n]);
  const asIs = (poly[0].x <= poly.at(-1).x) === fwd, R = runs.length;
  const before = { run: (best.list[0] - 1 + R) % R, atEnd: true }, after = { run: (best.list.at(-1) + 1) % R, atEnd: false };
  const seam = (s) => (runs[s.run].kind === 'chain' ? s : null);
  return { runs: best.list, len: best.len, poly: asIs ? poly : [...poly].reverse(), left: seam(asIs ? before : after), right: seam(asIs ? after : before) };
}
/** The arc-length place `t` along a polyline (extended past its ends) nearest to `q`, and the distance `d` from it. */
function project(poly, q) {
  let best = { t: 0, d: Infinity }, acc = 0;
  for (let i = 0; i + 1 < poly.length; i++) {
    const a = poly[i], b = poly[i + 1], L = dist(a, b) || 1e-9;
    let u = ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / (L * L);
    if (i > 0) u = Math.max(0, u);
    if (i + 2 < poly.length) u = Math.min(1, u);
    const d = Math.hypot(q.x - a.x - u * (b.x - a.x), q.y - a.y - u * (b.y - a.y));
    if (d < best.d) best = { t: acc + u * L, d };
    acc += L;
  }
  return best;
}

/** Insert a point `len` from the far end of seam run `r` (touching the reference at `atEnd`) and mark that part 'slit'. */
function slit(p, runs, s, len) {
  const edges = runs[s.run].edges, order = s.atEnd ? edges : [...edges].reverse(); // from the far (hem) end
  const total = edges.reduce((t, e) => t + edgeLen(p, e), 0), want = Math.min(len, total * 0.8);
  let acc = 0, j = 0;
  while (acc + edgeLen(p, order[j]) < want) acc += edgeLen(p, order[j++]);
  const e = order[j], L = edgeLen(p, e), a = p.pts[e], b = p.pts[(e + 1) % p.pts.length], u = s.atEnd ? (want - acc) / L : 1 - (want - acc) / L;
  p.pts.splice(e + 1, 0, { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
  p.kinds.splice(e + 1, 0, p.kinds[e]);
  const lo = s.atEnd ? edges[0] : e + 1, hi = s.atEnd ? e : edges.at(-1) + 1;
  for (let i = lo; i <= hi; i++) p.kinds[i] = 'slit';
}

// ---------- the body: its radius round the torso, the waist ring, the arms ----------
/** The torso's radius about its centre line by height and angle (arms left out), as a lookup r(theta, z). */
function radii(pos, arm, cy) {
  let z0 = Infinity, z1 = -Infinity;
  for (let i = 2; i < pos.length; i += 3) { z0 = Math.min(z0, pos[i]); z1 = Math.max(z1, pos[i]); }
  const DZ = 0.02, NA = 48, NZ = Math.ceil((z1 - z0) / DZ) + 1, R = new Float64Array(NZ * NA);
  const ai = (th) => ((Math.round((th / (2 * Math.PI)) * NA) % NA) + NA) % NA;
  for (let i = 0; i < pos.length; i += 3) {
    if (arm[i / 3]) continue;
    const dx = pos[i], dy = pos[i + 1] - cy, k = Math.round((pos[i + 2] - z0) / DZ) * NA + ai(Math.atan2(dy, dx));
    R[k] = Math.max(R[k], Math.hypot(dx, dy));
  }
  for (let j = 0; j < NZ; j++) for (let a = 0; a < NA; a++) { // gaps (between the legs, above the head): the nearest found
    if (R[j * NA + a]) continue;
    for (let s = 1; s <= NA / 2; s++) { const v = Math.max(R[j * NA + (a + s) % NA], R[j * NA + (a - s + NA) % NA]); if (v) { R[j * NA + a] = v; break; } }
  }
  return (th, z) => R[Math.min(NZ - 1, Math.max(0, Math.round((z - z0) / DZ))) * NA + ai(th)];
}
/** An arm's axis (shoulder to wrist), its top point, its radius near the top and a frame across it. */
function armFrame(pos, arm, side) {
  const P = [];
  for (let i = 0; i < pos.length; i += 3) if (arm[i / 3] && pos[i] * side > 0) P.push([pos[i], pos[i + 1], pos[i + 2]]);
  const c = [0, 1, 2].map((k) => P.reduce((s, q) => s + q[k], 0) / P.length);
  const C = [0, 1, 2].map((a) => [0, 1, 2].map((b) => P.reduce((s, q) => s + (q[a] - c[a]) * (q[b] - c[b]), 0)));
  let ax = [side, 0, -1];
  for (let k = 0; k < 40; k++) ax = unit(C.map((row) => dot(row, ax))); // power iteration: the long direction
  if (ax[0] * side < 0) ax = ax.map((x) => -x);
  const ts = P.map((q) => dot(sub(q, c), ax)), t0 = Math.min(...ts);
  const top = c.map((x, k) => x + ax[k] * t0);
  const rs = P.filter((_, i) => ts[i] < t0 + 0.15).map((q) => { const v = sub(q, top), t = dot(v, ax); return Math.hypot(...v.map((x, k) => x - ax[k] * t)); }).sort((a, b) => a - b);
  const e1 = unit([-ax[0] * ax[2], -ax[1] * ax[2], 1 - ax[2] * ax[2]]), e2 = cross(ax, e1);
  return { ax, top, r: rs[rs.length >> 1], e1, e2 };
}

// ---------- the garment ----------
/** The basic bodice (or blazer) the sleeves are shown on, as style pieces. */
function bodyPieces(c) {
  if (c.edges) { const o = blazerOutlines(c); return [makePiece('Blazer back', o.back, 'Cut 2', 'back', { darts: dartVs(c.darts.back) }), makePiece('Blazer front', o.front, 'Cut 2', 'front', { darts: dartVs(c.darts.front1) })]; }
  const e = blockEdges({ ...c, pieces: null }); // the block's own outlines, not the style's
  return [makePiece('Bodice back', e.back, 'Cut 2', 'back', { darts: dartVs(c.darts.back) }), makePiece('Bodice front', e.front, 'Cut 1 on fold', 'front', { darts: dartVs(c.darts.front1) })];
}

/**
 * The tiers of a style: groups of pieces that go round the body (or an arm) together, CB to CF, each half mirrored.
 * { type: 'shoulder' | 'waist' | 'attach' | 'neck' | 'arm' | 'godet', ref: the kind it hangs from, parent, parentKind,
 *   sides: { 1: [slot …], -1: [slot …] } (slot: { pi, fwd }), whole (one piece round the body), tube (round an arm), layer }
 */
export function tiersOf(pieces, family, halfWaist) {
  const tiers = [], used = new Set();
  const make = (type, ref, list, extra = {}) => {
    const t = { type, ref, sides: { 1: [], [-1]: [] }, whole: false, tube: type === 'arm', layer: 0, ...extra };
    let singles = 0;
    for (const pi of [...list].sort((a, b) => pieces[a].minX - pieces[b].minX)) {
      used.add(pi);
      const p = pieces[pi], k = perSide(p.cut), runs = runsOf(p), rf = refOf(p, runs, ref);
      const self = (s) => s && [...runs[s.run].kinds].some((x) => SELF.has(x));
      if (k > 0 || type === 'arm') { for (let i = 0; i < Math.max(1, k); i++) { t.sides[1].push({ pi, fwd: true }); t.sides[-1].push({ pi, fwd: true }); } continue; }
      if (self(rf?.left) && self(rf?.right)) { t.whole = true; t.sides[1].push({ pi, fwd: true }); continue; } // one piece round the body
      const fwd = !(self(rf?.left) && !self(rf?.right)); // a single piece (a wrap front): its own edge at CF
      t.sides[singles++ % 2 ? -1 : 1].push({ pi, fwd, single: true });
    }
    tiers.push(t);
    return t;
  };
  const idx = pieces.map((_, i) => i), with_ = (f) => idx.filter((i) => !used.has(i) && f(pieces[i]));
  if (family === 'sleeve') {
    const body = with_((p) => has(p, 'shoulder'));
    make('arm', 'armhole', with_(() => true).filter((i) => !body.includes(i)), { parent: make('shoulder', 'hem', body) });
    return tiers;
  }
  const top = with_((p) => has(p, 'shoulder') || has(p, 'armhole')); // bodice and blazer panels (a princess side panel: the armhole only)
  const shoulder = top.length ? make('shoulder', top.some((i) => has(pieces[i], 'hem')) ? 'hem' : 'join', top) : null;
  const collars = with_((p) => has(p, 'neck'));
  if (collars.length && shoulder) make('neck', 'neck', collars, { parent: shoulder, parentKind: 'neck' }); // a collar: on a bodice's neckline
  let cur = null, list = [], layer = 0, prev = null;
  const close = () => {
    if (!list.length) return;
    const t = make('waist', 'waist', list);
    if (prev && list.every((i) => /lining/i.test(pieces[i].cut))) t.layer = ++layer; // a lining: a second layer at the waist
    else if (prev) Object.assign(t, { type: 'attach', parent: prev, parentKind: 'hem' }); // a flounce: on the hem above
    prev = t; list = [];
  };
  for (const pi of with_((p) => has(p, 'waist'))) {
    const p = pieces[pi], whole = perSide(p.cut) === 0;
    const half = list.reduce((s, i) => s + kindLen(pieces[i], 'waist') * Math.max(1, perSide(pieces[i].cut)), 0);
    const singles = list.filter((i) => perSide(pieces[i].cut) === 0).length;
    const lining = (i) => /lining/i.test(pieces[i].cut); // a lining starts its own layer, however small the self (a child's skirt)
    if (list.length && (half >= 0.8 * halfWaist || cur || lining(pi) !== lining(list[0])) && singles % 2 === 0) close();
    cur = whole && !singles ? pi : null;
    list.push(pi);
  }
  close();
  const yokeTier = tiers.find((t) => t.type === 'waist' && t.sides[1].some((s) => has(pieces[s.pi], 'yoke')));
  const lower = with_((p) => has(p, 'yoke'));
  if (lower.length) make('attach', 'yoke', lower, { parent: yokeTier, parentKind: 'yoke' });
  const godets = with_((p) => has(p, 'godet'));
  if (godets.length) make('godet', 'godet', godets, { parent: tiers.find((t) => t.type === 'waist') });
  const strapless = with_((p) => has(p, 'hem') && has(p, 'neck')); // a bustier: hung at the waist by its hem (story 10.8)
  if (strapless.length) make('waist', 'hem', strapless);
  const left = with_(() => true);
  if (left.length) throw new Error(`${pieces[left[0]].name}: no place on the body for it yet`);
  return tiers;
}

/**
 * Drape drafted style `c` (js/styles draftStyle) on a body, as js/drape.js drape() does a block.
 * Returns the same as drape(), its stats with the median distance of the cloth from the body.
 */
export function drapeStyle(c, body, { waistZ = body.landmarks.waist, steps = 220, iterations = 8, h = SPACING, gravity = 1 } = {}) {
  // a sleeve of any family (stretch, kids) is set into the bodice as the sleeve styles are; inner pieces (a pocket bag,
  // a fly, bust cups) are not draped (story 10.8)
  const st = styleById(c.style), family = st?.family === 'sleeve' || /sleeve/.test(c.style ?? '') ? 'sleeve' : st?.family ?? 'skirt';
  const outer = c.pieces.filter((pc) => !pc.inner);
  const src = family === 'sleeve' ? [...bodyPieces(c), ...outer] : outer;
  // a large garment (a double circle, a ball skirt) is meshed coarser, so it drapes in about the time of a block
  const cloth = src.reduce((a, pc) => a + Math.abs(area(pc.pts)) * 2 * Math.max(1, perSide(pc.cut)), 0);
  h = Math.max(h, Math.sqrt(cloth / (0.866 * MAX_POINTS)));
  const pieces = src.map((pc) => prepare(pc, h));
  const pos = body.positions, cy = torsoCentre(pos, body.arm), R = radii(pos, body.arm, cy);
  // the waist ring: clear of the tummy and hips just below the waist, a second layer (a lining) 8 mm further out
  const ringAt = (f, layer = 0) => { const th = Math.PI / 2 - 2 * Math.PI * f, r = Math.max(R(th, waistZ), R(th, waistZ - 0.02), R(th, waistZ - 0.04)) + 0.01 + layer * 0.008; return [r * Math.cos(th), cy + r * Math.sin(th), waistZ]; };
  let girth = 0;
  for (let k = 0; k < 96; k++) { const a = ringAt(k / 96), b = ringAt((k + 1) / 96); girth += Math.hypot(...sub(a, b)); }
  const tiers = tiersOf(pieces, family, girth / 2 / M);

  // godets: the seams they are set into are slit from the hem
  const godetSeams = [];
  for (const t of tiers.filter((x) => x.type === 'godet')) {
    const slots = t.parent.sides[1], done = new Set();
    t.sides[1].forEach((g, j) => {
      if (j + 1 >= slots.length) throw new Error('more godets than seams to set them in');
      const A = slots[j], B = slots[j + 1], gp = pieces[g.pi], legs = Math.max(kindLen(gp, 'godet'), kindLen(gp, 'godet2'));
      for (const [S, side] of [[A, 'right'], [B, 'left']]) {
        if (done.has(`${S.pi}${side}`)) continue;
        done.add(`${S.pi}${side}`);
        const p = pieces[S.pi], runs = runsOf(p);
        slit(p, runs, refOf(p, runs, 'waist', S.fwd)[side], legs);
      }
      godetSeams.push({ g: j, A: j, B: j + 1 });
    });
  }

  // runs, and how many points each: sewn runs the same
  const runs = pieces.map(runsOf);
  const ref = (pi, K, fwd) => refOf(pieces[pi], runs[pi], K, fwd);
  const len = (pi, r) => runs[pi][r].edges.reduce((s, e) => s + edgeLen(pieces[pi], e), 0);
  const N = runs.map((rs, pi) => rs.map((r, i) => (r.kind === 'mouth' ? 1 : count(len(pi, i), h))));
  const pairs = [];
  const tie = (a, b) => pairs.push([a, b]);
  const own = (pi, k) => runs[pi].findIndex((r) => r.kind === k);
  const neighbours = (t) => {
    const out = [];
    for (const s of [1, -1]) {
      const sl = t.sides[s];
      for (let i = 0; i + 1 < sl.length; i++) out.push([s, sl[i], sl[i + 1]]);
      if (t.tube) out.push([s, sl.at(-1), sl[0]]);
    }
    return out;
  };
  for (const t of tiers) {
    if (t.type === 'godet') continue;
    for (const [, A, B] of neighbours(t)) {
      const a = ref(A.pi, t.ref, A.fwd).right, b = ref(B.pi, t.ref, B.fwd).left;
      if (a && b) tie([A.pi, a.run], [B.pi, b.run]);
    }
    if (t.whole) { const r = ref(t.sides[1][0].pi, t.ref, true); tie([t.sides[1][0].pi, r.left.run], [t.sides[1][0].pi, r.right.run]); }
    const ins = [...new Set(t.sides[1].map((s) => s.pi))].filter((pi) => own(pi, 'inseam') >= 0);
    if (ins.length === 2) tie([ins[0], own(ins[0], 'inseam')], [ins[1], own(ins[1], 'inseam')]);
  }
  const shoulders = [], necks = [];
  for (const t of tiers.filter((x) => x.type === 'shoulder')) {
    const sl = t.sides[1], L = sl.map((s) => ref(s.pi, t.ref, s.fwd).len), S = L.reduce((a, b) => a + b, 0);
    let off = 0;
    const withS = sl.map((s, i) => { const o = off; off += L[i]; return { ...s, back: o + L[i] / 2 < S / 2 }; }).filter((s) => own(s.pi, 'shoulder') >= 0);
    const backs = withS.filter((s) => s.back), fronts = withS.filter((s) => !s.back).reverse();
    for (let i = 0; i < Math.min(backs.length, fronts.length); i++) { shoulders.push([backs[i], fronts[i]]); tie([backs[i].pi, own(backs[i].pi, 'shoulder')], [fronts[i].pi, own(fronts[i].pi, 'shoulder')]); }
    const bn = backs.find((x) => own(x.pi, 'neck') >= 0), fn = fronts.find((x) => has(pieces[x.pi], 'collar') && own(x.pi, 'neck') >= 0);
    if (bn && fn) { necks.push([bn, fn]); tie([bn.pi, own(bn.pi, 'neck')], [fn.pi, own(fn.pi, 'neck')]); } // a collar cut with the front (shawl): sewn to the back neck
  }
  for (const { g, A, B } of godetSeams) {
    const t = tiers.find((x) => x.type === 'godet'), gp = t.sides[1][g].pi, sl = t.parent.sides[1];
    tie([gp, own(gp, 'godet')], [sl[A].pi, slitRun(runs, sl[A].pi, 'right', ref(sl[A].pi, 'waist', sl[A].fwd))]);
    tie([gp, own(gp, 'godet2')], [sl[B].pi, slitRun(runs, sl[B].pi, 'left', ref(sl[B].pi, 'waist', sl[B].fwd))]);
  }
  const root = new Map(), find = (k) => (root.get(k) ?? k) === k ? k : find(root.get(k));
  for (const [a, b] of pairs) root.set(find(`${a}`), find(`${b}`));
  const most = new Map();
  N.forEach((rs, pi) => rs.forEach((n, r) => { const k = find(`${[pi, r]}`); most.set(k, Math.max(most.get(k) ?? 0, n)); }));
  N.forEach((rs, pi) => rs.forEach((_, r) => { if (rs[r] > 1) rs[r] = most.get(find(`${[pi, r]}`)); }));
  const meshes = pieces.map((p, pi) => meshPiece({ pts: p.pts, starts: p.pts.map((_, i) => i) }, runs[pi].map((r, i) => ({ edges: r.edges, n: N[pi][i] })), p.holes, h));

  // place every copy
  const P = [], tris = [], out = [], copies = [];
  const at = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
  const add = (pi, name, place) => {
    const s0 = P.length / 3, m = meshes[pi];
    m.uv.forEach((q, k) => P.push(...place(q, k)));
    const cp = { pi, s0, ids: (list) => list.map((v) => v + s0) };
    copies.push(cp); out.push({ name, start: s0, count: m.uv.length });
    return cp;
  };
  const outside = (th, z, r) => Math.max(r, R(th, z) + 0.015);
  const placed = new Map(); // tier -> { [side]: [copy per slot] }
  const tCache = new Map();
  const tVals = (pi, K, fwd) => {
    const key = `${pi}|${K}|${fwd}`;
    if (!tCache.has(key)) { const pl = ref(pi, K, fwd).poly; tCache.set(key, meshes[pi].uv.map((q) => project(pl, q))); }
    return tCache.get(key);
  };
  const name = (pi, s) => (s > 0 ? pieces[pi].name : `${pieces[pi].name} (other half)`);

  for (const t of tiers) {
    const got = { 1: [], [-1]: [] };
    placed.set(t, got);
    for (const s of t.whole ? [1] : [1, -1]) {
      const sl = t.sides[s];
      if (t.type === 'shoulder') {
        const L = sl.map((x) => ref(x.pi, t.ref, x.fwd).len), S = L.reduce((a, b) => a + b, 0);
        const H = Math.max(...sl.map((x) => shoulderTop(pieces[x.pi]) - avgY(ref(x.pi, t.ref, x.fwd).poly))); // hem to the neck point
        const hemZ = body.landmarks.nape + 0.06 - H * M;
        let off = 0;
        for (const [i, x] of sl.entries()) {
          const tv = tVals(x.pi, t.ref, x.fwd), hy = avgY(ref(x.pi, t.ref, x.fwd).poly), o = off, back = o + L[i] / 2 < S / 2;
          got[s].push(add(x.pi, name(x.pi, s), (q, k) => {
            const sg = (o + tv[k].t) * M, z = hemZ + (q.y - hy) * M;
            const th = back ? Math.PI / 2 - s * sg / 0.175 : -Math.PI / 2 + s * (S * M - sg) / 0.175, r = R(th, z) + 0.03;
            return [r * Math.cos(th), cy + r * Math.sin(th), z];
          }));
          off += L[i];
        }
      } else if (t.type === 'waist' || t.type === 'attach') {
        const T = sl.reduce((a, x) => a + ref(x.pi, t.ref, x.fwd).len, 0) * (t.whole ? 1 : 2);
        const base = t.type === 'waist' ? (f) => ringAt(f, t.layer) : ringPos(ringOf(placed.get(t.parent), t.parent, t.parentKind), at);
        let off = 0;
        for (const x of sl) {
          const rf = ref(x.pi, t.ref, x.fwd), tv = tVals(x.pi, t.ref, x.fwd), o = off, p = pieces[x.pi];
          const D = Math.max(...tv.map((v) => v.d)) * M || 1, ratio = kindLen(p, 'hem') / (kindLen(p, t.ref) || 1);
          const phi = Math.min(1.2, Math.atan(Math.max(0, ratio - 1) * 0.13 / D));
          got[s].push(add(x.pi, name(x.pi, s), (q, k) => {
            const f0 = (o + tv[k].t) / T, f = s > 0 ? f0 : 1 - f0, b = base(f), d = tv[k].d * M;
            const th = Math.atan2(b[1] - cy, b[0]), z = b[2] - d * Math.cos(phi) - (t.type === 'waist' ? 0 : 0.01), r = outside(th, z, Math.hypot(b[0], b[1] - cy) + d * Math.sin(phi));
            return [r * Math.cos(th), cy + r * Math.sin(th), z];
          }));
          off += rf.len;
        }
      } else if (t.type === 'neck') {
        const T = sl.reduce((a, x) => a + ref(x.pi, 'neck', x.fwd).len, 0) * 2, base = ringPos(ringOf(placed.get(t.parent), t.parent, 'neck'), at);
        let off = 0;
        for (const x of sl) {
          const tv = tVals(x.pi, 'neck', x.fwd), o = off;
          got[s].push(add(x.pi, name(x.pi, s), (q, k) => {
            const f0 = (o + tv[k].t) / T, b = base(s > 0 ? f0 : 1 - f0), d = tv[k].d * M, rad = unit([b[0], b[1] - cy, 0]);
            return [b[0] + rad[0] * d * 0.35, b[1] + rad[1] * d * 0.35, b[2] + d * 0.94];
          }));
          off += ref(x.pi, 'neck', x.fwd).len;
        }
      } else if (t.type === 'arm') {
        const fr = armFrame(pos, body.arm, s), W = sl.reduce((a, x) => a + width(pieces[x.pi]), 0), top = Math.max(...sl.map((x) => Math.max(...pieces[x.pi].pts.map((q) => q.y))));
        const rr = Math.max((W * M) / (2 * Math.PI), fr.r + 0.015) + 0.01, cap = capOf(pieces[sl[0].pi]);
        let off = 0;
        for (const x of sl) {
          const p = pieces[x.pi], o = off;
          got[s].push(add(x.pi, name(x.pi, s), (q) => {
            const ph = (2 * Math.PI * (o + q.x - p.minX - (cap - pieces[sl[0].pi].minX))) / W, a = 0.02 + (top - q.y) * M;
            return [0, 1, 2].map((k) => fr.top[k] + fr.ax[k] * a + rr * (Math.cos(ph) * fr.e1[k] + Math.sin(ph) * fr.e2[k]));
          }));
          off += width(p);
        }
      } else { // godets: in the slit seams, point up, spread along the hem
        const par = placed.get(t.parent)[s], psl = t.parent.sides[s];
        for (const { g, A, B } of godetSeams) {
          const x = sl[g], gp = pieces[x.pi], apexRun = runs[x.pi][own(x.pi, 'godet')];
          const apex = gp.pts[apexRun.edges.at(-1) + 1];
          const mid = { x: avg(gp.pts.map((q) => q.x)), y: avg(gp.pts.map((q) => q.y)) }, dn = (() => { const l = dist(mid, apex); return { x: (mid.x - apex.x) / l, y: (mid.y - apex.y) / l }; })();
          const sa = slitRun(runs, psl[A].pi, 'right', ref(psl[A].pi, 'waist', psl[A].fwd)), top3 = at(par[A].s0 + meshes[psl[A].pi].run[sa][0]);
          const ca = centroid(par[A], meshes, P), cb = centroid(par[B], meshes, P), tan = unit([cb[0] - ca[0], cb[1] - ca[1], 0]), rad = unit([top3[0], top3[1] - cy, 0]);
          got[s].push(add(x.pi, name(x.pi, s), (q) => {
            const v = { x: q.x - apex.x, y: q.y - apex.y }, down = v.x * dn.x + v.y * dn.y, across = v.x * -dn.y + v.y * dn.x;
            return [0, 1, 2].map((k) => top3[k] + (tan[k] * across - (k === 2 ? down : 0)) * M + rad[k] * 0.01);
          }));
        }
      }
    }
  }

  // sew
  const sewn = [], drawn = [], strips = [], tacks = [];
  const sew = (A, B, line = true) => {
    for (let k = 0; k < A.length; k++) {
      if (A[k] !== B[k]) { sewn.push([A[k], B[k]]); if (line) drawn.push([A[k], B[k]]); }
      if (k && A[k] !== B[k] && A[k - 1] !== B[k - 1]) strips.push(A[k - 1], A[k], B[k], A[k - 1], B[k], B[k - 1]);
    }
  };
  const seamIds = (cp, s) => { const ids = cp.ids(meshes[cp.pi].run[s.run]); return s.atEnd ? ids.reverse() : ids; };
  const line = (pi, s) => ![...runs[pi][s.run].kinds].every((k) => k === 'fold');
  for (const t of tiers) {
    const got = placed.get(t);
    // darts
    for (const s of [1, -1]) for (const cp of got[s]) for (let l = 0; l < meshes[cp.pi].legs.length; l += 2) sew(cp.ids(meshes[cp.pi].legs[l]), cp.ids(meshes[cp.pi].legs[l + 1]));
    if (t.type === 'godet') {
      for (const s of [1, -1]) {
        const psl = t.parent.sides[s], par = placed.get(t.parent)[s];
        for (const [i, { A, B }] of godetSeams.entries()) {
          const cp = got[s][i], gi = cp.pi;
          const legA = cp.ids(meshes[gi].run[own(gi, 'godet')]).reverse(), legB = cp.ids(meshes[gi].run[own(gi, 'godet2')]); // both from the point down
          const sa = par[A].ids(meshes[psl[A].pi].run[slitRun(runs, psl[A].pi, 'right', ref(psl[A].pi, 'waist', psl[A].fwd))]);
          const sb = par[B].ids(meshes[psl[B].pi].run[slitRun(runs, psl[B].pi, 'left', ref(psl[B].pi, 'waist', psl[B].fwd))]);
          const top = (ids) => ids[0] === ids.at(-1) ? ids : (P[ids[0] * 3 + 2] >= P[ids.at(-1) * 3 + 2] ? ids : [...ids].reverse());
          const near0 = (a, b) => Math.hypot(...sub(at(a.at(-1)), at(b.at(-1))));
          const [l1, l2] = near0(legA, top(sa)) + near0(legB, top(sb)) <= near0(legB, top(sa)) + near0(legA, top(sb)) ? [legA, legB] : [legB, legA];
          sew(l1, top(sa)); sew(l2, top(sb));
        }
      }
      continue;
    }
    for (const [s, A, B] of neighbours(t)) {
      if (t.whole && s < 0) continue;
      const ia = t.sides[s].indexOf(A), ib = t.sides[s].indexOf(B);
      const a = ref(A.pi, t.ref, A.fwd).right, b = ref(B.pi, t.ref, B.fwd).left;
      if (a && b) sew(seamIds(got[s][ia], a), seamIds(got[s][ib], b));
    }
    if (t.whole) { const r = ref(t.sides[1][0].pi, t.ref, true); sew(seamIds(got[1][0], r.left), seamIds(got[1][0], r.right)); }
    else if (!t.tube) { // the centre back and CF (a fold, a CF seam) to the other half
      const first = ref(t.sides[1][0].pi, t.ref, true), lastS = t.sides[1].at(-1), last = ref(lastS.pi, t.ref, lastS.fwd);
      if (first.left) sew(seamIds(got[1][0], first.left), seamIds(got[-1][0], first.left), line(t.sides[1][0].pi, first.left));
      if (last.right && !lastS.single) sew(seamIds(got[1].at(-1), last.right), seamIds(got[-1].at(-1), last.right), line(lastS.pi, last.right));
    }
    const ins = [...new Set(t.sides[1].map((x) => x.pi))].filter((pi) => own(pi, 'inseam') >= 0);
    if (ins.length === 2) {
      for (const s of [1, -1]) {
        const ca = got[s][t.sides[s].findIndex((x) => x.pi === ins[0])], cb = got[s][t.sides[s].findIndex((x) => x.pi === ins[1])];
        sew(down(ca.ids(meshes[ins[0]].run[own(ins[0], 'inseam')]), P), down(cb.ids(meshes[ins[1]].run[own(ins[1], 'inseam')]), P));
      }
    }
    if (t.type === 'shoulder') {
      for (const s of [1, -1]) {
        for (const [bk, fr] of shoulders) {
          const cb = got[s][t.sides[s].findIndex((x) => x.pi === bk.pi)], cf = got[s][t.sides[s].findIndex((x) => x.pi === fr.pi)];
          const a = byT(cb, bk, 'shoulder', true), b = byT(cf, fr, 'shoulder', false);
          sew(a, b); tacks.push(...a, ...b); // hung from the shoulders
        }
        for (const [bk, fr] of necks) sew(toShoulder(got[s][t.sides[s].findIndex((x) => x.pi === bk.pi)], bk.pi), toShoulder(got[s][t.sides[s].findIndex((x) => x.pi === fr.pi)], fr.pi));
      }
      for (const [, fr] of necks) { // the collar's centre back seam: each half to the other
        const i = t.sides[1].findIndex((x) => x.pi === fr.pi), ids = meshes[fr.pi].run[own(fr.pi, 'collar')];
        sew(got[1][i].ids(ids), got[-1][i].ids(ids));
      }
    }
    if (t.type === 'attach' || t.type === 'neck') ringSew(ringOf(got, t, t.ref), ringOf(placed.get(t.parent), t.parent, t.parentKind));
    if (t.type === 'arm') {
      for (const s of [1, -1]) {
        const child = loopOf(got[s], t.sides[s], 'armhole', 'armhole'), parent = loopOf(placed.get(t.parent)[s], t.parent.sides[s], 'armhole', 'hem');
        const a = child.map(({ v, f }) => ({ v, f: (f + 0.5) % 1 })), b = child.map(({ v, f }) => ({ v, f: (1.5 - f) % 1 }));
        const cost = (ring) => [0.1, 0.3, 0.7, 0.9].reduce((n, f) => n + Math.hypot(...sub(ringPos(ring, at)(f), ringPos(parent, at)(f))), 0);
        ringSew(cost(a) <= cost(b) ? a : b, parent);
      }
    }
  }
  /** A neck run's points, the end at the shoulder last. */
  function toShoulder(cp, pi) { const r = own(pi, 'neck'), ids = meshes[pi].run[r]; return cp.ids(runs[pi][(r + 1) % runs[pi].length].kind === 'shoulder' ? ids : [...ids].reverse()); }
  function byT(cp, slot, K, asc) { const tv = tVals(cp.pi, has(pieces[cp.pi], 'hem') ? 'hem' : 'join', slot.fwd), ids = meshes[cp.pi].run[own(cp.pi, K)]; const l = tv[ids[0]].t <= tv[ids.at(-1)].t === asc ? ids : [...ids].reverse(); return cp.ids(l); }
  /** A tier's run of kind K round the body (both halves, CB to CF and back) as [{ v, f }], f: 0..1 round, 0 at CB. */
  function ringOf(got, t, K) {
    const out = [];
    for (const s of t.whole ? [1] : [1, -1]) {
      const list = [];
      t.sides[s].forEach((x, i) => {
        const r = ref(x.pi, K, x.fwd);
        if (!r) return;
        const tv = tVals(x.pi, t.ref, x.fwd), uv = meshes[x.pi].uv;
        let ids = [], zero = []; // vertices, and which steps between them are a dart's mouth (closed: no length)
        for (const ri of r.runs) { const run = meshes[x.pi].run[ri]; ids.push(...(ids.length ? run.slice(1) : run)); zero.push(...run.slice(1).map(() => runs[x.pi][ri].kind === 'mouth')); }
        if (tv[ids[0]].t > tv[ids.at(-1)].t) { ids = ids.reverse(); zero = zero.reverse(); }
        ids.forEach((v, j) => list.push({ v: got[s][i].s0 + v, l: j && !zero[j - 1] ? dist(uv[v], uv[ids[j - 1]]) : 0 }));
      });
      const T = list.reduce((a, o) => a + o.l, 0) || 1;
      let acc = 0;
      for (const o of list) { acc += o.l; out.push({ v: o.v, f: t.whole ? acc / T : s > 0 ? acc / (2 * T) : 1 - acc / (2 * T) }); }
    }
    return out;
  }
  /** One side's armhole (or sleeve crown) as a loop: [{ v, f }], f: 0..1 along it. */
  function loopOf(got, slots, K, by) {
    const list = [];
    slots.forEach((x, i) => {
      const r = ref(x.pi, K, x.fwd);
      if (!r) return;
      const ids = r.runs.flatMap((ri, j) => (j ? meshes[x.pi].run[ri].slice(1) : meshes[x.pi].run[ri])), tv = tVals(x.pi, by, x.fwd);
      const o = tv[ids[0]].t <= tv[ids.at(-1)].t ? ids : [...ids].reverse();
      o.forEach((v, j) => list.push({ v: got[i].s0 + v, l: j ? dist(meshes[x.pi].uv[v], meshes[x.pi].uv[o[j - 1]]) : 0 }));
    });
    const T = list.reduce((a, o) => a + o.l, 0);
    let acc = 0;
    return list.map((o) => { acc += o.l; return { v: o.v, f: acc / T }; });
  }
  function ringSew(child, parent) {
    let prevC = null, prevP = null;
    for (const { v, f } of child) {
      let best = parent[0], bd = Infinity;
      for (const p of parent) { const d = Math.min(Math.abs(p.f - f), 1 - Math.abs(p.f - f)); if (d < bd) { bd = d; best = p; } }
      if (best.v !== v) { sewn.push([v, best.v]); drawn.push([v, best.v]); }
      if (prevC !== null && prevC !== v) strips.push(prevC, v, best.v, prevC, best.v, prevP);
      prevC = v; prevP = best.v;
    }
  }

  // which way each copy faces: out of the body
  const field = bodyField(pos, body.indices);
  for (const cp of copies) {
    let w = 0;
    for (const tr of meshes[cp.pi].tris) {
      const [a, b, cc] = tr.map((v) => at(v + cp.s0)), n = cross(sub(b, a), sub(cc, a)), g = field.grad((a[0] + b[0] + cc[0]) / 3, (a[1] + b[1] + cc[1]) / 3, (a[2] + b[2] + cc[2]) / 3);
      w += dot(n, g);
    }
    for (const tr of meshes[cp.pi].tris) tris.push(...(w >= 0 ? tr : [tr[0], tr[2], tr[1]]).map((v) => v + cp.s0));
  }
  const X = new Float64Array(P), prev = new Float64Array(P), cons = [], tethers = [], edgeSet = new Map();
  for (const cp of copies) clothOf(meshes[cp.pi], cp.s0, 1, cons, edgeSet);
  for (const cp of copies) tethersOf(meshes[cp.pi].uv, cp.s0, 1, h, tethers);
  const pins = [];
  for (const t of tiers.filter((x) => x.type === 'waist')) for (const { v, f } of ringOf(placed.get(t), t, 'waist')) pins.push([v, ...ringAt(f, t.layer)]);
  // long-range tethers: no point further from the waist than the pattern allows (the weight of a long skirt cannot stretch it)
  const pinned = new Set(pins.map(([v]) => v)), anchors = [];
  for (const cp of copies) {
    const uv = meshes[cp.pi].uv, own = uv.map((_, k) => k).filter((k) => pinned.has(k + cp.s0));
    for (let k = 0; k < uv.length && own.length; k++) {
      let best = own[0], bd = Infinity;
      for (const j of own) { const d = dist(uv[k], uv[j]); if (d < bd) { bd = d; best = j; } }
      if (bd > 0) anchors.push([k + cp.s0, best + cp.s0, bd * M * 1.03]);
    }
  }
  const waistPins = pins.length; // the tacks are added to the pins as the garment starts to hang
  const collide = settle(X, prev, { cons, tethers, sewn, field, pins, tacks, anchors, steps, iterations, gravity });
  for (let k = 0; k < 8; k++) { // the stitches pulled tight
    for (const [a, b] of sewn) for (let j = 0; j < 3; j++) { const m = (X[a * 3 + j] + X[b * 3 + j]) / 2; X[a * 3 + j] = X[b * 3 + j] = m; }
  }
  collide(false, false);
  for (const [v, x, y, z] of pins.slice(0, waistPins)) { X[v * 3] = x; X[v * 3 + 1] = y; X[v * 3 + 2] = z; }
  return finish(X, tris, strips, drawn, sewn, field, out);
}
const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const avgY = (poly) => avg(poly.map((q) => q.y));
/** The highest point of a piece's shoulder, not of a collar cut with it; -Infinity if it has none (a princess side panel: left out of the max). */
const shoulderTop = (p) => Math.max(...p.pts.filter((_, i) => p.kinds[i] === 'shoulder' || p.kinds.at(i - 1) === 'shoulder').map((q) => q.y), -Infinity);
const width = (p) => Math.max(...p.pts.map((q) => q.x)) - p.minX;
/** The x of a sleeve's crown top. */
const capOf = (p) => p.pts.reduce((b, q) => (q.y > b.y ? q : b)).x;
const down = (ids, P) => (P[ids[0] * 3 + 2] >= P[ids.at(-1) * 3 + 2] ? ids : [...ids].reverse());
function centroid(cp, meshes, P) { const n = meshes[cp.pi].uv.length, c = [0, 0, 0]; for (let v = cp.s0; v < cp.s0 + n; v++) for (let k = 0; k < 3; k++) c[k] += P[v * 3 + k] / n; return c; }
/** The run index of the slit on a seam (the part below the godet's point). */
function slitRun(runs, pi, side, r) {
  const s = r[side], R = runs[pi].length;
  return (s.run + (s.atEnd ? -1 : 1) + R) % R; // the seam's part above it is next to the waist, the slit beyond
}
/** Position on a ring ([{ v, f }]) at f, between its points. */
function ringPos(ring, at) {
  const sorted = [...ring].sort((a, b) => a.f - b.f);
  return (f) => {
    let j = sorted.findIndex((o) => o.f >= f);
    if (j < 0) j = 0;
    const b = sorted[j], a = sorted.at(j - 1), span = ((b.f - a.f) + 1) % 1 || 1, u = (((f - a.f) + 1) % 1) / span;
    const A = at(a.v), B = at(b.v);
    return A.map((x, k) => x + (B[k] - x) * Math.min(1, u));
  };
}
