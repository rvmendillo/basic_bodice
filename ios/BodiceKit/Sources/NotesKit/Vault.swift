// The class notes vault (v4) in the native app (story 9.2). With no Apple Team ID the app cannot use the web passkeys,
// so it joins as its own device: a registration request in the web app's format (js/faceid.js readRequest, place
// "iOS app"), approved on the web like any device. Its entry is opened with a key agreement: ECDH P-256 with the
// approval's key ("epk"), HKDF-SHA-256 as js/faceid.js `wrapping` (salt: 32 zero bytes, info: PRF_INPUT), AES-GCM: the
// master key. Each part is under HKDF(master, "Basic Bodice Block notes part v4: <name>") with its name as additional
// data (js/vault.js partKey, openPart). Test vectors: Tests/NotesKitTests/Vault (scripts/ios-vault-golden.mjs, made up).
import Foundation
import CryptoKit

/// Why the notes did not open.
public enum NotesError: Error, Equatable, Sendable {
    /// The users file has no entry for this app (not approved yet, or removed).
    case notApproved
    /// A file that cannot be read, or a key that does not open it (the same answer for both, as on the web).
    case damaged
}

/// One file of the notes: typed notes (Markdown) or a photo.
public struct NoteItem: Equatable, Sendable {
    public let name: String
    public let caption: String
    public let type: String
    public let data: Data
}

/// An entry of the users file that opens with a key agreement: a device approved by request (it carries "epk").
public struct RequestEntry: Equatable, Sendable {
    public let id: String
    /// The request's id: the entry's own id, or `cred` when the web gave the entry another id.
    public let cred: String
    public let name: String
    public let dev: String?
    public let place: String?
    let epk: Data // 0x04 || x || y
    let iv: Data
    let wrapped: Data

    /// The approval's public key, for the key agreement.
    public func approvalKey() throws -> P256.KeyAgreement.PublicKey {
        do { return try P256.KeyAgreement.PublicKey(x963Representation: epk) } catch { throw NotesError.damaged }
    }
}

/// The users file (notes/users.enc.json): the entries this app can use, the check, and the parts' files.
public struct UsersFile: Sendable {
    public let entries: [RequestEntry]
    /// Each part's file in notes/ (for example "notes" → "notes.enc.json").
    public let parts: [String: String]
    let checkIV: Data
    let checkData: Data
    /// The approvers' public key (1.46.0), which new requests seal their name, owner and place to; nil before it is added.
    public let apk: (x: String, y: String)?

    public init(_ json: Data) throws {
        guard let o = try? JSONDecoder().decode(UsersJSON.self, from: json), o.v == 4,
              let iv = Data(base64Encoded: o.check.iv), let data = Data(base64Encoded: o.check.data) else { throw NotesError.damaged }
        checkIV = iv; checkData = data
        apk = o.apk.flatMap { k in Base64.decodeURL(k.x)?.count == 32 && Base64.decodeURL(k.y)?.count == 32 ? (k.x, k.y) : nil }
        parts = (o.parts ?? [:]).mapValues(\.file)
        entries = o.recipients.compactMap { (r) -> RequestEntry? in
            guard r.type == "passkey", let id = r.id, let epk = r.epk, let x = Base64.decodeURL(epk.x), let y = Base64.decodeURL(epk.y),
                  x.count == 32, y.count == 32, let iv = r.iv.flatMap({ Data(base64Encoded: $0) }), let wrapped = r.wrapped.flatMap({ Data(base64Encoded: $0) })
            else { return nil }
            return RequestEntry(id: id, cred: r.cred ?? id, name: r.name ?? "", dev: r.dev, place: r.place, epk: Data([0x04]) + x + y, iv: iv, wrapped: wrapped)
        }
    }

    /// This app's entry: the request id it asked with, on this device.
    public func entry(cred: String, dev: String) -> RequestEntry? {
        entries.first { $0.cred == cred && $0.dev == dev } ?? entries.first { $0.cred == cred && $0.dev == nil }
    }
}

public enum Vault {
    static let prfInput = Data("Basic Bodice Block class notes v1".utf8)
    static let checkText = "Basic Bodice Block notes v4"
    public static let requestPrefix = "BBREQ1."
    public static let place = "iOS app"

    /// The master key from this app's entry, given the shared secret of its own key with the approval's key.
    public static func openEntry(shared: SharedSecret, entry: RequestEntry, users: UsersFile) throws -> SymmetricKey {
        let wrapping = shared.hkdfDerivedSymmetricKey(using: SHA256.self, salt: Data(count: 32), sharedInfo: prfInput, outputByteCount: 32)
        let raw = try open(entry.wrapped, iv: entry.iv, key: wrapping)
        guard raw.count == 32 else { throw NotesError.damaged }
        let master = SymmetricKey(data: raw)
        guard String(data: try open(users.checkData, iv: users.checkIV, key: master), encoding: .utf8) == checkText else { throw NotesError.damaged }
        return master
    }

    /// A part's items ("notes": typed notes and photos), opened with the master key.
    public static func openPart(_ json: Data, name: String, master: SymmetricKey) throws -> [NoteItem] {
        guard let o = try? JSONDecoder().decode(PartJSON.self, from: json), o.v == 4, o.part == name,
              let iv = Data(base64Encoded: o.iv), let data = Data(base64Encoded: o.data) else { throw NotesError.damaged }
        let key = HKDF<SHA256>.deriveKey(inputKeyMaterial: master, salt: Data(count: 32), info: Data("Basic Bodice Block notes part v4: \(name)".utf8), outputByteCount: 32)
        return try unpack(open(data, iv: iv, key: key, aad: Data(name.utf8)))
    }

    /// The registration request, in the web app's format: "BBREQ1." and base64url JSON (js/faceid.js readRequest).
    public static func requestCode(id: String, name: String, owner: String, publicKey: P256.KeyAgreement.PublicKey, dev: String, at: Date = Date()) -> String {
        let raw = publicKey.x963Representation // 0x04 || x || y
        let day = ISO8601DateFormatter.string(from: at, timeZone: TimeZone(identifier: "UTC") ?? .current, formatOptions: [.withFullDate])
        let body: [String: Any] = [
            "v": 1, "id": id, "name": clean(name), "owner": clean(owner),
            "x": Base64.encodeURL(raw.dropFirst().prefix(32)), "y": Base64.encodeURL(raw.suffix(32)),
            "at": day, "dev": dev, "place": place,
            "ts": Int(at.timeIntervalSince1970), "exp": Int(at.timeIntervalSince1970) + requestLife,
        ]
        let json = (try? JSONSerialization.data(withJSONObject: body, options: [.sortedKeys, .withoutEscapingSlashes])) ?? Data()
        return requestPrefix + Base64.encodeURL(json)
    }

    /// A version 2 request (1.46.0, the web app's js/faceid.js makeRequest): ids in base64url, the name, owner and place
    /// sealed in `box` (to the approvers' key `apk` when the users file has one, so only approved devices read them; else
    /// under a key from the request itself), dates, and an ECDSA P-256 signature over every field in a fixed order.
    public static func requestCodeV2(id: String, dev: String, publicKey: P256.KeyAgreement.PublicKey, name: String, owner: String,
                                     signer: P256.Signing.PrivateKey, apk: (x: String, y: String)?, at: Date = Date()) throws -> String {
        let url = { (b: String) in b.replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "") }
        let xy = { (raw: Data) in (Base64.encodeURL(raw.dropFirst().prefix(32)), Base64.encodeURL(raw.suffix(32))) }
        let (x, y) = xy(publicKey.x963Representation), (skx, sky) = xy(signer.publicKey.x963Representation)
        let uid = url(id), udev = url(dev), ts = Int(at.timeIntervalSince1970), exp = ts + requestLife
        var epk: (String, String)? = nil
        let ikm: SymmetricKey
        if let apk, let ax = Base64.decodeURL(apk.x), let ay = Base64.decodeURL(apk.y) {
            let approvers = try P256.KeyAgreement.PublicKey(x963Representation: Data([0x04]) + ax + ay)
            let eph = P256.KeyAgreement.PrivateKey()
            epk = xy(eph.publicKey.x963Representation)
            ikm = try eph.sharedSecretFromKeyAgreement(with: approvers).withUnsafeBytes { SymmetricKey(data: Data($0)) }
        } else {
            ikm = SymmetricKey(data: Data("open:\(uid).\(udev).\(ts)".utf8)) // no approvers' key yet: readable by anyone, still signed
        }
        let key = HKDF<SHA256>.deriveKey(inputKeyMaterial: ikm, salt: Data(count: 32), info: Data("Basic Bodice Block request v2".utf8), outputByteCount: 32)
        let meta = try JSONSerialization.data(withJSONObject: ["name": clean(name), "owner": clean(owner), "place": place], options: [.sortedKeys])
        let nonce = AES.GCM.Nonce()
        let sealed = try AES.GCM.seal(meta, using: key, nonce: nonce, authenticating: Data("\(uid).\(udev).\(ts)".utf8))
        let iv = Base64.encodeURL(Data(nonce)), box = Base64.encodeURL(sealed.ciphertext + sealed.tag)
        let fields: [Any] = [2, uid, udev, x, y, skx, sky, epk?.0 ?? "", epk?.1 ?? "", iv, box, ts, exp]
        let sig = try signer.signature(for: JSONSerialization.data(withJSONObject: fields, options: [.withoutEscapingSlashes])).rawRepresentation
        var body: [String: Any] = ["v": 2, "id": uid, "dev": udev, "x": x, "y": y, "sk": ["x": skx, "y": sky], "iv": iv, "box": box,
                                   "ts": ts, "exp": exp, "sig": Base64.encodeURL(sig)]
        if let epk { body["epk"] = ["x": epk.0, "y": epk.1] }
        return requestPrefix + Base64.encodeURL(try JSONSerialization.data(withJSONObject: body, options: [.sortedKeys, .withoutEscapingSlashes]))
    }

    /// How long a request can be approved (seconds): 7 days, as the web app (story 10.3).
    public static let requestLife = 7 * 24 * 3600

    /// When a request code stops being approvable: its `exp`, else 7 days and a day after its date; nil when unreadable.
    public static func requestExpiry(_ code: String) -> Date? {
        guard code.hasPrefix(requestPrefix), let raw = Base64.decodeURL(String(code.dropFirst(requestPrefix.count))),
              let body = try? JSONSerialization.jsonObject(with: raw) as? [String: Any] else { return nil }
        if let exp = body["exp"] as? Int { return Date(timeIntervalSince1970: TimeInterval(exp)) }
        if let at = body["at"] as? String, let day = ISO8601DateFormatter().date(from: "\(at.prefix(10))T00:00:00Z") {
            return day.addingTimeInterval(TimeInterval(requestLife + 24 * 3600))
        }
        return nil
    }

    /// A request's safety code, as the web app works it out: 6 digits from SHA-256 of the request ("123 456"). The approving
    /// device shows the same code only if nothing in the request was changed on the way.
    public static func safetyCode(_ code: String) -> String {
        let h = Array(SHA256.hash(data: Data(code.trimmingCharacters(in: .whitespacesAndNewlines).utf8)))
        let n = ((Int(h[0]) << 16) | (Int(h[1]) << 8) | Int(h[2])) % 1_000_000
        let s = String(format: "%06d", n)
        return "\(s.prefix(3)) \(s.suffix(3))"
    }

    static func clean(_ s: String) -> String { String(s.trimmingCharacters(in: .whitespacesAndNewlines).prefix(40)) }

    /// AES-GCM as WebCrypto writes it: the ciphertext with its 16-byte tag at the end.
    static func open(_ sealed: Data, iv: Data, key: SymmetricKey, aad: Data = Data()) throws -> Data {
        guard iv.count == 12, sealed.count >= 16 else { throw NotesError.damaged }
        do {
            let box = try AES.GCM.SealedBox(nonce: AES.GCM.Nonce(data: iv), ciphertext: sealed.dropLast(16), tag: sealed.suffix(16))
            return try AES.GCM.open(box, using: key, authenticating: aad)
        } catch { throw NotesError.damaged }
    }

    /// The packed items: [4-byte header length, big-endian][header JSON {items:[{name, caption, type, size}]}][the files].
    static func unpack(_ plain: Data) throws -> [NoteItem] {
        let bytes = [UInt8](plain)
        guard bytes.count >= 4 else { throw NotesError.damaged }
        let n = Int(bytes[0]) << 24 | Int(bytes[1]) << 16 | Int(bytes[2]) << 8 | Int(bytes[3])
        guard n > 0, 4 + n <= bytes.count, let head = try? JSONDecoder().decode(Head.self, from: Data(bytes[4 ..< (4 + n)])) else { throw NotesError.damaged }
        var at = 4 + n
        var items: [NoteItem] = []
        for it in head.items {
            guard it.size > 0, at + it.size <= bytes.count else { throw NotesError.damaged }
            items.append(NoteItem(name: it.name, caption: it.caption ?? "", type: it.type, data: Data(bytes[at ..< (at + it.size)])))
            at += it.size
        }
        guard at == bytes.count else { throw NotesError.damaged }
        return items
    }

    struct Head: Decodable {
        struct Item: Decodable { let name: String; let caption: String?; let type: String; let size: Int }
        let items: [Item]
    }
    struct PartJSON: Decodable { let v: Int; let part: String; let iv: String; let data: String }
}

struct UsersJSON: Decodable {
    struct Recipient: Decodable {
        struct Key: Decodable { let x: String; let y: String }
        let type: String
        let id: String?
        let cred: String?
        let name: String?
        let dev: String?
        let place: String?
        let epk: Key?
        let iv: String?
        let wrapped: String?
    }
    struct Sealed: Decodable { let iv: String; let data: String }
    struct Part: Decodable { let file: String }
    let v: Int
    let recipients: [Recipient]
    let check: Sealed
    let parts: [String: Part]?
    let apk: Recipient.Key?
}

/// Base64 without padding, URL-safe (the request code and the keys in it).
public enum Base64 {
    public static func decodeURL(_ s: String) -> Data? {
        var t = s.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while t.count % 4 != 0 { t += "=" }
        return Data(base64Encoded: t)
    }
    public static func encodeURL<D: DataProtocol>(_ d: D) -> String {
        Data(d).base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}
