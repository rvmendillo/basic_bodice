// The saved profile: one JSON file in Application Support, written with complete file protection
// (unreadable while the device is locked). Nothing leaves the device.
import Foundation
import BodiceKit
import FaceKit

struct Profile: Codable, Equatable {
    var name: String
    var measurements: Measurements
    var garment: Garment
    var options: DraftOptions
    /// The chosen block or style (story 9.6); nil in a profile saved before the styles (then the garment's block).
    var style: String? = nil
    /// The 3D person's look (story 9.7); nil in a profile saved before it (then the default look).
    var look: Look? = nil
}

struct ProfileStore {
    let url: URL

    init(directory: URL? = nil) {
        let dir = directory ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        url = dir.appendingPathComponent("profile.json")
    }

    func load() -> Profile? {
        guard let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(Profile.self, from: data)
    }

    func save(_ p: Profile) {
        do {
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            let data = try JSONEncoder().encode(p)
            try data.write(to: url, options: [.atomic, .completeFileProtection])
        } catch {
            // A failed save keeps the draft on screen; the next change tries again.
        }
    }
}
