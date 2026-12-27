// Pants from the class notes (js/styles/pants.js, story 10.8): the pleated (baggy) pants block, the jeans style
// (skinny, for stretch fabric), and the styling (bootleg, low waist) with the jeans' pocket, facing and fly.
// Coordinates as the skirt block: inches, y up, the waist at 0, the crease line at x = 0, the inseam on the right and the
// outseam on the left. Front and back are drafted on the same crease line, then laid out as two pieces.
import Foundation

enum Pants {
    static let ALLOWANCES: [String: [String: Double]] = [
        "pants": ["waist": 0.25, "inseam": 0.5, "outseam": 0.5, "crotch": 0.5, "hem": 1.25, "side": 0.5],
        "jeans": ["waist": 0.375, "inseam": 0.5, "outseam": 0.5, "crotch": 0.5, "hem": 1.25, "side": 0.5],
    ]
    /// The fields pants add to the skirt's measurements, with the notes' Size 8 values.
    static let FIELDS: [StyleField] = [
        StyleField(key: "riser", label: "Riser (seated, waist to chair)", value: 10),
        StyleField(key: "waistKnee", label: "Waist to knee", value: 22),
        StyleField(key: "waistHem", label: "Waist to hem", value: 40),
        StyleField(key: "kneeCirc", label: "Knee circumference", value: 14.5),
        StyleField(key: "hemCirc", label: "Hem circumference (pleated pants)", value: 16),
        StyleField(key: "firstHip", label: "1st hip level below waist", value: 3.5),
    ]
    static func val(_ m: Measurements, _ k: String) -> Double { m.value(k) ?? FIELDS.first { $0.key == k }!.value }

    static func curve(_ pts: Pt...) -> [Pt] { smooth(pts, 6) }
    /// A closed piece from runs (kind, points): each run's edges carry its kind.
    static func pieceOf(_ name: String, _ runs: [(String, [Pt])], _ cut: String, _ color: String) -> StylePiece {
        var pts: [Pt] = [], kinds: [String] = []
        for (kind, list) in runs {
            for q in list {
                if let last = pts.last, dist(last, q) < 1e-9 { kinds[kinds.count - 1] = kind; continue } // the edge leaving it is this run's
                pts.append(q); kinds.append(kind)
            }
        }
        if let f = pts.first, let l = pts.last, pts.count > 1, dist(f, l) < 1e-9 { pts.removeLast(); kinds.removeLast() }
        return StylePiece(name: name, pts: pts, kinds: kinds, cut: cut, color: color)
    }
    /// The point at fraction t along the 45° line from the crotch corner `c` to the line a-b.
    static func crotchGuide(_ c: Pt, _ a: Pt, _ b: Pt, _ t: Double) -> Pt {
        let sx: Double = b.x - c.x > 0 ? 1 : (b.x - c.x < 0 ? -1 : 0), sy: Double = a.y - c.y > 0 ? 1 : (a.y - c.y < 0 ? -1 : 0)
        let dir = P(sx / 2.0.squareRoot(), sy / 2.0.squareRoot())
        let ex = b.x - a.x, ey = b.y - a.y
        let s = ((a.x - c.x) * ey - (a.y - c.y) * ex) / (dir.x * ey - dir.y * ex)
        return P(c.x + dir.x * s * t, c.y + dir.y * s * t)
    }
    /// The leg below the riser: knee and hem both sides of the crease.
    static func leg(_ riserOut: Pt, _ riserIn: Pt, _ knee: Double, _ hem: Double, _ m: Measurements) -> (inRun: [Pt], outRun: [Pt], hIn: Pt, hOut: Pt) {
        let K = -val(m, "waistKnee"), H = -val(m, "waistHem")
        let kOut = P(-knee, K), kIn = P(knee, K), hOut = P(-hem, H), hIn = P(hem, H)
        let outRun = curve(kOut, P((kOut.x + riserOut.x) / 2 - 0.15, (K + riserOut.y) / 2), riserOut)
        let inRun = curve(riserIn, P((kIn.x + riserIn.x) / 2 + 0.1, (K + riserIn.y) / 2 + 0.6), kIn)
        return (inRun, outRun, hIn, hOut)
    }
    static func checkLengths(_ m: Measurements, _ R: Double, _ whl: Double) throws {
        guard R > whl + 0.5 else { throw DraftError("The riser (\(fmtIn(R))) must be below the hip level (\(fmtIn(whl))).") }
        guard val(m, "waistKnee") > R + 2, val(m, "waistHem") > val(m, "waistKnee") + 2 else {
            throw DraftError("Waist to knee and waist to hem must be below the riser, in that order.")
        }
    }

    /// I. Pleated pants (baggy).
    static func pleated(_ m: Measurements) throws -> StyleMake {
        let W = m.waist, hip = m.hip + 2.5, H2 = hip / 2, whl = m.waistHipLevel, R = val(m, "riser") + 0.5
        try checkLengths(m, R, whl)
        let kneeF = (val(m, "kneeCirc") + 6) / 4 - 3.0 / 8, hemF = val(m, "hemCirc") / 4 - 3.0 / 8
        let riserIn = P(H2 / 3 - 6.0 / 8, -R), waistInX = H2 / 5, waistIn = P(waistInX - 4.0 / 8, 0), hipIn = P(waistInX, -whl)
        let corner = P(waistInX, -R), g = crotchGuide(corner, hipIn, riserIn, 1.0 / 3)
        let outX = -(H2 / 4 + 1), waistOutTop = P(outX + 4.0 / 8, 2.0 / 8), hipOut = P(outX, -whl), riserOut = P(outX, -R)
        let L = leg(riserOut, riserIn, kneeF, hemF, m)
        var front = pieceOf("Pants front", [
            ("waist", curve(waistOutTop, P(outX / 2, 0.06), P(0, 0)) + [waistIn]),
            ("crotch", [waistIn] + curve(hipIn, g, riserIn)),
            ("inseam", L.inRun + [L.hIn]),
            ("hem", [L.hIn, L.hOut]),
            ("outseam", [L.hOut] + L.outRun + [hipOut] + Array(curve(hipOut, P(outX + 0.08, -whl / 2), waistOutTop).dropFirst())),
        ], "Cut 2", "front")
        let bRiserIn = P(H2 / 3 + 1, -R), bWaistIn0 = P(waistIn.x - 1, 0), bHipIn = P(hipIn.x - 1.0 / 8, -whl)
        let ext = P(bWaistIn0.x + (bWaistIn0.x - bHipIn.x) / whl, 1)
        let bCorner = P(bHipIn.x, -R), bg = crotchGuide(bCorner, bHipIn, bRiserIn, 1.0 / 2)
        let bHipOut = P(outX - 3.0 / 8, -whl), bRiserOut = P(outX - 3.0 / 8, -R)
        let BL = leg(bRiserOut, bRiserIn, kneeF + 4.0 / 8, hemF + 4.0 / 8, m)
        var back = pieceOf("Pants back", [
            ("waist", curve(waistOutTop, P((waistOutTop.x + ext.x) / 2, 0.75), ext)),
            ("crotch", [ext] + curve(bHipIn, bg, bRiserIn)),
            ("inseam", BL.inRun + [BL.hIn]),
            ("hem", [BL.hIn, BL.hOut]),
            ("outseam", [BL.hOut] + BL.outRun + [bHipOut] + Array(curve(bHipOut, P(bHipOut.x + 0.1, -whl / 2), waistOutTop).dropFirst())),
        ], "Cut 2", "back")
        let mid = P((waistOutTop.x + ext.x) / 2, 0.6)
        back.darts = [StyleDart(l: P(mid.x - 3.0 / 8, mid.y), apex: P(mid.x, mid.y - 3), r: P(mid.x + 3.0 / 8, mid.y))]
        let frontWaist = dist(waistOutTop, P(0, 0)) + waistIn.x, backWaist = dist(waistOutTop, ext) - 6.0 / 8
        let pleats = frontWaist + backWaist - W / 2
        let p1 = min(1.25, pleats * 0.55), p2 = max(0, pleats - p1)
        front.lines = [[P(0, 0), P(-p1, 0)], [P(outX / 2, 0.05), P(outX / 2 - p2, 0.05)]].filter { dist($0[0], $0[1]) > 1e-6 }
        front.notches = [P(0, 0), P(-p1, 0), P(outX / 2, 0.05), P(outX / 2 - p2, 0.05)]
        let steps = [
            step("P1", "T-line", "Crease line \(fmtIn(val(m, "waistHem"))) (waist to hem). Mark the hip \(fmtIn(whl)), riser \(fmtIn(R)) (\(fmtIn(val(m, "riser"))) + 4/8), knee \(fmtIn(val(m, "waistKnee"))) and hem down from the waist. Inseam on the right, outseam on the left."),
            step("P2", "Front riser inseam", "½ hip ÷ 3 − 6/8 = \(fmtIn(riserIn.x)) right of the crease at the riser (hip with ease \(fmtIn(hip)))."),
            step("P3", "Front waist inseam", "½ hip ÷ 5 = \(fmtIn(waistInX)) right at the waist, square down to the riser; mark in 4/8 and connect to the hip inseam."),
            step("P4", "Front crotch", "Hip inseam to riser inseam straight; a 45° line in the triangle, divided in 3; the upper mark is the curve guide; curve."),
            step("P5", "Front waist outseam", "½ hip ÷ 4 + 1 = \(fmtIn(-outX)) left at the waist, down to the riser; mark in 4/8, square up 2/8; curve to the hip outseam and to the crease at the waist."),
            step("P6", "Knee and hem", "Knee = (knee + 6) ÷ 4 − 3/8 = \(fmtIn(kneeF)); hem = hem ÷ 4 − 3/8 = \(fmtIn(hemF)), both sides of the crease. Hem to knee straight; knee to riser by curve. Measure the inseam curve."),
            step("P7", "Back", "Riser inseam ½ hip ÷ 3 + 1 = \(fmtIn(bRiserIn.x)). Waist inseam in 1 from the front; hip inseam in 1/8, connected and extended 1 above the waist; crotch through the 45° line's halfway. Outseam out 3/8 at hip and riser; knee and hem out 4/8 both sides; the back inseam curve as long as the front's."),
            step("P8", "Back dart", "Halfway of the back waist; opening 6/8 (3/8 each side); depth 3."),
            step("P9", "Front pleats", "Front waist \(fmtIn(frontWaist)) + back waist without the dart \(fmtIn(backWaist)) − ½ waist \(fmtIn(W / 2)) = \(fmtIn(pleats)) for pleats: 1st pleat \(fmtIn(p1)) from the crease toward the outseam; 2nd \(fmtIn(p2)) halfway of crease and waist outseam."),
        ]
        return StyleMake(pieces: [back, front], steps: steps, allowances: ALLOWANCES["pants"]!)
    }

    /// II. Jeans (skinny, stretch). `bootleg`: no ease at the knee and a wider hem; `lowWaist`: 3 lower.
    static func jeans(_ m: Measurements, bootleg: Bool = false, lowWaist: Bool = false) throws -> StyleMake {
        let W = m.waist, hip = m.hip, whl = m.waistHipLevel, R = val(m, "riser") + 0.5, first = val(m, "firstHip")
        try checkLengths(m, R, whl)
        let kc = val(m, "kneeCirc"), knee = (kc + (bootleg ? 0 : 5)) / 4 - 3.0 / 8
        let hem = bootleg ? knee + 4.0 / 8 : (kc - 1) / 4 - 3.0 / 8
        let r = hip / 6.5, riserIn = P(r, -R), riserOut = P(-r, -R), hipOut = P(-r, -whl)
        let wIn = (W / 2 - 3.0 / 8) / 5, wOutLen = W / 4 + 3.0 / 8, waistIn = P(wIn, 0), waistOutTop = P(wIn - wOutLen, 2.0 / 8)
        let hipIn = P(hip / 10, -whl), corner = P(hipIn.x, -R), g = crotchGuide(corner, hipIn, riserIn, 1.0 / 2)
        let L = leg(riserOut, riserIn, knee, hem, m)
        var front = pieceOf("Jeans front", [
            ("waist", curve(waistOutTop, P(waistOutTop.x / 2, 0.05), P(0, 0)) + [waistIn]),
            ("crotch", [waistIn] + curve(hipIn, g, riserIn)),
            ("inseam", L.inRun + [L.hIn]),
            ("hem", [L.hIn, L.hOut]),
            ("outseam", [L.hOut] + L.outRun + [hipOut] + Array(curve(hipOut, P(hipOut.x + 0.1, -whl / 2), waistOutTop).dropFirst())),
        ], "Cut 2", "front")
        let bRiserIn = P(r + 1, -R), bRiserOut = P(-r - 1, -R), bHipOut = P(-r - 1, -whl)
        let bHipIn = P(hipIn.x - 7.0 / 8, -whl), firstIn = P(W / 2 / 10, -first)
        let slope = (bHipIn.x - firstIn.x) / (bHipIn.y - firstIn.y)
        let bWaistIn = P(firstIn.x + slope * (1 - firstIn.y), 1), bWaistOut = P(bWaistIn.x - (W / 4 - 3.0 / 8), -2.0 / 8)
        let bCorner = P(bHipIn.x, -R), bg = crotchGuide(bCorner, bHipIn, bRiserIn, 1.0 / 2)
        let BL = leg(bRiserOut, bRiserIn, knee + 4.0 / 8, hem + 4.0 / 8, m)
        var back = pieceOf("Jeans back", [
            ("waist", curve(bWaistOut, P((bWaistOut.x + bWaistIn.x) / 2, (bWaistOut.y + bWaistIn.y) / 2 + 0.15), bWaistIn)),
            ("crotch", [bWaistIn, firstIn] + curve(bHipIn, bg, bRiserIn)),
            ("inseam", BL.inRun + [BL.hIn]),
            ("hem", [BL.hIn, BL.hOut]),
            ("outseam", [BL.hOut] + BL.outRun + [bHipOut] + Array(curve(bHipOut, P(bHipOut.x + 0.1, -whl / 2), bWaistOut).dropFirst())),
        ], "Cut 2", "back")
        var steps = [
            step("J1", "T-line", "Crease line \(fmtIn(val(m, "waistHem"))); hip \(fmtIn(whl)), 1st hip \(fmtIn(first)), riser \(fmtIn(R)), knee \(fmtIn(val(m, "waistKnee"))). Inseam right, outseam left. Soak the fabric overnight, then hang, before cutting stretch denim."),
            step("J2", "Front riser", "Riser inseam and outseam: hip ÷ 6 4/8 = \(fmtIn(r)) each side of the crease; the hip outseam the same, squared down to the riser."),
            step("J3", "Front waist", "Waist inseam (½ waist − 3/8) ÷ 5 = \(fmtIn(wIn)) right; waist outseam ¼ waist + 3/8 = \(fmtIn(wOutLen)) from it, squared up 2/8, curved to the crease and to the hip outseam."),
            step("J4", "Front hip inseam and crotch", "Hip inseam hip ÷ 10 = \(fmtIn(hipIn.x)) right, straight to the waist inseam, squared down to the riser; crotch through the 45° line's halfway."),
            step("J5", "Knee and hem", bootleg
                ? "Bootleg: knee = knee ÷ 4 − 3/8 = \(fmtIn(knee)) (no ease); the hem wider: \(fmtIn(hem)) (standard practice). The back out 4/8 from the front."
                : "Knee (knee + 5) ÷ 4 − 3/8 = \(fmtIn(knee)); hem (knee − 1) ÷ 4 − 3/8 = \(fmtIn(hem)), both sides; hem to knee straight, knee to riser by curve."),
            step("J6", "Back", "Riser inseam, riser outseam and hip outseam out 1. Hip inseam \(fmtIn(bHipIn.x)); 1st hip inseam ½ waist ÷ 10 = \(fmtIn(firstIn.x)) at the 1st hip; the waist inseam on that line, 1 above the waist. Waist outseam ¼ waist − 3/8 = \(fmtIn(W / 4 - 3.0 / 8)), slanted, 2/8 below the waist level. Knee and hem out 4/8 both sides."),
        ]
        if lowWaist {
            let cut = 3.0
            front = lowerTop(front, -cut); back = lowerTop(back, -cut)
            steps.append(step("J7", "Low waist", "Mark down \(fmtIn(cut)) from the waist (3 to 3 4/8) and cut the top away; check the 1st hip still fits."))
        }
        let pocketW = 5.5, pocketH = 8.5
        let pocket = pieceOf("Pocket bag", [("side", [P(0, 0), P(pocketW, 0), P(pocketW, -pocketH)]), ("fold", [P(pocketW, -pocketH), P(0, -pocketH)]), ("side", [P(0, -pocketH), P(0, 0)])], "Cut 2 pocket fabric (on fold)", "front")
        let facing = pieceOf("Pocket facing", [("side", [P(0, 0), P(1.5, 0), P(1.5, -7), P(0, -7)])], "Cut 4 self fabric", "front")
        let fly = pieceOf("Fly", [("side", [P(0, 0), P(1.5, 0), P(1.5, -5)] + Array(curve(P(1.5, -5), P(1.1, -5.8), P(0, -6)).dropFirst()))], "Cut 2 (folded and single)", "front")
        // belt loops, marked at the waist: front halfway of inseam and outseam, at the side seam, back 1 4/8 from the back inseam
        let drop = lowWaist ? -3.0 : 0
        func tick(_ q: Pt) -> [Pt] { [P(q.x, q.y + drop), P(q.x, q.y + drop - 5.0 / 8)] }
        let bl = dist(bWaistIn, bWaistOut), backLoop = P(bWaistIn.x + (bWaistOut.x - bWaistIn.x) * 1.5 / bl, bWaistIn.y + (bWaistOut.y - bWaistIn.y) * 1.5 / bl - 0.1)
        front.lines = [tick(P((waistIn.x + waistOutTop.x) / 2, 0)), tick(P(waistOutTop.x + 2.0 / 8, 0))]
        back.lines = [tick(backLoop)]
        steps.append(step("J8", "Pocket, facing, fly, belt loops", "Pocket: square riser outseam–crease by waist–hip level, the lower edge on the fold; entry A 1 in from the waist outseam, B 2 up from the hip outseam, straight or curved. Facing 1 4/8 × 7, self fabric. Fly 1 4/8 × 6. Belt loops: front halfway of inseam and outseam, at the side seam, back 1 4/8 from the back inseam."))
        return StyleMake(pieces: [back, front, pocket, facing, fly], steps: steps, allowances: ALLOWANCES["jeans"]!)
    }
    /// Jumpsuit (base pleated pants): the basic bodice 2 below the waist (its "join"), the pants 2 shorter.
    static func jumpsuit(_ m: Measurements) throws -> StyleMake {
        var mm = m
        mm.extra = (m.extra ?? [:]).merging(["waistHem": val(m, "waistHem") - 2]) { $1 }
        let pants = try pleated(mm)
        var o = DraftOptions()
        o.pattern = 1
        let c = try Bodice.compute(m, o), e = BodiceStyles.blockEdges(c)
        func darts(_ k: String...) -> [StyleDart] { k.compactMap { c.darts[$0] }.flatMap { BodiceStyles.dartVs($0) } } // the block's waist darts (band keeps those above the join)
        func top(_ pc: StylePiece) -> StylePiece { var b = Bustier.band(pc, { _ in 1e9 }, { _ in -2 }); b.kinds = b.kinds.map { $0 == "hem" ? "join" : $0 }; return b }
        let pieces = [top(BodiceStyles.makePiece("Jumpsuit bodice back", e.back, "Cut 2", "back", darts: darts("back"))), top(BodiceStyles.makePiece("Jumpsuit bodice front", e.front, "Cut 1 on fold", "front", darts: darts("front1", "front2")))] + pants.pieces
        let steps = pants.steps + [step("P9", "Jumpsuit", "On the basic bodice: extend 2 below the waist (the join). Pants: the length 2 shorter (\(fmtIn(val(m, "waistHem") - 2))). Sew the bodice's join to the pants' waist; adjust the side and centre seams to meet.")]
        var allowances: [String: Double] = BodiceStyles.ALLOWANCES
        for (k, v) in ALLOWANCES["pants"]! { allowances[k] = v }
        allowances["join"] = 0.5
        return StyleMake(pieces: pieces, steps: steps, allowances: allowances)
    }
    /// A piece's points above y cut away at y (its top lowered), kinds kept.
    static func lowerTop(_ pc: StylePiece, _ y: Double) -> StylePiece {
        var pts: [Pt] = [], kinds: [String] = []
        let n = pc.pts.count
        for i in 0..<n {
            let a = pc.pts[i], b = pc.pts[(i + 1) % n], ka = a.y <= y, kb = b.y <= y
            if ka { pts.append(a); kinds.append(pc.kinds[i]) }
            if ka != kb { let t = (y - a.y) / (b.y - a.y); pts.append(P(a.x + (b.x - a.x) * t, y)); kinds.append(ka ? "waist" : pc.kinds[i]) }
        }
        var out = pc
        out.pts = pts; out.kinds = kinds; out.darts = []; out.notches = []; out.lines = []
        return out
    }

    static func make(_ id: String, _ m: Measurements) throws -> StyleMake? {
        switch id {
        case "pants-pleated": return try pleated(m)
        case "pants-jeans": return try jeans(m)
        case "pants-bootleg": return try jeans(m, bootleg: true)
        case "pants-low-waist": return try jeans(m, lowWaist: true)
        case "pants-jumpsuit": return try jumpsuit(m)
        default: return nil
        }
    }
}
