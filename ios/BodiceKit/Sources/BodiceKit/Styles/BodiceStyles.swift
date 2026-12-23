// Bodice styles 2–5 from the class notes (js/styles/bodice.js), made from the Basic Bodice Block, Pattern 2 (one front
// dart): shoulder bust dart, side bust dart, princess from the shoulder, princess from the armhole. Coordinates as the
// block: inches, y up, Waist at 0, the front drawn the block's gap to the right of the back. Line for line with the JS.
import Foundation

enum BodiceStyles {
    /// The notes' allowances for the bodice styles (inches).
    static let ALLOWANCES: [String: Double] = ["neck": 2.0 / 8, "shoulder": 4.0 / 8, "armhole": 4.0 / 8, "side": 4.0 / 8, "panel": 4.0 / 8, "cb": 6.0 / 8, "hem": 10.0 / 8]

    /// A style piece from a tagged outline.
    static func makePiece(_ name: String, _ poly: [TPt], _ cut: String, _ color: String, darts: [StyleDart] = [], notches: [Pt] = [], lines: [[Pt]] = []) -> StylePiece {
        let u = untag(poly)
        return StylePiece(name: name, pts: u.pts, kinds: u.kinds, cut: cut, color: color, darts: darts, notches: notches, lines: lines)
    }

    /// The block's outline split into its edges (each edge's points, the end shared with the next edge).
    static func edgeLists(_ o: Outline) -> [[Pt]] {
        let n = o.pts.count
        return o.starts.indices.map { i in
            let s = o.starts[i], e = i + 1 < o.starts.count ? o.starts[i + 1] : n
            return Array(o.pts[s ..< e]) + [o.pts[e % n]]
        }
    }
    static let BACK_KINDS = ["hem", "side", "side", "armhole", "shoulder", "neck", "cb", "cb"]
    static let FRONT_KINDS = ["fold", "neck", "shoulder", "armhole", "side", "side", "hem"]
    struct Edges { var backEdges: [[Pt]], frontEdges: [[Pt]], back: [TPt], front: [TPt] }
    /// The block's back and front as edge lists, and as tagged outlines.
    static func blockEdges(_ c: Block) -> Edges {
        var c0 = c
        c0.seam = 0
        let o = pieceOutlines(c0), b = edgeLists(o[0]), f = edgeLists(o[1])
        return Edges(backEdges: b, frontEdges: f, back: runs(b.indices.map { (b[$0], BACK_KINDS[$0]) }), front: runs(f.indices.map { (f[$0], FRONT_KINDS[$0]) }))
    }
    /// The darts of a piece as V's for drawing: the waist dart and its part below the waist.
    static func dartVs(_ d: Dart) -> [StyleDart] {
        [StyleDart(l: d.l, apex: d.apex, r: d.r)] + (d.lower.map { [StyleDart(l: $0.l, apex: $0.tip, r: $0.r)] } ?? [])
    }
    /// 3/8 square down from the shoulder at the shoulder tip (the armhole guide, as the block's step 9).
    static func shoulderGuide(_ tip: Pt, _ from: Pt) -> Pt {
        let d = dist(tip, from), n1 = P(-(tip.y - from.y) / d, (tip.x - from.x) / d), n = n1.y <= 0 ? n1 : P(-n1.x, -n1.y)
        return P(tip.x + n.x * 3 / 8, tip.y + n.y * 3 / 8)
    }

    struct ShoulderDart { var back: [TPt], front: [TPt], w: Double, ang: Double, BP: Pt, M: Pt, M2: Pt, T: Pt, FSP2: Pt, dart: StyleDart }
    /// Style 2: the front with a shoulder bust dart (opening ½ Bust ÷ 9), the armhole re-curved.
    static func shoulderDart(_ c: Block, _ m: Measurements) -> ShoulderDart {
        let p = c.pts, u = c.stageUSL["frontUSL"]!, e = blockEdges(c)
        let w = roundTo(m.bust / 2 / 9, 8), BP = p["BustPt"]!, M = midP(p["FNH"]!, p["FSP"]!)
        let ang = spreadAngle(w, dist(BP, M)) // the side of the dart turns about the bust point: the opening is w at the shoulder
        let M2 = rotate(M, BP, ang), FSP2 = rotate(p["FSP"]!, BP, ang), T = toward(BP, M, 1)
        let arm = flatten(armholePath(FSP2, shoulderGuide(FSP2, M2), p["FC"]!, u.arm.mark, u.guide, u.top, c.curves.armTension))
        let f = e.frontEdges
        let front = runs([(f[0], "fold"), (f[1], "neck"), ([p["FNH"]!, M, M2, FSP2], "shoulder"), (arm, "armhole"), (f[4], "side"), (f[5], "side"), (f[6], "hem")])
        return ShoulderDart(back: e.back, front: front, w: w, ang: ang, BP: BP, M: M, M2: M2, T: T, FSP2: FSP2, dart: StyleDart(l: M2, apex: T, r: M))
    }
    static func bodySteps(_ w: Double, _ m: Measurements) -> [Step] { [
        step("S1", "Bust dart opening", "½ Bust ÷ 9: (\(fmtIn(m.bust)) ÷ 2) ÷ 9 = \(fmtIn(w)). Mark halfway of the front shoulder length."),
        step("S2", "Dart tip", "Connect the halfway mark to the bust point with a straight line. Mark 1\" up from the bust point along it: the dart tip."),
        step("S3", "Opening", "Mark the opening (\(fmtIn(w))) left from the halfway of the shoulder length; connect the opening to the tip."),
        step("S4", "Dart location", "Halfway of the opening, connected to the tip."),
        step("S5", "Re-draft", "Close the shoulder dart temporarily toward CF and re-draft: FSL from FNH, square left; the shoulder length, squared down from FNH until it touches the re-drafted FSL; the front chest, ½ front chest from CF-Chest."),
        step("S6", "Armhole", "Open the dart. Re-curve the armhole through the USL, the front chest and the shoulder."),
    ] }
    static func backPiece(_ s: ShoulderDart, _ c: Block, _ name: String = "Bodice back") -> StylePiece {
        makePiece(name, s.back, "Cut 2", "back", darts: dartVs(c.darts["back"]!))
    }

    static func style2(_ c: Block, _ m: Measurements) -> StyleMake {
        let s = shoulderDart(c, m)
        return StyleMake(pieces: [backPiece(s, c), makePiece("Bodice front", s.front, "Cut 1 on fold", "front", darts: [s.dart] + dartVs(c.darts["front1"]!))],
                         steps: bodySteps(s.w, m), allowances: ALLOWANCES)
    }

    /// Style 3: the shoulder dart closed to the bust point, its opening moved to a side dart 1 2/8 below the bust line.
    static func style3(_ c: Block, _ m: Measurements) throws -> StyleMake {
        let s = shoulderDart(c, m), p = c.pts, u = c.stageUSL["frontUSL"]!
        let Sd = toward(p["frontBustMark"]!, p["FSS"]!, 10.0 / 8) // 1 2/8 down along USL from the bust line
        var poly = try withVertex(s.front, Sd)
        let i0 = nearestIndex(poly, s.M2), i1 = nearestIndex(poly, Sd)
        let turned = poly[i0 ... i1].map { turnT($0, s.BP, -s.ang) } // close the shoulder dart: the side opens at Sd
        let SdUp = turned[turned.count - 1]
        poly = dedupeT(Array(poly[..<i0]) + turned.dropLast() + [tag(SdUp.pt, "side")] + Array(poly[i1...]))
        let loc = midP(Sd, SdUp.pt), tip = toward(s.BP, loc, 1)
        let steps = bodySteps(s.w, m) + [
            step("D1", "Shoulder dart opening", "Connect the shoulder dart opening to the bust point."),
            step("D2", "Side dart opening", "Mark down 1 2/8 along USL from the bust line (\(fmtIn(dist(Sd, u.top))) from the USL top); connect to the bust point."),
            step("D3", "Close", "Close the shoulder dart to the bust point permanently."),
            step("D4", "Cut", "Cut from the 1 2/8 mark to the bust point; add paper under it."),
            step("D5", "True the side", "Fold the side dart upward and cut the excess along USL."),
            step("D6", "Side dart location", "Halfway of the opening, connected to the bust point."),
            step("D7", "Dart finishing", "Mark 1\" from the bust point along the location and re-draft the legs (opening \(fmtIn(dist(Sd, SdUp.pt))))."),
        ]
        return StyleMake(pieces: [backPiece(s, c), makePiece("Bodice front", poly, "Cut 1 on fold", "front", darts: [StyleDart(l: SdUp.pt, apex: tip, r: Sd)] + dartVs(c.darts["front1"]!))],
                         steps: steps, allowances: ALLOWANCES)
    }

    /// A dart's seam lines below its point: [leg at the waist, the tip below the waist, the hip] (left or right leg).
    static func dartRun(_ d: Dart, _ left: Bool, _ hipY: Double) -> [Pt] {
        let hip = P(d.x!, hipY), leg = left ? d.l : d.r
        return d.lower.map { [leg, $0.tip, hip] } ?? [leg, hip]
    }
    /// The back cut on its dart line from `top` (on the outline) to the hip: CB and SB, the dart removed.
    static func backPanels(_ back: [TPt], _ c: Block, _ topL: Pt, _ topR: Pt, _ viaTop: [[Pt]] = []) throws -> [StylePiece] {
        let d = c.darts["back"]!, hipY = c.bottom, hip = P(d.x!, hipY)
        let seamL = [topL] + (viaTop.count > 0 ? viaTop[0] : []) + dartRun(d, true, hipY), seamR = [topR] + (viaTop.count > 1 ? viaTop[1] : []) + dartRun(d, false, hipY)
        let p = c.pts
        return [
            makePiece("CB", try sideOf(back, topL, hip, p["BWL"]!, seamL), "Cut 2", "back", notches: [d.l]),
            makePiece("SB", try sideOf(back, topR, hip, p["sideHip"]!, seamR), "Cut 2", "back", notches: [d.r]),
        ]
    }
    static let panelSteps = [
        step("Q1", "Panel seam", "Extend the dart location to the hem."),
        step("Q2", "Cut", "Cut the panel seam from the hem to the shoulder, removing the waist and shoulder darts."),
        step("Q3", "Label", "Label CF, SF (side front), SB (side back) and CB. Allowances: neck 2/8, shoulder 4/8, armhole 4/8, side 4/8, panel 4/8, CB 6/8, hem 1 2/8 (fold the hem before cutting the side seams)."),
    ]

    /// Style 4: princess from the shoulder (style 2 with one front waist dart, cut on the dart lines).
    static func style4(_ c: Block, _ m: Measurements) throws -> StyleMake {
        let s = shoulderDart(c, m), p = c.pts, d = c.darts["front1"]!, hipY = c.bottom, hip = P(d.x!, hipY)
        let seamL = [s.M2, s.T, s.BP] + dartRun(d, true, hipY), seamR = [s.M, s.T, s.BP] + dartRun(d, false, hipY)
        let H = p["backShoulderMid"]!, bd = c.darts["back"]!
        let back = try backPanels(s.back, c, H, H, [[bd.apex], [bd.apex]])
        let pieces = back + [
            makePiece("SF", try sideOf(s.front, s.M2, hip, p["sideHipF"]!, seamL), "Cut 2", "front", notches: [d.l]),
            makePiece("CF", try sideOf(s.front, s.M, hip, p["FWL"]!, seamR), "Cut 1 on fold", "front", notches: [d.r]),
        ]
        return StyleMake(pieces: pieces, steps: bodySteps(s.w, m) + panelSteps, allowances: ALLOWANCES)
    }

    /// Style 5: princess from the armhole.
    static func style5(_ c: Block, _ m: Measurements) throws -> StyleMake {
        let s = shoulderDart(c, m), p = c.pts, d = c.darts["front1"]!, hipY = c.bottom, hip = P(d.x!, hipY)
        // front: the shoulder dart tip to the front chest, 2/8 squared up at its halfway, curved
        let FC = p["FC"]!, upY = midP(FC, s.T).y
        let curve = smooth([FC, squareOff(FC, s.T, 2.0 / 8) { $0.y > upY }, s.T])
        let seamL = curve + [s.BP] + dartRun(d, true, hipY), seamR = curve + [s.BP] + dartRun(d, false, hipY)
        let sf = try sideOf(s.front, FC, hip, p["sideHipF"]!, seamL)
        let raw = try sideOf(s.front, FC, hip, p["FWL"]!, seamR)
        // close the shoulder dart permanently: the part from the front chest to the dart and the curve turn about the bust point
        let iM2 = nearestIndex(raw, s.M2)
        var back1 = -1
        for (j, q) in raw.reversed().enumerated() where dist(q.pt, s.BP) < 1e-6 { back1 = j; break }
        let iBP = raw.count - 1 - back1
        let cf = dedupeT(raw.indices.map { i in i <= iM2 || i > iBP ? turnT(raw[i], s.BP, -s.ang) : raw[i] })
        // back: both dart legs at the bust line to the back chest, 1/8 squared left at halfway, curved
        let bd = c.darts["back"]!, by = c.summary["bustY"]!
        let atBust = { (q: Pt) -> Pt in bd.apex.y > by ? P(bd.apex.x + (q.x - bd.apex.x) * (bd.apex.y - by) / (bd.apex.y - q.y), by) : bd.apex }
        let BC = p["BC"]!, Lb = atBust(bd.l), Rb = atBust(bd.r), leftX = midP(BC, Lb).x
        let cL = Array(smooth([BC, squareOff(BC, Lb, 1.0 / 8) { $0.x < leftX }, Lb]).dropFirst())
        let cR = Array(smooth([BC, squareOff(BC, Rb, 1.0 / 8) { $0.x < leftX }, Rb]).dropFirst())
        let back = try backPanels(s.back, c, BC, BC, [cL, cR])
        let steps = bodySteps(s.w, m) + [
            step("F1", "Front panel seam", "Extend the front dart location to the hem."),
            step("F2", "Close the shoulder dart", "Close the shoulder dart permanently. Connect the shoulder dart tip to the front chest at the armhole by a straight line; at its halfway, square up 2/8."),
            step("F3", "Armhole seam", "Curve the seam through the front chest at the armhole, the 2/8 mark and the dart tip."),
            step("F4", "Cut the front", "Cut the curved panel seam, remove the waist dart and cut down to the hem. Label CF and SF."),
            step("B1", "Back panel seam", "Extend the back dart location to the hem."),
            step("B2", "Back chest", "Connect both dart openings along the bust line to the back chest at the armhole with a straight line."),
            step("B3", "Shape", "At halfway, square left 1/8."),
            step("B4", "Curve", "Curve through the back chest at the armhole, the 1/8 mark and the dart opening."),
            step("B5", "Cut the back", "Cut, remove the waist dart and cut down. Label SB and CB. Allowances as style 4."),
        ]
        return StyleMake(pieces: back + [makePiece("SF", sf, "Cut 2", "front", notches: [d.l]), makePiece("CF", cf, "Cut 1 on fold", "front", notches: [d.r])],
                         steps: steps, allowances: ALLOWANCES)
    }

    /// The moves of each bodice style of js/styles/bodice.js.
    static func make(_ id: String, _ c: Block, _ m: Measurements) throws -> StyleMake? {
        switch id {
        case "bodice-shoulder-dart": return style2(c, m)
        case "bodice-side-dart": return try style3(c, m)
        case "bodice-princess-shoulder": return try style4(c, m)
        case "bodice-princess-armhole": return try style5(c, m)
        default: return nil
        }
    }
}
