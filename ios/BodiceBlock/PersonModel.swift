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
    /// The 52 ARKit face shapes made in Blender (assets/arkit.bin, story 10.5); empty when the file is missing.
    let shapes: [Target]
    /// Every other face change (assets/face-extra.bin, story 10.6), and the teeth and tongue (mouth.bin).
    let faceExtra: [Target]
    let mouth: [String: Part]

    static func load() throws -> PersonFiles {
        let avatar = try parseAvatar(try bundledAsset("avatar.bin"))
        let map = try JSONSerialization.jsonObject(with: try bundledAsset("face-landmarks.json")) as? [String: Any]
        let ids = (map?["ids"] as? [Any] ?? []).compactMap { ($0 as? NSNumber)?.intValue }
        let parts = Dictionary(uniqueKeysWithValues: try parseParts(try bundledAsset("parts.bin")).map { ($0.name, $0.part) })
        var textures: [String: RGBAImage] = [:]
        for n in ["skin-female", "skin-male", "eyes", "eyebrows", "eyelashes"] { textures[n] = try bundledTexture("\(n).webp") }
        let shapes = (try? parseShapes(try bundledAsset("arkit.bin"))) ?? []
        let extra = (try? parseFaceExtra(try bundledAsset("face-extra.bin"))) ?? []
        let mouth = Dictionary(uniqueKeysWithValues: ((try? parseParts(try bundledAsset("mouth.bin"))) ?? []).map { ($0.name, $0.part) })
        for n in ["teeth", "tongue"] { textures[n] = try? bundledTexture("\(n).webp") }
        return PersonFiles(avatar: avatar, faceIds: ids, parts: parts, textures: textures, shapes: shapes, faceExtra: extra, mouth: mouth)
    }

    /// A hairstyle's mesh and texture, or nil for none.
    func hair(_ id: String) -> (part: Part, texture: RGBAImage)? {
        guard !id.isEmpty, let p = try? parseParts(try bundledAsset("hair-\(id).bin")).first?.part, let t = try? bundledTexture("hair-\(id).webp") else { return nil }
        return (p, t)
    }

    /// The body's positions for these measurements (inches) and look, with the 1:1 face offsets if given.
    func body(_ measurements: [String: Double], _ look: Look, exact: ExactFace?) -> [Float] {
        morph(avatar, solveWeights(avatar, measurements, look.sex), sex: look.sex, face: look.face, exact: exact, extra: faceExtra)
    }
}

/// A mesh to show: positions and normals in the avatar's frame (metres, Z up, front −Y), texture coordinates, triangles,
/// its texture and tint (sRGB hex with alpha), and how its material behaves.
struct PersonMesh: Sendable {
    var positions: [Float], normals: [Float], uv: [Float], tri: [UInt32]
    var texture: RGBAImage
    var tint = "#ffffffff"
    var cutout = false, twoSided = false
    /// Skin: shaded as light through skin (story 9.9).
    var skin = false
    /// Unlit: the texture's own colours, as in the photo (story 10.9's photo view).
    var unlit = false
    /// The body vertex each of its vertices moves with, for the live face shapes (story 10.5); nil: it does not follow.
    var follows: [Int32]? = nil

    var renderMesh: RenderMesh {
        var m = RenderMesh(positions: positions, normals: normals, uv: uv, tri: tri, texture: texture)
        m.tint = tint; m.doubleSided = twoSided; m.skin = skin
        if cutout { m.alphaTest = 0.3; m.blend = true }
        return m
    }
}

/// Everything the 3D view shows, made off the main thread.
struct PersonScene: Sendable {
    let id: Int
    let meshes: [PersonMesh]
    /// Where the camera looks (the head), and the whole body's box (for the CPU views), in the avatar's frame.
    let head: SIMD3<Double>
    let body: [Float]
    /// The shape weights the meshes were made with (live weights are added as the difference from these).
    var shown: [String: Double] = [:]

    /// Head and shoulders: the body is cut below the shoulders until the garment drape comes to the native app.
    /// `shapes`: the face's ARKit shape weights (an expression, the face controls); `refine`: a scanned face's denser
    /// head (off while the face is copied live, so every vertex follows the shapes).
    static func make(_ files: PersonFiles, measurements: [String: Double], look: Look, face: KeptFace?, id: Int, skinShading: Bool = true,
                     shapes: [String: Double] = [:], refine: Bool = true, photo: Bool = false) -> PersonScene {
        let a = files.avatar, neutralPos = files.body(measurements, look, exact: face?.exact)
        let pos = withShapes(neutralPos, files.shapes, shapes), nrm = normals(pos, a.indices)
        var rp = renderPositions(a, pos), rn = renderPositions(a, nrm), uv = a.renderUV
        let cut = (bodyInfo(a, look.sex).landmarks["nape"] ?? 0.45) - 0.07 // the neck and the shoulders' tops, above the chest
        var tri: [UInt32] = []
        var t = 0
        while t + 2 < a.renderTri.count {
            let k = [a.renderTri[t], a.renderTri[t + 1], a.renderTri[t + 2]]
            if k.contains(where: { Double(rp[Int($0) * 3 + 2]) >= cut }) { tri += k }
            t += 3
        }
        let skinKey = "skin-\(look.sex)", skin = files.textures[skinKey] ?? RGBAImage(w: 1, h: 1, data: [255, 255, 255, 255])
        // a scanned face (story 9.9): the head four times denser, its front moved onto the scanned surface
        // only the head above the neck is refined; the scan is lined up on the face without the expression, so a
        // smile is not pulled back to the scanned (neutral) face
        var refined = false
        if refine, let scan = face?.extras?.scan {
            refined = true
            let headZ = cut + 0.07
            var head: [UInt32] = [], rest: [UInt32] = []
            var t = 0
            while t + 2 < tri.count {
                let k = [tri[t], tri[t + 1], tri[t + 2]]
                if k.allSatisfy({ Double(rp[Int($0) * 3 + 2]) >= headZ }) { head += k } else { rest += k }
                t += 3
            }
            let fine = refineMesh(rp, rn, uv, head)
            let base = neutralPos
            let ids = files.faceIds.prefix(468).map { V3(Double(base[$0 * 3]), Double(base[$0 * 3 + 1]), Double(base[$0 * 3 + 2])) }
            let moved = shapes.isEmpty ? displaceToScan(fine.positions, fine.normals, fine.tri, scan, anchorsNow: ids, maxOffset: scanReach) : fine.positions
            tri = rest + fine.tri
            rp = moved; rn = normals(moved, tri); uv = fine.uv
        }
        var skinMesh = PersonMesh(positions: rp, normals: rn, uv: uv, tri: tri,
                                  texture: face.map { skinComposite(skin, tint: look.skin, face: $0.layer) } ?? skin,
                                  tint: face == nil ? look.skin : "#ffffffff")
        skinMesh.skin = skinShading && !photo
        skinMesh.unlit = photo // as in the photo: its own light and colour
        if !refined { skinMesh.follows = a.renderMap }
        var meshes = [skinMesh]
        func part(_ name: String, _ texture: String, tint: String, cutout: Bool) {
            guard let p = files.parts[name], let tex = files.textures[texture] else { return }
            let placed = placePart(p, pos)
            var m = PersonMesh(positions: placed, normals: normals(placed, p.tri), uv: p.uv, tri: p.tri, texture: tex, tint: tint, cutout: cutout, twoSided: cutout)
            if name != "eyes" { m.follows = p.anchor } // brows and lashes follow their skin
            meshes.append(m)
        }
        // The stock eyes tinted to the look's eye colour: the eyes cut from a photo came out black (lids and lash
        // shadow baked in), so they are no longer used.
        part("eyes", "eyes", tint: eyeTint(look.eyes), cutout: false)
        // The teeth and tongue sit behind the lips (story 10.6) and follow the jaw shapes live. A scanned face's skin is
        // moved onto the scan, which they cannot follow, so they poked through the lips: show them only while the
        // mouth can open (live, or an expression that moves the jaw or lips).
        let mouthOpen = !refined || shapes.contains { ($0.key.hasPrefix("jaw") || $0.key.hasPrefix("mouth")) && $0.value > 0.05 }
        for n in ["teeth", "tongue"] where mouthOpen {
            guard let p = files.mouth[n], let tex = files.textures[n] else { continue }
            let placed = placePart(p, pos)
            var m = PersonMesh(positions: placed, normals: normals(placed, p.tri), uv: p.uv, tri: p.tri, texture: tex)
            m.follows = p.anchor
            meshes.append(m)
        }
        part("eyebrows", "eyebrows", tint: look.hairColor, cutout: true)
        part("eyelashes", "eyelashes", tint: "#ffffffff", cutout: true)
        if let h = files.hair(look.hair) {
            let placed = placePart(h.part, pos)
            // the hair coloured from the photo (story 9.9), while it is the hairstyle it was made for
            let photo = face?.extras.flatMap { $0.hairId == look.hair ? $0.hair : nil }
            meshes.append(PersonMesh(positions: placed, normals: normals(placed, h.part.tri), uv: h.part.uv, tri: h.part.tri, texture: photo ?? h.texture,
                                     tint: photo == nil ? look.hairColor : "#ffffffff", cutout: true, twoSided: true))
        }
        var lo = SIMD3<Double>(repeating: .infinity), hi = SIMD3<Double>(repeating: -.infinity)
        var i = 0
        while i + 2 < pos.count { let p = SIMD3(Double(pos[i]), Double(pos[i + 1]), Double(pos[i + 2])); lo = pointwiseMin(lo, p); hi = pointwiseMax(hi, p); i += 3 }
        let c = (lo + hi) / 2
        return PersonScene(id: id, meshes: meshes, head: SIMD3(c.x, c.y, hi.z - 0.12), body: pos, shown: shapes)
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
    private(set) var face: KeptFace?
    private(set) var version = 0
    @ObservationIgnored private var loading = false

    func load() async {
        guard files == nil, !loading else { return }
        loading = true
        defer { loading = false }
        do {
            let f = try await Task.detached(priority: .userInitiated) { try PersonFiles.load() }.value
            let kept = await Task.detached(priority: .userInitiated) { FaceStore.load() }.value
            files = f; face = kept; version += 1
        } catch {
            loadError = "The 3D person could not be loaded: \(error.localizedDescription)"
        }
    }

    /// Wear this face (kept encrypted on this iPhone).
    func keep(layer: RGBAImage, exact: ExactFace, extras: FaceExtras? = nil) throws {
        try FaceStore.save(layer: layer, exact: exact, extras: extras)
        face = (layer, exact, extras); version += 1
    }

    /// Delete face: the model's face is back.
    func forget() {
        FaceStore.delete()
        face = nil; version += 1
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
