// The Basic Blazer Block from the class notes (js/styles/blazer.js): its own table (+3 ease; bigger allowances), and the
// classic three-panel blazer made from it. Coordinates as the bodice block: inches, y up, Waist at 0, CB at x = 0, the
// front drawn GAP to the right of the back. Line for line with the JS, for the goldens.
import Foundation

enum Blazer {
    /// The blazer's ease on bust, waist and hip (notes: +3).
    static let EASE = 3.0
    /// Side of the neck to the knuckle for Size 8 when not measured (standard practice).
    static let LENGTH = 26.0
    /// The notes' allowances for the blazer (inches); CF 4/8 for an open front (6/8 with a zipper).
    static let ALLOWANCES: [String: Double] = ["neck": 2.0 / 8, "shoulder": 4.0 / 8, "side": 4.0 / 8, "panel": 4.0 / 8, "armhole": 3.0 / 8, "cb": 6.0 / 8,
                                               "cf": 4.0 / 8, "hem": 10.0 / 8, "lapel": 4.0 / 8, "collar": 2.0 / 8]
    static let FIELDS = [StyleField(key: "blazerLength", label: "Blazer length (side of neck to knuckle)", value: LENGTH)]
    static func r8(_ v: Double) -> Double { roundTo(v, 8) }
    /// FSL: the notes' 1 1/8 is 2/5 of 2 5/8 (1.05) rounded up to the eighth.
    static func up8(_ v: Double) -> Double { (v * 8 - 1e-9).rounded(.up) / 8 }
    /// USL: the notes' 7 is (13 4/8 + 14 6/8) / 4 (7.0625) rounded down to the eighth.
    static func down8(_ v: Double) -> Double { (v * 8 + 1e-9).rounded(.down) / 8 }

    static func landOnLevel(_ from: Pt, _ yv: Double, _ L: Double, _ dir: Double, _ why: String) throws -> Pt {
        let dy = from.y - yv
        if abs(dy) > L { throw DraftError(why) }
        return P(from.x + dir * (L * L - dy * dy).squareRoot(), yv)
    }
    /// USL from a side seam point through the bust mark, and its 3/8 guide squared toward `sign` (+1 right, -1 left).
    static func uslFrom(_ ss: Pt, _ through: Pt, _ len: Double, _ sign: Double) -> (top: Pt, guide: Pt) {
        let d = dist(ss, through), u = P((through.x - ss.x) / d, (through.y - ss.y) / d), top = P(ss.x + u.x * len, ss.y + u.y * len)
        var n = P(-u.y, u.x)
        if jsSign(n.x) != sign { n = P(-n.x, -n.y) }
        return (top, P(top.x + n.x * 3 / 8, top.y + n.y * 3 / 8))
    }

    /// The Basic Blazer Block: the shape of compute() (garment blazer), with its back and front as edges for the styles.
    static func computeBlazer(_ m: Measurements, _ opt: DraftOptions = DraftOptions()) throws -> Block {
        let den = opt.den > 0 ? opt.den : 8
        var S = StepSink(den: den)
        func f(_ v: Double) -> String { fmt(v, den) }
        func line(_ a: String, _ b: String, _ v: Double?, _ e: String? = nil) -> StepLine { S.line(a, b, v, e) }
        for (k, label) in BODICE_FIELDS where !(m[k].isFinite && m[k] > 0) { throw DraftError("\(label) must be a positive number.") }
        func row(_ exact: Double, _ s: Double) -> [String: Double] {
            let plus1 = exact + EASE, half = plus1 / 2, quarter = plus1 / 4
            return ["exact": exact, "plus1": plus1, "half": half, "quarter": quarter, "F": quarter + s * 0.25, "B": quarter - s * 0.25]
        }
        let table = ["bust": row(m.bust, 1), "waist": row(m.waist, 1), "hip": row(m.hip, -1)]
        let tb = table["bust"]!, tw = table["waist"]!, th = table["hip"]!
        let x = ["fwl": m.frontWaistLength + 0.5, "bwl": m.backWaistLength + 0.5, "neck": m.neckline + 0.5, "bd": m.bustDistance + 0.5, "bp": m.bustPoint + 0.25,
                 "sl": m.shoulderLength + 0.25, "fc": m.frontChest + 1, "bc": m.backChest + 1, "whl": m.waistHipLevel]
        let fwl = x["fwl"]!, bwl = x["bwl"]!, neck = x["neck"]!, bdist = x["bd"]!, bpl = x["bp"]!, sl = x["sl"]!, fc = x["fc"]!, bc = x["bc"]!, whl = x["whl"]!
        S.step("0", "Blazer measurements", "Bust, waist and hip + 3, then ½ and ¼: front bust and waist ¼ + 2/8, back ¼ − 2/8; front hip ¼ − 2/8, back hip ¼ + 2/8. FWL, BWL, neckline and bust distance + 4/8; bust point and shoulder length + 2/8; front and back chest + 1; waist-hip level as measured.", [
            line("Front / back bust", "¼ (\(f(m.bust)) + 3) ± 2/8", tb["F"]!, "back \(f(tb["B"]!))"),
            line("Front / back waist", "¼ (\(f(m.waist)) + 3) ± 2/8", tw["F"]!, "back \(f(tw["B"]!))"),
            line("Front / back hip", "¼ (\(f(m.hip)) + 3) ∓ 2/8", th["F"]!, "back \(f(th["B"]!))"),
            line("FWL / BWL", "+ 4/8", fwl, "BWL \(f(bwl))"), line("Neckline", "+ 4/8", neck), line("Bust distance", "+ 4/8", bdist),
            line("Bust point", "+ 2/8", bpl), line("Shoulder length", "+ 2/8", sl), line("Front / back chest", "+ 1", fc, "back \(f(bc))"),
        ])
        // 1. square
        let half = th["half"]!, CF = half
        let CBH = P(0, -whl), CFW = P(CF, 0), CFH = P(CF, -whl), sideHip = P(th["B"]!, -whl)
        S.step("1", "Waist-Hip square", "Lower left square: vertical the waist-hip level, horizontal ½ hip (with ease). Label CB, CF, Hip and Waist. Mark the back hip from CB and the front hip to CF.", [
            line("Vertical: waist-hip level", "as measured", whl), line("Horizontal: ½ hip", "(\(f(m.hip)) + 3) / 2", half),
            line("Back hip", "¼ + 2/8", th["B"]!), line("Front hip", "¼ − 2/8", th["F"]!),
        ])
        let NCB = P(0.5, 0)
        S.step("2", "New Center Back", "Mark in 4/8 from CB-Waist (NCB) and curve to CB-Hip.", [line("NCB", "4/8", 0.5)])
        let bssDist = tw["B"]! + 1.25, BSS = P(NCB.x + bssDist, 0), bdx = (NCB.x + BSS.x) / 2
        S.step("3", "Back Side Seam", "BSS = back waist + 1 2/8 (dart opening) from NCB; connect to the side hip by curve. Back dart: halfway of NCB and BSS, opening 1 2/8 (5/8 each side), depth 5 6/8.", [
            line("BSS from NCB", "\(f(tw["B"]!)) + 1 2/8", bssDist), line("Back dart from NCB", "\(f(bssDist)) / 2", bssDist / 2), line("Depth", "5 6/8", 5.75),
        ])
        let fssDist = tw["F"]! + 1, FSS = P(CF - fssDist, 0), fdx = CF - bdist / 2
        S.step("4", "Front Side Seam", "FSS = front waist + 1 (dart opening) from CF-Waist; connect to the side hip by curve. Front dart: ½ bust distance from CF-Waist, opening 1 (4/8 each side), depth 4 4/8.", [
            line("FSS from CF", "\(f(tw["F"]!)) + 1", fssDist), line("Front dart from CF", "\(f(bdist)) / 2", bdist / 2), line("Depth", "4 4/8", 4.5),
        ])
        // 5. front neck and shoulder
        let FWL = P(CF, fwl), fnwX = neck / 2 / 3 + 3.0 / 8, fnw = r8(fnwX), FNW = P(CF - fnw, fwl), frontNeckMark = P(CF - 3.0 / 8, fwl)
        let fnhX = neck / 2 / 3, fnh = r8(fnhX), FNH = P(FNW.x, FNW.y + fnh), fsl = up8(2.0 / 5 * fnh), fslY = FNW.y + fsl
        let FSP = try landOnLevel(FNH, fslY, sl, -1, "Front shoulder: Shoulder Length + 2/8 (\(f(sl))) is shorter than the drop from FNH to FSL (\(f(fsl))).")
        let frontShoulderGuide = BodiceStyles.shoulderGuide(FSP, FNH)
        S.step("5", "Front neck and shoulder", "FWL up from CF-Waist. FNW = ½ neckline ÷ 3 + 3/8, square left from FWL; mark in 3/8 for the curve guide. FNH = ½ neckline ÷ 3, square up; curve the neckline. FSL = 2/5 FNH: square up from FNW along FNH, then square left. Shoulder length from FNH down to FSL; mark down 3/8 perpendicular to it.", [
            line("FWL", "Front Waist Length + 4/8", fwl), line("FNW", "\(f(neck)) / 2 / 3 + 3/8 = \(String(format: "%.4f", fnwX))", fnw),
            line("FNH", "\(f(neck)) / 2 / 3 = \(String(format: "%.4f", fnhX))", fnh), line("FSL", "2/5 × \(f(fnh)), to the eighth above", fsl), line("Shoulder length", "Shoulder Length + 2/8", sl),
        ])
        let dartTop = P(fdx, FNH.y + (FSP.y - FNH.y) * (fdx - FNH.x) / (FSP.x - FNH.x)), bustY = dartTop.y - bpl, BP = P(fdx, bustY)
        let frontBustMark = P(CF - tb["F"]!, bustY)
        S.step("6", "Bust point", "Square up the front dart location until the shoulder length; from the shoulder along it, square down the bust point length. Square left and right: the bust line. Mark the front bust from CF-Bust.", [
            line("Bust point", "Bust Point + 2/8", bpl), line("Bust level above waist", "computed", bustY), line("Front bust", "¼ + 2/8", tb["F"]!),
        ])
        let BWL = P(0, bwl), bnw = fnw + 2.0 / 8, BNW = P(bnw, bwl), backNeckMark = P(3.0 / 8, bwl), bnh = r8(bnw / 2), BNH = P(bnw, bwl + bnh)
        S.step("7", "Back neck", "BWL up from CB-Waist. BNW = FNW + 2/8, square right from BWL; mark right 3/8. BNH = BNW ÷ 2, square up; curve the neckline.", [
            line("BWL", "Back Waist Length + 4/8", bwl), line("BNW", "\(f(fnw)) + 2/8", bnw), line("BNH", "\(f(bnw)) / 2", bnh),
        ])
        let chestY = (bwl + bustY) / 2, fcDist = r8(fc / 2), bcDist = r8(bc / 2), FC = P(CF - fcDist, chestY), BC = P(bcDist, chestY)
        S.step("8", "Chest level", "Halfway between BWL and the bust line, square to CF. Front chest = ½ front chest from CF-Chest; back chest = ½ back chest from CB-Chest.", [
            line("Chest level above waist", "halfway", chestY), line("Front chest", "\(f(fc)) / 2", fcDist), line("Back chest", "\(f(bc)) / 2", bcDist),
        ])
        let bsl = bnw + 6.0 / 8, bslY = chestY + bsl
        let BSP = try landOnLevel(BNH, bslY, sl, 1, "Back shoulder: Shoulder Length + 2/8 (\(f(sl))) is shorter than the drop from BNH to BSL. Check Bust Point, the waist lengths and Neckline.")
        let backShoulderGuide = BodiceStyles.shoulderGuide(BSP, BNH)
        S.step("9", "Back shoulder", "BSL = BNW + 6/8: square up from ½ back chest, then square right. Shoulder length from BNH down to BSL; mark down 3/8 perpendicular to it.", [
            line("BSL", "\(f(bnw)) + 6/8", bsl), line("Shoulder length", "Shoulder Length + 2/8", sl),
        ])
        let backShoulderMid = midP(BNH, BSP), bLoc = P(bdx, 0), dd = dist(bLoc, backShoulderMid)
        let crossChest = P(backShoulderMid.x + (bLoc.x - backShoulderMid.x) * (backShoulderMid.y - chestY) / backShoulderMid.y, chestY)
        let backApex = P(crossChest.x + (bLoc.x - backShoulderMid.x) / dd, crossChest.y + (bLoc.y - backShoulderMid.y) / dd), frontApex = P(fdx, bustY - 1)
        let CBChest = P(0, chestY)
        // below the waist (standard practice: the notes' blazer darts stop at the waist; the bodice block's Waist Dart Intake Chart is used)
        let dRow = dartChartRow(m.hip - m.waist), room = whl - 1
        func lower(_ cx: Double, _ open: Double, _ leg: Double?) -> LowerDart? {
            guard let leg, leg != 0 else { return nil }
            let len = min(leg, room)
            return LowerDart(l: P(cx - open, 0), r: P(cx + open, 0), tip: P(cx, -len), intake: 2 * open, len: len)
        }
        var backDart = Dart(l: P(bdx - 5.0 / 8, 0), r: P(bdx + 5.0 / 8, 0), apex: backApex, x: bdx, lower: lower(bdx, 5.0 / 8, dRow.back.first?.leg))
        var frontDart = Dart(l: P(fdx - 0.5, 0), r: P(fdx + 0.5, 0), apex: frontApex, x: fdx, lower: lower(fdx, 0.5, dRow.front.first?.leg))
        S.step("10", "Darts", "Front: 1\" down from the bust point, connect to the opening. Back: from halfway of the back shoulder length to the back dart location; along it, 1\" down from the chest line, connect to the opening. Connect NCB and CB-Chest. Standard practice: below the waist each dart follows the Waist Dart Intake Chart, as on the bodice block.", [
            line("Front dart tip above waist", "Bust − 1", frontApex.y), line("Back dart tip above waist", "1\" below chest along the line", backApex.y),
        ])
        let ncbAtBust = P(NCB.x * (chestY - bustY) / chestY, bustY)
        let dw = backApex.y > bustY ? (2.0 * 5 / 8) * (backApex.y - bustY) / backApex.y : 0
        let backBustMark = P(ncbAtBust.x + tb["B"]! + dw, bustY)
        S.step("11", "Back bust", "Mark the back bust from CB-Bust, skipping the back dart and CB.", [line("Back bust", "¼ − 2/8", tb["B"]!), line("Back dart skipped", "measured", dw)])
        let uslX = (fwl + bwl) / 4, usl = down8(uslX), fU = uslFrom(FSS, frontBustMark, usl, 1), bU = uslFrom(BSS, backBustMark, usl, -1)
        S.step("12", "Underarm Side Length (USL)", "USL = (FWL + BWL) ÷ 4: square up from FSS through the front bust, then square in 3/8 perpendicular to the USL. The same for BSS.", [
            line("USL", "(\(f(fwl)) + \(f(bwl))) / 4 = \(String(format: "%.4f", uslX)), to the eighth below", usl),
        ])
        let cv = opt.curves.cleaned(), fArm = armholeMark(FC, fU.guide, cv.armFront), bArm = armholeMark(BC, bU.guide, cv.armBack)
        S.step("13", "Armhole", "Connect the shoulder length, the chest and the USL by curve.", [])
        // blazer length: side of the neck to the knuckle
        let measured = m.value("blazerLength"), L = measured ?? LENGTH, hemY = min(FNH.y - L, -whl), short = FNH.y - L > -whl
        S.step("C", "Cutting Layout", "Trace each piece. Grainline parallel to CB and CF. Allowances: neckline 2/8, shoulder 4/8, side and panel 4/8, armhole 3/8, CB 6/8, CF 4/8 (open front; 6/8 with a zipper), hem 1 2/8.", [
            line("Blazer length (side of the neck to the knuckle)", measured == nil ? "\(f(LENGTH)) (Size 8, standard practice)" : "as measured", L,
                 short ? "shorter than the block (\(f(FNH.y + whl)) to the hip line): the hem is at the hip line" : nil),
        ])

        // the front, GAP to the right
        let sh = { (q: Pt) -> Pt in P(q.x + GAP, q.y) }
        let fp: [String: Pt] = ["CFW": CFW, "CFH": CFH, "FSS": FSS, "FWL": FWL, "FNW": FNW, "frontNeckMark": frontNeckMark, "FNH": FNH, "FSP": FSP,
                                "frontShoulderGuide": frontShoulderGuide, "dartTop": dartTop, "BP": BP, "FC": FC, "frontBustMark": frontBustMark,
                                "CFChest": P(CF, chestY), "CFBust": P(CF, bustY), "sideHipF": sideHip, "fUSLTop": fU.top, "fUSLGuide": fU.guide, "fArmMark": fArm.mark].mapValues(sh)
        frontDart.l = sh(frontDart.l); frontDart.r = sh(frontDart.r); frontDart.apex = sh(frontDart.apex); frontDart.x = fdx + GAP
        if let lw = frontDart.lower { frontDart.lower = LowerDart(l: sh(lw.l), r: sh(lw.r), tip: sh(lw.tip), intake: lw.intake, len: lw.len) }
        var pts: [String: Pt] = [
            "CBW": P(0, 0), "CBH": CBH, "sideHip": sideHip, "NCB": NCB, "BSS": BSS, "BWL": BWL, "BNW": BNW, "backNeckMark": backNeckMark, "BNH": BNH, "BSP": BSP,
            "backShoulderGuide": backShoulderGuide, "BC": BC, "CBChest": CBChest, "CBBust": P(0, bustY), "backBustMark": backBustMark, "backShoulderMid": backShoulderMid,
            "bUSLTop": bU.top, "bUSLGuide": bU.guide, "bArmMark": bArm.mark, "CBHem": P(0, hemY), "sideHem": P(sideHip.x, hemY),
        ]
        pts.merge(fp) { $1 }
        pts["sideHemF"] = P(fp["sideHipF"]!.x, hemY); pts["CFHem"] = P(fp["CFW"]!.x, hemY)
        let p = pts
        func q(_ k: String) -> Pt { p[k]! }
        let armFront = armholePath(q("FSP"), q("frontShoulderGuide"), q("FC"), q("fArmMark"), q("fUSLGuide"), q("fUSLTop"), cv.armTension)
        let armBack = armholePath(q("BSP"), q("backShoulderGuide"), q("BC"), q("bArmMark"), q("bUSLGuide"), q("bUSLTop"), cv.armTension)
        let neckB = flatten([.M(q("BNH")), neckCurve(q("BNH"), q("backNeckMark"), cv.neck), .L(q("BWL"))])
        let neckF = flatten([.M(q("FWL")), .L(q("frontNeckMark")), reverseCurve(q("FNH"), neckCurve(q("FNH"), q("frontNeckMark"), cv.neck))])
        let back: [EdgeRun] = [
            EdgeRun(pts: [q("CBHem"), q("sideHem")], kind: "hem"), EdgeRun(pts: [q("sideHem"), q("sideHip")], kind: "side"),
            EdgeRun(pts: Array(flatten([.M(q("BSS")), hipCurve(q("BSS"), q("sideHip"), cv.hip)]).reversed()), kind: "side"),
            EdgeRun(pts: [q("BSS"), q("bUSLTop")], kind: "side"), EdgeRun(pts: Array(flatten(armBack).reversed()), kind: "armhole"),
            EdgeRun(pts: [q("BSP"), q("BNH")], kind: "shoulder"), EdgeRun(pts: neckB, kind: "neck"),
            EdgeRun(pts: [q("BWL"), q("CBChest"), q("NCB")], kind: "cb"), EdgeRun(pts: flatten([.M(q("NCB")), hipCurve(q("NCB"), q("CBH"), cv.hip)]), kind: "cb"),
            EdgeRun(pts: [q("CBH"), q("CBHem")], kind: "cb"),
        ]
        let front: [EdgeRun] = [
            EdgeRun(pts: [q("CFHem"), q("FWL")], kind: "cf"), EdgeRun(pts: neckF, kind: "neck"), EdgeRun(pts: [q("FNH"), q("FSP")], kind: "shoulder"),
            EdgeRun(pts: flatten(armFront), kind: "armhole"), EdgeRun(pts: [q("fUSLTop"), q("FSS")], kind: "side"),
            EdgeRun(pts: flatten([.M(q("FSS")), hipCurve(q("FSS"), q("sideHipF"), cv.hip)]), kind: "side"),
            EdgeRun(pts: [q("sideHipF"), q("sideHemF")], kind: "side"), EdgeRun(pts: [q("sideHemF"), q("CFHem")], kind: "hem"),
        ]
        let summary: [String: Double] = [
            "halfHip": half, "backHip": th["B"]!, "frontHip": th["F"]!, "backWaist": tw["B"]!, "frontWaist": tw["F"]!, "bssDist": bssDist, "fssDist": fssDist,
            "fnw": fnw, "fnh": fnh, "fsl": fsl, "bnw": bnw, "bnh": bnh, "bsl": bsl, "fcDist": fcDist, "bcDist": bcDist, "frontBust": tb["F"]!, "backBust": tb["B"]!,
            "usl": usl, "bustY": bustY, "chestY": chestY, "gap": GAP, "hemY": hemY, "length": L,
        ]
        backDart.x = bdx
        return Block(garment: .blazer, steps: S.steps, pts: p, darts: ["back": backDart, "front1": frontDart], table: table, summary: summary,
                     dartRowLabel: dRow.label, band: nil, den: den, pattern: 2, removeSecondDart: false, curves: cv,
                     seam: SEAMS.contains(opt.seam) ? opt.seam : 0, gap: GAP, width: half + GAP, top: max(FNH.y, BNH.y), bottom: hemY,
                     blazer: BlazerParts(armFront: armFront, armBack: armBack, back: back, front: front, x: x, fslY: fslY, bslY: bslY))
    }

    /// The blazer's back and front as tagged outlines.
    static func outlines(_ c: Block) -> (back: [TPt], front: [TPt]) {
        let b = c.blazer!
        return (runs(b.back.map { ($0.pts, $0.kind) }), runs(b.front.map { ($0.pts, $0.kind) }))
    }
    /// The back neckline's length (CB to the shoulder), measured on the drafted block.
    static func backNeckOf(_ c: Block) -> Double {
        let n = c.blazer!.back[6].pts
        var s = 0.0
        for i in 1 ..< n.count { s += dist(n[i - 1], n[i]) }
        return s
    }

    static func blazerBlock(_ c: Block) -> StyleMake {
        let o = outlines(c), p = c.pts, sm = midP(p["FNH"]!, p["FSP"]!), BP = p["BP"]!
        let facing = [[sm, BP], [BP, P(BP.x, p["CFHem"]!.y)]]
        return StyleMake(pieces: [
            BodiceStyles.makePiece("Blazer back", o.back, "Cut 2", "back", darts: BodiceStyles.dartVs(c.darts["back"]!)),
            BodiceStyles.makePiece("Blazer front", o.front, "Cut 2", "front", darts: BodiceStyles.dartVs(c.darts["front1"]!), lines: facing),
        ], steps: [
            step("K1", "CF facing", "From halfway of the front shoulder to the bust point, then down to the hem (the dashed line): the facing, cut from the front."),
            step("K2", "Lining", "Cut the lining from the other panels; add a vent or a folded pleat at CB."),
            step("K3", "Interfacing", "Fusible interfacing (haircloth) on the front and the facing."),
            step("K4", "Blazer length", "Side of the neck to the knuckle: \(fmtIn(c.summary["length"]!))."),
            step("K5", "Shoulder pads", "Add 4/8 at the shoulder tip for shoulder pads."),
        ], allowances: ALLOWANCES)
    }

    /// Where the horizontal y = Y crosses a flattened armhole (the crossing nearest `x0`); it must cross.
    static func armholeAtY(_ arm: [Pt], _ Y: Double, _ x0: Double) throws -> Pt {
        var best: Pt? = nil
        for i in 1 ..< arm.count {
            let a = arm[i - 1], b = arm[i]
            if (a.y - Y) * (b.y - Y) > 0 || a.y == b.y { continue }
            let q = P(a.x + (b.x - a.x) * (Y - a.y) / (b.y - a.y), Y)
            if best == nil || abs(q.x - x0) < abs(best!.x - x0) { best = q }
        }
        guard let best else { throw DraftError("The back panel seam does not reach the armhole: check Back Chest and Bust Point.") }
        return best
    }
    /// Where the vertical x = X crosses a flattened armhole below `yMax`.
    static func armholeAtX(_ arm: [Pt], _ X: Double, _ yMax: Double) throws -> Pt {
        for i in 1 ..< arm.count {
            let a = arm[i - 1], b = arm[i]
            if (a.x - X) * (b.x - X) > 0 || a.x == b.x { continue }
            let q = P(X, a.y + (b.y - a.y) * (X - a.x) / (b.x - a.x))
            if q.y <= yMax { return q }
        }
        throw DraftError("The side front seam does not reach the armhole: check Front Chest and Bust.")
    }

    /// Classic three-panel blazer.
    static func threePanel(_ c: Block) throws -> StyleMake {
        let o = outlines(c), p = c.pts, s = c.summary, hipY = p["CBH"]!.y, hemY = s["hemY"]!, bustY = s["bustY"]!
        // back: BSG from the back chest down; A 2" above the bust line on the armhole
        let BSG = p["BC"]!.x, bArm = flatten(c.blazer!.armBack), uB = p["bUSLTop"]!.y
        let A = try armholeAtY(bArm, min(max(bustY + 2, uB + 0.25), p["BC"]!.y - 0.25), BSG + 1)
        let B = P(BSG - 6.0 / 8, 0), C = P(BSG - 4.0 / 8, hipY), D = P(BSG + 4.0 / 8, 0), Ch = P(C.x, hemY)
        let seamB = smooth([A, B, C]) + [Ch], seamSB = smooth([A, D, C]) + [Ch]
        // front: FSG from the front chest down; E, F, G, H
        let FSG = p["FC"]!.x, side = p["frontBustMark"]!.x, E = P(FSG + (side - FSG) / 3, bustY)
        let Ea = try armholeAtX(flatten(c.blazer!.armFront), E.x, p["FC"]!.y)
        let F = P(max(FSG - 12.0 / 8, p["FSS"]!.x + 4.0 / 8), 0), // standard practice: kept 4/8 inside the side seam on a narrow side front
            G = P(FSG + (p["sideHipF"]!.x - FSG) / 4, hipY), H = P(FSG - 2.0 / 8, 0), Gh = P(G.x, hemY)
        let seamSF = [Ea] + smooth([E, F, G]) + [Gh], seamF = [Ea] + smooth([E, H, G]) + [Gh]
        let pieces = [
            BodiceStyles.makePiece("Back", try sideOf(o.back, A, Ch, p["BWL"]!, seamB), "Cut 2", "back", notches: [B]),
            BodiceStyles.makePiece("Side back", try sideOf(o.back, A, Ch, p["sideHip"]!, seamSB), "Cut 2", "back", notches: [D]),
            BodiceStyles.makePiece("Side front", try sideOf(o.front, Ea, Gh, p["sideHipF"]!, seamSF), "Cut 2", "front", notches: [F]),
            BodiceStyles.makePiece("Front", try sideOf(o.front, Ea, Gh, p["FWL"]!, seamF), "Cut 2", "front", darts: BodiceStyles.dartVs(c.darts["front1"]!), notches: [H]),
        ]
        let steps = [
            step("P1", "Side guides", "FSG: a vertical line from the front chest at the armhole down to the hip. BSG: the same at the back."),
            step("P2", "Back panel", "From the bust line at BSG square up 2\", then square right to the armhole = A. Waist at BSG, 6/8 toward CB = B. Hip at BSG, 4/8 toward CB = C. Curve A–B and B–C; erase the back dart."),
            step("P3", "Side back", "Waist at BSG, 4/8 toward the side seam = D. Curve A–D and D–C."),
            step("P4", "Side front", "At the bust line divide FSG to the side seam into 3: the first mark from FSG = E. Waist at FSG, 1 4/8 toward the side seam = F (standard practice: at least 4/8 inside the side seam). At the hip line divide FSG to the side seam into 4: the first mark = G (\(fmtIn(G.x - FSG)) from FSG). Curve E (up to the armhole) to F, and F to G."),
            step("P5", "Front panel", "Waist at FSG, 2/8 toward the side seam = H. Curve E (up to the armhole) to H, and H to G."),
            step("P6", "Three panels", "Side back and side front meet at the side seam: sew them together (or match the side seams and cut them as one side panel). Allowances: neckline 2/8, shoulder 4/8, side and panel 4/8, armhole 3/8, CB 6/8, CF 6/8 (zipper) or 4/8 (open front), hem 1 2/8."),
        ]
        return StyleMake(pieces: pieces, steps: steps, allowances: ALLOWANCES)
    }

    /// The moves of each blazer style of js/styles/blazer.js.
    static func make(_ id: String, _ c: Block, _ m: Measurements) throws -> StyleMake? {
        switch id {
        case "blazer-basic": return blazerBlock(c)
        case "blazer-three-panel": return try threePanel(c)
        default: return nil
        }
    }
}
