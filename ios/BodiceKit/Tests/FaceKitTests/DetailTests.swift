// The hyperreal head (story 9.9): the denser head, the scan's detail, the hair and eyes from the photo, what is kept,
// and the skin's light.
import XCTest
import Foundation
import FaceKit

final class DetailTests: XCTestCase {
    func testEachTriangleSplitsInFourSharingTheMiddles() {
        let pos: [Float] = [0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 1], nrm: [Float] = [0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0]
        let uv: [Float] = [0, 0, 1, 0, 0, 1, 1, 1], tri: [UInt32] = [0, 1, 2, 1, 3, 2]
        let r = refineMesh(pos, nrm, uv, tri)
        XCTAssertEqual(r.tri.count, 24)
        XCTAssertEqual(r.positions.count / 3, 4 + 5, "five edges, the shared one once")
        XCTAssertEqual(Array(r.positions[0..<12]), pos, "the mesh's own vertices first")
        XCTAssertEqual(Array(r.positions[12..<15]), [0.5, 0, 0])
        XCTAssertEqual(Array(r.uv[8..<10]), [0.5, 0])
        XCTAssertEqual(refineMesh(pos, nrm, uv, tri).tri, r.tri, "the same each time")
    }

    func testTheFrontTakesTheScansDepthAndFadesAtItsEdge() {
        // a flat front-facing grid at y = 0; the scan: a bump 2 mm in front (−y) over its middle
        let n = 21
        var pos: [Float] = [], nrm: [Float] = [], tri: [UInt32] = []
        for z in 0..<n { for x in 0..<n { pos += [Float(x) / 20, 0, Float(z) / 20]; nrm += [0, -1, 0] } }
        for z in 0..<(n - 1) { for x in 0..<(n - 1) { let a = UInt32(z * n + x); tri += [a, a + 1, a + UInt32(n), a + 1, a + UInt32(n) + 1, a + UInt32(n)] } }
        var sp: [Float] = [], st: [UInt32] = []
        let m = 11
        for z in 0..<m { for x in 0..<m { sp += [0.25 + Float(x) / 20, -0.002, 0.25 + Float(z) / 20] } }
        for z in 0..<(m - 1) { for x in 0..<(m - 1) { let a = UInt32(z * m + x); st += [a, a + 1, a + UInt32(m), a + 1, a + UInt32(m) + 1, a + UInt32(m)] } }
        let anchors: [V3] = [V3(0, 0, 0), V3(1, 0, 0), V3(0, 0, 1), V3(1, 0.1, 1)]
        let scan = ScanSurface(points: sp, tri: st, anchors: anchors.flatMap { [Float($0.x), Float($0.y), Float($0.z)] })
        let out = displaceToScan(pos, nrm, tri, scan, anchorsNow: anchors, maxOffset: 0.004)
        let middle = 10 * n + 10, corner = 0
        XCTAssertEqual(Double(out[middle * 3 + 1]), -0.002, accuracy: 1e-6, "inside the scan: its depth")
        XCTAssertEqual(out[corner * 3 + 1], 0, "outside: unmoved")
        let edge = 5 * n + 5 // on the scan's edge: part of the way
        XCTAssertGreaterThan(Double(out[edge * 3 + 1]), -0.002)
        // the body moved: the scan moves with its anchors
        let moved = anchors.map { $0 + V3(0, 0.5, 0) }
        var shifted = pos
        for v in 0..<(n * n) { shifted[v * 3 + 1] += 0.5 }
        XCTAssertEqual(Double(displaceToScan(shifted, nrm, tri, scan, anchorsNow: moved, maxOffset: 0.004)[middle * 3 + 1]), 0.498, accuracy: 1e-6)
        XCTAssertEqual(displaceToScan(pos, nrm, tri, scan, anchorsNow: anchors, maxOffset: 0.001), pos, "further than allowed: unmoved")
    }

    func testAPartTakesThePhotosColourAndKeepsItsStrands() {
        var orig = RGBAImage(w: 8, h: 8)
        for i in 0..<64 { let v: UInt8 = i % 2 == 0 ? 160 : 80; orig.data[i * 4] = v; orig.data[i * 4 + 1] = v; orig.data[i * 4 + 2] = v; orig.data[i * 4 + 3] = i < 8 ? 0 : 255 }
        var data = [UInt8](repeating: 0, count: 64 * 4), alpha = [Float](repeating: 0, count: 64)
        for i in 32..<64 { data[i * 4] = 120; data[i * 4 + 1] = 60; data[i * 4 + 2] = 20; alpha[i] = 1 }
        let hair = photoPart(orig, baked: (data, alpha), keepOutside: false)!
        XCTAssertGreaterThan(hair.data[40 * 4], hair.data[41 * 4], "lighter strand stays lighter")
        XCTAssertGreaterThan(hair.data[40 * 4], hair.data[40 * 4 + 2], "brown, from the photo")
        XCTAssertEqual(hair.data[3], 0, "the strands' cut-out kept")
        XCTAssertEqual(hair.data[16 * 4], hair.data[40 * 4], "not reached: the photo's mean colour")
        let eyes = photoPart(orig, baked: (data, alpha), keepOutside: true)!
        XCTAssertEqual(eyes.data[16 * 4], orig.data[16 * 4], "not reached: as it was")
        XCTAssertNil(photoPart(orig, baked: (data, [Float](repeating: 0, count: 64)), keepOutside: false), "nothing seen: no texture")
        var pts = [P2](repeating: P2(0, 0), count: 478)
        pts[468] = P2(10, 10); for k in 1...4 { pts[468 + k] = P2(10 + [4, 0, -4, 0][k - 1], 10 + [0, 4, 0, -4][k - 1]) }
        pts[473] = P2(30, 10); for k in 1...4 { pts[473 + k] = P2(30 + [4, 0, -4, 0][k - 1], 10 + [0, 4, 0, -4][k - 1]) }
        let mask = irisMask(pts, 40, 20)
        XCTAssertEqual(mask[10 * 40 + 10], 1); XCTAssertEqual(mask[10 * 40 + 30], 1); XCTAssertEqual(mask[10 * 40 + 20], 0)
        XCTAssertEqual(irisMask(Array(pts.prefix(468)), 40, 20).reduce(0, +), 0, "no iris points: no mask")
    }

    func testExtrasAreKeptAndReadBack() {
        let e = FaceExtras(hair: RGBAImage(w: 2, h: 1, data: [1, 2, 3, 4, 5, 6, 7, 8]), hairId: "short03",
                           eyes: RGBAImage(w: 1, h: 1, data: [9, 9, 9, 255]),
                           scan: ScanSurface(points: [0.1, -0.2, 0.3], tri: [0, 0, 0], anchors: [1.5, 2.5, -3]))
        XCTAssertEqual(unpackExtras(packExtras(e)), e)
        XCTAssertEqual(unpackExtras(packExtras(FaceExtras())), FaceExtras())
        XCTAssertNil(unpackExtras([1, 2, 3]))
        let more = FaceExtras(eyesFor: "#6b4f3aff", face: ["nose-hump-incr": 0.25, "chin-bones-incr": -0.5])
        XCTAssertEqual(unpackExtras(packExtras(more)), more)
        let broken = FaceExtras(scan: ScanSurface(points: [0, 0, 0], tri: [0, 1, 2], anchors: []))
        XCTAssertNil(unpackExtras(packExtras(broken)), "a scan pointing past its points: refused")
        XCTAssertEqual(displaceToScan([0, 0, 0], [0, -1, 0], [0, 0, 0], broken.scan!, anchorsNow: [], maxOffset: 1), [0, 0, 0], "and never used")
        var offPhoto = [P2](repeating: P2(-50, -50), count: 478)
        for k in 473...477 { offPhoto[k] = P2(500 + Double(k - 473), 500) }
        for k in 468...472 { offPhoto[k] = P2(-50 + Double(k - 468), -50) }
        XCTAssertEqual(irisMask(offPhoto, 40, 20).reduce(0, +), 0, "irises off the photo: no crash, no mask")
        var cut = packExtras(e); cut.removeLast(3)
        XCTAssertNil(unpackExtras(cut), "cut short: refused")
    }

    func testSkinLetsLightPastTheShadowLineRedFirst() {
        let tex = RGBAImage(w: 1, h: 1, data: [200, 200, 200, 255])
        // a square facing the camera, lit from its side by the key light only partly
        let pos: [Float] = [-0.1, 0, -0.1, 0.1, 0, -0.1, 0.1, 0, 0.1, -0.1, 0, 0.1], n: [Float] = [0.7, 0, -0.7, 0.7, 0, -0.7, 0.7, 0, -0.7, 0.7, 0, -0.7]
        var plain = RenderMesh(positions: pos, normals: n, uv: [0, 0, 1, 0, 1, 1, 0, 1], tri: [0, 1, 2, 0, 2, 3], texture: tex)
        plain.doubleSided = true
        var skin = plain
        skin.skin = true
        let cam = Camera(eye: V3(0, -1, 0), target: V3(0, 0, 0))
        let a = renderMeshes([plain], camera: cam, w: 16, h: 16), b = renderMeshes([skin], camera: cam, w: 16, h: 16)
        let o = (8 * 16 + 8) * 4
        XCTAssertGreaterThan(b.data[o], a.data[o], "more light reaches round")
        XCTAssertGreaterThanOrEqual(Int(b.data[o]) - Int(a.data[o]), Int(b.data[o + 2]) - Int(a.data[o + 2]), "red most")
    }
}

final class ExpressionTests: XCTestCase {
    /// Story 10.5: the 52 ARKit shapes made in Blender, the same expressions as the web app, ARKit's own names read.
    func testShapesFromBlenderAndExpressionsInArkitNames() throws {
        let shapes = try parseShapes(try asset("arkit.bin"))
        XCTAssertEqual(Set(shapes.map(\.name)), Set(ARKIT)); XCTAssertEqual(ARKIT.count, 52)
        for e in EXPRESSIONS { for (k, v) in e.weights { XCTAssertTrue(ARKIT.contains(k) && v > 0 && v <= 1, "\(e.id).\(k)") } }
        XCTAssertEqual(EXPRESSIONS.map(\.id), ["neutral", "smile", "laugh", "surprised", "frown", "angry", "wink", "pout"])
        let base = sharedAvatar.female, smile = withShapes(base, shapes, ["mouthSmileLeft": 1])
        let t = try XCTUnwrap(shapes.first { $0.name == "mouthSmileLeft" })
        let v = Int(t.ids[0]) * 3
        XCTAssertEqual(smile[v], base[v] + t.deltas[0], accuracy: 1e-6)
        XCTAssertEqual(withShapes(base, shapes, [:]), base, "no weights: unchanged")
        XCTAssertEqual(withShapes(base, shapes, ["jawOpen": .nan]), base)
        // story 10.6: every other face change, kept apart from the 30 the photo fit uses
        let extra = try parseFaceExtra(try asset("face-extra.bin"))
        XCTAssertEqual(extra.count, 51); XCTAssertTrue(Set(extra.map(\.name)).isDisjoint(with: Set(sharedAvatar.face.map(\.name))))
        let shaped = morph(sharedAvatar, [:], face: ["chin-cleft-incr": 1], extra: extra)
        XCTAssertNotEqual(shaped, morph(sharedAvatar, [:]), "an extra face change moves the face")
        XCTAssertEqual(arkitName("eyeBlink_L"), "eyeBlinkLeft"); XCTAssertEqual(arkitName("mouthSmile_R"), "mouthSmileRight"); XCTAssertEqual(arkitName("jawOpen"), "jawOpen")
    }
}

final class ScanGateTests: XCTestCase {
    func testFrontIsHeldThenSidesFollow() {
        var g = ScanGate()
        XCTAssertEqual(g.step(yaw: 2, pitch: 15, haveFront: false, haveLeft: false, haveRight: false), .wait)
        XCTAssertEqual(g.step(yaw: -8, pitch: -18, haveFront: false, haveLeft: false, haveRight: false), .wait)
        XCTAssertEqual(g.step(yaw: 0, pitch: 0, haveFront: false, haveLeft: false, haveRight: false), .front, "3 frames in a row")
        var h = ScanGate()
        _ = h.step(yaw: 0, pitch: 0, haveFront: false, haveLeft: false, haveRight: false)
        XCTAssertEqual(h.step(yaw: 12, pitch: 0, haveFront: false, haveLeft: false, haveRight: false), .wait, "a turn starts again")
        XCTAssertEqual(h.held, 0)
        XCTAssertEqual(g.step(yaw: -30, pitch: 5, haveFront: true, haveLeft: false, haveRight: false), .left)
        XCTAssertEqual(g.step(yaw: 44, pitch: 5, haveFront: true, haveLeft: true, haveRight: false), .right)
        XCTAssertEqual(g.step(yaw: 50, pitch: 5, haveFront: true, haveLeft: true, haveRight: false), .wait, "too far")
        XCTAssertEqual(g.step(yaw: -20, pitch: 5, haveFront: true, haveLeft: true, haveRight: false), .wait, "already kept")
        XCTAssertEqual(g.step(yaw: 20, pitch: 40, haveFront: true, haveLeft: true, haveRight: false), .wait, "head tipped")
        XCTAssertEqual(scanReach, 0.012)
    }
}
