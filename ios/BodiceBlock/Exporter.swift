// Export files: a 1:1 PDF tiled on US Letter (with a 1" test square), a PNG and a DXF-AAMA file.
// Files are written to the app's temporary folder with complete file protection, then shared.
import UIKit
import BodiceKit

@MainActor
enum Exporter {
    static let pageSize = CGSize(width: 612, height: 792) // US Letter, points
    static let margin: CGFloat = 36                     // 1/2"
    static let ppi: CGFloat = 72                        // 1:1 scale

    /// PDF: page 1 is the whole block (or style) fitted to the page; then 1:1 tiles, each with its row/column label.
    static func pdf(_ d: BlockDrawing, title: String) -> Data {
        let page = CGRect(origin: .zero, size: pageSize)
        let area = page.insetBy(dx: margin, dy: margin)
        let renderer = UIGraphicsPDFRenderer(bounds: page)
        return renderer.pdfData { ctx in
            let cg = ctx.cgContext
            ctx.beginPage()
            let fit = min(area.width / d.bounds.width, (area.height - 30) / d.bounds.height)
            (title + "  (overview, not to scale; 1:1 tiles follow)" as NSString).draw(at: CGPoint(x: margin, y: margin - 20), withAttributes: [.font: UIFont.boldSystemFont(ofSize: 14)])
            d.draw(in: cg, scale: fit, origin: CGPoint(x: margin, y: margin + 10))

            let full = CGSize(width: d.bounds.width * ppi, height: d.bounds.height * ppi)
            let cols = Int((full.width / area.width).rounded(.up)), rows = Int((full.height / area.height).rounded(.up))
            for r in 0..<rows {
                for c in 0..<cols {
                    ctx.beginPage()
                    cg.saveGState()
                    cg.clip(to: area)
                    d.draw(in: cg, scale: ppi, origin: CGPoint(x: area.minX - CGFloat(c) * area.width, y: area.minY - CGFloat(r) * area.height))
                    cg.restoreGState()
                    cg.setStrokeColor(UIColor.lightGray.cgColor); cg.setLineWidth(0.5); cg.stroke(area)
                    let label = "\(title)  row \(r + 1)/\(rows), column \(c + 1)/\(cols): tape edges together"
                    (label as NSString).draw(at: CGPoint(x: margin, y: page.maxY - margin + 8), withAttributes: [.font: UIFont.systemFont(ofSize: 9)])
                    if r == 0 && c == 0 {
                        // 1" test square: measure it to check the printer kept 100% scale.
                        let sq = CGRect(x: area.maxX - ppi - 6, y: area.minY + 6, width: ppi, height: ppi)
                        cg.setStrokeColor(UIColor.black.cgColor); cg.setLineWidth(1); cg.stroke(sq)
                        ("1 inch" as NSString).draw(at: CGPoint(x: sq.minX + 14, y: sq.midY - 6), withAttributes: [.font: UIFont.systemFont(ofSize: 10)])
                    }
                }
            }
        }
    }

    /// PNG of the whole block (or style), 40 points per inch, on white.
    static func png(_ d: BlockDrawing) -> Data {
        let scale: CGFloat = 40
        let size = CGSize(width: d.bounds.width * scale, height: d.bounds.height * scale)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 2
        return UIGraphicsImageRenderer(size: size, format: format).pngData { ctx in
            UIColor.white.setFill(); ctx.fill(CGRect(origin: .zero, size: size))
            d.draw(in: ctx.cgContext, scale: scale, origin: .zero)
        }
    }

    /// DXF-AAMA: a style's pieces (named, with notches and inner lines), or the block's.
    static func dxf(_ b: Block, styled: StyledDraft?, size: String) -> Data {
        if let s = styled { return Data(DXF.toDXF(s, size: size, style: s.style.name).utf8) }
        return Data(DXF.toDXF(b, size: size, style: b.garment == .skirt ? "Basic Skirt Block" : "Basic Bodice Block").utf8)
    }

    /// Write `data` to a protected temporary file and return its URL.
    static func file(_ data: Data, name: String) throws -> URL {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(name)
        try data.write(to: url, options: [.atomic, .completeFileProtection])
        return url
    }
}
