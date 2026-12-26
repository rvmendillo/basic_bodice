// Match my face: fit the person's face shape to the landmarks found in a photo, sample the colours, say how well it
// matches, and warp the head 1:1 onto the photo's points, with its geometry checks. Ported line for line from
// js/facefit.js (story 9.7): the same operation order, so the numbers are the web's. The avatar is seen front-on: its
// (x, −z) is the picture's (across, down).
import Foundation
import BodiceKit

public typealias P2 = SIMD2<Double>

/// JavaScript's `x || y` for numbers (0 and NaN are false).
@inline(__always) func or(_ x: Double, _ y: Double) -> Double { (x == 0 || x.isNaN) ? y : x }
/// JavaScript's truthiness of a number.
@inline(__always) func truthy(_ x: Double) -> Bool { x != 0 && !x.isNaN }
@inline(__always) func sgn(_ v: Double) -> Double { v > 0 ? 1 : v < 0 ? -1 : v }

/// MediaPipe face-mesh landmarks by region (the canonical face mesh's indices), in the web's order.
public let REGIONS: [(name: String, ids: [Int])] = [
    ("jaw", [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]),
    ("eyes", [263, 249, 390, 373, 374, 380, 381, 382, 362, 466, 388, 387, 386, 385, 384, 398, 33, 7, 163, 144, 145, 153, 154, 155, 133, 246, 161, 160, 159, 158, 157, 173]),
    ("brows", [276, 283, 282, 295, 285, 300, 293, 334, 296, 336, 46, 53, 52, 65, 55, 70, 63, 105, 66, 107]),
    ("nose", [1, 2, 98, 327, 4, 5, 6, 168, 195, 197, 94, 19, 141, 370, 48, 278, 64, 294]),
    ("mouth", [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 185, 40, 39, 37, 0, 267, 269, 270, 409, 78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 191, 80, 81, 82, 13, 312, 311, 310, 415]),
]
let EYE_OUTER = (33, 263)
/// The landmarks that shape the fit (not the cheeks' interior), first occurrence order.
let FITTED: [Int] = { var seen = Set<Int>(), out: [Int] = []; for i in REGIONS.flatMap(\.ids) where seen.insert(i).inserted { out.append(i) }; return out }()
public let GOOD = 0.04, FAIR = 0.07, MAX_TURN = 20.0

/// The avatar's landmarks seen front-on: (x, −z) of the landmark vertices `ids` of body positions `pos`.
public func frontOf(_ pos: [Float], _ ids: [Int]) -> [P2] { ids.map { P2(Double(pos[$0 * 3]), -Double(pos[$0 * 3 + 2])) } }

/// The best similarity (scale, rotation, shift) taking points `a` onto `b`.
public struct Similarity: Sendable {
    public let s: Double
    let c: Double, sn: Double, ca: P2, cb: P2
    public func apply(_ p: P2) -> P2 {
        P2(c * (p.x - ca.x) - sn * (p.y - ca.y) + cb.x, sn * (p.x - ca.x) + c * (p.y - ca.y) + cb.y)
    }
}
public func similarity(_ a: [P2], _ b: [P2]) -> Similarity {
    let n = Double(a.count)
    var ca = P2(0, 0), cb = P2(0, 0)
    for i in 0..<a.count { ca.x += a[i].x / n; ca.y += a[i].y / n; cb.x += b[i].x / n; cb.y += b[i].y / n }
    var sxx = 0.0, sxy = 0.0, saa = 0.0
    for i in 0..<a.count {
        let ax = a[i].x - ca.x, ay = a[i].y - ca.y, bx = b[i].x - cb.x, by = b[i].y - cb.y
        sxx += ax * bx + ay * by; sxy += ax * by - ay * bx; saa += ax * ax + ay * ay
    }
    let s = jsHypot(sxx, sxy) / or(saa, 1), th = atan2(sxy, sxx)
    return Similarity(s: s, c: cos(th) * s, sn: sin(th) * s, ca: ca, cb: cb)
}

/// Solve (A + λI) x = b (a small dense system, Gauss–Jordan elimination with partial pivoting).
public func solve(_ A: [[Double]], _ b: [Double], _ lambda: Double = 0) -> [Double] {
    let n = b.count
    var M = (0..<n).map { i in A[i].enumerated().map { j, v in v + (i == j ? lambda : 0) } + [b[i]] }
    for c in 0..<n {
        var p = c
        for r in (c + 1)..<max(c + 1, n) where abs(M[r][c]) > abs(M[p][c]) { p = r }
        M.swapAt(c, p)
        let d = or(M[c][c], 1e-12)
        for r in 0..<n where r != c {
            let f = M[r][c] / d
            for k in c...n { M[r][k] -= f * M[c][k] }
        }
    }
    return (0..<n).map { M[$0][n] / or(M[$0][$0], 1e-12) }
}

public struct Pose: Sendable, Equatable { public let yaw: Double, pitch: Double, roll: Double }
/// Head turn from MediaPipe's face matrix (column-major 4x4), or from the landmarks, in degrees.
public func headPose(_ points: [P2], _ matrix: [Double]?) -> Pose {
    func deg(_ r: Double) -> Double { (r * 180) / Double.pi }
    if let m = matrix, m.count == 16 {
        func R(_ r: Int, _ c: Int) -> Double { m[c * 4 + r] }
        return Pose(yaw: deg(atan2(R(0, 2), R(2, 2))), pitch: deg(asin(-max(-1, min(1, R(1, 2))))), roll: deg(atan2(R(1, 0), R(1, 1))))
    }
    let l = points[33], r = points[263], nose = points[1]
    let dl = jsHypot(nose.x - l.x, nose.y - l.y), dr = jsHypot(nose.x - r.x, nose.y - r.y)
    return Pose(yaw: ((dl - dr) / (dl + dr)) * 90, pitch: 0, roll: deg(atan2(r.y - l.y, r.x - l.x)))
}

public struct FitResult: Sendable {
    public let weights: [Double], before: Double, after: Double
    public let regions: [(name: String, error: Double)]
    public let pose: Pose, verdict: String, hints: [String]
    public let aligned: [P2], model: [P2]
}

/// Each face target's change at the landmarks `ids`, front view: (dx, −dz), (0, 0) where it does not move them.
public func faceDeltas(_ avatar: Avatar, _ ids: [Int]) -> [[P2]] { targetDeltas(avatar.face, ids) }

/// The same for any targets, such as the ARKit expression shapes (story 10.9).
public func targetDeltas(_ targets: [Target], _ ids: [Int]) -> [[P2]] {
    targets.map { t in
        var at: [Int: Int] = [:]
        for (i, v) in t.ids.enumerated() { at[Int(v)] = i }
        return ids.map { v in at[v].map { P2(Double(t.deltas[$0 * 3]), -Double(t.deltas[$0 * 3 + 2])) } ?? P2(0, 0) }
    }
}

/// Fit face weights to a photo's landmarks (`points` in pixels; `matrix` MediaPipe's or nil); `base` the avatar's front
/// landmarks (frontOf); `deltas` per face target, its change at each landmark.
public func fitFace(points: [P2], matrix: [Double]?, base: [P2], deltas: [[P2]], lambda: Double = 0.02, rounds: Int = 3,
                    expressionFrom: Int? = nil) -> FitResult {
    let K = deltas.count, L = base.count
    var w = [Double](repeating: 0, count: K)
    func model() -> [P2] {
        (0..<L).map { i in
            var x = base[i].x, y = base[i].y
            for k in 0..<K { x += w[k] * deltas[k][i].x; y += w[k] * deltas[k][i].y }
            return P2(x, y)
        }
    }
    let iod = jsHypot(base[EYE_OUTER.1].x - base[EYE_OUTER.0].x, base[EYE_OUTER.1].y - base[EYE_OUTER.0].y)
    func err(_ a: [P2], _ m: [P2], _ ids: [Int]) -> Double {
        var s = 0.0
        for i in ids { s += jsHypot(a[i].x - m[i].x, a[i].y - m[i].y) }
        return s / Double(ids.count) / iod
    }
    let sel = FITTED.filter { $0 < L }
    func alignTo(_ m: [P2]) -> [P2] { let t = similarity(sel.map { points[$0] }, sel.map { m[$0] }); return points.map(t.apply) }
    let first = alignTo(base), before = err(first, base, sel)
    var a = first
    for _ in 0..<rounds {
        var A = [[Double]](repeating: [Double](repeating: 0, count: K), count: K), b = [Double](repeating: 0, count: K)
        for i in sel {
            let rx = a[i].x - base[i].x, ry = a[i].y - base[i].y
            for k in 0..<K {
                let dk = deltas[k][i]
                b[k] += dk.x * rx + dk.y * ry
                for j in k..<K { let dj = deltas[j][i]; A[k][j] += dk.x * dj.x + dk.y * dj.y }
            }
        }
        for k in 0..<K { for j in 0..<k { A[k][j] = A[j][k] } }
        var tr = 0.0
        for i in 0..<K { tr += A[i][i] }
        let scale = or(tr / Double(K), 1) // λ relative to the targets' own size
        // expression shapes held back harder (3 λ): a neutral face keeps a neutral expression (story 10.9)
        if let e = expressionFrom { for k in min(K, e)..<K { A[k][k] += 2 * lambda * scale } }
        // face changes may go either way; expression shapes (from `expressionFrom` on) only 0…1, as ARKit's
        w = solve(A, b, lambda * scale).enumerated().map { k, v in k >= (expressionFrom ?? K) ? jsClamp(v, 0, 1) : jsClamp(v, -1, 1) }
        a = alignTo(model())
    }
    let m = model(), after = err(a, m, sel)
    let regions = REGIONS.map { (name: $0.name, error: err(a, m, $0.ids.filter { $0 < L })) }
    let pose = headPose(points, matrix)
    let turned = max(abs(pose.yaw), abs(pose.pitch), abs(pose.roll)) > MAX_TURN
    let verdict = turned || after >= FAIR ? "Poor" : after >= GOOD ? "Fair" : "Good"
    var hints: [String] = []
    if turned { hints.append("Face the camera, head level.") }
    if after >= GOOD && !turned { hints.append("A sharper, front-facing photo in even light matches better.") }
    return FitResult(weights: w, before: before, after: after, regions: regions, pose: pose, verdict: verdict, hints: hints, aligned: a, model: m)
}

/// The median colour ('#rrggbbff') of small patches around points (pixels) in RGBA pixels (w × h), or nil.
public func sampleColour(_ rgba: [UInt8], _ w: Int, _ h: Int, _ points: [P2], radius: Int = 3) -> String? {
    var ch: [[UInt8]] = [[], [], []]
    for p in points {
        for dy in -radius...radius {
            for dx in -radius...radius {
                let x = jsRound(p.x + Double(dx)), y = jsRound(p.y + Double(dy))
                if !(x >= 0 && y >= 0 && x < Double(w) && y < Double(h)) { continue }
                let o = (Int(y) * w + Int(x)) * 4
                for c in 0..<3 { ch[c].append(rgba[o + c]) }
            }
        }
    }
    if ch[0].isEmpty { return nil }
    return hexRGBA(ch.map { v in let s = v.sorted(); return s[s.count >> 1] })
}

public struct SampledLook: Sendable, Equatable { public let skin: String?, hairColor: String?, eyes: String? }
/// Skin (cheeks, forehead), hair (above the forehead) and iris colours from a photo's pixels and landmarks (pixels).
public func sampleLook(_ rgba: [UInt8], _ w: Int, _ h: Int, _ pts: [P2]) -> SampledLook {
    let faceH = jsHypot(pts[152].x - pts[10].x, pts[152].y - pts[10].y)
    let up = P2((pts[10].x - pts[152].x) / or(faceH, 1), (pts[10].y - pts[152].y) / or(faceH, 1))
    let hairAt = [0.12, 0.18].map { f in P2(pts[10].x + up.x * faceH * f, pts[10].y + up.y * faceH * f) }
    let iris = pts.count > 473 ? [pts[468], pts[473]] : [pts[159], pts[386]]
    let skin = sampleColour(rgba, w, h, [50, 280, 101, 330, 151].map { pts[$0] }, radius: 4), hair = sampleColour(rgba, w, h, hairAt, radius: 5)
    func near(_ p: String, _ q: String) -> Bool {
        let a = parseHex(p)!, b = parseHex(q)!
        return jsHypot(Double(a[0]) - Double(b[0]), Double(a[1]) - Double(b[1]), Double(a[2]) - Double(b[2])) < 40
    }
    var hairColor: String? = nil
    if let hair, let skin, !near(hair, skin) { hairColor = hair } // above the forehead may be skin
    return SampledLook(skin: skin, hairColor: hairColor, eyes: sampleColour(rgba, w, h, iris, radius: 1))
}

/// Hairstyle measures: [length below the chin, width ÷ face width, forehead covered, amount ÷ face area], web order.
public let HAIR_SHAPES: [(id: String, shape: [Double])] = [
    ("bob02", [0.15, 1.5, 0.6, 1.0]), ("bob01", [0.2, 1.5, 0.2, 1.0]), ("long01", [0.9, 1.45, 0.2, 1.4]), ("braid01", [0.7, 1.15, 0.1, 0.7]),
    ("ponytail01", [-0.3, 1.15, 0.1, 0.5]), ("short01", [-0.5, 1.2, 0.3, 0.45]), ("short02", [-0.6, 1.1, 0.4, 0.35]),
    ("short03", [-0.85, 1.05, 0, 0.15]), ("short04", [-0.7, 1.05, 0.1, 0.25]),
]
/// The features of a hair mask (1 = hair, w × h) beside the face points (pixels), or nil with no hair.
public func hairFeatures(_ mask: [UInt8], _ w: Int, _ h: Int, _ pts: [P2]) -> [Double]? {
    let faceH = jsHypot(pts[152].x - pts[10].x, pts[152].y - pts[10].y), faceW = abs(pts[454].x - pts[234].x)
    var count = 0, low = -Double.infinity, minX = Double.infinity, maxX = -Double.infinity, fore = 0, foreN = 0
    let fx0 = min(pts[105].x, pts[334].x), fx1 = max(pts[105].x, pts[334].x), fy0 = pts[10].y, fy1 = pts[9].y
    for y in 0..<h {
        let yd = Double(y)
        for x in 0..<w {
            let on = mask[y * w + x] > 0, xd = Double(x)
            if xd >= fx0 && xd <= fx1 && yd >= fy0 && yd <= fy1 { foreN += 1; if on { fore += 1 } }
            if !on { continue }
            count += 1; low = max(low, yd); minX = min(minX, xd); maxX = max(maxX, xd)
        }
    }
    if count == 0 || !truthy(faceH) || !truthy(faceW) { return nil }
    return [(low - pts[152].y) / faceH, (maxX - minX) / faceW, foreN > 0 ? Double(fore) / Double(foreN) : 0, Double(count) / (faceH * faceW)]
}
/// V8's `Math.hypot` of any number of values.
func jsHypotN(_ v: [Double]) -> Double {
    var m = 0.0, nan = false
    for x in v { if x.isNaN { nan = true } else if abs(x) > m { m = abs(x) } }
    if m == .infinity { return .infinity }
    if nan { return .nan }
    if m == 0 { return 0 }
    var sum = 0.0, comp = 0.0
    for x in v { kahanAdd(&sum, &comp, abs(x) / m) }
    return sum.squareRoot() * m
}
/// The nearest hairstyle to the features, and how sure (0…1).
public func pickHair(_ f: [Double]) -> (hair: String, confidence: Double) {
    let scale = [1.0, 2, 1, 1]
    let d = HAIR_SHAPES.enumerated().map { (n, e) in (e.id, jsHypotN((0..<4).map { (e.shape[$0] - f[$0]) * scale[$0] }), n) }
        .sorted { $0.1 != $1.1 ? $0.1 < $1.1 : $0.2 < $1.2 } // stable, as V8's sort
    return (d[0].0, jsRound((1 - d[0].1 / or(d[1].1, 1)) * 100) / 100)
}
/// Median colour ('#rrggbbff') of the photo's hair pixels, or nil.
public func hairColour(_ rgba: [UInt8], _ mask: [UInt8]) -> String? {
    var ch: [[UInt8]] = [[], [], []]
    for i in 0..<mask.count where mask[i] > 0 { for c in 0..<3 { ch[c].append(rgba[i * 4 + c]) } }
    if ch[0].isEmpty { return nil }
    return hexRGBA(ch.map { v in let s = v.sorted(); return s[s.count >> 1] })
}

// ---- 1:1 face: the head warped so every face point lands on the photo's ----

/// Offsets that move the face's landmark vertices exactly onto `targets` (front view, (x, −z) in metres), spread over
/// the head as a harmonic field on the mesh (cotangent weights over triangles `idx`): nothing moves from `radius` away
/// from every face point. A triangle that would turn over has its free corners held with its face points and the field
/// solved again. Depth (y) is kept unless `depth` gives a face point's. See js/facefit.js exactFace.
public func exactFace(_ pos: [Float], _ idx: [UInt32], _ ids: [Int], _ targets: [P2?], radius: Double = 0.03, rounds: Int = 8, depth: [Double?]? = nil) -> ExactFace {
    let V = pos.count / 3
    @inline(__always) func at(_ v: Int, _ k: Int) -> Double { Double(pos[v * 3 + k]) }
    var order: [Int] = [], acc: [Int: (x: Double, z: Double, n: Double, y: Double, m: Double)] = [:]
    for (i, v) in ids.enumerated() {
        guard i < targets.count, let tg = targets[i] else { continue }
        var t = acc[v] ?? (0, 0, 0, 0, 0)
        if acc[v] == nil { order.append(v) }
        t.x += tg.x; t.z += -tg.y; t.n += 1
        if let d = depth, i < d.count, let dv = d[i] { t.y += dv; t.m += 1 }
        acc[v] = t
    }
    var pinned: [Int: (Double, Double, Double)] = [:]
    for v in order { let t = acc[v]!; pinned[v] = (t.x / t.n - at(v, 0), t.z / t.n - at(v, 2), t.m != 0 ? t.y / t.m - at(v, 1) : 0) }
    let centres = order, points = Set(centres)
    var near = [UInt8](repeating: 0, count: V)
    if !centres.isEmpty {
        let r2 = radius * radius, margin = radius * 1.000001 // a little wider than the radius: never leaves one out
        var lo = [Double.infinity, .infinity, .infinity], hi = [-Double.infinity, -.infinity, -.infinity]
        for c in centres { for k in 0..<3 { lo[k] = min(lo[k], at(c, k)); hi[k] = max(hi[k], at(c, k)) } }
        for v in 0..<V {
            // outside the centres' box grown by the radius no centre is within it (the same answer, sooner)
            if (0..<3).contains(where: { at(v, $0) < lo[$0] - margin || at(v, $0) > hi[$0] + margin }) { continue }
            for c in centres {
                let dx = at(v, 0) - at(c, 0), dy = at(v, 1) - at(c, 1), dz = at(v, 2) - at(c, 2)
                if dx * dx + dy * dy + dz * dz < r2 { near[v] = 1; break }
            }
        }
    }
    // cotangent weights of the edges in the region, in the order the web's Map holds them
    var slot: [Int: Int] = [:], edgeKey: [Int] = [], edgeW: [Double] = []
    var t = 0
    while t + 2 < idx.count {
        for k in 0..<3 {
            let a = Int(idx[t + k]), b = Int(idx[t + (k + 1) % 3]), o = Int(idx[t + (k + 2) % 3])
            if near[a] == 0 && near[b] == 0 { continue }
            let u0 = at(a, 0) - at(o, 0), u1 = at(a, 1) - at(o, 1), u2 = at(a, 2) - at(o, 2)
            let w0 = at(b, 0) - at(o, 0), w1 = at(b, 1) - at(o, 1), w2 = at(b, 2) - at(o, 2)
            let cross = jsHypot(u1 * w2 - u2 * w1, u2 * w0 - u0 * w2, u0 * w1 - u1 * w0)
            let key = a < b ? a * V + b : b * V + a, val = (0.5 * (u0 * w0 + u1 * w1 + u2 * w2)) / or(cross, 1e-12)
            if let s = slot[key] { edgeW[s] = edgeW[s] + val } else { slot[key] = edgeKey.count; edgeKey.append(key); edgeW.append(0 + val) }
        }
        t += 3
    }
    var lists = [[(Int, Double)]](repeating: [], count: V)
    for (s, key) in edgeKey.enumerated() {
        let a = key / V, b = key % V, w = edgeW[s], c = w.isNaN ? .nan : max(1e-3, w)
        lists[a].append((b, c)); lists[b].append((a, c))
    }
    var start = [Int](repeating: 0, count: V + 1), nb: [Int] = [], nw: [Double] = []
    for v in 0..<V { start[v] = nb.count; for (u, c) in lists[v] { nb.append(u); nw.append(c) } }
    start[V] = nb.count
    let graph = Graph(start: start, nb: nb, nw: nw)
    var ox = [Double](repeating: 0, count: V), oz = ox, oy = ox
    func front(_ p: (Int, Int) -> Double, _ a: Int, _ b: Int, _ c: Int) -> Double {
        (p(b, 0) - p(a, 0)) * (p(c, 2) - p(a, 2)) - (p(b, 2) - p(a, 2)) * (p(c, 0) - p(a, 0))
    }
    for _ in 0..<rounds {
        harmonic(V, near, graph, pinned, &ox, &oz, &oy)
        var held = 0
        let now = { (v: Int, k: Int) -> Double in at(v, k) + (k == 0 ? ox[v] : k == 2 ? oz[v] : 0) }
        var t = 0
        while t + 2 < idx.count {
            let tri = [Int(idx[t]), Int(idx[t + 1]), Int(idx[t + 2])]
            t += 3
            let s0 = front(at, tri[0], tri[1], tri[2])
            if s0 * front(now, tri[0], tri[1], tri[2]) > 0 || !tri.contains(where: { truthy(ox[$0]) || truthy(oz[$0]) })
                || abs(s0) < 0.3 * area3(pos, tri[0], tri[1], tri[2]) { continue }
            let fixed = tri.filter { points.contains($0) }, src = fixed.isEmpty ? tri : fixed // moved as one with its face points
            var o0 = 0.0, o1 = 0.0, o2 = 0.0
            for v in src { o0 += ox[v] }
            for v in src { o1 += oz[v] }
            for v in src { o2 += oy[v] }
            let n = Double(src.count), o = (o0 / n, o1 / n, o2 / n)
            for v in tri where !points.contains(v) { pinned[v] = o; held += 1 }
        }
        if held == 0 { break }
    }
    var outIds: [UInt32] = [], dx: [Float] = [], dz: [Float] = [], dy: [Float] = []
    for v in 0..<V where truthy(ox[v]) || truthy(oz[v]) || truthy(oy[v]) {
        outIds.append(UInt32(v)); dx.append(Float(ox[v])); dz.append(Float(oz[v])); dy.append(Float(oy[v]))
    }
    return ExactFace(ids: outIds, dx: dx, dz: dz, dy: dy)
}

/// The mesh's neighbours in compressed rows, each vertex's in the order the web pushes them.
struct Graph { let start: [Int], nb: [Int], nw: [Double] }

/// The harmonic field (ox, oz, oy filled in) over the `near` vertices, `pinned` held, 0 outside: Jacobi-preconditioned
/// conjugate gradients, as js/facefit.js harmonic.
func harmonic(_ V: Int, _ near: [UInt8], _ g: Graph, _ pinned: [Int: (Double, Double, Double)], _ ox: inout [Double], _ oz: inout [Double], _ oy: inout [Double]) {
    var free: [Int] = [], at = [Int](repeating: -1, count: V)
    for v in 0..<V where near[v] != 0 && pinned[v] == nil { at[v] = free.count; free.append(v) }
    let n = free.count
    var diag = [Double](repeating: 0, count: n)
    for (i, v) in free.enumerated() { for j in g.start[v]..<g.start[v + 1] { diag[i] += g.nw[j] } }
    for i in 0..<V { ox[i] = 0; oz[i] = 0; oy[i] = 0 }
    for (v, o) in pinned { ox[v] = o.0; oz[v] = o.1; oy[v] = o.2 }
    func field(_ u: inout [Double]) {
        var b = [Double](repeating: 0, count: n)
        for (i, v) in free.enumerated() { for j in g.start[v]..<g.start[v + 1] where at[g.nb[j]] < 0 { b[i] += g.nw[j] * u[g.nb[j]] } }
        var x = [Double](repeating: 0, count: n), r = b, z = (0..<n).map { r[$0] / or(diag[$0], 1) }, p = z, Ap = [Double](repeating: 0, count: n)
        var rz = 0.0, bb = 0.0
        for i in 0..<n { rz += r[i] * z[i] }
        for i in 0..<n { bb += r[i] * r[i] }
        var it = 0
        while it < 2000 && rz > 0 {
            var pAp = 0.0
            for i in 0..<n {
                let v = free[i]
                var s = diag[i] * p[i]
                for j in g.start[v]..<g.start[v + 1] { let q = at[g.nb[j]]; if q >= 0 { s -= g.nw[j] * p[q] } }
                Ap[i] = s; pAp += p[i] * s
            }
            let a = rz / pAp
            var rr = 0.0, rz2 = 0.0
            for i in 0..<n { x[i] += a * p[i]; r[i] -= a * Ap[i]; rr += r[i] * r[i]; z[i] = r[i] / or(diag[i], 1); rz2 += r[i] * z[i] }
            if rr <= 1e-24 * bb { break }
            let beta = rz2 / rz
            rz = rz2
            for i in 0..<n { p[i] = z[i] + beta * p[i] }
            it += 1
        }
        for (i, v) in free.enumerated() { u[v] = x[i] }
    }
    field(&ox); field(&oz); field(&oy)
}

/// A triangle's own (3D) area, doubled.
func area3(_ p: [Float], _ a: Int, _ b: Int, _ c: Int) -> Double {
    let u = (0..<3).map { Double(p[b * 3 + $0]) - Double(p[a * 3 + $0]) }, w = (0..<3).map { Double(p[c * 3 + $0]) - Double(p[a * 3 + $0]) }
    return jsHypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0])
}

/// Apply an exactFace result to body positions.
public func applyExact(_ pos: [Float], _ e: ExactFace?) -> [Float] {
    guard let e else { return pos }
    var out = pos
    for i in 0..<e.ids.count {
        let v = Int(e.ids[i]) * 3
        out[v] = Float(Double(out[v]) + Double(e.dx[i]))
        out[v + 1] = Float(Double(out[v + 1]) + Double(e.dy?[i] ?? 0))
        out[v + 2] = Float(Double(out[v + 2]) + Double(e.dz[i]))
    }
    return out
}

func i16(_ m: Double) -> Int16 { Int16(max(-32768, min(32767, jsRound(m * 1e5)))) } // metres at 1/100 mm
/// Pack an exactFace result for storage: [count u32][ids u32…][dx i16…][dz i16…] at 1/100 mm, then [dy i16…] when the
/// shape has a depth; without one, the bytes are as before (web 1.38.0).
public func packExact(_ e: ExactFace) -> [UInt8] {
    let n = e.ids.count, deep = e.dy?.contains { i16(Double($0)) != 0 } ?? false
    var out = [UInt8](repeating: 0, count: 4 + n * (deep ? 10 : 8))
    func put32(_ v: UInt32, _ at: Int) { for k in 0..<4 { out[at + k] = UInt8(truncatingIfNeeded: v >> (8 * UInt32(k))) } }
    func put16(_ v: Int16, _ at: Int) { let u = UInt16(bitPattern: v); out[at] = UInt8(u & 0xff); out[at + 1] = UInt8(u >> 8) }
    put32(UInt32(n), 0)
    for i in 0..<n {
        put32(e.ids[i], 4 + i * 4)
        put16(i16(Double(e.dx[i])), 4 + n * 4 + i * 2)
        put16(i16(Double(e.dz[i])), 4 + n * 6 + i * 2)
        if deep { put16(i16(Double(e.dy![i])), 4 + n * 8 + i * 2) }
    }
    return out
}
/// Unpack packExact bytes (with or without a depth); nil when they are not a whole packed shape.
public func unpackExact(_ b: [UInt8]) -> ExactFace? {
    func get32(_ at: Int) -> Int { Int(b[at]) | Int(b[at + 1]) << 8 | Int(b[at + 2]) << 16 | Int(b[at + 3]) << 24 }
    func get16(_ at: Int) -> Double { Double(Int16(bitPattern: UInt16(b[at]) | UInt16(b[at + 1]) << 8)) }
    let n = b.count >= 4 ? get32(0) : -1
    let deep = n >= 0 && b.count == 4 + n * 10 && n > 0
    if n < 0 || (b.count != 4 + n * 8 && !deep) { return nil }
    var ids = [UInt32](repeating: 0, count: n), dx = [Float](repeating: 0, count: n), dz = dx, dy = dx
    for i in 0..<n {
        ids[i] = UInt32(get32(4 + i * 4)); dx[i] = Float(get16(4 + n * 4 + i * 2) / 1e5); dz[i] = Float(get16(4 + n * 6 + i * 2) / 1e5)
        if deep { dy[i] = Float(get16(4 + n * 8 + i * 2) / 1e5) }
    }
    return ExactFace(ids: ids, dx: dx, dz: dz, dy: dy)
}

/// True when segments p1–p2 and p3–p4 cross (not merely touch at a shared end).
func crosses(_ p1: P2, _ p2: P2, _ p3: P2, _ p4: P2) -> Bool {
    func o(_ a: P2, _ b: P2, _ c: P2) -> Double { sgn((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) }
    return o(p1, p2, p3) * o(p1, p2, p4) < 0 && o(p3, p4, p1) * o(p3, p4, p2) < 0
}

public struct FaceCheck: Sendable, Equatable { public let id: String, label: String, ok: Bool, detail: String }
/// The face geometry checks of a warp from body positions `pos0` to `pos1` (triangles `idx`, landmark vertices `ids`,
/// front-view `targets`): the landmark error (1:1 under 0.5% of the eye distance), flipped triangles, the face outline
/// crossing itself, smoothness and the neck and the rest of the head unchanged; with `depth`, the profile too.
public func faceChecks(_ pos0: [Float], _ pos1: [Float], _ idx: [UInt32], _ ids: [Int], _ targets: [P2?], _ depth: [Double?]? = nil) -> [FaceCheck] {
    let n = min(ids.count, targets.count)
    func mm(_ m: Double) -> String { "\(jsToFixed(m * 1000, 3)) mm" }
    func p0(_ v: Int, _ k: Int) -> Double { Double(pos0[v * 3 + k]) }
    func p1(_ v: Int, _ k: Int) -> Double { Double(pos1[v * 3 + k]) }
    let f1 = frontOf(pos1, ids), iod = jsHypot(f1[EYE_OUTER.1].x - f1[EYE_OUTER.0].x, f1[EYE_OUTER.1].y - f1[EYE_OUTER.0].y)
    var goal: [Int: (Double, Double, Double)] = [:], goalOrder: [Int] = []
    for i in 0..<n { if let t = targets[i] { var g = goal[ids[i]] ?? (0, 0, 0); if goal[ids[i]] == nil { goalOrder.append(ids[i]) }; g.0 += t.x; g.1 += t.y; g.2 += 1; goal[ids[i]] = g } }
    var worst = 0.0, shared = 0.0
    for v in goalOrder { let (x, y, k) = goal[v]!; worst = max(worst, jsHypot(p1(v, 0) - x / k, -p1(v, 2) - y / k)); if k > 1 { shared += k } }
    let V = pos0.count / 3
    var moved = [Bool](repeating: false, count: V)
    for v in 0..<V where pos0[v * 3] != pos1[v * 3] || pos0[v * 3 + 1] != pos1[v * 3 + 1] || pos0[v * 3 + 2] != pos1[v * 3 + 2] { moved[v] = true }
    func area2(_ p: (Int, Int) -> Double, _ a: Int, _ b: Int, _ c: Int) -> Double { (p(b, 0) - p(a, 0)) * (p(c, 2) - p(a, 2)) - (p(b, 2) - p(a, 2)) * (p(c, 0) - p(a, 0)) }
    var flipped = 0, grad = 0.0, given = 0.0, t = 0
    while t + 2 < idx.count {
        let a = Int(idx[t]), b = Int(idx[t + 1]), c = Int(idx[t + 2])
        t += 3
        if !(moved[a] || moved[b] || moved[c]) { continue }
        let s0 = area2(p0, a, b, c), s1 = area2(p1, a, b, c)
        if abs(s0) >= 0.3 * area3(pos0, a, b, c) && s0 * s1 <= 0 { flipped += 1 } // faces the camera and turns over
        for (p, q) in [(a, b), (b, c), (c, a)] {
            let len = jsHypot(p0(p, 0) - p0(q, 0), p0(p, 1) - p0(q, 1), p0(p, 2) - p0(q, 2))
            let d = jsHypot(p1(p, 0) - p0(p, 0) - p1(q, 0) + p0(q, 0), p1(p, 2) - p0(p, 2) - p1(q, 2) + p0(q, 2))
            if !truthy(len) { continue }
            if goal[p] != nil && goal[q] != nil { given = max(given, d / len) } else { grad = max(grad, d / len) } // between two face points: the photo's own
        }
    }
    // the face outline (the jaw ring), front view after the warp
    let ring = REGIONS[0].ids.filter { $0 < ids.count }.map { f1[$0] }
    var crossing = 0
    for i in 0..<ring.count {
        var j = i + 2
        while j < ring.count {
            if !(i == 0 && j == ring.count - 1) && crosses(ring[i], ring[(i + 1) % ring.count], ring[j], ring[(j + 1) % ring.count]) { crossing += 1 }
            j += 1
        }
    }
    // the neck (3 cm below the lowest face point and lower) and the rest of the head (over 5 cm from every face point)
    var centres: [Int] = [], seen = Set<Int>()
    for v in ids.prefix(n) where seen.insert(v).inserted { centres.append(v) }
    let chinZ = centres.map { p0($0, 2) }.min() ?? .infinity
    func away(_ v: Int) -> Bool { centres.allSatisfy { jsHypot(p0(v, 0) - p0($0, 0), p0(v, 1) - p0($0, 1), p0(v, 2) - p0($0, 2)) > 0.05 } }
    var far = 0.0
    for v in 0..<V {
        if !moved[v] || !(p0(v, 2) < chinZ - 0.03 || away(v)) { continue }
        far = max(far, jsHypot(p1(v, 0) - p0(v, 0), p1(v, 1) - p0(v, 1), p1(v, 2) - p0(v, 2)))
    }
    // the profile: each face point's depth on the 3D face's (their average where points share a vertex)
    var deep: [Int: (Double, Double)] = [:], deepOrder: [Int] = []
    if let depth { for i in 0..<n where i < depth.count { if let d = depth[i] { var g = deep[ids[i]] ?? (0, 0); if deep[ids[i]] == nil { deepOrder.append(ids[i]) }; g.0 += d; g.1 += 1; deep[ids[i]] = g } } }
    var worstY = 0.0
    for v in deepOrder { let (y, k) = deep[v]!; worstY = max(worstY, abs(p1(v, 1) - y / k)) }
    let pct = jsToFixed((worst / or(iod, 1)) * 100, 3), sharedNote = truthy(shared) ? "; \(jsString(shared)) points share a vertex, measured to their average" : ""
    var out = [
        FaceCheck(id: "landmarks", label: "Face points on the photo's (1:1)", ok: worst < 0.005 * iod, detail: "worst \(mm(worst)), \(pct)% of the eye distance\(sharedNote)"),
        FaceCheck(id: "flipped", label: "No flipped triangles in the face", ok: flipped == 0, detail: "\(flipped) flipped"),
        FaceCheck(id: "outline", label: "Face outline does not cross itself", ok: crossing == 0, detail: "\(crossing) crossings"),
        FaceCheck(id: "smooth", label: "Smooth warp", ok: grad < 1, detail: "largest offset gradient \(jsToFixed(grad, 3)) (between the photo's own points \(jsToFixed(given, 3)))"),
        FaceCheck(id: "neck", label: "Neck and back of the head unchanged", ok: far < 1e-4, detail: "moved at most \(mm(far))"),
    ]
    if depth != nil {
        out.append(FaceCheck(id: "profile", label: "Profile on the 3D face's (1:1)", ok: worstY < 0.005 * iod, detail: "\(deep.count) face points, worst \(mm(worstY))"))
    }
    return out
}
