// Match my face in the simulator, against the web (story 9.7). CI renders the test face with the web's own code (the
// avatar, never a real person) and records the web's MediaPipe points and answers (scripts/ios-face-web.mjs, folder in
// TEST_RUNNER_WEB_FACE_DIR). Here: the iPhone's MediaPipe finds the same points; the iPhone's pipeline on the web's
// points gives the web's answer; on its own points it is 1:1 with every check passed; the face is kept sealed.
import XCTest
import UIKit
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
        try FaceStore.save(layer: layer, exact: exact)
        let sealed = try Data(contentsOf: FaceStore.textureURL)
        XCTAssertNil(sealed.range(of: Data(layer.data.prefix(16))), "no plain pixels in the file")
        XCTAssertNil(sealed.range(of: Data([0x89, 0x50, 0x4e, 0x47])), "no image in the file")
        let values = try FaceStore.dir.resourceValues(forKeys: [.isExcludedFromBackupKey])
        XCTAssertEqual(values.isExcludedFromBackup, true, "not in backups")
        let back = try XCTUnwrap(FaceStore.load())
        XCTAssertEqual(back.layer, layer)
        XCTAssertEqual(back.exact.ids, exact.ids)
        for (a, b) in zip(back.exact.dx, exact.dx) { XCTAssertEqual(a, b, accuracy: 1e-5) }
        XCTAssertNil(back.extras, "a face kept without extras has none")
        // story 9.9: the hair, eyes and scan kept with it, sealed, and deleted with it
        let extras = FaceExtras(hair: layer, hairId: "short03", eyes: layer, scan: ScanSurface(points: [0.1, 0.2, 0.3], tri: [0, 0, 0], anchors: [1, 2, 3]))
        try FaceStore.save(layer: layer, exact: exact, extras: extras)
        XCTAssertEqual(try XCTUnwrap(FaceStore.load()).extras, extras)
        XCTAssertNil(try Data(contentsOf: FaceStore.extrasURL).range(of: Data("BBX1".utf8)), "the extras are sealed")
        FaceStore.delete()
        XCTAssertNil(FaceStore.load(), "Delete face removes it")
        XCTAssertFalse(FileManager.default.fileExists(atPath: FaceStore.shapeURL.path), "and its 1:1 shape")
        XCTAssertFalse(FileManager.default.fileExists(atPath: FaceStore.extrasURL.path), "and its extras")
    }
}

extension Measurements {
    /// The class notes' size 8, the measurements the body is shaped to.
    static var defaultsForBody: [String: Double] { Dictionary(uniqueKeysWithValues: SHAPED.map { ($0, Measurements.defaults[$0]) }) }
}
