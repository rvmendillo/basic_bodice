// The TrueDepth face scan (story 9.8). ARKit measures the face with the Face ID camera; the scan keeps a front view and
// two side views. The front view is matched as a photo, with each face point's depth read from the measured face (the
// web's headDepth and profileTargets), so the 1:1 warp has a measured profile. The face texture comes from the three
// views, lined up in 3D on the face points and evened out with ARKit's light estimate. Frames live in memory only
// while the scan is made and matched.
import UIKit
import AVFoundation
import ARKit
import RealityKit
import CoreImage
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
        let bakeOverride: @Sendable ([Float], Look) -> RGBAImage? = { pos, matched in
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
            // more than 1 cm off: keep the front view's bake. A camera this near sees the face in perspective, which alone
            // puts the flat 1:1 head 3 to 5 mm off; what is left is taken up by each view's own face points, below.
            guard err / Double(av.count) < 0.01 else { return nil }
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
                let lined = { (p: V3) -> P2 in turnedPoint(f.project(f.world(T.apply(p))).0, view.turn, f.native.w, f.native.h) }
                // the face points this view sees squarely enough, where the line-up puts them and where the view has them
                var from: [P2] = [], to: [P2] = []
                for (i, v) in ids468.enumerated() where i < vp.count {
                    let p = V3(Double(pos[v * 3]), Double(pos[v * 3 + 1]), Double(pos[v * 3 + 2])), c = unit3(camAv - p), n = faceNormals[i]
                    if n.x * c.x + n.y * c.y + n.z * c.z > 0.35 { from.append(lined(p)); to.append(vp[i]) }
                }
                let xs = vp.map(\.x), snap = PointSnap(from: from, to: to, reach: 0.05 * ((xs.max() ?? 1) - (xs.min() ?? 0)))
                return BakeView(image: img, alpha: soft, project: { p in snap.apply(lined(p)) },
                                toCamera: { p in unit3(camAv - p) }, shade: shade,
                                distance: { p in let d = camAv - p; return (d.x * d.x + d.y * d.y + d.z * d.z).squareRoot() })
            }
            let baked = bakeViews(bakeViewsList, renderPositions(a, pos), renderPositions(a, nrm), a.renderUV, a.renderTri, 2048, 2048)
            return faceLayer(baked: baked, skin: skinFor(matched.sex), skinColour: matched.skin)
        }
        guard let cg = front.image.cgImage else { throw MatchRefused(message: "The scan could not be read.") }
        let measured = depthPx.compactMap { $0 }.count
        var o = try await run(photo: SendableImage(cg: cg), files: files, measurements: measurements, look: look, detector: detector,
                              given: front.face, hairMask: front.hair, depthPx: depthPx, bakeOverride: bakeOverride)
        let sides = o.baked && views.count > 1 ? "the texture from \(views.count) views" : "the texture from the front view only (the side views could not be used)"
        o.numbers.append("Scan: measured depth at \(measured) of 468 face points; \(sides)")
        return o
    }
}

/// The scan with the Face ID camera: the camera's view with a guide; it keeps a front view and a view from each side.
@MainActor @Observable
final class FaceScanner {
    var message = "Look at the camera"
    private(set) var front: ScanFrame?
    private(set) var left: ScanFrame?
    private(set) var right: ScanFrame?
    var done: Bool { front != nil && left != nil && right != nil }
    @ObservationIgnored private weak var view: ARView?
    @ObservationIgnored private var task: Task<Void, Never>?
    @ObservationIgnored private let context = CIContext()

    static var isSupported: Bool { ARFaceTrackingConfiguration.isSupported }

    func start(_ view: ARView) {
        self.view = view
        let config = ARFaceTrackingConfiguration()
        config.isLightEstimationEnabled = true
        view.session.run(config, options: [.resetTracking, .removeExistingAnchors])
        task = Task { @MainActor [weak self] in
            while !Task.isCancelled {
                guard let self else { return }
                self.poll()
                if self.done { return }
                try? await Task.sleep(for: .milliseconds(120))
            }
        }
    }

    func stop() {
        task?.cancel()
        view?.session.pause()
    }

    /// The kept views, front first; the scanner lets them go.
    func take() -> [ScanFrame] {
        let out = [front, left, right].compactMap { $0 }
        front = nil; left = nil; right = nil
        return out
    }

    private func poll() {
        guard let frame = view?.session.currentFrame, let face = frame.anchors.compactMap({ $0 as? ARFaceAnchor }).first, face.isTracked else {
            let access = AVCaptureDevice.authorizationStatus(for: .video)
            message = access == .denied || access == .restricted ? "Bodice Block cannot use the camera. Allow it in Settings › Apps › Bodice Block › Camera, then scan again." : "Look at the camera"
            return
        }
        // the camera's axis in the face's space, not the face's in the camera's: ARKit's camera x runs along the phone's
        // long side, so there a turn of the head in portrait reads as a nod
        let axis = face.transform.inverse * frame.camera.transform.columns.2
        let (yaw, pitch) = headTurn(cameraAxis: V3(Double(axis.x), Double(axis.y), Double(axis.z)))
        if front == nil {
            message = "Look straight at the camera, head level"
            if abs(yaw) < 6 && abs(pitch) < 12 { front = keep(frame, face, yaw) }
        } else if left == nil || right == nil {
            message = left == nil && right == nil ? "Now turn your head slowly to one side, then the other" : "Now turn slowly the other way"
            if yaw < -18 && yaw > -40 && left == nil { left = keep(frame, face, yaw) }
            if yaw > 18 && yaw < 40 && right == nil { right = keep(frame, face, yaw) }
        } else {
            message = "Done"
        }
    }

    private func keep(_ frame: ARFrame, _ face: ARFaceAnchor, _ yaw: Double) -> ScanFrame? {
        let image = CIImage(cvPixelBuffer: frame.capturedImage)
        guard let cg = context.createCGImage(image, from: image.extent), let rgba = RGBAImage(cg) else { return nil }
        let sh: [Float] = (frame.lightEstimate as? ARDirectionalLightEstimate).map { est in
            est.sphericalHarmonicsCoefficients.withUnsafeBytes { Array($0.bindMemory(to: Float.self)) }
        } ?? []
        return ScanFrame(native: rgba, camera: frame.camera.transform, intrinsics: frame.camera.intrinsics, anchor: face.transform,
                         vertices: Array(face.geometry.vertices), triangles: face.geometry.triangleIndices.map { UInt32(UInt16(bitPattern: $0)) },
                         sh: sh, yaw: yaw)
    }
}
