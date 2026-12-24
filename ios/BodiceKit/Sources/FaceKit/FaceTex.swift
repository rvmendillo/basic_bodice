// The face from the photo, pixel for pixel: the fitted 3D face is placed on the photo, and every texel of its texture
// takes the photo's colour where it lands (a projection bake), weighted by how squarely it faces the camera; the eyes
// and the inside of the mouth stay the model's; its edge is feathered and its colour shifted to the skin's. Ported line
// for line from js/facetex.js (story 9.7). Pure: arrays in, arrays out; the photo is never kept.
import Foundation
import BodiceKit

/// RGBA pixels (unpremultiplied sRGB, 8 bits a channel), w × h.
public struct RGBAImage: Sendable, Equatable {
    public let w: Int, h: Int
    public var data: [UInt8]
    public init(w: Int, h: Int, data: [UInt8]) { self.w = w; self.h = h; self.data = data }
    public init(w: Int, h: Int) { self.init(w: w, h: h, data: [UInt8](repeating: 0, count: w * h * 4)) }
}

/// MediaPipe face mesh: the eye openings and the inner lips (a triangle with all its corners on one of these is a hole).
public let HOLES: [[Int]] = [
    [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246],
    [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466],
    [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191],
]
public let FACE_POINTS = 468 // the iris points (468 on) are not part of the skin

/// Delaunay triangles of points (Bowyer–Watson), in the web's order.
public func delaunay(_ points: [P2]) -> [[Int]] {
    let n = points.count
    guard n > 0 else { return [] }
    let xs = points.map(\.x), ys = points.map(\.y)
    let minX = xs.min()!, minY = ys.min()!, d = or(max(xs.max()! - minX, ys.max()! - minY), 1)
    let P = points + [P2(minX - 10 * d, minY - d), P2(minX + d / 2, minY + 10 * d), P2(minX + 11 * d, minY - d)]
    struct Tri { let t: (Int, Int, Int); let x: Double, y: Double, r: Double }
    func circ(_ a: Int, _ b: Int, _ c: Int) -> Tri {
        let ax = P[a].x, ay = P[a].y, bx = P[b].x, by = P[b].y, cx = P[c].x, cy = P[c].y
        let D = or(2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)), 1e-12)
        let ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / D
        let uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / D
        return Tri(t: (a, b, c), x: ux, y: uy, r: (ax - ux) * (ax - ux) + (ay - uy) * (ay - uy))
    }
    var tris = [circ(n, n + 1, n + 2)]
    let big = n + 3
    for i in 0..<n {
        let px = P[i].x, py = P[i].y
        var bad: [Tri] = [], keep: [Tri] = []
        for t in tris { if (px - t.x) * (px - t.x) + (py - t.y) * (py - t.y) < t.r { bad.append(t) } else { keep.append(t) } }
        var order: [Int] = [], edges: [Int: (Int, Int)?] = [:]
        for b in bad {
            for (a, c) in [(b.t.0, b.t.1), (b.t.1, b.t.2), (b.t.2, b.t.0)] {
                let k = a < c ? a * big + c : c * big + a
                if edges[k] != nil { edges[k] = .some(nil) } else { order.append(k); edges[k] = .some((a, c)) }
            }
        }
        tris = keep
        for k in order { if let e = edges[k]! { tris.append(circ(e.0, e.1, i)) } }
    }
    return tris.filter { $0.t.0 < n && $0.t.1 < n && $0.t.2 < n }.map { [$0.t.0, $0.t.1, $0.t.2] }
}

/// The skin triangles of the face: Delaunay over the 468 face points, without the eye and mouth holes.
public func faceTriangles(_ uv: [P2]) -> [[Int]] {
    let holes = HOLES.map(Set.init)
    return delaunay(Array(uv.prefix(FACE_POINTS))).filter { t in !holes.contains { h in t.allSatisfy(h.contains) } }
}

/// Calls `fn(x, y, a, b, c)` for every pixel centre of a w × h grid inside triangle (p0, p1, p2), with its barycentric weights.
@inline(__always) func raster(_ p0: P2, _ p1: P2, _ p2: P2, _ w: Int, _ h: Int, _ fn: (Int, Int, Double, Double, Double) -> Void) {
    let den = (p1.y - p2.y) * (p0.x - p2.x) + (p2.x - p1.x) * (p0.y - p2.y)
    if abs(den) < 1e-9 || den.isNaN { return }
    let x0 = max(0, (min(p0.x, p1.x, p2.x)).rounded(.down)), x1 = min(Double(w - 1), (max(p0.x, p1.x, p2.x)).rounded(.up))
    let y0 = max(0, (min(p0.y, p1.y, p2.y)).rounded(.down)), y1 = min(Double(h - 1), (max(p0.y, p1.y, p2.y)).rounded(.up))
    if !(x0 <= x1 && y0 <= y1) { return }
    for y in Int(y0)...Int(y1) {
        let py = Double(y) + 0.5
        for x in Int(x0)...Int(x1) {
            let px = Double(x) + 0.5
            let a = ((p1.y - p2.y) * (px - p2.x) + (p2.x - p1.x) * (py - p2.y)) / den
            let b = ((p2.y - p0.y) * (px - p2.x) + (p0.x - p2.x) * (py - p2.y)) / den
            let c = 1 - a - b
            if a >= -1e-6 && b >= -1e-6 && c >= -1e-6 { fn(x, y, a, b, c) }
        }
    }
}

/// Bilinear sample of channel `c` of interleaved RGBA values at (x, y), pixel units.
@inline(__always) func sampleChannel<T: BinaryInteger>(_ data: [T], _ w: Int, _ h: Int, _ x: Double, _ y: Double, _ c: Int) -> Double {
    let fx = min(max(x - 0.5, 0), Double(w - 1)), fy = min(max(y - 0.5, 0), Double(h - 1))
    let x0 = Int(fx.rounded(.down)), y0 = Int(fy.rounded(.down)), x1 = min(x0 + 1, w - 1), y1 = min(y0 + 1, h - 1), tx = fx - Double(x0), ty = fy - Double(y0)
    func at(_ xx: Int, _ yy: Int) -> Double { Double(data[(yy * w + xx) * 4 + c]) }
    return (at(x0, y0) * (1 - tx) + at(x1, y0) * tx) * (1 - ty) + (at(x0, y1) * (1 - tx) + at(x1, y1) * tx) * ty
}
@inline(__always) func sampleChannel(_ data: [Float], _ w: Int, _ h: Int, _ x: Double, _ y: Double, _ c: Int) -> Double {
    let fx = min(max(x - 0.5, 0), Double(w - 1)), fy = min(max(y - 0.5, 0), Double(h - 1))
    let x0 = Int(fx.rounded(.down)), y0 = Int(fy.rounded(.down)), x1 = min(x0 + 1, w - 1), y1 = min(y0 + 1, h - 1), tx = fx - Double(x0), ty = fy - Double(y0)
    func at(_ xx: Int, _ yy: Int) -> Double { Double(data[(yy * w + xx) * 4 + c]) }
    return (at(x0, y0) * (1 - tx) + at(x1, y0) * tx) * (1 - ty) + (at(x0, y1) * (1 - tx) + at(x1, y1) * tx) * ty
}

/// 1 inside the triangles (pixels) of a w × h image, 0 outside.
public func triMask(_ pts: [P2], _ tris: [[Int]], _ w: Int, _ h: Int) -> [Float] {
    var m = [Float](repeating: 0, count: w * h)
    for t in tris { raster(pts[t[0]], pts[t[1]], pts[t[2]], w, h) { x, y, _, _, _ in m[y * w + x] = 1 } }
    return m
}

/// Box blur (radius r) of a w × h float image, rows then columns.
func blur(_ m: [Float], _ w: Int, _ h: Int, _ r: Int) -> [Float] {
    var a = [Float](repeating: 0, count: w * h), b = a
    let n = Double(2 * r + 1)
    for y in 0..<h {
        var s = 0.0
        for x in -r...r { s += Double(m[y * w + min(max(x, 0), w - 1)]) }
        for x in 0..<w { a[y * w + x] = Float(s / n); s += Double(m[y * w + min(x + r + 1, w - 1)]) - Double(m[y * w + max(x - r, 0)]) }
    }
    for x in 0..<w {
        var s = 0.0
        for y in -r...r { s += Double(a[min(max(y, 0), h - 1) * w + x]) }
        for y in 0..<h { b[y * w + x] = Float(s / n); s += Double(a[min(y + r + 1, h - 1) * w + x]) - Double(a[max(y - r, 0) * w + x]) }
    }
    return b
}
/// A mask feathered inwards over about `r` pixels: 0 at its edge, 1 well inside.
public func feather(_ mask: [Float], _ w: Int, _ h: Int, _ r: Int) -> [Float] {
    let b = blur(blur(mask, w, h, r), w, h, r)
    return (0..<mask.count).map { Float(Double(mask[$0]) * min(1, max(0, 2 * Double(b[$0]) - 1))) }
}

/// Mean RGB of `data` where `weight` > 0.5.
func meanRGB(_ data: [UInt8], _ weight: [Float]) -> [Double]? {
    var s = [0.0, 0, 0], n = 0.0
    for i in 0..<weight.count where weight[i] > 0.5 { for c in 0..<3 { s[c] += Double(data[i * 4 + c]) }; n += 1 }
    return n > 0 ? s.map { $0 / n } : nil
}
/// Shift the warped face's colour (where `mask`) so its mean matches `skin`'s (the texture under it).
public func colourMatch(_ face: [UInt8], _ mask: [Float], _ skin: [UInt8]) -> [UInt8] {
    guard let f = meanRGB(face, mask), let s = meanRGB(skin, mask) else { return face }
    var out = face
    for i in 0..<mask.count where mask[i] > 0 { for c in 0..<3 { out[i * 4 + c] = jsClampU8(Double(face[i * 4 + c]) + s[c] - f[c]) } }
    return out
}
/// Grey levels (0…255) of RGBA pixels.
public func grey(_ rgba: [UInt8]) -> [Float] {
    var g = [Float](repeating: 0, count: rgba.count / 4)
    for i in 0..<g.count {
        let r: Double = Double(rgba[i * 4]), gg: Double = Double(rgba[i * 4 + 1]), b: Double = Double(rgba[i * 4 + 2])
        let v: Double = 0.299 * r + 0.587 * gg + 0.114 * b
        g[i] = Float(v)
    }
    return g
}

/// Structural similarity (SSIM, 0…1, 1 = the same) of two grey w × h images, averaged over 8 × 8 windows that lie
/// mostly inside `mask` (all of the image if none).
public func ssim(_ a: [Float], _ b: [Float], _ w: Int, _ h: Int, _ mask: [Float]? = nil, win: Int = 8) -> Double {
    let C1 = (0.01 * 255) * (0.01 * 255), C2 = (0.03 * 255) * (0.03 * 255), N = Double(win * win), step = win / 2
    var sum = 0.0, n = 0
    var y0 = 0
    while y0 + win <= h {
        var x0 = 0
        while x0 + win <= w {
            defer { x0 += step }
            var ma = 0.0, mb = 0.0, inside = 0.0
            for y in y0..<(y0 + win) { for x in x0..<(x0 + win) { let i = y * w + x; ma += Double(a[i]); mb += Double(b[i]); inside += mask.map { Double($0[i]) } ?? 1 } }
            if inside < Double(win * win) * 0.75 { continue }
            ma /= N; mb /= N
            var va = 0.0, vb = 0.0, cov = 0.0
            for y in y0..<(y0 + win) { for x in x0..<(x0 + win) { let i = y * w + x, da = Double(a[i]) - ma, db = Double(b[i]) - mb; va += da * da; vb += db * db; cov += da * db } }
            va /= N - 1; vb /= N - 1; cov /= N - 1
            sum += ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2)); n += 1
        }
        y0 += step
    }
    return n > 0 ? sum / Double(n) : 0
}

/// A w × h grey image resampled from `src` (grey, sw × sh) through `map` (a point here -> a point in src).
public func resampleGrey(_ src: [Float], _ sw: Int, _ sh: Int, _ map: (P2) -> P2, _ w: Int, _ h: Int) -> [Float] {
    var rgba = [Float](repeating: 0, count: sw * sh * 4)
    for i in 0..<src.count { rgba[i * 4] = src[i] }
    var out = [Float](repeating: 0, count: w * h)
    for y in 0..<h { for x in 0..<w { let q = map(P2(Double(x) + 0.5, Double(y) + 0.5)); out[y * w + x] = Float(sampleChannel(rgba, sw, sh, q.x, q.y, 0)) } }
    return out
}

/// Bake the photo onto the texture by projection: every texel of the mesh's triangles (`tri` over render vertices with
/// texture coordinates `uv`, positions `pos` and normals `norm`) is placed on the photo with `project` and takes the
/// photo's colour there, weighted by `alphaSrc` (the feathered face) times how squarely it faces the camera (which looks
/// along +y). Returns the RGBA texels and their weights (0…1), W × H.
public func bake(_ src: RGBAImage, _ alphaSrc: [Float], _ pos: [Float], _ norm: [Float], _ uv: [Float], _ tri: [UInt32],
                 _ project: (SIMD3<Double>) -> P2, _ W: Int, _ H: Int) -> (data: [UInt8], alpha: [Float]) {
    var data = [UInt8](repeating: 0, count: W * H * 4), alpha = [Float](repeating: 0, count: W * H)
    let n = uv.count / 2
    var P = [P2](), F = [Double](), U = [P2]()
    P.reserveCapacity(n); F.reserveCapacity(n); U.reserveCapacity(n)
    for v in 0..<n {
        P.append(project(SIMD3(Double(pos[v * 3]), Double(pos[v * 3 + 1]), Double(pos[v * 3 + 2]))))
        F.append(min(1, max(0, (-Double(norm[v * 3 + 1]) - 0.35) / 0.35)))
        U.append(P2(Double(uv[v * 2]) * Double(W), (1 - Double(uv[v * 2 + 1])) * Double(H)))
    }
    let sw = Double(src.w), sh = Double(src.h)
    func inPhoto(_ p: P2) -> Bool { p.x >= 0 && p.y >= 0 && p.x < sw && p.y < sh }
    func aAt(_ x: Double, _ y: Double) -> Double { inPhoto(P2(x, y)) ? Double(alphaSrc[Int(y.rounded(.down)) * src.w + Int(x.rounded(.down))]) : 0 }
    var t = 0
    while t + 2 < tri.count {
        let i = Int(tri[t]), j = Int(tri[t + 1]), k = Int(tri[t + 2])
        t += 3
        if F[i] + F[j] + F[k] == 0 || !(inPhoto(P[i]) || inPhoto(P[j]) || inPhoto(P[k])) { continue }
        raster(U[i], U[j], U[k], W, H) { x, y, a, b, c in
            let sx = a * P[i].x + b * P[j].x + c * P[k].x, sy = a * P[i].y + b * P[j].y + c * P[k].y
            let w = aAt(sx, sy) * (a * F[i] + b * F[j] + c * F[k]), o = y * W + x
            if w <= Double(alpha[o]) { return }
            for ch in 0..<3 { data[o * 4 + ch] = jsClampU8(sampleChannel(src.data, src.w, src.h, sx, sy, ch)) }
            data[o * 4 + 3] = 255
            alpha[o] = Float(w)
        }
    }
    return (data, alpha)
}

/// The face texture layer from a bake: colour-matched to the skin texture tinted with the skin colour, its alpha the
/// bake's weights (js/facematch.js faceLayer).
public func faceLayer(baked: (data: [UInt8], alpha: [Float]), skin original: RGBAImage, skinColour: String) -> RGBAImage {
    // a face baked larger than the skin texture (story 9.8: 2048 over the 1024 skin) is matched to the skin scaled up
    let side = Int(Double(baked.alpha.count).squareRoot().rounded())
    let skin = side * side == baked.alpha.count && side != original.w ? original.scaled(side, side) : original
    let rgb = parseHex(skinColour) ?? [255, 255, 255]
    let tint = (0..<3).map { Double(rgb[$0]) / 255 }
    var tinted = skin.data
    var i = 0
    while i < tinted.count { for c in 0..<3 { tinted[i + c] = jsClampU8(Double(skin.data[i + c]) * tint[c]) }; i += 4 }
    var face = colourMatch(baked.data, baked.alpha, tinted)
    for p in 0..<baked.alpha.count { face[p * 4 + 3] = jsClampU8(jsRound(Double(baked.alpha[p]) * 255)) }
    return RGBAImage(w: skin.w, h: skin.h, data: face)
}

/// The skin texture as the 3D person wears it (js/view3d.js applySkin): the skin multiplied by its tint, then, if there
/// is one, the face from the photo laid over it by its alpha. Opaque.
public func skinComposite(_ original: RGBAImage, tint: String, face: RGBAImage?) -> RGBAImage {
    // a face layer larger than the skin (story 9.8) keeps its detail: the skin is scaled up under it
    let skin = face.map { $0.w > original.w ? original.scaled($0.w, $0.h) : original } ?? original
    let rgb = parseHex(tint) ?? [255, 255, 255]
    var out = skin.data
    var i = 0
    while i < out.count {
        for c in 0..<3 {
            var v = (Double(skin.data[i + c]) * Double(rgb[c]) / 255).rounded()
            if let f = face, f.w == skin.w, f.h == skin.h {
                let a = Double(f.data[i + 3]) / 255
                v = (Double(f.data[i + c]) * a + v * (1 - a)).rounded()
            }
            out[i + c] = UInt8(max(0, min(255, v)))
        }
        out[i + 3] = 255
        i += 4
    }
    return RGBAImage(w: skin.w, h: skin.h, data: out)
}
