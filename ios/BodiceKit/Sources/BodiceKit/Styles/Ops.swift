// Pattern operations for the styles made from a block (js/styles/ops.js), line for line and in the same order of
// operations, so the goldens drafted by the web engine match to 1e-9". Pieces are closed outlines in inches (y up).
import Foundation

func near(_ a: Pt, _ b: Pt, _ e: Double = 1e-7) -> Bool { dist(a, b) < e }

/// `q` turned by `ang` (radians, counter-clockwise) about `c`.
func rotate(_ q: Pt, _ c: Pt, _ ang: Double) -> Pt {
    let s = sin(ang), k = cos(ang), d = sub(q, c)
    return P(c.x + d.x * k - d.y * s, c.y + d.x * s + d.y * k)
}
/// The angle that turns `from` onto `to` about `c` (radians, counter-clockwise, -π..π).
func angleBetween(_ c: Pt, _ from: Pt, _ to: Pt) -> Double {
    let a = atan2(from.y - c.y, from.x - c.x), b = atan2(to.y - c.y, to.x - c.x)
    var d = b - a
    while d > Double.pi { d -= 2 * Double.pi }
    while d < -Double.pi { d += 2 * Double.pi }
    return d
}
/// The angle that opens a gap of `width` at distance `len` from a hinge (radians).
func spreadAngle(_ width: Double, _ len: Double) -> Double { 2 * asin(min(1, width / (2 * len))) }
/// Signed area (positive: counter-clockwise).
func area(_ poly: [Pt]) -> Double {
    var s = 0.0
    for i in poly.indices {
        let a = poly[i], b = poly[(i + 1) % poly.count]
        s += a.x * b.y - b.x * a.y
    }
    return s / 2
}
/// Clip a closed outline to the side of a cut where `keep(q)` holds; `cross(a, b)` gives where edge a-b meets the cut.
func clip(_ poly: [Pt], _ keep: (Pt) -> Bool, _ cross: (Pt, Pt) -> Pt) -> [Pt] {
    var out: [Pt] = []
    for i in poly.indices {
        let a = poly[i], b = poly[(i + 1) % poly.count], ka = keep(a), kb = keep(b)
        if ka { out.append(a) }
        if ka != kb { out.append(cross(a, b)) }
    }
    return dedupe(out)
}
/// Consecutive repeated points removed (and the last if it repeats the first).
func dedupe(_ poly: [Pt]) -> [Pt] {
    var out: [Pt] = []
    for q in poly where out.isEmpty || !near(out[out.count - 1], q) { out.append(q) }
    while out.count > 1 && near(out[0], out[out.count - 1]) { out.removeLast() }
    return out
}
/// Where edge a-b meets the vertical x = X.
func atX(_ X: Double) -> (Pt, Pt) -> Pt {
    { a, b in P(X, a.y + (b.y - a.y) * (X - a.x) / (b.x - a.x)) }
}
/// Where edge a-b meets the curve y = f(x) (bisection: the edge meets it once).
func atCurve(_ f: @escaping (Double) -> Double) -> (Pt, Pt) -> Pt {
    { a, b in
        var lo = 0.0, hi = 1.0
        let g = { (t: Double) -> Double in
            let q = P(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)
            return q.y - f(q.x)
        }
        let s = jsSign(g(0))
        for _ in 0 ..< 50 {
            let m = (lo + hi) / 2
            if jsSign(g(m)) == s { lo = m } else { hi = m }
        }
        let t = (lo + hi) / 2
        return P(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)
    }
}
/// The outline split at the vertical x = X: (left part, right part).
func splitAtX(_ poly: [Pt], _ X: Double) -> ([Pt], [Pt]) {
    (clip(poly, { $0.x <= X + 1e-9 }, atX(X)), clip(poly, { $0.x >= X - 1e-9 }, atX(X)))
}
/// Slash from the hem up to `hinge` and turn the part on `side` ("left" or "right") about it by `ang`.
func pivot(_ poly: [Pt], _ hinge: Pt, _ side: String, _ ang: Double) -> [Pt] {
    let onSide = { (q: Pt) -> Bool in side == "right" ? q.x > hinge.x + 1e-9 : q.x < hinge.x - 1e-9 }
    var out: [Pt] = []
    for i in poly.indices {
        let a = poly[i], b = poly[(i + 1) % poly.count]
        out.append(onSide(a) ? rotate(a, hinge, ang) : a)
        let crosses = (a.x - hinge.x) * (b.x - hinge.x) < 0 && min(a.y, b.y) < hinge.y
        if crosses {
            let m = atX(hinge.x)(a, b)
            if m.y < hinge.y - 1e-9 { // below the hinge: the slash opens here
                if onSide(a) { out.append(rotate(m, hinge, ang)); out.append(m) } else { out.append(m); out.append(rotate(m, hinge, ang)) }
            }
        }
    }
    return dedupe(out)
}
/// Close a dart permanently: the part beyond the leg on `side` turns about the apex until that leg lies on the other.
func closeDart(_ poly: [Pt], _ dart: StyleDart, _ side: String) -> [Pt] {
    let leg = side == "right" ? dart.r : dart.l, other = side == "right" ? dart.l : dart.r
    let ang = angleBetween(dart.apex, leg, other)
    let i = poly.firstIndex { near($0, dart.apex, 1e-6) }
    let without = i.map { at in poly.enumerated().filter { $0.offset != at }.map(\.element) } ?? poly
    let turned = pivot(without, dart.apex, side, ang)
    let kept = turned.enumerated().filter { k, q in
        !(near(q, other, 1e-6) && turned.enumerated().contains { j, z in j != k && near(z, other, 1e-6) })
    }.map(\.element)
    return dedupe(kept) // the closed legs meet: one point
}
/// Points of the outline lower than `y` (the hem), in order: their indexes.
func hemIndexes(_ poly: [Pt], _ y: Double) -> [Int] { poly.indices.filter { poly[$0].y <= y + 1e-6 } }

/// Catmull–Rom, as js/styles/ops.js writes it.
func catmullRom(_ a: Double, _ b: Double, _ c: Double, _ d: Double, _ t: Double, _ t2: Double, _ t3: Double) -> Double {
    let t1: Double = 2 * b
    let tA: Double = (-a + c) * t
    let tB: Double = (2 * a - 5 * b + 4 * c - d) * t2
    let tC: Double = (-a + 3 * b - 3 * c + d) * t3
    return 0.5 * (t1 + tA + tB + tC)
}
/// The run of hem points (indexes `idx`, in outline order) replaced by a smooth curve through them.
func trueHem(_ poly: [Pt], _ idx: [Int], _ n: Int = 8) -> [Pt] {
    if idx.count < 3 { return poly }
    let run = idx.map { poly[$0] }
    var pts: [Pt] = []
    let get = { (k: Int) -> Pt in run[max(0, min(run.count - 1, k))] }
    for k in 0 ..< (run.count - 1) {
        let p0 = get(k - 1), p1 = get(k), p2 = get(k + 1), p3 = get(k + 2)
        for s in 0 ..< n {
            let t = Double(s) / Double(n), t2 = t * t, t3 = t2 * t
            pts.append(P(catmullRom(p0.x, p1.x, p2.x, p3.x, t, t2, t3), catmullRom(p0.y, p1.y, p2.y, p3.y, t, t2, t3)))
        }
    }
    pts.append(run[run.count - 1])
    let first = idx[0], last = idx[idx.count - 1]
    return dedupe(Array(poly[..<first]) + pts + Array(poly[(last + 1)...]))
}
/// The outline moved by (dx, dy).
func shift(_ poly: [Pt], _ dx: Double, _ dy: Double) -> [Pt] { poly.map { P($0.x + dx, $0.y + dy) } }
/// The outline mirrored about the vertical x = X (order reversed so it keeps its turning sense).
func mirrorX(_ poly: [Pt], _ X: Double) -> [Pt] { Array(poly.map { P(2 * X - $0.x, $0.y) }.reversed()) }
struct Bounds: Equatable, Sendable { var minX: Double, maxX: Double, minY: Double, maxY: Double }
/// Bounding box.
func bounds(_ polys: [[Pt]]) -> Bounds {
    let all = polys.flatMap { $0 }
    return Bounds(minX: all.map(\.x).min() ?? .infinity, maxX: all.map(\.x).max() ?? -.infinity,
                  minY: all.map(\.y).min() ?? .infinity, maxY: all.map(\.y).max() ?? -.infinity)
}
/// Length of an open polyline.
func polyLen(_ pts: [Pt]) -> Double {
    var s = 0.0
    if pts.count > 1 { for i in 1 ..< pts.count { s += dist(pts[i - 1], pts[i]) } }
    return s
}
/// An arc of `radius` about `c`, from angle a0 to a1 (radians), as `n` + 1 points.
func arc(_ c: Pt, _ radius: Double, _ a0: Double, _ a1: Double, _ n: Int = 24) -> [Pt] {
    (0 ... n).map { i in
        let t = a0 + (a1 - a0) * Double(i) / Double(n)
        return P(c.x + radius * cos(t), c.y + radius * sin(t))
    }
}
/// The run of an outline from `a` to `b` (both on it) that is not the direct edge a-b.
func pathBetween(_ poly: [Pt], _ a: Pt, _ b: Pt) throws -> [Pt] {
    let n = poly.count
    guard let i = poly.firstIndex(where: { near($0, a, 1e-6) }), let j = poly.firstIndex(where: { near($0, b, 1e-6) }) else {
        throw DraftError(message: "pathBetween: point not on the outline")
    }
    if i == j { throw DraftError(message: "pathBetween: the two points are the same") }
    var fwd: [Pt] = [], back: [Pt] = []
    var k = i
    while true { fwd.append(poly[k]); if k == j { break }; k = (k + 1) % n }
    k = i
    while true { back.append(poly[k]); if k == j { break }; k = (k - 1 + n) % n }
    return fwd.count >= back.count ? fwd : back
}
/// Catmull–Rom through `pts` (`n` points a span): a smooth curve through every point.
func smooth(_ pts: [Pt], _ n: Int = 8) -> [Pt] {
    if pts.count < 3 { return pts }
    let get = { (k: Int) -> Pt in pts[max(0, min(pts.count - 1, k))] }
    var out: [Pt] = []
    for k in 0 ..< (pts.count - 1) {
        let p0 = get(k - 1), p1 = get(k), p2 = get(k + 1), p3 = get(k + 2)
        for s in 0 ..< n {
            let t = Double(s) / Double(n), t2 = t * t, t3 = t2 * t
            out.append(P(catmullRom(p0.x, p1.x, p2.x, p3.x, t, t2, t3), catmullRom(p0.y, p1.y, p2.y, p3.y, t, t2, t3)))
        }
    }
    out.append(pts[pts.count - 1])
    return out
}

// ---- tagged outlines (bodice, blazer, sleeve and collar styles) ----
/// A point tagged with `k`, the kind of the edge that leaves it (its sewing allowance).
struct TPt: Equatable, Sendable {
    var x: Double, y: Double, k: String
    var pt: Pt { P(x, y) }
}
func tag(_ q: Pt, _ k: String) -> TPt { TPt(x: q.x, y: q.y, k: k) }
/// A tagged point turned about `c` (it keeps its kind).
func turnT(_ q: TPt, _ c: Pt, _ ang: Double) -> TPt { tag(rotate(q.pt, c, ang), q.k) }
/// Repeated points removed; a removed point's edge kind passes to the point kept.
func dedupeT(_ poly: [TPt]) -> [TPt] {
    var out: [TPt] = []
    for q in poly {
        if let last = out.last, near(last.pt, q.pt) { out[out.count - 1] = tag(last.pt, q.k) } else { out.append(q) }
    }
    while out.count > 1 && near(out[0].pt, out[out.count - 1].pt) { out.removeLast() }
    return out
}
/// A tagged outline from runs [(points, kind) …], each run starting where the one before ends.
func runs(_ list: [([Pt], String)]) -> [TPt] { dedupeT(list.flatMap { pts, k in pts.map { tag($0, k) } }) }
/// Plain points and edge kinds of a tagged outline.
func untag(_ poly: [TPt]) -> (pts: [Pt], kinds: [String]) { (poly.map(\.pt), poly.map(\.k)) }
/// Index of the outline point nearest to `q`.
func nearestIndex(_ poly: [TPt], _ q: Pt) -> Int {
    var b = 0
    for i in poly.indices where dist(poly[i].pt, q) < dist(poly[b].pt, q) { b = i }
    return b
}
/// The outline with `q` made a vertex (on its nearest edge; an existing vertex within 1e-6 is reused).
func withVertex(_ poly: [TPt], _ q: Pt) throws -> [TPt] {
    var best = 0, bd = Double.infinity, bt = 0.0
    for i in poly.indices {
        let a = poly[i].pt, b = poly[(i + 1) % poly.count].pt, d = sub(b, a), L2 = d.x * d.x + d.y * d.y
        let t = max(0, min(1, ((q.x - a.x) * d.x + (q.y - a.y) * d.y) / L2))
        let e = dist(q, P(a.x + d.x * t, a.y + d.y * t))
        if e < bd { bd = e; best = i; bt = t }
    }
    if bd > 1e-6 { throw DraftError(message: "withVertex: the point is not on the outline") }
    let a = poly[best], b = poly[(best + 1) % poly.count]
    if near(a.pt, q, 1e-6) || near(b.pt, q, 1e-6) || bt <= 0 || bt >= 1 { return poly }
    return Array(poly[...best]) + [tag(q, a.k)] + Array(poly[(best + 1)...])
}
/// The piece on one side of a seam: the outline from `a` to `b` the way that passes `via`, then the seam back to `a`.
func sideOf(_ poly0: [TPt], _ a: Pt, _ b: Pt, _ via: Pt, _ seam: [Pt], _ kind: String = "panel") throws -> [TPt] {
    let poly = try withVertex(try withVertex(poly0, a), b), n = poly.count
    let ia = nearestIndex(poly, a), ib = nearestIndex(poly, b), iv = nearestIndex(poly, via)
    let fwd = (iv - ia + n) % n <= (ib - ia + n) % n
    var run: [TPt] = []
    var k = ia
    while true {
        if k == ib { run.append(tag(poly[k].pt, kind)); break }
        run.append(fwd ? poly[k] : tag(poly[k].pt, poly[(k - 1 + n) % n].k)) // walking back, a point leaves by the edge before it
        k = (k + (fwd ? 1 : -1) + n) % n
    }
    let inner = seam.count > 2 ? Array(seam[1 ..< (seam.count - 1)].reversed()) : []
    return dedupeT(run + inner.map { tag($0, kind) })
}
/// Where lines a-b and c-d meet (nil if parallel).
func meet(_ a: Pt, _ b: Pt, _ c: Pt, _ d: Pt) -> Pt? {
    let r = sub(b, a), s = sub(d, c), den = r.x * s.y - r.y * s.x
    if abs(den) < 1e-12 { return nil }
    let t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den
    return P(a.x + r.x * t, a.y + r.y * t)
}
/// Where segment a-b first crosses the open polyline `pts` (nil if it does not).
func crossPolyline(_ a: Pt, _ b: Pt, _ pts: [Pt]) -> Pt? {
    guard pts.count > 1 else { return nil }
    for i in 1 ..< pts.count {
        let c = pts[i - 1], d = pts[i], r = sub(b, a), s = sub(d, c), den = r.x * s.y - r.y * s.x
        if abs(den) < 1e-12 { continue }
        let t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den, u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den
        if t >= 0 && t <= 1 && u >= 0 && u <= 1 { return P(a.x + r.x * t, a.y + r.y * t) }
    }
    return nil
}
/// The point `len` along the open polyline `pts` (its end if it is shorter).
func pointAlong(_ pts: [Pt], _ len: Double) -> Pt {
    var acc = 0.0
    if pts.count > 1 {
        for i in 1 ..< pts.count {
            let l = dist(pts[i - 1], pts[i])
            if acc + l >= len {
                let t = (len - acc) / l
                return P(pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t)
            }
            acc += l
        }
    }
    return pts[pts.count - 1]
}
/// `len` from `a` toward `b`.
func toward(_ a: Pt, _ b: Pt, _ len: Double) -> Pt {
    let d = dist(a, b)
    return P(a.x + (b.x - a.x) * len / d, a.y + (b.y - a.y) * len / d)
}
/// Midpoint.
func midP(_ a: Pt, _ b: Pt) -> Pt { P((a.x + b.x) / 2, (a.y + b.y) / 2) }
/// The mark `off` from the middle of a-b, square to it, on the side where `side(q)` holds.
func squareOff(_ a: Pt, _ b: Pt, _ off: Double, _ side: (Pt) -> Bool) -> Pt {
    let m = midP(a, b), d = dist(a, b), n = P(-(b.y - a.y) / d, (b.x - a.x) / d), q = P(m.x + n.x * off, m.y + n.y * off)
    return side(q) ? q : P(m.x - n.x * off, m.y - n.y * off)
}
