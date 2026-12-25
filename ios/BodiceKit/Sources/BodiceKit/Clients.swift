// The dressmaker's clients: names, the next fitting and notes, the order of the list, and the share links, ported from
// js/profiles.js (goldens: clients.json). A link made here opens in the web app, and the web's links open here.
import Foundation

public let NAME_MAX = 40, NOTES_MAX = 1000
public let MEASURE_RANGE = 1.0...120.0
public let SAMPLE_NAME = "Size 8 (class sample)"
/// The web app a share link opens (js/brand.js).
public let WEB_APP = "https://rvmendillo.github.io/basic_bodice/"

/// js `validMeasurement`: 1 to 120 inches.
public func validMeasurement(_ v: Double?) -> Bool { v.map { $0.isFinite && MEASURE_RANGE.contains($0) } ?? false }

/// js `cleanName`: plain text, no control characters, single spaces, at most 40 characters.
public func cleanName(_ s: String, _ fallback: String = "Untitled") -> String {
    let plain = String(String.UnicodeScalarView(s.unicodeScalars.map { $0.value < 0x20 || $0.value == 0x7f ? " " : $0 }))
    let words = plain.split(whereSeparator: \.isWhitespace).joined(separator: " ")
    let t = cut(words, NAME_MAX).trimmingCharacters(in: .whitespaces)
    return t.isEmpty ? fallback : t
}
/// The first `n` UTF-16 units (as js `slice`), never half a character.
func cut(_ s: String, _ n: Int) -> String {
    var out = "", used = 0
    for c in s { let k = c.utf16.count; if used + k > n { break }; out.append(c); used += k }
    return out
}

/// js `uniqueName`: "Ana" becomes "Ana (2)" when that name is taken.
public func uniqueName(_ name: String, _ names: [String]) -> String {
    let base = cleanName(name), taken = Set(names.map { $0.lowercased() })
    if !taken.contains(base.lowercased()) { return base }
    var i = 2
    while true {
        let suffix = " (\(i))", cand = cut(base, NAME_MAX - suffix.count).trimmingCharacters(in: .whitespaces) + suffix
        if !taken.contains(cand.lowercased()) { return cand }
        i += 1
    }
}

/// A client's next fitting (YYYY-MM-DD, or "") and notes.
public struct ClientInfo: Codable, Equatable, Sendable {
    public var fitting: String, notes: String
    public init(fitting: String = "", notes: String = "") { self.fitting = fitting; self.notes = notes }
    /// js `cleanClient`.
    public func cleaned() -> ClientInfo { ClientInfo(fitting: dayNumber(fitting) == nil ? "" : fitting, notes: cut(notes, NOTES_MAX)) }
}

/// Days since 1970-01-01 of a YYYY-MM-DD date, or nil when it is not one.
public func dayNumber(_ s: String) -> Int? {
    let parts = s.split(separator: "-", omittingEmptySubsequences: false)
    guard parts.count == 3, parts[0].count == 4, parts[1].count == 2, parts[2].count == 2,
          parts.allSatisfy({ $0.allSatisfy { $0.isASCII && $0.isNumber } }),
          let y = Int(parts[0]), let m = Int(parts[1]), let d = Int(parts[2]), (1...12).contains(m) else { return nil }
    let leap = y % 4 == 0 && (y % 100 != 0 || y % 400 == 0)
    let days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]
    guard (1...days).contains(d) else { return nil }
    let yy = m <= 2 ? y - 1 : y, era = (yy >= 0 ? yy : yy - 399) / 400, yoe = yy - era * 400
    let doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + d - 1, doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
    return era * 146097 + doe - 719468
}
/// js `daysTo`: whole days from `today` to the fitting (negative when past), or nil without a date.
public func daysTo(_ d: String, _ today: String) -> Int? {
    guard let a = dayNumber(d), let b = dayNumber(today) else { return nil }
    return a - b
}
/// js `clientOrder`: the next fitting first, then the others by name. Gives the places of the clients.
public func clientOrder(_ clients: [(name: String, fitting: String)], today: String) -> [Int] {
    func next(_ i: Int) -> Int { daysTo(clients[i].fitting, today).flatMap { $0 >= 0 ? $0 : nil } ?? .max }
    return clients.indices.sorted { a, b in
        let na = next(a), nb = next(b)
        if na != nb { return na < nb }
        let byName = clients[a].name.localizedCaseInsensitiveCompare(clients[b].name)
        return byName == .orderedSame ? a < b : byName == .orderedAscending
    }
}

/// The measurements a style adds, as a share link carries them (js STYLE_KEYS, in its order).
public let STYLE_KEYS = ["godetStart", "floorLength", "ballGore", "serpentinaGore", "riser", "mermaidSpread", "peplumLength", "kneeLevel", "kneeRound",
                         "blazerLength", "sleeveLength", "cuff", "buttonLevel", "lapelWidth"]

/// The curve settings: key, label, range and unit (js CURVE_FIELDS).
public struct CurveField: Sendable {
    public let key: String, label: String, range: ClosedRange<Double>, inches: Bool
}
public let CURVE_FIELDS = [
    CurveField(key: "armBack", label: "Back armhole 45° depth", range: 0.25...3, inches: true),
    CurveField(key: "armFront", label: "Front armhole 45° depth", range: 0.25...3, inches: true),
    CurveField(key: "armTension", label: "Armhole roundness", range: 0.15...0.6, inches: false),
    CurveField(key: "neck", label: "Neckline roundness", range: 0.3...0.9, inches: false),
    CurveField(key: "hip", label: "Hip curve fullness", range: 0.2...0.8, inches: false),
]
extension Curves {
    /// A setting by its key; an unknown key reads as not a number and sets nothing.
    public subscript(key: String) -> Double {
        get {
            switch key {
            case "armBack": return armBack
            case "armFront": return armFront
            case "armTension": return armTension
            case "neck": return neck
            case "hip": return hip
            default: return .nan
            }
        }
        set {
            switch key {
            case "armBack": armBack = newValue
            case "armFront": armFront = newValue
            case "armTension": armTension = newValue
            case "neck": neck = newValue
            case "hip": hip = newValue
            default: break
            }
        }
    }
}

/// What a share link carries.
public struct SharedProfile: Equatable, Sendable {
    public var name: String, measurements: Measurements, den: Int, removeSecondDart: Bool, skirt: Bool, style: String, curves: Curves
    public init(name: String, measurements: Measurements, den: Int = 8, removeSecondDart: Bool = true, skirt: Bool = false, style: String = "", curves: Curves = Curves()) {
        self.name = name; self.measurements = measurements; self.den = den; self.removeSecondDart = removeSecondDart
        self.skirt = skirt; self.style = style; self.curves = curves
    }
}

/// js `cleanStyle`: lower-case letters, digits and dashes, at most 40, or "".
public func cleanStyle(_ s: String) -> String {
    let ok = !s.isEmpty && s.utf8.count <= 40 && s.utf8.allSatisfy { ($0 >= 97 && $0 <= 122) || ($0 >= 48 && $0 <= 57) || $0 == 45 }
    return ok ? s : ""
}

public enum MeasureLink {
    static func number(_ v: Double) -> String { jsString(jsRound(v * 10000) / 10000) }

    /// As URLSearchParams writes a value: letters, digits and *-._ stay, a space is +, every other byte %XX.
    static func escape(_ s: String) -> String {
        var out = ""
        for b in s.utf8 {
            switch b {
            case 48...57, 65...90, 97...122, 42, 45, 46, 95: out.append(Character(UnicodeScalar(b)))
            case 32: out.append("+")
            default: out += "%" + (b < 16 ? "0" : "") + String(b, radix: 16, uppercase: true)
            }
        }
        return out
    }
    static func unescape(_ s: Substring) -> String {
        let spaced = s.replacingOccurrences(of: "+", with: " ")
        return spaced.removingPercentEncoding ?? spaced
    }

    /// js `encodeShare`: the link's query.
    public static func query(_ p: SharedProfile) -> String {
        var q: [(String, String)] = [("share", "1"), ("name", p.name)]
        for f in FIELDS { q.append((f.key, number(p.measurements[f.key]))) }
        q.append(("den", String(p.den)))
        q.append(("dart", p.removeSecondDart ? "1" : "0"))
        if p.skirt { q.append(("g", "skirt")) }
        if !cleanStyle(p.style).isEmpty { q.append(("s", p.style)) }
        for k in STYLE_KEYS { if let v = p.measurements.value(k), validMeasurement(v) { q.append((k, number(v))) } }
        let curves = p.curves.cleaned(), standard = Curves()
        for f in CURVE_FIELDS where curves[f.key] != standard[f.key] { q.append(("c_\(f.key)", number(curves[f.key]))) }
        return q.map { "\($0.0)=\(escape($0.1))" }.joined(separator: "&")
    }
    public static func url(_ p: SharedProfile) -> URL? { URL(string: WEB_APP + "?" + query(p)) }

    /// js `decodeShare`, of a whole link or its query: what it carries, nil when it is not a share link; throws when it is
    /// one but incomplete or damaged.
    public static func read(_ text: String) throws -> SharedProfile? {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        let noHash = trimmed.prefix { $0 != "#" }
        let part = noHash.firstIndex(of: "?").map { noHash[noHash.index(after: $0)...] } ?? noHash
        var q: [String: String] = [:]
        for pair in part.split(separator: "&") {
            let kv = pair.split(separator: "=", maxSplits: 1, omittingEmptySubsequences: false), k = unescape(kv[0])
            if q[k] == nil { q[k] = kv.count > 1 ? unescape(kv[1]) : "" } // the first of a repeated key, as URLSearchParams.get
        }
        guard q["share"] == "1" else { return nil }
        var m = Measurements(), bad: [String] = []
        for f in FIELDS {
            guard let s = q[f.key] else {
                if f.key != "skirtLength" { bad.append(f.label) } // links made before the skirt have none
                continue
            }
            if let v = plain(s), validMeasurement(v) { m[f.key] = v } else { bad.append(f.label) }
        }
        if !bad.isEmpty { throw DraftError("This share link is incomplete or damaged (\(bad.joined(separator: ", "))).") }
        for k in STYLE_KEYS { if let v = q[k].flatMap(plain), validMeasurement(v) { m[k] = v } }
        var curves = Curves()
        for f in CURVE_FIELDS { if let v = q["c_\(f.key)"].flatMap(Double.init) { curves[f.key] = v } }
        return SharedProfile(name: cleanName(q["name"] ?? "", "Shared measurements"), measurements: m, den: q["den"] == "16" ? 16 : 8,
                             removeSecondDart: q["dart"] != "0", skirt: q["g"] == "skirt", style: cleanStyle(q["s"] ?? ""), curves: curves.cleaned())
    }
    /// js /^\d{1,3}(\.\d{1,6})?$/
    static func plain(_ s: String) -> Double? {
        let parts = s.split(separator: ".", omittingEmptySubsequences: false)
        let digits = parts.allSatisfy { !$0.isEmpty && $0.utf8.allSatisfy { $0 >= 48 && $0 <= 57 } }
        guard digits, parts.count <= 2, parts[0].count <= 3, parts.count < 2 || parts[1].count <= 6 else { return nil }
        return Double(s)
    }
}
