// The 3D person's look, kept per profile: body, hairstyle, colours (sRGB with alpha, '#rrggbbaa') and face weights.
// Ported from js/look.js (story 9.7).
import Foundation

public let FABRICS: [(id: String, colour: String)] = [("rose", "#c9566fff"), ("denim", "#3d5a80ff"), ("linen", "#d8cbb0ff"), ("sage", "#7d9a7eff")]
public let HAIRSTYLES: [(id: String, name: String)] = [
    ("bob02", "Bob"), ("bob01", "Side bob"), ("ponytail01", "Ponytail"), ("long01", "Long"), ("braid01", "Braid"),
    ("short01", "Short"), ("short02", "Crop"), ("short03", "Buzz"), ("short04", "Fade"),
]
public func hairstyleName(_ id: String) -> String? { HAIRSTYLES.first { $0.id == id }?.name }

public struct Look: Codable, Equatable, Sendable {
    public var sex: String
    public var hair: String
    public var hairColor: String
    public var skin: String
    public var eyes: String
    public var fabric: String
    public var face: [String: Double]
    public init(sex: String, hair: String, hairColor: String, skin: String, eyes: String, fabric: String, face: [String: Double]) {
        self.sex = sex; self.hair = hair; self.hairColor = hairColor; self.skin = skin; self.eyes = eyes; self.fabric = fabric; self.face = face
    }
}

public let DEFAULT_LOOK = Look(sex: "female", hair: "bob02", hairColor: "#6b4a35ff", skin: "#e0b496ff", eyes: "#5a3b22ff", fabric: "#c9566fff", face: [:])
public let PRESETS: [String: [String]] = [
    "skin": ["#f6d7c3ff", "#e0b496ff", "#c68e68ff", "#a0694aff", "#6f4531ff", "#4a2d20ff"],
    "hairColor": ["#1c1410ff", "#3b2a20ff", "#6b4a35ff", "#a87a4bff", "#d8b47aff", "#9a9a9aff", "#a3362aff"],
    "eyes": ["#3b2416ff", "#5a3b22ff", "#2f6b8eff", "#4f7a4aff", "#7a7a7aff"],
    "fabric": FABRICS.map(\.colour),
]
let FACE_MAX = 60

/// Any JSON value, as JavaScript sees it (for `cleanLook`).
public indirect enum JSONValue: Decodable, Equatable, Sendable {
    case null, bool(Bool), number(Double), string(String), array([JSONValue]), object([String: JSONValue])
    public init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() { self = .null }
        else if let b = try? c.decode(Bool.self) { self = .bool(b) }
        else if let d = try? c.decode(Double.self) { self = .number(d) }
        else if let s = try? c.decode(String.self) { self = .string(s) }
        else if let a = try? c.decode([JSONValue].self) { self = .array(a) }
        else { self = .object(try c.decode([String: JSONValue].self)) }
    }
    /// `Object.entries` of an object or array: array indices first, then integer-like keys ascending, then the other
    /// keys (JSON object order is not kept here, so those are sorted).
    var entries: [(String, JSONValue)]? {
        switch self {
        case let .array(a): return a.enumerated().map { (String($0.offset), $0.element) }
        case let .object(o):
            let isIndex = { (k: String) in !k.isEmpty && k.allSatisfy(\.isASCII) && k.allSatisfy(\.isNumber) && (k == "0" || !k.hasPrefix("0")) && k.count < 10 }
            let ints = o.keys.filter(isIndex).sorted { Int($0)! < Int($1)! }, rest = o.keys.filter { !isIndex($0) }.sorted()
            return (ints + rest).map { ($0, o[$0]!) }
        default: return nil
        }
    }
    subscript(_ key: String) -> JSONValue? { if case let .object(o) = self { return o[key] }; return nil }
}

private func matches(_ s: String, maxLength: Int, allowed: (Character) -> Bool) -> Bool { s.count >= 1 && s.count <= maxLength && s.allSatisfy(allowed) }
private func isHex8(_ s: String) -> Bool {
    s.count == 9 && s.first == "#" && s.dropFirst().allSatisfy { ("0"..."9").contains($0) || ("a"..."f").contains($0) }
}

/// Any stored value -> a valid look (unknown or bad fields fall back to the defaults).
public func cleanLook(_ raw: JSONValue?) -> Look {
    let r: JSONValue = { if let raw, case .object = raw { return raw }; return .object([:]) }()
    func col(_ v: JSONValue?, _ d: String) -> String {
        if case let .string(s)? = v, isHex8(s.lowercased()) { return s.lowercased() }
        return d
    }
    var face: [String: Double] = [:]
    if let f = r["face"], let entries = f.entries {
        for (k, v) in entries.prefix(FACE_MAX) {
            if matches(k, maxLength: 40, allowed: { ("a"..."z").contains($0) || ("0"..."9").contains($0) || $0 == "-" }), case let .number(x) = v, x.isFinite {
                face[k] = max(-1, min(1, x))
            }
        }
    }
    var hair = DEFAULT_LOOK.hair
    if case let .string(h)? = r["hair"], h.isEmpty || hairstyleName(h) != nil { hair = h }
    var sex = "female"
    if case .string("male")? = r["sex"] { sex = "male" }
    return Look(sex: sex, hair: hair, hairColor: col(r["hairColor"], DEFAULT_LOOK.hairColor), skin: col(r["skin"], DEFAULT_LOOK.skin),
                eyes: col(r["eyes"], DEFAULT_LOOK.eyes), fabric: col(r["fabric"], DEFAULT_LOOK.fabric), face: face)
}

extension Look {
    /// This look made valid (a stored one may be old or edited).
    public func cleaned() -> Look {
        cleanLook(.object(["sex": .string(sex), "hair": .string(hair), "hairColor": .string(hairColor), "skin": .string(skin),
                           "eyes": .string(eyes), "fabric": .string(fabric), "face": .object(face.mapValues { .number($0) })]))
    }
}
