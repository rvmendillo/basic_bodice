// Skirt styles II (js/styles/skirts2.js): ball, trumpet, serpentina, mermaid, culottes, circle skirts, pleated skirts
// and the circle-skirt variations. Parts the notes name without steps follow standard pattern-making practice and are
// marked so. Line for line with the JS, for the goldens.
import Foundation

enum SkirtStyles2 {
    typealias S = SkirtStyles
    static let ALLOWANCES: [String: [String: Double]] = [
        "ball": ["waist": 2.0 / 8, "side": 4.0 / 8, "cb": 6.0 / 8, "hem": 4.0 / 8, "panel": 4.0 / 8],
        "trumpet": ["waist": 2.0 / 8, "side": 4.0 / 8, "cb": 6.0 / 8, "hem": 4.0 / 8, "panel": 4.0 / 8, "front": 4.0 / 8],
        "serpentina": ["waist": 2.0 / 8, "side": 4.0 / 8, "cb": 6.0 / 8, "hem": 4.0 / 8, "panel": 4.0 / 8],
        "mermaid": ["waist": 2.0 / 8, "side": 4.0 / 8, "cb": 6.0 / 8, "hem": 4.0 / 8, "front": 4.0 / 8],
        "culottes": ["waist": 2.0 / 8, "side": 4.0 / 8, "cb": 6.0 / 8, "hem": 4.0 / 8, "inseam": 6.0 / 8, "crotch": 6.0 / 8, "front": 6.0 / 8],
        "circle": ["waist": 2.0 / 8, "side": 4.0 / 8, "cb": 6.0 / 8, "hem": 2.0 / 8],
        "pleat": ["waist": 2.0 / 8, "side": 4.0 / 8, "cb": 6.0 / 8, "hem": 10.0 / 8],
    ]

    // ---- helpers ----
    /// The x where a piece's seam of `kind` crosses height y, or nil.
    static func seamAt(_ pc: StylePiece, _ kind: String, _ y: Double) -> Double? {
        for i in pc.pts.indices {
            let a = pc.pts[i], b = pc.pts[(i + 1) % pc.pts.count]
            if pc.kinds[i] == kind && (a.y - y) * (b.y - y) <= 0 && a.y != b.y { return a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y) }
        }
        return nil
    }
    /// The seam that runs down to the hem at x, at height y: the point is put in the outline.
    static func insertAt(_ pts: [Pt], _ x: Double, _ y: Double) throws -> (pts: [Pt], g: Pt) {
        var best: (i: Int, q: Pt)? = nil
        for i in pts.indices {
            let a = pts[i], b = pts[(i + 1) % pts.count]
            if abs(a.y - y) < 1e-9 && abs(a.x - x) < 1.5 { return (pts, a) }
            if (a.y - y) * (b.y - y) >= 0 { continue }
            let q = P(a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y), y)
            if abs(q.x - x) < 1.5 && (best == nil || abs(q.x - x) < abs(best!.q.x - x)) { best = (i, q) }
        }
        guard let best else { throw DraftError("No seam reaches the gore level there.") }
        return (Array(pts[...best.i]) + [best.q] + Array(pts[(best.i + 1)...]), best.q)
    }
    /// A gore at a vertical seam (at x): from (x, fromY) the seam goes straight out to `w` beyond x at the hem.
    static func addGore(_ pts: [Pt], _ x: Double, _ dir: Double, _ fromY: Double, _ w: Double, _ hemY: Double) throws -> [Pt] {
        if !(w > 0) || !(fromY > hemY + 1) { throw DraftError("The gore needs a positive width and must start above the hem.") }
        let ins = try insertAt(pts, x, fromY)
        var out = ins.pts
        guard let k = out.firstIndex(where: { abs($0.x - x) < 1e-6 && abs($0.y - hemY) < 1e-6 }) else { throw DraftError("A gore needs a seam that reaches the hem.") }
        let g = ins.g, end = P(x + dir * w, hemY), L = dist(g, end)
        let corner = P(end.x + (g.x - end.x) * 0.5 / L, end.y + (g.y - end.y) * 0.5 / L)
        let inward = P(x - dir * min(2, w / 3), hemY) // where the curve meets the original hem
        let curve = smooth([corner, P(x, hemY), inward], 6)
        let prev = out[(k - 1 + out.count) % out.count], seamFirst = abs(prev.x - x) < 1e-6 && prev.y > hemY
        let rep = seamFirst ? curve : Array(curve.reversed())
        out = Array(out[..<k]) + rep + Array(out[(k + 1)...])
        return dedupe(out)
    }
    /// Notches where a piece's seams cross a level: the outline's points at that height.
    static func levelNotches(_ pc: StylePiece, _ y: Double) -> StylePiece {
        var p = pc
        p.notches = pc.notches + pc.pts.filter { abs($0.y - y) < 1e-6 }
        return p
    }
    /// A piece with explicit edge kinds (circles, pleats, crotches).
    static func shaped(_ name: String, _ pts: [Pt], _ kinds: [String], _ cut: String, _ color: String) -> StylePiece {
        StylePiece(name: name, pts: pts, kinds: kinds, cut: cut, color: color)
    }
    static func minX(_ pts: [Pt]) -> Double { pts.map(\.x).min() ?? .infinity }
    static func maxX(_ pts: [Pt]) -> Double { pts.map(\.x).max() ?? -.infinity }
    static func minY(_ pts: [Pt]) -> Double { pts.map(\.y).min() ?? .infinity }

    /// The gores of the ball and serpentina skirts on every seam of every panel.
    static func gored(_ b: SkirtBlock, _ pn: StyleMake, _ level: Double, _ w: Double) throws -> [StylePiece] {
        try pn.pieces.map { pc -> StylePiece in
            var pts = pc.pts
            for kind in ["panel", "side", "cb"] {
                guard let x = seamAt(pc, kind, b.hemY + 0.5) else { continue }
                let cx = (minX(pc.pts) + maxX(pc.pts)) / 2 // the piece's middle: gores go away from it
                pts = try addGore(pts, x, x > cx ? 1 : -1, level, w, b.hemY)
            }
            let o = KindOpts(cbX: pc.kinds.contains("cb") ? minX(pc.pts) : nil, foldX: pc.kinds.contains("fold") ? b.cfX : nil, hemY: b.hemY)
            return levelNotches(S.piece(pc.name, pts, o, pc.cut, pc.color), level)
        }
    }

    static func ball(_ b: SkirtBlock, _ m: Measurements) throws -> StyleMake {
        let pn = S.panels(b), w = m.value("ballGore") ?? 10, hip1 = -3.5
        let pieces = try gored(b, pn, hip1, w)
        let steps = pn.steps + [
            step("B1", "1st hip level", "From CF-Waist mark down 3 4/8 and square left until CB. This is where the gore point starts."),
            step("B2", "Cut and label", "Cut the pattern and label CF, SF, SB and CB."),
            step("B3", "Gore", "Place CF on new pattern paper. From the panel seam at the hem, square out the gore width (\(fmtIn(w))). Connect it to the 1st hip level at the panel seam with a straight line."),
            step("B4", "Hem finish", "From the gore width, mark up 4/8 along the panel seam and connect to the original hemline by curve. (Standard practice: the curve rejoins the hem up to 2\" in.)"),
            step("B5", "All panels", "Add gores on both sides of SF, SB and CB at the hem line. Finish the hemline by curve."),
        ]
        return StyleMake(pieces: pieces, steps: steps, allowances: ALLOWANCES["ball"]!)
    }

    static func need16(_ b: SkirtBlock) throws { if b.hemY > -20 { throw DraftError("This style needs a skirt length of at least 20\".") } }

    static func serpentina(_ b: SkirtBlock, _ m: Measurements) throws -> StyleMake {
        try need16(b)
        let pn = S.panels(b), w = m.value("serpentinaGore") ?? 6, at = -16.0
        let pieces = try gored(b, pn, at, w)
        let steps = pn.steps + [
            step("S1", "16\" level", "Mark down 16\" from CF-Waist and square left until CB; the 16\" marks on all panels aligned. Label CF, SF, SB and CB."),
            step("S2", "CF gore", "Place the CF panel on new pattern paper. From the panel seam at the hem, square out the gore width (\(fmtIn(w)): 4\" for 45\" fabric, 6\" for 60\"). Connect it to the 16\" level at the panel seam with a straight line."),
            step("S3", "Hem finish", "From the gore width, mark up 4/8 along the new seam and connect to the original hemline by curve. (Standard practice: the curve rejoins the hem up to 2\" in.)"),
            step("S4", "SF, SB, CB", "Add gores on both sides of the hem line. Apply the same hemline finish."),
        ]
        return StyleMake(pieces: pieces, steps: steps, allowances: ALLOWANCES["serpentina"]!)
    }

    static func atY(_ y: Double) -> (Pt, Pt) -> Pt { { a, c in P(a.x + (c.x - a.x) * (y - a.y) / (c.y - a.y), y) } }

    /// Open a piece along the horizontal at `y`: the part below turns about one hinge, or is slashed and turns about two.
    static func openAt(_ pts: [Pt], _ y: Double, _ hinges: [Pt], _ open: Double) throws -> [Pt] {
        let up = clip(pts, { $0.y >= y - 1e-9 }, atY(y))
        let low = clip(pts, { $0.y <= y + 1e-9 }, atY(y))
        let xs = up.filter { abs($0.y - y) < 1e-6 }.map(\.x), xl = xs.min() ?? .infinity, xr = xs.max() ?? -.infinity
        let L = P(xl, y), R = P(xr, y), top = try pathBetween(up, L, R) // L over the top to R
        let turn = { (poly: [Pt], h: Pt, ang: Double) -> [Pt] in poly.map { rotate($0, h, ang) } }
        if hinges.count == 1 {
            let h = hinges[0], ang = -spreadAngle(open, dist(h, R))
            let t = turn(low, h, ang), o2 = rotate(R, h, ang)
            let lower = try pathBetween(t, o2, h) // from the swung end round the bottom to the hinge
            return dedupe(top + lower.dropLast())
        }
        let xm = (xl + xr) / 2, M = P(xm, y)
        let halves = clip(low, { $0.x <= xm + 1e-9 }, atX(xm)), halvesR = clip(low, { $0.x >= xm - 1e-9 }, atX(xm))
        let a = spreadAngle(open / 2, xm - xl)
        let lt = turn(halves, L, -a), rt = turn(halvesR, R, a)
        let lm = rotate(M, L, -a), rm = rotate(M, R, a)
        let leftPath = Array(try pathBetween(lt, lm, L).dropFirst()) // from the slash at the hem round to L
        let rightPath = Array(try pathBetween(rt, R, rm).dropLast()) // from R round to the slash at the hem
        let rLow = rightPath.filter { $0.y < y - 3 }, lLow = leftPath.filter { $0.y < y - 3 }
        let hem = smooth(Array(rLow.suffix(2)) + Array(lLow.prefix(2)), 4)
        let rKeep = rightPath.filter { !($0.y < y - 3) } + Array(rLow.dropLast(2))
        let lKeep = Array(lLow.dropFirst(2)) + leftPath.filter { !($0.y < y - 3) }
        return dedupe(top + Array(rKeep.dropFirst()) + hem + Array(lKeep.dropLast())) // Arrays: the Linux compiler cannot type the mixed slices
    }

    static func trumpet(_ b: SkirtBlock) throws -> StyleMake {
        try need16(b)
        let pn = S.panels(b), y = -16.0
        let out = try pn.pieces.map { pc -> StylePiece in
            var pts = pc.pts
            if pc.name == "CF" {
                let sx = pts.filter { $0.y < -10 }.map(\.x).min() ?? .infinity // the panel seam
                pts = try openAt(pts, y, [P(sx, y)], 1)
                var p = S.piece("CF", pts, KindOpts(hemY: minY(pts), panels: [sx]), "Cut 2", S.FRONT)
                p.kinds = p.kinds.indices.map { i in p.kinds[i] == "side" && p.pts[i].x > sx + 0.5 ? "front" : p.kinds[i] } // CF is now a front seam
                return p
            }
            let lo = pts.filter { abs($0.y - y) < 4 }
            let xl = lo.map(\.x).min() ?? .infinity, xr = lo.map(\.x).max() ?? -.infinity
            pts = try openAt(pts, y, [P(xl, y), P(xr, y)], 1)
            return S.piece(pc.name, pts, KindOpts(cbX: pc.kinds.contains("cb") ? xl : nil, hemY: minY(pts)), pc.cut, pc.color)
        }
        let steps = pn.steps + [
            step("T1", "Gore", "Mark down 16\" from the waist level and square left until CB."),
            step("T2", "CF panel", "Cut the 16\" line from CF up to, but not through, the panel seam. Lay the pattern on new paper and spread the slashed pattern by 1\" from the gore line. Finish the hem by curve. (The spread angles CF below the gore line, so CF is cut as two pieces with a front seam, 4/8.)"),
            step("T3", "SF, SB, CB panels", "Mark halfway along the gore line and square down to the hem. Slash the vertical line up to the gore line, and the gore line out to, but not through, the panel seams. Open the slashed pattern by 1\" at the gore line. Finish the hem by curve."),
        ]
        return StyleMake(pieces: out.map { levelNotches($0, y) }, steps: steps, allowances: ALLOWANCES["trumpet"]!)
    }

    static func mermaid(_ b: SkirtBlock, _ m: Measurements) throws -> StyleMake {
        try need16(b)
        let one = S.oneDartFront(b), y = -16.0, fan = m.value("mermaidSpread") ?? 2
        func make(_ pts: [Pt], _ sideX: Double, _ endX: Double, _ name: String, _ color: String, _ endKind: String) throws -> StylePiece {
            let up = clip(pts, { $0.y >= y - 1e-9 }, atY(y))
            let dir: Double = endX > sideX ? 1 : -1, len = y - b.hemY, a = dir * spreadAngle(fan, len)
            let xs = (0 ..< 6).map { k in sideX + (endX - sideX) * Double(k) / 5 }
            let T = { (q: Pt, j: Int) -> Pt in
                var r = q
                if j >= 1 { for k in 1 ... j { r = rotate(r, P(xs[k], y), a) } }
                return r
            }
            let hemPts = [P(sideX, b.hemY)] + (0 ..< 5).map { j in T(P((xs[j] + xs[j + 1]) / 2, b.hemY), j) } + [T(P(endX, b.hemY), 4)]
            let Sp = P(sideX, y), E = P(endX, y), ang = dir * -spreadAngle(1, abs(endX - sideX))
            let hem = smooth(hemPts, 6).map { rotate($0, Sp, ang) }
            let E2 = rotate(E, Sp, ang)
            let top = try pathBetween(up, Sp, E) // S over the waist to E
            let outline = dedupe(top + [E2] + hem.reversed())
            var pc = S.piece(name, outline, KindOpts(hemY: minY(outline)), "Cut 2", color)
            pc.kinds = pc.kinds.indices.map { i in
                let q = outline[i], c = outline[(i + 1) % outline.count], k = pc.kinds[i]
                return k == "side" && abs(q.x - endX) + abs(c.x - endX) < abs(q.x - sideX) + abs(c.x - sideX) && q.y < 0 ? endKind : k
            }
            return pc
        }
        let below = b.back.filter { $0.y < -10 }
        let sideB = below.map(\.x).max() ?? -.infinity, cbx = below.map(\.x).min() ?? .infinity
        let sideF = one.front.filter { $0.y < -10 }.map(\.x).min() ?? .infinity
        let back = try make(b.back, sideB, cbx, "Skirt back", S.BACK, "cb")
        let front = try make(one.front, sideF, b.cfX, "Skirt front", S.FRONT, "front")
        let steps = [
            step("R", "One front dart", "Base pattern: the basic skirt with 1 front dart, floor length."),
            step("M1", "16\" mark", "Mark down 16\" from CF-Waist and square left until CB; the 16\" marks on both patterns aligned."),
            step("M2", "CF pattern", "Divide the lower part of the skirt (below the 16\" mark) into 5, vertically. Cut the 16\" mark from CF up to, but not through, the side seam. Cut the lower part up to, but not through, the tip. On new paper, secure the top part and open the 16\" slash at least 1\"; spread the lower part (standard practice: \(fmtIn(fan)) at the hem for each cut). Finish the hemline by curve. (Standard practice: CF is angled below 16\", so it is cut as two pieces with a front seam, 4/8.)"),
            step("M3", "CB pattern", "Apply the same procedure for the CB pattern, cutting the 16\" mark from CB toward the side seam."),
            step("M4", "Optional gore", "For added shape, you may add a 3\" gore from the side seam at the hem and taper the gore point by marking in 1\" from the side seam at the 16\" mark. (Not drafted here: add it on the paper.)"),
        ]
        return StyleMake(pieces: [back, front].map { levelNotches($0, y) }, steps: steps, allowances: ALLOWANCES["mermaid"]!)
    }

    static func culottes(_ b: SkirtBlock, _ m: Measurements) throws -> StyleMake {
        let full = S.aline(b, "full")
        let riser = m.value("riser") ?? 10.5, qHip = m.hip / 4 // ¼ Hip, as the notes write it
        if !(riser + 1 < -b.hemY - 2) { throw DraftError("The riser must end well above the hem.") }
        let bk = full.pieces[0], fr = full.pieces[1]
        func crotch(_ pc: StylePiece, _ A: Pt, _ ext: Double, _ dir: Double, _ kind: String) throws -> StylePiece {
            let pts = pc.pts, hemY = minY(pts)
            let centre = A.x, Aout = P(centre + dir * ext, A.y), hem = P(centre + dir * ext, hemY)
            let up = clip(pts, { dir > 0 ? $0.x <= centre + 1e-9 : $0.x >= centre - 1e-9 }, atX(centre)) // keep the piece
            let k = up.firstIndex { abs($0.x - centre) < 1e-6 && abs($0.y - hemY) < 1e-3 }
            var kk = 0
            if let k { kk = k } else { for i in up.indices where abs(up[i].x - centre) < 1e-6 && up[i].y < up[kk].y { kk = i } }
            let onC = up.indices.filter { abs(up[$0].x - centre) < 0.3 }
            var waistC = onC[0]
            for i in onC where up[i].y > up[waistC].y { waistC = i } // the centre line's top end
            let curve = smooth([P(centre, A.y + 2.5), P(centre + dir * ext * 0.35, A.y + 0.35), Aout], 6)
            let centreRun = [up[waistC]] + curve + [hem, up[kk]]
            let other = try pathBetween(up, up[kk], up[waistC])
            let outline = dedupe(other + centreRun[1 ..< (centreRun.count - 1)])
            let kinds = outline.indices.map { i -> String in
                let q = outline[i], c = outline[(i + 1) % outline.count]
                if abs(q.x - Aout.x) < 1e-6 && abs(c.x - Aout.x) < 1e-6 { return "inseam" }
                if curve.contains(where: { dist($0, q) < 1e-6 }) && curve.contains(where: { dist($0, c) < 1e-6 }) { return "crotch" }
                if abs(q.x - centre) < 1e-6 && abs(c.x - centre) < 1e-6 { return kind }
                if let j = pc.pts.firstIndex(where: { dist($0, q) < 1e-6 }) { return pc.kinds[j] }
                return q.y < hemY + 3 && c.y < hemY + 3 ? "hem" : "side"
            }
            return shaped(pc.name.replacingOccurrences(of: "Skirt", with: "Culottes", options: .anchored), outline, kinds, "Cut 2", pc.color)
        }
        let fCentre = maxX(fr.pts), bCentre = bk.pts.filter { $0.y < -2 }.map(\.x).min() ?? .infinity
        let front = try crotch(fr, P(fCentre, -(riser + 1)), qHip / 3, 1, "front")
        let back = try crotch(bk, P(bCentre, -(riser + 6.0 / 8)), qHip / 2, -1, "cb")
        let steps = full.steps + [
            step("U1", "Front", "From CF-Waist mark down the riser measurement plus 1\" allowance (\(fmtIn(riser)) + 1 = \(fmtIn(riser + 1))). Label A. Riser inseam: ¼ Hip / 3 = \(fmtIn(qHip / 3)), square right from A. Finish the front inseam by a lower right square and the crotch by curve. (Standard practice: the crotch curve leaves the centre line 2 4/8 above A; CF becomes a seam, 6/8. The riser starts at 10 4/8 if not measured.)"),
            step("U2", "Back", "From NCB-Waist mark down the riser plus 6/8 (\(fmtIn(riser + 0.75))). Label B. ¼ Hip / 2 = \(fmtIn(qHip / 2)), square left from B. Finish the back inseam by a lower left square and the crotch by curve."),
        ]
        return StyleMake(pieces: [back, front], steps: steps, allowances: ALLOWANCES["culottes"]!)
    }

    // ---- circle skirts ----
    struct Circle { let name: String, div: Double, cut: String, arc: Double, yards: String?, formula: String }
    static let CIRCLES: [(String, Circle)] = [
        ("quarter", Circle(name: "¼ circle", div: 0.5, cut: "Cut 1 (CB seam)", arc: 1, yards: nil, formula: "Waist × 2 / π")),
        ("half", Circle(name: "½ circle", div: 1, cut: "Cut 2", arc: 0.5, yards: "3 to 4 yards of 60\" fabric (floor length)", formula: "Waist / π")),
        ("full", Circle(name: "Full circle", div: 2, cut: "Cut 4", arc: 0.25, yards: "5 to 6 yards of 60\" fabric (floor length)", formula: "½ Waist / π")),
        ("double", Circle(name: "Double full circle", div: 4, cut: "Cut 8", arc: 0.125, yards: "7 to 8 yards of 60\" fabric (floor length)", formula: "¼ Waist / π")),
    ]
    /// The ¼-circle pattern: waist radius r, hem radius r + length, with its edge kinds.
    static func quarterRing(_ r: Double, _ len: Double, _ hemShape: ((Pt, Double, Double) -> Pt)? = nil) -> (pts: [Pt], kinds: [String]) {
        let inner = arc(P(0, 0), r, -Double.pi / 2, 0, 24), outer = arc(P(0, 0), r + len, 0, -Double.pi / 2, 48)
        let hem = hemShape.map { f in outer.map { f($0, r, len) } } ?? outer
        let pts = dedupe(inner + hem)
        let kinds = pts.indices.map { i in i < inner.count - 1 ? "waist" : i == inner.count - 1 ? "side" : i < pts.count - 1 ? "hem" : "side" }
        return (pts, kinds)
    }
    static func circle(_ kind: String, _ m: Measurements, _ len: Double) -> StyleMake {
        let c = CIRCLES.first { $0.0 == kind }!.1, r = m.waist / (c.div * Double.pi)
        let ring = quarterRing(r, len)
        let part = c.arc == 1 ? "the exact waist" : "\(c.arc == 0.5 ? "one-half" : c.arc == 0.25 ? "one-fourth" : "one-eighth") of the waist"
        let steps = [
            step("K1", "Formula", "\(c.formula) = \(fmtIn(r)) (the waist radius)."),
            step("K2", "Square", "Make a square using the measurement from the formula."),
            step("K3", "¼ circle", "Create a ¼ circle pattern, applying the radius method from any corner of the square; the hem at the skirt length (\(fmtIn(len))) beyond the waist curve."),
            step("K4", "Blend", "Blend the lines. The curved waist line measures \(part) (\(fmtIn(m.waist * c.arc))).\(c.yards.map { " Fabric: \($0)." } ?? "")"),
            step("K5", "Allowances", "Sewing allowances (standard practice): waist 2/8, seams 4/8, CB 6/8, hem 2/8 (a narrow hem on a curve)."),
        ]
        let kinds = kind == "quarter" ? ring.kinds.map { $0 == "side" ? "cb" : $0 } : ring.kinds
        return StyleMake(pieces: [shaped(c.name, ring.pts, kinds, c.cut, S.FRONT)], steps: steps, allowances: ALLOWANCES["circle"]!)
    }

    // ---- circle variations (standard practice) ----
    static func variation(_ kind: String, _ m: Measurements, _ len: Double, _ b: SkirtBlock) throws -> StyleMake {
        let r = m.waist / (2 * Double.pi)
        var steps = [step("V0", "Base", "Base pattern: the full circle skirt (waist radius \(fmtIn(r))). Standard practice: these steps are not in the class notes.")]
        let circleA = ALLOWANCES["circle"]!
        switch kind {
        case "peplum":
            let L = min(len, m.value("peplumLength") ?? 8), ring = quarterRing(r, L)
            steps.append(step("V1", "Peplum", "A short full circle: length \(fmtIn(L)) below the waist, sewn to a fitted bodice or a waist band."))
            return StyleMake(pieces: [shaped("Peplum", ring.pts, ring.kinds, "Cut 4", S.FRONT)], steps: steps, allowances: circleA)
        case "mullet":
            let front = min(len, max(4, len * 0.5)), side = (len + front) / 2
            func shape(_ a: Double, _ c: Double) -> (Pt, Double, Double) -> Pt {
                { q, rr, _ in
                    let t = atan2(q.y, q.x) / (-Double.pi / 2)
                    let L = a + (c - a) * t
                    let k = (rr + L) / hypot(q.x, q.y)
                    return P(q.x * k, q.y * k)
                }
            }
            let bq = quarterRing(r, len, shape(len, side)), fq = quarterRing(r, len, shape(side, front))
            steps.append(step("V1", "Mullet (high-low)", "The hem rises from \(fmtIn(len)) at CB to \(fmtIn(side)) at the side seams and \(fmtIn(front)) at CF: a back quarter (CB to side) and a front quarter (side to CF), so the side seams match."))
            let cbFirst = bq.kinds.indices.map { i in bq.kinds[i] == "side" && i < bq.pts.count - 1 ? "cb" : bq.kinds[i] }
            let cfLast = fq.kinds.indices.map { i in fq.kinds[i] == "side" && i == fq.pts.count - 1 ? "front" : fq.kinds[i] }
            return StyleMake(pieces: [shaped("Mullet back quarter", bq.pts, cbFirst, "Cut 2", S.BACK), shaped("Mullet front quarter", fq.pts, cfLast, "Cut 2", S.FRONT)], steps: steps, allowances: circleA)
        case "handkerchief":
            let R = r + len
            let inner = arc(P(0, 0), r, 0, -Double.pi / 2, 24) // (r, 0) round to (0, -r)
            let pts = dedupe(inner + [P(0, -R), P(R, -R), P(R, 0)])
            let kinds = pts.indices.map { i in i < inner.count - 1 ? "waist" : i == inner.count - 1 || i == pts.count - 1 ? "side" : "hem" }
            steps.append(step("V1", "Handkerchief", "A full circle cut from squares: each quarter is a \(fmtIn(R)) square with the waist curve at one corner, so the corners hang as points."))
            return StyleMake(pieces: [shaped("Handkerchief quarter", pts, kinds, "Cut 4", S.FRONT)], steps: steps, allowances: circleA)
        case "swirl":
            let half = arc(P(0, 0), r, -Double.pi / 2, -Double.pi / 4, 12), outer = arc(P(0, 0), r + len, -Double.pi / 4 - 0.35, -Double.pi / 2 - 0.35, 24)
            let pts = dedupe(half + outer)
            let kinds = pts.indices.map { i in i < half.count - 1 ? "waist" : i == half.count - 1 ? "side" : i < pts.count - 1 ? "hem" : "side" }
            steps.append(step("V1", "Swirl (bias cut-out)", "The full circle divided into 8 gores; each gore's seam is swung on the bias so the seams spiral round the skirt. Cut on the bias."))
            return StyleMake(pieces: [shaped("Swirl gore", pts, kinds, "Cut 8 on bias", S.FRONT)], steps: steps, allowances: circleA)
        case "bubble":
            let liningLen = max(min(4, len - 1), len - 4), outer = quarterRing(r, len), lining = quarterRing(r, liningLen)
            steps.append(step("V1", "Bubble", "The outer skirt (\(fmtIn(len))) is gathered at the hem onto a shorter lining (\(fmtIn(liningLen))), so it balloons."))
            return StyleMake(pieces: [shaped("Bubble outer", outer.pts, outer.kinds, "Cut 4", S.FRONT), shaped("Bubble lining", lining.pts, lining.kinds, "Cut 4 (lining)", S.FRONT)], steps: steps, allowances: circleA)
        default: // trumpet or mermaid with a knee cut-out: a fitted skirt to the knee and a circle flounce sewn at the knee
            let knee = m.value("kneeLevel") ?? 22, kneeRound = m.value("kneeRound") ?? 15, flounceLen = len - knee
            if !(flounceLen >= 4) { throw DraftError("The knee must be at least 4\" above the hem.") }
            if !(knee >= 10) { throw DraftError("The knee must be below the hip.") }
            let half = kind == "trumpet-knee", rk = kneeRound / ((half ? 1 : 2) * Double.pi)
            let ring = quarterRing(rk, flounceLen)
            let cutAt = { (poly: [Pt]) -> [Pt] in clip(poly, { $0.y >= -knee - 1e-9 }, { a, c in P(a.x + (c.x - a.x) * (-knee - a.y) / (c.y - a.y), -knee) }) }
            let fitted = [S.piece("Skirt back to knee", cutAt(b.back), KindOpts(cbX: minX(b.back), hemY: -knee), "Cut 2", S.BACK),
                          S.piece("Skirt front to knee", cutAt(b.front), KindOpts(foldX: b.cfX, hemY: -knee), "Cut 1 on fold", S.FRONT)]
            steps = [step("V0", "Base", "Base pattern: the basic skirt, cut at the knee, and a circle flounce. Standard practice: these steps are not in the class notes."),
                     step("V1", "Knee cut-out", "Cut the fitted skirt at the knee (\(fmtIn(knee)) below the waist) and add a \(half ? "½" : "full") circle flounce: its inner curve is the knee round (\(fmtIn(kneeRound))), its length \(fmtIn(flounceLen)).")]
            return StyleMake(pieces: fitted + [shaped("Flounce", ring.pts, ring.kinds, half ? "Cut 2" : "Cut 4", S.FRONT)], steps: steps, allowances: circleA)
        }
    }

    // ---- pleated skirts ----
    static func pleated(_ kind: String, _ m: Measurements, _ len: Double) -> StyleMake {
        let full = kind.hasPrefix("full"), box = kind.hasSuffix("box")
        let W = m.waist * (full ? 3 : 2), visible = 1.5, nInt = max(4, Int(jsRound(m.waist / visible))), n = Double(nInt), face = m.waist / n
        let pts = [P(0, 0), P(0, -len), P(W, -len), P(W, 0)], kinds = ["cb", "hem", "cb", "waist"]
        var marks: [Double] = []
        let per = W / n
        for i in 0 ..< nInt {
            let x0 = Double(i) * per
            if box { marks += [x0 + per / 2 - face / 2, x0 + per / 2 + face / 2] } else {
                marks.append(x0 + face)
                if x0 + per < W - 1e-6 { marks.append(x0 + per) } // knife: fold line and placement line (none on the seam)
            }
        }
        var pc = shaped("\(full ? "Full" : "Half") \(box ? "box" : "knife") pleats", pts, kinds, "Cut 1 (join widths as needed)", S.FRONT)
        pc.notches = marks.flatMap { [P($0, 0), P($0, -len)] }
        pc.lines = marks.map { [P($0, 0), P($0, -len)] } // fold lines
        let steps = [
            step("L1", "Pleat type", box ? "Box pleat: pleats are folded away from each other." : "Knife pleat: repetitive folds that face in one direction."),
            step("L2", "Fabric", "Fabric consumption: \(full ? "full pleats: waist × 3" : "half pleats: waist × 2") = \(fmtIn(W)) wide by the skirt length (\(fmtIn(len)))."),
            step("L3", "Pleat marks", "Standard practice: \(nInt) pleats, \(fmtIn(face)) showing at the waist, each taking \(fmtIn(per)) of fabric; fold lines notched at the waist and hem."),
            step("L4", "Sewing", "Iron the fabric with starch or with a basting stitch. Pleats are sewn along the waist; vertical sewing on the top part only."),
            step("L5", "By machine", "Pleats done by machine: starburst (bias-cut skirt), electric (2/8 wide pleat), crystal (1/8 wide pleat)."),
            step("L6", "Allowances", "Sewing allowances (standard practice): waist 2/8, seams 4/8, hem 1 2/8. Stitch the pleats down to the hip so they open below it."),
        ]
        return StyleMake(pieces: [pc], steps: steps, allowances: ALLOWANCES["pleat"]!)
    }

    /// The moves of each skirt style of js/styles/skirts2.js.
    static func make(_ id: String, _ b: SkirtBlock, _ m: Measurements) throws -> StyleMake? {
        switch id {
        case "skirt-ball": return try ball(b, m)
        case "skirt-trumpet": return try trumpet(b)
        case "skirt-serpentina": return try serpentina(b, m)
        case "skirt-mermaid": return try mermaid(b, m)
        case "skirt-culottes": return try culottes(b, m)
        default: break
        }
        if id.hasPrefix("skirt-circle-") { return circle(String(id.dropFirst("skirt-circle-".count)), m, -b.hemY) }
        if id.hasPrefix("skirt-pleat-") { return pleated(String(id.dropFirst("skirt-pleat-".count)), m, -b.hemY) }
        if id.hasPrefix("skirt-var-") { return try variation(String(id.dropFirst("skirt-var-".count)), m, -b.hemY, b) }
        if id.hasPrefix("pants-") { return try Pants.make(id, m) } // story 10.8
        return nil
    }
}
