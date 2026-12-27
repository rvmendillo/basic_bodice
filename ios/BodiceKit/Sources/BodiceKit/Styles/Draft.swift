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
    /// "notes" (from the class notes), "standard" (standard practice) or "none" (not from the class notes, story 10.8).
    public let fromNotes: String
    public var block = false
    public var base: String? = nil
    public var floor = false
    public var blazer = false
    /// Drafted as its own shape (circles, pleats), not from the block's pieces.
    public var shape = false
    /// Also takes the bodice measurements (a jumpsuit): Measure shows them all.
    public var bodice = false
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
    public static let all: [StyleInfo] = allBase + Kids.STYLES + Variations.STYLES
    static let allBase: [StyleInfo] = [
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
        StyleInfo(id: "skirt-ball", family: "skirt", name: "Ball skirt", fromNotes: "notes", base: "skirt-panel", floor: true,
                  fields: [FLOOR, StyleField(key: "ballGore", label: "Gore width at the hem", value: 10)]),
        StyleInfo(id: "skirt-trumpet", family: "skirt", name: "Trumpet skirt", fromNotes: "notes", base: "skirt-panel"),
        StyleInfo(id: "skirt-serpentina", family: "skirt", name: "Serpentina skirt", fromNotes: "notes", base: "skirt-panel", floor: true,
                  fields: [FLOOR, StyleField(key: "serpentinaGore", label: "Gore width (4\" for 45\" fabric, 6\" for 60\")", value: 6)]),
        StyleInfo(id: "skirt-mermaid", family: "skirt", name: "Mermaid skirt", fromNotes: "notes", base: "skirt-one-dart", floor: true,
                  fields: [FLOOR, StyleField(key: "mermaidSpread", label: "Spread at the hem, each cut", value: 2)]),
        StyleInfo(id: "skirt-culottes", family: "skirt", name: "Culottes", fromNotes: "notes", base: "skirt-aline-full",
                  fields: [StyleField(key: "riser", label: "Riser (crotch depth)", value: 10.5)]),
        StyleInfo(id: "skirt-circle-quarter", family: "skirt", name: "¼ circle skirt", fromNotes: "notes", base: "skirt-basic", shape: true),
        StyleInfo(id: "skirt-circle-half", family: "skirt", name: "½ circle skirt", fromNotes: "notes", base: "skirt-basic", shape: true),
        StyleInfo(id: "skirt-circle-full", family: "skirt", name: "Full circle skirt", fromNotes: "notes", base: "skirt-basic", shape: true),
        StyleInfo(id: "skirt-circle-double", family: "skirt", name: "Double full circle skirt", fromNotes: "notes", base: "skirt-basic", shape: true),
        StyleInfo(id: "skirt-pleat-half-knife", family: "skirt", name: "Half knife pleated skirt", fromNotes: "standard", base: "skirt-basic", shape: true),
        StyleInfo(id: "skirt-pleat-full-knife", family: "skirt", name: "Full knife pleated skirt", fromNotes: "standard", base: "skirt-basic", shape: true),
        StyleInfo(id: "skirt-pleat-half-box", family: "skirt", name: "Half box pleated skirt", fromNotes: "standard", base: "skirt-basic", shape: true),
        StyleInfo(id: "skirt-pleat-full-box", family: "skirt", name: "Full box pleated skirt", fromNotes: "standard", base: "skirt-basic", shape: true),
        StyleInfo(id: "skirt-var-peplum", family: "skirt", name: "Peplum skirt", fromNotes: "standard", base: "skirt-circle-full", shape: true,
                  fields: [StyleField(key: "peplumLength", label: "Peplum length", value: 8)]),
        StyleInfo(id: "skirt-var-mullet", family: "skirt", name: "Mullet (high-low) skirt", fromNotes: "standard", base: "skirt-circle-full", shape: true),
        StyleInfo(id: "skirt-var-handkerchief", family: "skirt", name: "Handkerchief skirt", fromNotes: "standard", base: "skirt-circle-full", shape: true),
        StyleInfo(id: "skirt-var-swirl", family: "skirt", name: "Swirl (bias cut-out) skirt", fromNotes: "standard", base: "skirt-circle-full", shape: true),
        StyleInfo(id: "skirt-var-bubble", family: "skirt", name: "Bubble skirt", fromNotes: "standard", base: "skirt-circle-full", shape: true),
        StyleInfo(id: "skirt-var-trumpet-knee", family: "skirt", name: "Trumpet with knee cut-out", fromNotes: "standard", base: "skirt-basic", floor: true, shape: true,
                  fields: [FLOOR] + KNEE),
        StyleInfo(id: "skirt-var-mermaid-knee", family: "skirt", name: "Mermaid with knee cut-out", fromNotes: "standard", base: "skirt-basic", floor: true, shape: true,
                  fields: [FLOOR] + KNEE),
        StyleInfo(id: "bodice-shoulder-dart", family: "bodice", name: "Style 2: shoulder bust dart", fromNotes: "notes", base: "bodice-basic"),
        StyleInfo(id: "bodice-side-dart", family: "bodice", name: "Style 3: side bust dart", fromNotes: "notes", base: "bodice-shoulder-dart"),
        StyleInfo(id: "bodice-princess-shoulder", family: "bodice", name: "Style 4: princess from the shoulder", fromNotes: "notes", base: "bodice-shoulder-dart"),
        StyleInfo(id: "bodice-princess-armhole", family: "bodice", name: "Style 5: princess from the armhole", fromNotes: "notes", base: "bodice-shoulder-dart"),
        StyleInfo(id: "blazer-basic", family: "blazer", name: "Basic blazer block", fromNotes: "notes", base: "bodice-basic", blazer: true, fields: Blazer.FIELDS),
        StyleInfo(id: "blazer-three-panel", family: "blazer", name: "Classic three-panel blazer", fromNotes: "notes", base: "blazer-basic", blazer: true, fields: Blazer.FIELDS),
        StyleInfo(id: "sleeve-basic", family: "sleeve", name: "Basic sleeve block (loose)", fromNotes: "notes", base: "bodice-basic", fields: Sleeves.FIELDS),
        StyleInfo(id: "sleeve-basic-fitted", family: "sleeve", name: "Basic sleeve block (fitted)", fromNotes: "notes", base: "bodice-basic", fields: Sleeves.FIELDS),
        StyleInfo(id: "sleeve-blazer", family: "sleeve", name: "Basic blazer sleeve block", fromNotes: "notes", base: "blazer-basic", blazer: true, fields: Blazer.FIELDS + Sleeves.FIELDS),
        StyleInfo(id: "sleeve-tailored", family: "sleeve", name: "Tailored two-piece sleeve", fromNotes: "notes", base: "sleeve-blazer", blazer: true, fields: Blazer.FIELDS + Sleeves.FIELDS),
        StyleInfo(id: "collar-neckline", family: "collar", name: "Neckline adjustment", fromNotes: "notes", base: "bodice-basic"),
        StyleInfo(id: "collar-stand", family: "collar", name: "Collar stand", fromNotes: "notes", base: "collar-neckline"),
        StyleInfo(id: "collar-fall", family: "collar", name: "Basic collar fall", fromNotes: "notes", base: "collar-stand"),
        StyleInfo(id: "collar-trubenized", family: "collar", name: "Trubenized collar", fromNotes: "notes", base: "collar-fall"),
        StyleInfo(id: "collar-sports", family: "collar", name: "Sports collar", fromNotes: "notes", base: "collar-neckline"),
        StyleInfo(id: "collar-shawl", family: "collar", name: "Shawl collar", fromNotes: "notes", base: "blazer-basic", blazer: true, fields: Blazer.FIELDS + [Collars.BUTTON]),
        StyleInfo(id: "collar-notch", family: "collar", name: "Tailored notch collar", fromNotes: "notes", base: "blazer-basic", blazer: true,
                  fields: Blazer.FIELDS + [Collars.BUTTON, Collars.LAPEL]),
        StyleInfo(id: "pants-pleated", family: "pants", name: "Pleated pants", fromNotes: "notes", base: "skirt-basic", fields: Pants.FIELDS),
        StyleInfo(id: "pants-jeans", family: "pants", name: "Jeans (stretch)", fromNotes: "notes", base: "skirt-basic", fields: Pants.FIELDS),
        StyleInfo(id: "pants-bootleg", family: "pants", name: "Bootleg jeans", fromNotes: "notes", base: "pants-jeans", fields: Pants.FIELDS),
        StyleInfo(id: "pants-jumpsuit", family: "pants", name: "Jumpsuit", fromNotes: "notes", base: "pants-pleated", bodice: true, fields: Pants.FIELDS),
        StyleInfo(id: "pants-low-waist", family: "pants", name: "Low-waist jeans", fromNotes: "notes", base: "pants-jeans", fields: Pants.FIELDS),
        StyleInfo(id: "bustier-contour", family: "bustier", name: "Bustier I: contour fit", fromNotes: "notes", base: "bodice-princess-shoulder"),
        StyleInfo(id: "bustier-cup", family: "bustier", name: "Bustier III: with cup", fromNotes: "notes", base: "bustier-contour"),
        StyleInfo(id: "stretch-bias-bodice", family: "stretch", name: "Bias bodice block (stretch)", fromNotes: "notes", base: "bodice-basic"),
        StyleInfo(id: "stretch-fitted-sleeve", family: "stretch", name: "Fitted sleeve block (stretch)", fromNotes: "notes", base: "stretch-bias-bodice", fields: Stretch.SLEEVE_FIELDS),
        StyleInfo(id: "stretch-swimsuit", family: "stretch", name: "One-piece swimsuit (full)", fromNotes: "notes", base: "stretch-bias-bodice", fields: Stretch.CROTCH),
        StyleInfo(id: "stretch-swimsuit-cheeky", family: "stretch", name: "One-piece swimsuit (cheeky)", fromNotes: "notes", base: "stretch-swimsuit", fields: Stretch.CROTCH),
        StyleInfo(id: "stretch-swimsuit-brazilian", family: "stretch", name: "One-piece swimsuit (Brazilian)", fromNotes: "notes", base: "stretch-swimsuit", fields: Stretch.CROTCH),
        StyleInfo(id: "stretch-butterfly-sleeve", family: "stretch", name: "Butterfly sleeve (Filipiniana)", fromNotes: "notes", base: "bodice-basic", fields: [StyleField(key: "armhole", label: "Armhole", value: 16.5)]),
    ]
    static let FLOOR = StyleField(key: "floorLength", label: "Floor length (waist to floor)", value: 40)
    static let KNEE = [StyleField(key: "kneeLevel", label: "Knee level (waist to knee)", value: 22), StyleField(key: "kneeRound", label: "Knee round", value: 15)]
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

    /// A bodice, blazer, sleeve or collar style's moves on its block.
    static func make(_ s: StyleInfo, _ c: Block, _ m: Measurements) throws -> StyleMake? {
        switch s.family {
        case "bodice": return try BodiceStyles.make(s.id, c, m)
        case "blazer": return try Blazer.make(s.id, c, m)
        case "sleeve": return try Sleeves.make(s.id, c, m) ?? Variations.make(s.id, c, m)
        case "neckline": return try Variations.make(s.id, c, m)
        case "collar": return try Collars.make(s.id, c, m)
        case "bustier": return try Bustier.make(s.id, c, m)
        case "stretch": return try Stretch.make(s.id, m)
        case "kids": return try Kids.make(s.id, m)
        default: return nil
        }
    }

    /// Draft a style that is not a block: the block's result, the style's steps after the block's, and its pieces.
    public static func draft(_ id: String, _ m: Measurements, _ opt: DraftOptions = DraftOptions()) throws -> StyledDraft {
        guard let s = byId(id), !s.block else { throw DraftError("Not a style: \(id)") }
        var base: Block
        let r: (pieces: [StylePiece], steps: [Step], allowances: [String: Double])
        if s.family == "skirt" || s.family == "pants" { // pants take the skirt's measurements (story 10.8)
            r = try SkirtStyles.draftSkirtStyle(s, m, opt)
            var o = opt
            o.pattern = 1
            base = try Skirt.computeSkirt(SkirtStyles.styleMeasures(s, m), o)
        } else { // the bodice block (Pattern 2: one front dart) or the blazer block, measured by the style
            if s.blazer {
                base = try Blazer.computeBlazer(m, opt)
            } else {
                var o = opt
                o.pattern = 2
                base = try Bodice.compute(m, o)
            }
            guard let made = try make(s, base, m) else { throw DraftError("Unknown style: \(s.id)") }
            r = (made.pieces, made.steps, made.allowances)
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

/// The style's pieces as outlines (js/draw.js `styleOutlines`): each edge straight, with the allowance of its kind (0 with
/// no seam allowance, and on a fold; a kind with none takes the side's). A skirt style keeps its block's waist band.
public func styleOutlines(_ d: StyledDraft) -> [Outline] {
    let seam = d.block.seam, a = d.allowances
    let out = d.pieces.map { pc -> Outline in
        let n = pc.pts.count
        let sa = pc.kinds.map { k -> Double in seam == 0 || k == "fold" ? 0 : a[k] ?? a["side"] ?? 0 }
        return Outline(pts: pc.pts, sa: sa, paths: pc.pts.indices.map { [.M(pc.pts[$0]), .L(pc.pts[($0 + 1) % n])] }, starts: Array(pc.pts.indices))
    }
    return d.block.garment == .skirt ? out + [pieceOutlines(d.block)[2]] : out
}
