// Drawing a block or a style from BodiceKit's outlines: the same pieces, darts, notches, inner lines and piece names on
// screen (Canvas), in the PDF and in the PNG. Inches with y up are mapped to points with y down.
import SwiftUI
import UIKit
import BodiceKit

struct BlockDrawing {
    let block: Block
    /// The drafted style, when one is chosen: its pieces are drawn instead of the block's.
    let styled: StyledDraft?
    /// The outlines drawn: a style's pieces (with a skirt's waist band), else the block's pieces.
    let outlines: [Outline]

    init(block: Block, styled: StyledDraft? = nil) {
        self.block = block
        self.styled = styled
        outlines = styled.map(styleOutlines) ?? pieceOutlines(block)
    }

    /// The bounds in inches, with room for the seam allowance: the block's, or around a style's pieces.
    var bounds: CGRect {
        let m = block.seam + 0.5
        guard styled != nil else { return CGRect(x: -m, y: block.bottom - m, width: block.width + 2 * m, height: block.top - block.bottom + 2 * m) }
        let all = outlines.flatMap(\.pts)
        let xs = all.map(\.x), ys = all.map(\.y)
        guard let x0 = xs.min(), let x1 = xs.max(), let y0 = ys.min(), let y1 = ys.max() else { return CGRect(x: 0, y: 0, width: 1, height: 1) }
        return CGRect(x: x0 - m, y: y0 - m, width: x1 - x0 + 2 * m, height: y1 - y0 + 2 * m)
    }

    /// Maps inches to points: `scale` points per inch, the bounds' top-left at `origin`.
    func transform(scale: CGFloat, origin: CGPoint) -> CGAffineTransform {
        let b = bounds
        return CGAffineTransform(a: scale, b: 0, c: 0, d: -scale, tx: origin.x - b.minX * scale, ty: origin.y + b.maxY * scale)
    }

    static func cg(_ p: Pt) -> CGPoint { CGPoint(x: p.x, y: p.y) }

    /// The web's colours (js/draw.js COLORS): back pieces blue, front pieces red, guides grey, ink.
    static let back = CGColor(srgbRed: 0x0a / 255, green: 0x84 / 255, blue: 1, alpha: 1)
    static let front = CGColor(srgbRed: 1, green: 0x37 / 255, blue: 0x5f / 255, alpha: 1)
    static let guide = CGColor(srgbRed: 0x8e / 255, green: 0x8e / 255, blue: 0x93 / 255, alpha: 1)
    static let ink = CGColor(srgbRed: 0x3a / 255, green: 0x3a / 255, blue: 0x3c / 255, alpha: 1)
    static let grid = CGColor(srgbRed: 0xe5 / 255, green: 0xe5 / 255, blue: 0xea / 255, alpha: 1)

    /// A piece's colour: a block's back and front by place, a style's by its name.
    func colour(_ i: Int) -> CGColor {
        if let s = styled, i < s.pieces.count {
            let n = s.pieces[i].name.lowercased()
            return n.contains("back") ? Self.back : n.contains("front") ? Self.front : Self.ink
        }
        if styled == nil { return i == 0 ? Self.back : i == 1 ? Self.front : Self.ink }
        return Self.ink
    }

    /// Each piece's sewing lines with its colour.
    var sewPaths: [(path: Path, colour: CGColor)] {
        outlines.indices.map { i in (Self.path(outlines[i]), colour(i)) }
    }
    static func path(_ o: Outline) -> Path {
        var path = Path()
        for edge in o.paths {
            for seg in edge {
                switch seg {
                case .M(let p): path.move(to: cg(p))
                case .L(let p): path.addLine(to: cg(p))
                case .C(let c1, let c2, let p): path.addCurve(to: cg(p), control1: cg(c1), control2: cg(c2))
                }
            }
        }
        return path
    }

    /// The 1" grid over the bounds (inches).
    var gridPath: Path {
        var path = Path(), b = bounds
        var x = b.minX.rounded(.up)
        while x <= b.maxX { path.move(to: CGPoint(x: x, y: b.minY)); path.addLine(to: CGPoint(x: x, y: b.maxY)); x += 1 }
        var y = b.minY.rounded(.up)
        while y <= b.maxY { path.move(to: CGPoint(x: b.minX, y: y)); path.addLine(to: CGPoint(x: b.maxX, y: y)); y += 1 }
        return path
    }

    /// The sewing lines of every piece (exact curves for a block).
    var sewPath: Path {
        var path = Path()
        for o in outlines {
            for edge in o.paths {
                for seg in edge {
                    switch seg {
                    case .M(let p): path.move(to: Self.cg(p))
                    case .L(let p): path.addLine(to: Self.cg(p))
                    case .C(let c1, let c2, let p): path.addCurve(to: Self.cg(p), control1: Self.cg(c1), control2: Self.cg(c2))
                    }
                }
            }
        }
        return path
    }

    /// The cutting lines when a seam allowance is chosen.
    var cutPath: Path? {
        guard block.seam > 0 else { return nil }
        var path = Path()
        for o in outlines where o.sa.contains(where: { $0 > 0 }) {
            let pts = offsetOutline(o).map(Self.cg)
            guard let first = pts.first else { continue }
            path.move(to: first)
            for p in pts.dropFirst() { path.addLine(to: p) }
            path.closeSubpath()
        }
        return path
    }

    /// The darts' legs: a style's darts on its pieces, or the block's final darts (and their parts below the waist).
    var dartPath: Path {
        var path = Path()
        if let s = styled {
            for d in s.pieces.flatMap(\.darts) {
                path.move(to: Self.cg(d.l)); path.addLine(to: Self.cg(d.apex)); path.addLine(to: Self.cg(d.r))
            }
            return path
        }
        for d in ["back", "front1", "front2"].compactMap({ block.darts[$0] }) {
            path.move(to: Self.cg(d.l)); path.addLine(to: Self.cg(d.apex)); path.addLine(to: Self.cg(d.r))
            if let lo = d.lower {
                path.move(to: Self.cg(lo.l)); path.addLine(to: Self.cg(lo.tip)); path.addLine(to: Self.cg(lo.r))
            }
        }
        return path
    }

    /// A style's notches (small crosses) and inner lines (pleat folds, sleeve lines, the facing), drawn dashed.
    var notchPath: Path {
        var path = Path()
        for q in (styled?.pieces ?? []).flatMap(\.notches) {
            path.move(to: CGPoint(x: q.x - 0.12, y: q.y)); path.addLine(to: CGPoint(x: q.x + 0.12, y: q.y))
            path.move(to: CGPoint(x: q.x, y: q.y - 0.12)); path.addLine(to: CGPoint(x: q.x, y: q.y + 0.12))
        }
        return path
    }
    var linePath: Path {
        var path = Path()
        for l in (styled?.pieces ?? []).flatMap(\.lines) where l.count > 1 {
            path.move(to: Self.cg(l[0]))
            for q in l.dropFirst() { path.addLine(to: Self.cg(q)) }
        }
        return path
    }

    /// Each style piece's name and cut, at its centroid (inches): inside the piece, off its seams for the usual shapes.
    var labels: [(text: String, at: CGPoint)] {
        (styled?.pieces ?? []).map { pc in ("\(pc.name)\n\(pc.cut)", Self.centroid(pc.pts)) }
    }
    /// The area centroid of a closed outline (its box's middle when it has no area).
    static func centroid(_ pts: [Pt]) -> CGPoint {
        var a = 0.0, cx = 0.0, cy = 0.0
        for i in pts.indices {
            let p = pts[i], q = pts[(i + 1) % pts.count], c = p.x * q.y - q.x * p.y
            a += c; cx += (p.x + q.x) * c; cy += (p.y + q.y) * c
        }
        if abs(a) < 1e-9 {
            let xs = pts.map(\.x), ys = pts.map(\.y)
            return CGPoint(x: ((xs.min() ?? 0) + (xs.max() ?? 0)) / 2, y: ((ys.min() ?? 0) + (ys.max() ?? 0)) / 2)
        }
        return CGPoint(x: cx / (3 * a), y: cy / (3 * a))
    }

    /// Draw into a Core Graphics context (PDF, PNG). `scale` points per inch.
    func draw(in ctx: CGContext, scale: CGFloat, origin: CGPoint, grid: Bool = true) {
        let t = transform(scale: scale, origin: origin)
        ctx.saveGState()
        ctx.setLineJoin(.round)
        if grid {
            ctx.addPath(gridPath.applying(t).cgPath)
            ctx.setStrokeColor(Self.grid); ctx.setLineWidth(0.5); ctx.strokePath()
        }
        if let cut = cutPath {
            ctx.addPath(cut.applying(t).cgPath)
            ctx.setStrokeColor(CGColor(gray: 0, alpha: 1)); ctx.setLineWidth(1.2); ctx.strokePath()
            ctx.setLineDash(phase: 0, lengths: [6, 4])
        }
        for (path, colour) in sewPaths {
            ctx.addPath(path.applying(t).cgPath)
            ctx.setStrokeColor(colour); ctx.setLineWidth(block.seam > 0 ? 0.8 : 1.2); ctx.strokePath()
        }
        ctx.setLineDash(phase: 0, lengths: [])
        ctx.addPath(dartPath.applying(t).cgPath)
        ctx.setStrokeColor(Self.ink); ctx.setLineWidth(0.8); ctx.strokePath()
        ctx.addPath(notchPath.applying(t).cgPath)
        ctx.setStrokeColor(CGColor(gray: 0, alpha: 1)); ctx.setLineWidth(0.8); ctx.strokePath()
        ctx.setLineDash(phase: 0, lengths: [4, 3])
        ctx.addPath(linePath.applying(t).cgPath)
        ctx.setStrokeColor(Self.guide); ctx.setLineWidth(0.6); ctx.strokePath()
        ctx.setLineDash(phase: 0, lengths: [])
        ctx.restoreGState()
        UIGraphicsPushContext(ctx)
        let font = UIFont.systemFont(ofSize: max(7, min(11, scale / 5)))
        for l in labels {
            let at = l.at.applying(t), s = l.text as NSString, size = s.size(withAttributes: [.font: font])
            s.draw(at: CGPoint(x: at.x - size.width / 2, y: at.y - size.height / 2), withAttributes: [.font: font, .foregroundColor: UIColor.darkGray])
        }
        UIGraphicsPopContext()
    }
}
