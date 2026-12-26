// The look kept with the profile (js/look.js cleanLook), the colours sampled from a photo and the hairstyle from a hair
// mask (js/facefit.js) equal the web's (story 9.7).
import XCTest
import Foundation
import FaceKit

final class LookHairTests: XCTestCase {
    func testAnyStoredLookBecomesTheWebsValidOne() throws {
        for case let c as [String: Any] in try Golden.load("look") as! [Any] {
            let raw = try JSONDecoder().decode(JSONValue.self, from: Data((c["raw"] as! String).utf8))
            let e = c["look"] as! [String: Any], l = cleanLook(raw)
            XCTAssertEqual(l.sex, e["sex"] as? String); XCTAssertEqual(l.hair, e["hair"] as? String)
            XCTAssertEqual(l.hairColor, e["hairColor"] as? String); XCTAssertEqual(l.skin, e["skin"] as? String)
            XCTAssertEqual(l.eyes, e["eyes"] as? String); XCTAssertEqual(l.fabric, e["fabric"] as? String)
            XCTAssertEqual(l.face, (e["face"] as! [String: Any]).mapValues { num($0)! }, c["raw"] as! String)
        }
        XCTAssertEqual(DEFAULT_LOOK.cleaned(), DEFAULT_LOOK)
        var bad = DEFAULT_LOOK
        bad.skin = "red"; bad.face = ["Bad Key": 1, "chin-x": 3]
        XCTAssertEqual(bad.cleaned().skin, DEFAULT_LOOK.skin); XCTAssertEqual(bad.cleaned().face, ["chin-x": 1])
        XCTAssertEqual(HAIRSTYLES.count, 65) // every MakeHuman hairstyle in the packs (story 10.6)
        XCTAssert(PRESETS.values.allSatisfy { $0.allSatisfy { $0.count == 9 && $0.hasPrefix("#") } })
    }

    func testHairstyleAndColoursFromAPhoto() throws {
        let g = try Golden.object("hair"), pts = points(g["pts"])
        func mask(_ f: (Int, Int) -> Bool, _ w: Int = 200, _ h: Int = 260) -> [UInt8] {
            var m = [UInt8](repeating: 0, count: w * h)
            for y in 0..<h { for x in 0..<w where f(x, y) { m[y * w + x] = 1 } }
            return m
        }
        let shapes: [String: (Int, Int) -> Bool] = [
            "long": { x, y in y > 30 && y < 245 && x > 45 && x < 160 && !(x > 60 && x < 140 && y > 55) },
            "bob": { x, y in y > 30 && y < 165 && x > 40 && x < 160 && !(x > 60 && x < 140 && y > 72) },
            "buzz": { x, y in y > 44 && y < 56 && x > 58 && x < 142 }, "none": { _, _ in false },
        ]
        let features = try XCTUnwrap(g["features"] as? [String: [String: Any]])
        for (name, f) in shapes {
            let got = hairFeatures(mask(f), 200, 260, pts), e = features[name]!
            if e["features"] is NSNull { XCTAssertNil(got, name); continue }
            for (a, b) in zip(try XCTUnwrap(got, name), nums(e["features"])) { close(a, b, 1e-12, name) }
            let pick = try XCTUnwrap(e["pick"] as? [String: Any]), mine = pickHair(got!)
            XCTAssertEqual(mine.hair, pick["hair"] as? String, name); close(mine.confidence, num(pick["confidence"])!, 1e-12, name)
        }
        let braid = try XCTUnwrap(g["braid"] as? [String: Any]), b = pickHair(HAIR_SHAPES.first { $0.id == "braid01" }!.shape)
        XCTAssertEqual(b.hair, braid["hair"] as? String); XCTAssertEqual(b.confidence, num(braid["confidence"])!)
        let colourMask = mask({ x, _ in x < 10 }, 20, 3)
        var colourPx = [UInt8](repeating: 0, count: 240)
        for i in 0..<60 { colourPx.replaceSubrange((i * 4)..<(i * 4 + 4), with: i % 20 < 10 ? [40, 30, 20, 255] : [200, 200, 200, 255]) }
        let col = try XCTUnwrap(g["colour"] as? [String: Any])
        XCTAssertEqual(hairColour(colourPx, colourMask), col["hair"] as? String)
        XCTAssertNil(hairColour(colourPx, [UInt8](repeating: 0, count: 60)))
        let l = try XCTUnwrap(g["look"] as? [String: Any]), px = [UInt8](try XCTUnwrap(Data(base64Encoded: l["px"] as! String))), lp = points(l["pts"])
        func same(_ s: SampledLook, _ e: Any?, _ what: String) {
            let e = e as! [String: Any]
            XCTAssertEqual(s.skin, e["skin"] as? String, what); XCTAssertEqual(s.hairColor, e["hairColor"] as? String, what); XCTAssertEqual(s.eyes, e["eyes"] as? String, what)
        }
        same(sampleLook(px, 40, 40, lp), l["look"], "with irises")
        same(sampleLook(px, 40, 40, Array(lp.prefix(468))), l["short"], "without irises")
        XCTAssertNil(sampleColour(px, 40, 40, [P2(-50, -50)]))
        XCTAssertEqual(sampleColour(px, 40, 40, [P2(0.5, 11.5), P2(39.4, 0.49)], radius: 2), l["half"] as? String, "rounding as Math.round")
    }
}
