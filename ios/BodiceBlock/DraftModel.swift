// The app's state: the measurement fields as typed, the chosen style (a block, or a style of the library), the options,
// and the drafted block or style (or the engine's error).
import Observation
import BodiceKit
import FaceKit

@MainActor @Observable
final class DraftModel {
    /// The text of each field, as the student typed it ("35 4/8", "90 cm"); a style's own fields too (empty: its default).
    var text: [String: String]
    /// The chosen style: "bodice-basic" or "skirt-basic" (the blocks), or a style of the library (story 9.6).
    private(set) var styleId = "bodice-basic"
    var options = DraftOptions()
    var profileName = "Me"
    private(set) var block: Block?
    /// The drafted style (nil for a block): its pieces, allowances and first step.
    private(set) var styled: StyledDraft?
    private(set) var error: String?
    /// The 3D person's look: body, hairstyle, colours and face weights (story 9.7).
    private(set) var look = DEFAULT_LOOK

    @ObservationIgnored let store: ProfileStore
    /// The last measurements that parsed: a field typed invalid keeps its saved value in the profile.
    @ObservationIgnored private var lastGood = Measurements()

    init(store: ProfileStore) {
        self.store = store
        let saved = store.load()
        let m = saved?.measurements ?? .defaults
        lastGood = m
        var t = Dictionary(uniqueKeysWithValues: FIELDS.map { ($0.key, fmt(m[$0.key], 16)) })
        for (k, v) in m.extra ?? [:] { t[k] = fmt(v, 16) }
        text = t
        if let saved {
            styleId = saved.style.flatMap { Styles.byId($0)?.id } ?? (saved.garment == .skirt ? "skirt-basic" : "bodice-basic")
            options = saved.options
            profileName = saved.name
            look = saved.look?.cleaned() ?? DEFAULT_LOOK
        }
        redraft()
    }

    /// The chosen style's entry in the library.
    var style: StyleInfo { Styles.byId(styleId) ?? Styles.all[0] }
    /// The garment of the chosen style's block.
    var garment: Garment { style.family == "skirt" || style.family == "pants" ? .skirt : style.blazer ? .blazer : .bodice }

    /// Choose a block or a style, and draft it.
    func choose(_ id: String) {
        guard Styles.byId(id) != nil, id != styleId else { return }
        styleId = id
        redraft()
    }

    /// Inches of a field, or nil when the text is not a measurement.
    func value(_ key: String) -> Double? { parseInches(text[key] ?? "") }
    /// A style's own field left empty: its default is used.
    func isEmpty(_ key: String) -> Bool { (text[key] ?? "").trimmingCharacters(in: .whitespaces).isEmpty }

    /// The fields that do not parse: the garment's, and a style's own fields that are typed but not a measurement.
    var invalidFields: [String] {
        fieldsFor(garment, both: style.bodice).map(\.key).filter { value($0) == nil } + style.fields.map(\.key).filter { !isEmpty($0) && value($0) == nil }
    }

    func redraft() {
        guard invalidFields.isEmpty else {
            block = nil; styled = nil
            error = "Check the highlighted measurements."
            return
        }
        var m = lastGood
        for f in FIELDS { if let v = value(f.key) { m[f.key] = v } }
        for f in style.fields { // a style's own measurement: typed, or its default (not kept)
            if let v = value(f.key) { m[f.key] = v } else { m.extra?[f.key] = nil }
        }
        if m.extra?.isEmpty == true { m.extra = nil }
        lastGood = m
        do {
            if style.block {
                styled = nil
                block = style.family == "skirt" ? try Skirt.computeSkirt(m, options) : try Bodice.compute(m, options)
            } else {
                let d = try Styles.draft(styleId, m, options)
                styled = d
                block = d.block
            }
            error = nil
            save()
        } catch let e as DraftError {
            block = nil; styled = nil
            error = e.message
        } catch {
            block = nil; styled = nil
            self.error = error.localizedDescription
        }
    }

    /// The profile as it stands, saved (the measurements that parsed).
    private func save() {
        store.save(Profile(name: profileName, measurements: lastGood, garment: garment == .skirt ? .skirt : .bodice, options: options, style: styleId, look: look))
    }

    /// Change the 3D person's look and keep it with the profile.
    func setLook(_ l: Look) {
        look = l.cleaned()
        save()
    }

    /// The measurements the 3D body is shaped to (inches): bust, waist, hip and back waist length, as typed when they parse.
    var bodyMeasurements: [String: Double] {
        Dictionary(uniqueKeysWithValues: SHAPED.map { ($0, value($0) ?? lastGood[$0]) })
    }

    /// The title of exports: the block's or the style's name, and the profile.
    var title: String {
        let name = style.block ? (garment == .skirt ? "Basic Skirt Block" : "Basic Bodice Block") : style.name
        return "\(name) - \(profileName)"
    }

    /// A file name for exports: "bodice-me", "skirt-me", or the style's id ("skirt-pencil-me").
    var fileStem: String {
        let name = profileName.lowercased().filter { $0.isLetter || $0.isNumber }
        return "\(style.block ? garment.rawValue : styleId)-\(name.isEmpty ? "block" : name)"
    }
}
