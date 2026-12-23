// The JavaScript number rules the web's face code relies on, so FaceKit gives the web's numbers (story 9.7):
// V8's Math.hypot (each value over the largest, squares summed with Kahan's compensation), Uint8ClampedArray stores
// (clamped, ties to even), and Float32Array stores (Float(Double), one rounding). Math.round is BodiceKit's jsRound.
import Foundation
import BodiceKit

@inline(__always) func kahanAdd(_ sum: inout Double, _ comp: inout Double, _ n: Double) {
    let summand = n * n - comp, preliminary = sum + summand
    comp = (preliminary - sum) - summand
    sum = preliminary
}

/// V8's `Math.hypot(a, b)`.
public func jsHypot(_ a: Double, _ b: Double) -> Double {
    let x = abs(a), y = abs(b)
    if x == .infinity || y == .infinity { return .infinity }
    if x.isNaN || y.isNaN { return .nan }
    let m = x > y ? x : y
    if m == 0 { return 0 }
    var sum = 0.0, comp = 0.0
    kahanAdd(&sum, &comp, x / m); kahanAdd(&sum, &comp, y / m)
    return sum.squareRoot() * m
}

/// V8's `Math.hypot(a, b, c)`.
public func jsHypot(_ a: Double, _ b: Double, _ c: Double) -> Double {
    let x = abs(a), y = abs(b), z = abs(c)
    if x == .infinity || y == .infinity || z == .infinity { return .infinity }
    if x.isNaN || y.isNaN || z.isNaN { return .nan }
    var m = 0.0
    if x > m { m = x }
    if y > m { m = y }
    if z > m { m = z }
    if m == 0 { return 0 }
    var sum = 0.0, comp = 0.0
    kahanAdd(&sum, &comp, x / m); kahanAdd(&sum, &comp, y / m); kahanAdd(&sum, &comp, z / m)
    return sum.squareRoot() * m
}

/// A store into a `Uint8ClampedArray`: NaN and below 0 give 0, 255 and above give 255, otherwise ties to even.
public func jsClampU8(_ x: Double) -> UInt8 {
    if !(x > 0) { return 0 }
    if x >= 255 { return 255 }
    return UInt8(x.rounded(.toNearestOrEven))
}

/// `Math.min(hi, Math.max(lo, v))` with JavaScript's NaN (NaN stays NaN).
public func jsClamp(_ v: Double, _ lo: Double, _ hi: Double) -> Double {
    v.isNaN ? .nan : (v < lo ? lo : (v > hi ? hi : v))
}

/// A colour as the web writes it: '#rrggbbff' (lower case).
public func hexRGBA(_ rgb: [UInt8]) -> String {
    "#" + rgb.map { let h = String($0, radix: 16); return h.count < 2 ? "0" + h : h }.joined() + "ff"
}

/// The channels of '#rrggbb' or '#rrggbbaa' (0…255), or nil.
public func parseHex(_ s: String) -> [UInt8]? {
    let h = s.hasPrefix("#") ? String(s.dropFirst()) : s
    guard h.count == 6 || h.count == 8, h.allSatisfy(\.isHexDigit) else { return nil }
    var out: [UInt8] = []
    var i = h.startIndex
    while i < h.endIndex { let j = h.index(i, offsetBy: 2); out.append(UInt8(h[i..<j], radix: 16)!); i = j }
    return out
}

/// A JSON number from JSONSerialization (NSNumber on Darwin; Int or Double on Linux), or nil.
func jsonDouble(_ v: Any?) -> Double? {
    // Linux's JSONSerialization gives long decimals as NSDecimalNumber, whose doubleValue is not the nearest double:
    // read its exact digits instead
    if let n = v as? NSDecimalNumber { return Double(n.stringValue) }
    if let d = v as? Double { return d }
    if let i = v as? Int { return Double(i) }
    if let n = v as? NSNumber { return n.doubleValue }
    return nil
}
func jsonInt(_ v: Any?) -> Int? { jsonDouble(v).map { Int($0) } }
func jsonNumbers(_ v: Any?) -> [String: Double] {
    var out: [String: Double] = [:]
    for (k, x) in (v as? [String: Any]) ?? [:] { if let d = jsonDouble(x) { out[k] = d } }
    return out
}
