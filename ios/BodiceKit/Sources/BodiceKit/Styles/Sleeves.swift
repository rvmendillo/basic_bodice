// Sleeves from the class notes (js/styles/sleeves.js): the basic sleeve block (loose or fitted), the basic blazer sleeve
// (the same on the blazer's armhole) and the tailored two-piece sleeve. The armhole and its depth are measured on the
// drafted bodice or blazer. Sleeve coordinates: the top of the centre line at (W/2, 0), y up, the back (elbow) on the left.
import Foundation

enum Sleeves {
    /// Standard practice values (the notes leave them to the student): sleeve length and cuff for Size 8.
    static let LENGTH = 22.5, CUFF = 10.0
    /// The notes' sleeve allowances: armhole 3/8, side 4/8, hem 1 2/8 with a vent or 4/8 ribbed or with a cuff.
    static let ALLOWANCES: [String: Double] = ["armhole": 3.0 / 8, "side": 4.0 / 8, "hem": 4.0 / 8]
    static let BLAZER_ALLOWANCES: [String: Double] = ["armhole": 3.0 / 8, "side": 4.0 / 8, "hem": 10.0 / 8]
    static let FIELDS = [StyleField(key: "sleeveLength", label: "Sleeve length", value: LENGTH), StyleField(key: "cuff", label: "Cuff", value: CUFF)]

    struct Armhole { var fA: Double, fB: Double, bA: Double, bB: Double, total: Double, depth: Double }
    /// The armhole of a drafted bodice or blazer: front A (shoulder tip to chest), front B (chest to USL), back A and B, depth.
    static func armholeOf(_ c: Block) -> Armhole {
        let front: [Seg], back: [Seg]
        let p = c.pts
        if let b = c.blazer { front = b.armFront; back = b.armBack } else {
            let u = c.stageUSL["frontUSL"]!, k = c.curves.armTension
            front = armholePath(p["FSP"]!, p["frontShoulderGuide"]!, p["FC"]!, u.arm.mark, u.guide, u.top, k)
            back = armholePath(p["BSP"]!, p["backShoulderGuide"]!, p["BC"]!, p["backArmMark"]!, p["backUSLGuide"]!, p["backUSLTop"]!, k)
        }
        func split(_ d: [Seg]) -> (Double, Double) {
            guard case let .C(_, _, chest) = d[2] else { return (0, 0) }
            return (exactLength(Array(d[0 ..< 3])), exactLength([Seg.M(chest)] + Array(d[3...])))
        }
        func tip(_ d: [Seg]) -> Pt { if case let .M(q) = d[0] { return q }; return P(0, 0) }
        func usl(_ d: [Seg]) -> Pt { if case let .L(q) = d[d.count - 1] { return q }; return P(0, 0) }
        let (fA, fB) = split(front), (bA, bB) = split(back)
        let depth = (tip(front).y + tip(back).y) / 2 - (usl(front).y + usl(back).y) / 2
        return Armhole(fA: fA, fB: fB, bA: bA, bB: bB, total: fA + fB + bA + bB, depth: depth)
    }

    /// The crown from a crown point up to a 6/8 mark at the top, arriving level (a cubic, 12 spans).
    static func crown(_ a: Pt, _ b: Pt) -> [Pt] {
        let c1 = P(a.x + (b.x - a.x) * 0.25, a.y + (b.y - a.y) * 0.6), c2 = P(b.x - (b.x - a.x) * 0.45, b.y)
        return (0 ... 12).map { i in bez(a, c1, c2, b, Double(i) / 12) }
    }

    struct Block1 { var poly: [TPt], W: Double, A: Double, L: Double, cuff: Double, q: Double, cap: [Pt], capT: [Pt], capL: [Pt], capR: [Pt], E: Pt, B: Pt, CT: Pt, notches: [Pt], fit: String }
    /// The basic sleeve block on armhole `a`: width ¾ (loose) or 7/10 (fitted) of the armhole, AAHD 5/6 of its depth.
    static func sleeveBlock(_ a: Armhole, _ m: Measurements, _ fit: String = "loose") throws -> Block1 {
        let L = m.value("sleeveLength") ?? LENGTH, cuff = m.value("cuff") ?? CUFF
        let W = (fit == "fitted" ? 7.0 / 10 : 3.0 / 4) * a.total, A = (5.0 / 6) * a.depth
        if !(L > A) { throw DraftError("Sleeve Length (\(fmtIn(L))) must be longer than the armhole depth AAHD (\(fmtIn(A))).") }
        if !(cuff < W) { throw DraftError("Cuff (\(fmtIn(cuff))) must be narrower than the sleeve width (\(fmtIn(W))).") }
        let q = W / 4
        let GL = P(3.0 / 8, -A), GR = P(W - 3.0 / 8, -A), E = P(q, -A + (2.0 / 3) * A), B = P(3 * q, -A + A / 2)
        let e = squareOff(GL, E, 3.0 / 8) { z in z.y < GL.y + (E.y - GL.y) * (z.x - GL.x) / (E.x - GL.x) }
        let b = squareOff(B, GR, 6.0 / 8) { z in z.y < B.y + (GR.y - B.y) * (z.x - B.x) / (GR.x - B.x) }
        let CL = P(2 * q - 6.0 / 8, 0), CT = P(2 * q, 0), CR = P(2 * q + 6.0 / 8, 0)
        let capL = smooth([GL, e, E]), capT = crown(E, CL) + [CT] + crown(B, CR).reversed(), capR = smooth([B, b, GR])
        let SL = P(0, -A), SR = P(W, -A), HL = P(2 * q - cuff / 2, -L), HR = P(2 * q + cuff / 2, -L)
        let cap = [SL] + capL + capT.dropFirst() + capR.dropFirst() + [SR] // back side seam to front side seam over the crown
        // notches, measured along the cap from each side seam
        let back = cap, front = Array(cap.reversed())
        let nF = pointAlong(front, a.fB + 2.0 / 8), nB = pointAlong(back, a.bB + 2.0 / 8)
        let c1 = polyLen(front) - (a.fA + a.fB + 2.0 / 8), c2 = a.bA + a.bB + 2.0 / 8 // both from the back side seam
        let nC = pointAlong(back, (c1 + c2) / 2)
        let poly = runs([([HL, HR], "hem"), ([HR, SR], "side"), ([SR] + front.dropFirst(), "armhole"), ([SL, HL], "side")])
        return Block1(poly: poly, W: W, A: A, L: L, cuff: cuff, q: q, cap: cap, capT: capT, capL: capL, capR: capR, E: E, B: B, CT: CT, notches: [nF, nB, nC], fit: fit)
    }
    static func blockSteps(_ a: Armhole, _ s: Block1) -> [Step] { [
        step("V1", "Total armhole", "Front A (shoulder tip to chest) \(fmtIn(a.fA)) + front B (chest to USL) \(fmtIn(a.fB)) + back A \(fmtIn(a.bA)) + back B \(fmtIn(a.bB)) = \(fmtIn(a.total)), measured on the pattern."),
        step("V2", "Pattern armhole depth", "From the midpoint of the two shoulder tips to the midpoint of the two USLs: \(fmtIn(a.depth))."),
        step("V3", "Width and AAHD", "\(s.fit == "fitted" ? "Fitted: 7/10" : "Loose: ¾") of the armhole = \(fmtIn(s.W)). AAHD = 5/6 of the armhole depth = \(fmtIn(s.A))."),
        step("V4", "Square", "Lower left square: vertical the sleeve length (\(fmtIn(s.L))), horizontal the sleeve width. Divide it into 4: side seam, elbow line, centre line, armbend line, side seam."),
        step("V5", "AAHD", "Mark the AAHD down from the top of the centre line; square left and right. Curve guide: mark in 3/8 from both side seams along it."),
        step("V6", "Elbow crown", "2/3 AAHD (\(fmtIn((2.0 / 3) * s.A))) up from AAHD along the elbow line. Connect to the 3/8 mark straight; at halfway square down 3/8; curve through the three points."),
        step("V7", "Armbend crown", "½ AAHD (\(fmtIn(s.A / 2))) up along the armbend line, the same way, squaring down 6/8."),
        step("V8", "Centre crown", "Mark out 6/8 on both sides of the top of the centre line; connect to the crowns by curve."),
        step("V9", "Cuff", "Half the cuff (\(fmtIn(s.cuff / 2))) each side of the centre at the hem; connect to the AAHD at the side seams straight."),
        step("V10", "Notches", "Front: front B + 2/8 from the side seam toward the armbend crown. Back: back B + 2/8 toward the elbow crown. Centre: front A + B + 2/8 from the front and back A + B + 2/8 from the back; the notch is halfway between the two marks."),
    ] }
    static func lines4(_ s: Block1) -> [[Pt]] { [1.0, 2, 3].map { i in [P(i * s.q, 0), P(i * s.q, -s.L)] } }

    static func basicSleeve(_ c: Block, _ m: Measurements, _ fit: String, _ blazer: Bool) throws -> StyleMake {
        let a = armholeOf(c), s = try sleeveBlock(a, m, fit)
        return StyleMake(pieces: [BodiceStyles.makePiece(blazer ? "Blazer sleeve" : "Sleeve", s.poly, "Cut 2", "front", notches: s.notches, lines: lines4(s))],
                         steps: blockSteps(a, s) + [step("V11", "Allowances", "Armhole 3/8, side 4/8, hem \(blazer ? "1 2/8 (with a vent)" : "4/8 (ribbed or with a cuff)").")],
                         allowances: blazer ? BLAZER_ALLOWANCES : ALLOWANCES)
    }

    /// Points of an open polyline (monotone in x) from x0 to x1, the ends cut in.
    static func spanX(_ pts: [Pt], _ x0: Double, _ x1: Double) throws -> [Pt] {
        func at(_ X: Double) throws -> Pt {
            for i in 1 ..< pts.count {
                let a = pts[i - 1], b = pts[i]
                if (a.x - X) * (b.x - X) <= 0 && a.x != b.x { return P(X, a.y + (b.y - a.y) * (X - a.x) / (b.x - a.x)) }
            }
            throw DraftError("The sleeve crown is too narrow for the 6/8 marks: check the armhole.")
        }
        let first = try at(x0), last = try at(x1)
        return [first] + pts.filter { $0.x > x0 && $0.x < x1 } + [last]
    }
    static func mirror(_ pts: [Pt], _ X: Double) -> [Pt] { pts.map { P(2 * X - $0.x, $0.y) } }

    /// Tailored two-piece sleeve from the basic blazer sleeve: top sleeve and under sleeve.
    static func tailored(_ c: Block, _ m: Measurements) throws -> StyleMake {
        let a = armholeOf(c), s = try sleeveBlock(a, m, "loose"), q = s.q, W = s.W, L = s.L, el = 11.0
        if !(L > el + 1) { throw DraftError("Sleeve Length (\(fmtIn(L))) must be longer than the elbow level (11\") + 1\".") }
        // the crown traced with the elbow and armbend lines folded (side seams to the centre)
        let ext = 6.0 / 8
        let topCap = try spanX(s.cap, q - ext, 3 * q + ext) // the top sleeve: 6/8 past the elbow and armbend lines on the crown
        let under = Array(mirror([P(0, -s.A)] + s.capL, q).reversed()) + Array(mirror(s.capR + [P(W, -s.A)], 3 * q).reversed())
        let sorted = under.enumerated().sorted { $0.element.x != $1.element.x ? $0.element.x < $1.element.x : $0.offset < $1.offset }.map(\.element) // stable, as js sort
        let underCap = try spanX(sorted, q + ext, 3 * q - ext)
        let A = P(q + 12.0 / 8, -L), Bk = P(q, -el), dir = P((Bk.x - A.x) / dist(A, Bk), (Bk.y - A.y) / dist(A, Bk)), right = P(dir.y, -dir.x)
        let cuff = s.cuff, C = P(A.x + right.x * cuff / 2, A.y + right.y * cuff / 2), D = P(3 * q - 4.0 / 8, -el)
        let t = P((C.x - A.x) / dist(A, C), (C.y - A.y) / dist(A, C))
        func o(_ z: Pt, _ k: Double) -> Pt { P(z.x + t.x * k, z.y + t.y * k) }
        func h(_ z: Pt, _ k: Double) -> Pt { P(z.x + k, z.y) }
        let AL = o(A, -ext), AR = o(A, ext), CL = o(C, -ext), CR = o(C, ext), BL = h(Bk, -ext), BR = h(Bk, ext), DL = h(D, -ext), DR = h(D, ext)
        let seamTL = smooth([AL, BL, topCap[0]]), seamTR = smooth([CR, DR, topCap[topCap.count - 1]])
        let seamUL = smooth([AR, BR, underCap[0]]), seamUR = smooth([CL, DL, underCap[underCap.count - 1]])
        let topPoly = runs([([AL, CR], "hem"), (seamTR, "side"), (Array(topCap.reversed()), "armhole"), (Array(seamTL.reversed()), "side")])
        let underPoly = runs([([AR, CL], "hem"), (seamUR, "side"), (Array(underCap.reversed()), "armhole"), (Array(seamUL.reversed()), "side")])
        let steps = blockSteps(a, s) + [
            step("W1", "Trace the crown", "Cut the whole sleeve but leave 2\" at the hem. Fold the elbow and armbend lines so the side seams touch the centre; trace the crown."),
            step("W2", "Crown marks", "Open; mark the topmost 6/8 on both sides of the armbend and elbow crowns."),
            step("W3", "Elbow level", "Standard 11\" down from the top of the centre line; square left and right."),
            step("W4", "Tilt", "From the elbow line at the hem mark 1 4/8 toward the centre = A; connect A to the elbow level on the elbow line = B."),
            step("W5", "Cuff", "Standard 10\" for a blazer (\(fmtIn(cuff)) here): square right ½ cuff perpendicular to the slanted line from A = C. Square out at least 1\" from A and C (the vent)."),
            step("W6", "New armbend line", "At the elbow level, 4/8 toward the centre = D; connect D–C."),
            step("W7", "Marks", "Mark out 6/8 on both sides of A, B, C and D."),
            step("W8", "Top and under sleeve", "Connect the 6/8 marks A–B and C–D straight, and B and D to the topmost 6/8 marks at the crown by curve: the top sleeve (outer marks) and the under sleeve (inner marks). Allowances: armhole 3/8, side 4/8, hem 1 2/8 (with a vent)."),
        ]
        return StyleMake(pieces: [
            BodiceStyles.makePiece("Top sleeve", topPoly, "Cut 2", "front", notches: [BL, DR]),
            BodiceStyles.makePiece("Under sleeve", underPoly, "Cut 2", "back", notches: [BR, DL]),
        ], steps: steps, allowances: BLAZER_ALLOWANCES)
    }

    /// The moves of each sleeve of js/styles/sleeves.js.
    static func make(_ id: String, _ c: Block, _ m: Measurements) throws -> StyleMake? {
        switch id {
        case "sleeve-basic": return try basicSleeve(c, m, "loose", false)
        case "sleeve-basic-fitted": return try basicSleeve(c, m, "fitted", false)
        case "sleeve-blazer": return try basicSleeve(c, m, "loose", true)
        case "sleeve-tailored": return try tailored(c, m)
        default: return nil
        }
    }
}
