// Helpers for the FaceKit golden tests (story 9.7): the golden files written by scripts/ios-face-golden.mjs, the
// repository's avatar files, and comparisons.
import XCTest
import Foundation
import FaceKit

enum Golden {
    static func load(_ name: String) throws -> Any {
        let url = try XCTUnwrap(Bundle.module.url(forResource: name, withExtension: "json", subdirectory: "Golden"), "Golden/\(name).json")
        return try JSONSerialization.jsonObject(with: Data(contentsOf: url), options: [.fragmentsAllowed])
    }
    static func object(_ name: String) throws -> [String: Any] { try XCTUnwrap(load(name) as? [String: Any]) }
}

/// The repository's assets folder (the tests run from the package, or from a scratch package that links to it).
let assetsDir: URL = {
    var u = URL(fileURLWithPath: #filePath).resolvingSymlinksInPath()
    for _ in 0..<5 { u.deleteLastPathComponent() }
    return u.appendingPathComponent("assets")
}()
func asset(_ name: String) throws -> Data { try Data(contentsOf: assetsDir.appendingPathComponent(name)) }

let sharedAvatar: Avatar = try! parseAvatar(try! asset("avatar.bin"))
let faceIds: [Int] = {
    let j = try! JSONSerialization.jsonObject(with: try! asset("face-landmarks.json")) as! [String: Any]
    return (j["ids"] as! [Any]).map { num($0).map { Int($0) }! }
}()

func num(_ v: Any?) -> Double? {
    if let n = v as? NSDecimalNumber { return Double(n.stringValue) } // Linux: the exact digits, not doubleValue
    if let d = v as? Double { return d }
    if let i = v as? Int { return Double(i) }
    if let n = v as? NSNumber { return n.doubleValue }
    return nil
}
func nums(_ v: Any?) -> [Double] { ((v as? [Any]) ?? []).map { num($0) ?? .nan } }
func ints(_ v: Any?) -> [Int] { nums(v).map { Int($0) } }
func pairs(_ v: Any?) -> [(Int, Double)] { ((v as? [Any]) ?? []).map { let p = $0 as! [Any]; return (Int(num(p[0])!), num(p[1]) ?? .nan) } }
func points(_ v: Any?) -> [P2] { ((v as? [Any]) ?? []).map { let p = nums($0); return P2(p[0], p[1]) } }
func optPoints(_ v: Any?) -> [P2?] {
    ((v as? [Any]) ?? []).map { item -> P2? in
        if item is NSNull { return nil }
        let p = nums(item)
        return P2(p[0], p[1])
    }
}
func strs(_ v: Any?) -> [String] { (v as? [Any] ?? []).map { $0 as! String } }

/// Equal to 1e-9 of the larger of 1 and the expected value.
func close(_ a: Double, _ b: Double, _ tol: Double = 1e-9, _ what: @autoclosure () -> String = "", file: StaticString = #filePath, line: UInt = #line) {
    XCTAssert(abs(a - b) <= tol * max(1, abs(b)) || (a.isNaN && b.isNaN), "\(what()): \(a) vs \(b)", file: file, line: line)
}
func samples(_ got: [Float], _ want: Any?, exact: Bool = true, _ what: String, file: StaticString = #filePath, line: UInt = #line) {
    for (i, v) in pairs(want) {
        if exact { XCTAssertEqual(Double(got[i]), v, "\(what)[\(i)]", file: file, line: line) } else { close(Double(got[i]), v, 1e-9, "\(what)[\(i)]", file: file, line: line) }
    }
}
func checksMatch(_ got: [FaceCheck], _ want: Any?, _ what: String, file: StaticString = #filePath, line: UInt = #line) {
    let w = (want as? [[String: Any]]) ?? []
    XCTAssertEqual(got.map(\.id), w.map { $0["id"] as! String }, what, file: file, line: line)
    for (g, e) in zip(got, w) {
        XCTAssertEqual(g.label, e["label"] as? String, "\(what) \(g.id) label", file: file, line: line)
        XCTAssertEqual(g.ok, e["ok"] as? Bool, "\(what) \(g.id) ok", file: file, line: line)
        XCTAssertEqual(g.detail, e["detail"] as? String, "\(what) \(g.id) detail", file: file, line: line)
    }
}
/// Made-up pixels, as scripts/ios-face-golden.mjs `pattern` makes them.
func pattern(_ w: Int, _ h: Int, _ kind: String) -> [UInt8] {
    var d = [UInt8](repeating: 0, count: w * h * 4)
    for y in 0..<h {
        for x in 0..<w {
            let v: [Int] = kind == "photo" ? [(x * 7 + y * 3) % 256, (x * 2 + y * 5) % 256, (x * y) % 256]
                : kind == "skin" ? [180 + x % 7, 140 + y % 5, 120] : [x * 8, y * 8, (x * y) % 255]
            let o = (y * w + x) * 4
            for c in 0..<3 { d[o + c] = UInt8(max(0, min(255, v[c]))) }
            d[o + 3] = 255
        }
    }
    return d
}
