// The app's state: the measurement fields as typed, the options, and the drafted block (or the engine's error).
import Observation
import BodiceKit

@MainActor @Observable
final class DraftModel {
    /// The text of each field, as the student typed it ("35 4/8", "90 cm").
    var text: [String: String]
    var garment: Garment = .bodice
    var options = DraftOptions()
    var profileName = "Me"
    private(set) var block: Block?
    private(set) var error: String?

    @ObservationIgnored let store: ProfileStore
    /// The last measurements that parsed: a field typed invalid keeps its saved value in the profile.
    @ObservationIgnored private var lastGood = Measurements()

    init(store: ProfileStore) {
        self.store = store
        let saved = store.load()
        let m = saved?.measurements ?? .defaults
        lastGood = m
        text = Dictionary(uniqueKeysWithValues: FIELDS.map { ($0.key, fmt(m[$0.key], 16)) })
        if let saved {
            garment = saved.garment
            options = saved.options
            profileName = saved.name
        }
        redraft()
    }

    /// Inches of a field, or nil when the text is not a measurement.
    func value(_ key: String) -> Double? { parseInches(text[key] ?? "") }

    /// The fields of the current garment that do not parse.
    var invalidFields: [String] { fieldsFor(garment).map(\.key).filter { value($0) == nil } }

    func redraft() {
        guard invalidFields.isEmpty else {
            block = nil
            error = "Check the highlighted measurements."
            return
        }
        var m = lastGood
        for f in FIELDS { if let v = value(f.key) { m[f.key] = v } }
        lastGood = m
        do {
            block = garment == .skirt ? try Skirt.computeSkirt(m, options) : try Bodice.compute(m, options)
            error = nil
            store.save(Profile(name: profileName, measurements: m, garment: garment, options: options))
        } catch let e as DraftError {
            block = nil
            error = e.message
        } catch {
            block = nil
            self.error = error.localizedDescription
        }
    }

    /// A file name for exports: "bodice-me" / "skirt-me".
    var fileStem: String {
        let name = profileName.lowercased().filter { $0.isLetter || $0.isNumber }
        return "\(garment.rawValue)-\(name.isEmpty ? "block" : name)"
    }
}
