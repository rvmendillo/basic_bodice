// Basic Bodice Block: every formula from the class notes, ported line by line from js/calc.js `compute`.
// Units: inches. x to the right (CB at x = 0, CF at the right), y upward (Waist at y = 0).
import Foundation

// MARK: - geometry helpers (js/calc.js)

/// Point on segment a->b (as a line) where y = yv.
func atY(_ a: Pt, _ b: Pt, _ yv: Double) -> Pt {
    let t = (yv - a.y) / (b.y - a.y)
    return P(a.x + (b.x - a.x) * t, yv)
}
/// Point on line a->b where x = xv.
func atX(_ a: Pt, _ b: Pt, _ xv: Double) -> Pt {
    let t = (xv - a.x) / (b.x - a.x)
    return P(xv, a.y + (b.y - a.y) * t)
}
/// From `from`, the point on y = yv at distance L, going in x direction dir.
func landOnLevel(_ from: Pt, _ yv: Double, _ L: Double, _ dir: Double, _ why: String) throws -> Pt {
    let dy = from.y - yv
    if abs(dy) > L { throw DraftError(why) }
    return P(from.x + dir * (L * L - dy * dy).squareRoot(), yv)
}
/// Perpendicular to v, pointing downward.
func perpDown(_ v: Pt) -> Pt {
    let u = unit(v)
    let p1 = P(-u.y, u.x)
    return p1.y <= 0 ? p1 : mul(p1, -1)
}

/// Point on the 45° line from the underarm corner (js `armholeMark`).
func armholeMark(_ chest: Pt, _ uslGuide: Pt, _ d: Double) -> ArmMark {
    let corner = P(chest.x, uslGuide.y)
    let dx = uslGuide.x - corner.x, dy = chest.y - corner.y
    let ax = abs(dx), ay = abs(dy)
    let chord = ax + ay > 0 ? (ax * ay) / (ax + ay) : 0
    let mx = 2.0.squareRoot() * min(0.7 * min(ax, ay), 0.75 * chord)
    let t = min(d, mx) / 2.0.squareRoot()
    return ArmMark(corner: corner, mark: P(corner.x + jsSign(dx) * t, corner.y + jsSign(dy) * t), used: min(d, mx))
}

// MARK: - Waist Dart Intake Chart

public struct ChartDart: Equatable, Sendable { public let intake: Double, leg: Double, tip: Double? }
public struct ChartRow: Equatable, Sendable {
    public let max: Double
    public let label: String
    public let inward: Bool
    public let two: Bool
    public let front: [ChartDart]
    public let back: [ChartDart]
    public var warn: String? = nil
}
private func cd(_ intake: Double, _ leg: Double, _ tip: Double? = nil) -> ChartDart { ChartDart(intake: intake, leg: leg, tip: tip) }
public let DART_CHART: [ChartRow] = [
    ChartRow(max: 2, label: "1\" - 2\"", inward: true, two: false, front: [cd(0.5, 2.5)], back: [cd(0.125, 0.5, 5)]),
    ChartRow(max: 4, label: "3\" - 4\"", inward: true, two: false, front: [cd(0.75, 3.5)], back: [cd(0.25, 1.5, 5.5)]),
    ChartRow(max: 6, label: "5\" - 6\"", inward: true, two: false, front: [cd(1, 4.5)], back: [cd(0.5, 2.5, 6)]),
    ChartRow(max: 8, label: "7\" - 8\"", inward: false, two: false, front: [cd(1.25, 5.5)], back: [cd(0.75, 3.5, 6.5)]),
    ChartRow(max: 10, label: "9\" - 10\"", inward: false, two: false, front: [cd(1.5, 6.5)], back: [cd(1, 4.5, 7)]),
    ChartRow(max: 12, label: "11\" - 12\"", inward: false, two: true, front: [cd(1.25, 5.5), cd(0.5, 2.5)],
             back: [cd(0.75, 3.5, 6.5), cd(0.5, 2.5, 6)]),
]
/// Difference -> chart row (js `dartChartRow`).
public func dartChartRow(_ diff: Double) -> ChartRow {
    let d = jsRound(diff)
    if d < 1 {
        return ChartRow(max: 0, label: "under 1\"", inward: false, two: false, front: [], back: [],
                        warn: "difference under 1\": no darts below the waist")
    }
    if let row = DART_CHART.first(where: { d <= $0.max }) { return row }
    var last = DART_CHART[DART_CHART.count - 1]
    last = ChartRow(max: last.max, label: last.label, inward: false, two: true, front: last.front, back: last.back,
                    warn: "difference over 12\": chart ends at 11\" - 12\", that row is used")
    return last
}

func lowerDart(_ l: Pt, _ r: Pt, _ length: Double) -> LowerDart {
    let x = (l.x + r.x) / 2, tip = P(x, -length)
    return LowerDart(l: P(l.x, 0), r: P(r.x, 0), tip: tip, intake: r.x - l.x, len: length)
}

private let FRONT_PTS = ["CFW", "CFH", "sideHipF", "FSSlow", "FSS", "FSSorig", "FWL", "FNW", "FNH", "frontNeckMark", "FSP",
    "frontShoulderGuide", "dart1Top", "BustPt", "CFChest", "CFBust", "frontBustMark", "FC",
    "dart1Apex", "dart2Apex", "dart1Base", "frontUSLTop", "frontUSLGuide", "fslLeft", "fslRight"]

/// Step builder shared by both garments.
struct StepSink {
    var steps: [Step] = []
    let den: Int
    func f(_ v: Double) -> String { fmt(v, den) }
    mutating func step(_ n: String, _ title: String, _ text: String, _ lines: [StepLine]) {
        steps.append(Step(n: n, title: title, text: text, lines: lines))
    }
    func line(_ label: String, _ formula: String, _ value: Double?, _ extra: String? = nil) -> StepLine {
        StepLine(label: label, formula: formula, value: value, display: value == nil ? "" : f(value!), extra: extra)
    }
}

public enum Bodice {
    /// The bodice block (js `compute(m, opt)`).
    public static func compute(_ m: Measurements, _ opt: DraftOptions = DraftOptions()) throws -> Block {
        let den = opt.den == 16 ? 16 : 8
        func r(_ v: Double) -> Double { roundTo(v, den) }
        var S = StepSink(den: den)
        func f(_ v: Double) -> String { fmt(v, den) }
        func line(_ a: String, _ b: String, _ v: Double?, _ e: String? = nil) -> StepLine { S.line(a, b, v, e) }
        let pattern = opt.pattern == 2 ? 2 : 1
        let removeSecondDart = pattern == 2

        for (k, label) in BODICE_FIELDS {
            let v = m[k]
            if !(v.isFinite && v > 0) { throw DraftError("\(label) must be a positive number.") }
        }

        func row(_ exact: Double, _ fSign: Double) -> [String: Double] {
            let plus1 = exact + 1, half = plus1 / 2, quarter = plus1 / 4
            return ["exact": exact, "plus1": plus1, "half": half, "quarter": quarter, "F": quarter + fSign * 0.25, "B": quarter - fSign * 0.25]
        }
        let table = ["bust": row(m.bust, 1), "waist": row(m.waist, 1), "hip": row(m.hip, -1)]

        // 1. Waist-Hip Level
        let whl = m.waistHipLevel
        let halfHip = table["hip"]!["half"]!
        let backHip = table["hip"]!["B"]!
        let frontHip = table["hip"]!["F"]!
        let CBW = P(0, 0), CFW = P(halfHip, 0), CBH = P(0, -whl), CFH = P(halfHip, -whl)
        let sideHip = P(backHip, -whl)
        S.step("1", "Waist-Hip Level",
            "Draw a lower left-hand square using the measurements below. Complete the square and label: Waist, Hip, CB, and CF.",
            [
                line("a. Vertical: Waist-Hip Level", "\(f(whl))", whl),
                line("b. Horizontal: ½ Hip measurement", "(\(f(m.hip)) + 1) / 2", halfHip),
                line("d. Back Hip", "¼ (Hip + 1) + 2/8 — mark right from CB-Hip", backHip),
                line("e. Front Hip", "¼ (Hip + 1) − 2/8 — measure from back hip marking until CF-Hip", frontHip,
                     "check: \(f(halfHip)) − \(f(backHip)) = \(f(halfHip - backHip))"),
            ])

        // 2. New Center Back
        let NCB = P(0.5, 0)
        S.step("2", "New Center Back", "Mark in 4/8 from CB-Waist. Label as NCB. Connect to CB-Hip by curve.",
               [line("NCB from CB-Waist", "4/8", 0.5)])

        // 3. Back Side Seam + back dart
        let backWaist = table["waist"]!["B"]!
        let backDartOpening = 2 * (5.0 / 8)
        let bssDist = backWaist + backDartOpening
        let BSS = P(NCB.x + bssDist, 0)
        let backDartX = (NCB.x + BSS.x) / 2
        let backDartDepth = 5.75
        let backDartL = P(backDartX - 5.0 / 8, 0), backDartR = P(backDartX + 5.0 / 8, 0)
        let backDartInitialApex = P(backDartX, backDartDepth)
        S.step("3", "Back Side Seam",
            "Back Waist + Back Dart Opening. Mark BSS from NCB. Connect BSS to marking at hip by curve. Draft Back Dart — Location: halfway of NCB and BSS; Opening: 5/8 on both sides; Depth: 5 6/8. Connect to waist dart opening.",
            [
                line("Back Waist", "¼ (Waist + 1) − 2/8", backWaist),
                line("Back Dart Opening", "5/8 + 5/8", backDartOpening),
                line("BSS from NCB", "\(f(backWaist)) + \(f(backDartOpening))", bssDist),
                line("Back dart location from NCB", "\(f(bssDist)) / 2", bssDist / 2),
                line("Back dart opening (each side)", "5/8", 5.0 / 8),
                line("Back dart depth", "5 6/8", backDartDepth),
            ])

        // 4. Front Side Seam + front darts
        let frontWaist = table["waist"]!["F"]!
        let frontDartOpening = 2 * (2 * (3.0 / 8))
        let fssDist = frontWaist + frontDartOpening
        let FSS = P(CFW.x - fssDist, 0)
        let dart1Loc = m.bustDistance / 2
        let dart1X = CFW.x - dart1Loc
        let dart2X = (FSS.x + dart1X) / 2
        let frontDartDepth = 3.5
        S.step("4", "Front Side Seam",
            "Front Waist + Front Dart Opening. Mark FSS from CF-Waist. Connect FSS to Side Hip by curve. Label as FSS.",
            [
                line("Front Waist", "¼ (Waist + 1) + 2/8", frontWaist),
                line("Front Dart Opening", "2 darts × (3/8 + 3/8)", frontDartOpening),
                line("FSS from CF-Waist", "\(f(frontWaist)) + \(f(frontDartOpening))", fssDist),
            ])
        S.step("4a", "Draft 1st Front Dart",
            "Location: ½ of Bust Distance, mark left from CF-Waist. Opening: 3/8 on both sides. Depth: 3 4/8. Connect to waist dart opening.",
            [
                line("Location from CF-Waist", "\(f(m.bustDistance)) / 2", dart1Loc),
                line("Opening (each side)", "3/8", 3.0 / 8),
                line("Depth", "3 4/8", frontDartDepth),
            ])
        S.step("4b", "Draft 2nd Front Dart",
            "Location: Halfway of FSS and 1st front dart location. Opening: 3/8 on both sides. Depth: 3 4/8. Connect to waist dart opening.",
            [
                line("Location from CF-Waist", "(\(f(fssDist)) + \(f(dart1Loc))) / 2", CFW.x - dart2X),
                line("Opening (each side)", "3/8", 3.0 / 8),
                line("Depth", "3 4/8", frontDartDepth),
            ])

        // 5. Front Waist Length
        let FWL = P(CFW.x, m.frontWaistLength)
        S.step("5", "Front Waist Length", "Square up from CF-Waist. Label as FWL.",
               [line("FWL", "Front Waist Length", m.frontWaistLength)])

        // 6. FNW
        let fnwExact = (m.neckline / 2) / 3 + 3.0 / 8
        let fnw = r(fnwExact)
        let FNW = P(FWL.x - fnw, FWL.y)
        let frontNeckMark = P(FWL.x - 3.0 / 8, FWL.y)
        S.step("6", "Front Neckline Width (FNW)", "Square left from FWL. Label as FNW. Mark in 3/8 from FWL.",
            [
                line("FNW", "(\(f(m.neckline)) / 2 / 3) + 3/8 = \(jsToFixed(fnwExact, 4))", fnw),
                line("Mark in from FWL (toward FNW)", "3/8", 3.0 / 8),
            ])

        // 7. FNH
        let fnhExact = (m.neckline / 2) / 3
        let fnh = r(fnhExact)
        let FNH = P(FNW.x, FNW.y + fnh)
        S.step("7", "Front Neckline Height (FNH)", "Square up from FNW. Label as FNH. Shape neckline by connecting FNH to 3/8 marking by curve.",
               [line("FNH", "\(f(m.neckline)) / 2 / 3 = \(jsToFixed(fnhExact, 4))", fnh)])

        // 8. FSL
        let fslExact = (2.0 / 5) * fnh
        let fsl = r(fslExact)
        let fslY = FNW.y + fsl
        S.step("8", "Front Shoulder Level (FSL)", "Mark up from FNW along FNH and then square left. Label as FSL.",
               [line("FSL", "(2/5) × \(f(fnh)) = \(jsToFixed(fslExact, 4))", fsl)])

        // 9. Front shoulder
        let FSP = try landOnLevel(FNH, fslY, m.shoulderLength, -1,
            "Front shoulder: Shoulder Length (\(fmt(m.shoulderLength, 16))) is shorter than the drop from FNH to FSL (\(fmt(FNH.y - fslY, 16))). Check Shoulder Length and Neckline.")
        let frontShoulderGuide = add(FSP, mul(perpDown(sub(FSP, FNH)), 3.0 / 8))
        S.step("9", "Shoulder Length (Front)",
            "From FNH, square down until it lands on FSL. Square down 3/8 perpendicular to shoulder length to establish armhole shaping guide.",
            [
                line("Shoulder length", "Shoulder Length", m.shoulderLength),
                line("Perpendicular guide", "3/8", 3.0 / 8),
            ])

        // 10. Bust Point
        let dart1Top = atX(FNH, FSP, dart1X)
        let bustY = dart1Top.y - m.bustPoint
        let BustPt = P(dart1X, bustY)
        S.step("10", "Bust Point",
            "Extend 1st front dart location upwards until shoulder length. Along this line starting from shoulder length, mark down bust point measurement. Square left and right until CB and CF, respectively. Label as Bust.",
            [
                line("Bust point (from shoulder)", "Bust Point", m.bustPoint),
                line("Bust level above waist", "computed", bustY),
            ])

        // 11. BWL
        let BWL = P(0, m.backWaistLength)
        S.step("11", "Back Waist Length", "Square up from CB-Waist. Label as BWL.",
               [line("BWL", "Back Waist Length", m.backWaistLength)])

        // 12. BNW
        let bnw = fnw + 2.0 / 8
        let BNW = P(BWL.x + bnw, BWL.y)
        let backNeckMark = P(BWL.x + 3.0 / 8, BWL.y)
        S.step("12", "Back Neckline Width (BNW)", "Square right from BWL. Label as BNW. Mark in 3/8 from BWL.",
            [
                line("BNW", "\(f(fnw)) + 2/8", bnw),
                line("Mark in from BWL (toward BNW)", "3/8", 3.0 / 8),
            ])

        // 13. BNH
        let bnhExact = bnw / 2
        let bnh = r(bnhExact)
        let BNH = P(BNW.x, BNW.y + bnh)
        S.step("13", "Back Neckline Height (BNH)", "Square up from BNW. Label as BNH. Shape neckline by connecting BNH to 3/8 marking by curve.",
               [line("BNH", "\(f(bnw)) / 2 = \(jsToFixed(bnhExact, 4))", bnh)])

        // 14. Chest Level
        let chestY = (BWL.y + bustY) / 2
        let fcDist = r(m.frontChest / 2)
        let bcDist = r(m.backChest / 2)
        let FC = P(CFW.x - fcDist, chestY)
        let BC = P(bcDist, chestY)
        S.step("14", "Chest Level", "Mark halfway of BWL and Bust Level at CB. Square right until CF and label as Chest.",
            [
                line("Chest level above waist", "(\(f(BWL.y)) + \(jsToFixed(bustY, 3))) / 2", chestY),
                line("a. Front Chest (from CF-Chest, label FC)", "\(f(m.frontChest)) / 2", fcDist),
                line("b. Back Chest (from CB-Chest, label BC)", "\(f(m.backChest)) / 2", bcDist),
            ])

        // 15. BSL
        let bsl = bnw + 6.0 / 8
        let bslY = BC.y + bsl
        S.step("15", "Back Shoulder Level (BSL)", "Square up from BC and then square right at least 2\". Label as BSL.",
               [line("BSL", "\(f(bnw)) + 6/8", bsl)])

        // 16. Back shoulder
        let BSP = try landOnLevel(BNH, bslY, m.shoulderLength, 1,
            "Back shoulder: Shoulder Length (\(fmt(m.shoulderLength, 16))) is shorter than the drop from BNH to BSL (\(fmt(abs(BNH.y - bslY), 16))). "
            + "BSL depends on the chest level, so check Bust Point, Front and Back Waist Length, Neckline and Shoulder Length.")
        let backShoulderGuide = add(BSP, mul(perpDown(sub(BSP, BNH)), 3.0 / 8))
        let bslReach = BSP.x - BC.x
        S.step("16", "Shoulder Length (Back)",
            "From BNH, square down until it lands on BSL. Square down 3/8 perpendicular to shoulder length to establish armhole shaping guide.",
            [
                line("Shoulder length", "Shoulder Length", m.shoulderLength),
                line("Perpendicular guide", "3/8", 3.0 / 8),
                line("BSL line from BC (square right)", "shoulder lands at", bslReach,
                     bslReach < 0 ? "left of BC — extend BSL line to the left" : bslReach < 2 ? "within the 2\" line" : "beyond 2\" — extend BSL line"),
            ])

        // 17. Back bodice & darts finishing
        let CBChest = P(0, chestY)
        let backShoulderMid = mid(BNH, BSP)
        let backDartLoc = P(backDartX, 0)
        let backDartDir = unit(sub(backDartLoc, backShoulderMid))
        let crossChest = atY(backShoulderMid, backDartLoc, chestY)
        let backDartApex = add(crossChest, mul(backDartDir, 1))
        var dart1Apex = P(dart1X, bustY - 1)
        let dart2Apex = P(dart2X, bustY - 2)
        S.step("17", "Back Bodice and Waist Darts Finishing",
            "a. Connect CB-Chest to NCB-Waist by straight line. b. Back Dart: mark halfway of back shoulder length and connect to back dart location. Along this line, mark down 1\" from chest level and then connect to back dart opening at waist. c. 1st Front Dart: mark down 1\" below bust point along dart location. Connect to front dart opening. d. 2nd Front Dart: mark down 2\" below bust line along dart location. Connect to front dart opening.",
            [
                line("a. CB-Chest → NCB-Waist length", "straight line", dist(CBChest, NCB)),
                line("b. Back dart tip above waist", "1\" below chest level along line", backDartApex.y, "replaces the \(f(backDartDepth)) depth from step 3"),
                line("b. Back dart length", "tip → waist", dist(backDartApex, backDartLoc)),
                line("c. 1st front dart tip above waist", "Bust − 1", dart1Apex.y, "replaces the \(f(frontDartDepth)) depth from step 4a"),
                line("d. 2nd front dart tip above waist", "Bust − 2", dart2Apex.y, "replaces the \(f(frontDartDepth)) depth from step 4b"),
            ])

        // 18. Bust Level
        let frontBust = table["bust"]!["F"]!
        let backBust = table["bust"]!["B"]!
        let ncbAtBust = atY(CBChest, NCB, bustY)
        var backDartWidthAtBust = 0.0
        if backDartApex.y > bustY {
            let a = atY(backDartApex, backDartL, bustY), b = atY(backDartApex, backDartR, bustY)
            backDartWidthAtBust = b.x - a.x
        }
        let frontBustMark = P(CFW.x - frontBust, bustY)
        let backBustMark = P(ncbAtBust.x + backBust + backDartWidthAtBust, bustY)
        S.step("18", "Bust Level", "a. Front Bust: mark left from CF at Bust. b. Back Bust: mark right starting from new CB at Bust. Skip dart opening upon marking.",
            [
                line("a. Front Bust", "¼ (Bust + 1) + 2/8", frontBust),
                line("b. Back Bust", "¼ (Bust + 1) − 2/8", backBust),
                line("Back dart opening skipped at bust", "measured", backDartWidthAtBust),
            ])

        // 19. USL
        let uslExact = (m.frontWaistLength + m.backWaistLength) / 4
        let usl = r(uslExact)
        func uslFromSS(_ ss: Pt, _ through: Pt, _ sign: Double) -> (top: Pt, guide: Pt) {
            let dir = unit(sub(through, ss))
            let top = add(ss, mul(dir, usl))
            var n = P(-dir.y, dir.x)
            if jsSign(n.x) != sign { n = mul(n, -1) }
            return (top, add(top, mul(n, 3.0 / 8)))
        }

        // Variant: remove 2nd front dart
        var FSSfinal = FSS
        var dart1Open = 3.0 / 8
        var dart1Base: Pt? = nil
        if removeSecondDart {
            FSSfinal = P(FSS.x + 0.5, 0)
            dart1Open = 3.0 / 8 + 1.0 / 8
            let tipBelow = P(dart1X, bustY - 1)
            dart1Base = tipBelow
            dart1Apex = P(dart1X, tipBelow.y + 1)
        }
        let frontUSL0 = uslFromSS(FSS, frontBustMark, 1)
        let frontUSL = removeSecondDart ? uslFromSS(FSSfinal, frontBustMark, 1) : frontUSL0
        let backUSL = uslFromSS(BSS, backBustMark, -1)
        S.step("19", "Underarm Side Length (USL)",
            "a. Front USL — square up from FSS passing through Front Bust marking. Square right 3/8 perpendicular to USL. b. Back USL — square up from BSS passing through Back Bust marking. Square left 3/8 perpendicular to USL.",
            [line("USL", "(\(f(m.frontWaistLength)) + \(f(m.backWaistLength))) / 4 = \(jsToFixed(uslExact, 4))", usl)])

        let curves = opt.curves.cleaned()
        let backArm = armholeMark(BC, backUSL.guide, curves.armBack)
        let frontArm0 = armholeMark(FC, frontUSL0.guide, curves.armFront)
        let frontArm = removeSecondDart ? armholeMark(FC, frontUSL.guide, curves.armFront) : frontArm0
        S.step("20", "Armhole",
            "Connect 3/8 marking at shoulder, chest (FC and BC), and 3/8 marking at USL by curve. Standard curve check: from the underarm corner (chest vertical meets USL marking level) draw a 45° line and pass the curve through the mark on it.",
            [
                line("Back armhole 45° mark from corner", "set \(f(curves.armBack)) (standard 1 2/8)", backArm.used,
                     backArm.used < curves.armBack ? "limited by the armhole size" : nil),
                line("Front armhole 45° mark from corner", "set \(f(curves.armFront)) (standard 1)", frontArm0.used,
                     frontArm0.used < curves.armFront ? "limited by the armhole size" : nil),
            ])

        if removeSecondDart {
            S.step("R", "How to Remove the Second Front Dart",
                "1. Mark in 4/8 from FSS. Re-draft front USL and side hip. 2. Mark out 1/8 on both sides of 1st front dart opening and connect to 1\" below bust point. 3. Extend front dart depth by 1\". Connect new dart depth to new front dart opening.",
                [
                    line("1. New FSS from CF-Waist", "\(f(fssDist)) − 4/8", fssDist - 0.5, "Re-draft front USL and side hip from the new FSS"),
                    line("1. Re-drafted front USL", "\(f(usl)) from new FSS through Front Bust marking", usl),
                    line("1. Re-drafted front armhole 45° mark from corner", "set \(f(curves.armFront)) (standard 1)", frontArm.used,
                         frontArm.used < curves.armFront ? "limited by the armhole size" : nil),
                    line("2. 1st dart opening (each side)", "3/8 + 1/8", dart1Open),
                    line("3. 1st dart tip above waist", "(Bust − 1) + 1", dart1Apex.y),
                ])
        }

        // 21. Darts below the waistline
        let diff = m.hip - m.waist
        let dRow = dartChartRow(diff)
        let room = whl - 1
        func cap(_ v: Double) -> Double { min(v, room) }
        let fr1 = dRow.front.first, bk1 = dRow.back.first
        let fr2Leg: Double = removeSecondDart || fr1 == nil ? 0 : (dRow.front.count > 1 ? dRow.front[1] : fr1!).leg
        let backBelow = bk1 != nil ? cap(bk1!.leg) : 0, frontBelow = fr1 != nil ? cap(fr1!.leg) : 0
        let front2Below = fr2Leg != 0 ? cap(fr2Leg) : 0
        let backShift = 0.0, frontShift = 0.0
        var l21: [StepLine] = [line("Difference", "\(f(m.hip)) − \(f(m.waist))", diff, dRow.label)]
        if let bk1 { l21.append(line("Back dart length below waist (leg)", "chart leg \(f(bk1.leg))", backBelow, "opening \(f(backDartOpening)), same as above")) }
        if let fr1 {
            l21.append(line(fr2Leg != 0 ? "1st front dart length below waist (leg)" : "Front dart length below waist (leg)",
                            "chart leg \(f(fr1.leg))", frontBelow, "opening \(f(2 * dart1Open)), same as above"))
        }
        if fr2Leg != 0 {
            l21.append(line("2nd front dart length below waist (leg)", dRow.front.count > 1 ? "chart leg \(f(fr2Leg))" : "same as 1st",
                            front2Below, "opening \(f(2 * (3.0 / 8))), same as above"))
        }
        if !dRow.front.isEmpty && dRow.two != !removeSecondDart {
            l21.append(line("Chart suggests", dRow.two ? "Pattern 1 (2 darts)" : "Pattern 2 (1 dart)", nil,
                            "the chart has \(dRow.two ? "two" : "one") front dart\(dRow.two ? "s" : "") for this difference"))
        }
        if let w = dRow.warn { l21.append(line("Note", w, nil)) }
        S.step("21", "Darts Below the Waistline",
            "Waist Dart Intake Chart: Hip − Waist = Difference; use the chart row for the difference. Each dart continues below the waist with the same opening at the waistline as the dart above; its point is on the dart centre line at the chart leg length, so both legs are equal.",
            l21)

        // 22. Gap between front and back
        let sepWaist = FSSfinal.x + GAP - BSS.x, sepUSL = frontUSL.top.x + GAP - backUSL.top.x
        let sep = min(sepWaist, sepUSL)
        S.step("22", "Separate Front and Back",
            "The whole front piece is drawn \(f(GAP)) to the right of the back (from step 1 on), to keep front and back apart at the side seam (needed for a large bust and belly). Guide lines that cross the gap are \(f(GAP)) longer than the drafted block width.",
            [line("Gap between front and back", "\(f(GAP))", GAP,
                  sep <= -1.0 / 16 ? "front and back still overlap by \(f(-sep)) at the \(sepWaist <= sepUSL ? "waist" : "underarm"): trace them separately" : nil)])

        // C. Cutting
        let seam = SEAMS.contains(opt.seam) ? opt.seam : 0
        S.step("C", "Cutting Layout",
            "Trace each piece separately. Grainline parallel to CB and CF (lengthwise thread). Back: cut 2 (CB is a seam). Front: cut 1 on the fold at CF (no seam allowance on the fold). Add seam allowance on every other edge; darts are sewn inside the piece.",
            [
                line("Seam allowance", seam != 0 ? "added outside the cutting line" : "none (net pattern)", seam),
                line("Back", "cut 2, mirror image", nil),
                line("Front", "cut 1 on fold at CF", nil),
            ])

        // ---- assemble pattern geometry ----
        var pts: [String: Pt] = [
            "CBW": CBW, "CFW": CFW, "CBH": CBH, "CFH": CFH, "sideHip": sideHip, "NCB": NCB, "BSS": BSS, "FSS": FSSfinal, "FSSorig": FSS,
            "FWL": FWL, "FNW": FNW, "FNH": FNH, "frontNeckMark": frontNeckMark, "FSP": FSP, "frontShoulderGuide": frontShoulderGuide,
            "dart1Top": dart1Top, "BustPt": BustPt,
            "BWL": BWL, "BNW": BNW, "BNH": BNH, "backNeckMark": backNeckMark, "BSP": BSP, "backShoulderGuide": backShoulderGuide,
            "CBChest": CBChest, "CFChest": P(CFW.x, chestY), "FC": FC, "BC": BC,
            "CBBust": P(0, bustY), "CFBust": P(CFW.x, bustY), "frontBustMark": frontBustMark, "backBustMark": backBustMark, "ncbAtBust": ncbAtBust,
            "backShoulderMid": backShoulderMid, "backDartLoc": backDartLoc, "backDartApex": backDartApex, "backDartL": backDartL,
            "backDartR": backDartR, "backDartInitialApex": backDartInitialApex,
            "dart1Apex": dart1Apex, "dart2Apex": dart2Apex,
            "frontUSLTop": frontUSL.top, "frontUSLGuide": frontUSL.guide,
            "backUSLTop": backUSL.top, "backUSLGuide": backUSL.guide, "backArmMark": backArm.mark, "backArmCorner": backArm.corner,
            "fslLeft": P(FSP.x - 0.5, fslY), "fslRight": P(FNW.x, fslY),
            "bslLeft": P(BC.x, bslY), "bslRight": P(max(BC.x + 2, BSP.x + 0.5), bslY),
        ]
        if let dart1Base { pts["dart1Base"] = dart1Base }
        var darts: [String: Dart] = [
            "back": Dart(l: backDartL, r: backDartR, apex: backDartApex, x: backDartX,
                         lower: bk1 != nil ? lowerDart(backDartL, backDartR, backBelow) : nil),
            "front1": Dart(l: P(dart1X - dart1Open, 0), r: P(dart1X + dart1Open, 0), apex: dart1Apex, x: dart1X, base: dart1Base,
                           lower: fr1 != nil ? lowerDart(P(dart1X - dart1Open, 0), P(dart1X + dart1Open, 0), frontBelow) : nil),
        ]
        if !removeSecondDart {
            darts["front2"] = Dart(l: P(dart2X - 3.0 / 8, 0), r: P(dart2X + 3.0 / 8, 0), apex: dart2Apex, x: dart2X,
                                   lower: fr2Leg != 0 ? lowerDart(P(dart2X - 3.0 / 8, 0), P(dart2X + 3.0 / 8, 0), front2Below) : nil)
        }

        var stageDarts: [String: Dart] = [
            "backDart3": Dart(l: backDartL, r: backDartR, apex: backDartInitialApex),
            "front1_4a": Dart(l: P(dart1X - 3.0 / 8, 0), r: P(dart1X + 3.0 / 8, 0), apex: P(dart1X, frontDartDepth)),
            "front2_4b": Dart(l: P(dart2X - 3.0 / 8, 0), r: P(dart2X + 3.0 / 8, 0), apex: P(dart2X, frontDartDepth)),
            "front1_17": Dart(l: P(dart1X - 3.0 / 8, 0), r: P(dart1X + 3.0 / 8, 0), apex: P(dart1X, bustY - 1)),
            "front2_17": Dart(l: P(dart2X - 3.0 / 8, 0), r: P(dart2X + 3.0 / 8, 0), apex: dart2Apex),
        ]
        if removeSecondDart {
            stageDarts["front1_R"] = Dart(l: P(dart1X - dart1Open, 0), r: P(dart1X + dart1Open, 0), apex: dart1Apex, base: dart1Base)
        }

        // Shift every front point right by the gap.
        pts["sideHipF"] = sideHip
        pts["BSSlow"] = P(BSS.x - backShift, 0)
        pts["FSSlow"] = P(FSSfinal.x + frontShift, 0)
        func sh(_ q: Pt) -> Pt { P(q.x + GAP, q.y) }
        for k in FRONT_PTS { if let q = pts[k] { pts[k] = sh(q) } }
        for k in ["front1", "front2"] {
            guard var d = darts[k] else { continue }
            d.l = sh(d.l); d.r = sh(d.r); d.apex = sh(d.apex); d.base = d.base.map(sh)
            if var lo = d.lower { lo.l = sh(lo.l); lo.r = sh(lo.r); lo.tip = sh(lo.tip); d.lower = lo }
            d.x = d.x.map { $0 + GAP }
            darts[k] = d
        }
        for k in ["front1_4a", "front2_4b", "front1_17", "front2_17", "front1_R"] {
            guard var d = stageDarts[k] else { continue }
            d.l = sh(d.l); d.r = sh(d.r); d.apex = sh(d.apex); d.base = d.base.map(sh)
            stageDarts[k] = d
        }
        func shU(_ u: (top: Pt, guide: Pt), _ a: ArmMark) -> USL {
            USL(top: sh(u.top), guide: sh(u.guide), arm: ArmMark(corner: sh(a.corner), mark: sh(a.mark), used: a.used))
        }

        let summary: [String: Double] = [
            "halfHip": halfHip, "backHip": backHip, "frontHip": frontHip, "backWaist": backWaist, "frontWaist": frontWaist,
            "bssDist": bssDist, "fssDist": removeSecondDart ? fssDist - 0.5 : fssDist,
            "fnw": fnw, "fnh": fnh, "fsl": fsl, "bnw": bnw, "bnh": bnh, "bsl": bsl, "fcDist": fcDist, "bcDist": bcDist,
            "frontBust": frontBust, "backBust": backBust, "usl": usl, "bustY": bustY, "chestY": chestY,
            "gap": GAP, "backBelow": backBelow, "frontBelow": frontBelow, "diff": diff, "backShift": backShift, "frontShift": frontShift,
        ]

        return Block(
            garment: .bodice, steps: S.steps, pts: pts, darts: darts,
            stageDarts: stageDarts, stagePts: ["FSS0": sh(FSS)],
            stageUSL: ["frontUSL0": shU(frontUSL0, frontArm0), "frontUSL": shU(frontUSL, frontArm)],
            table: table, summary: summary, dartRowLabel: dRow.label, band: nil,
            den: den, pattern: pattern, removeSecondDart: removeSecondDart, curves: curves, seam: seam, gap: GAP,
            width: halfHip + GAP, top: max(FNH.y, BNH.y), bottom: -whl)
    }
}
