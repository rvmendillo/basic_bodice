// The face from several views (story 9.8): the TrueDepth scan's front and side frames, each lined up on the warped head
// in 3D, baked texel by texel from the view that sees it most squarely (the web's projection bake, js/facetex.js bake,
// for any camera), with the light evened out by ARKit's spherical harmonics; and a sharper texture than the skin's.
import Foundation
import BodiceKit

/// A 3D similarity: q = s·R·p + t (R by its rows).
public struct Similarity3: Sendable {
    public let s: Double
    public let r0: V3, r1: V3, r2: V3
    public let t: V3
    public func rotate(_ v: V3) -> V3 { V3(dot3(r0, v), dot3(r1, v), dot3(r2, v)) }
    public func apply(_ p: V3) -> V3 { rotate(p) * s + t }
}

/// The best 3D similarity taking points `a` onto `b` (Horn's quaternion method for the rotation, then the scale and the
/// shift by least squares).
public func similarity3(_ a: [V3], _ b: [V3]) -> Similarity3 {
    let n = Double(max(a.count, 1))
    var ca = V3(0, 0, 0), cb = V3(0, 0, 0)
    for i in 0..<a.count { ca += a[i] / n; cb += b[i] / n }
    var S = [[Double]](repeating: [0, 0, 0], count: 3), saa = 0.0
    for i in 0..<a.count {
        let p = a[i] - ca, q = b[i] - cb
        for r in 0..<3 { for c in 0..<3 { S[r][c] += p[r] * q[c] } }
        saa += dot3(p, p)
    }
    let (xx, xy, xz, yx, yy, yz, zx, zy, zz) = (S[0][0], S[0][1], S[0][2], S[1][0], S[1][1], S[1][2], S[2][0], S[2][1], S[2][2])
    let N: [[Double]] = [
        [xx + yy + zz, yz - zy, zx - xz, xy - yx],
        [yz - zy, xx - yy - zz, xy + yx, zx + xz],
        [zx - xz, xy + yx, -xx + yy - zz, yz + zy],
        [xy - yx, zx + xz, yz + zy, -xx - yy + zz],
    ]
    let q = largestEigenvector(N)
    let len = (q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]).squareRoot()
    let w = q[0] / len, x = q[1] / len, y = q[2] / len, z = q[3] / len
    let r0 = V3(1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y))
    let r1 = V3(2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x))
    let r2 = V3(2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y))
    var sab = 0.0
    for i in 0..<a.count { let p = a[i] - ca, rp = V3(dot3(r0, p), dot3(r1, p), dot3(r2, p)); sab += dot3(b[i] - cb, rp) }
    let s = saa > 0 ? sab / saa : 1
    let rc = V3(dot3(r0, ca), dot3(r1, ca), dot3(r2, ca))
    return Similarity3(s: s, r0: r0, r1: r1, r2: r2, t: cb - rc * s)
}

/// The eigenvector of the largest eigenvalue of a small symmetric matrix (cyclic Jacobi rotations).
func largestEigenvector(_ m: [[Double]]) -> [Double] {
    let n = m.count
    var A = m, V = (0..<n).map { i in (0..<n).map { $0 == i ? 1.0 : 0.0 } }
    for _ in 0..<100 {
        var off = 0.0
        for p in 0..<n { for q in 0..<n where p != q { off += A[p][q] * A[p][q] } }
        if off < 1e-30 { break }
        for p in 0..<(n - 1) {
            for q in (p + 1)..<n where abs(A[p][q]) > 1e-300 {
                let theta = (A[q][q] - A[p][p]) / (2 * A[p][q])
                let t = (theta >= 0 ? 1.0 : -1.0) / (abs(theta) + (theta * theta + 1).squareRoot())
                let c = 1 / (t * t + 1).squareRoot(), s = t * c
                for k in 0..<n { let kp = A[k][p], kq = A[k][q]; A[k][p] = c * kp - s * kq; A[k][q] = s * kp + c * kq }
                for k in 0..<n { let pk = A[p][k], qk = A[q][k]; A[p][k] = c * pk - s * qk; A[q][k] = s * pk + c * qk }
                for k in 0..<n { let kp = V[k][p], kq = V[k][q]; V[k][p] = c * kp - s * kq; V[k][q] = s * kp + c * kq }
            }
        }
    }
    let best = (0..<n).max { A[$0][$0] < A[$1][$1] } ?? 0
    return (0..<n).map { V[$0][best] }
}

/// One view of the face for `bakeViews`: its image, its feathered face mask (per image pixel), where an avatar point
/// falls in it (pixels), the way from an avatar point to its camera (unit, avatar frame), and, to even the light out,
/// the relative shading at an avatar-frame normal (1 = the face's average; the texel is divided by it). With `distance`
/// (from the camera to an avatar point, metres), what the mesh hides from this view takes nothing from it: the far cheek
/// behind the nose.
public struct BakeView {
    public var image: RGBAImage
    public var alpha: [Float]
    public var project: (V3) -> P2
    public var toCamera: (V3) -> V3
    public var shade: ((V3) -> V3)?
    public var distance: ((V3) -> Double)?
    public init(image: RGBAImage, alpha: [Float], project: @escaping (V3) -> P2, toCamera: @escaping (V3) -> V3, shade: ((V3) -> V3)? = nil, distance: ((V3) -> Double)? = nil) {
        self.image = image; self.alpha = alpha; self.project = project; self.toCamera = toCamera; self.shade = shade; self.distance = distance
    }
}

/// How far behind the nearest surface a point may lie and still be seen (metres): under the depth of a nose's side, over
/// the steps of the depth buffer.
let HIDDEN_BEHIND = 0.006

/// Moves of an image's points: `from` onto `to` (pixels), smoothly in between and fading out past them (`reach` pixels), so
/// a projection that is nearly right lands each face point where the view has it.
public struct PointSnap: Sendable {
    let from: [P2], reach: Double
    let passes: [[P2]]
    public init(from: [P2], to: [P2], reach: Double, rounds: Int = 6) {
        let r = max(reach, 1e-9)
        self.from = from; self.reach = r
        var left = zip(from, to).map { $1 - $0 }, all: [[P2]] = []
        for _ in 0..<rounds { // what one smooth pass leaves over, the next takes
            let moved = from.map { PointSnap.blend($0, from, left, r) }
            all.append(left)
            left = zip(left, moved).map { $0 - $1 }
        }
        passes = all
    }
    static func blend(_ p: P2, _ at: [P2], _ move: [P2], _ reach: Double) -> P2 {
        var sum = P2(0, 0), weight = 0.0
        for i in 0..<at.count {
            let d = p - at[i], q = (d.x * d.x + d.y * d.y) / (2 * reach * reach)
            if q > 12 { continue }
            let w = exp(-q)
            sum += move[i] * w; weight += w
        }
        return sum / max(weight, 0.05)
    }
    public func apply(_ p: P2) -> P2 {
        var out = p
        for move in passes { out += PointSnap.blend(p, from, move, reach) }
        return out
    }
}

/// Bake several views onto the texture (W × H): every texel of the mesh's triangles takes the colour of the view that
/// sees it most squarely (weight: the view's face mask times how squarely the surface faces that camera, as the web's
/// front bake weighs it), divided by the view's shading when given. One front view with the camera along +y and no
/// shading is the web's bake, texel for texel.
public func bakeViews(_ views: [BakeView], _ pos: [Float], _ norm: [Float], _ uv: [Float], _ tri: [UInt32], _ W: Int, _ H: Int) -> (data: [UInt8], alpha: [Float]) {
    var data = [UInt8](repeating: 0, count: W * H * 4), alpha = [Float](repeating: 0, count: W * H)
    let n = uv.count / 2
    var U = [P2]()
    U.reserveCapacity(n)
    for v in 0..<n { U.append(P2(Double(uv[v * 2]) * Double(W), (1 - Double(uv[v * 2 + 1])) * Double(H))) }
    for view in views {
        let src = view.image, sw = Double(src.w), sh = Double(src.h)
        var P = [P2](), F = [Double](), N = [V3]()
        P.reserveCapacity(n); F.reserveCapacity(n); N.reserveCapacity(n)
        for v in 0..<n {
            let p = V3(Double(pos[v * 3]), Double(pos[v * 3 + 1]), Double(pos[v * 3 + 2])), nv = V3(Double(norm[v * 3]), Double(norm[v * 3 + 1]), Double(norm[v * 3 + 2]))
            P.append(view.project(p)); N.append(nv)
            F.append(min(1, max(0, (dot3(nv, view.toCamera(p)) - 0.35) / 0.35)))
        }
        // the nearest surface at each cell of the view (half its pixels or fewer), when hidden places are to be left out
        var D = [Double](), near = [Double]()
        let cell = max(1, Double(max(src.w, src.h)) / 720), nw = Int(sw / cell) + 1, nh = Int(sh / cell) + 1
        if let distance = view.distance {
            D.reserveCapacity(n)
            for v in 0..<n { D.append(distance(V3(Double(pos[v * 3]), Double(pos[v * 3 + 1]), Double(pos[v * 3 + 2])))) }
            near = [Double](repeating: .infinity, count: nw * nh)
            let Q = P.map { $0 / cell }
            var t = 0
            while t + 2 < tri.count {
                let i = Int(tri[t]), j = Int(tri[t + 1]), k = Int(tri[t + 2])
                t += 3
                raster(Q[i], Q[j], Q[k], nw, nh) { x, y, a, b, c in
                    let d = a * D[i] + b * D[j] + c * D[k]
                    if d < near[y * nw + x] { near[y * nw + x] = d }
                }
            }
        }
        func inPhoto(_ p: P2) -> Bool { p.x >= 0 && p.y >= 0 && p.x < sw && p.y < sh }
        func aAt(_ x: Double, _ y: Double) -> Double { inPhoto(P2(x, y)) ? Double(view.alpha[Int(y.rounded(.down)) * src.w + Int(x.rounded(.down))]) : 0 }
        var t = 0
        while t + 2 < tri.count {
            let i = Int(tri[t]), j = Int(tri[t + 1]), k = Int(tri[t + 2])
            t += 3
            if F[i] + F[j] + F[k] == 0 || !(inPhoto(P[i]) || inPhoto(P[j]) || inPhoto(P[k])) { continue }
            raster(U[i], U[j], U[k], W, H) { x, y, a, b, c in
                let sx = a * P[i].x + b * P[j].x + c * P[k].x, sy = a * P[i].y + b * P[j].y + c * P[k].y
                let w = aAt(sx, sy) * (a * F[i] + b * F[j] + c * F[k]), o = y * W + x
                if w <= Double(alpha[o]) { return }
                if !near.isEmpty { // w > 0: the point is in the photo
                    let d = a * D[i] + b * D[j] + c * D[k]
                    if d > near[Int(sy / cell) * nw + Int(sx / cell)] + HIDDEN_BEHIND { return }
                }
                var rgb = (0..<3).map { sampleChannel(src.data, src.w, src.h, sx, sy, $0) }
                if let shade = view.shade {
                    let s = shade(unit(N[i] * a + N[j] * b + N[k] * c))
                    for ch in 0..<3 {
                        let f = min(1.6, max(0.6, s[ch]))
                        rgb[ch] = linearToSrgb(min(1, srgbToLinear(rgb[ch] / 255) / f)) * 255
                    }
                }
                for ch in 0..<3 { data[o * 4 + ch] = jsClampU8(rgb[ch]) }
                data[o * 4 + 3] = 255
                alpha[o] = Float(w)
            }
        }
    }
    return (data, alpha)
}

/// How far a face is turned (yaw, to its sides) and nodded (pitch) from a camera, in degrees, from the camera's own axis
/// (the way out of its lens's front, back towards the viewer: ARKit's camera z) seen in the face's space (x to a side,
/// y up, z out of the face). The phone rolls about that axis, so portrait and landscape give the same angles.
public func headTurn(cameraAxis v: V3) -> (yaw: Double, pitch: Double) {
    let u = unit(v)
    return (atan2(u.x, u.z) * 180 / .pi, asin(max(-1, min(1, u.y))) * 180 / .pi)
}

/// Irradiance at a unit normal from spherical-harmonic light (ARKit's estimate: 27 floats, nine for red, then green,
/// then blue). Only the ambient and directional bands (the first four of each nine: L00, L1−1, L10, L11) are used: the
/// robust part of the estimate (Ramamoorthi and Hanrahan's constants).
public func shIrradiance(_ sh: [Float], _ n: V3) -> V3 {
    guard sh.count >= 27 else { return V3(1, 1, 1) }
    let c2 = 0.511664, c4 = 0.886227
    var out = V3(0, 0, 0)
    for ch in 0..<3 {
        let L = (0..<4).map { Double(sh[ch * 9 + $0]) }
        out[ch] = c4 * L[0] + 2 * c2 * (L[3] * n.x + L[1] * n.y + L[2] * n.z)
    }
    return out
}

extension RGBAImage {
    /// This image scaled to w × h (bilinear, as the web's sample).
    public func scaled(_ w: Int, _ h: Int) -> RGBAImage {
        if w == self.w && h == self.h { return self }
        var out = RGBAImage(w: w, h: h)
        let kx = Double(self.w) / Double(w), ky = Double(self.h) / Double(h)
        for y in 0..<h {
            for x in 0..<w {
                let sx = (Double(x) + 0.5) * kx, sy = (Double(y) + 0.5) * ky, o = (y * w + x) * 4
                for c in 0..<4 { out.data[o + c] = jsClampU8(sampleChannel(data, self.w, self.h, sx, sy, c)) }
            }
        }
        return out
    }
}

extension RGBAImage {
    /// This image turned clockwise by `k` quarter turns (a camera's sensor image made upright).
    public func turned(_ k: Int) -> RGBAImage {
        let q = ((k % 4) + 4) % 4
        if q == 0 { return self }
        let W = q % 2 == 1 ? h : w, H = q % 2 == 1 ? w : h
        var out = RGBAImage(w: W, h: H)
        for Y in 0..<H {
            for X in 0..<W {
                let (x, y): (Int, Int) = q == 1 ? (Y, h - 1 - X) : q == 2 ? (w - 1 - X, h - 1 - Y) : (w - 1 - Y, X)
                let o = (Y * W + X) * 4, i = (y * w + x) * 4
                out.data[o] = data[i]; out.data[o + 1] = data[i + 1]; out.data[o + 2] = data[i + 2]; out.data[o + 3] = data[i + 3]
            }
        }
        return out
    }
}

/// Where a point of a w × h image lands when the image is turned clockwise by `k` quarter turns (pixel units).
public func turnedPoint(_ p: P2, _ k: Int, _ w: Int, _ h: Int) -> P2 {
    switch ((k % 4) + 4) % 4 {
    case 1: return P2(Double(h) - p.y, p.x)
    case 2: return P2(Double(w) - p.x, Double(h) - p.y)
    case 3: return P2(p.y, Double(w) - p.x)
    default: return p
    }
}
