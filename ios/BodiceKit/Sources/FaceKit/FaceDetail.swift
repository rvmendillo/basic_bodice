// The hyperreal head (story 9.9): a denser head (each head triangle split in four), its front moved onto the scanned
// face's own surface (the detail between the face points), the hair and the eyes coloured from the photo, and what is
// kept of them on the phone. Foundation only, as the rest of FaceKit.
import Foundation

/// The scanned face's surface in the avatar's frame at the match, with the 468 face points of the matched body it was
/// lined up on (so a later body, with other measurements, carries it along).
public struct ScanSurface: Sendable, Equatable {
    public var points: [Float], tri: [UInt32], anchors: [Float]
    public init(points: [Float], tri: [UInt32], anchors: [Float]) { self.points = points; self.tri = tri; self.anchors = anchors }
}

/// What a match keeps besides the face texture and the 1:1 shape: the hair and eye textures made from the photo (the
/// hair's for one hairstyle) and the scanned surface.
public struct FaceExtras: Sendable, Equatable {
    public var hair: RGBAImage?, hairId: String?, eyes: RGBAImage?, scan: ScanSurface?
    /// The eye colour the match chose (the photo's eyes are worn while the look keeps it) and the matched face's
    /// own changes (what Reset the face goes back to).
    public var eyesFor: String?, face: [String: Double]?
    /// The photo's own expression as ARKit shape weights (story 10.9): fitted apart from the face's shape, so a smile
    /// is not warped into the neutral face; the 3D view can show it ("As in the photo").
    public var expression: [String: Double]?
    public init(hair: RGBAImage? = nil, hairId: String? = nil, eyes: RGBAImage? = nil, scan: ScanSurface? = nil,
                eyesFor: String? = nil, face: [String: Double]? = nil, expression: [String: Double]? = nil) {
        self.hair = hair; self.hairId = hairId; self.eyes = eyes; self.scan = scan; self.eyesFor = eyesFor; self.face = face
        self.expression = expression
    }
}

/// Each triangle split in four at its edges' middles: positions and UVs halfway, normals averaged. The first vertices
/// are the mesh's own; the new ones follow, in the order the edges are first met (the same for the same triangles).
public func refineMesh(_ pos: [Float], _ nrm: [Float], _ uv: [Float], _ tri: [UInt32]) -> (positions: [Float], normals: [Float], uv: [Float], tri: [UInt32]) {
    var P = pos, N = nrm, U = uv, T: [UInt32] = []
    T.reserveCapacity(tri.count * 4)
    var mid: [UInt64: UInt32] = [:]
    func middle(_ a: UInt32, _ b: UInt32) -> UInt32 {
        let key = UInt64(min(a, b)) << 32 | UInt64(max(a, b))
        if let m = mid[key] { return m }
        let m = UInt32(P.count / 3), i = Int(a), j = Int(b)
        for k in 0..<3 { P.append((P[i * 3 + k] + P[j * 3 + k]) / 2) }
        var n = (0..<3).map { Double(N[i * 3 + $0]) + Double(N[j * 3 + $0]) }
        let l = (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).squareRoot()
        if l > 0 { n = n.map { $0 / l } }
        for k in 0..<3 { N.append(Float(n[k])) }
        for k in 0..<2 { U.append((U[i * 2 + k] + U[j * 2 + k]) / 2) }
        mid[key] = m
        return m
    }
    var t = 0
    while t + 2 < tri.count {
        let a = tri[t], b = tri[t + 1], c = tri[t + 2]
        let ab = middle(a, b), bc = middle(b, c), ca = middle(c, a)
        T += [a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca]
        t += 3
    }
    return (P, N, U, T)
}

/// The front of a head moved onto the scanned surface: each front-facing vertex (normal towards −Y) found over the
/// scan (seen from the front, along Y) takes the scan's depth when it is within `maxOffset`; the move fades out over a
/// few rings at the scan's edge, so the head stays whole. `anchorsNow`: the body's 468 face points now.
public func displaceToScan(_ pos: [Float], _ nrm: [Float], _ tri: [UInt32], _ scan: ScanSurface, anchorsNow: [V3], maxOffset: Double) -> [Float] {
    let n = pos.count / 3
    let stored = stride(from: 0, to: scan.anchors.count - 2, by: 3).map { V3(Double(scan.anchors[$0]), Double(scan.anchors[$0 + 1]), Double(scan.anchors[$0 + 2])) }
    guard stored.count == anchorsNow.count, stored.count >= 3, scan.tri.count >= 3, scan.points.count >= 9,
          scan.points.count % 3 == 0, scan.tri.allSatisfy({ Int($0) < scan.points.count / 3 }) else { return pos }
    let T = similarity3(stored, anchorsNow)
    let S = stride(from: 0, to: scan.points.count - 2, by: 3).map { T.apply(V3(Double(scan.points[$0]), Double(scan.points[$0 + 1]), Double(scan.points[$0 + 2]))) }
    // the scan's triangles binned on a grid over X and Z
    var lo = P2(.infinity, .infinity), hi = P2(-.infinity, -.infinity)
    for p in S { lo = P2(min(lo.x, p.x), min(lo.y, p.z)); hi = P2(max(hi.x, p.x), max(hi.y, p.z)) }
    let cells = 64, cw = max((hi.x - lo.x) / Double(cells), 1e-9), ch = max((hi.y - lo.y) / Double(cells), 1e-9)
    var grid = [[Int]](repeating: [], count: cells * cells)
    func cell(_ v: Double, _ o: Double, _ s: Double) -> Int { max(0, min(cells - 1, Int(((v - o) / s).rounded(.down)))) }
    var t = 0
    while t + 2 < scan.tri.count {
        let a = S[Int(scan.tri[t])], b = S[Int(scan.tri[t + 1])], c = S[Int(scan.tri[t + 2])]
        for gy in cell(min(a.z, b.z, c.z), lo.y, ch)...cell(max(a.z, b.z, c.z), lo.y, ch) {
            for gx in cell(min(a.x, b.x, c.x), lo.x, cw)...cell(max(a.x, b.x, c.x), lo.x, cw) { grid[gy * cells + gx].append(t) }
        }
        t += 3
    }
    var offset = [Double](repeating: 0, count: n), weight = [Double](repeating: 0, count: n)
    for v in 0..<n {
        let x = Double(pos[v * 3]), y = Double(pos[v * 3 + 1]), z = Double(pos[v * 3 + 2])
        guard Double(nrm[v * 3 + 1]) < -0.2, x >= lo.x, x <= hi.x, z >= lo.y, z <= hi.y else { continue }
        var best: Double? = nil
        for t in grid[cell(z, lo.y, ch) * cells + cell(x, lo.x, cw)] {
            let a = S[Int(scan.tri[t])], b = S[Int(scan.tri[t + 1])], c = S[Int(scan.tri[t + 2])]
            let d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z)
            if abs(d) < 1e-14 { continue }
            let w0 = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / d
            let w1 = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / d, w2 = 1 - w0 - w1
            if w0 < -1e-9 || w1 < -1e-9 || w2 < -1e-9 { continue }
            let sy = w0 * a.y + w1 * b.y + w2 * c.y
            if best == nil || abs(sy - y) < abs(best! - y) { best = sy }
        }
        if let sy = best, abs(sy - y) <= maxOffset { offset[v] = sy - y; weight[v] = 1 }
    }
    // the weights blurred over the mesh's rings: 1 inside the scan, fading to 0 at its edge
    var nb = [[Int]](repeating: [], count: n)
    t = 0
    while t + 2 < tri.count {
        let a = Int(tri[t]), b = Int(tri[t + 1]), c = Int(tri[t + 2])
        nb[a] += [b, c]; nb[b] += [a, c]; nb[c] += [a, b]
        t += 3
    }
    var fade = weight
    for _ in 0..<4 {
        var next = fade
        for v in 0..<n where !nb[v].isEmpty { next[v] = min(fade[v], nb[v].reduce(0.0) { $0 + fade[$1] } / Double(nb[v].count)) }
        fade = next
    }
    var out = pos
    for v in 0..<n where weight[v] > 0 { out[v * 3 + 1] = Float(Double(pos[v * 3 + 1]) + offset[v] * fade[v]) }
    return out
}

/// A part's texture coloured from the photo (story 9.9): the part baked from the photo where `mask` shows it, its
/// strands' or iris's own light and dark kept (each texel's brightness against the texture's mean); with
/// `keepOutside`, texels the photo does not reach stay as they are, otherwise they take the bake's mean colour.
public func photoPart(_ original: RGBAImage, baked: (data: [UInt8], alpha: [Float]), keepOutside: Bool) -> RGBAImage? {
    let n = original.w * original.h
    guard baked.alpha.count == n else { return nil }
    func lum(_ d: [UInt8], _ i: Int) -> Double { 0.2126 * Double(d[i * 4]) + 0.7152 * Double(d[i * 4 + 1]) + 0.0722 * Double(d[i * 4 + 2]) }
    var sum = 0.0, count = 0.0, mean = [0.0, 0.0, 0.0], hits = 0.0
    for i in 0..<n where original.data[i * 4 + 3] > 0 { sum += lum(original.data, i); count += 1 }
    for i in 0..<n where baked.alpha[i] > 0.5 { for c in 0..<3 { mean[c] += Double(baked.data[i * 4 + c]) }; hits += 1 }
    guard count > 0, hits >= 16 else { return nil } // the photo shows too little of it
    let avg = sum / count
    mean = mean.map { $0 / hits }
    var out = original
    for i in 0..<n where original.data[i * 4 + 3] > 0 {
        let a = Double(baked.alpha[i])
        if keepOutside && a <= 0 { continue }
        let k = avg > 0 ? min(1.6, max(0.4, lum(original.data, i) / avg)) : 1
        for c in 0..<3 {
            let photo = a > 0 ? Double(baked.data[i * 4 + c]) : mean[c]
            let col = keepOutside ? Double(original.data[i * 4 + c]) * (1 - a) + photo * a : photo * k
            out.data[i * 4 + c] = jsClampU8(col)
        }
    }
    return out
}

/// The iris circles of a photo as a mask (MediaPipe's iris points 468…477: each eye's centre then four rim points).
public func irisMask(_ pts: [P2], _ w: Int, _ h: Int) -> [Float] {
    var m = [Float](repeating: 0, count: w * h)
    guard pts.count >= 478 else { return m }
    for base in [468, 473] {
        let c = pts[base]
        let r = (1...4).map { jsHypot(pts[base + $0].x - c.x, pts[base + $0].y - c.y) }.reduce(0, +) / 4 * 0.9
        guard r > 0.5 else { continue }
        let xa = max(0, Int(c.x - r)), xb = min(w - 1, Int(c.x + r) + 1), ya = max(0, Int(c.y - r)), yb = min(h - 1, Int(c.y + r) + 1)
        guard xa <= xb, ya <= yb else { continue } // an iris off the photo
        for y in ya...yb {
            for x in xa...xb where jsHypot(Double(x) + 0.5 - c.x, Double(y) + 0.5 - c.y) <= r { m[y * w + x] = 1 }
        }
    }
    return m
}

// MARK: keeping them

private func put32(_ v: UInt32, _ d: inout [UInt8]) { for k in 0..<4 { d.append(UInt8(truncatingIfNeeded: v >> (8 * UInt32(k)))) } }
private func get32(_ d: [UInt8], _ o: inout Int) -> UInt32? {
    guard o + 4 <= d.count else { return nil }
    var v: UInt32 = 0
    for k in 0..<4 { v |= UInt32(d[o + k]) << (8 * UInt32(k)) }
    o += 4
    return v
}

/// The extras as bytes (little-endian): "BBX1", then for each kept one a tag (1 hair, 2 hair id, 3 eyes, 4 scan), its
/// length and its bytes.
public func packExtras(_ e: FaceExtras) -> [UInt8] {
    var out: [UInt8] = Array("BBX1".utf8)
    func section(_ tag: UInt8, _ body: [UInt8]) { out.append(tag); put32(UInt32(body.count), &out); out += body }
    func image(_ i: RGBAImage) -> [UInt8] { var b: [UInt8] = []; put32(UInt32(i.w), &b); put32(UInt32(i.h), &b); return b + i.data }
    if let h = e.hair { section(1, image(h)) }
    if let id = e.hairId { section(2, Array(id.utf8)) }
    if let i = e.eyes { section(3, image(i)) }
    if let c = e.eyesFor { section(5, Array(c.utf8)) }
    func weights(_ f: [String: Double]) -> [UInt8] { Array(f.keys.sorted().map { "\($0)=\(f[$0]!)" }.joined(separator: ";").utf8) }
    if let f = e.face { section(6, weights(f)) }
    if let x = e.expression { section(7, weights(x)) } // older versions skip it
    if let s = e.scan {
        var b: [UInt8] = []
        for list in [s.points, s.anchors] { put32(UInt32(list.count), &b); for f in list { put32(f.bitPattern, &b) } }
        put32(UInt32(s.tri.count), &b); for v in s.tri { put32(v, &b) }
        section(4, b)
    }
    return out
}

/// Bytes back to extras, or nil when they are not extras.
public func unpackExtras(_ d: [UInt8]) -> FaceExtras? {
    guard d.count >= 4, Array(d[0..<4]) == Array("BBX1".utf8) else { return nil }
    var e = FaceExtras(), o = 4
    while o < d.count {
        let tag = d[o]; o += 1
        guard let len = get32(d, &o), o + Int(len) <= d.count else { return nil }
        let body = Array(d[o..<(o + Int(len))]); o += Int(len)
        var p = 0
        func image() -> RGBAImage? {
            guard let w = get32(body, &p), let h = get32(body, &p), body.count - p == Int(w) * Int(h) * 4 else { return nil }
            return RGBAImage(w: Int(w), h: Int(h), data: Array(body[p...]))
        }
        func floats() -> [Float]? {
            guard let c = get32(body, &p) else { return nil }
            var f: [Float] = []
            for _ in 0..<c { guard let v = get32(body, &p) else { return nil }; f.append(Float(bitPattern: v)) }
            return f
        }
        switch tag {
        case 1: guard let i = image() else { return nil }; e.hair = i
        case 2: e.hairId = String(decoding: body, as: UTF8.self)
        case 3: guard let i = image() else { return nil }; e.eyes = i
        case 4:
            guard let pts = floats(), let anchors = floats(), let c = get32(body, &p) else { return nil }
            var tri: [UInt32] = []
            for _ in 0..<c { guard let v = get32(body, &p) else { return nil }; tri.append(v) }
            guard pts.count % 3 == 0, anchors.count % 3 == 0, tri.count % 3 == 0, tri.allSatisfy({ Int($0) < pts.count / 3 }) else { return nil }
            e.scan = ScanSurface(points: pts, tri: tri, anchors: anchors)
        case 5: e.eyesFor = String(decoding: body, as: UTF8.self)
        case 6, 7:
            var f: [String: Double] = [:]
            for pair in String(decoding: body, as: UTF8.self).split(separator: ";") {
                let kv = pair.split(separator: "=", maxSplits: 1)
                guard kv.count == 2, let v = Double(kv[1]) else { return nil }
                f[String(kv[0])] = v
            }
            if tag == 6 { e.face = f } else { e.expression = f }
        default: continue // a later version's: skipped
        }
    }
    return e
}

// MARK: expressions

/// Expressions as ARKit shape weights (story 10.5), the same as the web app's (js/avatar.js EXPRESSIONS). They move
/// the face's 52 shapes made in Blender (assets/arkit.bin), on top of the face's own shape.
public let EXPRESSIONS: [(id: String, name: String, weights: [String: Double])] = [
    ("neutral", "Neutral", [:]),
    ("smile", "Smile", ["mouthSmileLeft": 0.8, "mouthSmileRight": 0.8, "cheekSquintLeft": 0.4, "cheekSquintRight": 0.4, "eyeSquintLeft": 0.2, "eyeSquintRight": 0.2]),
    ("laugh", "Laugh", ["mouthSmileLeft": 1, "mouthSmileRight": 1, "jawOpen": 0.45, "cheekSquintLeft": 0.7, "cheekSquintRight": 0.7, "eyeSquintLeft": 0.5, "eyeSquintRight": 0.5]),
    ("surprised", "Surprised", ["browInnerUp": 0.9, "browOuterUpLeft": 0.8, "browOuterUpRight": 0.8, "eyeWideLeft": 0.9, "eyeWideRight": 0.9, "jawOpen": 0.4]),
    ("frown", "Frown", ["mouthFrownLeft": 0.8, "mouthFrownRight": 0.8, "browDownLeft": 0.4, "browDownRight": 0.4, "mouthPressLeft": 0.3, "mouthPressRight": 0.3]),
    ("angry", "Angry", ["browDownLeft": 1, "browDownRight": 1, "noseSneerLeft": 0.6, "noseSneerRight": 0.6, "eyeSquintLeft": 0.5, "eyeSquintRight": 0.5, "mouthFrownLeft": 0.5, "mouthFrownRight": 0.5]),
    ("wink", "Wink", ["eyeBlinkLeft": 1, "mouthSmileLeft": 0.5, "cheekSquintLeft": 0.5]),
    ("pout", "Pout", ["mouthPucker": 0.8, "mouthFunnel": 0.3, "browInnerUp": 0.3]),
]

/// The 52 ARKit shape names (as ARKit's ARFaceAnchor and MediaPipe's face blendshapes report them).
public let ARKIT: [String] = ["eyeBlinkLeft", "eyeLookDownLeft", "eyeLookInLeft", "eyeLookOutLeft", "eyeLookUpLeft", "eyeSquintLeft", "eyeWideLeft",
    "eyeBlinkRight", "eyeLookDownRight", "eyeLookInRight", "eyeLookOutRight", "eyeLookUpRight", "eyeSquintRight", "eyeWideRight",
    "jawForward", "jawLeft", "jawRight", "jawOpen", "mouthClose", "mouthFunnel", "mouthPucker", "mouthLeft", "mouthRight",
    "mouthSmileLeft", "mouthSmileRight", "mouthFrownLeft", "mouthFrownRight", "mouthDimpleLeft", "mouthDimpleRight",
    "mouthStretchLeft", "mouthStretchRight", "mouthRollLower", "mouthRollUpper", "mouthShrugLower", "mouthShrugUpper",
    "mouthPressLeft", "mouthPressRight", "mouthLowerDownLeft", "mouthLowerDownRight", "mouthUpperUpLeft", "mouthUpperUpRight",
    "browDownLeft", "browDownRight", "browInnerUp", "browOuterUpLeft", "browOuterUpRight", "cheekPuff", "cheekSquintLeft",
    "cheekSquintRight", "noseSneerLeft", "noseSneerRight", "tongueOut"]

/// ARKit's own names ("eyeBlink_L") as the shapes' names ("eyeBlinkLeft").
public func arkitName(_ raw: String) -> String {
    raw.hasSuffix("_L") ? String(raw.dropLast(2)) + "Left" : raw.hasSuffix("_R") ? String(raw.dropLast(2)) + "Right" : raw
}

/// assets/arkit.bin (scripts/arkit-shapes.py, made in Blender): the 52 face shapes, as targets.
/// The expression shapes the photo fit may use (story 10.9): mouth, jaw, cheeks, eye closing and brows.
public let EXPRESSION_FIT = ["jaw", "mouth", "cheek", "eyeBlink", "eyeSquint", "eyeWide", "brow"]

public func parseShapes(_ data: Data) throws -> [Target] {
    let f = try readChunks(data)
    return try ((f.header["shapes"] as? [[String: Any]]) ?? []).compactMap { s in
        guard let name = s["name"] as? String, let scale = jsonDouble(s["scale"]) else { return nil }
        let t = try target(f.chunks, name, scale)
        return Target(name: name, ids: t.ids, deltas: t.deltas, effect: [:])
    }
}

/// assets/face-extra.bin (story 10.6): every other face change of the avatar, for the sliders (-1…1 each).
public func parseFaceExtra(_ data: Data) throws -> [Target] {
    let f = try readChunks(data)
    return try ((f.header["face"] as? [[String: Any]]) ?? []).compactMap { s in
        guard let name = s["name"] as? String, let scale = jsonDouble(s["scale"]) else { return nil }
        let t = try target(f.chunks, "face.\(name)", scale)
        return Target(name: name, ids: t.ids, deltas: t.deltas, effect: [:])
    }
}

/// Positions with the face shapes added at `weights` (0…1 each).
public func withShapes(_ pos: [Float], _ shapes: [Target], _ weights: [String: Double]) -> [Float] {
    var out = pos
    for t in shapes {
        guard let w = weights[t.name], w > 0, w.isFinite else { continue }
        let k = Float(min(1, w))
        for (i, v) in t.ids.enumerated() where Int(v) * 3 + 2 < out.count {
            for c in 0..<3 { out[Int(v) * 3 + c] += t.deltas[i * 3 + c] * k }
        }
    }
    return out
}

/// How far (metres) a scanned face may move the warped head (story 9.10): the whole measured shape, not only fine detail.
public let scanReach = 0.012

/// The face scan's next step from the head's turn (degrees). `held` counts the frames in a row the front pose was seen.
public enum ScanStep: Equatable, Sendable { case wait, front, left, right }
public struct ScanGate: Sendable {
    public var held = 0
    public init() {}
    /// What to keep now: the front once it has been held for 3 frames, then each side between 15° and 45°.
    public mutating func step(yaw: Double, pitch: Double, haveFront: Bool, haveLeft: Bool, haveRight: Bool) -> ScanStep {
        if !haveFront {
            if abs(yaw) < 10 && abs(pitch) < 20 { held += 1 } else { held = 0 }
            return held >= 3 ? .front : .wait
        }
        guard abs(pitch) < 30 else { return .wait }
        if yaw <= -15 && yaw >= -45 && !haveLeft { return .left }
        if yaw >= 15 && yaw <= 45 && !haveRight { return .right }
        return .wait
    }
}
