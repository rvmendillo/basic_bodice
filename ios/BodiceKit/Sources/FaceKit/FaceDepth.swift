// A face's depth at the photo's face points, from a 3D face mesh: the web's free-server profile (js/facecloud.js
// headDepth and profileTargets, ported line for line, story 9.8), used natively with the TrueDepth camera's measured
// face. `depthAtPoints` is headDepth after its lining up: a depth buffer of the mesh as the camera sees it, read at
// each point; `profileTargets` turns the depths into the avatar's front-back offsets for exactFace(depth:).
import Foundation
import BodiceKit

public let FLAME_VERTICES = 5023
let EYEBALLS = [(3931, 4477), (4477, 5023)] // FLAME's two eyeballs: vertex ranges [from, to)

/// The 2D similarity taking points a0, a1 exactly onto b0, b1 (js/facecloud.js twoPoint).
public func twoPoint(_ a: (P2, P2), _ b: (P2, P2)) -> Similarity {
    let ax = a.1.x - a.0.x, ay = a.1.y - a.0.y, bx = b.1.x - b.0.x, by = b.1.y - b.0.y, d = or(ax * ax + ay * ay, 1)
    let c = (ax * bx + ay * by) / d, sn = (ax * by - ay * bx) / d
    return Similarity(s: jsHypot(c, sn), c: c, sn: sn, ca: a.0, cb: b.0)
}

public struct HeadDepth: Sendable, Equatable {
    /// Each point's depth (pixels, larger farther from the camera), or nil where the mesh does not cover it or is far off.
    public let depth: [Double?]
    /// The share of points with a depth.
    public let coverage: Double
    /// Pixels per metre.
    public let scale: Double
    /// How far the mesh's nearest point is from the photo's nose tip (point 1), as a share of the distance between the eyes.
    public let noseOff: Double
}

public enum FaceDepthError: Error, Equatable, LocalizedError {
    case notAFace
    public var errorDescription: String? { "The server did not answer with a face it can use." }
}

/// The server head's depth at each photo point (js/facecloud.js headDepth): FLAME's eyeball centres lined up on the
/// photo's eyes, then `depthAtPoints` with the eyeballs left out.
public func headDepth(positions P: [Float], indices: [UInt32], pts: [P2], eyes: [P2], cells: Int = 256) throws -> HeadDepth {
    if P.count != FLAME_VERTICES * 3 { throw FaceDepthError.notAFace }
    func centre(_ r: (Int, Int)) -> P2 {
        var c = P2(0, 0)
        for v in r.0..<r.1 { c.x += Double(P[v * 3]) / Double(r.1 - r.0); c.y -= Double(P[v * 3 + 1]) / Double(r.1 - r.0) }
        return c
    }
    func byX(_ l: [P2]) -> [P2] { l.enumerated().sorted { $0.element.x != $1.element.x ? $0.element.x < $1.element.x : $0.offset < $1.offset }.map(\.element) }
    let from = byX(EYEBALLS.map(centre)), to = byX(eyes), T = twoPoint((from[0], from[1]), (to[0], to[1]))
    let V = P.count / 3
    var X = [Double](repeating: 0, count: V), Y = X, Z = X
    for v in 0..<V {
        let q = T.apply(P2(Double(P[v * 3]), -Double(P[v * 3 + 1])))
        X[v] = q.x; Y[v] = q.y; Z[v] = -Double(P[v * 3 + 2]) * T.s
    }
    let r = depthAtPoints(X: X, Y: Y, Z: Z, indices: indices, skip: { v in v >= EYEBALLS[0].0 }, pts: pts, eyes: eyes, cells: cells)
    return HeadDepth(depth: r.depth, coverage: r.coverage, scale: T.s, noseOff: r.noseOff)
}

/// A mesh's depth at each point, as a camera sees it: X, Y in the points' pixels, Z the depth (pixels, larger farther).
/// A depth buffer `cells` wide at most over the points (a margin round them), each point read at its nearest covered
/// cell; a depth far behind the middle of the face (the inside of the head, seen through the mouth) is dropped.
public func depthAtPoints(X: [Double], Y: [Double], Z: [Double], indices I: [UInt32], skip: (Int) -> Bool = { _ in false },
                          pts: [P2], eyes: [P2], cells: Int = 256) -> (depth: [Double?], coverage: Double, noseOff: Double) {
    guard !pts.isEmpty, eyes.count >= 2 else { return (pts.map { _ in nil }, 0, .infinity) }
    var x0 = Double.infinity, y0 = Double.infinity, x1 = -Double.infinity, y1 = -Double.infinity
    for p in pts { x0 = min(x0, p.x); y0 = min(y0, p.y); x1 = max(x1, p.x); y1 = max(y1, p.y) }
    let width = max(x1 - x0, 1), pad = 0.1 * max(x1 - x0, y1 - y0, 1), step = max(x1 - x0 + 2 * pad, y1 - y0 + 2 * pad) / Double(cells)
    x0 -= pad; y0 -= pad
    let W = Int(((x1 + pad - x0) / step).rounded(.up)) + 1, H = Int(((y1 + pad - y0) / step).rounded(.up)) + 1
    var zb = [Double](repeating: .infinity, count: W * H)
    var t = 0
    while t + 2 < I.count {
        let a = Int(I[t]), b = Int(I[t + 1]), c = Int(I[t + 2])
        t += 3
        if skip(a) || skip(b) || skip(c) { continue }
        let ax = (X[a] - x0) / step, ay = (Y[a] - y0) / step, bx = (X[b] - x0) / step, by = (Y[b] - y0) / step, cx = (X[c] - x0) / step, cy = (Y[c] - y0) / step
        let area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
        if !truthy(area) { continue }
        let lx = min(ax, bx, cx), hx = max(ax, bx, cx), ly = min(ay, by, cy), hy = max(ay, by, cy)
        guard lx.isFinite, hx.isFinite, ly.isFinite, hy.isFinite else { continue }
        let gx0 = max(0, lx.rounded(.up)), gx1 = min(Double(W - 1), hx.rounded(.down)), gy0 = max(0, ly.rounded(.up)), gy1 = min(Double(H - 1), hy.rounded(.down))
        if !(gx0 <= gx1 && gy0 <= gy1) { continue }
        for gyI in Int(gy0)...Int(gy1) {
            let gy = Double(gyI)
            for gxI in Int(gx0)...Int(gx1) {
                let gx = Double(gxI)
                let w0 = ((bx - gx) * (cy - gy) - (by - gy) * (cx - gx)) / area, w1 = ((cx - gx) * (ay - gy) - (cy - gy) * (ax - gx)) / area, w2 = 1 - w0 - w1
                if w0 < -1e-9 || w1 < -1e-9 || w2 < -1e-9 { continue }
                let z = w0 * Z[a] + w1 * Z[b] + w2 * Z[c], k = gyI * W + gxI
                if z < zb[k] { zb[k] = z }
            }
        }
    }
    // each point: the depth of the nearest covered cell (the cell itself, else its neighbours)
    let depth: [Double?] = pts.map { p in
        let gx = Int(jsRound((p.x - x0) / step)), gy = Int(jsRound((p.y - y0) / step))
        var best = Double.infinity, dist = Double.infinity
        for dy in -1...1 {
            for dx in -1...1 {
                let qx = gx + dx, qy = gy + dy, d = Double(dx * dx + dy * dy)
                if qx < 0 || qy < 0 || qx >= W || qy >= H || !zb[qy * W + qx].isFinite || d >= dist { continue }
                best = zb[qy * W + qx]; dist = d
            }
        }
        return best.isFinite ? best : nil
    }
    // far off: deeper than the face is wide behind the middle of the face points (the inside of the head, seen through the mouth)
    let known = depth.compactMap { $0 }.sorted(), mid = known.isEmpty ? 0 : known[known.count / 2]
    let out: [Double?] = depth.map { d in d.flatMap { $0 - mid < 0.5 * width ? $0 : nil } }
    // the head's nearest point to the camera, from the nose tip (point 1), as a share of the distance between the eyes
    var near = Double.infinity, nx = 0.0, ny = 0.0
    for k in 0..<zb.count where zb[k] < near { near = zb[k]; nx = x0 + Double(k % W) * step; ny = y0 + Double(k / W) * step }
    let eyeGap = or(jsHypot(eyes[1].x - eyes[0].x, eyes[1].y - eyes[0].y), 1), nose = pts.count > 1 ? pts[1] : pts[0]
    let coverage = Double(out.compactMap { $0 }.count) / Double(max(pts.count, 1))
    return (out, coverage, near.isFinite ? jsHypot(nx - nose.x, ny - nose.y) / eyeGap : .infinity)
}

/// The depths (pixels) turned back by the head's turn (MediaPipe's face matrix) into the avatar's front–back offsets
/// (metres; `k` metres per pixel), at the fitted face's mean depth `fittedY` (js/facecloud.js profileTargets).
public func profileTargets(_ depth: [Double?], _ pts: [P2], _ matrix: [Double]?, _ k: Double, _ fittedY: [Double]) -> [Double?] {
    let P: [SIMD3<Double>?] = pts.enumerated().map { i, p in depth[i].map { SIMD3(p.x, -p.y, -$0) } } // the camera's frame: y up, z towards it
    let known = P.compactMap { $0 }
    if known.isEmpty { return P.map { _ in nil } }
    var c = SIMD3<Double>(0, 0, 0)
    for a in 0..<3 { var s = 0.0; for p in known { s += p[a] }; c[a] = s / Double(known.count) }
    let zAxis = matrix.flatMap { $0.count == 16 ? SIMD3($0[8], $0[9], $0[10]) : nil } ?? SIMD3(0, 0, 1) // the face's own front, in the camera's frame
    let n = or(jsHypot(zAxis.x, zAxis.y, zAxis.z), 1)
    let ys: [Double?] = P.map { p in p.map { (-(zAxis.x * ($0.x - c.x) + zAxis.y * ($0.y - c.y) + zAxis.z * ($0.z - c.z)) / n) * k } }
    var off = 0.0, m = 0.0
    for (i, y) in ys.enumerated() { if let y { off += fittedY[i] - y; m += 1 } }
    return ys.map { y in y.map { $0 + off / m } }
}
