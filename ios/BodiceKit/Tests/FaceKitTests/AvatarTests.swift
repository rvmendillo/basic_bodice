// The 3D person's files and body maths equal the web's (js/avatar.js), value for value (story 9.7).
import XCTest
import Foundation
import FaceKit

final class AvatarTests: XCTestCase {
    func testTheAvatarFileReadsAsTheWebReadsIt() throws {
        let g = try Golden.object("avatar"), a = sharedAvatar
        XCTAssertEqual(a.vertices, Int(num(g["vertices"])!))
        XCTAssertEqual(a.renderMap.count, Int(num(g["renderVertices"])!))
        XCTAssertEqual(a.indices.count / 3, Int(num(g["triangles"])!))
        samples(a.female, g["female"], "female"); samples(a.male, g["male"], "male")
        for (i, v) in pairs(g["indices"]) { XCTAssertEqual(Double(a.indices[i]), v, "indices[\(i)]") }
        for (i, v) in pairs(g["renderMap"]) { XCTAssertEqual(Double(a.renderMap[i]), v) }
        for (i, v) in pairs(g["renderTri"]) { XCTAssertEqual(Double(a.renderTri[i]), v) }
        for (i, v) in pairs(g["arm"]) { XCTAssertEqual(Double(a.arm[i]), v) }
        samples(a.renderUV, g["renderUV"], "uv")
        let t = try XCTUnwrap(g["targets"] as? [String: Any])
        XCTAssertEqual(a.targets["female"]!.map(\.name), strs(t["female"]))
        XCTAssertEqual(a.targets["male"]!.map(\.name), strs(t["male"]))
        XCTAssertEqual(a.face.map(\.name), strs(g["face"]))
        let bust = try XCTUnwrap(g["bustPlus"] as? [String: Any]), bp = a.targets["female"]![1]
        for (k, v) in try XCTUnwrap(bust["effect"] as? [String: Any]) { XCTAssertEqual(bp.effect[k], num(v), k) }
        for (i, v) in pairs(bust["ids"]) { XCTAssertEqual(Double(bp.ids[i]), v) }
        samples(bp.deltas, bust["deltas"], "bust+ deltas")
        let f5 = try XCTUnwrap(g["faceTarget5"] as? [String: Any])
        for (i, v) in pairs(f5["ids"]) { XCTAssertEqual(Double(a.face[5].ids[i]), v) }
        samples(a.face[5].deltas, f5["deltas"], "face 5 deltas")
        let bodies = try XCTUnwrap(g["bodies"] as? [String: [String: [String: Any]]])
        for (sex, b) in bodies { for (k, v) in b["measures"]! { XCTAssertEqual(bodyInfo(a, sex).measures[k], num(v), "\(sex) \(k)") } }
    }

    func testTheBodyIsShapedAsOnTheWeb() throws {
        let g = try Golden.object("avatar"), a = sharedAvatar
        func want(_ k: String) -> [String: Double] { (g[k] as! [String: Any]).mapValues { num($0)! } }
        let solve = try XCTUnwrap(g["solve"] as? [String: Any])
        let wF = solveWeights(a, want("want8"), "female"), wM = solveWeights(a, want("want16"), "male")
        for (got, key) in [(wF, "female8"), (wM, "male16")] {
            let exp = (solve[key] as! [[Any]]).map { ($0[0] as! String, num($0[1])!) }
            XCTAssertEqual(got.map(\.key), exp.map(\.0), key)
            for (x, e) in zip(got, exp) { XCTAssertEqual(x.value, e.1, "\(key) \(x.key)") }
        }
        let measures = try XCTUnwrap(g["measures"] as? [String: [String: Any]])
        for (k, v) in measures["female8"]! { XCTAssertEqual(measuresWith(a, wF, "female")[k], num(v), k) }
        for (k, v) in measures["male16"]! { XCTAssertEqual(measuresWith(a, wM, "male")[k], num(v), k) }
        let face = (g["faceWeights"] as! [String: Any]).mapValues { num($0)! }
        let posF = morph(a, wF, sex: "female"), posM = morph(a, wM, sex: "male", face: face)
        samples(posF, g["morphFemale8"], "morph female"); samples(posM, g["morphMale16Face"], "morph male with a face")
        samples(normals(posF, a.indices), g["normalsFemale8"], "normals")
        samples(renderPositions(a, posF), g["renderPositions"], "render positions")
        let parts = try parseParts(try asset("parts.bin")), hair = try parseParts(try asset("hair-bob02.bin"))
        for (list, key) in [(parts, "parts"), (hair, "hair")] {
            let exp = try XCTUnwrap(g[key] as? [String: [String: Any]])
            XCTAssertEqual(Set(list.map(\.name)), Set(exp.keys), key)
            for (name, p) in list {
                let e = exp[name]!
                XCTAssertEqual(p.anchor.count, Int(num(e["count"])!)); XCTAssertEqual(p.tri.count, Int(num(e["tri"])!))
                samples(placePart(p, posF), e["placed"], "\(name) placed"); samples(p.uv, e["uv"], "\(name) uv"); samples(p.offset, e["offset"], "\(name) offset")
            }
        }
        XCTAssertEqual(parts.map(\.name), ["eyes", "eyebrows", "eyelashes"], "the file's order")
        XCTAssertEqual(hair.map(\.name), ["bob02"], "a hair file is named by its header")
    }

    func testABrokenFileIsRefused() {
        XCTAssertThrowsError(try readChunks(Data([1, 0])))
        XCTAssertThrowsError(try readChunks(Data([200, 0, 0, 0, 123])))
        XCTAssertThrowsError(try parseAvatar(Data([2, 0, 0, 0, 123, 125])))
    }
}
