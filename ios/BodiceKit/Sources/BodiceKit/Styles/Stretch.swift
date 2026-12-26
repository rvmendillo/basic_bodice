// Stretch fabrics from the class notes (js/styles/stretch.js, story 10.8): the bias bodice block, the fitted sleeve
// block, the one-piece swimsuit (full, cheeky, Brazilian backs) and the butterfly (Filipiniana) sleeve.
import Foundation

enum Stretch {
    static let ALLOWANCES: [String: [String: Double]] = [
        "bodice": ["neck": 2.0 / 8, "shoulder": 4.0 / 8, "armhole": 3.0 / 8, "side": 4.0 / 8, "cb": 4.0 / 8, "hem": 4.0 / 8, "leg": 4.0 / 8, "crotch": 4.0 / 8],
        "sleeve": ["armhole": 3.0 / 8, "side": 4.0 / 8, "hem": 4.0 / 8],
        "butterfly": ["armhole": 4.0 / 8, "side": 4.0 / 8, "hem": 10.0 / 8],
    ]
    static let SLEEVE_FIELDS = [StyleField(key: "armhole", label: "Armhole", value: 15), StyleField(key: "aahd", label: "Actual armhole depth (AAHD)", value: 6),
                                StyleField(key: "sleeveLength", label: "Sleeve length", value: 22), StyleField(key: "cuff", label: "Cuff", value: 6.5)]
    static let CROTCH = [StyleField(key: "crotchLength", label: "Crotch length (waist to crotch)", value: 9.5)]

    struct Bias {
        let fwl: Double, bwl: Double, neck: Double, bp: Double, whl: Double
        let frontBust: Double, backBust: Double, frontWaist: Double, backWaist: Double, frontHip: Double, backHip: Double
        let frontChest: Double, backChest: Double, bustDistance: Double, shoulder: Double
    }
    static func measures(_ m: Measurements) -> Bias {
        Bias(fwl: m.frontWaistLength - 1, bwl: m.backWaistLength - 4.0 / 8, neck: m.neckline - 4.0 / 8, bp: m.bustPoint - 2.0 / 8, whl: m.waistHipLevel - 4.0 / 8,
             frontBust: m.bust / 4 + 2.0 / 8, backBust: m.bust / 4 - 2.0 / 8, frontWaist: m.waist / 4 + 2.0 / 8, backWaist: m.waist / 4 - 2.0 / 8,
             frontHip: m.hip / 4 - 2.0 / 8, backHip: m.hip / 4 + 2.0 / 8,
             frontChest: m.frontChest, backChest: m.backChest, bustDistance: m.bustDistance, shoulder: m.shoulderLength)
    }
    /// One side of the bias block: its neck curve, shoulder tip, USL, chest, bust, waist and hip marks, centre neck.
    struct Half { let neck: [Pt], tip: Pt, usl: Pt, chest: Pt, bust: Pt, waist: Pt, hip: Pt, centre: Pt, neckPt: Pt, bp: Pt }
    struct BiasBlock { let b: Bias, front: Half, back: Half, usl: Double }

    static func curve(_ pts: Pt...) -> [Pt] { smooth(pts, 6) }

    static func block(_ m: Measurements, side: Double = 0) throws -> BiasBlock {
        let b = measures(m), usl = 7.5
        guard b.fwl > usl, b.bwl > usl else { throw DraftError("The waist lengths must be longer than the underarm side length.") }
        let fTop = b.fwl, fnw = 2 + 7.0 / 8, fnh = 2 + 4.0 / 8, neckF = P(fnw, fTop), cfNeck = P(0, fTop - fnh)
        let fTip = P(fnw + (max(0, b.shoulder * b.shoulder - 1)).squareRoot(), fTop - 1)
        var mm = m
        mm.frontWaistLength = b.fwl; mm.backWaistLength = b.bwl; mm.bustPoint = b.bp; mm.neckline = b.neck
        var o = DraftOptions()
        o.pattern = 1
        let bustY = try Bodice.compute(mm, o).summary["bustY"]!
        let chestY = (fTop + bustY) / 2
        let front = Half(neck: curve(neckF, P(fnw * 0.55, fTop - fnh * 0.55), cfNeck), tip: fTip, usl: P(b.frontBust - side, usl), chest: P(b.frontChest / 2, chestY),
                         bust: P(b.frontBust - side, bustY), waist: P(b.frontWaist - side, 0), hip: P(b.frontHip - side, -b.whl), centre: cfNeck, neckPt: neckF,
                         bp: P(b.bustDistance / 2, bustY))
        let bTop = b.bwl, bnw = 3 + 1.0 / 8, bnh = 1 + 5.0 / 8, neckB = P(bnw, bTop), cbNeck = P(0, bTop - bnh)
        let bChestY = (bTop + bustY) / 2, bTipY = min(bTop - 0.5, bChestY + 3 + 7.0 / 8)
        let bTip = P(bnw + (max(0, b.shoulder * b.shoulder - (bTop - bTipY) * (bTop - bTipY))).squareRoot(), bTipY)
        let back = Half(neck: curve(neckB, P(bnw * 0.6, bTop - bnh * 0.3), cbNeck), tip: bTip, usl: P(b.backBust - side, usl), chest: P(b.backChest / 2, bChestY),
                        bust: P(b.backBust - side, bustY), waist: P(b.backWaist - side, 0), hip: P(b.backHip - side, -b.whl), centre: cbNeck, neckPt: neckB,
                        bp: P(0, 0))
        return BiasBlock(b: b, front: front, back: back, usl: usl)
    }
    static func armhole(_ h: Half) -> [Pt] { curve(h.tip, h.chest, P(h.chest.x + (h.usl.x - h.chest.x) * 0.55, h.usl.y + (h.chest.y - h.usl.y) * 0.3), h.usl) }
    static func side(_ h: Half, _ end: Pt? = nil) -> [Pt] { [h.usl] + curve(h.bust, h.waist, end ?? h.hip) }

    static func biasPieces(_ m: Measurements) throws -> StyleMake {
        let k = try block(m), f = k.front, bk = k.back
        let back = Pants.pieceOf("Bias back", [
            ("cb", [P(0, bk.hip.y), bk.centre]), ("neck", Array(bk.neck.reversed())), ("shoulder", [bk.neckPt, bk.tip]),
            ("armhole", armhole(bk)), ("side", side(bk)), ("hem", [bk.hip, P(0, bk.hip.y)]),
        ], "Cut 2 (bias)", "back")
        var front = Pants.pieceOf("Bias front", [
            ("fold", [P(0, f.hip.y), f.centre]), ("neck", Array(f.neck.reversed())), ("shoulder", [f.neckPt, f.tip]),
            ("armhole", armhole(f)), ("side", side(f)), ("hem", [f.hip, P(0, f.hip.y)]),
        ], "Cut 1 on fold (bias)", "front")
        front.notches = [f.bp]
        let b = k.b
        let steps = [
            step("S1", "Measurements for stretch", "Exact measurements, no allowance for movement. FWL \(fmtIn(b.fwl)) (−1), BWL \(fmtIn(b.bwl)) (−4/8), neckline \(fmtIn(b.neck)) (−4/8), bust point \(fmtIn(b.bp)) (−2/8), waist–hip level \(fmtIn(b.whl)) (−4/8)."),
            step("S2", "Quarters", "Bust: front \(fmtIn(b.frontBust)) (¼ + 2/8), back \(fmtIn(b.backBust)) (¼ − 2/8). Waist: front \(fmtIn(b.frontWaist)), back \(fmtIn(b.backWaist)). Hip: front \(fmtIn(b.frontHip)) (¼ − 2/8), back \(fmtIn(b.backHip)) (¼ + 2/8)."),
            step("S3", "Hip, waist, BWL and FWL", "Draw the hip line, the waist line above it at the waist–hip level, and the BWL and FWL up from the waist."),
            step("S4", "Front neckline and shoulder", "Front neckline width 2 7/8, height 2 4/8, curved with a 3/8 guide. Front shoulder level 1 below the neck point; shoulder length 4 6/8, 3/8 guide."),
            step("S5", "Bust line", "½ bust distance \(fmtIn(b.bustDistance / 2)), bust point \(fmtIn(b.bp)) down; back bust \(fmtIn(b.backBust)), front bust \(fmtIn(b.frontBust))."),
            step("S6", "Back neckline, chest and shoulder", "Back neckline width 3 1/8, height 1 5/8. Chest line halfway between the BWL and the bust line: ½ back chest \(fmtIn(b.backChest / 2)), ½ front chest \(fmtIn(b.frontChest / 2)). Back shoulder level 3 7/8 above the back chest; shoulder 4 6/8."),
            step("S7", "Underarm side length, waist and armhole", "USL 7 4/8 up from the waist (angular above the bust, 3/8 guide). Reshape the waist. Armhole: shoulder, chest mark and USL by curve."),
        ]
        return StyleMake(pieces: [back, front], steps: steps, allowances: ALLOWANCES["bodice"]!)
    }

    static func fittedSleeve(_ m: Measurements) throws -> StyleMake {
        let total = m.value("armhole") ?? 15, aahd = m.value("aahd") ?? 6, half = total / 4
        var sm = Measurements()
        sm.extra = ["sleeveLength": m.value("sleeveLength") ?? 22, "cuff": m.value("cuff") ?? 6.5]
        let s = try Sleeves.sleeveBlock(Sleeves.Armhole(fA: half, fB: half, bA: half, bB: half, total: total, depth: aahd / (5.0 / 6)), sm, "fitted")
        let u = untag(s.poly)
        let pc = StylePiece(name: "Stretch sleeve", pts: u.pts, kinds: u.kinds, cut: "Cut 2", color: "front", notches: s.notches)
        let steps = [
            step("T1", "Sleeve measures", "Armhole \(fmtIn(total)), AAHD \(fmtIn(aahd)); width 7/10 × armhole = \(fmtIn(s.W)); long sleeve \(fmtIn(s.L))."),
            step("T2", "Square and crowns", "Square divided in 4 (side seam, elbow, centre, armbend, side seam); 3/8 in at the side seams along AAHD. Elbow crown ⅔ AAHD, halfway 3/8 square; armbend crown ½ AAHD, halfway 4/8; centre crown 6/8 both sides."),
            step("T3", "Cuff", "Cuff \(fmtIn(s.cuff)), half each side of the centre at the hem, joined to the AAHD. Or a zipper at the cuff."),
        ]
        return StyleMake(pieces: [pc], steps: steps, allowances: ALLOWANCES["sleeve"]!)
    }

    static let CUTS: [String: (line: Double, F: Double, B: Double)] = ["full": (4, 1 + 6.0 / 8, 1 + 2.0 / 8), "cheeky": (3, 1, 6.0 / 8), "brazilian": (3, 3.0 / 8, 5.0 / 8)]
    static func swimsuit(_ m: Measurements, _ cut: String) throws -> StyleMake {
        let k = try block(m, side: 4.0 / 8), f = k.front, bk = k.back, X = -(m.value("crotchLength") ?? 9.5)
        let fh = m.value("swimFrontHip") ?? 8 + 1.0 / 8, bh = m.value("swimBackHip") ?? 9 + 1.0 / 8, cw = 1 + 2.0 / 8, c = CUTS[cut]!
        func sideCut(_ h: Half) -> Pt { P(h.waist.x, -c.line) }
        let Y = P(0, X - fh / 4), Af = P(cw, Y.y), C = P(fh / 2, -k.b.whl + 2), D = P(fh / 4, -k.b.whl)
        let front = Pants.pieceOf("Swimsuit front", [
            ("fold", [Y, f.centre]), ("neck", Array(f.neck.reversed())), ("shoulder", [f.neckPt, f.tip]), ("armhole", armhole(f)),
            ("side", side(f, sideCut(f))), ("leg", curve(sideCut(f), C, D) + [Af]), ("crotch", [Af, Y]),
        ], "Cut 1 on fold", "front")
        let Bb = P(0, X - bh / 2), Bw = P(c.B, Bb.y), E = P(bh / 2, -k.b.whl), F = P(c.F, (Bb.y + E.y) / 2)
        let back = Pants.pieceOf("Swimsuit back", [
            ("cb", [Bb, bk.centre]), ("neck", Array(bk.neck.reversed())), ("shoulder", [bk.neckPt, bk.tip]), ("armhole", armhole(bk)),
            ("side", side(bk, sideCut(bk))), ("leg", curve(sideCut(bk), E, F) + [Bw]), ("crotch", [Bw, Bb]),
        ], "Cut 2", "back")
        let style = cut == "full" ? "Full coverage." : cut == "cheeky" ? "Cheeky: the cut line 3, F 1, B 6/8." : "Brazilian: F 2/8–4/8, B 4/8–6/8."
        let steps = [
            step("W1", "Side seams", "On the bias block, mark in 4/8 at the side seams and redraft the USL and the side hip."),
            step("W2", "Cut line and crotch", "Cut line \(fmtIn(c.line)) from the side seam at the waist. Crotch length \(fmtIn(-X)) from the centre at the waist (X). New front hip \(fmtIn(fh)), new back hip \(fmtIn(bh))."),
            step("W3", "Front leg", "Front crotch ¼ new front hip (\(fmtIn(fh / 4))) down from X (Y); crotch width \(fmtIn(cw)) (A). C: up 2 from the centre at the hip, ½ front hip (\(fmtIn(fh / 2))) in. D: ¼ front hip from CF at the hip. A–D straight; cut line, C and D by curve."),
            step("W4", "Back leg", "Back crotch ½ new back hip (\(fmtIn(bh / 2))) below X (B). E: ½ back hip from CB at the hip. Back cut line F \(fmtIn(c.F)); B \(fmtIn(c.B)). B–F straight; cut line, E and F curved. \(style)"),
        ]
        return StyleMake(pieces: [back, front], steps: steps, allowances: ALLOWANCES["bodice"]!)
    }

    static func butterfly(_ m: Measurements) -> StyleMake {
        let arm = max(16, m.value("armhole") ?? 16.5), h = 3.0, below = 2.5, more = 3.0, w = arm / 2
        let top = (0..<25).map { i -> Pt in let t = Double.pi - Double(i) / 24 * .pi; return P(w * cos(t), h * sin(t)) }
        let hemY = -(below + more)
        let pc = Pants.pieceOf("Butterfly sleeve", [("armhole", top), ("side", [P(w, 0), P(w + 1, -below), P(w + 1, hemY)]), ("hem", curve(P(w + 1, hemY), P(0, hemY - 0.6), P(-w - 1, hemY))), ("side", [P(-w - 1, hemY), P(-w - 1, -below), P(-w, 0)])], "Cut 2 self, 2 lining (optional), 2 fuse, 1 canamaso", "front")
        let steps = [
            step("F1", "Oval", "Draw an oval 7 cm × 6 cm on paper folded in 4 (the sleeve's plan). The armhole must measure more than 16 at Size 8."),
            step("F2", "Sleeve", "Sleeve height \(fmtIn(h)) over the armhole (\(fmtIn(arm))); \(fmtIn(below)) below the armhole, then another \(fmtIn(more)), squared down to the hem."),
            step("F3", "Allowances and cutting", "Armhole and crown 4/8, side 4/8, hem 1 2/8. Cut 2 self, 2 lining (optional), 2 fuse, 1 canamaso."),
        ]
        return StyleMake(pieces: [pc], steps: steps, allowances: ALLOWANCES["butterfly"]!)
    }

    static func make(_ id: String, _ m: Measurements) throws -> StyleMake? {
        switch id {
        case "stretch-bias-bodice": return try biasPieces(m)
        case "stretch-fitted-sleeve": return try fittedSleeve(m)
        case "stretch-swimsuit": return try swimsuit(m, "full")
        case "stretch-swimsuit-cheeky": return try swimsuit(m, "cheeky")
        case "stretch-swimsuit-brazilian": return try swimsuit(m, "brazilian")
        case "stretch-butterfly-sleeve": return butterfly(m)
        default: return nil
        }
    }
}
