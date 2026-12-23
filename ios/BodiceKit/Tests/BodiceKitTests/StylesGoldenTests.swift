// The styles in Swift against the web engine (story 9.6): every style ported so far, at sizes 8 and 16, without and
// with seam allowance, must equal js/styles/draft.js to 1e-9" (Golden/styles.json, written by scripts/ios-golden.mjs).
import XCTest
@testable import BodiceKit

final class StylesGoldenTests: XCTestCase {
    func testEveryStyleEqualsTheWeb() throws {
        let cases = try XCTUnwrap(golden("styles") as? [[String: Any]])
        XCTAssertFalse(cases.isEmpty)
        var mt = Matcher()
        for c in cases {
            let id = try XCTUnwrap(c["id"] as? String)
            let m = measurements(c["input"]), o = options(c["opt"])
            let path = "\(id) size \(c["size"] ?? "?") seam \(o.seam)"
            if let err = c["error"] as? String {
                do { _ = try Styles.draft(id, m, o); mt.failures.append("\(path): js refuses (\(err)), swift drafts") } catch {
                    mt.eq((error as? DraftError)?.message, err, path + ".error")
                }
                continue
            }
            let r: StyledDraft
            do { r = try Styles.draft(id, m, o) } catch { mt.failures.append("\(path): swift refuses: \(error)"); continue }
            let pieces = (c["pieces"] as? [[String: Any]]) ?? []
            if r.pieces.count != pieces.count { mt.failures.append("\(path): \(r.pieces.count) pieces, js \(pieces.count)"); continue }
            for (i, (pc, g)) in zip(r.pieces, pieces).enumerated() {
                let p = "\(path) piece \(i) \(pc.name)"
                mt.eq(pc.name, g["name"], p + ".name"); mt.eq(pc.cut, g["cut"], p + ".cut"); mt.eq(pc.color, g["color"], p + ".color")
                list(&mt, pc.pts, g["pts"], p + ".pts")
                let kinds = (g["kinds"] as? [String]) ?? []
                if pc.kinds != kinds { mt.failures.append("\(p).kinds: swift \(pc.kinds) != js \(kinds)") }
                let darts = (g["darts"] as? [[String: Any]]) ?? []
                if pc.darts.count != darts.count { mt.failures.append("\(p).darts: \(pc.darts.count) != js \(darts.count)") }
                for (k, (d, gd)) in zip(pc.darts, darts).enumerated() {
                    mt.pt(d.l, gd["l"], "\(p).darts[\(k)].l"); mt.pt(d.apex, gd["apex"], "\(p).darts[\(k)].apex"); mt.pt(d.r, gd["r"], "\(p).darts[\(k)].r")
                }
                list(&mt, pc.notches, g["notches"], p + ".notches")
                let lines = (g["lines"] as? [Any]) ?? []
                if pc.lines.count != lines.count { mt.failures.append("\(p).lines: \(pc.lines.count) != js \(lines.count)") }
                for (k, (l, gl)) in zip(pc.lines, lines).enumerated() { list(&mt, l, gl, "\(p).lines[\(k)]") }
                let sa = (g["sa"] as? [Any]) ?? []
                if pc.sa.count != sa.count { mt.failures.append("\(p).sa: \(pc.sa.count) != js \(sa.count)") }
                for (k, (v, gv)) in zip(pc.sa, sa).enumerated() { mt.eq(v, gv, "\(p).sa[\(k)]") }
                mt.eq(pc.area, g["area"], p + ".area")
            }
            let steps = (c["steps"] as? [[String: Any]]) ?? []
            if r.block.steps.count != steps.count { mt.failures.append("\(path): \(r.block.steps.count) steps, js \(steps.count)") }
            for (k, (s, gs)) in zip(r.block.steps, steps).enumerated() {
                mt.eq(s.n, gs["n"], "\(path).steps[\(k)].n"); mt.eq(s.title, gs["title"], "\(path).steps[\(k)].title"); mt.eq(s.text, gs["text"], "\(path).steps[\(k)].text")
            }
            for (k, v) in (c["allowances"] as? [String: Any]) ?? [:] { mt.eq(r.allowances[k], v, "\(path).allowances.\(k)") }
            if r.allowances.count != ((c["allowances"] as? [String: Any]) ?? [:]).count { mt.failures.append("\(path).allowances: different kinds") }
            mt.eq(r.block.width, c["width"], path + ".width"); mt.eq(r.block.bottom, c["bottom"], path + ".bottom")
            mt.eq(r.firstStyleStep, c["firstStyleStep"], path + ".firstStyleStep")
            if let outs = c["outlines"] as? [[String: Any]] { // the pieces as drawn and exported (js draw.js styleOutlines)
                let mine = styleOutlines(r)
                if mine.count != outs.count { mt.failures.append("\(path).outlines: \(mine.count) != js \(outs.count)"); continue }
                for (k, (o, g)) in zip(mine, outs).enumerated() {
                    list(&mt, o.pts, g["pts"], "\(path).outlines[\(k)].pts")
                    let sa = (g["sa"] as? [Any]) ?? []
                    if o.sa.count != sa.count { mt.failures.append("\(path).outlines[\(k)].sa: \(o.sa.count) != js \(sa.count)") }
                    for (j, (v, gv)) in zip(o.sa, sa).enumerated() { mt.eq(v, gv, "\(path).outlines[\(k)].sa[\(j)]") }
                    if let cut = g["cut"] as? [Any] { list(&mt, offsetOutline(o), cut, "\(path).outlines[\(k)].cut") }
                }
            }
            if let dxf = c["dxf"] as? String { mt.eq(DXF.toDXF(r, size: "8", style: (c["styleName"] as? String) ?? ""), dxf, path + ".dxf") }
        }
        XCTAssert(mt.failures.isEmpty, "\(mt.failures.count) differences:\n" + mt.failures.prefix(40).joined(separator: "\n"))
    }

    /// A list of points against the golden's [[x, y], …].
    private func list(_ mt: inout Matcher, _ a: [Pt], _ b: Any?, _ path: String) {
        let arr = (b as? [Any]) ?? []
        if a.count != arr.count { mt.failures.append("\(path): \(a.count) points, js \(arr.count)"); return }
        for (i, (q, g)) in zip(a, arr).enumerated() { mt.pt(q, g, "\(path)[\(i)]") }
    }

    func testAStylesOwnMeasurementIsKeptAndOptional() throws {
        var m = Measurements()
        XCTAssertNil(m.value("godetStart"))
        m["godetStart"] = 10
        XCTAssertEqual(m.value("godetStart"), 10)
        XCTAssertEqual(m["godetStart"], 10)
        let older = try JSONDecoder().decode(Measurements.self, from: JSONEncoder().encode(Measurements()))
        XCTAssertNil(older.extra, "a profile saved before the styles opens")
        XCTAssertEqual(try JSONDecoder().decode(Measurements.self, from: JSONEncoder().encode(m)).value("godetStart"), 10)
    }
}
