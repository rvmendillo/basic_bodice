// This app's own key for the class notes (story 9.2): a P-256 key agreement key in the Secure Enclave that only Face ID
// can use, on this iPhone only. With no Apple Team ID the app cannot use the web passkeys, so it joins as its own device:
// its public key goes in a registration request, approved on the web like any device. The Secure Enclave keeps the
// private key; the Keychain keeps only its encrypted handle, the request id and this device's id (this device only).
// Without a Secure Enclave (the simulator) a software key is used, so the screens can be tried there.
import Foundation
import CryptoKit
import LocalAuthentication
import Security
import NotesKit

enum DeviceKeyError: LocalizedError {
    case noKey, notMade, faceIdChanged
    var errorDescription: String? {
        switch self {
        case .noKey: "This app has no key yet: register it first."
        case .notMade: "This iPhone could not make a key that only Face ID opens."
        case .faceIdChanged: "Face ID changed on this iPhone (a face was added or Face ID was reset), so this app's key no longer opens the notes. Tap Register again, then have the new request approved and published."
        }
    }
}

enum DeviceKey {
    static let service = "app.basicbodice.notes"

    static func read(_ account: String) -> Data? {
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account,
                                    kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]
        var out: CFTypeRef?
        return SecItemCopyMatching(query as CFDictionary, &out) == errSecSuccess ? out as? Data : nil
    }
    static func write(_ data: Data, _ account: String) throws {
        let base: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account]
        SecItemDelete(base as CFDictionary)
        var add = base
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly // never synced or backed up
        guard SecItemAdd(add as CFDictionary, nil) == errSecSuccess else { throw DeviceKeyError.notMade }
    }
    static func randomId() -> String {
        // CryptoKit's system generator: it cannot fail silently and leave the bytes zero, as an unchecked SecRandomCopyBytes could
        SymmetricKey(size: .bits128).withUnsafeBytes { Data($0) }.base64EncodedString()
    }

    /// The request id and this device's id (16 random bytes each, base64), made once and kept: asking again updates the entry.
    static func ids() -> (id: String, dev: String) {
        func kept(_ account: String) -> String {
            if let d = read(account), let s = String(data: d, encoding: .utf8) { return s }
            let s = randomId()
            try? write(Data(s.utf8), account)
            return s
        }
        return (kept("id"), kept("dev"))
    }
    static var isRegistered: Bool { read("key") != nil }
    /// Face ID's enrolment fingerprint: it changes when a face is added or Face ID is reset, and the key then stops working
    /// (it was made with the current enrolment only). Nil without Face ID (the simulator).
    static func biometryState() -> Data? {
        let context = LAContext()
        var error: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error) else { return nil }
        return context.evaluatedPolicyDomainState
    }
    /// The request code shown after registering, kept to show again.
    static var savedCode: String? { read("code").flatMap { String(data: $0, encoding: .utf8) } }

    /// A new key (replacing any older one) and its request code (v2, 1.46.0): signed, expiring, its name sealed to `apk`.
    static func register(name: String, owner: String, apk: (x: String, y: String)? = nil) throws -> String {
        let publicKey: P256.KeyAgreement.PublicKey
        if SecureEnclave.isAvailable {
            guard let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenUnlockedThisDeviceOnly, [.privateKeyUsage, .biometryCurrentSet], nil) else { throw DeviceKeyError.notMade }
            let key = try SecureEnclave.P256.KeyAgreement.PrivateKey(accessControl: access)
            try write(key.dataRepresentation, "key"); try write(Data("enclave".utf8), "kind")
            if let state = biometryState() { try write(state, "biometry") } // to tell a changed Face ID from a cancelled one
            publicKey = key.publicKey
        } else {
            let key = P256.KeyAgreement.PrivateKey() // the simulator
            try write(key.rawRepresentation, "key"); try write(Data("software".utf8), "kind")
            publicKey = key.publicKey
        }
        let signer = P256.Signing.PrivateKey() // the request's signing key, kept to renew the request (no Face ID needed for that)
        try write(signer.rawRepresentation, "sign-key"); try write(publicKey.x963Representation, "req-pub")
        try write(try JSONSerialization.data(withJSONObject: ["name": name, "owner": owner]), "req-meta")
        return try issue(publicKey: publicKey, signer: signer, name: name, owner: owner, apk: apk)
    }

    /// The same request renewed (expired, or about to): the same key and ids, new dates and signature.
    static func renew(apk: (x: String, y: String)? = nil) throws -> String {
        guard let raw = read("sign-key"), let pub = read("req-pub"), let m = read("req-meta"),
              let meta = try JSONSerialization.jsonObject(with: m) as? [String: String] else { throw DeviceKeyError.noKey }
        return try issue(publicKey: try P256.KeyAgreement.PublicKey(x963Representation: pub), signer: try P256.Signing.PrivateKey(rawRepresentation: raw),
                         name: meta["name"] ?? "iPhone app", owner: meta["owner"] ?? "", apk: apk)
    }

    private static func issue(publicKey: P256.KeyAgreement.PublicKey, signer: P256.Signing.PrivateKey, name: String, owner: String, apk: (x: String, y: String)?) throws -> String {
        let (id, dev) = ids()
        let code = try Vault.requestCodeV2(id: id, dev: dev, publicKey: publicKey, name: name, owner: owner, signer: signer, apk: apk)
        try write(Data(code.utf8), "code")
        return code
    }

    /// Face ID, then this app's entry opened with its key: the master key's bytes (kept in memory only by the caller).
    static func openEntry(_ entry: RequestEntry, users: UsersFile, reason: String) async throws -> Data {
        guard let blob = read("key") else { throw DeviceKeyError.noKey }
        let enclave = read("kind") == Data("enclave".utf8)
        if enclave, let kept = read("biometry"), let now = biometryState(), kept != now { throw DeviceKeyError.faceIdChanged }
        return try await Task.detached(priority: .userInitiated) {
            let context = LAContext()
            context.localizedReason = reason // the Secure Enclave asks for Face ID when the key is used
            let shared: SharedSecret
            if enclave {
                shared = try SecureEnclave.P256.KeyAgreement.PrivateKey(dataRepresentation: blob, authenticationContext: context).sharedSecretFromKeyAgreement(with: entry.approvalKey())
            } else {
                shared = try P256.KeyAgreement.PrivateKey(rawRepresentation: blob).sharedSecretFromKeyAgreement(with: entry.approvalKey())
            }
            return try Vault.openEntry(shared: shared, entry: entry, users: users).withUnsafeBytes { Data($0) }
        }.value
    }
}
