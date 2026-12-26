// NotesKit against the web app (story 9.2): the vectors in Vault/ were sealed by the web code
// (scripts/ios-vault-golden.mjs, made-up notes) with an entry approved for a made-up app key; tests/nativenotes.test.mjs
// opens the same files with the web code.
import XCTest
import CryptoKit
@testable import NotesKit

final class VaultTests: XCTestCase {
    struct AppKey: Decodable { let d: String; let x: String; let y: String; let id: String; let dev: String }

    func file(_ name: String) throws -> Data {
        try Data(contentsOf: try XCTUnwrap(Bundle.module.url(forResource: name, withExtension: nil, subdirectory: "Vault"), name))
    }
    func appKey() throws -> (P256.KeyAgreement.PrivateKey, AppKey) {
        let k = try JSONDecoder().decode(AppKey.self, from: file("app-key.json"))
        return (try P256.KeyAgreement.PrivateKey(rawRepresentation: try XCTUnwrap(Base64.decodeURL(k.d))), k)
    }
    func hex(_ d: Data) -> String { SHA256.hash(data: d).map { String(format: "%02x", $0) }.joined() }

    func testTheAppOpensItsEntryThenTheNotes() throws {
        let (priv, k) = try appKey()
        let users = try UsersFile(file("users.enc.json"))
        let entry = try XCTUnwrap(users.entry(cred: k.id, dev: k.dev))
        XCTAssertEqual(entry.place, "iOS app")
        XCTAssertEqual(entry.name, "Made-up iPhone app")
        let master = try Vault.openEntry(shared: priv.sharedSecretFromKeyAgreement(with: entry.approvalKey()), entry: entry, users: users)
        XCTAssertEqual(users.parts["notes"], "notes.enc.json")
        let items = try Vault.openPart(file("notes.enc.json"), name: "notes", master: master)
        let want = try XCTUnwrap((try JSONSerialization.jsonObject(with: file("expected.json")) as? [String: Any])?["items"] as? [[String: String]])
        XCTAssertEqual(items.count, want.count)
        for (it, w) in zip(items, want) {
            XCTAssertEqual(it.name, w["name"]); XCTAssertEqual(it.caption, w["caption"]); XCTAssertEqual(it.type, w["type"])
            XCTAssertEqual(hex(it.data), w["sha256"])
        }
        XCTAssertTrue(String(decoding: items[0].data, as: UTF8.self).hasPrefix("# Made-up note"))
    }

    func testAnotherKeyOpensNothing() throws {
        let (_, k) = try appKey()
        let users = try UsersFile(file("users.enc.json"))
        let entry = try XCTUnwrap(users.entry(cred: k.id, dev: k.dev))
        let other = P256.KeyAgreement.PrivateKey()
        XCTAssertThrowsError(try Vault.openEntry(shared: other.sharedSecretFromKeyAgreement(with: entry.approvalKey()), entry: entry, users: users)) {
            XCTAssertEqual($0 as? NotesError, .damaged)
        }
        XCTAssertNil(users.entry(cred: k.id, dev: "AAAAAAAAAAAAAAAAAAAAAA=="), "another device's app has no entry here")
        XCTAssertNil(users.entry(cred: "bm90LWFwcHJvdmVk", dev: k.dev), "a request never approved")
    }

    func testATamperedOrRenamedPartIsRefused() throws {
        let (priv, k) = try appKey()
        let users = try UsersFile(file("users.enc.json"))
        let entry = try XCTUnwrap(users.entry(cred: k.id, dev: k.dev))
        let master = try Vault.openEntry(shared: priv.sharedSecretFromKeyAgreement(with: entry.approvalKey()), entry: entry, users: users)
        var part = try XCTUnwrap(try JSONSerialization.jsonObject(with: file("notes.enc.json")) as? [String: Any])
        var data = try XCTUnwrap(Data(base64Encoded: try XCTUnwrap(part["data"] as? String)))
        data[data.startIndex] ^= 1
        part["data"] = data.base64EncodedString()
        XCTAssertThrowsError(try Vault.openPart(JSONSerialization.data(withJSONObject: part), name: "notes", master: master)) { XCTAssertEqual($0 as? NotesError, .damaged) }
        XCTAssertThrowsError(try Vault.openPart(file("notes.enc.json"), name: "voice", master: master), "a part cannot pass for another")
        XCTAssertThrowsError(try UsersFile(Data("{\"v\":3}".utf8))) { XCTAssertEqual($0 as? NotesError, .damaged) }
    }

    static let webSafety = "132 200" // js/faceid.js requestSafetyCode("BBREQ1.made-up")

    func testTheRequestCodeIsTheWebAppsFormat() throws {
        let key = P256.KeyAgreement.PrivateKey()
        let day = try XCTUnwrap(ISO8601DateFormatter().date(from: "2026-12-22T12:00:00Z"))
        let code = Vault.requestCode(id: "bWFkZS11cC1hcHAtaWQtMQ==", name: "  Made-up iPhone app ", owner: "Tester", publicKey: key.publicKey, dev: "bWFkZS11cC1kZXZpY2UtMQ==", at: day)
        XCTAssertTrue(code.hasPrefix("BBREQ1."))
        let body = try XCTUnwrap(try JSONSerialization.jsonObject(with: XCTUnwrap(Base64.decodeURL(String(code.dropFirst(7))))) as? [String: Any])
        XCTAssertEqual(body["v"] as? Int, 1)
        XCTAssertEqual(body["name"] as? String, "Made-up iPhone app")
        XCTAssertEqual(body["owner"] as? String, "Tester")
        XCTAssertEqual(body["at"] as? String, "2026-12-22")
        XCTAssertEqual(body["dev"] as? String, "bWFkZS11cC1kZXZpY2UtMQ==")
        XCTAssertEqual(body["place"] as? String, "iOS app")
        XCTAssertEqual(body["exp"] as? Int, Int(day.timeIntervalSince1970) + 7 * 24 * 3600, "approvable for 7 days")
        XCTAssertEqual(Vault.requestExpiry(code), day.addingTimeInterval(7 * 24 * 3600))
        XCTAssertNil(Vault.requestExpiry("hello"))
        let sas = Vault.safetyCode(code)
        XCTAssertTrue(sas.count == 7 && Array(sas)[3] == " " && sas.filter(\.isNumber).count == 6, sas)
        XCTAssertEqual(Vault.safetyCode(" \(code)\n"), Vault.safetyCode(code))
        let x = try XCTUnwrap(body["x"] as? String), y = try XCTUnwrap(body["y"] as? String)
        XCTAssertEqual(x.count, 43); XCTAssertEqual(y.count, 43)
        // the web app's own code for a made-up request (tests/nativenotes.test.mjs checks the same value)
        XCTAssertEqual(Vault.safetyCode("BBREQ1.made-up"), Self.webSafety)
        XCTAssertEqual(try Data([0x04]) + XCTUnwrap(Base64.decodeURL(x)) + XCTUnwrap(Base64.decodeURL(y)), key.publicKey.x963Representation)
    }
}

final class RequestV2Tests: XCTestCase {
    /// The web app's v2 format (js/faceid.js openRequest): base64url ids, a box only the approvers open, the signature over
    /// the fixed field array, and 7 days to approve.
    func testV2IsSignedSealedAndExpires() throws {
        let device = P256.KeyAgreement.PrivateKey(), signer = P256.Signing.PrivateKey(), approvers = P256.KeyAgreement.PrivateKey()
        let araw = approvers.publicKey.x963Representation
        let apk = (Base64.encodeURL(araw.dropFirst().prefix(32)), Base64.encodeURL(araw.suffix(32)))
        let at = Date(timeIntervalSince1970: 1_800_000_000)
        let code = try Vault.requestCodeV2(id: "bWFkZS11cC1hcHAtaWQtMQ==", dev: "bWFkZS11cC1kZXZpY2UtMQ==", publicKey: device.publicKey,
                                           name: "Made-up iPhone app", owner: "Tester", signer: signer, apk: apk, at: at)
        let o = try XCTUnwrap(try JSONSerialization.jsonObject(with: XCTUnwrap(Base64.decodeURL(String(code.dropFirst(7))))) as? [String: Any])
        XCTAssertEqual(o["v"] as? Int, 2)
        XCTAssertEqual(o["id"] as? String, "bWFkZS11cC1hcHAtaWQtMQ", "base64url")
        XCTAssertEqual(o["exp"] as? Int, 1_800_000_000 + 7 * 24 * 3600)
        let plain = String(data: try JSONSerialization.data(withJSONObject: o), encoding: .utf8) ?? ""
        XCTAssertFalse(code.contains("Tester") || plain.contains("Tester"), "the owner is sealed")
        let s = { (k: String) in o[k] as? String ?? "" }, sk = o["sk"] as? [String: String] ?? [:], epk = o["epk"] as? [String: String] ?? [:]
        let fields: [Any] = [2, s("id"), s("dev"), s("x"), s("y"), sk["x"]!, sk["y"]!, epk["x"]!, epk["y"]!, s("iv"), s("box"), o["ts"]!, o["exp"]!]
        let signed = try JSONSerialization.data(withJSONObject: fields, options: [.withoutEscapingSlashes])
        let sig = try P256.Signing.ECDSASignature(rawRepresentation: XCTUnwrap(Base64.decodeURL(s("sig"))))
        XCTAssertTrue(signer.publicKey.isValidSignature(sig, for: signed))
        // the approvers open the box
        let eph = try P256.KeyAgreement.PublicKey(x963Representation: Data([0x04]) + XCTUnwrap(Base64.decodeURL(epk["x"]!)) + XCTUnwrap(Base64.decodeURL(epk["y"]!)))
        let ikm = try approvers.sharedSecretFromKeyAgreement(with: eph).withUnsafeBytes { SymmetricKey(data: Data($0)) }
        let key = HKDF<SHA256>.deriveKey(inputKeyMaterial: ikm, salt: Data(count: 32), info: Data("Basic Bodice Block request v2".utf8), outputByteCount: 32)
        let box = try XCTUnwrap(Base64.decodeURL(s("box")))
        let sealed = try AES.GCM.SealedBox(nonce: AES.GCM.Nonce(data: XCTUnwrap(Base64.decodeURL(s("iv")))), ciphertext: box.dropLast(16), tag: box.suffix(16))
        let meta = try XCTUnwrap(try JSONSerialization.jsonObject(with: AES.GCM.open(sealed, using: key, authenticating: Data("\(s("id")).\(s("dev")).\(o["ts"]!)".utf8))) as? [String: String])
        XCTAssertEqual(meta["name"], "Made-up iPhone app"); XCTAssertEqual(meta["owner"], "Tester"); XCTAssertEqual(meta["place"], "iOS app")
        XCTAssertEqual(Vault.requestExpiry(code), at.addingTimeInterval(7 * 24 * 3600))
    }
}
