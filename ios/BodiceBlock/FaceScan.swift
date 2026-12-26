// The TrueDepth face scan (story 9.8). ARKit measures the face with the Face ID camera; the scan keeps a front view and
// two side views. The front view is matched as a photo, with each face point's depth read from the measured face (the
// web's headDepth and profileTargets), so the 1:1 warp has a measured profile. The face texture comes from the three
// views, lined up in 3D on the face points and evened out with ARKit's light estimate. Frames live in memory only
// while the scan is made and matched.
import UIKit
import ARKit
import RealityKit
import Accelerate
import AVFoundation
import simd
import BodiceKit
import FaceKit

/// A unit vector (or the vector itself when it has no length).
private func unit3(_ v: SIMD3<Double>) -> SIMD3<Double> { let l = (v.x * v.x + v.y * v.y + v.z * v.z).squareRoot(); return l > 0 ? v / l : v }

/// A kept view: the sensor's image and what ARKit measured with it.
struct ScanFrame: Sendable {
    let native: RGBAImage
    let camera: simd_float4x4
    let intrinsics: simd_float3x3
    let anchor: simd_float4x4
    let vertices: [SIMD3<Float>]
    let triangles: [UInt32]
    let sh: [Float]
    let yaw: Double

    private static func d3(_ v: SIMD4<Float>) -> SIMD3<Double> { SIMD3(Double(v.x), Double(v.y), Double(v.z)) }
    private static func f4(_ v: SIMD3<Double>) -> SIMD4<Float> { SIMD4(Float(v.x), Float(v.y), Float(v.z), 1) }
    /// A point of the face's anchor space in world space.
    func world(_ p: SIMD3<Double>) -> SIMD3<Double> { Self.d3(anchor * Self.f4(p)) }
    /// A world point in the sensor's image (pixels) and its depth in front of the camera (metres). ARKit's camera: x
    /// right, y up, z backwards; the image: y down.
    func project(_ w: SIMD3<Double>) -> (P2, Double) {
        let c = camera.inverse * Self.f4(w), depth = Double(-c.z)
        let fx = Double(intrinsics[0][0]), fy = Double(intrinsics[1][1]), ox = Double(intrinsics[2][0]), oy = Double(intrinsics[2][1])
        return (P2(fx * Double(c.x) / depth + ox, fy * Double(-c.y) / depth + oy), depth)
    }
    /// A sensor pixel at a depth (metres), back in the face's anchor space.
    func unproject(_ p: P2, depth: Double) -> SIMD3<Double> {
        let fx = Double(intrinsics[0][0]), fy = Double(intrinsics[1][1]), ox = Double(intrinsics[2][0]), oy = Double(intrinsics[2][1])
        let c = SIMD3((p.x - ox) / fx * depth, -(p.y - oy) / fy * depth, -depth)
        return Self.d3(anchor.inverse * (camera * Self.f4(c)))
    }
    /// The camera's position in the face's anchor space.
    var cameraInAnchor: SIMD3<Double> { Self.d3(anchor.inverse * camera.columns.3) }
    /// A direction of the face's anchor space in world space.
    func worldDirection(_ v: SIMD3<Double>) -> SIMD3<Double> { Self.d3(anchor * SIMD4(Float(v.x), Float(v.y), Float(v.z), 0)) }
}

/// A view made upright: the turn that makes the face upright, the image, and its face points (pixels) and hair.
struct UprightView: Sendable {
    let frame: ScanFrame
    let turn: Int
    let image: RGBAImage
    let face: FoundFace
    let hair: HairMask?
    var points: [P2] { face.points.map { P2($0[0] * Double(image.w), $0[1] * Double(image.h)) } }
}

extension FaceMatching {
    /// The sensor's image turned until MediaPipe finds one upright face (the camera's image is sideways in portrait).
    static func upright(_ f: ScanFrame, hair: Bool, detector: FaceDetector) async throws -> UprightView? {
        for k in [3, 1, 0, 2] {
            let img = f.native.turned(k)
            guard let cg = img.cgImage else { continue }
            let det = try await detector.detect(SendableImage(cg: cg), hair: hair)
            guard det.faces.count == 1 else { continue }
            let pts = det.faces[0].points.map { P2($0[0] * Double(img.w), $0[1] * Double(img.h)) }
            if abs(headPose(pts, nil).roll) < 35 { return UprightView(frame: f, turn: k, image: img, face: det.faces[0], hair: det.hair) }
        }
        return nil
    }

    /// The measured face's depth at the face points `pts` of an upright view (pixels of a copy `w` wide): in those
    /// pixels (`metres` false, for profileTargets) or in metres (for lining the head up in 3D).
    static func measuredDepth(_ v: UprightView, width w: Int, _ pts: [P2], _ eyes: [P2], metres: Bool) -> [Double?] {
        let f = v.frame, s = Double(w) / Double(v.image.w)
        var X: [Double] = [], Y: [Double] = [], Z: [Double] = []
        for p in f.vertices {
            let (q, d) = f.project(f.world(SIMD3(Double(p.x), Double(p.y), Double(p.z))))
            let u = turnedPoint(q, v.turn, f.native.w, f.native.h)
            X.append(u.x * s); Y.append(u.y * s); Z.append(d)
        }
        if Z.isEmpty { return Array(repeating: nil, count: pts.count) } // ARKit gave no face mesh
        if !metres {
            let z0 = Z.sorted()[Z.count / 2], focal = Double(f.intrinsics[0][0]) * s
            Z = Z.map { $0 * focal / z0 } // a depth in pixels at the face's distance, as the image's own
        }
        return depthAtPoints(X: X, Y: Y, Z: Z, indices: f.triangles, pts: pts, eyes: eyes).depth
    }

    /// Match a scan: its front view as a photo, with the measured profile, and a face texture from all its views.
    static func runScan(frames: [ScanFrame], files: PersonFiles, measurements: [String: Double], look: Look, detector: FaceDetector = .shared) async throws -> MatchOutcome {
        guard let first = frames.first, let front = try await upright(first, hair: true, detector: detector) else {
            throw MatchRefused(message: "No face found: look straight at the camera, in even light, and scan again.")
        }
        var views = [front]
        for f in frames.dropFirst() { if let v = try await upright(f, hair: false, detector: detector) { views.append(v) } }
        let (w, h) = shownSize(front.image.w, front.image.h)
        let pts = front.face.points.map { P2($0[0] * Double(w), $0[1] * Double(h)) }
        let first468 = Array(pts.prefix(468)), eyes = pts.count > 473 ? [pts[468], pts[473]] : [pts[33], pts[263]]
        let depthPx = measuredDepth(front, width: w, first468, eyes, metres: false)
        let depthM = measuredDepth(front, width: w, first468, eyes, metres: true)
        let ids468 = Array(files.faceIds.prefix(468)), allViews = views, sShown = Double(w) / Double(front.image.w)
        let skinFor: @Sendable (String) -> RGBAImage = { files.textures["skin-\($0)"] ?? RGBAImage(w: 1, h: 1, data: [255, 255, 255, 255]) }
        let bakeOverride: @Sendable ([Float], Look) -> (RGBAImage, ScanSurface?)? = { pos, matched in
            // the warped head lined up in 3D on the front view's measured face points
            var av: [V3] = [], scan: [V3] = []
            for (i, d) in depthM.enumerated() {
                guard let d, i < ids468.count else { continue }
                let up = P2(first468[i].x / sShown, first468[i].y / sShown)
                let native = turnedPoint(up, 4 - front.turn, front.image.w, front.image.h)
                scan.append(front.frame.unproject(native, depth: d))
                let v = ids468[i]
                av.append(V3(Double(pos[v * 3]), Double(pos[v * 3 + 1]), Double(pos[v * 3 + 2])))
            }
            guard av.count >= 100 else { return nil }
            let T = similarity3(av, scan)
            var err = 0.0
            for (a, b) in zip(av, scan) { let d = T.apply(a) - b; err += (d.x * d.x + d.y * d.y + d.z * d.z).squareRoot() }
            guard err / Double(av.count) < 0.006 else { return nil } // more than 6 mm off: keep the front view's bake
            func toAvatar(_ q: V3) -> V3 { let u = (q - T.t) / T.s; return T.r0 * u.x + T.r1 * u.y + T.r2 * u.z }
            let a = files.avatar, nrm = normals(pos, a.indices)
            var faceNormals: [V3] = []
            for v in ids468 { faceNormals.append(V3(Double(nrm[v * 3]), Double(nrm[v * 3 + 1]), Double(nrm[v * 3 + 2]))) }
            let bakeViewsList: [BakeView] = allViews.map { view in
                let f = view.frame, img = view.image, vp = view.points, camAv = toAvatar(f.cameraInAnchor)
                let tris = faceTriangles(vp), soft = feather(triMask(vp, tris, img.w, img.h), img.w, img.h, Int(jsRound(Double(img.w) / 60)))
                var shade: ((V3) -> V3)? = nil
                if f.sh.count >= 27 {
                    let world = { (n: V3) -> V3 in unit3(f.worldDirection(T.rotate(n))) }
                    var mean = V3(0, 0, 0)
                    for n in faceNormals { mean += shIrradiance(f.sh, world(n)) / Double(faceNormals.count) }
                    if mean.x > 0 && mean.y > 0 && mean.z > 0 { shade = { n in shIrradiance(f.sh, world(n)) / mean } }
                }
                return BakeView(image: img, alpha: soft,
                                project: { p in turnedPoint(f.project(f.world(T.apply(p))).0, view.turn, f.native.w, f.native.h) },
                                toCamera: { p in unit3(camAv - p) }, shade: shade)
            }
            let baked = bakeViews(bakeViewsList, renderPositions(a, pos), renderPositions(a, nrm), a.renderUV, a.renderTri, 2048, 2048)
            // the scanned surface in the avatar's frame, for the denser head (story 9.9)
            var points: [Float] = []
            for v in front.frame.vertices { let q = toAvatar(SIMD3(Double(v.x), Double(v.y), Double(v.z))); points += [Float(q.x), Float(q.y), Float(q.z)] }
            let anchors = ids468.flatMap { [pos[$0 * 3], pos[$0 * 3 + 1], pos[$0 * 3 + 2]] }
            return (faceLayer(baked: baked, skin: skinFor(matched.sex), skinColour: matched.skin),
                    ScanSurface(points: points, tri: front.frame.triangles, anchors: anchors))
        }
        guard let cg = front.image.cgImage else { throw MatchRefused(message: "The scan could not be read.") }
        let measured = depthPx.compactMap { $0 }.count
        var o = try await run(photo: SendableImage(cg: cg), files: files, measurements: measurements, look: look, detector: detector,
                              given: front.face, hairMask: front.hair, depthPx: depthPx, bakeOverride: bakeOverride)
        o.numbers.append("Scan: measured depth at \(measured) of 468 face points; the texture from \(views.count) views")
        return o
    }
}

/// The scan with the Face ID camera: the camera's view with a guide; it keeps a front view and a view from each side.
/// It is the session's delegate, so errors, interruptions and poor tracking are said plainly (story 9.10).
@MainActor @Observable
final class FaceScanner: NSObject, @preconcurrency ARSessionDelegate {
    var message = "Look at the camera"
    /// The head's turn now (degrees, + to the right), for the guide arrow; nil while no face is tracked.
    private(set) var yaw: Double?
    private(set) var failed = false
    private(set) var front: ScanFrame?
    private(set) var left: ScanFrame?
    private(set) var right: ScanFrame?
    var done: Bool { front != nil && left != nil && right != nil }
    @ObservationIgnored private weak var view: ARView?
    @ObservationIgnored private var gate = ScanGate()
    @ObservationIgnored private var lastLook = Date.distantPast

    static var isSupported: Bool { ARFaceTrackingConfiguration.isSupported }

    /// Camera access, asked for first: a session run without it shows a black screen.
    static func cameraAllowed() async -> Bool {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: return true
        case .notDetermined: return await AVCaptureDevice.requestAccess(for: .video)
        default: return false
        }
    }

    func attach(_ view: ARView) { self.view = view }

    /// Start (or restart) the session once the camera is allowed and the view is on screen.
    func start() async {
        guard let view else { return }
        failed = false
        guard await Self.cameraAllowed() else {
            failed = true
            message = "Camera access is off for this app: turn it on in Settings › Apps, this app, Camera, then scan again."
            return
        }
        let config = ARFaceTrackingConfiguration()
        config.isLightEstimationEnabled = true
        view.session.delegate = self
        view.session.run(config, options: [.resetTracking, .removeExistingAnchors])
        message = "Look straight at the camera, head level"
    }

    func stop() { view?.session.pause() }

    /// The kept views, front first; the scanner lets them go.
    func take() -> [ScanFrame] {
        let out = [front, left, right].compactMap { $0 }
        front = nil; left = nil; right = nil; gate = ScanGate()
        return out
    }

    // ARKit calls the delegate on the main queue (no delegate queue is set), so these run on the main actor.
    /// Every frame comes here; a look every 1/15 s is enough.
    func session(_ session: ARSession, didUpdate frame: ARFrame) { look(frame) }
    func session(_ session: ARSession, didFailWithError error: any Error) {
        failed = true; message = "The camera stopped (\(error.localizedDescription)). Tap Try again."
    }
    func sessionWasInterrupted(_ session: ARSession) { message = "The camera was interrupted: come back to this screen to go on." }
    func sessionInterruptionEnded(_ session: ARSession) { Task { await start() } }
    func session(_ session: ARSession, cameraDidChangeTrackingState camera: ARCamera) {
        if case .limited(let why) = camera.trackingState {
            message = why == .insufficientFeatures ? "Move into brighter, even light" : "Hold the phone still"
        }
    }

    private func look(_ frame: ARFrame) {
        guard !done, !failed, frame.timestamp.isFinite, Date().timeIntervalSince(lastLook) > 1.0 / 15 else { return }
        lastLook = Date()
        guard let face = frame.anchors.compactMap({ $0 as? ARFaceAnchor }).first, face.isTracked else {
            yaw = nil; message = "Look at the camera: your whole face in view"
            return
        }
        let rel = frame.camera.transform.inverse * face.transform
        let ahead = SIMD3<Float>(rel.columns.2.x, rel.columns.2.y, rel.columns.2.z) // the face's front, in the camera's frame
        let y = Double(atan2(ahead.x, ahead.z)) * 180 / .pi, pitch = Double(asin(max(-1, min(1, ahead.y)))) * 180 / .pi
        yaw = y
        switch gate.step(yaw: y, pitch: pitch, haveFront: front != nil, haveLeft: left != nil, haveRight: right != nil) {
        case .front: front = keep(frame, face, y)
        case .left: left = keep(frame, face, y)
        case .right: right = keep(frame, face, y)
        case .wait: break
        }
        if failed { return }
        message = front == nil ? "Look straight at the camera, head level"
            : left == nil && right == nil ? "Now turn your head slowly to one side, then the other"
            : !done ? "Now turn slowly the other way" : "Done"
    }

    private func keep(_ frame: ARFrame, _ face: ARFaceAnchor, _ yaw: Double) -> ScanFrame? {
        guard let rgba = Self.rgba(frame.capturedImage) else {
            failed = true; message = "Could not read the camera image. Tap Try again."
            return nil
        }
        let sh: [Float] = (frame.lightEstimate as? ARDirectionalLightEstimate).map { est in
            est.sphericalHarmonicsCoefficients.withUnsafeBytes { Array($0.bindMemory(to: Float.self)) }
        } ?? []
        return ScanFrame(native: rgba, camera: frame.camera.transform, intrinsics: frame.camera.intrinsics, anchor: face.transform,
                         vertices: Array(face.geometry.vertices), triangles: face.geometry.triangleIndices.map { UInt32(UInt16(bitPattern: $0)) },
                         sh: sh, yaw: yaw)
    }

    /// The camera's YUV 4:2:0 image as RGBA, with Accelerate (full-range BT.601, as ARKit gives it).
    nonisolated static func rgba(_ buffer: CVPixelBuffer) -> RGBAImage? {
        guard CVPixelBufferGetPlaneCount(buffer) == 2 else { return nil }
        CVPixelBufferLockBaseAddress(buffer, .readOnly)
        defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
        let w = CVPixelBufferGetWidthOfPlane(buffer, 0), h = CVPixelBufferGetHeightOfPlane(buffer, 0)
        guard w > 0, h > 0, let yBase = CVPixelBufferGetBaseAddressOfPlane(buffer, 0), let cBase = CVPixelBufferGetBaseAddressOfPlane(buffer, 1) else { return nil }
        var yp = vImage_Buffer(data: yBase, height: vImagePixelCount(h), width: vImagePixelCount(w), rowBytes: CVPixelBufferGetBytesPerRowOfPlane(buffer, 0))
        var cp = vImage_Buffer(data: cBase, height: vImagePixelCount(h / 2), width: vImagePixelCount(w / 2), rowBytes: CVPixelBufferGetBytesPerRowOfPlane(buffer, 1))
        var out = [UInt8](repeating: 0, count: w * h * 4)
        var range = vImage_YpCbCrPixelRange(Yp_bias: 0, CbCr_bias: 128, YpRangeMax: 255, CbCrRangeMax: 255, YpMax: 255, YpMin: 0, CbCrMax: 255, CbCrMin: 0)
        var info = vImage_YpCbCrToARGB()
        var bt601 = vImage_YpCbCrToARGBMatrix(Yp: 1, Cr_R: 1.402, Cr_G: -0.7141363, Cb_G: -0.3441363, Cb_B: 1.772) // ITU-R BT.601
        guard vImageConvert_YpCbCrToARGB_GenerateConversion(&bt601, &range, &info, kvImage420Yp8_CbCr8, kvImageARGB8888, vImage_Flags(kvImageNoFlags)) == kvImageNoError else { return nil }
        let ok = out.withUnsafeMutableBytes { raw -> Bool in
            var dst = vImage_Buffer(data: raw.baseAddress, height: vImagePixelCount(h), width: vImagePixelCount(w), rowBytes: w * 4)
            let map: [UInt8] = [1, 2, 3, 0] // ARGB in memory as RGBA
            return vImageConvert_420Yp8_CbCr8ToARGB8888(&yp, &cp, &dst, &info, map, 255, vImage_Flags(kvImageNoFlags)) == kvImageNoError
        }
        return ok ? RGBAImage(w: w, h: h, data: out) : nil
    }
}
