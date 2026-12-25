// The person's head rendered front on, on the CPU, for the pixel-likeness check of Match my face (story 9.7). The web
// renders it with three.js (js/view3d.js look('face')); this follows its camera (30° field of view, 0.75 m in front of
// the head, Z up), its lights (a hemisphere light with its sky towards +Y, a key light and a rim light), a Lambert
// diffuse term and ACES filmic tone mapping into sRGB. Pure and deterministic, so it is tested without a GPU.
import Foundation

public typealias V3 = SIMD3<Double>

/// A mesh to draw: positions and normals per vertex (xyz, metres), texture coordinates (0…1, v up) and triangles.
public struct RenderMesh: Sendable {
    public var positions: [Float], normals: [Float], uv: [Float], tri: [UInt32]
    public var texture: RGBAImage
    /// The material colour (sRGB hex); with `tintLinear`, a colour already in linear light.
    public var tint: String = "#ffffffff"
    public var tintLinear: V3? = nil
    /// Draw both sides (hair, brows, lashes); alpha test and blending for the transparent ones.
    public var doubleSided = false, alphaTest: Double? = nil, blend = false
    /// Skin (story 9.9): light reaches a little past the shadow line, more in red than in blue, as through skin.
    public var skin = false
    public init(positions: [Float], normals: [Float], uv: [Float], tri: [UInt32], texture: RGBAImage) {
        self.positions = positions; self.normals = normals; self.uv = uv; self.tri = tri; self.texture = texture
    }
}

/// A perspective camera (three.js PerspectiveCamera with lookAt).
public struct Camera: Sendable {
    public var eye: V3, target: V3, up: V3 = V3(0, 0, 1), fovY: Double = 30, near: Double = 0.05, far: Double = 20
    public init(eye: V3, target: V3) { self.eye = eye; self.target = target }
}

/// The web's 'face' view of a body (positions, metres): its box's centre, the head 0.12 m below its top, the camera 0.75 m
/// in front (−Y) and 0.02 m up.
public func faceCamera(_ body: [Float]) -> Camera {
    var lo = V3(repeating: .infinity), hi = V3(repeating: -.infinity)
    var i = 0
    while i + 2 < body.count { let p = V3(Double(body[i]), Double(body[i + 1]), Double(body[i + 2])); lo = pointwiseMin(lo, p); hi = pointwiseMax(hi, p); i += 3 }
    let c = (lo + hi) / 2, head = V3(c.x, c.y, hi.z - 0.12), a = -Double.pi / 2
    return Camera(eye: V3(head.x + 0.75 * cos(a), head.y + 0.75 * sin(a), head.z + 0.02), target: head)
}

@inline(__always) func dot3(_ a: V3, _ b: V3) -> Double { a.x * b.x + a.y * b.y + a.z * b.z }
@inline(__always) func cross3(_ a: V3, _ b: V3) -> V3 { V3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x) }
@inline(__always) func unit(_ a: V3) -> V3 { let l = dot3(a, a).squareRoot(); return l > 0 ? a / l : a }

/// sRGB (0…1) to linear light, and back.
@inline(__always) public func srgbToLinear(_ c: Double) -> Double { c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4) }
@inline(__always) public func linearToSrgb(_ c: Double) -> Double { c <= 0.0031308 ? c * 12.92 : 1.055 * pow(c, 1 / 2.4) - 0.055 }
let LINEAR: [Double] = (0..<256).map { srgbToLinear(Double($0) / 255) }

/// three.js ACESFilmicToneMapping (exposure 1).
func aces(_ c: V3) -> V3 {
    let v = c / 0.6
    let i = V3(0.59719 * v.x + 0.35458 * v.y + 0.04823 * v.z, 0.07600 * v.x + 0.90834 * v.y + 0.01566 * v.z, 0.02840 * v.x + 0.13383 * v.y + 0.83777 * v.z)
    func fit(_ x: Double) -> Double { (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081) }
    let f = V3(fit(i.x), fit(i.y), fit(i.z))
    let o = V3(1.60475 * f.x - 0.53108 * f.y - 0.07367 * f.z, -0.10208 * f.x + 1.10813 * f.y - 0.00605 * f.z, -0.00327 * f.x - 0.07276 * f.y + 1.07602 * f.z)
    return V3(min(1, max(0, o.x)), min(1, max(0, o.y)), min(1, max(0, o.z)))
}

/// The web's lights (js/view3d.js): hemisphere (sky white towards +Y, ground #8a7f78, 1.5), key (white, 2.1, from
/// (−1.5, −2.5, 2.5)) and rim (white, 0.8, from (2, 2, 1.5)), all towards the origin.
struct Lights {
    let ground = V3(LINEAR[0x8a], LINEAR[0x7f], LINEAR[0x78]), hemi = 1.5
    let key = unit(V3(-1.5, -2.5, 2.5)), keyI = 2.1, rim = unit(V3(2, 2, 1.5)), rimI = 0.8
    func irradiance(_ n: V3) -> V3 {
        let w = 0.5 * n.y + 0.5
        let hemiC = (ground + (V3(1, 1, 1) - ground) * w) * hemi
        return hemiC + V3(repeating: keyI * max(0, dot3(n, key)) + rimI * max(0, dot3(n, rim)))
    }
    /// Wrapped diffuse for skin, per channel (red wraps furthest), the same energy where the light faces it fully.
    static let wrap = V3(0.45, 0.25, 0.18)
    func skin(_ n: V3) -> V3 {
        let w = 0.5 * n.y + 0.5
        let hemiC = (ground + (V3(1, 1, 1) - ground) * w) * hemi
        func wrapped(_ d: Double) -> V3 { V3(max(0, (d + Self.wrap.x) / (1 + Self.wrap.x)), max(0, (d + Self.wrap.y) / (1 + Self.wrap.y)), max(0, (d + Self.wrap.z) / (1 + Self.wrap.z))) }
        return hemiC + wrapped(dot3(n, key)) * keyI + wrapped(dot3(n, rim)) * rimI
    }
}

/// Render meshes (opaque ones first, then the blended ones, in order) into a w × h RGBA image with a transparent
/// background: perspective-correct texture coordinates and normals, a depth buffer, bilinear sRGB texels.
public func renderMeshes(_ meshes: [RenderMesh], camera: Camera, w: Int, h: Int) -> RGBAImage {
    var out = RGBAImage(w: w, h: h)
    var depth = [Double](repeating: .infinity, count: w * h)
    let zAxis = unit(camera.eye - camera.target), xAxis = unit(cross3(camera.up, zAxis)), yAxis = cross3(zAxis, xAxis)
    let f = 1 / tan(camera.fovY * Double.pi / 360), aspect = Double(w) / Double(h), lights = Lights()
    for mesh in meshes.filter({ !$0.blend }) + meshes.filter(\.blend) {
        let tex = mesh.texture, tw = tex.w, th = tex.h
        let tint: V3 = mesh.tintLinear ?? { let c = parseHex(mesh.tint) ?? [255, 255, 255]; return V3(LINEAR[Int(c[0])], LINEAR[Int(c[1])], LINEAR[Int(c[2])]) }()
        let n = mesh.positions.count / 3
        var sx = [Double](repeating: 0, count: n), sy = sx, iz = sx
        for v in 0..<n {
            let p = V3(Double(mesh.positions[v * 3]), Double(mesh.positions[v * 3 + 1]), Double(mesh.positions[v * 3 + 2])) - camera.eye
            let vx = dot3(p, xAxis), vy = dot3(p, yAxis), vz = dot3(p, zAxis), d = -vz
            iz[v] = d > camera.near && d < camera.far ? 1 / d : 0
            sx[v] = ((f / aspect) * vx / d + 1) / 2 * Double(w)
            sy[v] = (1 - f * vy / d) / 2 * Double(h)
        }
        func texel(_ u: Double, _ vv: Double) -> (V3, Double) {
            let x = u * Double(tw) - 0.5, y = (1 - vv) * Double(th) - 0.5
            let fx = min(max(x, 0), Double(tw - 1)), fy = min(max(y, 0), Double(th - 1))
            let x0 = Int(fx), y0 = Int(fy), x1 = min(x0 + 1, tw - 1), y1 = min(y0 + 1, th - 1), tx = fx - Double(x0), ty = fy - Double(y0)
            var c = V3(0, 0, 0), a = 0.0
            for (xx, yy, wt) in [(x0, y0, (1 - tx) * (1 - ty)), (x1, y0, tx * (1 - ty)), (x0, y1, (1 - tx) * ty), (x1, y1, tx * ty)] {
                let o = (yy * tw + xx) * 4
                c += V3(LINEAR[Int(tex.data[o])], LINEAR[Int(tex.data[o + 1])], LINEAR[Int(tex.data[o + 2])]) * wt
                a += Double(tex.data[o + 3]) / 255 * wt
            }
            return (c, a)
        }
        var t = 0
        while t + 2 < mesh.tri.count {
            let i = Int(mesh.tri[t]), j = Int(mesh.tri[t + 1]), k = Int(mesh.tri[t + 2])
            t += 3
            if iz[i] == 0 || iz[j] == 0 || iz[k] == 0 { continue }
            let area = (sx[j] - sx[i]) * (sy[k] - sy[i]) - (sy[j] - sy[i]) * (sx[k] - sx[i])
            if area == 0 || area.isNaN { continue }
            let frontFacing = area < 0 // counter-clockwise with y up is clockwise on screen (y down)
            if !frontFacing && !mesh.doubleSided { continue }
            let p0 = P2(sx[i], sy[i]), p1 = P2(sx[j], sy[j]), p2 = P2(sx[k], sy[k])
            raster(p0, p1, p2, w, h) { x, y, a, b, c in
                let wz = a * iz[i] + b * iz[j] + c * iz[k]
                guard wz > 0 else { return }
                let dz = 1 / wz, o = y * w + x
                if dz >= depth[o] { return }
                let pa = a * iz[i] / wz, pb = b * iz[j] / wz, pc = c * iz[k] / wz
                let u = pa * Double(mesh.uv[i * 2]) + pb * Double(mesh.uv[j * 2]) + pc * Double(mesh.uv[k * 2])
                let vv = pa * Double(mesh.uv[i * 2 + 1]) + pb * Double(mesh.uv[j * 2 + 1]) + pc * Double(mesh.uv[k * 2 + 1])
                var nrm = unit(V3(pa * Double(mesh.normals[i * 3]) + pb * Double(mesh.normals[j * 3]) + pc * Double(mesh.normals[k * 3]),
                                  pa * Double(mesh.normals[i * 3 + 1]) + pb * Double(mesh.normals[j * 3 + 1]) + pc * Double(mesh.normals[k * 3 + 1]),
                                  pa * Double(mesh.normals[i * 3 + 2]) + pb * Double(mesh.normals[j * 3 + 2]) + pc * Double(mesh.normals[k * 3 + 2])))
                if !frontFacing { nrm = -nrm }
                let (albedo, alpha) = texel(u, vv)
                if let test = mesh.alphaTest, alpha < test { return }
                let lit = aces(albedo * tint * (mesh.skin ? lights.skin(nrm) : lights.irradiance(nrm)) / Double.pi)
                let srgb = V3(linearToSrgb(lit.x), linearToSrgb(lit.y), linearToSrgb(lit.z)) * 255
                if mesh.blend {
                    let prev = V3(Double(out.data[o * 4]), Double(out.data[o * 4 + 1]), Double(out.data[o * 4 + 2])), pa0 = Double(out.data[o * 4 + 3]) / 255
                    let mixed = srgb * alpha + prev * (1 - alpha)
                    out.data[o * 4] = jsClampU8(mixed.x); out.data[o * 4 + 1] = jsClampU8(mixed.y); out.data[o * 4 + 2] = jsClampU8(mixed.z)
                    out.data[o * 4 + 3] = jsClampU8((alpha + pa0 * (1 - alpha)) * 255)
                } else {
                    depth[o] = dz
                    out.data[o * 4] = jsClampU8(srgb.x); out.data[o * 4 + 1] = jsClampU8(srgb.y); out.data[o * 4 + 2] = jsClampU8(srgb.z); out.data[o * 4 + 3] = 255
                }
            }
        }
    }
    return out
}

/// Where body points fall on the render (pixels), for tests and overlays.
public func projectPoints(_ points: [V3], camera: Camera, w: Int, h: Int) -> [P2] {
    let zAxis = unit(camera.eye - camera.target), xAxis = unit(cross3(camera.up, zAxis)), yAxis = cross3(zAxis, xAxis)
    let f = 1 / tan(camera.fovY * Double.pi / 360), aspect = Double(w) / Double(h)
    return points.map { q in
        let p = q - camera.eye, d = -dot3(p, zAxis)
        return P2(((f / aspect) * dot3(p, xAxis) / d + 1) / 2 * Double(w), (1 - f * dot3(p, yAxis) / d) / 2 * Double(h))
    }
}

/// The pixel likeness (SSIM) of a render of the person wearing the face against the photo: the render's face points
/// (`renderPoints`, pixels) are lined up on the photo's (`pts`) over the face triangles' points, the render is resampled
/// into the photo's frame, and the two are compared in grey inside the face (js/facematch.js pixelCheck).
public func pixelLikeness(render: RGBAImage, renderPoints: [P2], photo: RGBAImage, pts: [P2], tris: [[Int]]) -> Double {
    let ids = tris.flatMap { $0 }
    let t = similarity(ids.map { pts[$0] }, ids.map { renderPoints[$0] })
    let mask = triMask(pts, tris, photo.w, photo.h)
    return ssim(grey(photo.data), resampleGrey(grey(render.data), render.w, render.h, t.apply, photo.w, photo.h), photo.w, photo.h, mask)
}
