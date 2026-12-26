// Children's wear from the class notes (js/styles/kids.js, story 10.8), drafted in centimetres and drawn in inches:
// the skirt block for toddlers, children and junior girls with its grading and variations, the junior girls' bodice
// block with the enlargement table, the pants block (Size 2) and the sleeve block (all sizes).
import Foundation

enum Kids {
    static func IN(_ cm: Double) -> Double { cm / 2.54 }
    /// cm as the notes write them: to 2 decimals, no trailing zeros (as JavaScript prints a number).
    static func cmF(_ v: Double) -> String {
        let r = jsRound(v * 100) / 100
        return (r == r.rounded() && abs(r) < 1e15 ? String(Int(r)) : "\(r)") + " cm"
    }
    static func curve(_ pts: Pt...) -> [Pt] { smooth(pts, 6) }
    static func curveA(_ pts: [Pt]) -> [Pt] { smooth(pts, 6) }
    static func inches(_ pc: StylePiece) -> StylePiece {
        var o = pc
        func f(_ q: Pt) -> Pt { P(IN(q.x), IN(q.y)) }
        o.pts = pc.pts.map(f); o.darts = pc.darts.map { StyleDart(l: f($0.l), apex: f($0.apex), r: f($0.r)) }
        o.lines = pc.lines.map { $0.map(f) }; o.notches = pc.notches.map(f)
        return o
    }
    static let ALLOWANCES: [String: Double] = ["waist": IN(1), "side": IN(1.5), "hem": IN(1.5), "cb": IN(1.5), "panel": IN(1.5), "neck": IN(1), "shoulder": IN(1.5),
                                               "armhole": IN(1), "inseam": IN(1.5), "outseam": IN(1.5), "crotch": IN(1), "dart": 0]
    struct Size { let size: Double, waist: Double, hip: Double, waistHip: Double, length: Double, ease: Double, hipEase: Double, rise: Double, dart: Double }
    static let SIZES: [String: Size] = [
        "toddler": Size(size: 2, waist: 48, hip: 58, waistHip: 9, length: 29, ease: 1, hipEase: 1, rise: 1, dart: 0),
        "children": Size(size: 5, waist: 53, hip: 64, waistHip: 12, length: 37, ease: 1, hipEase: 1, rise: 1, dart: 0),
        "junior": Size(size: 10, waist: 58, hip: 76, waistHip: 17, length: 47, ease: 1.5, hipEase: 2.5, rise: 1.5, dart: 1),
    ]
    static func skirtFields(_ g: String) -> [StyleField] {
        let s = SIZES[g]!
        return [StyleField(key: "kWaist", label: "Waist (cm)", value: s.waist), StyleField(key: "kHip", label: "Hip (cm)", value: s.hip),
                StyleField(key: "kWaistHip", label: "Waist–hip level (cm)", value: s.waistHip), StyleField(key: "kLength", label: "Skirt length (cm)", value: s.length)]
    }
    static func kv(_ m: Measurements, _ k: String, _ d: Double) -> Double { m.value(k) ?? d }

    static func skirt(_ group: String, _ m: Measurements) throws -> StyleMake {
        let g = SIZES[group]!, W = kv(m, "kWaist", g.waist), H = kv(m, "kHip", g.hip), whl = kv(m, "kWaistHip", g.waistHip), L = kv(m, "kLength", g.length)
        guard L > whl + 3 else { throw DraftError("The skirt length must reach well below the hip level.") }
        let waistW = W / 4 + g.ease + g.dart, hipW = H / 4 + g.hipEase, hemW = hipW + 2
        let sideTop = P(waistW, g.rise), hip = P(hipW, -whl), midW = P(waistW / 2, 0)
        let bulge = P((sideTop.x + hip.x) / 2 + 0.5, (sideTop.y + hip.y) / 2)
        let dir = P(hemW - hip.x, -(L - whl)), k = (L - dist(sideTop, hip)) / len(dir)
        let sideHem = P(hip.x + dir.x * k, hip.y + dir.y * k), hemMid = P(hemW / 2, -L)
        var pc = Pants.pieceOf("Skirt front (\(group))", [
            ("fold", [P(0, -L), P(0, 0)]), ("waist", [P(0, 0)] + curve(midW, P((midW.x + sideTop.x) / 2, 0.25 * g.rise), sideTop)),
            ("side", curve(sideTop, bulge, hip) + [sideHem]), ("hem", curve(sideHem, P((sideHem.x + hemMid.x) / 2, (sideHem.y + hemMid.y) / 2 - 0.3), hemMid) + [P(0, -L)]),
        ], "Cut 1 on fold", "front")
        if g.dart != 0 { let dx = waistW / 2; pc.darts = [StyleDart(l: P(dx - 0.5, 0.02), apex: P(dx, -9), r: P(dx + 0.5, 0.02))] }
        let steps = [
            step("K1", "Square", "Upper right-hand square: down the skirt length \(cmF(L)) (CF/CB); across ¼ waist + \(cmF(g.ease)) ease\(g.dart != 0 ? " + \(cmF(g.dart)) dart" : "") = \(cmF(waistW)) (waist)."),
            step("K2", "Hip", "Waist–hip level \(cmF(whl)) down CF/CB; ¼ hip + \(cmF(g.hipEase)) ease = \(cmF(hipW)) squared left."),
            step("K3", "Waist and side seam", "Square up \(cmF(g.rise)) at the side waist; halfway of the waist curved to it; the side waist to the hip, its halfway squared out 0.5 cm, by curve.\(g.dart != 0 ? " Waist dart: halfway of the waist, 0.5 cm each side, 9 cm deep." : "")"),
            step("K4", "Hem", "Hem: hip + 2 = \(cmF(hemW)), squared left from the hem, joined to the hip at the side seam; its halfway marked. The skirt length from the raised side waist down to the hem, curved to the halfway mark."),
        ]
        var back = pc
        back.name = "Skirt back (\(group))"; back.color = "back" // the front's twin, each cut on the fold
        return StyleMake(pieces: [inches(back), inches(pc)], steps: steps, allowances: ALLOWANCES)
    }
    static let GRADING: [String: (hem: Double, waistUp: Double, waist: Double, hip: Double, hemIn: Double)] = [
        "toddler": (2, 1, 0.4, 0.5, 0.4), "children": (1, 1, 0.3, 0.5, 0.3), "junior": (1, 1, 0.3, 0.5, 0.3),
    ]
    static func graded(_ group: String, _ m: Measurements) throws -> StyleMake {
        let gr = GRADING[group]!, g = SIZES[group]!
        var mm = m
        mm.extra = (m.extra ?? [:]).merging(["kWaist": kv(m, "kWaist", g.waist) + 4 * gr.waist, "kHip": kv(m, "kHip", g.hip) + 4 * gr.hip,
                                             "kLength": kv(m, "kLength", g.length) + gr.hem + gr.waistUp, "kWaistHip": kv(m, "kWaistHip", g.waistHip) + gr.waistUp]) { $1 }
        var r = try skirt(group, mm)
        r.steps.append(step("K5", "Graded one size up", "Reference lines: CF/CB and the hip line. Hem down \(cmF(gr.hem)); waist raised \(cmF(gr.waistUp)); waist \(cmF(gr.waist)) and hip \(cmF(gr.hip)) wider per quarter; hem \(cmF(gr.hemIn))."))
        r.pieces[0].name = "Skirt back (\(group), graded up)"; r.pieces[1].name = "Skirt front (\(group), graded up)"
        return r
    }
    static func gathered(_ group: String, _ m: Measurements) throws -> StyleMake {
        let r = try skirt(group, m), b = r.pieces[1], L = IN(kv(m, "kLength", SIZES[group]!.length)), spread = IN(25)
        let w = b.pts.map(\.x).max()!, W = w + 2 * spread
        let pc = Pants.pieceOf("Gathered skirt front", [("fold", [P(0, -L), P(0, 0)]), ("waist", [P(0, 0), P(W, 0)]), ("side", [P(W, 0), P(W + 0.5, -L)]), ("hem", [P(W + 0.5, -L), P(0, -L)])], "Cut 1 on fold", "front")
        var back = pc
        back.name = "Gathered skirt back"; back.color = "back"
        return StyleMake(pieces: [back, pc], steps: r.steps + [step("K6", "Gathered skirt", "Divide the block in 3; slash and spread 25 cm between the parts; gather the waist to exactly half the waist measurement.")], allowances: ALLOWANCES)
    }
    static func prairie(_ group: String, _ m: Measurements) -> StyleMake {
        let g = SIZES[group]!, W = kv(m, "kWaist", g.waist), floor = kv(m, "kFloor", 60), tier = floor / 3
        let widths = [W / 2 * 1.5, W / 2 * 2.25, W / 2 * 3.375]
        let pieces = widths.enumerated().map { i, w in
            Pants.pieceOf("Tier \(i + 1)", [("waist", [P(0, 0), P(IN(w), 0)]), ("side", [P(IN(w), 0), P(IN(w), -IN(tier))]), ("hem", [P(IN(w), -IN(tier)), P(0, -IN(tier))]), ("side", [P(0, -IN(tier)), P(0, 0)])], "Cut 2", i % 2 == 1 ? "back" : "front")
        }
        return StyleMake(pieces: pieces, steps: [step("K7", "Prairie skirt", "Floor length \(cmF(floor)) in 3 tiers of \(cmF(tier)); each tier slashed and spread, its upper seam gathered to the width of the tier above (\(widths.map(cmF).joined(separator: ", "))).")], allowances: ALLOWANCES)
    }
    static func circleRadius(_ kind: String, _ W: Double) -> Double { kind == "quarter" ? (W * 2) / 3.14 : kind == "half" ? W / 3.14 : W / 2 / 3.14 }
    static func circle(_ group: String, _ m: Measurements, _ kind: String, _ name: String = "Circle skirt") -> StyleMake {
        let g = SIZES[group]!, W = kv(m, "kWaist", g.waist), L = kv(m, "kLength", g.length), r = circleRadius(kind, W), R = r + L, sweep = Double.pi / 2
        let inner = arc(P(0, 0), IN(r), -sweep, 0), outer = arc(P(0, 0), IN(R), 0, -sweep)
        let seam = kind == "quarter" ? "cb" : "side" // a ¼ circle goes round the whole waist: its straight edges meet at CB
        let pc = Pants.pieceOf(name, [("waist", inner), (seam, [P(IN(r), 0), P(IN(R), 0)]), ("hem", outer), (seam, [P(0, -IN(R)), P(0, -IN(r))])], kind == "quarter" ? "Cut 1" : kind == "half" ? "Cut 2" : "Cut 4", "front")
        let how = kind == "quarter" ? "waist × 2 ÷ 3.14" : kind == "half" ? "waist ÷ 3.14" : "½ waist ÷ 3.14"
        return StyleMake(pieces: [pc], steps: [step("K8", name, "Waist radius \(how) = \(cmF(r)); the skirt length \(cmF(L)) beyond it.")], allowances: ALLOWANCES)
    }
    static func bubble(_ group: String, _ m: Measurements) -> StyleMake {
        let s = circle(group, m, "half", "Bubble skirt (self)"), l = circle(group, m, "quarter", "Bubble skirt (lining)")
        let inner = l.pieces.map { pc -> StylePiece in var o = pc; o.cut = "Cut 1 lining"; return o } // the lining: a second layer at the waist
        return StyleMake(pieces: s.pieces + inner, steps: [step("K9", "Bubble skirt with gathers", "Self fabric: 2 cuts of a ½ circle skirt; lining: 1 cut of a ¼ circle skirt, the same length. Gather the self waist to the exact waist; gather the self hem to the lining hem's length.")], allowances: ALLOWANCES)
    }

    static func sideSeam(_ usl: Pt, _ bust: Pt, _ waist: Pt, _ hip: Pt) -> [Pt] { bust.y < usl.y - 0.5 ? [usl] + curve(bust, waist, hip) : curve(usl, waist, hip) }
    static let JUNIOR: [(String, Double)] = [("bust", 70), ("waist", 58), ("hip", 76), ("waistHip", 17), ("fwl", 30), ("bwl", 34), ("bustDistance", 16), ("shoulder", 10.9), ("neckline", 31.7), ("frontChest", 27), ("backChest", 28)]
    static func cap(_ k: String) -> String { k.prefix(1).uppercased() + k.dropFirst() }
    struct Row { let neckLower: Double, neckOut: Double, backLower: Double, shoulder: Double, chest: Double, underarm: Double, bust: Double, waist: Double }
    static let ENLARGEMENT: [String: [String: Row]] = [
        "infant": ["close": Row(neckLower: 0.75, neckOut: 0.25, backLower: 0.10, shoulder: 0.30, chest: 0.60, underarm: 1, bust: 1, waist: 0.75), "loose": Row(neckLower: 1, neckOut: 0.25, backLower: 0.10, shoulder: 0.80, chest: 1.5, underarm: 2, bust: 2, waist: 2), "jacket": Row(neckLower: 0.5, neckOut: 0.75, backLower: 0.50, shoulder: 2.5, chest: 3, underarm: 5, bust: 4.5, waist: 4.25)],
        "toddler": ["close": Row(neckLower: 0.75, neckOut: 0.25, backLower: 0.10, shoulder: 0.25, chest: 0.75, underarm: 1.5, bust: 1.5, waist: 1), "loose": Row(neckLower: 0.75, neckOut: 0.25, backLower: 0.10, shoulder: 0.75, chest: 1.25, underarm: 2.5, bust: 2.5, waist: 2.5), "jacket": Row(neckLower: 0.5, neckOut: 0.75, backLower: 0.50, shoulder: 1.75, chest: 2.5, underarm: 5, bust: 4.5, waist: 4.25)],
        "children": ["close": Row(neckLower: 0.75, neckOut: 0.25, backLower: 0.10, shoulder: 0.75, chest: 0.75, underarm: 1.5, bust: 1.75, waist: 1.5), "loose": Row(neckLower: 0.75, neckOut: 0.25, backLower: 0.10, shoulder: 0.75, chest: 1.25, underarm: 3.25, bust: 2.75, waist: 2.5), "jacket": Row(neckLower: 0.5, neckOut: 0.75, backLower: 0.50, shoulder: 2, chest: 2.5, underarm: 4.5, bust: 4.75, waist: 4.75)],
        "junior": ["close": Row(neckLower: 0.75, neckOut: 0.25, backLower: 0.20, shoulder: 0.50, chest: 1, underarm: 2, bust: 2, waist: 1), "loose": Row(neckLower: 0.75, neckOut: 0.25, backLower: 0.20, shoulder: 0.80, chest: 1.5, underarm: 3.75, bust: 3, waist: 1.5), "jacket": Row(neckLower: 1, neckOut: 1, backLower: 0.50, shoulder: 1, chest: 3, underarm: 5.5, bust: 5.75, waist: 5.75)],
    ]
    static func juniorBodice(_ m: Measurements, _ fit: String? = nil) -> StyleMake {
        var v: [String: Double] = [:]
        for (k, d) in JUNIOR { v[k] = kv(m, "j\(cap(k))", d) }
        let e = fit.flatMap { ENLARGEMENT["junior"]![$0] }
        func add(_ k: KeyPath<Row, Double>) -> Double { e?[keyPath: k] ?? 0 }
        let fnw = v["neckline"]! / 2 / 3 + 1, fnh = v["neckline"]! / 2 / 3, bnw = fnw, bnh = bnw / 3
        let usl = (v["fwl"]! + v["bwl"]!) / 4 - add(\.underarm), bustY = v["fwl"]! / 2, chestY = (v["fwl"]! + bustY) / 2
        let fBust = v["bust"]! / 4 + 1 + add(\.bust), bBust = v["bust"]! / 4 - 1 + add(\.bust), fWaist = v["waist"]! / 4 + 2.5 + add(\.waist), bWaist = fWaist
        let fHip = v["hip"]! / 4 - 1 + add(\.waist), bHip = v["hip"]! / 4 + 1 + add(\.waist), wh = v["waistHip"]!
        let fTop = v["fwl"]!, fNeck = P(fnw + add(\.neckOut), fTop), cfNeck = P(0, fTop - fnh - add(\.neckLower))
        let fsl = fTop - fnh / 4, sh = v["shoulder"]! + add(\.shoulder), fTip = P(fNeck.x + (max(0, sh * sh - (fTop - fsl) * (fTop - fsl))).squareRoot(), fsl)
        let fChest = P(v["frontChest"]! / 2 + add(\.chest), chestY), fUSL = P(fBust, usl), fWaistP = P(fWaist, 0), fHipP = P(fHip, -wh)
        var front = Pants.pieceOf("Junior bodice front", [
            ("fold", [P(0, -wh), cfNeck]), ("neck", curve(cfNeck, P(fNeck.x * 0.6, cfNeck.y + fnh * 0.45), fNeck)),
            ("shoulder", [fNeck, fTip]), ("armhole", curve(fTip, fChest, P((fChest.x + fUSL.x) / 2 + 0.3, usl + 1.2), fUSL)),
            ("side", sideSeam(fUSL, P(fBust, bustY), fWaistP, fHipP)), ("hem", [fHipP, P(0, -wh)]),
        ], "Cut 1 on fold", "front")
        let bd = v["bustDistance"]!
        front.darts = [StyleDart(l: P(bd / 2 - 1.25, 0), apex: P(bd / 2, bustY - 2), r: P(bd / 2 + 1.25, 0))]
        let bTop = v["bwl"]!, bNeck = P(bnw + add(\.neckOut), bTop), cbNeck = P(0, bTop - bnh - add(\.backLower)), bsl = bTop - bnh - 4 + 1.5
        let bTip = P(bNeck.x + (max(0, sh * sh - (bTop - bsl) * (bTop - bsl))).squareRoot(), bsl), bChest = P(v["backChest"]! / 2 + add(\.chest), chestY)
        let bUSL = P(bBust, usl), bWaistP = P(bWaist + 1, 0), bHipP = P(bHip, -wh)
        var back = Pants.pieceOf("Junior bodice back", [
            ("cb", [P(0, -wh), P(1, 0), P(0, chestY), cbNeck]), ("neck", curve(cbNeck, P(bNeck.x * 0.6, cbNeck.y + bnh * 0.2), bNeck)),
            ("shoulder", [bNeck, bTip]), ("armhole", curve(bTip, bChest, P((bChest.x + bUSL.x) / 2 + 0.3, usl + 1.2), bUSL)),
            ("side", sideSeam(bUSL, P(bBust, bustY), bWaistP, bHipP)), ("hem", [bHipP, P(0, -wh)]),
        ], "Cut 2", "back")
        let dX = (1 + bWaist + 1) / 2
        back.darts = [StyleDart(l: P(dX - 1.25, 0), apex: P(dX, 10), r: P(dX + 1.25, 0))]
        var steps = [
            step("G1", "Square", "Lower left-hand square: up the waist–hip level \(cmF(wh)), across ½ hip \(cmF(v["hip"]! / 2)); label CB, CF, waist, hip."),
            step("G2", "Hip and waist", "Back hip ¼ hip + 1 = \(cmF(v["hip"]! / 4 + 1)); front hip ¼ hip − 1 = \(cmF(v["hip"]! / 4 - 1)). NCB 1 cm in from CB at the waist. BSS and FSS ¼ waist + 2.5 cm dart intake = \(cmF(fWaist)). Darts: back halfway of NCB and BSS, front at ½ bust distance (\(cmF(bd / 2))); opening 2.5 cm, depth 10 cm."),
            step("G3", "Front neck and shoulder", "FWL \(cmF(v["fwl"]!)). FNW ½ neckline ÷ 3 + 1 = \(cmF(fnw)), in 1 cm from CF; FNH ½ neckline ÷ 3 = \(cmF(fnh)), curved. FSL at the lower ¼ of FNH; shoulder \(cmF(sh))."),
            step("G4", "Bust and chest", "Bust level halfway of FWL and CF waist. Front bust ¼ bust + 1 = \(cmF(v["bust"]! / 4 + 1)); the front dart tip 2 cm below the bust line. Chest halfway of FWL and bust: ½ front chest \(cmF(v["frontChest"]! / 2)), ½ back chest \(cmF(v["backChest"]! / 2))."),
            step("G5", "Back", "BWL \(cmF(v["bwl"]!)). BNW = FNW (\(cmF(bnw))), in 1 cm from CB; BNH BNW ÷ 3 = \(cmF(bnh)). BSL BNH + 4 cm, squared up from BC; shoulder \(cmF(sh)). Back dart from halfway of the back shoulder; back bust ¼ bust − 1 = \(cmF(v["bust"]! / 4 - 1)) skipping the dart."),
            step("G6", "USL and armhole", "USL (FWL + BWL) ÷ 4 = \(cmF((v["fwl"]! + v["bwl"]!) / 4)) up from FSS/BSS through the bust marks, squared in 1 cm. Armhole: shoulder, chest mark and USL by curve."),
        ]
        if let e, let fit {
            steps.append(step("G7", "Enlarged: \(fit) fit", "From the enlargement table (junior teens): neck lowered \(cmF(e.neckLower)), out \(cmF(e.neckOut)); shoulder \(cmF(e.shoulder)) longer; chest out \(cmF(e.chest)); underarm lowered \(cmF(e.underarm)); bust out \(cmF(e.bust)); waist out \(cmF(e.waist)). Retrace the front waist curve."))
        }
        return StyleMake(pieces: [inches(back), inches(front)], steps: steps, allowances: ALLOWANCES)
    }

    static let PANTS: [(String, Double)] = [("waist", 48), ("hip", 58), ("riser", 15), ("waistHip", 9), ("waistKnee", 29), ("waistHem", 53.5), ("knee", 28), ("hem", 22), ("ease", 6)]
    static func pants(_ m: Measurements) -> StyleMake {
        var v: [String: Double] = [:]
        for (k, d) in PANTS { v[k] = kv(m, "p\(cap(k))", d) }
        let q = v["hip"]! / 4, R = -v["riser"]!, Hh = -v["waistHip"]!, K = -v["waistKnee"]!, Hm = -v["waistHem"]!
        let bIn = P(q / 2 * 0 + 0, R), bOutX = q / 2 + q + 1, crease = (0 + bOutX) / 2, bOut = P(bOutX, R)
        let bWaistIn = P(crease - 1 + (q / 2 - crease) * 0, 2)
        let d0 = P(bIn.x, R - 1), d1 = bWaistIn, dl = dist(d0, d1)
        let low = P(d0.x + (d1.x - d0.x) / 4, d0.y + (d1.y - d0.y) / 4)
        let nrm = P(-(d1.y - d0.y) / dl, (d1.x - d0.x) / dl), guide = P(low.x + nrm.x * dl / 6, low.y + nrm.y * dl / 6)
        let bHipIn = P(bWaistIn.x + (Hh - 2) / (R - 1 - 2) * (d0.x - bWaistIn.x), Hh)
        let bHipOut = P(bHipIn.x + q + 1, Hh), bWaistOut = P(bWaistIn.x + v["waist"]! / 4 + 1, 0)
        let kneeB = (v["knee"]! + 2 + v["ease"]!) / 4, hemB = (v["hem"]! + 2) / 4
        let back = Pants.pieceOf("Pants back (Size 2)", [
            ("waist", [bWaistOut, bWaistIn]), ("crotch", curve(bWaistIn, guide, P(bIn.x, R - 1))),
            ("inseam", curve(P(bIn.x, R - 1), P(crease - kneeB - 0.5, (R + K) / 2), P(crease - kneeB, K)) + [P(crease - hemB, Hm)]), ("hem", [P(crease - hemB, Hm), P(crease + hemB, Hm)]),
            ("outseam", [P(crease + hemB, Hm), P(crease + kneeB, K), bOut, bHipOut] + Array(curve(bHipOut, P(bWaistOut.x + 0.3, Hh / 2), bWaistOut).dropFirst())),
        ], "Cut 2", "back")
        let x0 = bOut.x + 5, fOut = P(x0, R), fIn = P(x0 + q + 1 + q / 4, R), fCrease = (fOut.x + fIn.x) / 2
        let cfX = fIn.x - q / 4, fWaistIn = P(cfX - 1, -0.5), fHipIn = P(cfX - 0.3, Hh), fHipOut = P(fHipIn.x - (q + 1), Hh), fWaistOut = P(fWaistIn.x - (v["waist"]! / 4 + 1), 0)
        let kneeF = (v["knee"]! - 2 + v["ease"]!) / 4, hemF = (v["hem"]! - 2) / 4, corner = P(cfX, R), up = P(cfX, R + q / 4)
        let g45 = P(corner.x + (fIn.x - corner.x) / 3 * 0.5, corner.y + (up.y - corner.y) / 3 * 0.5)
        let front = Pants.pieceOf("Pants front (Size 2)", [
            ("waist", [fWaistOut, fWaistIn]), ("crotch", [fWaistIn, fHipIn] + curve(up, g45, fIn)),
            ("inseam", [fIn, P(fCrease + kneeF, K), P(fCrease + hemF, Hm)]), ("hem", [P(fCrease + hemF, Hm), P(fCrease - hemF, Hm)]),
            ("outseam", [P(fCrease - hemF, Hm), P(fCrease - kneeF, K), fOut, fHipOut] + Array(curve(fHipOut, P(fWaistOut.x - 0.3, Hh / 2), fWaistOut).dropFirst())),
        ], "Cut 2", "front")
        let steps = [
            step("N1", "Horizontals", "Waist; waist–hip \(cmF(v["waistHip"]!)); riser \(cmF(v["riser"]!)) (seated); knee \(cmF(v["waistKnee"]!)); hem \(cmF(v["waistHem"]!)) down from the waist."),
            step("N2", "Back riser and crease", "Riser inseam ¼ hip ÷ 2 = \(cmF(q / 2)); riser outseam ¼ hip + 1 = \(cmF(q + 1)) from it; the crease halfway."),
            step("N3", "Back crotch", "Waist inseam: up 2 cm from the crease at the waist, left 1 cm. Square down 1 cm from the riser inseam; diagonal to the waist inseam (\(cmF(dl))); its lower ¼, the curve guide ⅙ of it squared down; shallow curve, then curve."),
            step("N4", "Back hip, waist, knee and hem", "Hip outseam ¼ hip + 1 = \(cmF(q + 1)) from the hip inseam; waist outseam ¼ waist + 1 = \(cmF(v["waist"]! / 4 + 1)). Knee (knee + 2 + ease \(cmF(v["ease"]!))) ÷ 4 = \(cmF(kneeB)); hem (hem + 2) ÷ 4 = \(cmF(hemB)). Ease: toddler 6, children 8, juniors 10 cm."),
            step("N5", "Front", "Riser outseam ¼ hip + 1 at least 5 cm from the back; riser inseam ¼ hip ÷ 4 = \(cmF(q / 4)); crotch: up \(cmF(q / 4)), a triangle, its 45° line's upper ⅓. Waist inseam 0.5 cm down at CF, left 1 cm. Knee (knee − 2 + ease) ÷ 4 = \(cmF(kneeF)); hem (hem − 2) ÷ 4 = \(cmF(hemF))."),
        ]
        return StyleMake(pieces: [inches(back), inches(front)], steps: steps, allowances: ALLOWANCES)
    }

    static func sleeve(_ m: Measurements) throws -> StyleMake {
        let arm = kv(m, "sArmhole", 37.6) + 1, pahd = kv(m, "sPahd", 16.1), L = kv(m, "sLength", 48.5), cuff = kv(m, "sCuff", 15), drop = kv(m, "sDrop", 1)
        let A = (4.0 / 5) * pahd, Wd = (4.0 / 5) * arm, q = Wd / 4
        guard L > A + 5 else { throw DraftError("The sleeve length must be longer than the cap height.") }
        let GL = P(1, -A), GR = P(Wd - 1, -A), E = P(q, -A + A / 3), Bn = P(3 * q, -A + A / 2)
        func mid(_ a: Pt, _ b: Pt) -> Pt { P((a.x + b.x) / 2, (a.y + b.y) / 2) }
        let capPts = [P(0, -A), GL, P(mid(GL, E).x, mid(GL, E).y - drop), E, P(2 * q - 1, 0), P(2 * q, 0), P(2 * q + 1, 0), Bn, P(mid(Bn, GR).x, mid(Bn, GR).y - drop), GR, P(Wd, -A)]
        let pc = Pants.pieceOf("Sleeve (all sizes)", [("armhole", curveA(capPts)), ("side", [P(Wd, -A), P(2 * q + cuff / 2 + 1, -L)]), ("hem", [P(2 * q + cuff / 2 + 1, -L), P(2 * q - cuff / 2 - 1, -L)]), ("side", [P(2 * q - cuff / 2 - 1, -L), P(0, -A)])], "Cut 2", "front")
        let steps = [
            step("L1", "Armhole and depth", "Total armhole + 1 cm easing = \(cmF(arm)). Pattern armhole depth (between the halfway points of the shoulder tips and the underarms) \(cmF(pahd)); actual armhole depth (cap height) ⅘ × PAHD = \(cmF(A))."),
            step("L2", "Width and square", "Sleeve width ⅘ × armhole = \(cmF(Wd)). Lower left square: the sleeve length \(cmF(L)) by the width, divided in 4."),
            step("L3", "Crowns", "AAHD down from the top of the centre line, in 1 cm at both side seams. Elbow crown upper ⅓ of AAHD; armbend crown ½ AAHD; their halfways squared down \(cmF(drop)) (1 cm children and juniors, 0.75 cm infants and toddlers); centre crown out 1 cm both sides."),
            step("L4", "Cuff", "Cuff \(cmF(cuff)): half each side of the centre at the hem, + 1 cm both sides, connected to the side seams at AAHD."),
        ]
        return StyleMake(pieces: [inches(pc)], steps: steps, allowances: ALLOWANCES)
    }

    /// The measurements' names as Measure shows them.
    static let LABELS: [String: String] = ["bust": "Bust", "waist": "Waist", "hip": "Hip", "waistHip": "Waist–hip level", "fwl": "Front waist length", "bwl": "Back waist length", "bustDistance": "Bust distance", "shoulder": "Shoulder length", "neckline": "Neckline", "frontChest": "Front chest", "backChest": "Back chest", "riser": "Riser (seated)", "waistKnee": "Waist to knee", "waistHem": "Waist to hem", "knee": "Knee circumference", "hem": "Hem circumference", "ease": "Knee ease"]
    static let JUNIOR_FIELDS = JUNIOR.map { StyleField(key: "j\(cap($0.0))", label: "\(LABELS[$0.0]!) (cm)", value: $0.1) }
    static let PANTS_FIELDS = PANTS.map { StyleField(key: "p\(cap($0.0))", label: "\(LABELS[$0.0]!) (cm)", value: $0.1) }
    static let SLEEVE_FIELDS = [StyleField(key: "sArmhole", label: "Total armhole (cm)", value: 37.6), StyleField(key: "sPahd", label: "Pattern armhole depth (cm)", value: 16.1),
                                StyleField(key: "sLength", label: "Sleeve length (cm)", value: 48.5), StyleField(key: "sCuff", label: "Cuff (cm)", value: 15), StyleField(key: "sDrop", label: "Crown halfway drop (cm)", value: 1)]
    static func info(_ id: String, _ name: String, _ base: String, _ fields: [StyleField]) -> StyleInfo {
        StyleInfo(id: id, family: "kids", name: name, fromNotes: "notes", base: base, fields: fields)
    }
    static let STYLES: [StyleInfo] = [
        info("kids-skirt-toddler", "Skirt block: toddler (2–4)", "skirt-basic", skirtFields("toddler")),
        info("kids-skirt-children", "Skirt block: children (5–9)", "skirt-basic", skirtFields("children")),
        info("kids-skirt-junior", "Skirt block: junior girls (10–18)", "skirt-basic", skirtFields("junior")),
        info("kids-skirt-toddler-graded", "Skirt block: toddler, graded up", "kids-skirt-toddler", skirtFields("toddler")),
        info("kids-skirt-junior-graded", "Skirt block: junior girls, graded up", "kids-skirt-junior", skirtFields("junior")),
        info("kids-skirt-gathered", "Gathered skirt (children)", "kids-skirt-children", skirtFields("children")),
        info("kids-skirt-prairie", "Prairie skirt (children)", "kids-skirt-children", skirtFields("children") + [StyleField(key: "kFloor", label: "Floor length (cm)", value: 60)]),
        info("kids-skirt-circle-quarter", "¼ circle skirt (children)", "kids-skirt-children", skirtFields("children")),
        info("kids-skirt-circle-half", "½ circle skirt (children)", "kids-skirt-children", skirtFields("children")),
        info("kids-skirt-circle-full", "Full circle skirt (children)", "kids-skirt-children", skirtFields("children")),
        info("kids-skirt-bubble", "Bubble skirt with gathers (children)", "kids-skirt-children", skirtFields("children")),
        info("kids-bodice-junior", "Bodice block: junior girls (Size 10)", "bodice-basic", JUNIOR_FIELDS),
        info("kids-bodice-junior-loose", "Junior bodice: loose fit", "kids-bodice-junior", []),
        info("kids-bodice-junior-jacket", "Junior bodice: jacket/coat fit", "kids-bodice-junior", []),
        info("kids-pants", "Pants block: Size 2", "skirt-basic", PANTS_FIELDS),
        info("kids-sleeve", "Sleeve block: all sizes", "kids-bodice-junior", SLEEVE_FIELDS),
    ]

    static func make(_ id: String, _ m: Measurements) throws -> StyleMake? {
        switch id {
        case "kids-skirt-toddler": return try skirt("toddler", m)
        case "kids-skirt-children": return try skirt("children", m)
        case "kids-skirt-junior": return try skirt("junior", m)
        case "kids-skirt-toddler-graded": return try graded("toddler", m)
        case "kids-skirt-junior-graded": return try graded("junior", m)
        case "kids-skirt-gathered": return try gathered("children", m)
        case "kids-skirt-prairie": return prairie("children", m)
        case "kids-skirt-circle-quarter": return circle("children", m, "quarter")
        case "kids-skirt-circle-half": return circle("children", m, "half")
        case "kids-skirt-circle-full": return circle("children", m, "full")
        case "kids-skirt-bubble": return bubble("children", m)
        case "kids-bodice-junior": return juniorBodice(m)
        case "kids-bodice-junior-loose": return juniorBodice(m, "loose")
        case "kids-bodice-junior-jacket": return juniorBodice(m, "jacket")
        case "kids-pants": return pants(m)
        case "kids-sleeve": return try sleeve(m)
        default: return nil
        }
    }
}
