// Golden tests: the Swift engine must equal the web engine (js/calc.js, js/skirt.js, js/draw.js, js/dxf.js)
// to 1e-9" for every size and pattern. The golden files are written by scripts/ios-golden.mjs.
import XCTest
@testable import BodiceKit

let TOL = 1e-9

func golden(_ name: String) throws -> Any {
    let url = try XCTUnwrap(Bundle.module.url(forResource: name, withExtension: "json", subdirectory: "Golden"))
    return try JSONSerialization.jsonObject(with: Data(contentsOf: url), options: [.fragmentsAllowed])
}

func num(_ v: Any?) -> Double? { (v as? NSNumber)?.doubleValue }

func measurements(_ j: Any?) -> Measurements {
    var m = Measurements()
    for (k, v) in (j as? [String: Any]) ?? [:] { if let d = num(v) { m[k] = d } }
    return m
}

func options(_ j: Any?) -> DraftOptions {
    let o = (j as? [String: Any]) ?? [:]
    return DraftOptions(den: (o["den"] as? NSNumber)?.intValue ?? 8, pattern: (o["pattern"] as? NSNumber)?.intValue ?? 1, seam: num(o["seam"]) ?? 0)
}

/// Compares numbers to TOL and every other JSON value exactly; reports the path of each difference.
struct Matcher {
    var failures: [String] = []
    mutating func eq(_ a: Double?, _ b: Any?, _ path: String) {
        let bv = b is NSNull ? nil : num(b)
        switch (a, bv) {
        case (nil, nil): return
        case let (x?, y?) where abs(x - y) <= TOL: return
        default: failures.append("\(path): swift \(String(describing: a)) != js \(String(describing: b))")
        }
    }
    mutating func eq(_ a: String?, _ b: Any?, _ path: String) {
        let bv = b is NSNull ? nil : b as? String
        if a != bv { failures.append("\(path): swift \(String(describing: a)) != js \(String(describing: bv))") }
    }
    mutating func pt(_ a: Pt?, _ b: Any?, _ path: String) {
        guard let arr = b as? [Any] else {
            if a != nil { failures.append("\(path): swift has a point, js null") }
            return
        }
        guard let a else { failures.append("\(path): swift nil, js \(arr)"); return }
        eq(a.x, arr[0], path + ".x"); eq(a.y, arr[1], path + ".y")
    }
    mutating func pts(_ a: [String: Pt], _ b: Any?, _ path: String) {
        let o = (b as? [String: Any]) ?? [:]
        for (k, v) in o { pt(a[k], v, "\(path).\(k)") }
        for k in a.keys where o[k] == nil { failures.append("\(path).\(k): only in swift") }
    }
    mutating func dart(_ a: Dart?, _ b: Any?, _ path: String) {
        guard let o = b as? [String: Any] else {
            if a != nil { failures.append("\(path): swift has a dart, js null") }
            return
        }
        guard let a else { failures.append("\(path): swift nil dart"); return }
        pt(a.l, o["l"], path + ".l"); pt(a.r, o["r"], path + ".r"); pt(a.apex, o["apex"], path + ".apex")
        eq(a.x, o["x"], path + ".x"); pt(a.base, o["base"], path + ".base")
        if let lo = o["lower"] as? [String: Any] {
            guard let l = a.lower else { failures.append("\(path).lower: swift nil"); return }
            pt(l.l, lo["l"], path + ".lower.l"); pt(l.r, lo["r"], path + ".lower.r"); pt(l.tip, lo["tip"], path + ".lower.tip")
            eq(l.intake, lo["intake"], path + ".lower.intake"); eq(l.len, lo["len"], path + ".lower.len")
        } else if a.lower != nil { failures.append("\(path).lower: only in swift") }
    }
    mutating func usl(_ a: USL?, _ b: Any?, _ path: String) {
        guard let a, let o = b as? [String: Any], let arm = o["arm"] as? [String: Any] else { failures.append("\(path): missing"); return }
        pt(a.top, o["top"], path + ".top"); pt(a.guide, o["guide"], path + ".guide")
        pt(a.arm.corner, arm["corner"], path + ".arm.corner"); pt(a.arm.mark, arm["mark"], path + ".arm.mark")
        eq(a.arm.used, arm["used"], path + ".arm.used")
    }
    mutating func table(_ a: [String: [String: Double]], _ b: Any?, _ path: String) {
        let o = (b as? [String: Any]) ?? [:]
        for (row, cols) in o {
            let c = (cols as? [String: Any]) ?? [:]
            for (col, v) in c { eq(a[row]?[col], v, "\(path).\(row).\(col)") }
        }
    }
    mutating func steps(_ a: [Step], _ b: Any?, _ path: String) {
        let arr = (b as? [[String: Any]]) ?? []
        if a.count != arr.count { failures.append("\(path): \(a.count) steps, js \(arr.count)"); return }
        for (i, (s, o)) in zip(a, arr).enumerated() {
            let p = "\(path)[\(i) \(s.n)]"
            eq(s.n, o["n"], p + ".n"); eq(s.title, o["title"], p + ".title"); eq(s.text, o["text"], p + ".text")
            let lines = (o["lines"] as? [[String: Any]]) ?? []
            if s.lines.count != lines.count { failures.append("\(p): \(s.lines.count) lines, js \(lines.count)"); continue }
            for (j, (l, lo)) in zip(s.lines, lines).enumerated() {
                let q = "\(p).lines[\(j)]"
                eq(l.label, lo["label"], q + ".label"); eq(l.formula, lo["formula"], q + ".formula")
                eq(l.value, lo["value"], q + ".value"); eq(l.display, lo["display"], q + ".display"); eq(l.extra, lo["extra"], q + ".extra")
            }
        }
    }
    mutating func outlines(_ c: Block, _ b: Any?, _ path: String) {
        let arr = (b as? [[String: Any]]) ?? []
        let mine = pieceOutlines(c)
        if mine.count != arr.count { failures.append("\(path): \(mine.count) outlines, js \(arr.count)"); return }
        for (i, (o, j)) in zip(mine, arr).enumerated() {
            let p = "\(path)[\(i)]"
            let jp = (j["pts"] as? [Any]) ?? []
            if o.pts.count != jp.count { failures.append("\(p).pts: \(o.pts.count) points, js \(jp.count)") } else {
                for (k, (q, r)) in zip(o.pts, jp).enumerated() { pt(q, r, "\(p).pts[\(k)]") }
            }
            let sa = (j["sa"] as? [Any]) ?? []
            if o.sa.count != sa.count { failures.append("\(p).sa: count \(o.sa.count), js \(sa.count)") } else {
                for (k, (q, r)) in zip(o.sa, sa).enumerated() { eq(q, r, "\(p).sa[\(k)]") }
            }
            if let jc = j["cut"] as? [Any] {
                let cut = offsetOutline(o)
                if cut.count != jc.count { failures.append("\(p).cut: \(cut.count) points, js \(jc.count)") } else {
                    for (k, (q, r)) in zip(cut, jc).enumerated() { pt(q, r, "\(p).cut[\(k)]") }
                }
            }
        }
    }
    func report(_ what: String, file: StaticString = #filePath, line: UInt = #line) {
        XCTAssert(failures.isEmpty, "\(what): \(failures.count) differences\n" + failures.prefix(40).joined(separator: "\n"), file: file, line: line)
    }
}

final class GoldenTests: XCTestCase {
    func testBodiceMatchesWebEngine() throws {
        let cases = try XCTUnwrap(golden("bodice") as? [[String: Any]])
        XCTAssertEqual(cases.count, 10)
        for g in cases {
            let tag = "bodice size \(g["size"]!) \(g["opt"]!)"
            let c = try Bodice.compute(measurements(g["input"]), options(g["opt"]))
            var m = Matcher()
            m.pts(c.pts, g["pts"], "pts")
            let darts = (g["darts"] as? [String: Any]) ?? [:]
            for k in ["back", "front1", "front2"] { m.dart(c.darts[k], darts[k], "darts.\(k)") }
            let st = (g["stages"] as? [String: Any]) ?? [:]
            for k in ["backDart3", "front1_4a", "front2_4b", "front1_17", "front2_17", "front1_R"] { m.dart(c.stageDarts[k], st[k], "stages.\(k)") }
            m.pt(c.stagePts["FSS0"], st["FSS0"], "stages.FSS0")
            for k in ["frontUSL0", "frontUSL"] { m.usl(c.stageUSL[k], st[k], "stages.\(k)") }
            m.table(c.table, g["table"], "table")
            m.steps(c.steps, g["steps"], "steps")
            let sum = (g["summary"] as? [String: Any]) ?? [:]
            for (k, v) in sum where k != "dartRowLabel" { m.eq(c.summary[k], v, "summary.\(k)") }
            m.eq(c.dartRowLabel, sum["dartRowLabel"], "summary.dartRowLabel")
            m.eq(c.width, g["width"], "width"); m.eq(c.top, g["top"], "top"); m.eq(c.bottom, g["bottom"], "bottom")
            m.outlines(c, g["outlines"], "outlines")
            m.eq(DXF.toDXF(c, size: g["size"] as! String), g["dxf"], "dxf")
            m.report(tag)
        }
    }

    func testSkirtMatchesWebEngine() throws {
        let cases = try XCTUnwrap(golden("skirt") as? [[String: Any]])
        XCTAssertEqual(cases.count, 10)
        for g in cases {
            let tag = "skirt size \(g["size"]!) \(g["opt"]!)"
            let c = try Skirt.computeSkirt(measurements(g["input"]), options(g["opt"]))
            var m = Matcher()
            m.pts(c.pts, g["pts"], "pts")
            let darts = (g["darts"] as? [String: Any]) ?? [:]
            for k in ["back", "back0", "front1", "front2", "front1_0", "front2_0"] { m.dart(c.darts[k], darts[k], "darts.\(k)") }
            if let b = g["band"] as? [String: Any] {
                m.eq(c.band?.len, b["len"], "band.len"); m.eq(c.band?.w, b["w"], "band.w"); m.eq(c.band?.top, b["top"], "band.top")
                let n = (b["notches"] as? [Any]) ?? []
                if (c.band?.notches.count ?? -1) != n.count { m.failures.append("band.notches count") } else {
                    for (i, (q, r)) in zip(c.band!.notches, n).enumerated() { m.eq(q, r, "band.notches[\(i)]") }
                }
            }
            m.table(c.table, g["table"], "table")
            m.steps(c.steps, g["steps"], "steps")
            for (k, v) in (g["summary"] as? [String: Any]) ?? [:] where v is NSNumber { m.eq(c.summary[k], v, "summary.\(k)") }
            m.eq(c.width, g["width"], "width"); m.eq(c.top, g["top"], "top"); m.eq(c.bottom, g["bottom"], "bottom")
            m.outlines(c, g["outlines"], "outlines")
            m.eq(DXF.toDXF(c, size: g["size"] as! String, style: "Basic Skirt Block"), g["dxf"], "dxf")
            m.report(tag)
        }
    }

    func testBadMeasurementsGiveTheWebMessage() throws {
        let cases = try XCTUnwrap(golden("errors") as? [[String: Any]])
        for g in cases {
            let m = measurements(g["input"])
            var got: String? = nil
            do {
                if g["garment"] as? String == "skirt" { _ = try Skirt.computeSkirt(m) } else { _ = try Bodice.compute(m) }
            } catch let e as DraftError { got = e.message }
            XCTAssertEqual(got, g["error"] as? String, "\(g["garment"]!) \(g["input"]!)")
        }
    }
}

final class FractionTests: XCTestCase {
    func testParseInchesMatchesWeb() throws {
        let f = try XCTUnwrap(golden("fractions") as? [String: Any])
        for c in (f["parse"] as? [[String: Any]]) ?? [] {
            let input = c["input"] as! String
            let want = num(c["value"])
            let got = parseInches(input)
            if let want, let got { XCTAssertEqual(got, want, accuracy: TOL, input) } else { XCTAssertEqual(got, want, "parse \"\(input)\"") }
        }
    }

    func testFmtAndRoundMatchWeb() throws {
        let f = try XCTUnwrap(golden("fractions") as? [String: Any])
        for c in (f["fmt"] as? [[String: Any]]) ?? [] {
            let v = try XCTUnwrap(num(c["value"]))
            XCTAssertEqual(fmt(v, 8), c["den8"] as? String, "fmt \(v) /8")
            XCTAssertEqual(fmt(v, 16), c["den16"] as? String, "fmt \(v) /16")
            XCTAssertEqual(roundTo(v, 8), try XCTUnwrap(num(c["round8"])), accuracy: TOL)
            XCTAssertEqual(roundTo(v, 16), try XCTUnwrap(num(c["round16"])), accuracy: TOL)
        }
    }

    func testJSNumberHelpers() {
        XCTAssertEqual(jsRound(2.5), 3); XCTAssertEqual(jsRound(-2.5), -2); XCTAssertEqual(jsRound(-0.4), 0)
        XCTAssertEqual(jsToFixed(1.005, 2), "1.00"); XCTAssertEqual(jsToFixed(0.125, 2), "0.13"); XCTAssertEqual(jsToFixed(-1.5, 0), "-2")
        XCTAssertEqual(jsString(35.5), "35.5"); XCTAssertEqual(jsString(7), "7"); XCTAssertEqual(jsString(-0.0), "0")
    }
}
