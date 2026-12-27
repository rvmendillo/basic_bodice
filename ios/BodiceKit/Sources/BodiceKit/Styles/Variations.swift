// Neckline and sleeve variations NOT from the class notes (js/styles/variations.js, story 10.8): standard practice,
// offered until the class notes for them arrive, marked "Not from class notes" (fromNotes "none").
import Foundation

enum Variations {
    static func curve(_ pts: Pt...) -> [Pt] { smooth(pts, 8) }
    /// y on a polyline at x, +∞ outside its span (nothing cut there).
    static func over(_ line: [Pt]) -> (Double) -> Double {
        let pts = line[0].x <= line[line.count - 1].x ? line : Array(line.reversed())
        return { x in
            if x < pts[0].x - 1e-9 || x > pts[pts.count - 1].x + 1e-9 { return .infinity }
            for i in 1..<pts.count where x <= pts[i].x + 1e-12 {
                let a = pts[i - 1], b = pts[i], d = b.x - a.x
                return a.y + (b.y - a.y) * (x - a.x) / (d == 0 ? 1 : d)
            }
            return pts[pts.count - 1].y
        }
    }
    static func along(_ a: Pt, _ b: Pt, _ d: Double) -> Pt { let L = dist(a, b); return P(a.x + (b.x - a.x) * d / L, a.y + (b.y - a.y) * d / L) }

    struct Neck { let name: String, wide: Double, depth: Double, back: Double, shape: String }
    static let NECKLINES: [(String, Neck)] = [
        ("scoop", Neck(name: "Scoop neckline", wide: 1, depth: 3, back: 0.75, shape: "round")),
        ("v", Neck(name: "V neckline", wide: 0.75, depth: 5, back: 0.5, shape: "v")),
        ("square", Neck(name: "Square neckline", wide: 1.25, depth: 2.5, back: 0.75, shape: "square")),
        ("sweetheart", Neck(name: "Sweetheart neckline", wide: 1, depth: 3.5, back: 0.5, shape: "sweetheart")),
        ("boat", Neck(name: "Boat (bateau) neckline", wide: 2.5, depth: 0.5, back: 0.5, shape: "boat")),
        ("keyhole", Neck(name: "Keyhole neckline", wide: 0.25, depth: 0.5, back: 0.25, shape: "keyhole")),
    ]
    static func neckLine(_ side: Pt, _ centre: Pt, _ shape: String) -> [Pt] {
        let dx = centre.x - side.x
        func at(_ t: Double, _ dy: Double = 0) -> Pt { P(side.x + dx * t, side.y + (centre.y - side.y) * t + dy) }
        switch shape {
        case "v": return [side, centre]
        case "square": return [side, P(side.x + dx * 0.02, centre.y), centre]
        case "sweetheart": return curve(side, at(0.35, 0.5), at(0.65, 1.1), P(centre.x - dx * 0.08, centre.y + 0.6), centre)
        case "boat": return curve(side, at(0.5, -0.15), centre)
        default: return curve(side, at(0.55, -0.55 * (centre.y - side.y) * 0.4 / max(1, abs(dx))), at(0.85, -0.1), centre)
        }
    }
    static func neckline(_ c: Block, _ n: Neck) -> StyleMake {
        let p = c.pts, e = BodiceStyles.blockEdges(c)
        let fSide = along(p["FNH"]!, p["FSP"]!, n.wide), fCentre = P(p["FWL"]!.x, p["FWL"]!.y - n.depth)
        let bSide = along(p["BNH"]!, p["BSP"]!, n.wide), bCentre = P(p["BWL"]!.x, p["BWL"]!.y - n.back)
        let front = over(neckLine(fSide, fCentre, n.shape)), back = over(neckLine(bSide, bCentre, n.shape == "v" || n.shape == "keyhole" ? "round" : n.shape))
        let mid = (p["BSS"]!.x + p["FSS"]!.x) / 2
        let bottom: (Double) -> Double = { _ in -1e9 }
        var pieces = [
            Bustier.band(BodiceStyles.makePiece("Bodice back", e.back, "Cut 2", "back"), { $0 < mid ? back($0) : .infinity }, bottom),
            Bustier.band(BodiceStyles.makePiece("Bodice front", e.front, "Cut 1 on fold", "front"), { $0 > mid ? front($0) : .infinity }, bottom),
        ]
        if n.shape == "keyhole" {
            let t: [Pt] = (0..<25).map { i -> Pt in
                let a: Double = Double(i) / 24 * 2 * Double.pi, c: Double = cos(a)
                let w: Double = 0.45 * abs(sin(a)) * (1 - c) / 2 * 2
                return P(fCentre.x - w, fCentre.y - 1.5 + 1.5 * c)
            }
            pieces[1].lines = (1..<t.count).map { [t[$0 - 1], t[$0]] }
        }
        let steps = [step("X1", n.name, "Not from class notes (standard practice). On the basic bodice: mark \(fmtIn(n.wide)) out along the shoulder from the neck point, \(fmtIn(n.depth)) down at CF and \(fmtIn(n.back)) at CB; draw the new neckline between (\(n.shape)); trace the front and back; face the neckline with a 2\" facing.")]
        return StyleMake(pieces: pieces, steps: steps, allowances: BodiceStyles.ALLOWANCES)
    }

    struct Sleeve { let name: String, length: Double?, flare: Double, puff: Double, drop: Double }
    static let SLEEVES: [(String, Sleeve)] = [
        ("cap", Sleeve(name: "Cap sleeve", length: 3, flare: 0, puff: 0, drop: 0)),
        ("puff", Sleeve(name: "Puff sleeve", length: 6, flare: 0.3, puff: 1, drop: 0)),
        ("bishop", Sleeve(name: "Bishop sleeve", length: nil, flare: 0.6, puff: 0, drop: 1)),
        ("bell", Sleeve(name: "Bell sleeve", length: nil, flare: 0.8, puff: 0, drop: 0)),
        ("flutter", Sleeve(name: "Flutter sleeve", length: 5, flare: 1, puff: 0, drop: 0)),
    ]
    static func sleeve(_ c: Block, _ m: Measurements, _ v: Sleeve) throws -> StyleMake {
        let s = try Sleeves.sleeveBlock(Sleeves.armholeOf(c), m, "loose")
        let u = untag(s.poly), cx = s.W / 2, A = s.A, L = v.length.map { A + $0 } ?? s.L
        let cut = Bustier.band(StylePiece(name: v.name, pts: u.pts, kinds: u.kinds, cut: "", color: "front"), { _ in 1e9 }, { _ in -L })
        var pc = cut
        pc.pts = cut.pts.map { q in
            let t = max(0, min(1, (-A - q.y) / max(1e-6, L - A))), k = 1 + v.flare * t
            let y = q.y <= -L + 1e-6 && v.drop != 0 ? q.y - v.drop * max(0, (cx - q.x) / cx) : q.y
            return P(cx + (q.x - cx) * k, q.y > -A ? q.y + v.puff * max(0, 1 - abs(q.x - cx) / cx) : y)
        }
        pc.name = v.name; pc.cut = "Cut 2"; pc.color = "front"; pc.lines = []
        let length = v.length.map { "\(fmtIn($0)) below the cap" } ?? "full length"
        let spread = v.flare != 0 ? "slash and spread the lower sleeve to \(Int(jsRound(v.flare * 100)))% more width at the hem" : "no spread"
        let puff = v.puff != 0 ? "; raise the crown \(fmtIn(v.puff)) and gather it into the armhole" : ""
        let drop = v.drop != 0 ? "; drop the back hem \(fmtIn(v.drop)) and gather it to a cuff" : ""
        let steps = [step("Y1", v.name, "Not from class notes (standard practice). From the basic sleeve block: \(length); \(spread)\(puff)\(drop).")]
        return StyleMake(pieces: [pc], steps: steps, allowances: Sleeves.ALLOWANCES)
    }

    static let STYLES: [StyleInfo] = NECKLINES.map { StyleInfo(id: "neck-\($0.0)", family: "neckline", name: $0.1.name, fromNotes: "none", base: "bodice-basic") }
        + SLEEVES.map { StyleInfo(id: "sleeve-\($0.0)", family: "sleeve", name: $0.1.name, fromNotes: "none", base: "sleeve-basic") }

    static func make(_ id: String, _ c: Block, _ m: Measurements) throws -> StyleMake? {
        if id.hasPrefix("neck-"), let n = NECKLINES.first(where: { "neck-\($0.0)" == id }) { return neckline(c, n.1) }
        if let v = SLEEVES.first(where: { "sleeve-\($0.0)" == id }) { return try sleeve(c, m, v.1) }
        return nil
    }
}
