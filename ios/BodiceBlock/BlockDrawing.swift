// Drawing a block from BodiceKit's outlines: the same pieces, darts and grain lines on screen (Canvas),
// in the PDF and in the PNG. Inches with y up are mapped to points with y down.
import SwiftUI
import BodiceKit

struct BlockDrawing {
    let block: Block

    /// The block's bounds in inches (x: 0...width, y: bottom...top), with room for the seam allowance.
    var bounds: CGRect {
        let m = block.seam + 0.5
        return CGRect(x: -m, y: block.bottom - m, width: block.width + 2 * m, height: block.top - block.bottom + 2 * m)
    }

    /// Maps inches to points: `scale` points per inch, the bounds' top-left at `origin`.
    func transform(scale: CGFloat, origin: CGPoint) -> CGAffineTransform {
        let b = bounds
        return CGAffineTransform(a: scale, b: 0, c: 0, d: -scale, tx: origin.x - b.minX * scale, ty: origin.y + b.maxY * scale)
    }

    static func cg(_ p: Pt) -> CGPoint { CGPoint(x: p.x, y: p.y) }

    /// The sewing lines of every piece (exact curves).
    var sewPath: Path {
        var path = Path()
        for o in pieceOutlines(block) {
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
        for o in pieceOutlines(block) where o.sa.contains(where: { $0 > 0 }) {
            let pts = offsetOutline(o).map(Self.cg)
            guard let first = pts.first else { continue }
            path.move(to: first)
            for p in pts.dropFirst() { path.addLine(to: p) }
            path.closeSubpath()
        }
        return path
    }

    /// The final darts' legs (not the earlier-step stages): waist point, apex, waist point, and the dart below the waist when there is one.
    var dartPath: Path {
        var path = Path()
        for d in ["back", "front1", "front2"].compactMap({ block.darts[$0] }) {
            path.move(to: Self.cg(d.l)); path.addLine(to: Self.cg(d.apex)); path.addLine(to: Self.cg(d.r))
            if let lo = d.lower {
                path.move(to: Self.cg(lo.l)); path.addLine(to: Self.cg(lo.tip)); path.addLine(to: Self.cg(lo.r))
            }
        }
        return path
    }

    /// Draw into a Core Graphics context (PDF, PNG). `scale` points per inch.
    func draw(in ctx: CGContext, scale: CGFloat, origin: CGPoint) {
        let t = transform(scale: scale, origin: origin)
        ctx.saveGState()
        ctx.setLineJoin(.round)
        if let cut = cutPath {
            ctx.addPath(cut.applying(t).cgPath)
            ctx.setStrokeColor(CGColor(gray: 0, alpha: 1)); ctx.setLineWidth(1.2); ctx.strokePath()
            ctx.setLineDash(phase: 0, lengths: [6, 4])
        }
        ctx.addPath(sewPath.applying(t).cgPath)
        ctx.setStrokeColor(CGColor(gray: 0, alpha: 1)); ctx.setLineWidth(block.seam > 0 ? 0.8 : 1.2); ctx.strokePath()
        ctx.setLineDash(phase: 0, lengths: [])
        ctx.addPath(dartPath.applying(t).cgPath)
        ctx.setStrokeColor(CGColor(red: 0.6, green: 0.1, blue: 0.2, alpha: 1)); ctx.setLineWidth(0.8); ctx.strokePath()
        ctx.restoreGState()
    }
}
