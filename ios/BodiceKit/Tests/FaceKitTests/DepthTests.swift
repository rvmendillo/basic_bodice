// The free server's depth code (js/facecloud.js headDepth and profileTargets) equals the web's, on the e2e's made-up
// FLAME-sized head (story 9.8: the TrueDepth scan reads a measured face the same way).
import XCTest
import Foundation
import FaceKit

final class DepthTests: XCTestCase {
    func floats(_ b64: Any?) -> [Float] {
        let d = Data(base64Encoded: b64 as! String)!
        return d.withUnsafeBytes { Array($0.bindMemory(to: Float.self)) }
    }
    func u32(_ b64: Any?) -> [UInt32] {
        let d = Data(base64Encoded: b64 as! String)!
        return d.withUnsafeBytes { Array($0.bindMemory(to: UInt32.self)) }
    }
    func optionals(_ v: Any?) -> [Double?] { ((v as? [Any]) ?? []).map { $0 is NSNull ? nil : num($0) } }

    func testTheHeadsDepthAtEachPointIsTheWebs() throws {
        let g = try Golden.object("depth"), P = floats(g["positions"]), I = u32(g["indices"]), eyesOnly = u32(g["eyesOnly"])
        XCTAssertEqual(P.count, FLAME_VERTICES * 3)
        for c in (g["cases"] as! [[String: Any]]) {
            let name = c["name"] as! String, r = c["result"] as! [String: Any]
            let d = try headDepth(positions: P, indices: (c["eyesOnly"] as? Bool) == true ? eyesOnly : I, pts: points(c["pts"]), eyes: points(c["eyes"]))
            let want = optionals(r["depth"])
            XCTAssertEqual(d.depth.count, want.count, name)
            for (i, (a, b)) in zip(d.depth, want).enumerated() {
                if let a, let b { close(a, b, 1e-9, "\(name) point \(i)") } else { XCTAssertEqual(a == nil, b == nil, "\(name) point \(i): \(String(describing: a)) against \(String(describing: b))") }
            }
            close(d.coverage, num(r["coverage"])!, 1e-12, "\(name) coverage")
            close(d.scale, num(r["scale"])!, 1e-12, "\(name) scale")
            if let off = num(r["noseOff"]) { close(d.noseOff, off, 1e-9, "\(name) noseOff") } else { XCTAssertEqual(d.noseOff, .infinity, name) }
        }
        XCTAssertThrowsError(try headDepth(positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2], pts: [P2(0, 0)], eyes: [P2(0, 0), P2(1, 0)])) { e in
            XCTAssertEqual(e as? FaceDepthError, .notAFace)
        }
    }

    func testTheProfileIsTheWebs() throws {
        for c in (try Golden.object("depth"))["profiles"] as! [[String: Any]] {
            let got = profileTargets(optionals(c["depth"]), points(c["pts"]), (c["matrix"] as? [Any]).map(nums), num(c["k"])!, nums(c["fittedY"]))
            for (a, b) in zip(got, optionals(c["out"])) {
                if let a, let b { close(a, b, 1e-12) } else { XCTAssertEqual(a == nil, b == nil) }
            }
        }
        XCTAssertEqual(profileTargets([nil, nil], [P2(0, 0), P2(1, 1)], nil, 0.001, [0, 0]).compactMap { $0 }.count, 0, "nothing known: nothing")
    }
}
