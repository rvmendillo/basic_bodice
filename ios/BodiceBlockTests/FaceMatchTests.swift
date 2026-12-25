// Match my face in the simulator, against the web (story 9.7). CI renders the test face with the web's own code (the
// avatar, never a real person) and records the web's MediaPipe points and answers (scripts/ios-face-web.mjs, folder in
// TEST_RUNNER_WEB_FACE_DIR). Here: the iPhone's MediaPipe finds the same points; the iPhone's pipeline on the web's
// points gives the web's answer; on its own points it is 1:1 with every check passed; the face is kept sealed.
import XCTest
import UIKit
import simd
@testable import BodiceBlock
import FaceKit
import BodiceKit

final class FaceMatchTests: XCTestCase {
    struct Web {
        let dir: URL, json: [String: Any], image: UIImage
        var points: [[Double]] { (json["points"] as! [[Any]]).map { $0.map { num($0)! } } }
        var matrix: [Double]? { (json["matrix"] as? [Any]).map { $0.map { num($0)! } } }
        var hair: HairMask? {
            guard let h = json["hair"] as? [String: Any], let m = Data(base64Encoded: h["mask"] as! String) else { return nil }
            return HairMask(mask: [UInt8](m), w: Int(num(h["w"])!), h: Int(num(h["h"])!))
        }
        var measurements: [String: Double] { (json["measurements"] as! [String: Any]).mapValues { num($0)! } }
    }
    static func num(_ v: Any?) -> Double? { (v as? NSNumber)?.doubleValue ?? (v as? Double) }
    func num(_ v: Any?) -> Double? { Self.num(v) }

    func web() throws -> Web {
        let path = try XCTUnwrap(ProcessInfo.processInfo.environment["WEB_FACE_DIR"], "WEB_FACE_DIR: the web's test face folder (CI: TEST_RUNNER_WEB_FACE_DIR)")
        let dir = URL(fileURLWithPath: path)
        let json = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(contentsOf: dir.appendingPathComponent("web-face.json"))) as? [String: Any])
        let image = try XCTUnwrap(UIImage(contentsOfFile: dir.appendingPathComponent("test-face.png").path))
        return Web(dir: dir, json: json, image: image)
    }
    func photo(_ w: Web) throws -> SendableImage { SendableImage(cg: try XCTUnwrap(w.image.upright(maxSide: 1920))) }

    func testTheIPhoneFindsTheWebsFacePoints() async throws {
        let w = try web(), p = try photo(w)
        let det = try await FaceDetector.shared.detect(p, hair: true)
        XCTAssertEqual(det.faces.count, 1, "one face")
        let mine = try XCTUnwrap(det.faces.first).points, theirs = w.points
        XCTAssertEqual(mine.count, 478); XCTAssertEqual(theirs.count, 478)
        let W = Double(p.cg.width), H = Double(p.cg.height)
        let iod = hypot((theirs[263][0] - theirs[33][0]) * W, (theirs[263][1] - theirs[33][1]) * H)
        var sum = 0.0, worst = 0.0
        for (a, b) in zip(mine, theirs) { let d = hypot((a[0] - b[0]) * W, (a[1] - b[1]) * H); sum += d; worst = max(worst, d) }
        let mean = sum / 478
        print("face points, iPhone against web: mean \(mean) px (\(mean / iod * 100)% of the eye distance), worst \(worst) px (\(worst / iod * 100)%), eye distance \(iod) px")
        XCTAssertLessThan(mean / iod, 0.01, "the same points as the web, within 1% of the eye distance on average")
        if let m = det.faces.first?.matrix, let wm = w.matrix, m.count == 16, wm.count == 16 {
            let diff = zip(m, wm).map { abs($0 - $1) }.max() ?? 0
            print("face matrix, largest difference from the web's: \(diff)")
            let a = headPose([], m), b = headPose([], wm)
            print("head pose iPhone yaw \(a.yaw) pitch \(a.pitch) roll \(a.roll); web yaw \(b.yaw) pitch \(b.pitch) roll \(b.roll)")
            XCTAssertLessThan(abs(a.yaw - b.yaw) + abs(a.pitch - b.pitch) + abs(a.roll - b.roll), 3, "the same head pose, within 3°")
        }
        if let mh = det.hair, let wh = w.hair, mh.w == wh.w, mh.h == wh.h {
            let same = zip(mh.mask, wh.mask).filter { ($0 > 0) == ($1 > 0) }.count
            print("hair mask agreement with the web: \(Double(same) / Double(mh.mask.count) * 100)%")
            XCTAssertGreaterThan(Double(same) / Double(mh.mask.count), 0.97)
        }
    }

    func testThePipelineOnTheWebsPointsGivesTheWebsAnswer() async throws {
        let w = try web(), files = try PersonFiles.load()
        let o = try await FaceMatching.run(photo: try photo(w), files: files, measurements: w.measurements, look: DEFAULT_LOOK,
                                           given: FoundFace(points: w.points, matrix: w.matrix), hairMask: w.hair)
        let fit = try XCTUnwrap(w.json["fit"] as? [String: Any])
        for (k, (a, b)) in zip(o.fit.weights, (fit["weights"] as! [Any]).map { num($0)! }).enumerated() { XCTAssertEqual(a, b, accuracy: 1e-9, "weight \(k)") }
        XCTAssertEqual(o.fit.after, num(fit["after"])!, accuracy: 1e-9)
        XCTAssertEqual(o.verdict, fit["verdict"] as? String)
        let look = try XCTUnwrap(w.json["look"] as? [String: Any])
        XCTAssertEqual(o.look.face, (look["face"] as! [String: Any]).mapValues { num($0)! }, "the same face weights")
        XCTAssertEqual(o.look.hair, look["hair"] as? String, "the same hairstyle")
        for key in ["skin", "hairColor", "eyes"] {
            let a = parseHex(key == "skin" ? o.look.skin : key == "eyes" ? o.look.eyes : o.look.hairColor)!, b = parseHex(look[key] as! String)!
            XCTAssertLessThanOrEqual(zip(a, b).map { abs(Int($0) - Int($1)) }.max()!, 2, "\(key): \(a) against the web's \(b)")
        }
        let exact = try XCTUnwrap(w.json["exact"] as? [String: Any])
        XCTAssertEqual(o.exact.ids.map { Int($0) }, (exact["ids"] as! [Any]).map { Int(num($0)!) }, "the same vertices moved")
        for name in ["dx", "dz"] {
            let mine = name == "dx" ? o.exact.dx : o.exact.dz, theirs = (exact[name] as! [Any]).map { num($0)! }
            let worst = zip(mine, theirs).map { abs(Double($0) - $1) }.max() ?? 0
            XCTAssertLessThan(worst, 1e-6, "\(name): worst \(worst) m")
        }
        let checks = try XCTUnwrap(w.json["checks"] as? [[String: Any]])
        XCTAssertEqual(o.checks.map(\.id), checks.map { $0["id"] as! String })
        for (c, e) in zip(o.checks, checks) {
            XCTAssertEqual(c.ok, e["ok"] as? Bool, c.id)
            XCTAssertEqual(c.detail, e["detail"] as? String, c.id)
        }
        print("pipeline on the web's points: \(o.verdict), \(o.numbers.joined(separator: " | "))")
    }

    func testOneToOneOnTheIPhonesOwnPoints() async throws {
        let w = try web(), files = try PersonFiles.load()
        let o = try await FaceMatching.run(photo: try photo(w), files: files, measurements: w.measurements, look: DEFAULT_LOOK)
        print("iPhone match: \(o.verdict) | \(o.numbers.joined(separator: " | ")) | \(o.checks.map { "\($0.ok ? "✓" : "✗") \($0.label): \($0.detail)" }.joined(separator: " | "))")
        XCTAssertEqual(o.verdict, "Good")
        XCTAssertEqual(o.checks.count, 5)
        XCTAssert(o.checks.allSatisfy(\.ok), "every face geometry check ✓")
        let worst = try XCTUnwrap(o.checks.first?.detail.split(separator: " ").dropFirst().first.flatMap { Double($0) })
        XCTAssertLessThan(worst, 0.1, "1:1: every face point where the photo has it (worst under 0.1 mm)")
        let likeness = try XCTUnwrap(o.likeness, "the pixel likeness was measured")
        XCTAssertGreaterThanOrEqual(likeness, 0.6, "pixel likeness (SSIM) of the 3D face to the photo")
        XCTAssertEqual(o.numbers.count, 7)
        XCTAssertTrue(o.canUse)
    }

    /// A scan as the Face ID camera gives it (story 9.8), of the avatar, never a real person: the phone upright, so the
    /// sensor's image lies on its side and ARKit's camera x runs along the phone; the camera goes `turn` degrees round
    /// the head. The face's space: x to a side, y up, z out of the face.
    func scanFrame(_ scene: PersonScene, _ files: PersonFiles, turn: Double) -> ScanFrame {
        let W = 1080, H = 1440, away = 0.45, a = turn * Double.pi / 180
        let back = V3(sin(a), -cos(a), 0) // from the head to the camera (the avatar's front is −y)
        let eye = scene.head + back * away
        var camera = Camera(eye: eye, target: scene.head)
        camera.fovY = 45
        let upright = renderMeshes(scene.meshes.map { $0.renderMesh }, camera: camera, w: W, h: H)
        let up = V3(0, 0, 1), right = V3(cos(a), sin(a), 0)
        func column(_ v: V3, _ w: Float) -> SIMD4<Float> { SIMD4<Float>(Float(v.x), Float(v.y), Float(v.z), w) }
        let transform = simd_float4x4(columns: (column(up, 0), column(-right, 0), column(back, 0), column(eye, 1)))
        let anchor = simd_float4x4(columns: (column(V3(1, 0, 0), 0), column(V3(0, 0, 1), 0), column(V3(0, -1, 0), 0), column(scene.head, 1)))
        let f = Float(Double(H) / 2 / tan(45 * Double.pi / 360))
        let intrinsics = simd_float3x3(columns: (SIMD3<Float>(f, 0, 0), SIMD3<Float>(0, f, 0), SIMD3<Float>(Float(H) / 2, Float(W) / 2, 1)))
        // the measured face: the front of the avatar's head, in the face's space
        var index: [Int: UInt32] = [:], vertices: [SIMD3<Float>] = [], triangles: [UInt32] = []
        for v in 0..<(scene.body.count / 3) {
            let x = Double(scene.body[v * 3]) - scene.head.x, y = Double(scene.body[v * 3 + 1]) - scene.head.y, z = Double(scene.body[v * 3 + 2]) - scene.head.z
            guard y < 0.02, z > -0.13 else { continue }
            index[v] = UInt32(vertices.count)
            vertices.append(SIMD3<Float>(Float(x), Float(z), Float(-y)))
        }
        let tri = files.avatar.indices
        for t in stride(from: 0, to: tri.count - 2, by: 3) {
            if let i = index[Int(tri[t])], let j = index[Int(tri[t + 1])], let k = index[Int(tri[t + 2])] { triangles += [i, j, k] }
        }
        return ScanFrame(native: upright.turned(1), camera: transform, intrinsics: intrinsics, anchor: anchor, vertices: vertices, triangles: triangles, sh: [], yaw: turn)
    }

    func testAScanGivesTheMeasuredProfileAndTheTextureFromThreeViews() async throws {
        let files = try PersonFiles.load(), measurements = Measurements.defaultsForBody
        let scene = PersonScene.make(files, measurements: measurements, look: DEFAULT_LOOK, face: nil, id: 0)
        let frames = [0.0, -25, 25].map { scanFrame(scene, files, turn: $0) }
        for f in frames { // the guide's angles with the phone upright: a turn is a turn, not a nod
            let axis = f.anchor.inverse * f.camera.columns.2, t = headTurn(cameraAxis: V3(Double(axis.x), Double(axis.y), Double(axis.z)))
            XCTAssertEqual(t.yaw, f.yaw, accuracy: 0.01)
            XCTAssertEqual(t.pitch, 0, accuracy: 0.01)
            // the head's middle is in the middle of the sensor's image, at the camera's distance
            let (p, d) = f.project(scene.head)
            XCTAssertEqual(p.x, 720, accuracy: 0.5); XCTAssertEqual(p.y, 540, accuracy: 0.5); XCTAssertEqual(d, 0.45, accuracy: 1e-4)
        }
        let o = try await FaceMatching.runScan(frames: frames, files: files, measurements: measurements, look: DEFAULT_LOOK)
        print("scan: \(o.verdict) | \(o.numbers.joined(separator: " | ")) | \(o.checks.map { "\($0.ok ? "✓" : "✗") \($0.label): \($0.detail)" }.joined(separator: " | "))")
        XCTAssertTrue(o.canUse, o.verdict)
        XCTAssertTrue(o.baked, "the texture from the scan's views, not the front photo's")
        XCTAssertTrue(o.numbers.last?.hasSuffix("the texture from 3 views") == true, o.numbers.last ?? "")
        XCTAssertEqual(o.checks.count, 6, "the profile is checked too")
        let profile = try XCTUnwrap(o.checks.first { $0.label.hasPrefix("Profile") })
        XCTAssertTrue(profile.ok, profile.detail)
        XCTAssertEqual(o.layer.w, 2048)
    }

    func testAPhotoWithNoFaceIsRefused() async throws {
        let blank = UIGraphicsImageRenderer(size: CGSize(width: 240, height: 240)).image { c in UIColor.gray.setFill(); c.fill(CGRect(x: 0, y: 0, width: 240, height: 240)) }
        let files = try PersonFiles.load()
        do {
            _ = try await FaceMatching.run(photo: SendableImage(cg: try XCTUnwrap(blank.upright(maxSide: 1920))), files: files, measurements: Measurements.defaultsForBody, look: DEFAULT_LOOK)
            XCTFail("matched a photo with no face")
        } catch let r as MatchRefused {
            XCTAssertEqual(r.message, "No face found: use a clear, front-facing photo of one face.")
        }
    }

    func testTheFaceIsKeptSealedOnThisPhoneAndDeleted() throws {
        FaceStore.delete()
        var layer = RGBAImage(w: 8, h: 8)
        for i in 0..<64 { layer.data.replaceSubrange((i * 4)..<(i * 4 + 4), with: [UInt8(i * 3), 200, UInt8(255 - i), UInt8(i * 4 % 256)]) }
        let exact = ExactFace(ids: [3, 70000, 9], dx: [0.0123, -0.004, 0.001], dz: [-0.00001, 0, -0.002], dy: [0, 0, 0])
        let weights = ["nose-trans-forward": 0.25, "head-trans-up": -0.4]
        try FaceStore.save(layer: layer, exact: exact, weights: weights)
        XCTAssertEqual(FaceStore.loadWeights(), weights, "the matched slider values, for Reset")
        XCTAssertNil(try Data(contentsOf: FaceStore.weightsURL()).range(of: Data("nose".utf8)), "sealed too")
        let sealed = try Data(contentsOf: FaceStore.textureURL())
        XCTAssertNil(sealed.range(of: Data(layer.data.prefix(16))), "no plain pixels in the file")
        XCTAssertNil(sealed.range(of: Data([0x89, 0x50, 0x4e, 0x47])), "no image in the file")
        let values = try FaceStore.dir.resourceValues(forKeys: [.isExcludedFromBackupKey])
        XCTAssertEqual(values.isExcludedFromBackup, true, "not in backups")
        let back = try XCTUnwrap(FaceStore.load())
        XCTAssertEqual(back.layer, layer)
        XCTAssertEqual(back.exact.ids, exact.ids)
        for (a, b) in zip(back.exact.dx, exact.dx) { XCTAssertEqual(a, b, accuracy: 1e-5) }
        FaceStore.delete()
        XCTAssertNil(FaceStore.load(), "Delete face removes it")
        XCTAssertFalse(FileManager.default.fileExists(atPath: FaceStore.shapeURL().path), "and its 1:1 shape")
        XCTAssertFalse(FileManager.default.fileExists(atPath: FaceStore.weightsURL().path), "and its slider values")
    }

    /// A face kept by 1.4.0 (zlib, no slider values) still opens.
    func testAFaceKeptByAnOlderVersionStillOpens() throws {
        FaceStore.delete()
        var layer = RGBAImage(w: 4, h: 4)
        for i in 0..<64 { layer.data[i] = UInt8(i * 3) }
        let exact = ExactFace(ids: [3], dx: [0.01], dz: [0.02], dy: [0])
        try FaceStore.save(layer: layer, exact: exact)
        var old = Data()
        for v in [UInt32(4), UInt32(4)] { withUnsafeBytes(of: v.littleEndian) { old.append(contentsOf: $0) } }
        old += try (Data(layer.data) as NSData).compressed(using: .zlib) as Data
        try FaceStore.seal(old, FaceStore.record).write(to: FaceStore.textureURL())
        try FileManager.default.removeItem(at: FaceStore.weightsURL())
        XCTAssertEqual(FaceStore.load()?.layer, layer)
        XCTAssertNil(FaceStore.loadWeights())
        FaceStore.delete()
    }

    /// Reset goes back to the matched face (story 9.8), and a deleted face's skin is not kept in memory.
    @MainActor func testTheMatchedValuesAreKeptForResetAndLetGo() throws {
        let person = PersonModel(), exact = ExactFace(ids: [3], dx: [0.01], dz: [0.02], dy: [0])
        try person.keep(layer: RGBAImage(w: 8, h: 8), exact: exact, weights: ["nose-hump-incr": 0.5])
        XCTAssertEqual(person.matched, ["nose-hump-incr": 0.5])
        let id = person.version
        var made = 0
        func skin(_ look: String = "skin-female #ffffffff") -> RGBAImage { WornSkin.shared.skin(face: id, look) { made += 1; return RGBAImage(w: 2, h: 2) } }
        _ = skin(); _ = skin()
        XCTAssertEqual(made, 1, "laid once while nothing about it changes")
        _ = skin("skin-female #c08060ff")
        XCTAssertEqual(made, 2, "another skin colour is laid again")
        person.forget()
        XCTAssertNil(person.matched)
        _ = skin(); _ = skin()
        XCTAssertEqual(made, 4, "a deleted face's skin is not kept")
    }
}

extension Measurements {
    /// The class notes' size 8, the measurements the body is shaped to.
    static var defaultsForBody: [String: Double] { Dictionary(uniqueKeysWithValues: SHAPED.map { ($0, Measurements.defaults[$0]) }) }
}
