// The clients kept on this iPhone (native 1.5.0): the one profile of older versions becomes the first client; add, copy,
// share, delete and Undo; a locked iPhone's clients are never written over.
import XCTest
import BodiceKit
import FaceKit
@testable import BodiceBlock

@MainActor
final class ClientsTests: XCTestCase {
    private func folder() throws -> URL {
        let d = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }

    func testTheOldProfileBecomesTheFirstClient() throws {
        let dir = try folder()
        var m = Measurements(); m.bust = 40
        let old: [String: Any] = ["name": "Ana", "garment": "skirt", "measurements": try JSONSerialization.jsonObject(with: JSONEncoder().encode(m)),
                                  "options": try JSONSerialization.jsonObject(with: JSONEncoder().encode(DraftOptions(den: 16)))]
        try JSONSerialization.data(withJSONObject: old).write(to: dir.appendingPathComponent("profile.json"))
        let model = DraftModel(store: ProfileStore(directory: dir))
        XCTAssertEqual(model.profiles.count, 1)
        XCTAssertEqual(model.current, FaceStore.record, "their matched face is still theirs")
        XCTAssertEqual(model.profileName, "Ana"); XCTAssertEqual(model.styleId, "skirt-basic"); XCTAssertEqual(model.options.den, 16)
        XCTAssertEqual(model.client.measurements.bust, 40)
        model.redraft()
        XCTAssertFalse(FileManager.default.fileExists(atPath: dir.appendingPathComponent("profile.json").path), "the old file goes once the clients are saved")
        XCTAssertEqual(DraftModel(store: ProfileStore(directory: dir)).client.measurements.bust, 40)
    }

    func testAddCopyShareDeleteAndUndo() throws {
        let dir = try folder(), model = DraftModel(store: ProfileStore(directory: dir))
        model.text["bust"] = "38"; model.redraft()
        let first = model.current
        model.duplicate()
        XCTAssertNotEqual(model.current, first); XCTAssertEqual(model.client.name, "Me copy"); XCTAssertEqual(model.text["bust"], "38")
        model.text["bust"] = "300"; model.redraft()
        XCTAssertNotNil(model.error, "over 120 inches is refused")
        model.text["bust"] = "41"; model.options.curves.hip = 0.6; model.redraft()
        model.setClient(model.current, ClientInfo(fitting: "2026-12-26", notes: "Hem"))
        let shared = try XCTUnwrap(MeasureLink.read(try XCTUnwrap(model.shareURL).absoluteString))
        XCTAssertEqual(shared.measurements.bust, 41); XCTAssertEqual(shared.curves.hip, 0.6)
        model.add(shared)
        XCTAssertEqual(model.client.name, "Me copy (2)"); XCTAssertEqual(model.options.curves.hip, 0.6)
        XCTAssertEqual(model.ordered(today: "2026-12-24").first?.name, "Me copy", "the next fitting first")
        model.switchTo(first)
        XCTAssertEqual(model.text["bust"], "38", "each client keeps their own")
        model.delete(first)
        XCTAssertEqual(model.profiles.count, 2); XCTAssertNotEqual(model.current, first)
        model.undoDelete()
        XCTAssertEqual(model.current, first); XCTAssertEqual(model.profiles[0].id, first)
        let again = DraftModel(store: ProfileStore(directory: dir))
        XCTAssertEqual(again.profiles, model.profiles); XCTAssertEqual(again.current, first)
        model.resetToSample()
        XCTAssertEqual(model.client.measurements, .defaults)
    }

    func testTheLastClientStaysAndADamagedFileIsKeptAside() throws {
        let dir = try folder(), model = DraftModel(store: ProfileStore(directory: dir))
        model.delete(model.current)
        XCTAssertEqual(model.profiles.count, 1)
        let file = dir.appendingPathComponent("clients.json"), bad = Data("{".utf8)
        try bad.write(to: file)
        try FaceStore.save(layer: RGBAImage(w: 2, h: 2), exact: ExactFace(ids: [3], dx: [0.01], dz: [0.02], dy: [0]), for: "pother")
        defer { FaceStore.delete("pother") }
        XCTAssertEqual(DraftModel(store: ProfileStore(directory: dir)).profiles.count, 1)
        XCTAssertEqual(try Data(contentsOf: dir.appendingPathComponent("clients-damaged.json")), bad)
        XCTAssertTrue(FaceStore.isKept("pother"), "no face is deleted when the clients could not be read")
    }

    func testADamagedOldProfileIsKeptAsideToo() throws {
        let dir = try folder(), bad = Data("not a profile".utf8)
        try bad.write(to: dir.appendingPathComponent("profile.json"))
        let model = DraftModel(store: ProfileStore(directory: dir))
        model.redraft()
        XCTAssertEqual(try Data(contentsOf: dir.appendingPathComponent("profile-damaged.json")), bad)
    }

    func testANameIsKeptWhateverTheMeasurements() throws {
        let dir = try folder(), model = DraftModel(store: ProfileStore(directory: dir))
        model.text["bust"] = "no"; model.redraft()
        model.profileName = "  Ana   Cruz "; model.rename()
        XCTAssertEqual(DraftModel(store: ProfileStore(directory: dir)).profileName, "Ana Cruz")
        model.profileName = ""; model.rename()
        XCTAssertEqual(model.client.name, "Ana Cruz", "an empty name keeps the last one")
        XCTAssertTrue(model.title.hasSuffix(" - Ana Cruz")); XCTAssertEqual(model.fileStem, "bodice-anacruz")
    }

    /// A face stays with its own client: another one never wears it (story 9.10).
    func testAnotherClientDoesNotWearTheLastOnesFace() async throws {
        let exact = ExactFace(ids: [3], dx: [0.01], dz: [0.02], dy: [0]), layer = RGBAImage(w: 4, h: 4)
        try FaceStore.save(layer: layer, exact: exact, weights: ["nose-hump-incr": 0.5], for: "pwith")
        defer { FaceStore.delete("pwith"); FaceStore.delete("pwithout") }
        let person = PersonModel()
        let first = Task { await person.load("pwith") }
        while person.client != "pwith" { await Task.yield() } // it has begun
        await person.load("pwithout") // chosen while the files are still loading
        await first.value
        XCTAssertNil(person.loadError)
        XCTAssertEqual(person.client, "pwithout"); XCTAssertNil(person.face); XCTAssertNil(person.matched)
        await person.load("pwith")
        XCTAssertEqual(person.face?.layer, layer); XCTAssertEqual(person.matched, ["nose-hump-incr": 0.5])
        await person.load("pwithout")
        XCTAssertNil(person.face); XCTAssertNil(person.matched)
        person.forget()
        XCTAssertTrue(FaceStore.isKept("pwith"), "Delete face is the client's own")
    }

    func testClientsThatCannotBeReadYetAreNotWrittenOver() throws {
        let dir = try folder(), file = dir.appendingPathComponent("clients.json")
        try FileManager.default.createDirectory(at: file, withIntermediateDirectories: true) // there, but not readable as a file
        let store = ProfileStore(directory: dir)
        XCTAssertNil(store.load())
        let model = DraftModel(store: store)
        model.text["bust"] = "39"; model.redraft()
        try FileManager.default.removeItem(at: file)
        ProfileStore(directory: dir).save(Library(current: "p1", profiles: [Profile(id: "p1", name: "Bea")]))
        model.readAgain()
        XCTAssertEqual(model.profiles.map(\.name), ["Bea"])
    }

    func testAFittingInWords() {
        XCTAssertEqual(Fittings.text("", today: "2026-12-24"), "No fitting set")
        XCTAssertTrue(Fittings.text("2026-12-24", today: "2026-12-24").hasPrefix("Fitting today ("))
        XCTAssertTrue(Fittings.text("2026-12-25", today: "2026-12-24").hasSuffix("(in 1 day)"))
        XCTAssertTrue(Fittings.text("2026-12-01", today: "2026-12-24").hasPrefix("Last fitting "))
        XCTAssertEqual(Fittings.date("2026-12-26").map(Fittings.day), "2026-12-26")
    }

    func testFacesOfClientsNoLongerHereAreDeleted() throws {
        let exact = ExactFace(ids: [3], dx: [0.01], dz: [0.02], dy: [0]), layer = RGBAImage(w: 2, h: 2)
        try FaceStore.save(layer: layer, exact: exact, for: "pgone"); try FaceStore.save(layer: layer, exact: exact, for: "phere")
        FaceStore.keepOnly(["phere"])
        XCTAssertNil(FaceStore.load("pgone")); XCTAssertNotNil(FaceStore.load("phere"))
        FaceStore.delete("phere")
    }
}
