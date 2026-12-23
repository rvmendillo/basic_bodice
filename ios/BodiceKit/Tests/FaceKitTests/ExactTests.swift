// 1:1: the head warped so every face point lands on the photo's, packed for storage, and checked: the web's numbers
// (js/facefit.js exactFace, packExact, faceChecks) on a face made from the avatar (story 9.7).
import XCTest
import Foundation
import FaceKit

final class ExactTests: XCTestCase {
    let ids468 = Array(faceIds.prefix(468))

    func pos(_ g: [String: Any]) -> [Float] {
        let w = (g["weights"] as! [String: Any]).mapValues { num($0)! }
        return morph(sharedAvatar, [], face: w)
    }
    func same(_ e: ExactFace, _ want: Any?, _ what: String, file: StaticString = #filePath, line: UInt = #line) {
        let w = want as! [String: Any]
        XCTAssertEqual(e.ids.map { Int($0) }, ints(w["ids"]), "\(what) ids", file: file, line: line)
        for (name, got) in [("dx", e.dx), ("dz", e.dz), ("dy", e.dy ?? [])] {
            let exp = nums(w[name])
            XCTAssertEqual(got.count, exp.count, "\(what) \(name)", file: file, line: line)
            var worst = 0.0
            for (a, b) in zip(got, exp) { worst = max(worst, abs(Double(a) - b)) }
            XCTAssertLessThan(worst, 1e-9, "\(what) \(name): worst \(worst) m", file: file, line: line)
        }
    }

    func testTheWarpIsTheWebs() throws {
        let g = try Golden.object("exact"), p = pos(g)
        samples(p, g["pos"], "fitted body")
        let targets = optPoints(g["targets"])
        let plain = try XCTUnwrap(g["plain"] as? [String: Any])
        let e = exactFace(p, sharedAvatar.indices, ids468, targets)
        same(e, plain["result"], "plain")
        checksMatch(faceChecks(p, applyExact(p, e), sharedAvatar.indices, ids468, targets), plain["checks"], "plain checks")
        XCTAssertEqual(Data(packExact(e)).base64EncodedString(), plain["pack"] as? String, "packed as the web packs it")
        let d = try XCTUnwrap(g["depth"] as? [String: Any]), depth: [Double?] = (d["depth"] as! [Any]).map { $0 is NSNull ? nil : num($0) }
        let ed = exactFace(p, sharedAvatar.indices, ids468, targets, depth: depth)
        same(ed, d["result"], "depth")
        checksMatch(faceChecks(p, applyExact(p, ed), sharedAvatar.indices, ids468, targets, depth), d["checks"], "depth checks")
        XCTAssertEqual(Data(packExact(ed)).base64EncodedString(), d["pack"] as? String, "packed with its depth")
    }

    func testSharedPointsMissingTargetsAndTheFailingChecks() throws {
        let g = try Golden.object("exact"), p = pos(g)
        let s = try XCTUnwrap(g["shared"] as? [String: Any]), two = ints(s["ids"]), tg = optPoints(s["targets"])
        same(exactFace(p, sharedAvatar.indices, two, tg), s["result"], "shared")
        same(exactFace(p, sharedAvatar.indices, two, [tg[0], nil, tg[2]]), s["skip"], "skip")
        XCTAssertEqual(exactFace(p, sharedAvatar.indices, two, [nil, nil, nil]).ids.count, Int(num(s["none"])!))
        let f = try XCTUnwrap(g["folded"] as? [String: Any]), fold = optPoints(f["targets"])
        checksMatch(faceChecks(p, applyExact(p, exactFace(p, sharedAvatar.indices, ids468, fold)), sharedAvatar.indices, ids468, fold), f["checks"], "folded")
        let n = try XCTUnwrap(g["neck"] as? [String: Any]), low = Int(num(n["low"])!)
        var neck = p
        neck[low * 3] = Float(Double(neck[low * 3]) + 0.01)
        checksMatch(faceChecks(p, neck, sharedAvatar.indices, ids468, frontOf(p, ids468)), n["checks"], "neck")
        let c = try XCTUnwrap(g["crossed"] as? [String: Any]), crossed = points(c["targets"])
        var moved = p
        for i in [10, 152] { moved[ids468[i] * 3] = Float(crossed[i].x); moved[ids468[i] * 3 + 2] = Float(-crossed[i].y) }
        checksMatch(faceChecks(p, moved, sharedAvatar.indices, ids468, crossed), c["checks"], "crossed")
    }

    func testPackedShapesAsTheWeb() throws {
        let packs = try XCTUnwrap((try Golden.object("exact"))["packs"] as? [String: Any])
        let small = ExactFace(ids: [3, 70000, 9], dx: [0.0123456, -0.004, 1], dz: [-0.00001, 0, -1], dy: nil)
        var deep = small
        deep.dy = [0.002, 0, -0.003]
        XCTAssertEqual(Data(packExact(small)).base64EncodedString(), packs["small"] as? String)
        XCTAssertEqual(Data(packExact(deep)).base64EncodedString(), packs["deep"] as? String)
        same(try XCTUnwrap(unpackExact(packExact(small))), packs["unpackSmall"], "unpack")
        same(try XCTUnwrap(unpackExact(packExact(deep))), packs["unpackDeep"], "unpack deep")
        let inner = packExact(small)
        XCTAssertNil(unpackExact(Array(inner.dropLast())), "truncated")
        XCTAssertNil(unpackExact([0, 0]), "too short for a count")
        XCTAssertNil(unpackExact(Array(packExact(deep).dropLast(2))), "truncated depth")
        XCTAssertEqual(unpackExact([0, 0, 0, 0])?.ids.count, 0, "an empty shape")
        XCTAssertEqual(applyExact([0, 0, 0, 0, 0, 0], ExactFace(ids: [1], dx: [1], dz: [2], dy: nil)), [0, 0, 0, 1, 0, 2], "an older shape (no dy)")
    }
}
