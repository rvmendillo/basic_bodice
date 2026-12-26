// Match my face on the iPhone, in the web's order (js/facematch.js matchFaceNow, story 9.7): the photo's face points and
// hair (MediaPipe, FaceDetector), the 30-change fit and the checker, the colours and hairstyle, the head warped 1:1 onto
// the photo's points and its geometry checks, the face from the photo baked onto the skin, and the pixel likeness of the
// person wearing it. The photo is used here and let go: never stored, sent or logged.
import UIKit
import BodiceKit
import FaceKit

/// What a match gives: the look and shape to use, and the report.
struct MatchOutcome: Sendable {
    let look: Look
    let exact: ExactFace
    let layer: RGBAImage
    /// The hair and eyes from the photo and the scanned surface (story 9.9).
    let extras: FaceExtras
    let verdict: String
    var numbers: [String]
    let checks: [FaceCheck]
    let hints: String
    /// The photo with the face points found (green) and the matched face (orange).
    let overlay: RGBAImage
    var canUse: Bool { verdict != "Poor" }
    // for the tests: the photo's points (pixels of the shown size), the fit, and the likeness
    let points: [P2]
    let rawPoints: [[Double]]
    let matrix: [Double]?
    let fit: FitResult
    let likeness: Double?
    let weights: [String: Double]
}

/// A photo that cannot be matched, with the web's message.
struct MatchRefused: Error, LocalizedError { let message: String; var errorDescription: String? { message } }

enum FaceMatching {
    static let hintsNote = "Off is the average distance between the photo's face points and the matched face, as a share of the distance between the eyes. Pixel likeness compares the 3D face with the photo, 100% being the same. 1:1 is the front view: depth comes from one photo, so the profile is estimated, and the light differs, so pixel likeness is never a literal 100%."

    static func pct(_ x: Double) -> String { "\(jsToFixed(x * 100, 1))%" }

    /// The shown copy's size: at most 720 pixels on the longer side (the web's canvas).
    static func shownSize(_ w: Int, _ h: Int) -> (Int, Int) {
        let k = min(1, 720 / Double(max(w, h)))
        return (Int(jsRound(Double(w) * k)), Int(jsRound(Double(h) * k)))
    }

    /// Match the face in `photo` (upright). `points`: the photo's face points to use instead of finding them (the web's,
    /// for the parity test); otherwise MediaPipe finds them.
    static func run(photo: SendableImage, files: PersonFiles, measurements: [String: Double], look: Look,
                    detector: FaceDetector = .shared, given: FoundFace? = nil, hairMask: HairMask? = nil,
                    depthPx: [Double?]? = nil, bakeOverride: (@Sendable ([Float], Look) -> (RGBAImage, ScanSurface?)?)? = nil) async throws -> MatchOutcome {
        let full = photo.cg
        let (w, h) = shownSize(full.width, full.height)
        guard let px = RGBAImage(full, width: w, height: h) else { throw MatchRefused(message: "The photo could not be read.") }
        let found: FoundFace, hair: HairMask?
        if let given {
            found = given; hair = hairMask
        } else {
            let det = try await detector.detect(photo, hair: true)
            if det.faces.count != 1 {
                throw MatchRefused(message: det.faces.isEmpty ? "No face found: use a clear, front-facing photo of one face." : "More than one face: use a photo of one face.")
            }
            found = det.faces[0]; hair = det.hair
        }
        let pts = found.points.map { P2($0[0] * Double(w), $0[1] * Double(h)) }
        let pose = headPose(pts, found.matrix), worst = max(abs(pose.yaw), abs(pose.pitch), abs(pose.roll))
        if worst > MAX_TURN {
            throw MatchRefused(message: "The face is turned or tilted (\(Int(jsRound(worst)))°): face the camera, head level, and try again.")
        }
        // the face texture comes from the photo at up to 2048 pixels (story 9.8: sharper than the web's 720-pixel copy)
        let k2 = min(1, 2048 / Double(max(full.width, full.height)))
        // a scan bakes from its own views: no 2048 copy of the front view
        let hi = RGBAImage(full, width: Int(jsRound(Double(full.width) * k2)), height: Int(jsRound(Double(full.height) * k2)))
        let maths = try await Task.detached(priority: .userInitiated) { () -> Maths in
            try fitAndWarp(files: files, measurements: measurements, look: look, px: px, pts: pts, found: found, hair: hair, hi: hi, depthPx: depthPx, bakeOverride: bakeOverride)
        }.value
        // the pixel check: the person wearing the face, rendered front on, its points found again (nil if not found)
        var likeness: Double? = nil
        if let render = maths.render.cgImage, let again = try? await detector.detect(SendableImage(cg: render), hair: false), again.faces.count == 1 {
            let rp = again.faces[0].points.map { P2($0[0] * Double(maths.render.w), $0[1] * Double(maths.render.h)) }
            likeness = await Task.detached(priority: .userInitiated) { pixelLikeness(render: maths.render, renderPoints: rp, photo: px, pts: pts, tris: maths.tris) }.value
        }
        let r = maths.fit, checks = maths.checks
        let numbers = [
            "Before matching: \(pct(r.before)) off",
            "After matching: \(pct(r.after)) off (Good is under \(pct(GOOD)))",
            "By part: \(r.regions.map { "\($0.name) \(pct($0.error))" }.joined(separator: ", "))",
            likeness.map { "Pixel likeness of the 3D face to the photo: \(Int(jsRound($0 * 100)))% (SSIM)" } ?? "Pixel likeness: could not be measured",
            "1:1 shape: \(checks[0].detail) (every face point where the photo has it)",
            maths.hairNote,
            "Head turn: \(Int(jsRound(abs(r.pose.yaw))))°, tilt \(Int(jsRound(abs(r.pose.roll))))°",
        ]
        return MatchOutcome(look: maths.look, exact: maths.exact, layer: maths.layer, extras: maths.extras, verdict: r.verdict, numbers: numbers, checks: checks,
                            hints: (r.hints + [hintsNote]).joined(separator: " "), overlay: maths.overlay, points: pts, rawPoints: found.points,
                            matrix: found.matrix, fit: r, likeness: likeness, weights: maths.weights)
    }

    struct Maths: Sendable {
        let fit: FitResult, look: Look, weights: [String: Double], exact: ExactFace, checks: [FaceCheck], layer: RGBAImage, extras: FaceExtras
        let tris: [[Int]], render: RGBAImage, overlay: RGBAImage, hairNote: String
    }

    /// The maths of a match, off the main thread (js/facematch.js, in its order).
    static func fitAndWarp(files: PersonFiles, measurements: [String: Double], look: Look, px: RGBAImage, pts: [P2], found: FoundFace, hair: HairMask?, hi: RGBAImage? = nil,
                           depthPx: [Double?]? = nil, bakeOverride: (@Sendable ([Float], Look) -> (RGBAImage, ScanSurface?)?)? = nil) throws -> Maths {
        let a = files.avatar, ids = files.faceIds, w = px.w, h = px.h
        let base = morph(a, solveWeights(a, measurements, look.sex), sex: look.sex), P0 = frontOf(base, ids)
        // the face's shape and the photo's expression fitted together (story 10.9): a smile or an open mouth goes into
        // the expression shapes, not into the face changes or the 1:1 warp
        let exprShapes = files.shapes.filter { s in EXPRESSION_FIT.contains { s.name.hasPrefix($0) } }
        let r = fitFace(points: pts, matrix: found.matrix, base: P0, deltas: faceDeltas(a, ids) + targetDeltas(exprShapes, ids), expressionFrom: a.face.count)
        var weights: [String: Double] = [:], expression: [String: Double] = [:]
        for (i, t) in a.face.enumerated() { weights[t.name] = jsRound(r.weights[i] * 1000) / 1000 }
        for (j, t) in exprShapes.enumerated() {
            let v = jsRound(r.weights[a.face.count + j] * 1000) / 1000
            if v > 0.1 { expression[t.name] = v } // a neutral face fits small noise: only a clear expression counts
        }
        let sampled = sampleLook(px.data, w, h, pts)
        var fields: [String: JSONValue] = [
            "sex": .string(look.sex), "hair": .string(look.hair), "hairColor": .string(look.hairColor), "skin": .string(look.skin),
            "eyes": .string(look.eyes), "fabric": .string(look.fabric), "face": .object(weights.mapValues { .number($0) }),
        ]
        fields["skin"] = sampled.skin.map { .string($0) } ?? .null // as the web: a colour not found is null, then the default
        fields["eyes"] = sampled.eyes.map { .string($0) } ?? .null
        if let c = sampled.hairColor { fields["hairColor"] = .string(c) }
        var hairNote = "Hairstyle: not found, kept as it is."
        var hairAlpha: [Float]? = nil
        if let hair {
            var small = [UInt8](repeating: 0, count: w * h) // the mask is the photo's full size; the points and pixels here are the shown size
            for y in 0..<h { for x in 0..<w { small[y * w + x] = hair.mask[min(hair.h - 1, (y * hair.h) / h) * hair.w + min(hair.w - 1, (x * hair.w) / w)] } }
            if let f = hairFeatures(small, w, h, pts) {
                hairAlpha = small.map { $0 > 127 ? 1 : 0 } // only for a hairstyle the photo showed
                let pick = pickHair(f)
                if let col = hairColour(px.data, small) { fields["hairColor"] = .string(col) }
                let sure = Int(jsRound(pick.confidence * 100))
                if pick.confidence >= 0.5 {
                    fields["hair"] = .string(pick.hair)
                    hairNote = "Hairstyle: \(hairstyleName(pick.hair) ?? pick.hair) (\(sure)% sure; change it in Customize)."
                } else { // too unsure to switch it: the user picks (story 10.9)
                    hairNote = "Hairstyle: not sure (best guess \(hairstyleName(pick.hair) ?? pick.hair), \(sure)%). Pick yours in Customize."
                }
            }
        }
        let matched = cleanLook(.object(fields))
        // 1:1: the fitted head warped so every face point (0…467, no irises) lands on the photo's, then checked
        let ids468 = Array(ids.prefix(468)), first = Array(pts.prefix(468))
        // warped from the face wearing the photo's expression, so the 1:1 offsets hold only the face's own shape
        let fitted = withShapes(morph(a, solveWeights(a, measurements, matched.sex), sex: matched.sex, face: matched.face), files.shapes, expression)
        let toModel = similarity(first, frontOf(fitted, ids468)), targets: [P2?] = first.map(toModel.apply)
        // a measured profile (story 9.8, the scan): each face point at its depth, as the web's free-server profile
        let depth: [Double?]? = depthPx.map { profileTargets($0, first, found.matrix, toModel.s, ids468.map { Double(fitted[$0 * 3 + 1]) }) }
        let exact = exactFace(fitted, a.indices, ids468, targets, depth: depth)
        let checks = faceChecks(fitted, applyExact(fitted, exact), a.indices, ids468, targets, depth)
        // the face itself, pixel for pixel, baked on the 1:1 shape and laid on the skin texture: from the photo at up to
        // 2048 pixels into a 2048 × 2048 face texture (story 9.8), the same points scaled to it
        let skin = files.textures["skin-\(matched.sex)"] ?? RGBAImage(w: 1, h: 1, data: [255, 255, 255, 255])
        let neutralPos = files.body(measurements, matched, exact: exact)
        // the photo is baked on the face as it was in the photo (its expression), then worn neutral
        let pos = withShapes(neutralPos, files.shapes, expression)
        let tris = faceTriangles(pts)
        let layer: RGBAImage
        var extras = FaceExtras()
        if let scanned = bakeOverride?(pos, matched) {
            layer = scanned.0 // the scan's views (story 9.8)
            extras.scan = scanned.1
        } else {
            let src = hi ?? px, size = hi == nil ? skin.w : 2048
            let srcPts = found.points.map { P2($0[0] * Double(src.w), $0[1] * Double(src.h)) }
            let cam = similarity(frontOf(pos, ids), srcPts)
            let soft = feather(triMask(srcPts, tris, src.w, src.h), src.w, src.h, Int(jsRound(Double(src.w) / 60)))
            let baked = bake(src, soft, renderPositions(a, pos), renderPositions(a, normals(pos, a.indices)), a.renderUV, a.renderTri, { cam.apply(P2($0.x, -$0.z)) }, size, size)
            layer = faceLayer(baked: baked, skin: skin, skinColour: matched.skin)
        }
        // the hair and the eyes from the photo (story 9.9), baked as the face is, onto their own textures
        let camPx = similarity(frontOf(pos, ids), pts)
        let projectPx: (V3) -> P2 = { camPx.apply(P2($0.x, -$0.z)) }
        if let alpha = hairAlpha, !matched.hair.isEmpty, let hp = files.hair(matched.hair) {
            let placed = placePart(hp.part, pos)
            let baked = bake(px, feather(alpha, w, h, 2), placed, normals(placed, hp.part.tri), hp.part.uv, hp.part.tri, projectPx, hp.texture.w, hp.texture.h)
            if let tex = photoPart(hp.texture, baked: baked, keepOutside: false) { extras.hair = tex; extras.hairId = matched.hair }
        }
        if let ep = files.parts["eyes"], let et = files.textures["eyes"] {
            let placed = placePart(ep, pos)
            let baked = bake(px, irisMask(pts, w, h), placed, normals(placed, ep.tri), ep.uv, ep.tri, projectPx, et.w, et.h)
            extras.eyes = photoPart(et, baked: baked, keepOutside: true)
            extras.eyesFor = matched.eyes
        }
        extras.face = matched.face // what Reset the face goes back to
        extras.expression = expression.isEmpty ? nil : expression
        // the person wearing it, front on, for the pixel check (no hair, as the web's check view)
        var bald = matched
        bald.hair = ""
        let wearing = PersonScene.make(files, measurements: measurements, look: bald, face: (layer, exact, nil), id: 0, skinShading: false, shapes: expression) // as in the photo
        let meshes: [RenderMesh] = wearing.meshes.map { $0.renderMesh }
        let render = renderMeshes(meshes, camera: faceCamera(pos), w: 768, h: 768)
        // the photo's points (green) and the matched face put back on the photo (orange)
        var overlay = px
        let back = similarity(r.model, pts)
        let green: [UInt8] = [0x34, 0xc7, 0x59], orange: [UInt8] = [0xff, 0x95, 0x00]
        let marks: [([P2], [UInt8])] = [(pts, green), (r.model.map(back.apply), orange)]
        for (list, colour) in marks {
            for p in list {
                let x0 = Int(jsRound(p.x)) - 1, y0 = Int(jsRound(p.y)) - 1
                for y in y0..<(y0 + 2) where y >= 0 && y < h { for x in x0..<(x0 + 2) where x >= 0 && x < w { for c in 0..<3 { overlay.data[(y * w + x) * 4 + c] = colour[c] }; overlay.data[(y * w + x) * 4 + 3] = 255 } }
            }
        }
        return Maths(fit: r, look: matched, weights: weights, exact: exact, checks: checks, layer: layer, extras: extras, tris: tris, render: render, overlay: overlay, hairNote: hairNote)
    }
}
