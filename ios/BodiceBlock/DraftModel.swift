// The app's state: the measurement fields as typed, the chosen style (a block, or a style of the library), the options,
// and the drafted block or style (or the engine's error).
import Foundation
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

    /// Every client, and the id of the one on screen.
    private(set) var profiles: [Profile]
    private(set) var current: String
    /// A client just deleted, for Undo: its place and profile.
    private(set) var deleted: (index: Int, profile: Profile)?

    @ObservationIgnored let store: ProfileStore
    /// The last measurements that parsed: a field typed invalid keeps its saved value in the profile.
    @ObservationIgnored private var lastGood = Measurements()

    init(store: ProfileStore) {
        self.store = store
        let read = store.load(), library = read?.library ?? Library.empty
        unread = read == nil
        if read?.kept == true { FaceStore.keepOnly(Set(library.profiles.map(\.id))) } // a client deleted just before the app closed
        profiles = library.profiles
        current = library.current
        text = [:]
        show(library.profiles.first { $0.id == library.current } ?? library.profiles[0])
    }

    /// The clients could not be read (the iPhone was locked): nothing is saved over them, and they are read again when the
    /// app is on screen.
    @ObservationIgnored private var unread = false
    func readAgain() {
        guard unread, let library = store.load()?.library else { return }
        unread = false
        profiles = library.profiles
        show(library.profiles.first { $0.id == library.current } ?? library.profiles[0])
    }

    /// Show a client: their measurements, style, options and look.
    private func show(_ p: Profile) {
        current = p.id
        lastGood = p.measurements
        text = Self.texts(p.measurements)
        styleId = p.style.flatMap { Styles.byId($0)?.id } ?? (p.garment == .skirt ? "skirt-basic" : "bodice-basic")
        options = p.options
        profileName = p.name
        look = p.look?.cleaned() ?? DEFAULT_LOOK
        redraft()
    }
    private static func texts(_ m: Measurements) -> [String: String] {
        var t = Dictionary(uniqueKeysWithValues: FIELDS.map { ($0.key, fmt(m[$0.key], 16)) })
        for (k, v) in m.extra ?? [:] { t[k] = fmt(v, 16) }
        return t
    }

    // MARK: clients

    var client: Profile { profiles.first { $0.id == current } ?? profiles[0] }
    /// The clients in the web's order: the next fitting first, then by name.
    func ordered(today: String) -> [Profile] {
        clientOrder(profiles.map { (name: $0.name, fitting: $0.client.fitting) }, today: today).map { profiles[$0] }
    }

    func switchTo(_ id: String) {
        guard id != current, let p = profiles.first(where: { $0.id == id }) else { return }
        save()
        show(p)
    }
    /// A new client, made the current one; its name made unique.
    func add(_ p: Profile) {
        save()
        var q = p
        q.name = uniqueName(p.name, profiles.map(\.name))
        profiles.append(q)
        show(q)
        save()
    }
    func addNew() { add(Profile(name: "New profile", options: DraftOptions(pattern: 2))) }
    func duplicate() {
        let c = client
        add(Profile(name: "\(c.name) copy", measurements: lastGood, garment: c.garment, options: options, style: styleId, look: look))
    }
    func add(_ s: SharedProfile) {
        add(Profile(name: s.name, measurements: s.measurements, garment: s.skirt ? .skirt : .bodice,
                    options: DraftOptions(den: s.den, pattern: s.removeSecondDart ? 2 : 1, curves: s.curves), style: s.style.isEmpty ? nil : s.style))
    }
    /// Delete a client (never the last). Their face goes when Undo is no longer offered (`forgetDeleted`).
    func delete(_ id: String) {
        guard profiles.count > 1, let i = profiles.firstIndex(where: { $0.id == id }) else { return }
        save()
        forgetDeleted()
        deleted = (i, profiles.remove(at: i))
        if id == current { show(profiles[min(i, profiles.count - 1)]) }
        save()
    }
    func undoDelete() {
        guard let d = deleted else { return }
        deleted = nil
        profiles.insert(d.profile, at: min(d.index, profiles.count))
        save()
        switchTo(d.profile.id)
    }
    func forgetDeleted() {
        if let d = deleted { FaceStore.delete(d.profile.id) }
        deleted = nil
    }
    /// A client's next fitting and notes.
    func setClient(_ id: String, _ c: ClientInfo) {
        guard let i = profiles.firstIndex(where: { $0.id == id }) else { return }
        profiles[i].client = c.cleaned()
        save()
    }
    /// A link that opens these measurements in the web app, or in this one.
    var shareURL: URL? {
        MeasureLink.url(SharedProfile(name: client.name, measurements: lastGood, den: options.den, removeSecondDart: options.pattern == 2,
                                    skirt: garment == .skirt, style: style.block ? "" : styleId, curves: options.curves))
    }
    /// The class sample's values, back in this client.
    func resetToSample() {
        lastGood = .defaults
        text = Self.texts(.defaults)
        redraft()
    }

    /// The chosen style's entry in the library.
    var style: StyleInfo { Styles.byId(styleId) ?? Styles.all[0] }
    /// The garment of the chosen style's block.
    var garment: Garment { style.family == "skirt" ? .skirt : style.blazer ? .blazer : .bodice }

    /// Choose a block or a style, and draft it.
    func choose(_ id: String) {
        guard Styles.byId(id) != nil, id != styleId else { return }
        styleId = id
        redraft()
    }

    /// Inches of a field, or nil when the text is not a measurement.
    func value(_ key: String) -> Double? { parseInches(text[key] ?? "").flatMap { validMeasurement($0) ? $0 : nil } } // 1 to 120 inches, as the web
    /// A style's own field left empty: its default is used.
    func isEmpty(_ key: String) -> Bool { (text[key] ?? "").trimmingCharacters(in: .whitespaces).isEmpty }

    /// The fields that do not parse: the garment's, and a style's own fields that are typed but not a measurement.
    var invalidFields: [String] {
        fieldsFor(garment).map(\.key).filter { value($0) == nil } + style.fields.map(\.key).filter { !isEmpty($0) && value($0) == nil }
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
        if let i = profiles.firstIndex(where: { $0.id == current }) {
            let p = profiles[i]
            profiles[i] = Profile(id: p.id, name: cleanName(profileName, p.name), measurements: lastGood, garment: garment == .skirt ? .skirt : .bodice,
                                  options: options, style: styleId, look: look, client: p.client)
        }
        if unread { return }
        store.save(Library(current: current, profiles: profiles))
    }

    /// The name as typed, kept at once, also while a measurement is wrong; an empty one keeps the last name.
    func rename() { save() }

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
        return "\(name) - \(cleanName(profileName, client.name))"
    }

    /// A file name for exports: "bodice-me", "skirt-me", or the style's id ("skirt-pencil-me").
    var fileStem: String {
        let name = cleanName(profileName, client.name).lowercased().filter { $0.isLetter || $0.isNumber }
        return "\(style.block ? garment.rawValue : styleId)-\(name.isEmpty ? "block" : name)"
    }
}
