// The face from the photo, pixel for pixel: triangles, masks, the feathered edge, the colour match, SSIM and the
// projection bake equal the web's (js/facetex.js) on made-up pixels (story 9.7).
import XCTest
import Foundation
import FaceKit

final class TexTests: XCTestCase {
    func testTrianglesMasksAndTheFeatheredEdge() throws {
        let g = try Golden.object("tex"), d = try XCTUnwrap(g["delaunay"] as? [String: Any])
        func tris(_ v: Any?) -> [[Int]] { ((v as? [Any]) ?? []).map(ints) }
        XCTAssertEqual(delaunay([P2(0, 0), P2(1, 0), P2(1, 1), P2(0, 1)]), tris(d["square"]))
        XCTAssertEqual(delaunay([P2(0, 0), P2(1, 1), P2(2, 2)]), tris(d["collinear"]))
        XCTAssertEqual(delaunay([P2(5, 5)]), tris(d["one"]))
        XCTAssertEqual(faceTriangles(points(d["uvPts"])), tris(d["face"]), "the face's triangles, in the web's order")
        let p = try XCTUnwrap(g["photo"] as? [String: Any]), w = Int(num(p["w"])!), h = Int(num(p["h"])!), pts = points(p["pts"])
        let t = faceTriangles(pts)
        XCTAssertEqual(t, tris(p["tris"]))
        let mask = triMask(pts, t, w, h), soft = feather(mask, w, h, Int(num(p["radius"])!))
        XCTAssertEqual(mask.reduce(0.0) { $0 + Double($1) }, num(p["maskSum"])!)
        samples(mask, p["mask"], "mask"); samples(soft, p["soft"], "feathered")
        close(soft.reduce(0.0) { $0 + Double($1) }, num(p["softSum"])!, 1e-12, "feathered sum")
    }

    func testColourMatchGreySsimAndResample() throws {
        let g = try Golden.object("tex")
        let cm = try XCTUnwrap(g["colourMatch"] as? [String: Any])
        var face = [UInt8](repeating: 0, count: 3600), skin = face, mask = [Float](repeating: 0, count: 900)
        for i in 0..<900 { face.replaceSubrange((i * 4)..<(i * 4 + 4), with: [200, 100, 50, 255]); skin.replaceSubrange((i * 4)..<(i * 4 + 4), with: [UInt8(150 + i % 3), 120, UInt8(90 - i % 5), 255]) }
        for y in 5..<25 { for x in 5..<25 { mask[y * 30 + x] = 1 } }
        samples(mask, cm["mask"], "mask")
        let out = colourMatch(face, mask, skin)
        for (i, v) in pairs(cm["out"]) { XCTAssertEqual(Double(out[i]), v, "colour match [\(i)]") }
        XCTAssertEqual(colourMatch(face, [Float](repeating: 0, count: 900), skin), face, "nothing to match")
        let s = try XCTUnwrap(g["ssim"] as? [String: Any])
        let a = grey(pattern(32, 32, "grey")), noise = (0..<1024).map { Float(($0 * 7919) % 255) }
        samples(a, g["grey"], "grey")
        close(ssim(a, a, 32, 32), num(s["same"])!, 1e-12)
        close(ssim(a, noise, 32, 32), num(s["noise"])!, 1e-12)
        XCTAssertEqual(ssim(a, a, 32, 32, [Float](repeating: 0, count: 1024)), num(s["masked"])!)
        close(ssim(a, resampleGrey(a, 32, 32, { $0 }, 32, 32), 32, 32), num(s["identity"])!, 1e-12)
        let warped = resampleGrey(a, 32, 32, { P2($0.x * 0.9 + 1.3, $0.y * 1.1 - 0.7) }, 32, 32)
        samples(warped, s["warped"], "warped")
        close(ssim(a, warped, 32, 32), num(s["warpedSsim"])!, 1e-12)
    }

    func testTheBakeTakesThePhotosColoursAsTheWebDoes() throws {
        let g = try Golden.object("tex"), sq = try XCTUnwrap(g["square"] as? [String: Any])
        var src = RGBAImage(w: 40, h: 40)
        for y in 0..<40 { for x in 0..<40 { src.data.replaceSubrange(((y * 40 + x) * 4)..<((y * 40 + x) * 4 + 4), with: [UInt8(x * 6), UInt8(y * 6), 100, 255]) } }
        let pos: [Float] = [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1]
        let norm: [Float] = [0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]
        let uv: [Float] = [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1]
        let b = bake(src, [Float](repeating: 1, count: 1600), pos, norm, uv, [0, 1, 2, 0, 2, 3, 4, 5, 6], { P2($0.x * 40, (1 - $0.z) * 40) }, 20, 20)
        XCTAssertEqual(b.alpha.map(Double.init), nums(sq["alpha"]))
        XCTAssertEqual(b.data.map(Double.init), nums(sq["data"]))
        // the whole avatar baked from the made-up photo, then the face layer
        let p = try XCTUnwrap(g["photo"] as? [String: Any]), w = Int(num(p["w"])!), h = Int(num(p["h"])!), pts = points(p["pts"])
        let other = Dictionary(uniqueKeysWithValues: sharedAvatar.face.enumerated().map { ($0.element.name, $0.offset % 3 == 0 ? 0.6 : $0.offset % 3 == 1 ? -0.4 : 0) })
        let body = morph(sharedAvatar, [], face: other), cam = similarity(frontOf(body, faceIds), pts)
        let soft = feather(triMask(pts, faceTriangles(pts), w, h), w, h, Int(num(p["radius"])!))
        let B = bake(RGBAImage(w: w, h: h, data: pattern(w, h, "photo")), soft, renderPositions(sharedAvatar, body), renderPositions(sharedAvatar, normals(body, sharedAvatar.indices)),
                     sharedAvatar.renderUV, sharedAvatar.renderTri, { cam.apply(P2($0.x, -$0.z)) }, 256, 256)
        let e = try XCTUnwrap(g["bake"] as? [String: Any])
        close(B.alpha.reduce(0.0) { $0 + Double($1) }, num(e["alphaSum"])!, 1e-9, "baked weights")
        var sums = [0.0, 0, 0, 0]
        for (i, v) in B.data.enumerated() { sums[i % 4] += Double(v) }
        for (c, v) in nums(e["sums"]).enumerated() { XCTAssertLessThanOrEqual(abs(sums[c] - v), 2, "baked channel \(c)") }
        for row in (e["lit"] as! [Any]).map(nums) {
            let i = Int(row[0])
            for c in 0..<4 { XCTAssertLessThanOrEqual(abs(Double(B.data[i * 4 + c]) - row[c + 1]), 1, "texel \(i) channel \(c)") }
            close(Double(B.alpha[i]), row[5], 1e-6, "texel \(i) weight")
        }
        let layer = faceLayer(baked: B, skin: RGBAImage(w: 256, h: 256, data: pattern(256, 256, "skin")), skinColour: "#c68e68ff")
        var ls = [0.0, 0, 0, 0]
        for (i, v) in layer.data.enumerated() { ls[i % 4] += Double(v) }
        for (c, v) in nums(e["layerSums"]).enumerated() { XCTAssertLessThanOrEqual(abs(ls[c] - v), 4, "layer channel \(c)") }
        for row in (e["layer"] as! [Any]).map(nums) {
            let i = Int(row[0])
            for c in 0..<4 { XCTAssertLessThanOrEqual(abs(Double(layer.data[i * 4 + c]) - row[c + 1]), 1, "layer texel \(i) channel \(c)") }
        }
    }
}
