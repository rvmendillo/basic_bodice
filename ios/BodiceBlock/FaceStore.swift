// The face made from a photo and its 1:1 shape, kept only on this iPhone (constitution VI, story 9.7): AES-GCM
// (CryptoKit) under a key derived from a Secure Enclave key that never leaves this iPhone (no Face ID needed), in
// Application Support/face with complete file protection, excluded from backups; never synced, exported or uploaded.
// The texture is never kept without its shape (it was baked on that shape). Delete face removes both. The photo itself
// is never kept. Without a Secure Enclave (the simulator) a software key, this device only, is used.
import Foundation
import CryptoKit
import Security
import FaceKit

enum FaceStore {
    static let info = Data("Basic Bodice Block face texture v1".utf8)
    static let record = "me" // the first client's id (the app had one before 1.5.0); every other client has its own, as on the web

    static var dir: URL { FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("face", isDirectory: true) }
    static func textureURL(_ id: String = record) -> URL { dir.appendingPathComponent("\(id).bin") }
    static func shapeURL(_ id: String = record) -> URL { dir.appendingPathComponent("\(id)-shape.bin") }
    /// The matched face's slider values, for Reset (story 9.8): its 1:1 shape was measured on top of them.
    static func weightsURL(_ id: String = record) -> URL { dir.appendingPathComponent("\(id)-weights.bin") }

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

    /// Keep the face texture, its 1:1 shape and its slider values, encrypted.
    static func save(layer: RGBAImage, exact: ExactFace, weights: [String: Double] = [:], for id: String = record) throws {
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        var folder = dir
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try folder.setResourceValues(values)
        var header = Data()
        for v in [UInt32(layer.w), UInt32(layer.h)] { withUnsafeBytes(of: v.littleEndian) { header.append(contentsOf: $0) } }
        let pixels = try (Data(layer.data) as NSData).compressed(using: .lz4) as Data // quick: the 2048-pixel face is 16 MB
        do {
            try seal(header + pixels, id).write(to: textureURL(id), options: [.atomic, .completeFileProtection])
            try seal(Data(packExact(exact)), "\(id):shape").write(to: shapeURL(id), options: [.atomic, .completeFileProtection])
            try seal(JSONEncoder().encode(weights), "\(id):weights").write(to: weightsURL(id), options: [.atomic, .completeFileProtection])
        } catch {
            delete(id) // never a texture without its shape
            throw error
        }
    }

    /// The kept face texture and 1:1 shape, or nil: none kept, or they cannot be opened on this iPhone.
    static func load(_ id: String = record) -> (layer: RGBAImage, exact: ExactFace)? {
        guard let t = try? Data(contentsOf: textureURL(id)), let s = try? Data(contentsOf: shapeURL(id)),
              let plain = try? open(t, id), plain.count > 8, let shape = try? open(s, "\(id):shape"),
              let exact = unpackExact([UInt8](shape)) else { return nil }
        let w = Int(plain.prefix(4).withUnsafeBytes { $0.loadUnaligned(as: UInt32.self).littleEndian })
        let h = Int(plain.dropFirst(4).prefix(4).withUnsafeBytes { $0.loadUnaligned(as: UInt32.self).littleEndian })
        let packed = Data(plain.dropFirst(8)) as NSData
        // LZ4, or zlib for a face kept by 1.4.0 or older
        for way in [NSData.CompressionAlgorithm.lz4, .zlib] {
            if let pixels = try? packed.decompressed(using: way) as Data, pixels.count == w * h * 4 { return (RGBAImage(w: w, h: h, data: [UInt8](pixels)), exact) }
        }
        return nil
    }

    /// The kept face's slider values, or nil: none kept (a face from 1.4.0 or older has none).
    static func loadWeights(_ id: String = record) -> [String: Double]? {
        guard let sealed = try? Data(contentsOf: weightsURL(id)), let plain = try? open(sealed, "\(id):weights") else { return nil }
        return try? JSONDecoder().decode([String: Double].self, from: plain)
    }

    static func isKept(_ id: String = record) -> Bool { FileManager.default.fileExists(atPath: textureURL(id).path) }

    /// Delete every face kept for a client who is no longer here.
    static func keepOnly(_ ids: Set<String>) {
        for file in (try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)) ?? [] {
            var id = file.deletingPathExtension().lastPathComponent
            for part in ["-shape", "-weights"] where id.hasSuffix(part) { id.removeLast(part.count) }
            if !ids.contains(id) { try? FileManager.default.removeItem(at: file) }
        }
    }

    /// Delete face: the texture, the shape and the slider values.
    static func delete(_ id: String = record) {
        try? FileManager.default.removeItem(at: textureURL(id))
        try? FileManager.default.removeItem(at: shapeURL(id))
        try? FileManager.default.removeItem(at: weightsURL(id))
    }
}
