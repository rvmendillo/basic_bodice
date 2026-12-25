// The face made from a photo and its 1:1 shape, kept only on this iPhone (constitution VI, story 9.7): AES-GCM
// (CryptoKit) under a key derived from a Secure Enclave key that never leaves this iPhone (no Face ID needed), in
// Application Support/face with complete file protection, excluded from backups; never synced, exported or uploaded.
// The texture is never kept without its shape (it was baked on that shape). Delete face removes both. The photo itself
// is never kept. Without a Secure Enclave (the simulator) a software key, this device only, is used.
import Foundation
import CryptoKit
import Security
import FaceKit

/// A kept face: its texture, its 1:1 shape and, from story 9.9, the hair, eyes and scan made with it.
typealias KeptFace = (layer: RGBAImage, exact: ExactFace, extras: FaceExtras?)

enum FaceStore {
    static let info = Data("Basic Bodice Block face texture v1".utf8)
    static let record = "me" // the native app has one profile; the web keys its records by profile id the same way

    static var dir: URL { FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("face", isDirectory: true) }
    static var textureURL: URL { dir.appendingPathComponent("\(record).bin") }
    static var shapeURL: URL { dir.appendingPathComponent("\(record)-shape.bin") }
    /// The hair and eyes made from the photo and the scanned surface (story 9.9), when there are any.
    static var extrasURL: URL { dir.appendingPathComponent("\(record)-extras.bin") }

    /// The AES-256-GCM key: HKDF-SHA256 over this device's key agreed with itself.
    static func key() throws -> SymmetricKey {
        #if targetEnvironment(simulator)
        // an unsigned simulator build has no Keychain: a key for this run only (never on a device)
        do { return try madeKey() } catch { return processKey }
        #else
        return try madeKey()
        #endif
    }

    private static func madeKey() throws -> SymmetricKey {
        let secret: SharedSecret
        if SecureEnclave.isAvailable {
            let priv: SecureEnclave.P256.KeyAgreement.PrivateKey
            if let handle = DeviceKey.read("face-key"), let k = try? SecureEnclave.P256.KeyAgreement.PrivateKey(dataRepresentation: handle) {
                priv = k
            } else {
                var error: Unmanaged<CFError>?
                guard let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenUnlockedThisDeviceOnly, .privateKeyUsage, &error) else { throw DeviceKeyError.notMade }
                priv = try SecureEnclave.P256.KeyAgreement.PrivateKey(accessControl: access)
                try DeviceKey.write(priv.dataRepresentation, "face-key")
            }
            secret = try priv.sharedSecretFromKeyAgreement(with: priv.publicKey)
        } else {
            let priv: P256.KeyAgreement.PrivateKey
            if let raw = DeviceKey.read("face-key-soft"), let k = try? P256.KeyAgreement.PrivateKey(rawRepresentation: raw) {
                priv = k
            } else {
                priv = P256.KeyAgreement.PrivateKey()
                do {
                    try DeviceKey.write(priv.rawRepresentation, "face-key-soft")
                } catch {
                    #if targetEnvironment(simulator)
                    // an unsigned simulator build has no Keychain: a key for this run only (never on a device)
                    return processKey
                    #else
                    throw error
                    #endif
                }
            }
            secret = try priv.sharedSecretFromKeyAgreement(with: priv.publicKey)
        }
        return secret.hkdfDerivedSymmetricKey(using: SHA256.self, salt: Data(count: 32), sharedInfo: info, outputByteCount: 32)
    }

    #if targetEnvironment(simulator)
    /// The simulator without a Keychain (unsigned CI builds): a key that lives only in this process.
    static let processKey = SymmetricKey(size: .bits256)
    #endif

    static func seal(_ plain: Data, _ name: String) throws -> Data {
        guard let out = try AES.GCM.seal(plain, using: key(), authenticating: Data(name.utf8)).combined else { throw CocoaError(.coderInvalidValue) }
        return out
    }
    static func open(_ sealed: Data, _ name: String) throws -> Data {
        try AES.GCM.open(AES.GCM.SealedBox(combined: sealed), using: key(), authenticating: Data(name.utf8))
    }

    /// Keep the face texture and its 1:1 shape, encrypted.
    static func save(layer: RGBAImage, exact: ExactFace, extras: FaceExtras? = nil) throws {
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        var folder = dir
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try folder.setResourceValues(values)
        var header = Data()
        for v in [UInt32(layer.w), UInt32(layer.h)] { withUnsafeBytes(of: v.littleEndian) { header.append(contentsOf: $0) } }
        let pixels = try (Data(layer.data) as NSData).compressed(using: .zlib) as Data
        do {
            try seal(header + pixels, record).write(to: textureURL, options: [.atomic, .completeFileProtection])
            try seal(Data(packExact(exact)), "\(record):shape").write(to: shapeURL, options: [.atomic, .completeFileProtection])
            try? FileManager.default.removeItem(at: extrasURL)
            if let extras {
                let packed = try (Data(packExtras(extras)) as NSData).compressed(using: .zlib) as Data
                try seal(packed, "\(record):extras").write(to: extrasURL, options: [.atomic, .completeFileProtection])
            }
        } catch {
            delete() // never a texture without its shape
            throw error
        }
    }

    /// The kept face texture and 1:1 shape, or nil: none kept, or they cannot be opened on this iPhone.
    static func load() -> KeptFace? {
        guard let t = try? Data(contentsOf: textureURL), let s = try? Data(contentsOf: shapeURL),
              let plain = try? open(t, record), plain.count > 8, let shape = try? open(s, "\(record):shape"),
              let exact = unpackExact([UInt8](shape)) else { return nil }
        let w = Int(plain.prefix(4).withUnsafeBytes { $0.loadUnaligned(as: UInt32.self).littleEndian })
        let h = Int(plain.dropFirst(4).prefix(4).withUnsafeBytes { $0.loadUnaligned(as: UInt32.self).littleEndian })
        guard let pixels = try? (Data(plain.dropFirst(8)) as NSData).decompressed(using: .zlib) as Data, pixels.count == w * h * 4 else { return nil }
        // the extras are a bonus: unreadable ones are left out, the face stays
        let extras = (try? Data(contentsOf: extrasURL)).flatMap { try? open($0, "\(record):extras") }
            .flatMap { try? (Data($0) as NSData).decompressed(using: .zlib) as Data }.flatMap { unpackExtras([UInt8]($0)) }
        return (RGBAImage(w: w, h: h, data: [UInt8](pixels)), exact, extras)
    }

    static var isKept: Bool { FileManager.default.fileExists(atPath: textureURL.path) }

    /// Delete face: the texture and the shape.
    static func delete() {
        try? FileManager.default.removeItem(at: textureURL)
        try? FileManager.default.removeItem(at: shapeURL)
        try? FileManager.default.removeItem(at: extrasURL)
    }
}
