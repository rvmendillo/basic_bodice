// Collars from the class notes (js/styles/collars.js): the neckline adjustment, the collar stand, the basic collar fall,
// the trubenized and sports collars (on the bodice block), and the shawl and tailored notch collars (on the blazer block).
// A collar is drafted flat: CB on the left (on the fold), CF on the right, the neck edge below. Line for line with the JS.
import Foundation

enum Collars {
    static let STAND = 10.0 / 8
    static let FALL = STAND + 2.0 / 8
    /// Collar raise = ½ neck ÷ 15, to the eighth.
    static func collarRaise(_ halfNeck: Double) -> Double { roundTo(halfNeck / 15, 8) }
    /// Collar allowances: standard practice (the notes give none): 2/8 on every edge, as the neckline; none on the CB fold.
    static let ALLOWANCES: [String: Double] = BodiceStyles.ALLOWANCES.merging(["collar": 2.0 / 8]) { $1 }
    /// Topmost button for the blazer collars: down from the CF neck, Size 8 at the waist (standard practice).
    static let BUTTON_LEVEL = 13.5
    static let LAPEL_WIDTH = 2.5
    static let BUTTON = StyleField(key: "buttonLevel", label: "Top button below CF neck", value: BUTTON_LEVEL)
    static let LAPEL = StyleField(key: "lapelWidth", label: "Lapel width", value: LAPEL_WIDTH)

    struct Neck { var front: Double, back: Double, half: Double, raise: Double, pieces: [StylePiece] }
    /// The neckline adjusted for a collar (4/8 down at CF) and ½ neck = CF neck + CB neck.
    static func adjustedNeck(_ c: Block) -> Neck {
        let p = c.pts, k = c.curves.neck, e = BodiceStyles.blockEdges(c)
        let FWL = p["FWL"]!, FNH = p["FNH"]!
        let FWL2 = P(FWL.x, FWL.y - 4.0 / 8), mark2 = P(p["frontNeckMark"]!.x, FWL2.y)
        let frontD: [Seg] = [.M(FWL2), .L(mark2), reverseCurve(FNH, neckCurve(FNH, mark2, k))]
        let backD: [Seg] = [.M(p["BNH"]!), neckCurve(p["BNH"]!, p["backNeckMark"]!, k), .L(p["BWL"]!)]
        let front = exactLength(frontD), back = exactLength(backD), half = front + back
        let f = e.frontEdges, kinds = ["shoulder", "armhole", "side", "side", "hem"]
        let fr = runs([([f[0][0], FWL2], "fold"), (flatten(frontD), "neck")] + f.dropFirst(2).enumerated().map { ($0.element, kinds[$0.offset]) })
        return Neck(front: front, back: back, half: half, raise: collarRaise(half), pieces: [
            BodiceStyles.makePiece("Bodice back", e.back, "Cut 2", "back", darts: BodiceStyles.dartVs(c.darts["back"]!)),
            BodiceStyles.makePiece("Bodice front", fr, "Cut 1 on fold", "front", darts: BodiceStyles.dartVs(c.darts["front1"]!)),
        ])
    }
    static func neckSteps(_ n: Neck) -> [Step] { [
        step("N1", "Adjust the neckline", "Mark 4/8 down from CF-neck and reshape the front neckline. Measure CF neck (\(fmtIn(n.front))) + CB neck (\(fmtIn(n.back))) = ½ neck \(fmtIn(n.half))."),
        step("N2", "Collar raise", "½ neck ÷ 15 = \(fmtIn(n.half)) ÷ 15 = \(fmtIn(n.raise)). Stand 1 2/8; fall = stand + 2/8 = 1 4/8."),
    ] }

    struct Edges { var lower: [Pt], upper: [Pt], t: Pt, T: Pt, H: Pt }
    /// The lower and upper edges of a collar of height `h` on ½ neck `N`, shoulder line at `xs`, raised `raise` at CF.
    static func collarEdges(_ N: Double, _ xs: Double, _ raise: Double, _ h: Double) -> Edges {
        let lower = smooth([P(0, -2.0 / 8), P(xs, 0), P(N, raise)]), n1 = lower.count - 1
        let t = P((lower[n1].x - lower[n1 - 1].x) / dist(lower[n1], lower[n1 - 1]), (lower[n1].y - lower[n1 - 1].y) / dist(lower[n1], lower[n1 - 1]))
        let T = P(N - t.y * h, raise + t.x * h) // squared up from the raise, perpendicular to the curve
        return Edges(lower: lower, upper: smooth([P(0, h - 2.0 / 8), P(xs, h), T]), t: t, T: T, H: P(xs, 0))
    }
    /// Stand: the square, the curves, and the placket (CF extended 6/8).
    static func standPiece(_ n: Neck) -> StylePiece {
        let g = collarEdges(n.half, n.back, n.raise, STAND), end = g.lower[g.lower.count - 1], t = g.t, T = g.T
        let Le = P(end.x + t.x * 6 / 8, end.y + t.y * 6 / 8), Ue = P(T.x + t.x * 6 / 8, T.y + t.y * 6 / 8)
        let poly = runs([(g.lower, "neck"), ([end, Le, Ue, T], "collar"), (Array(g.upper.reversed()), "collar"), ([g.upper[0], g.lower[0]], "fold")])
        return BodiceStyles.makePiece("Collar stand", poly, "Cut 2 on fold", "front", notches: [P(n.back, 0), end])
    }
    struct Fall { var L1: [Pt], L2: [Pt], U1: [Pt], U2: [Pt], H: Pt }
    /// Fall: as the stand at the fall height, slashed up the shoulder line and spread 2/8 at the top edge.
    static func fallParts(_ n: Neck, _ h: Double = FALL) -> Fall {
        let g = collarEdges(n.half, n.back, n.raise, h), H = g.H
        let ang = -spreadAngle(2.0 / 8, h)
        func turn(_ q: Pt) -> Pt { rotate(q, H, ang) }
        return Fall(L1: g.lower.filter { $0.x <= H.x + 1e-9 }, L2: g.lower.filter { $0.x >= H.x - 1e-9 }.map(turn),
                    U1: g.upper.filter { $0.x <= H.x + 1e-9 }, U2: g.upper.filter { $0.x >= H.x - 1e-9 }.map(turn), H: H)
    }
    static func fallPiece(_ n: Neck) -> StylePiece {
        let f = fallParts(n)
        let poly = runs([(f.L1 + f.L2.dropFirst(), "neck"), ([f.L2[f.L2.count - 1], f.U2[f.U2.count - 1]], "collar"), (Array(f.U2.reversed()), "collar"),
                         ([f.U2[0]] + f.U1.reversed(), "collar"), ([f.U1[0], f.L1[0]], "fold")])
        return BodiceStyles.makePiece("Collar fall", poly, "Cut 2 on fold", "front", notches: [f.L1[f.L1.count - 1]])
    }
    /// Trubenized: the fall's CF corner drawn out to a tip (4/8 right and 6/8 down from its lower right).
    static func trubenizedPiece(_ n: Neck) throws -> StylePiece {
        let f = fallParts(n), X = f.L2[f.L2.count - 1], Ut = f.U2[f.U2.count - 1]
        guard let tip = meet(Ut, P(X.x + 4.0 / 8, X.y), f.H, P(X.x, X.y - 6.0 / 8)) else { throw DraftError("The collar tip could not be drawn: check the neckline.") }
        let poly = runs([(f.L1, "neck"), ([f.H, tip], "collar"), ([tip, Ut], "collar"), (Array(f.U2.reversed()), "collar"), ([f.U2[0]] + f.U1.reversed(), "collar"), ([f.U1[0], f.L1[0]], "fold")])
        return BodiceStyles.makePiece("Trubenized collar", poly, "Cut 2 on fold", "front", notches: [f.H])
    }
    /// Sports collar: a square (stand + fall high) slashed down at half the back neck and at the shoulder, spread 2/8 each.
    static func sportsPiece(_ n: Neck) throws -> StylePiece {
        let N = n.half, xs = n.back, hc = STAND + FALL, ang = -spreadAngle(2.0 / 8, hc)
        let h1 = P(xs / 2, 0)
        func t1(_ q: Pt) -> Pt { rotate(q, h1, ang) }
        let h2 = t1(P(xs, 0))
        func t2(_ q: Pt) -> Pt { rotate(t1(q), h2, ang) }
        let lowCF = t2(P(N, 0)), X = t2(P(N, hc)), top3 = t2(P(xs, hc))
        guard let tip = meet(lowCF, P(X.x + 4.0 / 8, X.y), top3, P(X.x, X.y + 6.0 / 8)) else { throw DraftError("The collar tip could not be drawn: check the neckline.") }
        let poly = runs([([P(0, 0), h1, h2, lowCF], "neck"), ([lowCF, tip, top3, t1(P(xs, hc)), t1(P(xs / 2, hc)), P(xs / 2, hc), P(0, hc)], "collar"), ([P(0, hc), P(0, 0)], "fold")])
        return BodiceStyles.makePiece("Sports collar", poly, "Cut 2 on fold", "front", notches: [h2])
    }
    static func bodiceCollar(_ c: Block, _ piece: ((Neck) throws -> StylePiece)?, _ extra: [Step]) throws -> StyleMake {
        let n = adjustedNeck(c)
        let collar = try piece.map { try $0(n) }
        return StyleMake(pieces: n.pieces + (collar.map { [$0] } ?? []), steps: neckSteps(n) + extra, allowances: ALLOWANCES)
    }
    static let standSteps = [
        step("T1", "Square", "Vertical: the stand (1 2/8). Horizontal: ½ neckline. CB on the left (on the fold), CF on the right; the shoulder line divides them at the CB neck."),
        step("T2", "Lower edge", "Mark 2/8 down at the upper and lower left (CB). At the lower right (CF) mark up the raise. Curve the lower 2/8, the shoulder line and the raise."),
        step("T3", "Upper edge", "Square up 1 2/8 from the raise, perpendicular to the curve. Curve the upper 2/8, the shoulder line and the stand top."),
        step("T4", "Placket", "Extend CF by 6/8. Standard practice: collar allowances 2/8 on every edge except the CB fold (the notes give none)."),
    ]
    static let fallSteps = [
        step("L1", "Fall", "Draft as the stand with the fall height (1 4/8), without the placket."),
        step("L2", "Spread", "Cut; slash the shoulder line upward and spread at least 2/8 at the top edge. Allowances on all sides except CB (standard practice 2/8)."),
    ]

    // ---- blazer collars ----
    struct Front { var p: [String: Pt], CF: Double, ext: Double, btnY: Double, hemExt: Pt, e: [EdgeRun] }
    static func blazerFront(_ c: Block, _ m: Measurements) throws -> Front {
        let p = c.pts, CF = p["FWL"]!.x, ext = 1.0, b = m.value("buttonLevel") ?? BUTTON_LEVEL, btnY = p["FWL"]!.y - b
        if !(btnY > p["CFHem"]!.y + 1 && btnY < p["FWL"]!.y - 1) { throw DraftError("Top button (\(fmtIn(b))) must be between 1\" below the CF neck and 1\" above the hem.") }
        return Front(p: p, CF: CF, ext: ext, btnY: btnY, hemExt: P(CF + ext, p["CFHem"]!.y), e: c.blazer!.front)
    }
    /// Shoulder to hem of the blazer front.
    static func frontRest(_ e: [EdgeRun]) -> [([Pt], String)] { e.dropFirst(2).map { ($0.pts, $0.kind) } }

    static func shawl(_ c: Block, _ m: Measurements) throws -> StyleMake {
        let fr = try blazerFront(c, m), p = fr.p, nb = Blazer.backNeckOf(c), FNH = p["FNH"]!, FSP = p["FSP"]!
        let u = P((FNH.x - FSP.x) / dist(FSP, FNH), (FNH.y - FSP.y) / dist(FSP, FNH))
        let A = P(FNH.x + u.x * STAND, FNH.y + u.y * STAND), B = P(A.x + u.x * FALL, A.y + u.y * FALL), C = P(fr.CF + fr.ext, fr.btnY + 3.0 / 8)
        let D = toward(A, P(2 * A.x - C.x, 2 * A.y - C.y), nb), r = P((A.x - C.x) / dist(A, C), (A.y - C.y) / dist(A, C))
        let left = P(-r.y, r.x).x < 0 ? P(-r.y, r.x) : P(r.y, -r.x), xP = P(D.x + left.x * 4 / 8, D.y + left.y * 4 / 8)
        let E = P(xP.x + left.x * STAND, xP.y + left.y * STAND), F = P(xP.x - left.x * FALL, xP.y - left.y * FALL)
        let front = runs([([fr.hemExt, C], "cf"), (smooth([C, B, F]), "lapel"), ([F, xP, E], "collar"), ([E, FNH], "neck")] + frontRest(fr.e) + [([fr.e[7].pts[1], fr.hemExt], "hem")])
        let o = Blazer.outlines(c)
        return StyleMake(pieces: [
            BodiceStyles.makePiece("Blazer back", o.back, "Cut 2", "back", darts: BodiceStyles.dartVs(c.darts["back"]!)),
            BodiceStyles.makePiece("Front with shawl collar", front, "Cut 2", "front", darts: BodiceStyles.dartVs(c.darts["front1"]!), notches: [C, FNH], lines: [[C, D]]),
        ], steps: [
            step("H1", "CF extension", "Extend CF by 1\" (6/8 or 1\"; 3\" double-breasted). Extend the shoulder line from the shoulder-neck point."),
            step("H2", "Stand and fall", "From the shoulder-neck point, 1 2/8 along the extended shoulder = A (stand); from A, 1 4/8 = B (fall)."),
            step("H3", "Break point", "The topmost button on CF (\(fmtIn(m.value("buttonLevel") ?? BUTTON_LEVEL)) below the CF neck); 3/8 up, square right to the extension = C."),
            step("H4", "Back neckline", "Measure the CB neckline: \(fmtIn(nb))."),
            step("H5", "Roll line", "Roll line A–C, extended at A by the back neckline = D."),
            step("H6", "Tilt", "Square left 4/8 from D, perpendicular to the roll line = x; connect x–A."),
            step("H7", "Collar CB", "From x square left 1 2/8 = E; connect E to the shoulder-neck point. From x square right 1 4/8 = F."),
            step("H8", "Collar edge", "Curve F, B and C. Standard practice: collar edges 2/8."),
        ], allowances: Blazer.ALLOWANCES)
    }

    static func notch(_ c: Block, _ m: Measurements) throws -> StyleMake {
        let fr = try blazerFront(c, m), p = fr.p, nb = Blazer.backNeckOf(c), w = m.value("lapelWidth") ?? LAPEL_WIDTH, sl = c.blazer!.x["sl"]!, fslY = c.blazer!.fslY
        let FNH = p["FNH"]!, X = P(fr.CF + fr.ext, fr.btnY + 3.0 / 8)
        let dy = FNH.y - fslY, A = P(FNH.x + (sl * sl - dy * dy).squareRoot(), fslY)
        let S = toward(FNH, A, STAND), neck = fr.e[1].pts
        let Nr = crossPolyline(X, S, neck) ?? S, Y = toward(Nr, X, 1)
        let d = P((X.x - Y.x) / dist(X, Y), (X.y - Y.y) / dist(X, Y)), l = P(d.y, -d.x).x < 0 ? P(d.y, -d.x) : P(-d.y, d.x)
        let Z = P(Y.x + d.x * 12 / 8 + l.x * w, Y.y + d.y * 12 / 8 + l.y * w), Zp = P(Y.x + d.x * 12 / 8 - l.x * w, Y.y + d.y * 12 / 8 - l.y * w)
        let a12 = toward(Y, P(2 * Y.x - Zp.x, 2 * Y.y - Zp.y), 10.0 / 8), b12 = toward(Y, P(2 * Y.x - Z.x, 2 * Y.y - Z.y), 10.0 / 8), Bp = midP(a12, b12)
        let newNeck = nb + dist(FNH, a12), Cp = P(Bp.x - d.x * newNeck, Bp.y - d.y * newNeck), Dp = P(Cp.x - l.x * STAND, Cp.y - l.y * STAND)
        let diff = 3.0 / 8 // collar edge − old CB neckline: the ease (standard practice reading of steps 17–18)
        let E = circles(b12, newNeck, Dp, diff) ?? toward(b12, Dp, newNeck)
        let v = P((E.x - b12.x) / dist(b12, E), (E.y - b12.y) / dist(b12, E)), n = P(-v.y, v.x).x < 0 ? P(-v.y, v.x) : P(v.y, -v.x)
        let F = P(E.x + n.x * (STAND + FALL), E.y + n.y * (STAND + FALL)), G = P(b12.x + n.x * w, b12.y + n.y * w)
        let front = runs([([fr.hemExt, X], "cf"), ([X, Zp, a12], "lapel"), ([a12, FNH], "neck")] + frontRest(fr.e) + [([fr.e[7].pts[1], fr.hemExt], "hem")])
        let collar = runs([([b12, E], "neck"), ([E, F], "fold"), ([F, G, b12], "collar")])
        let o = Blazer.outlines(c), button = m.value("buttonLevel") ?? BUTTON_LEVEL
        return StyleMake(pieces: [
            BodiceStyles.makePiece("Blazer back", o.back, "Cut 2", "back", darts: BodiceStyles.dartVs(c.darts["back"]!)),
            BodiceStyles.makePiece("Front with lapel", front, "Cut 2", "front", darts: BodiceStyles.dartVs(c.darts["front1"]!), notches: [X, a12], lines: [[X, Y]]),
            BodiceStyles.makePiece("Notch collar", collar, "Cut 2 on fold", "back", notches: [b12]),
        ], steps: [
            step("O1", "CF extension", "Extend CF by 1\"."),
            step("O2", "Top button", "The topmost button, \(fmtIn(button)) below the CF neck."),
            step("O3", "Break point", "3/8 up from the button, square to the extension = X."),
            step("O4", "Shoulder line", "Extend FSL toward CF. From FNH square down the shoulder length (\(fmtIn(sl))) until it touches it = A."),
            step("O5", "CB", "Square down CB on the traced upper back."),
            step("O6", "Stand, fall, ease", "Stand 1 2/8 from the neck point toward A; fall 1 4/8; ease 3/8."),
            step("O7", "Roll line", "Roll line from X to the stand."),
            step("O8", "Lapel", "Topmost lapel point 1\" down from where the roll line meets the neckline = Y. Lapel width: 1 4/8 down from Y, square left \(fmtIn(w)) perpendicular to the roll line = Z. Z–X straight; Y–Z straight."),
            step("O9", "Copy the lapel", "Copy the lapel across the roll line."),
            step("O10", "Lapel extension", "Extend both topmost lapel points by 1 2/8 following the slant: 12a (left; connect to the shoulder-neck point) and 12b. 12a–12b meets the roll line at B."),
            step("O11", "Collar neckline", "New neckline: CB-neck to 12a = \(fmtIn(newNeck)). From B extend the roll line by it = C; from C square right 1 2/8 = D."),
            step("O12", "Tilt", "Collar edge − old CB neckline = the difference (the 3/8 ease, standard practice). Arc from D with that radius; from 12b square up the new neckline until the arc = E."),
            step("O13", "Collar", "Arc from E with radius stand + fall (2 6/8) = F; connect E–F (CB, on the fold). The collar runs from the collar edge to the lapel width (standard practice: the lapel width at 12b). Pattern correction: slash and spread the back neck by 2/8 if the curve is not smooth."),
        ], allowances: Blazer.ALLOWANCES)
    }
    /// Where circle (a, ra) meets circle (b, rb), the meeting point farther right (nil if they do not meet).
    static func circles(_ a: Pt, _ ra: Double, _ b: Pt, _ rb: Double) -> Pt? {
        let d = dist(a, b)
        if d > ra + rb || d < abs(ra - rb) { return nil }
        let k = (ra * ra - rb * rb + d * d) / (2 * d), h = max(0, ra * ra - k * k).squareRoot()
        let m0 = P(a.x + (b.x - a.x) * k / d, a.y + (b.y - a.y) * k / d), o = P(-(b.y - a.y) / d * h, (b.x - a.x) / d * h)
        let p1 = P(m0.x + o.x, m0.y + o.y), p2 = P(m0.x - o.x, m0.y - o.y)
        return p1.x >= p2.x ? p1 : p2
    }

    /// The moves of each collar of js/styles/collars.js.
    static func make(_ id: String, _ c: Block, _ m: Measurements) throws -> StyleMake? {
        switch id {
        case "collar-neckline": return try bodiceCollar(c, nil, [])
        case "collar-stand": return try bodiceCollar(c, standPiece, standSteps)
        case "collar-fall": return try bodiceCollar(c, fallPiece, Array(standSteps.prefix(3)) + fallSteps)
        case "collar-trubenized":
            return try bodiceCollar(c, trubenizedPiece, Array(standSteps.prefix(3)) + fallSteps + [step("U1", "Tip", "Lower right = X; from X square right 4/8 and down 6/8. The tip: the topmost CF collar through the 4/8 mark, extended; the slashed shoulder line through the 6/8 mark, extended. Pair it with a stand.")])
        case "collar-sports":
            return try bodiceCollar(c, sportsPiece, [
                step("R1", "Square", "Vertical: the collar (standard practice: stand + fall, 2 6/8). Horizontal: ½ neckline."),
                step("R2", "Spread", "Divide CB-neck to the shoulder in 2 and square up; cut; slash the dividing and shoulder lines downward and spread at least 2/8."),
                step("R3", "Tip", "Upper right = X; from X square right 4/8 and up 6/8. The tip: the lower CF collar through 4/8, the slashed shoulder line through 6/8."),
            ])
        case "collar-shawl": return try shawl(c, m)
        case "collar-notch": return try notch(c, m)
        default: return nil
        }
    }
}
