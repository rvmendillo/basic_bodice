// The face from several views (story 9.8): the 3D similarity, the multi-view bake (one front view is the web's bake,
// texel for texel; side views fill what the front cannot see), the light evened out, and the sharper bake.
import XCTest
import Foundation
import FaceKit

final class ViewsTests: XCTestCase {
    func testTheThreeDSimilarityIsRecovered() {
        var pts: [V3] = []
        for i in 0..<60 {
            let k = Double(i)
            let x: Double = sin(k * 1.3) * 0.08, y: Double = cos(k * 0.7) * 0.11, z: Double = sin(k * 2.9) * 0.04
            pts.append(V3(x, y, z))
        }
        let ang = 0.6, s = 1.7, t = V3(0.2, -1.4, 0.55)
        let len: Double = (0.3 * 0.3 + 0.9 * 0.9 + 0.2 * 0.2).squareRoot()
        let axis = V3(0.3, 0.9, 0.2) / len
        func rot(_ v: V3) -> V3 { // Rodrigues
            let c = cos(ang), sn = sin(ang)
            let d: Double = (v * axis).sum()
            let cx: Double = axis.y * v.z - axis.z * v.y, cy: Double = axis.z * v.x - axis.x * v.z, cz: Double = axis.x * v.y - axis.y * v.x
            let a: V3 = v * c, b: V3 = V3(cx, cy, cz) * sn, e: V3 = axis * (d * (1 - c))
            return a + b + e
        }
        let moved = pts.map { rot($0) * s + t }
        let f = similarity3(pts, moved)
        XCTAssertEqual(f.s, s, accuracy: 1e-9)
        for (p, q) in zip(pts, moved) { let r = f.apply(p); XCTAssertEqual(r.x, q.x, accuracy: 1e-9); XCTAssertEqual(r.y, q.y, accuracy: 1e-9); XCTAssertEqual(r.z, q.z, accuracy: 1e-9) }
        let id = similarity3(pts, pts)
        XCTAssertEqual(id.s, 1, accuracy: 1e-12)
    }

    func testOneFrontViewIsTheWebsBake() throws {
        let g = try Golden.object("tex"), p = try XCTUnwrap(g["photo"] as? [String: Any])
        let w = Int(num(p["w"])!), h = Int(num(p["h"])!), pts = points(p["pts"])
        let other = Dictionary(uniqueKeysWithValues: sharedAvatar.face.enumerated().map { ($0.element.name, $0.offset % 3 == 0 ? 0.6 : $0.offset % 3 == 1 ? -0.4 : 0) })
        let body = morph(sharedAvatar, [], face: other), cam = similarity(frontOf(body, faceIds), pts)
        let soft = feather(triMask(pts, faceTriangles(pts), w, h), w, h, Int(num(p["radius"])!))
        let photo = RGBAImage(w: w, h: h, data: pattern(w, h, "photo"))
        let rp = renderPositions(sharedAvatar, body), rn = renderPositions(sharedAvatar, normals(body, sharedAvatar.indices))
        let web = bake(photo, soft, rp, rn, sharedAvatar.renderUV, sharedAvatar.renderTri, { cam.apply(P2($0.x, -$0.z)) }, 256, 256)
        let mine = bakeViews([BakeView(image: photo, alpha: soft, project: { cam.apply(P2($0.x, -$0.z)) }, toCamera: { _ in V3(0, -1, 0) })],
                             rp, rn, sharedAvatar.renderUV, sharedAvatar.renderTri, 256, 256)
        XCTAssertEqual(mine.data, web.data)
        XCTAssertEqual(mine.alpha, web.alpha)
    }

    func testSideViewsFillWhatTheFrontCannotSee() {
        let body = morph(sharedAvatar, [], sex: "female")
        let rp = renderPositions(sharedAvatar, body), rn = renderPositions(sharedAvatar, normals(body, sharedAvatar.indices))
        var skin = RGBAImage(w: 128, h: 128)
        for y in 0..<128 { for x in 0..<128 { let v: UInt8 = ((x / 8) + (y / 8)) % 2 == 0 ? 220 : 60; skin.data.replaceSubrange(((y * 128 + x) * 4)..<((y * 128 + x) * 4 + 4), with: [v, v, v, 255]) } }
        let mesh = RenderMesh(positions: rp, normals: rn, uv: sharedAvatar.renderUV, tri: sharedAvatar.renderTri, texture: skin)
        let front = faceCamera(body), n = 256
        func view(_ yaw: Double) -> BakeView {
            let d = front.eye - front.target, c = cos(yaw), s = sin(yaw)
            var cam = front
            cam.eye = front.target + V3(c * d.x - s * d.y, s * d.x + c * d.y, d.z)
            let img = renderMeshes([mesh], camera: cam, w: n, h: n)
            return BakeView(image: img, alpha: (0..<(n * n)).map { img.data[$0 * 4 + 3] > 0 ? 1 : 0 },
                            project: { projectPoints([$0], camera: cam, w: n, h: n)[0] }, toCamera: { p in let v = cam.eye - p; return v / (v.x * v.x + v.y * v.y + v.z * v.z).squareRoot() })
        }
        let one = bakeViews([view(0)], rp, rn, sharedAvatar.renderUV, sharedAvatar.renderTri, 128, 128)
        let three = bakeViews([view(0), view(-0.6), view(0.6)], rp, rn, sharedAvatar.renderUV, sharedAvatar.renderTri, 128, 128)
        let covered = { (a: [Float]) in a.filter { $0 > 0.5 }.count }
        XCTAssertGreaterThan(Double(covered(three.alpha)), Double(covered(one.alpha)) * 1.1, "the side views add texels")
        // the baked texels keep the texture's pattern (lit, so compared in structure)
        let mask = three.alpha.map { $0 > 0.5 ? Float(1) : 0 }
        let likeness = ssim(grey(three.data), grey(skin.data), 128, 128, mask)
        XCTAssertGreaterThan(likeness, 0.5, "the pattern comes back where the views see it: SSIM \(likeness)")
    }

    func testTheLightIsEvenedOutGently() {
        let flat = RGBAImage(w: 40, h: 40, data: [UInt8]((0..<1600).flatMap { _ in [UInt8](arrayLiteral: 128, 128, 128, 255) }))
        let pos: [Float] = [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1], norm: [Float] = [0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0], uv: [Float] = [0, 0, 1, 0, 1, 1, 0, 1]
        func baked(_ s: Double) -> UInt8 {
            let v = BakeView(image: flat, alpha: [Float](repeating: 1, count: 1600), project: { P2($0.x * 40, (1 - $0.z) * 40) }, toCamera: { _ in V3(0, -1, 0) }, shade: { _ in V3(s, s, s) })
            let b = bakeViews([v], pos, norm, uv, [0, 1, 2, 0, 2, 3], 20, 20)
            return b.data[(10 * 20 + 5) * 4] // texel (5.5, 10.5), in the triangle with a corner on the photo (as tests/facetex.test.mjs)
        }
        let darker = baked(1.25), brighter = baked(0.8), none = baked(1)
        XCTAssertEqual(none, 128)
        XCTAssertLessThan(darker, 128, "lit more than average: darkened back")
        XCTAssertGreaterThan(brighter, 128, "in shadow: lightened")
        XCTAssertEqual(baked(5), baked(1.6), "clamped")
        XCTAssertEqual(baked(0.01), baked(0.6), "clamped")
        var sh = [Float](repeating: 0, count: 27)
        for ch in 0..<3 { sh[ch * 9] = Float(1 / 0.886227); sh[ch * 9 + 3] = 0.5 } // ambient 1 and light from +x
        XCTAssertEqual(shIrradiance(sh, V3(0, 0, 1)).x, 1, accuracy: 1e-6)
        XCTAssertGreaterThan(shIrradiance(sh, V3(1, 0, 0)).x, shIrradiance(sh, V3(-1, 0, 0)).x)
        XCTAssertEqual(shIrradiance([], V3(1, 0, 0)), V3(1, 1, 1), "no estimate: no change")
    }

    /// What a nearer part of the mesh hides takes nothing from the view (the far cheek behind the nose).
    func testWhatIsHiddenFromAViewTakesNothingFromIt() {
        // two squares facing the camera, the second 5 cm behind the first and exactly covered by it
        let pos: [Float] = [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0.05, 0, 1, 0.05, 0, 1, 0.05, 1, 0, 0.05, 1]
        let norm = [Float]((0..<8).flatMap { _ in [Float(0), -1, 0] })
        let uv: [Float] = [0, 0, 0.5, 0, 0.5, 1, 0, 1, 0.5, 0, 1, 0, 1, 1, 0.5, 1], tri: [UInt32] = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]
        let grey = RGBAImage(w: 40, h: 40, data: [UInt8](repeating: 200, count: 6400))
        func baked(_ depth: Bool) -> [Float] {
            let v = BakeView(image: grey, alpha: [Float](repeating: 1, count: 1600), project: { P2(0.5 + $0.x * 39, 0.5 + (1 - $0.z) * 39) }, toCamera: { _ in V3(0, -1, 0) },
                             distance: depth ? { $0.y + 1 } : nil)
            return bakeViews([v], pos, norm, uv, tri, 40, 40).alpha
        }
        let seen = baked(true), all = baked(false), front = 20 * 40 + 10, behind = 20 * 40 + 30
        XCTAssertEqual(seen[front], 1); XCTAssertEqual(all[front], 1)
        XCTAssertEqual(all[behind], 1, "without the distance, the hidden square takes the view's colour")
        XCTAssertEqual(seen[behind], 0, "hidden: nothing taken")
    }

    /// A projection a little off lands each face point where the view has it, and leaves the rest of the picture alone.
    func testAViewIsSnappedToItsOwnFacePoints() {
        var from: [P2] = [], to: [P2] = []
        for y in 0..<15 { for x in 0..<15 {
            let p = P2(200 + Double(x) * 20, 200 + Double(y) * 20)
            from.append(p); to.append(p + P2(6 * sin(p.y / 90), 4 * cos(p.x / 110)))
        } }
        let snap = PointSnap(from: from, to: to, reach: 15)
        for (p, q) in zip(from, to) { let r = snap.apply(p); XCTAssertEqual(r.x, q.x, accuracy: 0.5); XCTAssertEqual(r.y, q.y, accuracy: 0.5) }
        XCTAssertEqual(snap.apply(P2(900, 900)), P2(900, 900), "far from the face: not moved")
        XCTAssertEqual(PointSnap(from: from, to: from, reach: 15).apply(P2(333, 251)), P2(333, 251), "already right: not moved")
        XCTAssertEqual(PointSnap(from: [], to: [], reach: 15).apply(P2(3, 4)), P2(3, 4))
    }

    /// The scan's guide (story 9.8): a turn of the head is a yaw however the phone is held, and never a nod.
    func testATurnOfTheHeadIsTheSameInPortraitAndLandscape() {
        func about(_ axis: Int, _ deg: Double) -> [V3] { // a rotation's columns
            let c = cos(deg * .pi / 180), s = sin(deg * .pi / 180)
            switch axis {
            case 0: return [V3(1, 0, 0), V3(0, c, s), V3(0, -s, c)]
            case 1: return [V3(c, 0, -s), V3(0, 1, 0), V3(s, 0, c)]
            default: return [V3(c, s, 0), V3(-s, c, 0), V3(0, 0, 1)]
            }
        }
        func times(_ m: [V3], _ v: V3) -> V3 { m[0] * v.x + m[1] * v.y + m[2] * v.z }
        func back(_ m: [V3], _ v: V3) -> V3 { V3((m[0] * v).sum(), (m[1] * v).sum(), (m[2] * v).sum()) }
        for held in [0.0, 90, 180, 270] { // the phone, rolled about its camera's axis
            let phone = about(2, held)
            for turn in [-30.0, -5, 0, 25] {
                let t = headTurn(cameraAxis: back(about(1, turn), times(phone, V3(0, 0, 1))))
                XCTAssertEqual(t.yaw, -turn, accuracy: 1e-9, "held at \(held)°, turned \(turn)°")
                XCTAssertEqual(t.pitch, 0, accuracy: 1e-9)
                let nod = headTurn(cameraAxis: back(about(0, turn), times(phone, V3(0, 0, 1))))
                XCTAssertEqual(nod.pitch, turn, accuracy: 1e-9, "held at \(held)°, nodded \(turn)°")
                XCTAssertEqual(nod.yaw, 0, accuracy: 1e-9)
            }
        }
    }

    func testASharperBakeKeepsMoreOfThePhoto() {
        // a fine checker photo, and the same at half size: baked into 256 and 128 textures over the same face points
        let w = 480, h = 600
        func photo(_ k: Int) -> RGBAImage {
            var img = RGBAImage(w: w / k, h: h / k)
            for y in 0..<(h / k) { for x in 0..<(w / k) { let v: UInt8 = ((x * k / 3) + (y * k / 3)) % 2 == 0 ? 230 : 40; img.data.replaceSubrange(((y * (w / k) + x) * 4)..<((y * (w / k) + x) * 4 + 4), with: [v, v, v, 255]) } }
            return img
        }
        let body = morph(sharedAvatar, [], sex: "female"), front = frontOf(body, faceIds)
        let pts = front.map { P2($0.x * 1800 + 240, $0.y * 1800 + 1550) }
        let rp = renderPositions(sharedAvatar, body), rn = renderPositions(sharedAvatar, normals(body, sharedAvatar.indices))
        func bakeAt(_ k: Int, _ size: Int) -> RGBAImage {
            let scaled = pts.map { $0 / Double(k) }, cam = similarity(frontOf(body, faceIds), scaled), img = photo(k)
            let soft = feather(triMask(scaled, faceTriangles(scaled), img.w, img.h), img.w, img.h, 2)
            let b = bake(img, soft, rp, rn, sharedAvatar.renderUV, sharedAvatar.renderTri, { cam.apply(P2($0.x, -$0.z)) }, size, size)
            return RGBAImage(w: size, h: size, data: b.data).scaled(256, 256)
        }
        func detail(_ img: RGBAImage) -> Double { // the mean size of the steps between neighbours, where baked
            var s = 0.0, n = 0.0
            for y in 1..<255 { for x in 1..<255 where img.data[(y * 256 + x) * 4 + 3] > 0 && img.data[(y * 256 + x + 1) * 4 + 3] > 0 {
                s += abs(Double(img.data[(y * 256 + x) * 4]) - Double(img.data[(y * 256 + x + 1) * 4])); n += 1
            } }
            return n > 0 ? s / n : 0
        }
        let sharp = detail(bakeAt(1, 256)), soft = detail(bakeAt(2, 128))
        XCTAssertGreaterThan(sharp, soft * 1.2, "the full-size photo into a larger texture keeps more detail: \(sharp) against \(soft)")
        var face = RGBAImage(w: 64, h: 64)
        for i in 0..<(64 * 64) { face.data[i * 4 + 3] = 255 }
        XCTAssertEqual(skinComposite(RGBAImage(w: 32, h: 32, data: [UInt8](repeating: 200, count: 32 * 32 * 4)), tint: "#ffffffff", face: face).w, 64, "the skin is scaled up under a larger face")
    }
}

final class TurnTests: XCTestCase {
    func testATurnedImageAndItsPointsAgree() {
        var img = RGBAImage(w: 5, h: 3)
        img.data[((1 * 5) + 4) * 4] = 255 // the pixel (4, 1)
        for k in 0..<4 {
            let t = img.turned(k), p = turnedPoint(P2(4.5, 1.5), k, 5, 3)
            XCTAssertEqual(t.w, k % 2 == 1 ? 3 : 5); XCTAssertEqual(t.h, k % 2 == 1 ? 5 : 3)
            let x = Int(p.x.rounded(.down)), y = Int(p.y.rounded(.down))
            XCTAssertEqual(t.data[(y * t.w + x) * 4], 255, "turn \(k): the pixel and its point land together")
        }
        XCTAssertEqual(img.turned(4), img)
        XCTAssertEqual(img.turned(1).turned(3), img)
    }
}
