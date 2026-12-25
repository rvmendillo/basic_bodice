// The clients saved on this iPhone: one JSON file in Application Support, written with complete file protection
// (unreadable while the device is locked). Nothing leaves the device. The app kept one profile before 1.5.0
// (profile.json): it becomes the first client.
import Foundation
import BodiceKit
import FaceKit

struct Profile: Codable, Equatable, Identifiable {
    var id = FaceStore.record
    var name: String
    var measurements: Measurements
    var garment: Garment
    var options: DraftOptions
    /// The chosen block or style (story 9.6); nil in a profile saved before the styles (then the garment's block).
    var style: String? = nil
    /// The 3D person's look (story 9.7); nil in a profile saved before it (then the default look).
    var look: Look? = nil
    /// The next fitting and notes.
    var client = ClientInfo()

    init(id: String = Profile.newId(), name: String, measurements: Measurements = .defaults, garment: Garment = .bodice, options: DraftOptions = DraftOptions(),
         style: String? = nil, look: Look? = nil, client: ClientInfo = ClientInfo()) {
        self.id = id; self.name = name; self.measurements = measurements; self.garment = garment; self.options = options
        self.style = style; self.look = look; self.client = client
    }
    static func newId() -> String { "p" + UUID().uuidString.lowercased() }

    enum CodingKeys: String, CodingKey { case id, name, measurements, garment, options, style, look, client }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let kept = try c.decodeIfPresent(String.self, forKey: .id) ?? FaceStore.record
        id = !kept.isEmpty && kept.count <= 40 && kept.utf8.allSatisfy { ($0 >= 97 && $0 <= 122) || ($0 >= 48 && $0 <= 57) || $0 == 45 } ? kept : Profile.newId() // it names files
        name = try c.decode(String.self, forKey: .name)
        measurements = try c.decode(Measurements.self, forKey: .measurements)
        garment = try c.decode(Garment.self, forKey: .garment)
        options = try c.decode(DraftOptions.self, forKey: .options)
        style = try c.decodeIfPresent(String.self, forKey: .style)
        look = try c.decodeIfPresent(Look.self, forKey: .look)
        client = (try c.decodeIfPresent(ClientInfo.self, forKey: .client) ?? ClientInfo()).cleaned()
    }
}

/// Every client, and the one being worked on.
struct Library: Codable, Equatable {
    var current: String
    var profiles: [Profile]

    static var empty: Library { Library(current: "", profiles: []).cleaned() }

    /// At least one client, each with its own id, and a current one that exists.
    func cleaned() -> Library {
        var used = Set<String>(), out: [Profile] = []
        for var p in profiles { if !used.insert(p.id).inserted { p.id = Profile.newId(); used.insert(p.id) }; out.append(p) }
        if out.isEmpty { out = [Profile(id: FaceStore.record, name: "Me")] }
        return Library(current: out.contains { $0.id == current } ? current : out[0].id, profiles: out)
    }
}

struct ProfileStore {
    let url: URL, oldURL: URL

    init(directory: URL? = nil) {
        let dir = directory ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        url = dir.appendingPathComponent("clients.json")
        oldURL = dir.appendingPathComponent("profile.json")
    }

    /// The clients, and whether they are the ones kept here (not a fresh start, nor one after a damaged file); nil when they
    /// are there but cannot be read yet (the iPhone is locked).
    func load() -> (library: Library, kept: Bool)? {
        let files = FileManager.default
        if files.fileExists(atPath: url.path) {
            guard let data = try? Data(contentsOf: url) else { return nil }
            if let l = try? JSONDecoder().decode(Library.self, from: data) { return (l.cleaned(), true) }
            keepAside(url)
            return (.empty, false)
        }
        if files.fileExists(atPath: oldURL.path) {
            guard let data = try? Data(contentsOf: oldURL) else { return nil }
            if let p = try? JSONDecoder().decode(Profile.self, from: data) { return (Library(current: p.id, profiles: [p]), true) }
            keepAside(oldURL)
        }
        return (.empty, false)
    }
    /// A damaged file is never written over: "clients.json" becomes "clients-damaged.json".
    private func keepAside(_ file: URL) {
        let aside = file.deletingPathExtension().path + "-damaged.json"
        try? FileManager.default.removeItem(atPath: aside)
        try? FileManager.default.moveItem(atPath: file.path, toPath: aside)
    }

    func save(_ l: Library) {
        do {
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            try JSONEncoder().encode(l).write(to: url, options: [.atomic, .completeFileProtection])
            try? FileManager.default.removeItem(at: oldURL) // now the first client: a deleted client leaves nothing behind
        } catch {
            // A failed save keeps the draft on screen; the next change tries again.
        }
    }
}
