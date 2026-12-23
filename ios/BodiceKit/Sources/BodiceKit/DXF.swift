// DXF-AAMA export, ported from js/dxf.js: one BLOCK per piece on the AAMA layers
// (1 cut, 14 sew, 7 grain, 6 mirror (fold), 15 annotation text). ASCII DXF (R12 entities), inches.
import Foundation

public enum AAMA {
    public static let CUT = 1, NOTCH = 4, MIRROR = 6, GRAIN = 7, INTERNAL = 8, SEW = 14, TEXT = 15
}

/// A piece to export: name, quantity, cut line, sew line (with seam allowance), fold line.
public struct DXFPiece: Equatable, Sendable {
    public let name: String
    public let qty: Int
    public let cut: [Pt]
    public let sew: [Pt]?
    public let fold: (Pt, Pt)?
    /// The axis the straight grain runs along: "y" (the centre lines), or "x" for a band over three times longer than
    /// it is wide (a waist band is cut with its length along the grain; js `dxfPieces`).
    public let grain: String
    /// A style piece's notches and inner lines (pleat folds, sleeve lines, the facing).
    public var notches: [Pt] = []
    public var lines: [[Pt]] = []
    public static func == (a: DXFPiece, b: DXFPiece) -> Bool {
        a.name == b.name && a.qty == b.qty && a.cut == b.cut && a.sew == b.sew && a.fold?.0 == b.fold?.0 && a.fold?.1 == b.fold?.1 && a.grain == b.grain
            && a.notches == b.notches && a.lines == b.lines
    }
}

public enum DXF {
    static func n(_ v: Double) -> String { jsString(jsRound(v * 10000) / 10000) }
    static func pair(_ code: Int, _ value: String) -> String { "\(code)\n\(value)" }
    static func pair(_ code: Int, _ value: Int) -> String { "\(code)\n\(value)" }

    static func polyline(_ pts: [Pt], _ layer: Int) -> [String] {
        var out = [pair(0, "POLYLINE"), pair(8, layer), pair(66, 1), pair(70, 1)]
        for p in pts { out += [pair(0, "VERTEX"), pair(8, layer), pair(10, n(p.x)), pair(20, n(p.y))] }
        out.append(pair(0, "SEQEND"))
        return out
    }
    static func line(_ a: Pt, _ b: Pt, _ layer: Int) -> [String] {
        [pair(0, "LINE"), pair(8, layer), pair(10, n(a.x)), pair(20, n(a.y)), pair(11, n(b.x)), pair(21, n(b.y))]
    }
    static func text(_ at: Pt, _ s: String, _ layer: Int, _ h: Double = 0.25) -> [String] {
        let clean = s.replacingOccurrences(of: "\r", with: " ").replacingOccurrences(of: "\n", with: " ")
        return [pair(0, "TEXT"), pair(8, layer), pair(10, n(at.x)), pair(20, n(at.y)), pair(40, n(h)), pair(1, clean)]
    }

    /// The pieces to export (js `dxfPieces`).
    public static func pieces(_ c: Block) -> [DXFPiece] {
        let names = c.garment == .skirt ? ["Skirt back", "Skirt front", "Waist band"] : ["Bodice back", "Bodice front"]
        return pieceOutlines(c).enumerated().map { i, piece in
            let anySA = piece.sa.contains { $0 > 0 }
            let seamed = c.seam > 0 && anySA
            let fi = piece.sa[0] == 0 && anySA ? 0 : -1
            let fold: (Pt, Pt)? = fi >= 0 ? (piece.pts[fi], piece.pts[(fi + 1) % piece.pts.count]) : nil
            let xs = piece.pts.map(\.x), ys = piece.pts.map(\.y)
            let grain = xs.max()! - xs.min()! > 3 * (ys.max()! - ys.min()!) ? "x" : "y"
            return DXFPiece(name: names[i], qty: fold != nil ? 1 : 2, cut: seamed ? offsetOutline(piece) : piece.pts,
                            sew: seamed ? piece.pts : nil, fold: fold, grain: grain)
        }
    }

    /// A style's pieces to export (js `dxfPieces` of a drafted style): the quantity from its "Cut n", the fold where an edge
    /// is on the fold; a skirt style's waist band as the block's.
    public static func pieces(_ d: StyledDraft) -> [DXFPiece] {
        let names = d.pieces.map(\.name) + (d.block.garment == .skirt ? ["Waist band"] : [])
        return styleOutlines(d).enumerated().map { i, piece in
            let pc: StylePiece? = i < d.pieces.count ? d.pieces[i] : nil
            let anySA = piece.sa.contains { $0 > 0 }
            let seamed = d.block.seam > 0 && anySA
            let fi = pc.map { $0.kinds.firstIndex(of: "fold") ?? -1 } ?? (piece.sa[0] == 0 && anySA ? 0 : -1)
            let fold: (Pt, Pt)? = fi >= 0 ? (piece.pts[fi], piece.pts[(fi + 1) % piece.pts.count]) : nil
            let qty = pc.map { qtyOf($0.cut) } ?? (fold != nil ? 1 : 2)
            let xs = piece.pts.map(\.x), ys = piece.pts.map(\.y)
            let grain = xs.max()! - xs.min()! > 3 * (ys.max()! - ys.min()!) ? "x" : "y"
            return DXFPiece(name: names[i], qty: qty, cut: seamed ? offsetOutline(piece) : piece.pts, sew: seamed ? piece.pts : nil, fold: fold, grain: grain,
                            notches: pc?.notches ?? [], lines: pc?.lines ?? [])
        }
    }
    /// The first number of a piece's cut ("Cut 4 (lining)" -> 4), or 1.
    static func qtyOf(_ cut: String) -> Int {
        let digits = cut.drop { !$0.isNumber }.prefix { $0.isNumber }
        return Int(digits) ?? 1
    }

    /// The DXF-AAMA text for block `c` (js `toDXF`).
    public static func toDXF(_ c: Block, size: String = "", style: String = "Basic Bodice Block") -> String { render(pieces(c), size: size, style: style) }
    /// The DXF-AAMA text for a drafted style.
    public static func toDXF(_ d: StyledDraft, size: String = "", style: String) -> String { render(pieces(d), size: size, style: style) }

    static func render(_ list: [DXFPiece], size: String, style: String) -> String {
        var blocks: [String] = [], inserts: [String] = []
        for (i, p) in list.enumerated() {
            let id = "P\(i + 1)"
            let xs = p.cut.map(\.x), ys = p.cut.map(\.y)
            let midP = P((xs.min()! + xs.max()!) / 2, (ys.min()! + ys.max()!) / 2), h = ys.max()! - ys.min()!, w = xs.max()! - xs.min()!
            var body = [pair(0, "BLOCK"), pair(8, 0), pair(2, id), pair(70, 0), pair(10, 0), pair(20, 0)]
            body += polyline(p.cut, AAMA.CUT)
            if let sew = p.sew { body += polyline(sew, AAMA.SEW) }
            body += p.grain == "x" ? line(P(midP.x - w * 0.3, midP.y), P(midP.x + w * 0.3, midP.y), AAMA.GRAIN) // a band: along its length
                : line(P(midP.x, midP.y - h * 0.3), P(midP.x, midP.y + h * 0.3), AAMA.GRAIN)
            if let f = p.fold { body += line(f.0, f.1, AAMA.MIRROR) }
            for l in p.lines where l.count > 1 { body += line(l[0], l[1], AAMA.INTERNAL) } // pleat folds and other inner lines
            for q in p.notches { body += line(P(q.x - 0.15, q.y), P(q.x + 0.15, q.y), AAMA.NOTCH) } // a style's notches
            body += text(P(midP.x - 1, midP.y + 0.6), "Piece Name: \(p.name)", AAMA.TEXT)
            body += text(P(midP.x - 1, midP.y + 0.2), "Size: \(size.isEmpty ? "-" : size)", AAMA.TEXT)
            body += text(P(midP.x - 1, midP.y - 0.2), "Quantity: \(p.qty)", AAMA.TEXT)
            body += text(P(midP.x - 1, midP.y - 0.6), "Style Name: \(style)", AAMA.TEXT)
            body += [pair(0, "ENDBLK"), pair(8, 0)]
            blocks += body
            inserts += [pair(0, "INSERT"), pair(8, 0), pair(2, id), pair(10, 0), pair(20, 0)]
        }
        let all = [pair(0, "SECTION"), pair(2, "HEADER"), pair(9, "$ACADVER"), pair(1, "AC1009"), pair(9, "$MEASUREMENT"), pair(70, 0),
                   pair(9, "$INSUNITS"), pair(70, 1), pair(0, "ENDSEC"),
                   pair(0, "SECTION"), pair(2, "BLOCKS")] + blocks + [pair(0, "ENDSEC"),
                   pair(0, "SECTION"), pair(2, "ENTITIES")] + inserts + [pair(0, "ENDSEC"), pair(0, "EOF")]
        return all.joined(separator: "\n") + "\n"
    }
}
