// Piece outlines, curves and seam allowance, ported from js/draw.js (`pieceOutlines`, `offsetOutline` and helpers).
import Foundation

/// A path segment, as js/draw.js path data: move, line or cubic (c1, c2, end).
public enum Seg: Equatable, Sendable {
    case M(Pt)
    case L(Pt)
    case C(Pt, Pt, Pt)
}

/// A closed piece outline: points and the seam allowance of the edge leaving each point; `paths` are the exact edges.
public struct Outline: Equatable, Sendable {
    public var pts: [Pt]
    public var sa: [Double]
    public var paths: [[Seg]]
    /// Each edge's first point in `pts` (js `starts`; the bodice styles split the block's outline into its edges).
    public var starts: [Int] = []
}

private func unitAB(_ a: Pt, _ b: Pt) -> Pt {
    let dx = b.x - a.x, dy = b.y - a.y
    var l = hypot(dx, dy)
    if l == 0 { l = 1 }
    return P(dx / l, dy / l)
}

/// Neckline from the neck-height point to the 3/8 marking, arriving square. Returns (c1, c2, to).
func neckCurve(_ from: Pt, _ to: Pt, _ k: Double) -> Seg {
    let corner = P(from.x, to.y)
    return .C(P(from.x + (corner.x - from.x) * k, from.y + (corner.y - from.y) * k),
              P(to.x + (corner.x - to.x) * k, to.y + (corner.y - to.y) * k), to)
}
/// The same cubic walked from its end back to `start`.
func reverseCurve(_ start: Pt, _ seg: Seg) -> Seg {
    guard case let .C(c1, c2, _) = seg else { return seg }
    return .C(c2, c1, start)
}
/// Waist-to-hip curve that arrives vertically at the hip.
func hipCurve(_ waistPt: Pt, _ hipPt: Pt, _ h: Double) -> Seg {
    let L = waistPt.y - hipPt.y
    return .C(P(waistPt.x + (hipPt.x - waistPt.x) * 0.7, waistPt.y - L * 0.3), P(hipPt.x, hipPt.y + L * h), hipPt)
}
/// Armhole (step 20): shoulder point, its 3/8 guide, through the chest point and the 45° mark, to the USL guide and top.
public func armholePath(_ tip: Pt, _ tipGuide: Pt, _ chest: Pt, _ mark: Pt, _ uslGuide: Pt, _ uslTop: Pt, _ k: Double) -> [Seg] {
    let t0 = unitAB(tip, tipGuide), tc = unitAB(tipGuide, mark), tm = unitAB(chest, uslGuide), t2 = unitAB(uslGuide, uslTop)
    func seg(_ a: Pt, _ ta: Pt, _ b: Pt, _ tb: Pt) -> Seg {
        let h = hypot(b.x - a.x, b.y - a.y) * k
        return .C(P(a.x + ta.x * h, a.y + ta.y * h), P(b.x - tb.x * h, b.y - tb.y * h), b)
    }
    return [.M(tip), .L(tipGuide), seg(tipGuide, t0, chest, tc), seg(chest, tc, mark, tm), seg(mark, tm, uslGuide, t2), .L(uslTop)]
}
/// Skirt waist curve from a to b, leaving a square.
func waistCurve(_ a: Pt, _ b: Pt) -> Seg {
    let dx = b.x - a.x, dy = b.y - a.y
    return .C(P(a.x + dx / 3, a.y), P(a.x + dx * 2 / 3, a.y + dy * 2 / 3), b)
}

func bez(_ a: Pt, _ c1: Pt, _ c2: Pt, _ b: Pt, _ t: Double) -> Pt {
    let u = 1 - t
    return P(u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x,
             u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y)
}
/// Path -> points, curves sampled in 16 pieces.
public func flatten(_ d: [Seg]) -> [Pt] {
    var out: [Pt] = []
    var cur = P(0, 0)
    for s in d {
        switch s {
        case let .M(p): cur = p; if out.isEmpty { out.append(cur) }
        case let .L(p): out.append(p); cur = p
        case let .C(c1, c2, b):
            for i in 1...16 { out.append(bez(cur, c1, c2, b, Double(i) / 16)) }
            cur = b
        }
    }
    return out
}
/// The same path walked backwards.
func reversePath(_ d: [Seg]) -> [Seg] {
    var parts: [(from: Pt, seg: Seg)] = []
    var cur = P(0, 0)
    for s in d {
        switch s {
        case let .M(p): cur = p
        case let .L(p): parts.append((cur, s)); cur = p
        case let .C(_, _, b): parts.append((cur, s)); cur = b
        }
    }
    var out: [Seg] = [.M(cur)]
    for q in parts.reversed() {
        switch q.seg {
        case .L: out.append(.L(q.from))
        case let .C(c1, c2, _): out.append(.C(c2, c1, q.from))
        case .M: break
        }
    }
    return out
}

private func edges(_ list: [([Seg], Double)]) -> Outline {
    var pts: [Pt] = [], sa: [Double] = [], starts: [Int] = []
    for (d, a) in list {
        starts.append(max(0, pts.count - 1))
        let f = flatten(d)
        let start = pts.isEmpty ? 0 : 1
        if start == 1 { sa[sa.count - 1] = a }
        if start < f.count {
            for i in start..<f.count {
                if let q = pts.last, hypot(f[i].x - q.x, f[i].y - q.y) < 1e-9 { sa[sa.count - 1] = a; continue }
                pts.append(f[i]); sa.append(a)
            }
        }
    }
    pts.removeLast(); sa.removeLast()
    return Outline(pts: pts, sa: sa, paths: list.map { $0.0 }, starts: starts)
}

/// Skirt waists: back from raised BSS to lowered NCB, front from raised FSS to CF.
func skirtWaists(_ c: Block) -> (backW: [Seg], frontW: [Seg]) {
    let p = c.pts, d = c.darts
    let back = d["back"]!
    let backW: [Seg] = [.M(p["BSSr"]!), waistCurve(p["BSSr"]!, back.r), .L(back.l), reverseCurve(p["NCBl"]!, waistCurve(p["NCBl"]!, back.l))]
    let first = d["front2"] ?? d["front1"]!
    var frontW: [Seg] = [.M(p["FSSr"]!), waistCurve(p["FSSr"]!, first.l), .L(first.r)]
    if d["front2"] != nil { frontW += [.L(d["front1"]!.l), .L(d["front1"]!.r)] }
    frontW.append(.L(p["CFW"]!))
    return (backW, frontW)
}

/// Closed outline of each finished piece (bodice: back, front; skirt: back, front, waist band).
public func pieceOutlines(_ c: Block) -> [Outline] {
    let p = c.pts, cv = c.curves, S = c.seam
    func q(_ k: String) -> Pt { p[k]! }
    if c.garment == .skirt {
        let (backW, frontW) = skirtWaists(c)
        let back = edges([
            ([.M(q("CBHemN")), .L(q("sideHem"))], S),
            ([.M(q("sideHem")), .L(q("sideHip"))], S),
            (reversePath([.M(q("BSSr")), hipCurve(q("BSSr"), q("sideHip"), cv.hip)]), S),
            (backW, S),
            ([.M(q("NCBl")), hipCurve(q("NCBl"), q("CBHn"), cv.hip), .L(q("CBHemN"))], S),
        ])
        let front = edges([
            ([.M(q("CFW")), .L(q("CFHem"))], 0),
            ([.M(q("CFHem")), .L(q("sideHemF"))], S),
            ([.M(q("sideHemF")), .L(q("sideHipF"))], S),
            (reversePath([.M(q("FSSr")), hipCurve(q("FSSr"), q("sideHipF"), cv.hip)]), S),
            (frontW, S),
        ])
        let bp = [q("bandTL"), q("bandTR"), q("bandBR"), q("bandBL")]
        let band = Outline(pts: bp, sa: [0, 0, 0, 0], paths: bp.indices.map { [.M(bp[$0]), .L(bp[($0 + 1) % 4])] })
        return [back, front, band]
    }
    let u = c.stageUSL["frontUSL"]!
    let back = edges([
        ([.M(q("CBH")), .L(q("sideHip"))], S),
        (reversePath([.M(q("BSS")), .L(q("BSSlow")), hipCurve(q("BSSlow"), q("sideHip"), cv.hip)]), S),
        ([.M(q("BSS")), .L(q("backUSLTop"))], S),
        (reversePath(armholePath(q("BSP"), q("backShoulderGuide"), q("BC"), q("backArmMark"), q("backUSLGuide"), q("backUSLTop"), cv.armTension)), S),
        ([.M(q("BSP")), .L(q("BNH"))], S),
        ([.M(q("BNH")), neckCurve(q("BNH"), q("backNeckMark"), cv.neck), .L(q("BWL"))], S),
        ([.M(q("BWL")), .L(q("CBChest")), .L(q("NCB"))], S),
        ([.M(q("NCB")), hipCurve(q("NCB"), q("CBH"), cv.hip)], S),
    ])
    let front = edges([
        ([.M(q("CFH")), .L(q("FWL"))], 0),
        ([.M(q("FWL")), .L(q("frontNeckMark")), reverseCurve(q("FNH"), neckCurve(q("FNH"), q("frontNeckMark"), cv.neck))], S),
        ([.M(q("FNH")), .L(q("FSP"))], S),
        (armholePath(q("FSP"), q("frontShoulderGuide"), q("FC"), u.arm.mark, u.guide, u.top, cv.armTension), S),
        ([.M(u.top), .L(q("FSS"))], S),
        ([.M(q("FSS")), .L(q("FSSlow")), hipCurve(q("FSSlow"), q("sideHipF"), cv.hip)], S),
        ([.M(q("sideHipF")), .L(q("CFH"))], S),
    ])
    return [back, front]
}

/// Offset a closed outline outward, each edge by its own allowance; corners mitred (limited to 3x), else bevelled.
public func offsetOutline(_ o: Outline) -> [Pt] {
    let pts = o.pts, sa = o.sa, n = pts.count
    var area = 0.0
    for i in 0..<n { let a = pts[i], b = pts[(i + 1) % n]; area += a.x * b.y - b.x * a.y }
    let sgn: Double = area > 0 ? 1 : -1
    var lines: [(a: Pt, b: Pt, d: Double)] = []
    for i in 0..<n {
        let a = pts[i], b = pts[(i + 1) % n]
        let dx = b.x - a.x, dy = b.y - a.y
        var l = hypot(dx, dy)
        if l == 0 { l = 1 }
        let nx = (sgn * dy) / l, ny = (-sgn * dx) / l, d = sa[i]
        lines.append((P(a.x + nx * d, a.y + ny * d), P(b.x + nx * d, b.y + ny * d), d))
    }
    var out: [Pt] = []
    for i in 0..<n {
        let L1 = lines[(i - 1 + n) % n], L2 = lines[i]
        let r = P(L1.b.x - L1.a.x, L1.b.y - L1.a.y), s2 = P(L2.b.x - L2.a.x, L2.b.y - L2.a.y)
        let den = r.x * s2.y - r.y * s2.x
        var q: Pt? = nil
        if abs(den) > 1e-9 {
            let t = ((L2.a.x - L1.a.x) * s2.y - (L2.a.y - L1.a.y) * s2.x) / den
            let cand = P(L1.a.x + r.x * t, L1.a.y + r.y * t)
            let lim = 3 * max(L1.d, L2.d, 1e-9)
            if hypot(cand.x - pts[i].x, cand.y - pts[i].y) <= lim { q = cand }
        }
        if let q { out.append(q) } else { out.append(L1.b); out.append(L2.a) }
    }
    return removeLoops(out)
}

/// Cut out small self-intersection loops from a closed offset outline.
func removeLoops(_ pts: [Pt]) -> [Pt] {
    let n = pts.count, W = 60
    func hit(_ a: Pt, _ b: Pt, _ c: Pt, _ d: Pt) -> Pt? {
        let r = P(b.x - a.x, b.y - a.y), q = P(d.x - c.x, d.y - c.y)
        let den = r.x * q.y - r.y * q.x
        if abs(den) < 1e-12 { return nil }
        let t = ((c.x - a.x) * q.y - (c.y - a.y) * q.x) / den, u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den
        return t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9 ? P(a.x + r.x * t, a.y + r.y * t) : nil
    }
    var out: [Pt] = []
    var i = 0
    while i < n {
        out.append(pts[i])
        let a = pts[i], b = pts[(i + 1) % n]
        var k = min(W, n - 3)
        while k >= 2 {
            let j = i + k
            if j + 1 <= n, let x = hit(a, b, pts[j % n], pts[(j + 1) % n]) { out.append(x); i = j; break }
            k -= 1
        }
        i += 1
    }
    out.append(out[0])
    return out
}
