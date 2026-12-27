// Shared types: points, measurements, steps and the drafted block (the shape of compute()'s result in js/calc.js).
import Foundation

/// A point in inches: x to the right (CB at 0), y upward (Waist at 0).
public struct Pt: Equatable, Hashable, Codable, Sendable {
    public var x: Double
    public var y: Double
    public init(_ x: Double, _ y: Double) { self.x = x; self.y = y }
}

@inlinable func P(_ x: Double, _ y: Double) -> Pt { Pt(x, y) }
func add(_ a: Pt, _ b: Pt) -> Pt { P(a.x + b.x, a.y + b.y) }
func sub(_ a: Pt, _ b: Pt) -> Pt { P(a.x - b.x, a.y - b.y) }
func mul(_ a: Pt, _ k: Double) -> Pt { P(a.x * k, a.y * k) }
func len(_ a: Pt) -> Double { hypot(a.x, a.y) }
func unit(_ a: Pt) -> Pt { mul(a, 1 / len(a)) }
func mid(_ a: Pt, _ b: Pt) -> Pt { P((a.x + b.x) / 2, (a.y + b.y) / 2) }
func dist(_ a: Pt, _ b: Pt) -> Double { len(sub(a, b)) }

/// JavaScript `Math.sign`.
func jsSign(_ v: Double) -> Double { v > 0 ? 1 : v < 0 ? -1 : v }

/// An error the engine reports to the student (the same message as the web app).
public struct DraftError: Error, Equatable, LocalizedError, Sendable {
    public let message: String
    public init(_ message: String) { self.message = message }
    public var errorDescription: String? { message }
}

/// The measurements, inches.
public struct Measurements: Codable, Equatable, Sendable {
    public var bust = 35.5
    public var waist = 28.0
    public var hip = 37.5
    public var frontWaistLength = 13.0
    public var backWaistLength = 14.25
    public var neckline = 15.5
    public var bustPoint = 9.5
    public var bustDistance = 7.0
    public var shoulderLength = 4.75
    public var frontChest = 13.0
    public var backChest = 14.0
    public var waistHipLevel = 8.5
    public var skirtLength = 22.0

    /// The class notes' size 8 (js/calc.js DEFAULTS).
    public static let defaults = Measurements()
    public init() {}

    /// Computed (key paths are not Sendable in Swift 6, so they are not stored in a static).
    public static var keyPaths: [String: WritableKeyPath<Measurements, Double>] { [
        "bust": \.bust, "waist": \.waist, "hip": \.hip, "frontWaistLength": \.frontWaistLength,
        "backWaistLength": \.backWaistLength, "neckline": \.neckline, "bustPoint": \.bustPoint,
        "bustDistance": \.bustDistance, "shoulderLength": \.shoulderLength, "frontChest": \.frontChest,
        "backChest": \.backChest, "waistHipLevel": \.waistHipLevel, "skirtLength": \.skirtLength,
    ] }
    /// A style's own measurements (floor length, godet notch, riser, …) by key (story 9.6). Optional, so profiles saved
    /// before the styles still open.
    public var extra: [String: Double]? = nil

    public subscript(key: String) -> Double {
        get { Measurements.keyPaths[key].map { self[keyPath: $0] } ?? extra?[key] ?? .nan }
        set {
            if let kp = Measurements.keyPaths[key] { self[keyPath: kp] = newValue } else { extra = (extra ?? [:]).merging([key: newValue]) { $1 } }
        }
    }
    /// A measurement if it is set: a style's own measurement may not be (then the style uses its default, as js `m[k] ?? d`).
    public func value(_ key: String) -> Double? { Measurements.keyPaths[key].map { self[keyPath: $0] } ?? extra?[key] }
}

public enum Garment: String, Codable, CaseIterable, Sendable { case bodice, skirt, blazer }

/// The fields: key and label, in form order (js/calc.js FIELDS).
public let FIELDS: [(key: String, label: String)] = [
    ("bust", "Bust"), ("waist", "Waist"), ("hip", "Hip (H2)"), ("frontWaistLength", "Front Waist Length"),
    ("backWaistLength", "Back Waist Length"), ("neckline", "Neckline"), ("bustPoint", "Bust Point"),
    ("bustDistance", "Bust Distance"), ("shoulderLength", "Shoulder Length"), ("frontChest", "Front Chest"),
    ("backChest", "Back Chest"), ("waistHipLevel", "Waist-Hip Level"), ("skirtLength", "Skirt Length"),
]
public let SKIRT_KEYS = ["waist", "hip", "bustDistance", "waistHipLevel", "skirtLength"]
public let BODICE_FIELDS = FIELDS.filter { $0.key != "skirtLength" }
public let SKIRT_FIELDS = FIELDS.filter { SKIRT_KEYS.contains($0.key) }
/// The measurements Measure shows: a skirt's, a bodice's, or all of them (`both`: a jumpsuit, story 10.8).
public func fieldsFor(_ g: Garment, both: Bool = false) -> [(key: String, label: String)] { both ? FIELDS : g == .skirt ? SKIRT_FIELDS : BODICE_FIELDS }

/// Gap between the front and back pieces, inches.
public let GAP = 3.0
/// Seam allowance choices, inches (0 = net pattern).
public let SEAMS: [Double] = [0, 0.375, 0.5, 0.625]

/// Drafting options: fractions in eighths or sixteenths, pattern 1 (two front darts) or 2 (one), seam allowance, curves.
public struct DraftOptions: Codable, Equatable, Sendable {
    public var den: Int = 8
    public var pattern: Int = 1
    public var seam: Double = 0
    public var curves: Curves = Curves()
    public init(den: Int = 8, pattern: Int = 1, seam: Double = 0, curves: Curves = Curves()) {
        self.den = den; self.pattern = pattern; self.seam = seam; self.curves = curves
    }
}

/// Curve settings (js/calc.js CURVE_DEFAULTS); out-of-range values fall back to the standard.
public struct Curves: Codable, Equatable, Sendable {
    public var armBack = 1.25, armFront = 1.0, armTension = 1.0 / 3, neck = 0.552, hip = 0.45
    public init() {}
    static var ranges: [(WritableKeyPath<Curves, Double>, Double, Double)] { [
        (\.armBack, 0.25, 3), (\.armFront, 0.25, 3), (\.armTension, 0.15, 0.6), (\.neck, 0.3, 0.9), (\.hip, 0.2, 0.8),
    ] }
    /// js `cleanCurves`.
    public func cleaned() -> Curves {
        var out = Curves()
        for (kp, lo, hi) in Curves.ranges where self[keyPath: kp].isFinite && self[keyPath: kp] >= lo && self[keyPath: kp] <= hi {
            out[keyPath: kp] = self[keyPath: kp]
        }
        return out
    }
}

/// One calculation line of a step.
public struct StepLine: Equatable, Sendable {
    public let label: String
    public let formula: String
    public let value: Double?
    public let display: String
    public let extra: String?
}

/// One drafting step: number ("4a", "WB1", "C"), title, the notes' text and its calculations.
public struct Step: Equatable, Sendable, Identifiable {
    public let n: String
    public let title: String
    public let text: String
    public let lines: [StepLine]
    public var id: String { n }
}

/// A dart below the waist (js `lowerDart`).
public struct LowerDart: Equatable, Sendable {
    public var l: Pt, r: Pt, tip: Pt
    public var intake: Double, len: Double
}

/// A dart: waist points l and r, the apex (point), its x, an optional base and the dart below the waist.
public struct Dart: Equatable, Sendable {
    public var l: Pt, r: Pt, apex: Pt
    public var x: Double?
    public var base: Pt?
    public var lower: LowerDart?
    public init(l: Pt, r: Pt, apex: Pt, x: Double? = nil, base: Pt? = nil, lower: LowerDart? = nil) {
        self.l = l; self.r = r; self.apex = apex; self.x = x; self.base = base; self.lower = lower
    }
}

/// The underarm side length from a side seam: its top, the 3/8 guide and the armhole mark.
public struct USL: Equatable, Sendable {
    public var top: Pt, guide: Pt
    public var arm: ArmMark
}
public struct ArmMark: Equatable, Sendable { public var corner: Pt, mark: Pt, used: Double }

/// The skirt's waist band.
public struct Band: Equatable, Sendable { public var len: Double, w: Double, top: Double, notches: [Double] }

/// A drafted block: bodice (compute) or skirt (computeSkirt).
public struct Block: Sendable {
    public var garment: Garment
    public var steps: [Step]
    /// Named points (js `pts`; null points are absent).
    public var pts: [String: Pt]
    /// Named darts (bodice: back, front1, front2; skirt: back, back0, front1, front2, front1_0, front2_0).
    public var darts: [String: Dart]
    /// Bodice geometry at earlier steps (js `stages`).
    public var stageDarts: [String: Dart] = [:]
    public var stagePts: [String: Pt] = [:]
    public var stageUSL: [String: USL] = [:]
    /// Measurement table: row -> column -> value (bust/waist/hip: exact, plus1, half, quarter, F, B).
    public var table: [String: [String: Double]]
    public var summary: [String: Double]
    public var dartRowLabel: String?
    public var band: Band?
    public var den: Int
    public var pattern: Int
    public var removeSecondDart: Bool
    public var curves: Curves
    public var seam: Double
    public var gap: Double
    public var width: Double, top: Double, bottom: Double
    /// The blazer block's own parts (js computeBlazer: arms, edges, x); nil for the bodice and the skirt.
    public var blazer: BlazerParts? = nil

    public func pt(_ k: String) -> Pt { pts[k]! }
}

/// An edge of a piece outline: its points and its kind (the sewing allowance it takes).
public struct EdgeRun: Equatable, Sendable {
    public var pts: [Pt]
    public var kind: String
}
/// What only the blazer block has (js computeBlazer): its armholes, its outline edges, and the measurements with the
/// blazer's ease (`x`).
public struct BlazerParts: Sendable {
    public var armFront: [Seg], armBack: [Seg]
    public var back: [EdgeRun], front: [EdgeRun]
    public var x: [String: Double]
    public var fslY: Double, bslY: Double
}
