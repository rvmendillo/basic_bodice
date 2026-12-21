// Fractions as the class notes write them, and the JavaScript number rules the web engine uses.
// Ported from js/calc.js (`roundTo`, `fmt`, `parseInches`).
import Foundation

/// JavaScript `Math.round`: nearest integer, ties toward +infinity.
@inlinable public func jsRound(_ x: Double) -> Double {
    if !x.isFinite { return x }
    let r = x.rounded(.down)
    return x - r >= 0.5 ? r + 1 : r
}

/// JavaScript `Number.prototype.toFixed(digits)`: ties away from zero on the exact binary value.
public func jsToFixed(_ x: Double, _ digits: Int) -> String {
    let a = abs(x)
    var s = String(format: "%.\(digits)f", a)
    // printf rounds exact ties to even; JS picks the larger. Detect an exact tie from the full expansion.
    let full = String(format: "%.1100f", a)
    if let dot = full.firstIndex(of: ".") {
        let tail = full[full.index(dot, offsetBy: digits + 1)...]
        if tail.first == "5" && tail.dropFirst().allSatisfy({ $0 == "0" }) {
            s = String(format: "%.\(digits)f", a.nextUp)
        }
    }
    return (x < 0 ? "-" : "") + s
}

/// JavaScript `String(number)` for the values the engine prints (shortest round-trip digits, no ".0", "0" for -0).
public func jsString(_ v: Double) -> String {
    if v == 0 { return "0" }
    if v == v.rounded(), abs(v) < 1e21 { return String(Int64(v)) }
    var s = "\(v)"
    if s.hasSuffix(".0") { s.removeLast(2) }
    return s
}

/// Round to the nearest 1/den (den = 8 or 16).
public func roundTo(_ v: Double, _ den: Int = 8) -> Double {
    jsRound(v * Double(den)) / Double(den)
}

/// Format inches as the notes do: "35 4/8", "7", "2 5/8". Eighths are kept un-reduced; sixteenths reduce
/// only to eighths when they are even (6/16 -> 3/8).
public func fmt(_ v: Double, _ den: Int = 8) -> String {
    let n = Int(jsRound(abs(v) * Double(den)))
    let neg = v < 0 && n > 0
    let whole = n / den
    var num = n % den
    var d = den
    if den == 16 && num % 2 == 0 { num /= 2; d = 8 }
    let s = num == 0 ? "\(whole)" : whole == 0 ? "\(num)/\(d)" : "\(whole) \(num)/\(d)"
    return (neg ? "-" : "") + s
}

// MARK: - parsing

private func regex(_ p: String, _ opts: NSRegularExpression.Options = []) -> NSRegularExpression {
    // Patterns are constants: a bad one is a programming error caught by the tests.
    try! NSRegularExpression(pattern: p, options: opts)
}

private func replace(_ s: String, _ re: NSRegularExpression, _ template: String, all: Bool = true) -> String {
    let ns = s as NSString
    if all { return re.stringByReplacingMatches(in: s, range: NSRange(location: 0, length: ns.length), withTemplate: template) }
    guard let m = re.firstMatch(in: s, range: NSRange(location: 0, length: ns.length)) else { return s }
    return ns.replacingCharacters(in: m.range, with: re.replacementString(for: m, in: s, offset: 0, template: template))
}

private func groups(_ s: String, _ re: NSRegularExpression) -> [String]? {
    let ns = s as NSString
    guard let m = re.firstMatch(in: s, range: NSRange(location: 0, length: ns.length)) else { return nil }
    return (0..<m.numberOfRanges).map { m.range(at: $0).location == NSNotFound ? "" : ns.substring(with: m.range(at: $0)) }
}

private let reDecComma = regex("([0-9]),([0-9])")
private let reMetric = regex("^([0-9]+(?:\\.[0-9]+)?)\\s*(cm|mm)$")
private let reInchMark = regex("\\s*(inches|inch|in)\\.?$", [.caseInsensitive])
private let reQuotes = regex("[\"″]")
private let reDash = regex("([0-9])\\s*-\\s*([0-9]+/)")
private let reDecimal = regex("^([0-9]+(?:\\.[0-9]+)?)$")
private let reFraction = regex("^([0-9]+)\\s*/\\s*([0-9]+)$")
private let reMixed = regex("^([0-9]+)\\s+([0-9]+)\\s*/\\s*([0-9]+)$")

/// Parse "35 4/8", "35-4/8", "4/8", "35.5", "35,5", "35½", optionally with an inch mark, or "90 cm" / "900 mm",
/// into inches. `nil` if invalid (JS: NaN).
public func parseInches(_ str: String) -> Double? {
    let lower = replace(str.trimmingCharacters(in: .whitespacesAndNewlines).lowercased(), reDecComma, "$1.$2")
    if let m = groups(lower, reMetric), let v = Double(m[1]) { return v / (m[2] == "cm" ? 2.54 : 25.4) }
    var s = replace(str.trimmingCharacters(in: .whitespacesAndNewlines), reInchMark, "")
    s = replace(s, reQuotes, "")
        .replacingOccurrences(of: "½", with: " 1/2")
        .replacingOccurrences(of: "¼", with: " 1/4")
        .replacingOccurrences(of: "¾", with: " 3/4")
    s = replace(s, reDecComma, "$1.$2")
    s = replace(s, reDash, "$1 $2", all: false).trimmingCharacters(in: .whitespacesAndNewlines)
    if s.isEmpty { return nil }
    if let m = groups(s, reDecimal) { return Double(m[1]) }
    if let m = groups(s, reFraction), let a = Double(m[1]), let b = Double(m[2]) { return b != 0 ? a / b : nil }
    if let m = groups(s, reMixed), let w = Double(m[1]), let a = Double(m[2]), let b = Double(m[3]) { return b != 0 ? w + a / b : nil }
    return nil
}
