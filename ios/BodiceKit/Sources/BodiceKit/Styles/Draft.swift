// The style library (js/styles/draft.js): every garment the app drafts, by family. A block (the basic bodice, the basic
// skirt) is drafted by Bodice or Skirt; a style starts from its block and is made by the moves in Ops.swift. A drafted
// style is the block's result (so its steps, table and waist band stay) plus the style and its laid-out pieces.
import Foundation

/// A style's own measurement: its key, its label and the value used when it is not measured.
public struct StyleField: Equatable, Sendable {
    public let key: String, label: String, value: Double
}

/// What the picker shows of a style.
public struct StyleInfo: Equatable, Sendable {
    public let id: String
    public let family: String
    public let name: String
    /// "notes" (from the class notes) or "standard" (standard practice).
    public let fromNotes: String
    public var block = false
    public var base: String? = nil
    public var floor = false
    public var blazer = false
    public var fields: [StyleField] = []
}

/// A drafted style: its block (with the style's steps, width and bottom), its pieces laid out below the block.
public struct StyledDraft: Sendable {
    public var block: Block
    public var style: StyleInfo
    public var pieces: [StylePiece]
    public var allowances: [String: Double]
    public var firstStyleStep: String
}

public enum Styles {
    /// Every style, in the picker's order (js/styles/catalog.js).
    public static let all: [StyleInfo] = [
        StyleInfo(id: "bodice-basic", family: "bodice", name: "Basic bodice block", fromNotes: "notes", block: true),
        StyleInfo(id: "skirt-basic", family: "skirt", name: "Basic skirt block", fromNotes: "notes", block: true),
        StyleInfo(id: "skirt-one-dart", family: "skirt", name: "Skirt with 1 front dart", fromNotes: "notes", base: "skirt-basic"),
        StyleInfo(id: "skirt-aline-semi", family: "skirt", name: "Semi A-line", fromNotes: "notes", base: "skirt-basic"),
        StyleInfo(id: "skirt-aline-medium", family: "skirt", name: "Medium A-line", fromNotes: "notes", base: "skirt-basic"),
        StyleInfo(id: "skirt-aline-full", family: "skirt", name: "Full A-line", fromNotes: "notes", base: "skirt-basic"),
        StyleInfo(id: "skirt-pencil", family: "skirt", name: "Pencil skirt", fromNotes: "notes", base: "skirt-basic"),
        StyleInfo(id: "skirt-yoke", family: "skirt", name: "Yoke skirt", fromNotes: "notes", base: "skirt-basic"),
        StyleInfo(id: "skirt-panel", family: "skirt", name: "Panel skirt", fromNotes: "notes", base: "skirt-one-dart"),
        StyleInfo(id: "skirt-godet", family: "skirt", name: "Godet skirt", fromNotes: "notes", base: "skirt-panel",
                  fields: [StyleField(key: "godetStart", label: "Godet notch below waist", value: 8.5)]),
        StyleInfo(id: "skirt-wrap", family: "skirt", name: "Wrap skirt", fromNotes: "notes", base: "skirt-one-dart"),
    ]
    public static func byId(_ id: String) -> StyleInfo? { all.first { $0.id == id } }

    static let PIECE_GAP = 2.0
    /// Lay pieces out in a row below `top`, left to right, PIECE_GAP apart, tops aligned.
    static func layOut(_ pieces: [StylePiece], _ top: Double) -> [StylePiece] {
        var x = 0.0
        return pieces.map { pc in
            let b = bounds([pc.pts])
            let dx = x - b.minX, dy = top - b.maxY
            let mv = { (q: Pt) -> Pt in P(q.x + dx, q.y + dy) }
            var p = pc
            p.pts = shift(pc.pts, dx, dy)
            x += b.maxX - b.minX + PIECE_GAP
            p.darts = pc.darts.map { StyleDart(l: mv($0.l), apex: mv($0.apex), r: mv($0.r)) }
            p.notches = pc.notches.map(mv)
            p.lines = pc.lines.map { $0.map(mv) }
            return p
        }
    }

    /// Draft a style that is not a block: the block's result, the style's steps after the block's, and its pieces.
    public static func draft(_ id: String, _ m: Measurements, _ opt: DraftOptions = DraftOptions()) throws -> StyledDraft {
        guard let s = byId(id), !s.block else { throw DraftError(message: "Not a style: \(id)") }
        var base: Block
        let r: (pieces: [StylePiece], steps: [Step], allowances: [String: Double])
        if s.family == "skirt" {
            r = try SkirtStyles.draftSkirtStyle(s, m, opt)
            var o = opt
            o.pattern = 1
            base = try Skirt.computeSkirt(SkirtStyles.styleMeasures(s, m), o)
        } else {
            throw DraftError(message: "\(s.name) is not in the native app yet.")
        }
        let top = base.bottom - 3 // below the block (and a skirt block's waist band)
        let pieces = layOut(r.pieces, top)
        let b = bounds(pieces.map(\.pts))
        base.steps = base.steps.filter { $0.n != "C" } + r.steps + base.steps.filter { $0.n == "C" } // cutting last
        base.width = max(base.width, b.maxX)
        base.bottom = min(base.bottom, b.minY - 1)
        return StyledDraft(block: base, style: s, pieces: pieces, allowances: r.allowances, firstStyleStep: r.steps[0].n)
    }
}
