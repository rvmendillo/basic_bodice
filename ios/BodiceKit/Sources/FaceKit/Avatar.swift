// The 3D person: its files and body maths, ported line for line from js/avatar.js (story 9.7). Anny's female or male
// body (Apache-2.0), shaped to the profile's measurements and, when matched, to a face; MakeHuman's CC0 eyes, brows,
// lashes and hair bound to it. Coordinates: metres, Z up, front towards −Y. Float arrays where the web keeps
// Float32Array, computed in Double and rounded once on store, as the web does.
import Foundation

public enum AvatarError: Error, Equatable { case badFile(String) }

/// A typed chunk of a v2 file, as the web's typed array.
public enum Chunk: Sendable {
    case i8([Int8]), u8([UInt8]), i16([Int16]), u16([UInt16]), u32([UInt32])
    public var count: Int {
        switch self { case let .i8(a): a.count; case let .u8(a): a.count; case let .i16(a): a.count; case let .u16(a): a.count; case let .u32(a): a.count }
    }
    /// Element `i` as a JavaScript number.
    public subscript(i: Int) -> Double {
        switch self { case let .i8(a): Double(a[i]); case let .u8(a): Double(a[i]); case let .i16(a): Double(a[i]); case let .u16(a): Double(a[i]); case let .u32(a): Double(a[i]) }
    }
    public var ints: [Int32] {
        switch self { case let .i8(a): a.map { Int32($0) }; case let .u8(a): a.map { Int32($0) }; case let .i16(a): a.map { Int32($0) }; case let .u16(a): a.map { Int32($0) }; case let .u32(a): a.map { Int32(bitPattern: $0) } }
    }
    public var u32: [UInt32] {
        switch self { case let .i8(a): a.map { UInt32(bitPattern: Int32($0)) }; case let .u8(a): a.map { UInt32($0) }; case let .i16(a): a.map { UInt32(bitPattern: Int32($0)) }; case let .u16(a): a.map { UInt32($0) }; case let .u32(a): a }
    }
    public var u8: [UInt8] { if case let .u8(a) = self { return a }; return (0..<count).map { UInt8(truncatingIfNeeded: Int(self[$0])) } }
}

/// A v2 file (avatar.bin, parts.bin, hair-*.bin): its JSON header and its chunks by name.
public struct ChunkFile: @unchecked Sendable {
    public let header: [String: Any]
    public let chunks: [String: Chunk]
}

/// `readChunks`: [u32 header length][JSON header][chunks, each padded to 4 bytes], little-endian.
public func readChunks(_ data: Data) throws -> ChunkFile {
    let bytes = [UInt8](data)
    func u32(_ at: Int) -> UInt32 { UInt32(bytes[at]) | UInt32(bytes[at + 1]) << 8 | UInt32(bytes[at + 2]) << 16 | UInt32(bytes[at + 3]) << 24 }
    guard bytes.count >= 4 else { throw AvatarError.badFile("too short") }
    let n = Int(u32(0))
    guard 4 + n <= bytes.count, let header = try JSONSerialization.jsonObject(with: Data(bytes[4..<(4 + n)])) as? [String: Any],
          let list = header["chunks"] as? [[String: Any]] else { throw AvatarError.badFile("header") }
    var at = 4 + n, chunks: [String: Chunk] = [:]
    for c in list {
        guard let name = c["name"] as? String, let type = c["type"] as? String, let count = jsonInt(c["count"]) else { throw AvatarError.badFile("chunk") }
        let size: Int = ["int8": 1, "uint8": 1, "int16": 2, "uint16": 2, "uint32": 4][type] ?? 0
        guard size > 0, at + count * size <= bytes.count else { throw AvatarError.badFile("chunk \(name)") }
        let b = at
        switch type {
        case "int8": chunks[name] = .i8((0..<count).map { Int8(bitPattern: bytes[b + $0]) })
        case "uint8": chunks[name] = .u8(Array(bytes[b..<(b + count)]))
        case "int16": chunks[name] = .i16((0..<count).map { Int16(bitPattern: UInt16(bytes[b + 2 * $0]) | UInt16(bytes[b + 2 * $0 + 1]) << 8) })
        case "uint16": chunks[name] = .u16((0..<count).map { UInt16(bytes[b + 2 * $0]) | UInt16(bytes[b + 2 * $0 + 1]) << 8 })
        default: chunks[name] = .u32((0..<count).map { u32(b + 4 * $0) })
        }
        let len = count * size
        at += len + ((4 - (len % 4)) % 4)
    }
    return ChunkFile(header: header, chunks: chunks)
}

/// The measurements the body is shaped to (inches in the app, centimetres in the file).
public let SHAPED = ["bust", "waist", "hip", "backWaistLength"]
public let SEXES = ["female", "male"]
let IN = 2.54 // cm per inch

/// A morph target: the vertices it moves and its change at each (metres, xyz).
public struct Target: Sendable {
    public let name: String
    public let ids: [Int32]
    public let deltas: [Float]
    /// What it does to the measurements at full weight (cm); empty for face targets.
    public let effect: [String: Double]
}

/// A body's own measurements (cm) and landmark heights (m).
public struct BodyInfo: Sendable { public let measures: [String: Double]; public let landmarks: [String: Double] }

/// The parsed avatar.bin.
public struct Avatar: Sendable {
    public let vertices: Int
    public let female: [Float], male: [Float]
    /// Triangles over the body positions.
    public let indices: [UInt32]
    public let arm: [UInt8]
    /// One render vertex per position and texture coordinate: its body vertex, its texture coordinate (0…1), and the
    /// triangles over render vertices.
    public let renderMap: [Int32], renderUV: [Float], renderTri: [UInt32]
    public let targets: [String: [Target]]
    public let face: [Target]
    public let bodies: [String: BodyInfo]
    public func base(_ sex: String) -> [Float] { sex == "male" ? male : female }
}

func target(_ chunks: [String: Chunk], _ name: String, _ scale: Double, effect: [String: Double] = [:]) throws -> Target {
    guard let ids = chunks["\(name).ids"], let d = chunks["\(name).d"] else { throw AvatarError.badFile("target \(name)") }
    return Target(name: name, ids: ids.ints, deltas: (0..<d.count).map { Float(d[$0] * scale) }, effect: effect)
}

/// `parseAvatar`.
public func parseAvatar(_ data: Data) throws -> Avatar {
    let f = try readChunks(data), h = f.header, c = f.chunks
    guard let box = h["box"] as? [[Any]], box.count == 2, let V = jsonInt(h["vertices"]),
          let maleScale = jsonDouble(h["maleScale"]), let fq = c["female"],
          let map = c["map"], let uv = c["uv"], let tri = c["tri"] else { throw AvatarError.badFile("avatar") }
    let lo = box[0].map { jsonDouble($0) ?? .nan }, hi = box[1].map { jsonDouble($0) ?? .nan }
    var female = [Float](repeating: 0, count: fq.count)
    for i in 0..<fq.count {
        let l: Double = lo[i % 3], span: Double = hi[i % 3] - lo[i % 3], q: Double = fq[i]
        female[i] = Float(l + ((q + 32767) / 65534) * span)
    }
    var male = female
    let md = try target(c, "male", maleScale)
    for (i, v) in md.ids.enumerated() { for k in 0..<3 { male[Int(v) * 3 + k] = Float(Double(male[Int(v) * 3 + k]) + Double(md.deltas[i * 3 + k])) } }
    var targets: [String: [Target]] = ["female": [], "male": []]
    for t in (h["targets"] as? [[String: Any]]) ?? [] {
        guard let body = t["body"] as? String, let name = t["name"] as? String, let scale = jsonDouble(t["scale"]) else { continue }
        let effect = jsonNumbers(t["effect"])
        let one = try target(c, "\(body).\(name)", scale, effect: effect)
        targets[body, default: []].append(Target(name: name, ids: one.ids, deltas: one.deltas, effect: effect))
    }
    var face: [Target] = []
    for t in (h["face"] as? [[String: Any]]) ?? [] {
        guard let name = t["name"] as? String, let scale = jsonDouble(t["scale"]) else { continue }
        let one = try target(c, "face.\(name)", scale)
        face.append(Target(name: name, ids: one.ids, deltas: one.deltas, effect: [:]))
    }
    var bodies: [String: BodyInfo] = [:]
    for (sex, b) in (h["bodies"] as? [String: Any]) ?? [:] {
        let one = b as? [String: Any] ?? [:]
        bodies[sex] = BodyInfo(measures: jsonNumbers(one["measures"]), landmarks: jsonNumbers(one["landmarks"]))
    }
    let mapI = map.ints
    return Avatar(vertices: V, female: female, male: male, indices: tri.ints.map { UInt32(mapI[Int($0)]) }, arm: c["arm"]?.u8 ?? [],
                  renderMap: mapI, renderUV: (0..<uv.count).map { Float(uv[$0] / 65535) }, renderTri: tri.u32,
                  targets: targets, face: face, bodies: bodies)
}

/// The body's own measurements and landmark heights (female or male).
public func bodyInfo(_ avatar: Avatar, _ sex: String = "female") -> BodyInfo { avatar.bodies[sex] ?? BodyInfo(measures: [:], landmarks: [:]) }

/// Signed weights, in the web object's key order.
public typealias Weights = [(key: String, value: Double)]

func pick(_ avatar: Avatar, _ sex: String, _ key: String, _ x: Double) -> Target? {
    avatar.targets[sex]?.first { $0.name == "\(key)\(x > 0 ? "+" : "-")" }
}

/// Every measurement (cm) the body has with these signed weights.
public func measuresWith(_ avatar: Avatar, _ weights: Weights, _ sex: String = "female") -> [String: Double] {
    var out = bodyInfo(avatar, sex).measures
    for (key, x) in weights {
        if x == 0 || x.isNaN { continue }
        guard let t = pick(avatar, sex, key, x) else { continue }
        for k in SHAPED { out[k] = (out[k] ?? .nan) + (t.effect[k] ?? .nan) * abs(x) }
    }
    return out
}

/// Signed weights for each target so the body has the measurements `want` (inches): coordinate descent on the squared
/// error, each weight within [−1.5, 2.5]; the overall `weight` target only as much as the local ones cannot reach.
public func solveWeights(_ avatar: Avatar, _ want: [String: Double], _ sex: String = "female") -> Weights {
    let goal = Dictionary(uniqueKeysWithValues: SHAPED.map { ($0, (want[$0] ?? .nan) * IN) })
    let keys = SHAPED + ["weight"]
    var x: Weights = keys.map { ($0, 0) }
    func err() -> Double {
        let m = measuresWith(avatar, x, sex)
        var s = 0.0
        for k in SHAPED { let d = (m[k] ?? .nan) - goal[k]!; s += d * d }
        let w = x[4].value
        return s + 0.5 * (w * w)
    }
    var step = 1.0, it = 0
    while it < 400 && step > 1e-4 {
        var improved = false
        for i in 0..<keys.count {
            for d in [step, -step] {
                let before = err(), old = x[i].value
                x[i].value = min(2.5, max(-1.5, old + d))
                if err() < before - 1e-9 { improved = true } else { x[i].value = old }
            }
        }
        if !improved { step /= 2 }
        it += 1
    }
    return x
}

/// 1:1 face offsets (js/facefit.js exactFace): the vertices moved and their offsets (m).
public struct ExactFace: Sendable, Equatable {
    public var ids: [UInt32]
    public var dx: [Float], dz: [Float]
    public var dy: [Float]?
    public init(ids: [UInt32], dx: [Float], dz: [Float], dy: [Float]?) { self.ids = ids; self.dx = dx; self.dz = dz; self.dy = dy }
}

@inline(__always) func add(_ out: inout [Float], _ t: Target, _ w: Double) {
    for i in 0..<t.ids.count {
        let v = Int(t.ids[i]) * 3
        for k in 0..<3 { out[v + k] = Float(Double(out[v + k]) + Double(t.deltas[i * 3 + k]) * w) }
    }
}

/// The body's positions with measurement weights and face weights ({ name: −1…1 }); then, last, the 1:1 face offsets.
public func morph(_ avatar: Avatar, _ weights: Weights, sex: String = "female", face: [String: Double] = [:], exact: ExactFace? = nil, extra: [Target] = []) -> [Float] {
    var out = avatar.base(sex)
    for (key, x) in weights where x != 0 && !x.isNaN { if let t = pick(avatar, sex, key, x) { add(&out, t, abs(x)) } }
    for t in avatar.face { if let w = face[t.name], w != 0, !w.isNaN { add(&out, t, w) } }
    for t in extra { if let w = face[t.name], w != 0, !w.isNaN { add(&out, t, w) } } // the sliders' other face changes (story 10.6)
    if let e = exact {
        for i in 0..<e.ids.count {
            let v = Int(e.ids[i]) * 3
            out[v] = Float(Double(out[v]) + Double(e.dx[i]))
            out[v + 1] = Float(Double(out[v + 1]) + Double(e.dy?[i] ?? 0))
            out[v + 2] = Float(Double(out[v + 2]) + Double(e.dz[i]))
        }
    }
    return out
}

/// Smooth vertex normals.
public func normals(_ pos: [Float], _ idx: [UInt32]) -> [Float] {
    var n = [Float](repeating: 0, count: pos.count)
    var t = 0
    while t + 2 < idx.count {
        let a = Int(idx[t]) * 3, b = Int(idx[t + 1]) * 3, c = Int(idx[t + 2]) * 3
        let ux = Double(pos[b]) - Double(pos[a]), uy = Double(pos[b + 1]) - Double(pos[a + 1]), uz = Double(pos[b + 2]) - Double(pos[a + 2])
        let vx = Double(pos[c]) - Double(pos[a]), vy = Double(pos[c + 1]) - Double(pos[a + 1]), vz = Double(pos[c + 2]) - Double(pos[a + 2])
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
        for v in [a, b, c] {
            n[v] = Float(Double(n[v]) + nx); n[v + 1] = Float(Double(n[v + 1]) + ny); n[v + 2] = Float(Double(n[v + 2]) + nz)
        }
        t += 3
    }
    var i = 0
    while i < n.count {
        var l = jsHypot(Double(n[i]), Double(n[i + 1]), Double(n[i + 2]))
        if l == 0 || l.isNaN { l = 1 }
        n[i] = Float(Double(n[i]) / l); n[i + 1] = Float(Double(n[i + 1]) / l); n[i + 2] = Float(Double(n[i + 2]) / l)
        i += 3
    }
    return n
}

/// Body positions spread to the render vertices (one per texture coordinate), for drawing.
public func renderPositions(_ avatar: Avatar, _ pos: [Float]) -> [Float] {
    var out = [Float](repeating: 0, count: avatar.renderMap.count * 3)
    for r in 0..<avatar.renderMap.count {
        let m = Int(avatar.renderMap[r]) * 3
        out[r * 3] = pos[m]; out[r * 3 + 1] = pos[m + 1]; out[r * 3 + 2] = pos[m + 2]
    }
    return out
}

/// A part (eyes, brows, lashes, hair): each vertex at its anchor body vertex plus an offset (m).
public struct Part: Sendable {
    public let anchor: [Int32], offset: [Float], uv: [Float], tri: [UInt32]
}

/// parts.bin or hair-*.bin -> its parts, in the file's order (a hair file: one, named by its header).
public func parseParts(_ data: Data) throws -> [(name: String, part: Part)] {
    let f = try readChunks(data)
    let names: [String?] = (f.header["parts"] as? [String]).map { $0.map { Optional($0) } } ?? [nil]
    return try names.map { n in
        func p(_ k: String) throws -> Chunk {
            guard let c = f.chunks[n.map { "\($0).\(k)" } ?? k] else { throw AvatarError.badFile("part \(n ?? "") \(k)") }
            return c
        }
        let off = try p("offset"), uv = try p("uv")
        let part = Part(anchor: try p("anchor").ints, offset: (0..<off.count).map { Float(off[$0] / 10000) },
                        uv: (0..<uv.count).map { Float(uv[$0] / 65535) }, tri: try p("tri").u32)
        return (n ?? (f.header["hair"] as? String ?? ""), part)
    }
}

/// A part's positions on a body: each vertex at its anchor body vertex, plus its offset.
public func placePart(_ part: Part, _ pos: [Float]) -> [Float] {
    var out = [Float](repeating: 0, count: part.anchor.count * 3)
    for i in 0..<part.anchor.count {
        for k in 0..<3 { out[i * 3 + k] = Float(Double(pos[Int(part.anchor[i]) * 3 + k]) + Double(part.offset[i * 3 + k])) }
    }
    return out
}
