// Basic Skirt Block (steps 1-12) and Waist Band, ported line by line from js/skirt.js `computeSkirt`.
// Same coordinates as the bodice: inches, x right (CB at 0), y up (Waist at 0, Hem at -Skirt Length).
import Foundation

/// Waist rise at the side seams and drop at NCB (steps 5, 9, 10, 12).
private let RISE = 2.0 / 8

public enum Skirt {
    /// The skirt block (js `computeSkirt(m, opt)`).
    public static func computeSkirt(_ m: Measurements, _ opt: DraftOptions = DraftOptions()) throws -> Block {
        let den = opt.den == 16 ? 16 : 8
        var S = StepSink(den: den)
        func f(_ v: Double) -> String { fmt(v, den) }
        func line(_ a: String, _ b: String, _ v: Double?, _ e: String? = nil) -> StepLine { S.line(a, b, v, e) }
        let pattern = opt.pattern == 2 ? 2 : 1
        let removeSecondDart = pattern == 2

        for (k, label) in SKIRT_FIELDS {
            let v = m[k]
            if !(v.isFinite && v > 0) { throw DraftError("\(label) must be a positive number.") }
        }
        let SL = m.skirtLength, whl = m.waistHipLevel
        if whl >= SL { throw DraftError("Waist-Hip Level (\(fmt(whl, 16))) must be shorter than Skirt Length (\(fmt(SL, 16))).") }

        let table: [String: [String: Double]] = [
            "waist": ["exact": m.waist, "half": m.waist / 2, "quarter": m.waist / 4],
            "hip": ["exact": m.hip, "plus1": m.hip + 1, "half": (m.hip + 1) / 2, "quarter": (m.hip + 1) / 4],
            "bustDistance": ["exact": m.bustDistance, "half": m.bustDistance / 2],
            "skirtLength": ["exact": SL],
        ]
        let halfHip = table["hip"]!["half"]!, qHip = table["hip"]!["quarter"]!, qWaist = table["waist"]!["quarter"]!

        // 1. Square
        let CBW = P(0, 0), CFW = P(halfHip, 0), CBHem = P(0, -SL), CFHem = P(halfHip, -SL)
        S.step("1", "Square",
            "Draw a lower left-hand square: vertical Skirt Length, horizontal ½ (Hip + 1). Label Waist (top), Hem (bottom), CB (left) and CF (right, fold).",
            [
                line("Vertical: Skirt Length", "Skirt Length", SL),
                line("Horizontal: ½ Hip", "(\(f(m.hip)) + 1) / 2", halfHip),
            ])

        // 2. Hip line
        let CBH = P(0, -whl), CFH = P(halfHip, -whl)
        S.step("2", "Hip Line", "Mark down the Waist-Hip Level from CB-Waist and square across to CF. Label Hip.",
               [line("Waist-Hip Level", "Waist-Hip Level", whl)])

        // 3. Side seam
        let sideHip = P(qHip, -whl), sideHem = P(qHip, -SL)
        S.step("3", "Side Seam", "Mark ¼ (Hip + 1) right from CB-Hip. Square down to the hem. Label Side Seam.",
               [line("Side seam from CB-Hip", "(\(f(m.hip)) + 1) / 4", qHip)])

        // 4. NCB
        let NCB = P(0.5, 0)
        S.step("4", "New Center Back", "Mark in 4/8 from CB-Waist. Label NCB.", [line("NCB from CB-Waist", "4/8", 0.5)])

        // 5. BSS
        let backDartOpening = 1.25
        let bssDist = qWaist + backDartOpening
        let BSS = P(NCB.x + bssDist, 0), BSSr = P(BSS.x, RISE)
        S.step("5", "Back Side Seam (BSS)",
            "¼ Waist + 1 2/8 (back dart opening), mark from NCB. Label BSS. Connect BSS to the side seam at hip by curve, rising 2/8 above the waist.",
            [
                line("¼ Waist", "\(f(m.waist)) / 4", qWaist),
                line("BSS from NCB", "\(f(qWaist)) + 1 2/8", bssDist),
                line("Rise above waist", "2/8", RISE),
            ])

        // 6. Back dart
        let backDartX = (NCB.x + BSS.x) / 2, backDartDepth = 5.75
        S.step("6", "Back Dart", "Location: halfway of NCB and BSS. Opening: 1 2/8 (5/8 on both sides). Depth: 5 6/8.",
            [
                line("Location from NCB", "\(f(bssDist)) / 2", bssDist / 2),
                line("Opening", "5/8 + 5/8", backDartOpening),
                line("Depth", "5 6/8", backDartDepth),
            ])

        // 7. FSS
        let frontDartOpen = 0.75
        let nFront = removeSecondDart ? 1.0 : 2.0
        let fssDist = qWaist + nFront * frontDartOpen
        let FSS = P(CFW.x - fssDist, 0), FSSr = P(FSS.x, RISE)
        S.step("7", "Front Side Seam (FSS)",
            removeSecondDart
                ? "¼ Waist + one front dart opening (6/8), mark from CF-Waist. Label FSS. (Pattern 2: one front dart.)"
                : "¼ Waist + two front dart openings (6/8 + 6/8), mark from CF-Waist. Label FSS.",
            [
                line("¼ Waist", "\(f(m.waist)) / 4", qWaist),
                line("Front dart openings", removeSecondDart ? "6/8" : "6/8 + 6/8", nFront * frontDartOpen),
                line("FSS from CF-Waist", "\(f(qWaist)) + \(f(nFront * frontDartOpen))", fssDist),
            ])

        // 8. Front darts
        let frontDartDepth = 3.5
        let dart1Loc = m.bustDistance / 2
        let dart1X = CFW.x - dart1Loc
        let dart2X: Double? = removeSecondDart ? nil : (FSS.x + dart1X) / 2
        if !(dart1X - frontDartOpen / 2 > FSS.x) {
            throw DraftError("Front dart: ½ Bust Distance (\(fmt(dart1Loc, 16))) reaches the front side seam. Check Bust Distance and Waist.")
        }
        var l8 = [line("1st front dart from CF-Waist", "\(f(m.bustDistance)) / 2", dart1Loc)]
        if let dart2X { l8.append(line("2nd front dart from CF-Waist", "(\(f(fssDist)) + \(f(dart1Loc))) / 2", CFW.x - dart2X)) }
        l8.append(line("Opening (each dart)", "3/8 + 3/8", frontDartOpen))
        l8.append(line("Depth", "3 4/8", frontDartDepth))
        S.step("8", "Front Darts",
            removeSecondDart
                ? "1st front dart: ½ Bust Distance from CF-Waist. Opening 6/8 (3/8 on both sides). Depth 3 4/8."
                : "1st front dart: ½ Bust Distance from CF-Waist. 2nd front dart: halfway of FSS and 1st dart. Each: opening 6/8 (3/8 on both sides), depth 3 4/8.",
            l8)

        // 9. Front side seam
        let sideHipF = P(qHip + RISE, -whl), sideHemF = P(qHip + RISE, -SL)
        S.step("9", "Front Side Seam",
            "Move the side seam at hip 2/8 toward CF. Square down to the hem. Connect to FSS by curve, rising 2/8 above the waist.",
            [
                line("Side seam at hip moves toward CF", "2/8", RISE),
                line("FSS rise above waist", "2/8", RISE),
            ])

        // 10. Back CB
        let CBHn = P(-RISE, -whl), CBHemN = P(-RISE, -SL), NCBl = P(NCB.x, -RISE)
        S.step("10", "Back Center Back",
            "Mark out 2/8 from CB-Hip. Square down to the hem. Lower NCB 2/8 and connect it to the new CB at hip by curve.",
            [
                line("CB-Hip out", "2/8", RISE),
                line("NCB lowered", "2/8", RISE),
            ])

        func onLine(_ a: Pt, _ b: Pt, _ x: Double) -> Pt { P(x, a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x)) }
        func mkDart(_ a: Pt, _ b: Pt, _ x: Double, _ open: Double, _ depth: Double) -> Dart {
            Dart(l: onLine(a, b, x - open / 2), r: onLine(a, b, x + open / 2), apex: P(x, -depth), x: x)
        }
        let d1l0 = P(dart1X - frontDartOpen / 2, 0)
        let front1 = Dart(l: d1l0, r: P(dart1X + frontDartOpen / 2, 0), apex: P(dart1X, -frontDartDepth), x: dart1X)
        let front2 = dart2X.map { mkDart(FSSr, d1l0, $0, frontDartOpen, frontDartDepth) }
        let back = mkDart(NCBl, BSSr, backDartX, backDartOpening, backDartDepth)

        S.step("11", "Front Waist Curve", "Shape the front waist by curve from the 2/8 rise at FSS to the 1st front dart; straight from the 1st dart to CF.",
               [line("Rise at FSS", "2/8", RISE)])
        S.step("12", "Back Waist Curve", "Shape the back waist by curve from the 2/8 rise at BSS, through the back dart, to the lowered NCB.",
               [line("Rise at BSS", "2/8", RISE), line("NCB lowered", "2/8", RISE)])

        // Waist band
        let bandLen = 0.5 + 0.75 + m.waist + 0.5
        let bandW = 1.25 * 2 + 0.25 + 0.25
        S.step("WB1", "Waist Band Length", "Length: 4/8 + 6/8 (overlap) + Waist + 4/8.",
               [line("Waist band length", "4/8 + 6/8 + \(f(m.waist)) + 4/8", bandLen)])
        S.step("WB2", "Waist Band Width", "Width: 1 2/8 × 2 (folded) + 2/8 + 2/8.",
               [line("Waist band width", "1 2/8 × 2 + 2/8 + 2/8", bandW)])
        S.step("WB3", "Waist Band Lines and Notches",
            "Draw lines 2/8 in from the top and bottom. Fold line at the middle. Notch at 4/8, after the 6/8 overlap, after the waist, leaving the last 4/8.",
            [
                line("Lines in from top and bottom", "2/8", 0.25),
                line("1st notch", "4/8", 0.5),
                line("2nd notch (overlap)", "4/8 + 6/8", 1.25),
                line("3rd notch (waist)", "1 2/8 + \(f(m.waist))", 1.25 + m.waist),
            ])

        let seam = SEAMS.contains(opt.seam) ? opt.seam : 0
        S.step("C", "Cutting Layout",
            "Trace each piece separately. Grainline parallel to CB and CF; waist band lengthwise. Back: cut 2. Front: cut 1 on the fold at CF (no seam allowance on the fold). Waist band: cut 1 (its 2/8 lines are already in the width).",
            [
                line("Seam allowance", seam != 0 ? "added outside the cutting line" : "none (net pattern)", seam),
                line("Back", "cut 2, mirror image", nil),
                line("Front", "cut 1 on fold at CF", nil),
                line("Waist band", "cut 1", nil),
            ])

        // ---- geometry: front shifted right by the gap ----
        func sh(_ q: Pt) -> Pt { P(q.x + GAP, q.y) }
        let bandTop = -SL - 2.5
        let pts: [String: Pt] = [
            "CBW": CBW, "CFW": sh(CFW), "CBHem": CBHem, "CFHem": sh(CFHem), "CBH": CBH, "CFH": sh(CFH),
            "sideHip": sideHip, "sideHem": sideHem, "sideHipF0": sh(sideHip), "sideHemF0": sh(sideHem),
            "sideHipF": sh(sideHipF), "sideHemF": sh(sideHemF),
            "NCB": NCB, "NCBl": NCBl, "BSS": BSS, "BSSr": BSSr, "FSS": sh(FSS), "FSSr": sh(FSSr), "CBHn": CBHn, "CBHemN": CBHemN,
            "bandTL": P(0, bandTop), "bandTR": P(bandLen, bandTop), "bandBL": P(0, bandTop - bandW), "bandBR": P(bandLen, bandTop - bandW),
        ]
        func shD(_ d: Dart) -> Dart { Dart(l: sh(d.l), r: sh(d.r), apex: sh(d.apex), x: d.x.map { $0 + GAP }) }
        var darts: [String: Dart] = [
            "back": back,
            "back0": Dart(l: P(backDartX - backDartOpening / 2, 0), r: P(backDartX + backDartOpening / 2, 0), apex: P(backDartX, -backDartDepth), x: backDartX),
            "front1": shD(front1),
            "front1_0": shD(front1),
        ]
        if let front2 { darts["front2"] = shD(front2) }
        if let dart2X {
            darts["front2_0"] = shD(Dart(l: P(dart2X - frontDartOpen / 2, 0), r: P(dart2X + frontDartOpen / 2, 0), apex: P(dart2X, -frontDartDepth), x: dart2X))
        }
        let band = Band(len: bandLen, w: bandW, top: bandTop, notches: [0.5, 1.25, 1.25 + m.waist])
        let summary: [String: Double] = ["halfHip": halfHip, "qHip": qHip, "qWaist": qWaist, "bssDist": bssDist, "fssDist": fssDist,
                                         "dart1Loc": dart1Loc, "bandLen": bandLen, "bandW": bandW, "gap": GAP]
        return Block(
            garment: .skirt, steps: S.steps, pts: pts, darts: darts, table: table, summary: summary, dartRowLabel: nil, band: band,
            den: den, pattern: pattern, removeSecondDart: removeSecondDart, curves: opt.curves.cleaned(), seam: seam, gap: GAP,
            width: max(halfHip + GAP, bandLen), top: RISE, bottom: bandTop - bandW)
    }
}
