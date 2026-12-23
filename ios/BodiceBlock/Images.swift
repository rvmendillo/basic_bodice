// Pixels in and out of Core Graphics for the face match and the 3D person (story 9.7): FaceKit works on unpremultiplied
// sRGB RGBA bytes (as the web's getImageData), Core Graphics draws premultiplied, so drawing goes through here.
import UIKit
import FaceKit

/// A CGImage handed between tasks (Core Graphics images are immutable).
struct SendableImage: @unchecked Sendable { let cg: CGImage }

extension RGBAImage {
    /// The image drawn at w × h (default: its own size) into sRGB RGBA, then unpremultiplied.
    init?(_ image: CGImage, width: Int? = nil, height: Int? = nil) {
        let w = width ?? image.width, h = height ?? image.height
        guard w > 0, h > 0, let space = CGColorSpace(name: CGColorSpace.sRGB) else { return nil }
        var data = [UInt8](repeating: 0, count: w * h * 4)
        let drawn = data.withUnsafeMutableBytes { buf -> Bool in
            guard let ctx = CGContext(data: buf.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: space,
                                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue | CGBitmapInfo.byteOrder32Big.rawValue) else { return false }
            ctx.interpolationQuality = .high
            ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
            return true
        }
        guard drawn else { return nil }
        var i = 0
        while i < data.count { // unpremultiply (opaque pixels are unchanged)
            let a = Int(data[i + 3])
            if a > 0 && a < 255 { for c in 0..<3 { data[i + c] = UInt8(min(255, (Int(data[i + c]) * 255 + a / 2) / a)) } }
            i += 4
        }
        self.init(w: w, h: h, data: data)
    }

    /// As a CGImage (unpremultiplied RGBA, sRGB).
    var cgImage: CGImage? {
        guard let space = CGColorSpace(name: CGColorSpace.sRGB), let provider = CGDataProvider(data: Data(data) as CFData) else { return nil }
        return CGImage(width: w, height: h, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: w * 4, space: space,
                       bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.last.rawValue | CGBitmapInfo.byteOrder32Big.rawValue),
                       provider: provider, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
    }
}

extension UIImage {
    /// Upright (its orientation applied), at most `maxSide` pixels on its longer side, scale 1.
    func upright(maxSide: CGFloat) -> CGImage? {
        let px = CGSize(width: size.width * scale, height: size.height * scale)
        let k = min(1, maxSide / max(px.width, px.height))
        let out = CGSize(width: (px.width * k).rounded(), height: (px.height * k).rounded())
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = false // a photo with transparency keeps it (as the web's canvas does)
        return UIGraphicsImageRenderer(size: out, format: format).image { _ in draw(in: CGRect(origin: .zero, size: out)) }.cgImage
    }
}

/// A file of the app bundle's `assets` folder (the web's own avatar files).
func bundledAsset(_ name: String) throws -> Data {
    let parts = name.split(separator: ".", maxSplits: 1).map(String.init)
    guard let url = Bundle.main.url(forResource: parts[0], withExtension: parts.count > 1 ? parts[1] : nil, subdirectory: "assets") else {
        throw CocoaError(.fileNoSuchFile, userInfo: [NSFilePathErrorKey: "assets/\(name)"])
    }
    return try Data(contentsOf: url)
}
/// A bundled texture (WebP) as pixels.
func bundledTexture(_ name: String) throws -> RGBAImage {
    guard let img = UIImage(data: try bundledAsset(name))?.cgImage, let rgba = RGBAImage(img) else { throw CocoaError(.fileReadCorruptFile, userInfo: [NSFilePathErrorKey: "assets/\(name)"]) }
    return rgba
}
