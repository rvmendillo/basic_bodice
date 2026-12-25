// The 3D person of the native app (story 9.7): the web's own avatar files from the app bundle (Anny, Apache-2.0;
// MakeHuman's CC0 eyes, brows, lashes, hair and skins), shaped by FaceKit to the measurements, the look and, when a face
// was matched and kept, its 1:1 shape and the face from the photo (FaceStore, encrypted on this iPhone).
import UIKit
import Observation
import FaceKit

/// The avatar files, read once.
struct PersonFiles: Sendable {
    let avatar: Avatar
    let faceIds: [Int]
    let parts: [String: Part]
    let textures: [String: RGBAImage]

    static func load() throws -> PersonFiles {
        let avatar = try parseAvatar(try bundledAsset("avatar.bin"))
        let map = try JSONSerialization.jsonObject(with: try bundledAsset("face-landmarks.json")) as? [String: Any]
        let ids = (map?["ids"] as? [Any] ?? []).compactMap { ($0 as? NSNumber)?.intValue }
        let parts = Dictionary(uniqueKeysWithValues: try parseParts(try bundledAsset("parts.bin")).map { ($0.name, $0.part) })
        var textures: [String: RGBAImage] = [:]
        for n in ["skin-female", "skin-male", "eyes", "eyebrows", "eyelashes"] { textures[n] = try bundledTexture("\(n).webp") }
        return PersonFiles(avatar: avatar, faceIds: ids, parts: parts, textures: textures)
    }

    /// A hairstyle's mesh and texture, or nil for none.
    func hair(_ id: String) -> (part: Part, texture: RGBAImage)? {
        guard !id.isEmpty, let p = try? parseParts(try bundledAsset("hair-\(id).bin")).first?.part, let t = try? bundledTexture("hair-\(id).webp") else { return nil }
        return (p, t)
    }

    /// The body's positions for these measurements (inches) and look, with the 1:1 face offsets if given.
    func body(_ measurements: [String: Double], _ look: Look, exact: ExactFace?) -> [Float] {
        morph(avatar, solveWeights(avatar, measurements, look.sex), sex: look.sex, face: look.face, exact: exact)
    }
}

/// A mesh to show: positions and normals in the avatar's frame (metres, Z up, front −Y), texture coordinates, triangles,
/// its texture and tint (sRGB hex with alpha), and how its material behaves.
struct PersonMesh: Sendable {
    var positions: [Float], normals: [Float], uv: [Float], tri: [UInt32]
    var texture: RGBAImage
    var tint = "#ffffffff"
    var cutout = false, twoSided = false

    var renderMesh: RenderMesh {
        var m = RenderMesh(positions: positions, normals: normals, uv: uv, tri: tri, texture: texture)
        m.tint = tint; m.doubleSided = twoSided
        if cutout { m.alphaTest = 0.3; m.blend = true }
        return m
    }
}

/// The skin with the worn face laid on it, kept between changes that do not touch it (a slider, a hairstyle): laying a
/// 2048-pixel face is most of a rebuild. Only the face worn now is kept, in memory; Delete face lets it go.
final class WornSkin: @unchecked Sendable {
    static let shared = WornSkin()
    private let lock = NSLock()
    private var worn: Int?, key = "", image: RGBAImage?

    /// The face worn now (its number), or nil for none: any other face's skin is let go.
    func wear(_ id: Int?) { lock.withLock { worn = id; key = ""; image = nil } }

    func skin(face id: Int?, _ look: String, make: () -> RGBAImage) -> RGBAImage {
        guard let id else { return make() }
        if let kept = lock.withLock({ worn == id && key == look ? image : nil }) { return kept }
        let made = make()
        lock.withLock { if worn == id { key = look; image = made } } // a face deleted meanwhile is not kept
        return made
    }
}

/// Everything the 3D view shows, made off the main thread.
struct PersonScene: Sendable {
    let id: Int
    let meshes: [PersonMesh]
    /// Where the camera looks (the head), and the whole body's box (for the CPU views), in the avatar's frame.
    let head: SIMD3<Double>
    let body: [Float]

    /// Head and shoulders: the body is cut below the shoulders until the garment drape comes to the native app.
    static func make(_ files: PersonFiles, measurements: [String: Double], look: Look, face: (layer: RGBAImage, exact: ExactFace)?, faceId: Int? = nil, id: Int) -> PersonScene {
        let a = files.avatar, pos = files.body(measurements, look, exact: face?.exact), nrm = normals(pos, a.indices)
        let rp = renderPositions(a, pos), rn = renderPositions(a, nrm)
        let cut = (bodyInfo(a, look.sex).landmarks["nape"] ?? 0.45) - 0.07 // the neck and the shoulders' tops, above the chest
        var tri: [UInt32] = []
        var t = 0
        while t + 2 < a.renderTri.count {
            let k = [a.renderTri[t], a.renderTri[t + 1], a.renderTri[t + 2]]
            if k.contains(where: { Double(rp[Int($0) * 3 + 2]) >= cut }) { tri += k }
            t += 3
        }
        let skinKey = "skin-\(look.sex)", skin = files.textures[skinKey] ?? RGBAImage(w: 1, h: 1, data: [255, 255, 255, 255])
        var meshes = [PersonMesh(positions: rp, normals: rn, uv: a.renderUV, tri: tri,
                                 texture: face.map { f in WornSkin.shared.skin(face: faceId, "\(skinKey) \(look.skin)") { skinComposite(skin, tint: look.skin, face: f.layer) } } ?? skin,
                                 tint: face == nil ? look.skin : "#ffffffff")]
        func part(_ name: String, _ texture: String, tint: String, cutout: Bool) {
            guard let p = files.parts[name], let tex = files.textures[texture] else { return }
            let placed = placePart(p, pos)
            meshes.append(PersonMesh(positions: placed, normals: normals(placed, p.tri), uv: p.uv, tri: p.tri, texture: tex, tint: tint, cutout: cutout, twoSided: cutout))
        }
        part("eyes", "eyes", tint: eyeTint(look.eyes), cutout: false)
        part("eyebrows", "eyebrows", tint: look.hairColor, cutout: true)
        part("eyelashes", "eyelashes", tint: "#ffffffff", cutout: true)
        if let h = files.hair(look.hair) {
            let placed = placePart(h.part, pos)
            meshes.append(PersonMesh(positions: placed, normals: normals(placed, h.part.tri), uv: h.part.uv, tri: h.part.tri, texture: h.texture, tint: look.hairColor, cutout: true, twoSided: true))
        }
        var lo = SIMD3<Double>(repeating: .infinity), hi = SIMD3<Double>(repeating: -.infinity)
        var i = 0
        while i + 2 < pos.count { let p = SIMD3(Double(pos[i]), Double(pos[i + 1]), Double(pos[i + 2])); lo = pointwiseMin(lo, p); hi = pointwiseMax(hi, p); i += 3 }
        let c = (lo + hi) / 2
        return PersonScene(id: id, meshes: meshes, head: SIMD3(c.x, c.y, hi.z - 0.12), body: pos)
    }

    /// The eyes' iris colour lightened as the web's 3D view does (lerp 0.55 towards white, in linear light).
    static func eyeTint(_ hex: String) -> String {
        let c = parseHex(hex) ?? [90, 59, 34, 255]
        return hexRGBA((0..<3).map { k in
            let l = srgbToLinear(Double(c[k]) / 255), mixed = l + (1 - l) * 0.55
            return UInt8(max(0, min(255, (linearToSrgb(mixed) * 255).rounded())))
        })
    }

    /// The person drawn on the CPU (no Metal, as in some simulators): `side` front, side, back or face.
    func cpuRender(side: String, size: Int) -> RGBAImage {
        let d = side == "face" ? 0.75 : 1.1, a = ["front": -Double.pi / 2, "side": 0, "back": Double.pi / 2, "face": -Double.pi / 2][side] ?? -Double.pi / 2
        let cam = Camera(eye: SIMD3(head.x + d * cos(a), head.y + d * sin(a), head.z + 0.02), target: head)
        return renderMeshes(meshes.map(\.renderMesh), camera: cam, w: size, h: size)
    }
}

/// The 3D person's state: its files, the kept face, and a counter that changes when either does.
@MainActor @Observable
final class PersonModel {
    private(set) var files: PersonFiles?
    private(set) var loadError: String?
    private(set) var face: (layer: RGBAImage, exact: ExactFace)?
    /// The worn face's slider values as matched, for Reset; nil with none worn, or one kept by 1.4.0 or older.
    private(set) var matched: [String: Double]?
    private(set) var version = 0
    @ObservationIgnored private var loading = false
    /// The client whose face this is.
    @ObservationIgnored private(set) var client = FaceStore.record
    /// The client asked for last: chosen while the files were still loading, theirs is opened after.
    @ObservationIgnored private var wanted = FaceStore.record

    /// The files once, and the client's kept face (another client has another face, or none).
    func load(_ id: String = FaceStore.record) async {
        wanted = id
        if files != nil && id != client { await wear(id) }
        guard files == nil, !loading else { return }
        client = id
        loading = true
        defer { loading = false }
        do {
            let f = try await Task.detached(priority: .userInitiated) { try PersonFiles.load() }.value
            let (kept, weights) = await Task.detached(priority: .userInitiated) { (FaceStore.load(id), FaceStore.loadWeights(id)) }.value
            files = f; face = kept; matched = kept == nil ? nil : weights; version += 1
            WornSkin.shared.wear(kept == nil ? nil : version)
            if wanted != client { await wear(wanted) }
        } catch {
            loadError = "The 3D person could not be loaded: \(error.localizedDescription)"
        }
    }

    /// Another client: the last one's face goes at once, then theirs is opened.
    private func wear(_ id: String) async {
        client = id
        face = nil; matched = nil; version += 1
        WornSkin.shared.wear(nil)
        let (kept, weights) = await Task.detached(priority: .userInitiated) { (FaceStore.load(id), FaceStore.loadWeights(id)) }.value
        guard client == id, let kept, face == nil else { return } // another client was chosen, or a face matched, meanwhile
        face = kept; matched = weights; version += 1
        WornSkin.shared.wear(version)
    }

    /// Wear this face (kept encrypted on this iPhone).
    func keep(layer: RGBAImage, exact: ExactFace, weights: [String: Double]) throws {
        try FaceStore.save(layer: layer, exact: exact, weights: weights, for: client)
        face = (layer, exact); matched = weights; version += 1
        WornSkin.shared.wear(version)
    }

    /// Delete face: the model's face is back.
    func forget() {
        FaceStore.delete(client)
        face = nil; matched = nil; version += 1
        WornSkin.shared.wear(nil)
    }
}

extension UIColor {
    /// '#rrggbb' or '#rrggbbaa' (sRGB).
    convenience init(hex: String) {
        let c = parseHex(hex) ?? [128, 128, 128, 255]
        self.init(red: CGFloat(c[0]) / 255, green: CGFloat(c[1]) / 255, blue: CGFloat(c[2]) / 255, alpha: CGFloat(c.count > 3 ? c[3] : 255) / 255)
    }
    /// '#rrggbbaa' (sRGB).
    var hexRGBA: String {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        getRed(&r, green: &g, blue: &b, alpha: &a)
        let v = [r, g, b, a].map { UInt8(max(0, min(255, ($0 * 255).rounded()))) }
        return "#" + v.map { let s = String($0, radix: 16); return s.count < 2 ? "0" + s : s }.joined()
    }
}
