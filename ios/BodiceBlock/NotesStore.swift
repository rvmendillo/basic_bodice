// The class notes in the native app (story 9.2): the encrypted files from the site, kept here for offline use (only
// ciphertext, with complete file protection), opened with this app's Face ID key once it is approved on the web. The
// notes' key and the opened notes are kept in memory only, and dropped when the app leaves the foreground.
import Foundation
import Observation
import CryptoKit
import NotesKit

@MainActor @Observable final class NotesStore {
    enum Phase: Equatable { case new, asked, closed, open, failed(String) }

    private(set) var phase: Phase = DeviceKey.isRegistered ? .closed : .new
    private(set) var items: [NoteItem] = []
    private(set) var busy = false
    var code: String? { DeviceKey.savedCode }

    static let site = URL(string: "https://rvmendillo.github.io/basic_bodice/notes/")!
    static let notApproved = "This app is not approved (or no longer): approve its request code on an approved device (Class notes › Approve a registration), publish it, then try again."

    func register(name: String, owner: String) {
        do { _ = try DeviceKey.register(name: name, owner: owner); phase = .asked } catch { phase = .failed(error.localizedDescription) }
    }

    func open() async {
        busy = true
        defer { busy = false }
        do {
            let users = try UsersFile(await fetch("users.enc.json"))
            let (id, dev) = DeviceKey.ids()
            guard let entry = users.entry(cred: id, dev: dev) else { items = []; phase = .failed(Self.notApproved); return }
            let raw = try await DeviceKey.openEntry(entry, users: users, reason: "Open the class notes")
            items = try Vault.openPart(await fetch(users.parts["notes"] ?? "notes.enc.json"), name: "notes", master: SymmetricKey(data: raw))
            phase = .open
        } catch DeviceKeyError.faceIdChanged {
            items = []; phase = .failed(DeviceKeyError.faceIdChanged.localizedDescription)
        } catch NotesError.damaged {
            items = []; phase = .failed("The notes did not open: a file changed or is damaged. Refresh, or register this app again.")
        } catch let error as URLError where error.code == .notConnectedToInternet {
            phase = .failed("Connect to the internet once to load the notes.")
        } catch {
            items = []; phase = .failed("Face ID did not unlock the notes (cancelled or not recognised).")
        }
    }

    /// Make a new request (the old one expired, after 7 days): back to the registration form.
    func newRequest() { phase = .new }

    /// Drop the opened notes (the app went to the background, or Close was tapped).
    func close() {
        items = []
        if phase == .open { phase = .closed }
    }

    /// A file from the site, kept here for offline use; the copy kept here when the site cannot be reached.
    private func fetch(_ name: String) async throws -> Data {
        let local = Self.folder.appending(path: name)
        do {
            var request = URLRequest(url: Self.site.appending(path: name))
            request.cachePolicy = .reloadIgnoringLocalCacheData
            let (data, response) = try await URLSession.shared.data(for: request)
            guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
            try? data.write(to: local, options: [.atomic, .completeFileProtection])
            return data
        } catch {
            if let data = try? Data(contentsOf: local) { return data }
            throw URLError(.notConnectedToInternet)
        }
    }
    static let folder: URL = {
        let url = URL.applicationSupportDirectory.appending(path: "notes", directoryHint: .isDirectory)
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }()
}
