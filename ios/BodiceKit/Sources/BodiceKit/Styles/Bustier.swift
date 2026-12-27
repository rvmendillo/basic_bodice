// Bustiers from the class notes (js/styles/bustier.js, story 10.8): I. contour fit, on Style 4 (princess from the
// shoulder), and III. with cup. Style 4's panels cut between a new top (sweetheart) and a new hem.
import Foundation

enum Bustier {
    static let OWN: [String: Double] = ["neck": 0.5, "side": 0.5, "panel": 0.5, "cb": 0.5, "hem": 0.5] // 4/8 all round (the notes)
    static let ALLOWANCES: [String: Double] = BodiceStyles.ALLOWANCES.merging(OWN) { _, b in b }

    /// y on a polyline (x increasing or decreasing) at x, held level past its ends.
    static func yAt(_ line: [Pt], _ x: Double) -> Double {
        let pts = line[0].x <= line[line.count - 1].x ? line : Array(line.reversed())
        if x <= pts[0].x { return pts[0].y }
        for i in 1..<pts.count where x <= pts[i].x {
            let a = pts[i - 1], b = pts[i], d = b.x - a.x
            return a.y + (b.y - a.y) * (x - a.x) / (d == 0 ? 1 : d)
        }
        return pts[pts.count - 1].y
    }
    /// A piece cut to where y ≤ top(x) (new edges: `topKind`) and then y ≥ bottom(x) (new edges: "hem").
    static func band(_ pc: StylePiece, _ top: (Double) -> Double, _ bottom: (Double) -> Double, _ topKind: String = "neck") -> StylePiece {
        func cut(_ pts: [Pt], _ kinds: [String], _ keep: (Pt) -> Bool, _ f: (Double) -> Double, _ kind: String) -> ([Pt], [String]) {
            var op: [Pt] = [], ok: [String] = []
            let n = pts.count
            func cross(_ a: Pt, _ b: Pt) -> Pt {
                var lo = 0.0, hi = 1.0
                func g(_ t: Double) -> Double { let x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t; return y - f(x) }
                let s = jsSign(g(0))
                for _ in 0..<40 { let m = (lo + hi) / 2; if jsSign(g(m)) == s { lo = m } else { hi = m } }
                let t = (lo + hi) / 2
                return P(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)
            }
            for i in 0..<n {
                let a = pts[i], b = pts[(i + 1) % n], ka = keep(a), kb = keep(b)
                if ka { op.append(a); ok.append(kinds[i]) }
                if ka != kb { op.append(cross(a, b)); ok.append(ka ? kind : kinds[i]) }
            }
            return (op, ok)
        }
        var (pts, kinds) = cut(pc.pts, pc.kinds, { $0.y <= top($0.x) + 1e-9 }, top, topKind)
        (pts, kinds) = cut(pts, kinds, { $0.y >= bottom($0.x) - 1e-9 }, bottom, "hem")
        func inside(_ q: Pt) -> Bool { q.y <= top(q.x) + 1e-6 && q.y >= bottom(q.x) - 1e-6 }
        var out = pc
        out.pts = pts; out.kinds = kinds; out.darts = pc.darts.filter { inside($0.apex) }; out.notches = pc.notches.filter(inside); out.lines = []
        return out
    }
    struct Lines {
        let top: (Double) -> Double, bottom: (Double) -> Double, BP: Pt, radius: Double, cfX: Double
    }
    static func lines(_ c: Block, _ m: Measurements, _ cup: Bool) -> Lines {
        let p = c.pts, BP = p["BustPt"]!, cfX = p["FWL"]!.x, bustY = c.summary["bustY"]!, mid = (p["BSS"]!.x + p["FSS"]!.x) / 2
        let radius = m.bust >= 40 ? 3.75 : 2.5
        let sideTopF = p["frontUSLTop"]!.y + 2.0 / 8, sideTopB = p["backUSLTop"]!.y + 2.0 / 8
        let cfTop = bustY + (cup ? 0.5 - 4.0 / 8 : 0.5)
        let front = smooth([P(p["FSS"]!.x - 0.25, sideTopF), P(BP.x, BP.y + 1), P((BP.x + cfX) / 2, BP.y + 0.6), P(cfX, cfTop)], 8)
        let backTop = sideTopB - 4.0 / 8
        let hemF = smooth([P(p["FSS"]!.x, -2), P((p["FSS"]!.x + cfX) / 2, -3.2), P(cfX, -4)], 8)
        let hemB = smooth([P(0, -4), P(p["BSS"]!.x / 2, -3.2), P(p["BSS"]!.x, -2)], 8)
        return Lines(top: { $0 < mid ? backTop : yAt(front, $0) }, bottom: { $0 < mid ? yAt(hemB, $0) : yAt(hemF, $0) }, BP: BP, radius: radius, cfX: cfX)
    }

    static func contour(_ c: Block, _ m: Measurements, cup: Bool = false) throws -> StyleMake {
        guard let base = try BodiceStyles.make("bodice-princess-shoulder", c, m) else { throw DraftError("Style 4 is missing") }
        let L = lines(c, m, cup)
        // strapless: what is left of an armhole below the new top is the side seam
        var pieces = base.pieces.map { band($0, L.top, L.bottom) }.filter { $0.pts.count >= 3 }.map { pc -> StylePiece in
            var o = pc
            o.kinds = pc.kinds.map { $0 == "armhole" ? "side" : $0 == "shoulder" ? "neck" : $0 }
            return o
        }
        let circle: [Pt] = (0..<25).map { i -> Pt in
            let a: Double = Double(i) / 24 * 2 * Double.pi
            let x: Double = L.BP.x + L.radius * cos(a), y: Double = L.BP.y + L.radius * sin(a)
            return P(x, y)
        }
        let cfIndex = pieces.firstIndex { $0.name == "CF" } ?? pieces.count - 1
        pieces[cfIndex].lines = (1..<circle.count).map { [circle[$0 - 1], circle[$0]] }
        var steps = [
            step("B1", "Bust circle", "A circle \(fmtIn(L.radius)) from the bust point (2 4/8 for the model; 3 4/8 to 4 for plus sizes)."),
            step("B2", "Dart intake", "Mark 2/8 out on both sides of the front waist dart opening; square up to the circle; the dart tip 1 below the bust point to the new panel seam by curve; the new opening to the panel seam at the hip."),
            step("B3", "Underarm side length", "Mark in 2/8 from the USL at the armhole; the new USL from FSS to the 2/8 mark, extended up 4/8 and squared in 4/8."),
            step("B4", "Neckline", "Close the shoulder panel seam for now; shape the neckline (sweetheart) from the new USL to CF\(cup ? ", CF marked in 4/8 at the bust line" : ""); open the shoulder seam: SF in 2/8 at the shoulder seam to 1 above the bust point, CF from the bust-distance line to the bust point. Mark 3/8 above and below CF at the bust line to the bust point: close that dart when tracing."),
            step("B5", "Back", "USL in 2/8 at the armhole; BSS to the mark, exceeded 4/8, marked in 4/8; the back neckline squared left from it, parallel to the bust line."),
            step("B6", "Hem", "Front: 2 down from FSS and 4 from CF, panel seam closed, by curve. Back: 2 down from BSS and 4 from CB, waist dart closed, by curve. For a volume (circle) skirt, the hem 2 below the waist."),
            step("B7", "Notes", "Use a cotton invisible zipper, not nylon. Allowances 4/8 all sides and at CB; CF on the fold."),
        ]
        if cup {
            let r = L.radius, c0 = L.BP, n = 16
            let lower = (0...n).map { i -> Pt in let a = Double.pi + Double(i) / Double(n) * .pi; return P(c0.x + r * cos(a), c0.y + r * 0.8 * sin(a)) }
            func topAt(_ x: Double) -> Double { max(c0.y + 0.4, min(L.top(x), c0.y + r)) }
            let upper = (0...n).map { i -> Pt in let x = c0.x + r - Double(i) / Double(n) * 2 * r; return P(x, topAt(x)) }
            let upperPts = [P(c0.x - r, c0.y), P(c0.x + r, c0.y)] + upper
            pieces.append(StylePiece(name: "Upper cup", pts: upperPts, kinds: upperPts.indices.map { $0 == 0 ? "panel" : "neck" }, cut: "Cut 2 self, 2 lining", color: "front"))
            pieces.append(StylePiece(name: "Lower cup", pts: lower, kinds: lower.map { _ in "panel" }, cut: "Cut 2 self, 2 lining", color: "front"))
            steps.append(step("B8", "Bust cup", "Close the waist dart for now and shape the underbust with the underwire or bust pad (the right size). Lower cut-out within the underwire shaping; upper cut-out with the shoulder panel closed."))
        }
        return StyleMake(pieces: pieces, steps: steps, allowances: ALLOWANCES)
    }

    static func make(_ id: String, _ c: Block, _ m: Measurements) throws -> StyleMake? {
        switch id {
        case "bustier-contour": return try contour(c, m)
        case "bustier-cup": return try contour(c, m, cup: true)
        default: return nil
        }
    }
}
