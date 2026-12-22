// Skirt styles from the class notes (js/styles/skirts.js), made from the Basic Skirt Block as a pattern maker does on
// paper: close darts, slash and spread, cut panels, taper, add gores. Line for line with the JS, for the goldens.
import Foundation

/// A dart as a V: its waist legs and its apex.
public struct StyleDart: Equatable, Sendable {
    public var l: Pt, apex: Pt, r: Pt
}

/// A piece of a style: a closed outline with the kind of each edge (its sewing allowance), how many to cut, and marks.
public struct StylePiece: Equatable, Sendable {
    public var name: String
    public var pts: [Pt]
    public var kinds: [String]
    public var cut: String
    public var color: String
    public var darts: [StyleDart] = []
    public var notches: [Pt] = []
    public var lines: [[Pt]] = []
    /// Sewing allowance of each edge (0 everywhere with no seam allowance).
    public var sa: [Double] = []
    public var area: Double = 0
}

/// What a style's moves make: its pieces, its steps and its allowance table.
struct StyleMake {
    var pieces: [StylePiece]
    var steps: [Step]
    var allowances: [String: Double]
    var godetStart: Double? = nil
}

/// The two halves of the basic skirt (net, before the drawing gap), with their darts.
struct SkirtBlock {
    var back: [Pt], front: [Pt]
    var dBack: StyleDart, dFront1: StyleDart, dFront2: StyleDart?
    var base: Block
    var cfX: Double, hipY: Double, hemY: Double, waistHipLevel: Double
}

/// The options of the edge kinds (js `edgeKinds` second argument).
struct KindOpts {
    var cbX: Double? = nil
    var foldX: Double? = nil
    var hemY: Double
    var panels: [Double] = []
    var yoke: ((Pt) -> Bool)? = nil
}

func step(_ n: String, _ title: String, _ text: String) -> Step { Step(n: n, title: title, text: text, lines: []) }
/// Inches in eighths, as the notes write them (10 4/8").
func fmtIn(_ v: Double) -> String { "\(fmt(v, 8))\"" }

enum SkirtStyles {
    static let BACK = "back", FRONT = "front"
    /// The notes' allowances (inches).
    static let ALLOWANCES: [String: [String: Double]] = [
        "basic": ["waist": 2.0 / 8, "side": 4.0 / 8, "cb": 6.0 / 8, "hem": 4.0 / 8],
        "aline": ["waist": 2.0 / 8, "side": 4.0 / 8, "cb": 6.0 / 8, "hem": 4.0 / 8],
        "pencil": ["waist": 2.0 / 8, "side": 4.0 / 8, "cb": 6.0 / 8, "hem": 10.0 / 8],
        "yoke": ["waist": 2.0 / 8, "side": 4.0 / 8, "cb": 6.0 / 8, "hem": 10.0 / 8, "yoke": 4.0 / 8],
        "panel": ["waist": 2.0 / 8, "side": 4.0 / 8, "cb": 6.0 / 8, "hem": 10.0 / 8, "panel": 4.0 / 8],
        "godet": ["waist": 2.0 / 8, "side": 4.0 / 8, "cb": 6.0 / 8, "hem": 2.0 / 8, "panel": 4.0 / 8, "godet": 4.0 / 8],
        "wrap": ["waist": 2.0 / 8, "side": 4.0 / 8, "cb": 6.0 / 8, "hem": 10.0 / 8, "front": 4.0 / 8],
    ]

    static func bezPts(_ p0: Pt, _ c1: Pt, _ c2: Pt, _ p3: Pt, _ n: Int = 12) -> [Pt] {
        (0 ... n).map { i in
            let t = Double(i) / Double(n), u = 1 - t
            let ax: Double = u * u * u * p0.x, bx: Double = 3 * u * u * t * c1.x, cx: Double = 3 * u * t * t * c2.x, dx: Double = t * t * t * p3.x
            let ay: Double = u * u * u * p0.y, by: Double = 3 * u * u * t * c1.y, cy: Double = 3 * u * t * t * c2.y, dy: Double = t * t * t * p3.y
            return P(ax + bx + cx + dx, ay + by + cy + dy)
        }
    }
    /// The side seam from the waist (raised) to the hip: leaves the waist square, meets the hip line vertically.
    static func hipCurve(_ w: Pt, _ h: Pt) -> [Pt] { bezPts(w, P(w.x, w.y - (w.y - h.y) * 0.45), P(h.x, h.y + (w.y - h.y) * 0.45), h) }
    /// A waist curve from a raised side point to a dart leg, leaving the side square to the seam.
    static func waistCurve(_ a: Pt, _ b: Pt) -> [Pt] { bezPts(a, P(a.x + (b.x - a.x) * 0.35, a.y), P(a.x + (b.x - a.x) * 0.7, b.y), b) }

    static func blockPieces(_ m: Measurements, _ opt: DraftOptions) throws -> SkirtBlock {
        let c = try Skirt.computeSkirt(m, opt)
        let p = { (k: String) -> Pt in c.pts[k]! }
        let GAP = c.gap
        let un = { (q: Pt) -> Pt in P(q.x - GAP, q.y) } // the front without the drawing gap
        let db0 = c.darts["back"]!, df1 = c.darts["front1"]!
        let dBack = StyleDart(l: db0.l, apex: db0.apex, r: db0.r)
        var back: [Pt] = [p("CBHemN"), p("sideHem"), p("sideHip")]
        back += hipCurve(p("BSSr"), p("sideHip")).reversed().dropFirst()
        back += waistCurve(p("BSSr"), db0.r).dropFirst()
        back += [db0.apex, db0.l]
        back += waistCurve(p("NCBl"), db0.l).reversed().dropFirst()
        back += hipCurve(p("NCBl"), p("CBHn")).dropFirst()
        let f1 = StyleDart(l: un(df1.l), apex: un(df1.apex), r: un(df1.r))
        let f2 = c.darts["front2"].map { StyleDart(l: un($0.l), apex: un($0.apex), r: un($0.r)) }
        let first = f2 ?? f1
        var front: [Pt] = [un(p("CFW")), un(p("CFHem")), un(p("sideHemF")), un(p("sideHipF"))]
        front += hipCurve(un(p("FSSr")), un(p("sideHipF"))).reversed().dropFirst()
        front += waistCurve(un(p("FSSr")), first.l).dropFirst()
        front += [first.apex, first.r]
        if f2 != nil { front += [f1.l, f1.apex, f1.r] }
        return SkirtBlock(back: dedupe(back), front: dedupe(front), dBack: dBack, dFront1: f1, dFront2: f2, base: c,
                          cfX: un(p("CFW")).x, hipY: p("CBH").y, hemY: p("CBHem").y, waistHipLevel: m.waistHipLevel)
    }

    /// Kind of each edge of a skirt piece: waist, hem, fold, cb, side, panel, yoke.
    static func edgeKinds(_ poly: [Pt], _ o: KindOpts) -> [String] {
        poly.indices.map { i in
            let a = poly[i], b = poly[(i + 1) % poly.count], e = 1e-4
            if let fx = o.foldX, abs(a.x - fx) < e && abs(b.x - fx) < e { return "fold" }
            if let cx = o.cbX, abs(a.x - cx) < 0.3 && abs(b.x - cx) < 0.3 && abs(a.y - b.y) > 0.5 { return "cb" }
            if o.panels.contains(where: { abs(a.x - $0) < e && abs(b.x - $0) < e }) { return "panel" }
            if let yk = o.yoke, a.y < 0 && b.y < 0 && yk(a) && yk(b) { return "yoke" }
            if a.y >= -0.8 && b.y >= -0.8 && abs(b.x - a.x) >= abs(b.y - a.y) * 0.25 { return "waist" }
            if a.y <= o.hemY + 2.5 && b.y <= o.hemY + 2.5 && abs(b.x - a.x) > abs(b.y - a.y) { return "hem" }
            return "side"
        }
    }

    /// Darts still open in an outline (V-notches at the waist) come out of the cutting outline and are kept as marks.
    static func extractDarts(_ pts: [Pt]) -> (pts: [Pt], darts: [StyleDart]) {
        var darts: [StyleDart] = [], keep: [Pt] = []
        for i in pts.indices {
            let q = pts[i], a = pts[(i - 1 + pts.count) % pts.count], c = pts[(i + 1) % pts.count]
            let isDart = q.y < a.y - 1 && q.y < c.y - 1 && a.y > -1.2 && c.y > -1.2 && dist(a, c) < 2.5
            if isDart { darts.append(StyleDart(l: a, apex: q, r: c)) } else { keep.append(q) }
        }
        return (keep, darts)
    }
    static func piece(_ name: String, _ pts0: [Pt], _ opts: KindOpts, _ cut: String, _ color: String) -> StylePiece {
        let (pts, darts) = extractDarts(pts0)
        return StylePiece(name: name, pts: pts, kinds: edgeKinds(pts, opts), cut: cut, color: color, darts: darts, notches: [])
    }

    /// Remove the second front dart (notes: FSS in 4/8 and curve to hip; 1st dart opening +1/8 each side; depth +1").
    static func oneDartFront(_ b: SkirtBlock) -> (front: [Pt], dart: StyleDart) {
        guard b.dFront2 != nil else { return (b.front, b.dFront1) }
        let d1 = b.dFront1, c = b.base, GAP = c.gap
        let FSSr = P(c.pt("FSSr").x - GAP + 0.5, c.pt("FSSr").y), hip = P(c.pt("sideHipF").x - GAP, c.pt("sideHipF").y)
        let dart = StyleDart(l: P(d1.l.x - 1.0 / 8, d1.l.y), apex: P(d1.apex.x, d1.apex.y - 1), r: P(d1.r.x + 1.0 / 8, d1.r.y))
        var pts: [Pt] = [P(b.cfX, 0), P(b.cfX, b.hemY), P(c.pt("sideHemF").x - GAP, b.hemY), hip]
        pts += hipCurve(FSSr, hip).reversed().dropFirst()
        pts += waistCurve(FSSr, dart.l).dropFirst()
        pts += [dart.apex, dart.r]
        return (dedupe(pts), dart)
    }

    /// A-line series: "semi", "medium", "full" (notes, A-LINE SERIES).
    static func aline(_ b: SkirtBlock, _ kind: String) -> StyleMake {
        var steps: [Step] = []
        var back = b.back, front = b.front
        let d1 = b.dFront1, d2 = b.dFront2, db = b.dBack
        let sideBack = "right", sideFront = "left"
        if kind == "semi" {
            front = closeDart(front, d2 ?? d1, sideFront)
            back = closeDart(back, db, sideBack)
            steps += [step("A1", "Front", "Extend the 2nd front dart location to the hem. Close the 2nd front dart permanently and cut the vertical line from the hem up to the dart tip: the hem opens."),
                      step("A2", "Back", "Extend the back dart location to the hem. Close the back dart permanently and cut the vertical line from the hem up to the dart tip.")]
        } else {
            if let d2 { front = closeDart(front, d2, sideFront) }
            front = closeDart(front, d1, sideFront)
            back = closeDart(back, db, sideBack)
            let hinge = P(db.apex.x, db.l.y), len = abs(b.hemY - hinge.y)
            back = pivot(back, hinge, sideBack, spreadAngle(6, len))
            steps += [step("A1", "Front", "Extend the 1st and 2nd front dart locations to the hem. Close both darts permanently; cut the vertical lines from the hem up to the dart tips."),
                      step("A2", "Back", "Extend the back dart location to the hem and close the back dart permanently. Cut the drawn line from the hem up to, but not through, the waist and spread the back skirt by 6\".")]
            if kind == "full" {
                let fh = 3.5 // Hip1 level: 3 4/8 below the waist
                front = flare(front, "front", fh); back = flare(back, "back", fh)
                steps.append(step("A3", "Side flare", "From FSS-Hem and BSS-Hem, square out 3\" perpendicular to the side seam and connect the 3\" mark to Hip1 (3 4/8 below the waist)."))
            }
        }
        front = trueHem(front, hemRun(front, b.hemY))
        back = trueHem(back, hemRun(back, b.hemY))
        steps.append(step("A4", "Hem", "Finish the hem of the skirt with the fashion form or the radius method (a smooth curve meeting the seams square)."))
        return StyleMake(pieces: [piece("Skirt back", back, KindOpts(cbX: -0.25, hemY: b.hemY), "Cut 2", BACK),
                                  piece("Skirt front", front, KindOpts(foldX: b.cfX, hemY: b.hemY), "Cut 1 on fold", FRONT)],
                         steps: steps, allowances: ALLOWANCES["aline"]!)
    }
    /// Indexes of the hem run (the lowest band), in outline order.
    static func hemRun(_ poly: [Pt], _ hemY: Double) -> [Int] {
        let idx = hemIndexes(poly, hemY + 3)
        if idx.count < 3 { return idx }
        let n = poly.count, set = Set(idx)
        let start = idx.first { !set.contains(($0 - 1 + n) % n) } ?? idx[0]
        var run: [Int] = []
        var i = start, k = 0
        while k < n && set.contains(i) { run.append(i); k += 1; i = (i + 1) % n }
        return run[0] <= run[run.count - 1] ? run : idx
    }
    /// Full A-line side flare: square out 3" from the side hem and connect the mark straight to Hip1.
    static func flare(_ poly: [Pt], _ which: String, _ hip1: Double) -> [Pt] {
        let n = poly.count, lowY = poly.map(\.y).min() ?? .infinity
        let low = poly.enumerated().filter { $0.element.y < lowY + 3 }.map { ($0.element, $0.offset) }
        let (corner, k) = low.dropFirst().reduce(low[0]) { a, b in (which == "back" ? b.0.x > a.0.x : b.0.x < a.0.x) ? b : a }
        var j = k, prev = corner
        var run: [Pt] = []
        for _ in 0 ..< n {
            let q = poly[(j + 1) % n]
            if q.y >= -hip1 {
                let hip = P(prev.x + (q.x - prev.x) * (-hip1 - prev.y) / (q.y - prev.y), -hip1)
                run.append(hip); break
            }
            run.append(q); prev = q; j = (j + 1) % n
        }
        let hip = run[run.count - 1]
        let dx = corner.x - hip.x, dy = corner.y - hip.y, L = hypot(dx, dy)
        let out = which == "back" ? P(-dy / L, dx / L) : P(dy / L, -dx / L)
        let mark = P(corner.x + 3 * out.x, corner.y + 3 * out.y)
        let drop = Set((0 ..< max(0, run.count - 1)).map { (k + 1 + $0) % n })
        var res: [Pt] = []
        for (i, q) in poly.enumerated() {
            if drop.contains(i) { continue }
            if i == k { res += [q, mark, hip]; continue }
            res.append(q)
        }
        return dedupe(res)
    }

    /// Pencil skirt: side seams tapered 6/8 at the hem from 2" below the hip; CB 4/8 from 4" below the hip.
    static func pencil(_ b: SkirtBlock) -> StyleMake {
        func taper(_ poly: [Pt], _ sideX: Double, _ from: Double, _ inBy: Double, _ towardSide: Double) -> [Pt] {
            var out: [Pt] = []
            for i in poly.indices {
                let q = poly[i], r = poly[(i + 1) % poly.count]
                out.append(q)
                let straight = abs(q.x - sideX) < 1e-6 && abs(r.x - sideX) < 1e-6
                if straight && (q.y - from) * (r.y - from) < 0 { out.append(P(sideX, from)) }
            }
            return out.map { q in abs(q.x - sideX) > 1e-6 || q.y >= from ? q : P(q.x + towardSide * inBy * (from - q.y) / (from - b.hemY), q.y) }
        }
        let sideB = b.back.map(\.x).max() ?? -.infinity, sideF = b.front.map(\.x).min() ?? .infinity
        var back = taper(b.back, sideB, b.hipY - 2, 6.0 / 8, -1)
        back = taper(back, b.back.map(\.x).min() ?? .infinity, b.hipY - 4, 4.0 / 8, 1)
        let front = taper(b.front, sideF, b.hipY - 2, 6.0 / 8, 1)
        let steps = [
            step("P1", "Side seams", "Front and back: from the side seam at hip mark down 2\". From the side seam at the hem mark in 6/8 and connect to the 2\" mark by a line."),
            step("P2", "CB", "From CB-Hip mark down 4\". Mark in 4/8 from CB-Hem and connect to the 4\" mark by a line."),
            step("P3", "Hem", "Hem allowance 1 2/8: fold the hem allowance before cutting the pattern."),
        ]
        return StyleMake(pieces: [piece("Skirt back", back, KindOpts(cbX: -0.25, hemY: b.hemY), "Cut 2", BACK),
                                  piece("Skirt front", front, KindOpts(foldX: b.cfX, hemY: b.hemY), "Cut 1 on fold", FRONT)],
                         steps: steps, allowances: ALLOWANCES["pencil"]!)
    }

    /// Yoke skirt: yoke seam 3 4/8 below the waist following its shape; the darts closed permanently, then the seam cut.
    static func yoke(_ b: SkirtBlock) -> StyleMake {
        let depth = 3.5
        func yokeLine(_ poly: [Pt]) -> (Double) -> Double {
            let top = poly.filter { $0.y > -0.6 }.enumerated()
                .sorted { $0.element.x != $1.element.x ? $0.element.x < $1.element.x : $0.offset < $1.offset } // stable, as the JS sort
                .map(\.element)
            return { x in
                var i = top.firstIndex { $0.x >= x } ?? -1
                if i < 1 { i = i == 0 ? 1 : top.count - 1 }
                let a = top[i - 1], c = top[i]
                let y = c.x == a.x ? a.y : a.y + (c.y - a.y) * (x - a.x) / (c.x - a.x)
                return max(-0.3, min(y, 0.25)) - depth
            }
        }
        func make(_ poly: [Pt], _ darts: [StyleDart], _ side: String) -> (yoke: [Pt], lower: [Pt], fu: (Double) -> Double) {
            var closed = poly
            for d in darts { closed = closeDart(closed, d, side) }
            let fu = yokeLine(closed)
            return (clip(closed, { $0.y >= fu($0.x) }, atCurve(fu)), clip(closed, { $0.y <= fu($0.x) }, atCurve(fu)), fu)
        }
        let bk = make(b.back, [b.dBack], "right")
        let fr = make(b.front, [b.dFront2, b.dFront1].compactMap { $0 }, "left")
        let on = { (f: @escaping (Double) -> Double) -> (Pt) -> Bool in { q in abs(q.y - f(q.x)) < 0.05 } }
        let steps = [
            step("Y1", "Yoke seam", "Mark down 3 4/8 from the waist level, following the shape of the waist, on both patterns."),
            step("Y2", "Darts", "Close the front and back darts permanently."),
            step("Y3", "Cut", "Cut the yoke seam. Place the pieces on new paper and add the sewing allowances."),
        ]
        return StyleMake(pieces: [
            piece("Back yoke", bk.yoke, KindOpts(cbX: -0.25, hemY: b.hemY, yoke: on(bk.fu)), "Cut 2", BACK),
            piece("Front yoke", fr.yoke, KindOpts(foldX: b.cfX, hemY: b.hemY, yoke: on(fr.fu)), "Cut 1 on fold", FRONT),
            piece("Skirt back", bk.lower, KindOpts(cbX: -0.25, hemY: b.hemY, yoke: on(bk.fu)), "Cut 2", BACK),
            piece("Skirt front", fr.lower, KindOpts(foldX: b.cfX, hemY: b.hemY, yoke: on(fr.fu)), "Cut 1 on fold", FRONT),
        ], steps: steps, allowances: ALLOWANCES["yoke"]!)
    }

    /// Panel skirt: from the 1-dart skirt, panel seams on the dart lines to the hem; CF, SF, SB, CB.
    static func panels(_ b: SkirtBlock) -> StyleMake {
        let one = oneDartFront(b)
        let db = b.dBack, df = one.dart
        let (cb, sb) = splitAtX(b.back, db.apex.x), (sf, cf) = splitAtX(one.front, df.apex.x)
        var pieces = [
            piece("CB", cb, KindOpts(cbX: -0.25, hemY: b.hemY, panels: [db.apex.x]), "Cut 2", BACK),
            piece("SB", sb, KindOpts(hemY: b.hemY, panels: [db.apex.x]), "Cut 2", BACK),
            piece("SF", sf, KindOpts(hemY: b.hemY, panels: [df.apex.x]), "Cut 2", FRONT),
            piece("CF", cf, KindOpts(foldX: b.cfX, hemY: b.hemY, panels: [df.apex.x]), "Cut 1 on fold", FRONT),
        ]
        for i in pieces.indices { pieces[i].notches = [i < 2 ? db.apex : df.apex] } // the panel notch, at the dart tip
        let steps = [
            step("R", "Remove the second front dart", "From FSS-Waist mark in 4/8 and connect to FSS-Hip by curve. Add 1/8 on both sides of the 1st front dart opening. Extend the dart depth by 1\". Cross out the 2nd front dart."),
            step("N1", "Panel seam", "Extend the front and back dart locations until the hem."),
            step("N2", "Panel notch", "Draw a short horizontal line on both dart tips (perpendicular to the dart location)."),
            step("N3", "Cut", "Cut the pattern, including both dart openings. Add the sewing allowance and label the pattern: CF, SF (side front), SB (side back) and CB."),
        ]
        return StyleMake(pieces: pieces, steps: steps, allowances: ALLOWANCES["panel"]!)
    }

    /// Godet skirt: panel skirt with a quarter-circle godet in every panel seam from the godet notch.
    static func godet(_ b: SkirtBlock, _ m: Measurements) throws -> StyleMake {
        let pn = panels(b)
        let start = m.value("godetStart") ?? 8.5, len = -b.hemY - start
        if !(len > 0) { throw DraftError("The godet must start above the hem.") }
        let gp = [P(0, 0)] + (0 ..< 17).map { i -> Pt in
            let t = Double.pi / 2 * Double(i) / 16
            return P(len * sin(t), -len * cos(t))
        }
        let godetPiece = StylePiece(name: "Godet", pts: gp, kinds: gp.indices.map { $0 == 0 || $0 == gp.count - 1 ? "godet" : "hem" }, cut: "Cut 6", color: FRONT)
        func at(_ pc: StylePiece) -> [Pt] {
            pc.pts.indices.flatMap { i -> [Pt] in
                let q = pc.pts[i], r = pc.pts[(i + 1) % pc.pts.count]
                if !["panel", "side"].contains(pc.kinds[i]) || q.y == r.y || !((q.y + start) * (r.y + start) < 0 || q.y == -start) { return [] }
                return [P(q.x + (r.x - q.x) * (-start - q.y) / (r.y - q.y), -start)]
            }
        }
        let pieces = pn.pieces.map { pc -> StylePiece in var p = pc; p.notches = pc.notches + at(pc); return p }
        let steps = pn.steps + [
            step("G1", "Godet notch", "Decide where the godet panels start (\(fmtIn(start)) from the waist). This mark is the godet notch."),
            step("G2", "Godet length", "Skirt length minus the godet notch: \(fmtIn(-b.hemY)) − \(fmtIn(start)) = \(fmtIn(len))."),
            step("G3", "Godet", "Create a ¼ circle pattern with the godet length as radius. It is sewn into all the panel seams and the side seams (6 godets)."),
        ]
        return StyleMake(pieces: pieces + [godetPiece], steps: steps, allowances: ALLOWANCES["godet"]!, godetStart: start)
    }

    /// The wrap's open front edge (cut up the dart line) is its front seam.
    static func asFront(_ pc: StylePiece) -> StylePiece { var p = pc; p.kinds = pc.kinds.map { $0 == "panel" ? "front" : $0 }; return p }
    /// Wrap skirt: two copies of the full-front 1-dart skirt, A and B, cut from the hem up to the dart.
    static func wrap(_ b: SkirtBlock) -> StyleMake {
        let one = oneDartFront(b), d = one.dart
        let open = Array(one.front.dropFirst()) // from CF-Hem round to the waist beside CF
        let whole = dedupe(open + open.map { P(2 * b.cfX - $0.x, $0.y) }.reversed())
        let mirrorDart = StyleDart(l: P(2 * b.cfX - d.r.x, d.r.y), apex: P(2 * b.cfX - d.apex.x, d.apex.y), r: P(2 * b.cfX - d.l.x, d.l.y))
        let aLeft = splitAtX(whole, mirrorDart.apex.x).0
        let bRight = splitAtX(whole, d.apex.x).1
        let steps = [
            step("R", "One front dart", "Base pattern: two copies of the full front basic skirt with 1 front dart."),
            step("W1", "Skirt A", "Square up from the hem to the front dart on the right side. Cut along the lines, including the dart opening."),
            step("W2", "Skirt B", "Square up from the hem to the front dart on the left side. Cut along the lines, including the dart opening."),
            step("W3", "Overlapping", "When sewing, overlap A and B at the front, aligning all darts as a guide."),
        ]
        return StyleMake(pieces: [
            piece("Skirt back", b.back, KindOpts(cbX: -0.25, hemY: b.hemY), "Cut 2", BACK),
            asFront(piece("Wrap A", aLeft, KindOpts(hemY: b.hemY, panels: [mirrorDart.apex.x]), "Cut 1", FRONT)),
            asFront(piece("Wrap B", bRight, KindOpts(hemY: b.hemY, panels: [d.apex.x]), "Cut 1", FRONT)),
        ], steps: steps, allowances: ALLOWANCES["wrap"]!)
    }

    static func oneDart(_ b: SkirtBlock) -> StyleMake {
        let o = oneDartFront(b)
        return StyleMake(pieces: [piece("Skirt back", b.back, KindOpts(cbX: -0.25, hemY: b.hemY), "Cut 2", BACK),
                                  piece("Skirt front", o.front, KindOpts(foldX: b.cfX, hemY: b.hemY), "Cut 1 on fold", FRONT)],
                         steps: [panels(b).steps[0]], allowances: ALLOWANCES["basic"]!)
    }

    /// The moves of each skirt style of js/styles/skirts.js.
    static func make(_ id: String, _ b: SkirtBlock, _ m: Measurements) throws -> StyleMake? {
        switch id {
        case "skirt-one-dart": return oneDart(b)
        case "skirt-aline-semi": return aline(b, "semi")
        case "skirt-aline-medium": return aline(b, "medium")
        case "skirt-aline-full": return aline(b, "full")
        case "skirt-pencil": return pencil(b)
        case "skirt-yoke": return yoke(b)
        case "skirt-panel": return panels(b)
        case "skirt-godet": return try godet(b, m)
        case "skirt-wrap": return wrap(b)
        default: return try SkirtStyles2.make(id, b, m)
        }
    }

    /// Waist to floor for Size 8 when not measured (standard practice).
    static let FLOOR_DEFAULT = 40.0
    /// The measurements a style drafts with: a floor-length style uses the floor length as its skirt length.
    static func styleMeasures(_ s: StyleInfo, _ m: Measurements) -> Measurements {
        guard s.floor else { return m }
        var mm = m
        mm.skirtLength = m.value("floorLength") ?? FLOOR_DEFAULT
        return mm
    }
    /// A skirt style drafted: the block, then the style's moves; pieces carry their allowances.
    static func draftSkirtStyle(_ s: StyleInfo, _ m: Measurements, _ opt: DraftOptions) throws -> (pieces: [StylePiece], steps: [Step], allowances: [String: Double]) {
        let mm = styleMeasures(s, m)
        let b = try blockPieces(mm, opt)
        guard var r = try make(s.id, b, mm) else { throw DraftError("Unknown skirt style: \(s.id)") }
        if s.floor && m.value("floorLength") == nil {
            r.steps = [step("FL", "Floor length", "Floor length not measured: \(Int(FLOOR_DEFAULT))\" (Size 8) is used. Enter yours on Measure.")] + r.steps
        }
        let allowances = r.allowances
        let pieces = r.pieces.map { pc -> StylePiece in
            var p = pc
            p.sa = opt.seam > 0 ? pc.kinds.map { $0 == "fold" ? 0 : allowances[$0] ?? allowances["side"] ?? 0 } : pc.kinds.map { _ in 0 }
            p.area = abs(area(pc.pts))
            return p
        }
        return (pieces, r.steps, allowances)
    }
}
