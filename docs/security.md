# Security: every OWASP list that applies

How the app handles each risk in the OWASP lists that fit it:
- the **Top 10 2025**, with the 2021 list mapped onto it;
- the **Mobile Top 10 2024**, for the app installed on a phone;
- the **Top 10 Client-Side Security Risks**;
- **ASVS 5.0 Level 1**, chapter by chapter.

An item that does not apply says why.

**What the app is.**
- A static PWA on GitHub Pages: no accounts, no cookies and no server of its own.
- Its only secret is the class notes, kept as an encrypted file (`notes/notes.enc.json`).
- The optional code server (a Cloudflare Worker in `worker/`) is **hidden in the app until one is deployed**. A file whose entries already need it still opens with it.

**Ways in to the notes**, each one wrapping the same random 32-byte data key:
- the passphrase or the recovery code: Argon2id;
- approved devices and security keys: WebAuthn PRF;
- NFC tags: a random secret on the tag;
- each of these can also need a PIN (Argon2id) and, with the code server, an authenticator code.

## OWASP Top 10 2025

| Risk | What is done | Checked by |
|---|---|---|
| **A01 Broken Access Control** (includes 2021's SSRF) | The notes are encrypted, so reaching the file gives nothing. A file change takes the data key. Code server: the setup token gates new entries; CORS allows only the app's origin; entry ids are random UUIDs, format-checked; the Worker makes no outgoing requests (no SSRF). The page refuses to unlock inside another site's frame. | `tests/vault.test.mjs`, `tests/totp.test.mjs` (worker), e2e "framed by another site" |
| **A02 Security Misconfiguration** | GitHub Pages cannot send headers, so the page carries a strict CSP in `<meta>`: `default-src 'self'`, no inline script, `object-src 'none'`, `base-uri 'self'`, `form-action 'none'`, Trusted Types. It also sets `referrer: no-referrer`. The Worker sends `nosniff`, `no-store`, `no-referrer`, and `default-src 'none'; frame-ancestors 'none'`. The service worker caches only same-origin GET responses. | e2e CSP violation listener, `tests/totp.test.mjs` |
| **A03 Software Supply Chain Failures** | The app ships no npm code. Its libraries are vendored and each file is pinned by SHA-256 (`tests/profiles.test.mjs`): `@noble/hashes` 2.5.0, `@noble/ciphers` 2.5.0 (only to save the studio key's secret), qrcode-generator 2.0.4, jsQR 1.4.0, FreeSewing core, Clipper2, JSTS, three.js, MediaPipe, OpenCascade and Pyodide. The lockfile is checked: every package comes from registry.npmjs.org with a sha512 hash. CI runs `npm ci --ignore-scripts` and `npm audit --audit-level=moderate`, with actions pinned to commit SHAs. Dependabot watches npm and Actions. | `tests/profiles.test.mjs`, CI |
| **A04 Cryptographic Failures** | AES-256-GCM with random 12-byte IVs; a random data key; Argon2id (64 MiB, 3 passes, bounded so a damaged file cannot ask for absurd work); HKDF-SHA-256 for passkey, tag and code-server secrets. Base64 is used only on ciphertext. PINs need 6 or more characters. | `tests/vault.test.mjs` (structure, entropy, bounds), `tests/faceid.test.mjs` |
| **A05 Injection** | Text from the user, a share link or the decrypted notes is escaped (`esc`) or set with `textContent`. Typed notes become DOM nodes (`js/md.js`), never HTML. Trusted Types: the only policy passes HTML (every builder escapes), allows only this site's script URLs and never script text. | e2e: `<img onerror>` share link, `<script>` in typed notes, Trusted Types check |
| **A06 Insecure Design** | Each factor is described honestly: the in-app code is a speed bump; the code server is real; a tag without a PIN is a key anyone can read. Removing a device does not re-key; a full lock-out means re-sealing. Changes go out only as a downloaded file that the owner publishes. | `docs/decisions.md`, user guide |
| **A07 Authentication Failures** | Argon2id slows every offline guess. Code server limits: 5 wrong codes per 15 minutes, each code works once, 10 wrong setup tokens per hour per address, constant-time token checks. Passkeys require user verification. | `tests/totp.test.mjs`, e2e |
| **A08 Software or Data Integrity Failures** | AES-GCM rejects any change to the vault, and every recipient is validated before use. The vendored code is hash-pinned. A version of the app is stored only when each file matches the hash it was published with ([Updates](#updates-1540)). The Studio's list of devices is signed by its owner ([below](#the-studio-on-several-devices-1540)). | `tests/vault.test.mjs`, `tests/profiles.test.mjs`, `tests/sw.test.mjs`, `tests/studio-link.test.mjs` |
| **A09 Logging and Alerting Failures** | The Worker logs `enrolled`, `enroll_denied`, `enroll_locked`, `share_given`, `share_denied`, `share_locked` and `share_replayed`, with the entry id only (never a code, token, secret or share). Workers observability is on. The app has no server to log to; errors show in the page, never with secrets. | `worker/notes-2fa.js` |
| **A10 Mishandling of Exceptional Conditions** | Everything fails closed. Any error while opening the vault gives the same "Wrong passphrase or damaged file" and shows nothing. A failed Face ID, PIN, tag or code check leaves the notes locked. Closing the sheet, or 5 minutes in the background, locks: the key is dropped, photo URLs are revoked, and fields are cleared. Bad input to the Worker (size, JSON, id) gets a 4xx response. | e2e (wrong passphrase, failed face check, wrong PIN, wrong code, removed tag, background lock) |

## OWASP Mobile Top 10 2024 (the installed app)

| Risk | What is done |
|---|---|
| **M1 Improper Credential Usage** | Nothing secret is stored: no passphrase, key or PIN in `localStorage`, `sessionStorage`, cookies or IndexedDB (an e2e test checks this while unlocked). The Studio's own keys are kept in IndexedDB, as described [below](#the-studio-on-several-devices-1540). Passkeys live in the iOS Keychain. Copied secrets are wiped from the clipboard after 60 seconds. |
| **M2 Inadequate Supply Chain Security** | As A03 above. |
| **M3 Insecure Authentication/Authorization** | No client-side "is logged in" flag; only the decrypted key opens the notes. Passkeys require user verification; an optional PIN adds a second factor. |
| **M4 Insufficient Input/Output Validation** | Measurements, share links, vault files, tag links (`#tag=` with exact lengths), authenticator codes and Worker bodies are all validated; output is escaped (A05). |
| **M5 Insecure Communication** | HTTPS only (GitHub Pages and `*.workers.dev`). Web Crypto refuses to run on an insecure page and the app says so. |
| **M6 Inadequate Privacy Controls** | No analytics or third parties. In the background the notes are veiled at once, so the app switcher shows nothing, and they lock after 5 minutes. Tag secrets are taken out of the address bar at once. |
| **M7 Insufficient Binary Protections** | N/A for a web app. There is no binary to protect, and the code is public on purpose. The secrets are in the encryption, not in hidden code. |
| **M8 Security Misconfiguration** | The manifest keeps the app in its own scope (`scope: ./`). Otherwise as A02. |
| **M9 Insecure Data Storage** | The only stored data is measurements and settings; with the app lock on, they are encrypted on the device (AES-256-GCM; key wrapped by Face ID's PRF and Argon2id of the lock passphrase). The notes are kept offline only as the encrypted file; decrypted photos exist only as `blob:` URLs while the sheet is open. For a user behind the app lock, the notes' data key is kept in memory (never stored) for the app session, so the notes reopen without asking; it is dropped when the app locks again (reload), on a user switch, and when the lock is turned off, and is never kept for a user without a lock. |
| **M10 Insufficient Cryptography** | As A04. |

## OWASP Top 10 Client-Side Security Risks

| Risk | What is done |
|---|---|
| **Broken client-side access control** | The notes cannot be opened by changing page state: access is the key, not a flag. |
| **DOM-based XSS** | Trusted Types are enforced where supported, plus escaping, `textContent` and the CSP (A05). |
| **Sensitive data leakage** | `referrer: no-referrer`. Tag secrets are in the `#fragment`, which is never sent and is removed at once. No third-party requests. |
| **Vulnerable and outdated components** | Vendored, hash-pinned libraries (A03); `npm audit` in CI; Dependabot. |
| **Lack of third-party origin tracking** | There are no third-party origins. The CSP allows only `'self'`, plus `https://*.workers.dev` for the optional code server. |
| **JavaScript drift** | Scripts come only from this site and are precached by version; the vendored code is hash-pinned; the CSP blocks other sources. |
| **Sensitive data stored client-side** | As M1 and M9. |
| **Client-side security logging and monitoring** | CSP and Trusted Types violations fail the e2e run. Errors show as toasts without secrets. |
| **Not using standard browser security controls** | Used: CSP, Trusted Types, Referrer-Policy, Web Crypto, WebAuthn and the secure-context requirement. Frame protection is done in script, because `frame-ancestors` cannot be set in `<meta>`. |
| **Proprietary information on the client side** | The private class notes are only ever shipped encrypted, and no secrets are in the code. |

## OWASP ASVS 5.0, Level 1 (by chapter)

| Chapter | Status |
|---|---|
| V1 Encoding and Sanitization | Output escaping and `textContent`; no HTML parsing of untrusted text; Trusted Types. |
| V2 Validation and Business Logic | Every input is validated (A04 and M4 above); bounds on Argon2id and on the Worker's body size. |
| V3 Web Frontend Security | CSP, Trusted Types, no-referrer, the frame check, `autocomplete="off"` or `"new-password"` on secret fields, HTTPS only. |
| V4 API and Web Service | Worker: POST only, JSON only, a 2 KB limit, CORS for one origin, security headers. |
| V5 File Handling | Imported vault files are parsed as JSON and validated. Exports (PNG, PDF, SVG) are generated, never served from user input. |
| V6 Authentication | Passphrase or recovery code (Argon2id); passkeys with user verification; a PIN of 6 or more characters; the code server's rate limits. The recovery code has about 141 bits. |
| V7 Session Management | No sessions. "Unlocked" lasts only while the sheet is open; it locks on close and after 5 minutes in the background. |
| V8 Authorization | Each way in is a recipient in the file. Removing one stops it once the file is published. |
| V9 Self-contained Tokens | N/A: there are no tokens. |
| V10 OAuth and OIDC | N/A. |
| V11 Cryptography | AES-256-GCM, Argon2id, HKDF-SHA-256, HMAC-SHA-1 (TOTP, as RFC 6238 requires), all from Web Crypto or audited `@noble/hashes`. One exception, where GitHub sets the form: an Actions secret goes to it in a libsodium sealed box (X25519 from Web Crypto, XSalsa20-Poly1305 from `@noble/ciphers`, BLAKE2b from `@noble/hashes`; `js/sealedbox.js`, checked byte for byte against libsodium). Random values come from `crypto.getRandomValues`. |
| V12 Secure Communication | HTTPS only. |
| V13 Configuration | No secrets in the repository, CI or artifact (tests check the git hygiene). The Worker's setup token is a Cloudflare secret. |
| V14 Data Protection | Secrets are never stored; the clipboard is wiped; the notes are veiled in the background; everything is cleared on lock. |
| V15 Secure Coding and Architecture | A small, dependency-free app with every `js/` file at 100% line and function coverage. |
| V16 Security Logging and Error Handling | Fails closed with generic vault errors; Worker event logs contain no secrets. |
| V17 WebRTC | N/A. |

## Vendored engines (Full CAD check)
- OpenCascade (LGPL-2.1, replicad build), Pyodide (MPL-2.0) and its wheels (numpy, fonttools, pyparsing, typing_extensions, ezdxf) are vendored and SHA-256 pinned with the other libraries (`tests/profiles.test.mjs`); the wheels' hashes match Pyodide's lock file.
- They run only in a dedicated worker that receives the pattern's geometry and the DXF text, never the class notes or keys, and are loaded only when the user asks for the check.

## Locked everywhere, updates and restore (1.39.1)
- An unregistered copy of the app opens only to register once devices are approved (a flag kept on the device keeps it so offline). The app's code is public: the lock keeps the app's screens and the device's data from a stranger; the notes stay encrypted either way (A01).
- Approving or asking again replaces the device's entry in place (no stale entries piling up); names unique (A04).
- Retired passkeys: ids only (public identifiers); refused for a new approval. Removing them from the passkey manager (signalUnknownCredential) happens only on request and confirm, skipping any passkey an app lock on the device uses: the removal reaches every device on the same iCloud Keychain, and a passkey still used for an app lock elsewhere would otherwise be lost (A04: fail safe). signalAllAcceptedCredentials is deliberately not used: a list missing a passkey (offline, a stale file) would delete it.
- Restore copy: the data key under HKDF(the passkey's PRF + Argon2id(PIN)), with no device secret, so it survives a website-data clear. Someone with the same synced passkey (another device on the same Apple ID) also needs the PIN. The PRF cannot be had without the authenticator, so the PIN cannot be guessed offline from the public file (A07).
- The in-app authenticator code is checked in the app after Face ID or the passphrase (a speed bump, as in 1.13.0); optional per way in.

## The native app's own key (1.42.0, native 1.1.0)
- No Apple Team ID means no Associated Domains, so no shared passkeys. The native app joins as its own device instead.
- Its key is a Secure Enclave P-256 key that only Face ID (`.biometryCurrentSet`) can use, on that iPhone only. The Keychain holds only its encrypted handle, the request id and the device id, all this-device-only, never synced or backed up (Mobile M1, M9).
- Approval uses the web app's own registration request: the approver wraps the data key with ECDH P-256, HKDF and AES-GCM. There is no server and no passkey on that path, and the request holds no secret.
- The app fetches only ciphertext over HTTPS and caches it with complete file protection. It keeps the notes' key and the opened notes in memory only, dropped when the app leaves the foreground.
- The approval is revocable: remove the entry on the web, and the next refresh finds no entry (A01).
- Sideloading signs the app with the user's free Apple ID. Anyone who can sideload onto an unlocked iPhone still needs that iPhone's Face ID to use the key.

## Match my face in the native app (native 1.3.0)
- The photo is read on the iPhone only (constitution VI): MediaPipe runs from the app bundle on the CPU, with no network. The photo is held in memory while Match my face is open and let go when it closes. It is never written, cached, uploaded or logged.
- Kept, only if the user chooses **Wear my face**: the face texture and the 1:1 offsets. They are AES-256-GCM under HKDF-SHA-256 of a Secure Enclave P-256 key agreed with itself (this device only, no user presence, info "Basic Bodice Block face texture v1"), with the record name as additional data. They live in `Application Support/face/`, with complete file protection, excluded from backups (Mobile M9 Insecure Data Storage). The texture is never kept without its shape. **Delete face** removes both. The simulator has no Secure Enclave and uses a software key, kept this device only in the Keychain.
- Supply chain (A08, Mobile M2): MediaPipe Tasks for iOS is fetched in CI from Google's own CocoaPods release URLs, pinned to 0.10.35 by SHA-256, and never committed. The models are the web's own `vendor/mediapipe` files.
- Tests use faces rendered from the avatar only. The test face is rendered in CI by the web's code; no face image is in the repository.
- **The TrueDepth scan (native 1.4.0)** uses ARKit face tracking (the camera permission). It keeps three frames in memory: the image, the measured face mesh, the camera and the light estimate. They are matched on the iPhone and let go: never written, recorded or uploaded. What is kept is as for a photo (above).

## Publishing from the app (1.39.2; shared token and classic tokens 1.43.0)
- A token is never in plain text in the code, the repository, CI, logs, backups or exports (A02, A07; Mobile M1 Improper Credential Usage). A fine-grained token (this repository, Contents only, with an expiry) is advised (A01, least privilege). A classic token is accepted at the owner's request, with a warning: it reaches every repository of its owner.
- Shared with every approved device (1.43.0, at the owner's request): the users file holds `publish: { iv, data }`, AES-256-GCM under HKDF-SHA-256(ikm = the notes' data key, info "Basic Bodice Block GitHub token v1:shared"), with additional data "publish". Only a device that opens the notes can read it. Residual risk, accepted by the owner: every approved person can read the shared token. Removing a device does not change the data key, so a removed device that kept it could too. Revoke the token on GitHub when a device or person is removed.
- At rest: AES-256-GCM under HKDF(ikm = the person's lock key K, salt = bits from the device's non-extractable key, info = per person). A copy of the storage, another device, another person on the device, or the app while locked cannot open it (M9 Insecure Data Storage).
- In use: only to `api.github.com` over HTTPS (CSP `connect-src`), with `cache: 'no-store'`. Only `notes/users.enc.json` (the ciphertext of the ways in) is written.
- Integrity: a change made from an older users file is refused before anything is written. Both branches must still hold the git blob SHA of the file the notes were opened from, and GitHub's own `sha` check covers a race (A04, A08). `scripts/deploy-pages.sh` refuses to deploy a users file that differs from the source on origin.
- Residual risk, accepted by the owner: whoever holds the token (for example, a stolen device that is unlocked) can change the repository, the app's code included. The help text says to set an expiry and to revoke the token at once if a device is lost.

## Updates (1.54.0)
- `sw.js` lists the start (96 bits) of the SHA-256 of every file the version was published with. The browser always fetches the worker itself fresh. A file is stored only when its bytes match, and a version is stored whole or not at all (A08). This guards against stale and cut-off files, not against someone who can change the site: they could change `sw.js` too.
- Code of two versions never runs together: a page gets its own version's files, or an error.
- Only caches whose name starts with `bodice-` are ever deleted: other sites of the same GitHub account share this origin.
- `notes/users.enc.json` is never checked against a version (the app publishes it by itself). It is validated and its keys are sealed, as before.

## The Studio on several devices (1.54.0)
Files on the `studio-data` branch: `keys.json` (who is in) and `ops/<device>/<number>.json` (sealed changes). The repository is public, so anyone can read them. They hold random device ids, roles, public keys, times and ciphertext: no names, no clients, no amounts. Since 1.56.0 also `audit/<device>/<first>-<last>.json`, the sealed log.

**What is protected**
- Records are sealed with AES-256-GCM, for each scope its own key: `studio` for everyone who is in, `finance` for roles that see money. The keys are wrapped for each device's own X25519 key (HKDF-SHA-256, AES-256-GCM). A role without money never gets the finance key, and taking a device out, or its money role, makes new keys (A01).
- **The owner's word** (A01, A04, A08). Every approved device holds the same GitHub token, so any of them, or anyone who gets the token, can write `keys.json`. Everything in it but the requests to join is therefore signed with the owner's key (ECDSA P-256), and the signature also covers a hash of all sealed keys. A device follows only a list signed by the owner it already knows, and never one older than it has seen. Its private half exists only on the owner's devices and, sealed, for them and for the owner's backups.
- A role given beforehand lets a device in by itself only the first time it asks, and never with a role that sees money: that takes the owner's tap.
- Backups: the keys under Argon2id (64 MiB, 3 passes) of a passphrase of at least 10 characters; the records stay sealed. Files saved before 1.54.0 used PBKDF2-SHA-256 (600,000 rounds); they still open, and no new file uses it.

- **Organizations (1.58.0).** Each has its own branch, keys and owner, and on a device its own databases. The ID is part of what the owner signs; it is public, and gives nothing: who may read is decided by the keys.
- **One approval.** A registration request carries the device's Studio key inside what its safety code covers. The owner compares that one code, and the key goes into the signed list. Another key in the request gives another code. A role given later uses the key that was compared.
- **Nothing is taken over by itself.** A device that finds itself let in, and has clients or a business on it, does nothing before its person has answered: it sends nothing, reads nothing, and its person keeps their role. Only a device with nothing of its own goes in at once, and only when a single organization let it in.
- **What stays on one phone** is in no file of the organization and not in its log: the record is marked `local`, the sync leaves it out, and every entry of the log about it says only that something private was done. It is in its person's own backup, with the mark.

**What is not, and what to do** (accepted risks)
- Anyone with the token can start an organization and list another approved device in it. An empty phone would then go into that one, and say its name. Look at the name when the app says that a phone is in an organization.
- Drafts are sealed with the key that every role has. Only the app hides them from a seamstress, an assistant and accounting. Money has a key of its own, as before.
- A client taken back was shared already: the devices that had it keep it sealed, and an owner can bring it back.
- Whoever has the token can delete or spoil the files. Nothing is lost that a device still has: the owner's **Sync now** puts the list back, and each device sends its records again. A list spoiled on purpose stops the sync until then.
- A request to join is not signed by anything the owner already trusts. Someone with the token could write one in the name of an approved device that has a role without money and has not joined yet, and would get that role. For a money role the owner compares the 6-digit safety code: that guards against mistakes and a casual swap, not against someone who has the token and the time to make keys until the code fits. Give a role beforehand only shortly before it is used, and keep the token safe.
- **After a phone is lost:** taking it out renews the keys, but the phone still has the token, and an owner's phone also the old owner key. With both it could mislead a device that has not synced since. So change the GitHub token as well (user guide, "Backup, and a lost phone").
- **Private keys kept as ciphertext (1.54.1, `js/keybox.js`).** Safari reads an X25519 private key that was kept in IndexedDB back as nothing (WebKit bug 328001). So the private half of this device's Studio key, of a backup's key until its next sync, and of a render's one-time key is encrypted (AES-256-GCM) under a key of its own that the browser does not let out, and used as a key that cannot be read out. What it costs: a script running on this site could copy such a private half; before, it could only use it while it ran. Either way it could have opened what the key opens. The content security policy and Trusted Types are what keeps such a script out.
- **The owner's phone comes back by itself (1.54.1)** only when the list was never signed, names this very device as its owner, this phone was the owner's, and it opens a change file written in its name, which takes the Studio's key. It then signs a list of its own device alone. Nobody else is taken over from a list that nobody signed: they ask again.
- The Studio's keys are in this device's own storage (IndexedDB) and not under the app lock's key, so that sync can run without asking again. Past the app lock, the Studio opens with that person's role. On a shared phone the finance key is on the phone, even while a person without money is signed in: the screens hide it, the storage does not.
- Device names and owners are readable in the users file, as before (`docs/architecture.md`).

**QR approval.** The camera picture stays in the page: it is read by the browser's own detector or by jsQR (vendored, Apache-2.0) and never stored or sent. A scanned code only fills in the request; the notes must be open, and a person must tap Approve.

## The Studio's audit log (1.56.0)
- Every action is an entry, written in the same transaction as the change (A09). Entries are sealed with the key of their scope and tied to their device, number and the SHA-256 of the entry before. The app has no way to change or delete one.
- Each device keeps all entries, also those it cannot open, and compares them with the files under `audit/` on GitHub. What is missing or was changed there is put back: a device's own entries by itself, another's by a device whose role sees money. The page says when that happened.
- **What it does not prove.** Someone who has the GitHub token **and** a device's keys could rewrite the end of that device's own log before another device has read it. A device that was taken out keeps what it had. Devices on versions before 1.56.0 write no entries: what they change is shown as changed, without details.
- A deleted record is not erased: it stays sealed on every device, so that it can be brought back.

## A person's own backup on GitHub (1.56.0, 1.57.0)
Branches `copy-<random>`, one for each device and passkey, each with one commit.

**What is protected**
- Everything is encrypted on the device (AES-256-GCM, a new nonce for each file, the file's name as additional data) under a key made by HKDF-SHA-256 from the passkey's second PRF secret, with a label of its own (A04). The browser cannot read that key out, and it is stored nowhere. Without the passkey there is nothing to guess at: the secret has 256 bits.
- Names of files and branches are random. Nobody can see whose a copy is, or what is in it.
- **One face check is enough (1.57.0).** It gives both secrets of the passkey: one makes the backup's key, the other opens the notes' data key, and with it the shared GitHub token. Who came in with the lock's passphrase is asked for Face ID before the first backup; what it gives stays in memory until the app is closed. Where the device's way in needs the authenticator code, that later check does not open the token: the code is asked for on the lock screen and by the notes.
- It follows the role: no money record, no entry about one and no money key for a role that sees none (A01).
- Nothing goes before the person has read the notice. The face, its photo, what was fitted to it, the lock, passkeys, device keys and the token are left out (constitution VI).
- The owner's copy holds a key pair of its own that makes a new phone the owner again, inside the encryption. Taking that device out of the Studio makes it worthless.

**What is not, and what to do** (accepted risks)
- The repository is public. Anyone can download the files and keep them for ever, and see how many there are, their size and the time of the last one. If a passkey is ever stolen, old downloads open with it. A private repository for the copies would close this; it is not built.
- Whoever has the token can delete the copies, or put an older one in their place. The device notices at its next copy and sends everything again. Someone who restores in between sees the time of the copy.
- People who unlock the same phone with the same Face ID have the same passkey, so each can open the other's copies there. That is already so for the app lock itself.
- Whoever loses the passkey (iCloud Keychain off, or another Apple account) cannot open the copies. Keep a backup file with a passphrase too.

**The Studio's backup file** opens with the same passkey since 1.57.0 (a key of its own label, HKDF), with a passphrase through Argon2id, or with either: whichever way in is there is enough, so a weak passphrase weakens the file even when it also has the passkey. It needs 10 or more characters.

## Closed books (1.57.0)
- The app refuses a write that would change the books up to the closed day: it works them out with the change and compares. Only the owner goes on, with a reason that the Audit Log keeps; only the owner opens the books again.
- **What it is not.** The check runs in the app on each device. A device on a version before 1.57.0, one that did not know of the closing yet, or a program of someone who has the money key can record something in the closed time. It is taken in, and the Dashboard shows the closed figures beside the ones of now.

## The authenticator code on the lock screen (1.44.0)
- A way in with its Code switch on needs the authenticator code on the app lock too (A07, a second factor when chosen). The code is checked right after Face ID, with the authenticator key opened from that same face check (sealed under the notes' data key, in memory only). A missing or wrong code opens nothing, and nothing is made or changed before it is right.
- It is a local check, like the notes' own. The code server (1.13) remains the option that makes the code part of the key itself.

## Restore with Face ID alone (1.43.0)
- After a Face ID unlock, a device whose entry has no PIN, no code server and no copy adds `restore: { iv, wrapped }`: the data key wrapped under its passkey's PRF secret alone (HKDF as for every passkey wrap). It is published like any other change. Entries with a PIN keep the PIN copy (1.39.1) and never get one without it. Setting a PIN removes it.
- Why (the owner's request, "if device id not matches, update using the github classic token"): Safari clears a site's storage after 7 days of use without a visit (WebKit tracking prevention). That cost the browser its device key and its approval.
- Residual risk, accepted by the owner: the passkey syncs through iCloud Keychain. So any of the owner's Apple devices with it, after Face ID or Touch ID, can restore that app's entry and bind it to itself. This weakens "one approval per device" (1.24.0) for entries without a PIN. A PIN keeps the stronger rule.
- Only the entry of the app restoring (Safari or the Home Screen app, by its place) is bound again, never the other app's of the same passkey.

## Face photos (1.25.0)
- Constitution VI: a photo for Match my face is decoded on the phone, its points found in a worker, and dropped (the ImageBitmap closed in the worker, the preview canvas cleared on close). It is never uploaded, stored, cached or logged; only the fitted numbers (face weights, colours) are kept, in the profile (encrypted with the app lock when it is on).
- Constitution VI (1.3.0), the one opt-in exception (1.38.0, js/facecloud.js): **Improve the profile on the free server…** sends the photo to the Pixel3DMM Hugging Face Space only after a confirm() naming the server and saying Hugging Face and its author receive the photo and may keep it, each time. The photo is re-encoded from the shown pixels (JPEG, no EXIF or location). CSP `connect-src` allows that one host only. The Hugging Face token goes as a Bearer header to that host only (a file URL naming another host is not followed); it is kept in localStorage only when the person turns on Remember (a Read token: it cannot change the account). The server's GLB is parsed with bounds checks (A08: a malformed file is refused, not trusted), used on the device and dropped; only the fitted shape is kept, as below. Failures fail closed: the match made on the phone stays (A10).
- Constitution VI (1.2.0): the face texture made from the photo (js/facestore.js) is AES-256-GCM encrypted under a key derived (HKDF) from this device's non-extractable key, with the profile id as associated data, in IndexedDB `bodice-face`; never in localStorage, backups, exports or share links; Delete face and profile deletion remove it. Another device cannot open it.
- 1:1 face (1.29.0): the warp offsets (js/facefit.js exactFace; packed int16 at 1/100 mm) are biometric. They are kept only as AES-256-GCM ciphertext under the same device-derived key, profile id as associated data, at `<id>:shape` in `bodice-face`; Delete face and profile deletion remove the texture and the offsets. Never synced, backed up, exported, shared or uploaded; on another device they do not open and the model face is shown.
- Photo expression (1.49.0): the matched photo's expression (ARKit shape weights, story 10.9) is kept the same way, sealed under the device-derived key at `<id>:expr` beside the face, and removed with it (Delete face, profile deletion). The iPhone keeps it inside the sealed face extras. Never uploaded.
- Studio render (1.49.0, story 10.7, opt-in, the constitution's approved exception): the photos leave the phone only on the user's confirmation, redrawn as JPEG (no metadata) and sealed (X25519 + HKDF-SHA-256 + AES-256-GCM, purpose bound as additional data) to the studio key, whose private half is only the `STUDIO_KEY` Actions secret. Since 1.54.0 the app saves that secret itself, sealed to GitHub's own key for the repository, and neither shows nor keeps it; only when the token may not save secrets is it shown once, to paste. The render returns sealed to a one-time key kept on this phone as the Studio's device key is (`js/keybox.js`). The last render stays there too, still sealed, per person, until deleted or replaced; it is in no backup. Requests and renders sit on the public repository's `studio` branch as ciphertext only, deleted when done. The branch's history keeps the old sealed files: a new studio key retires the photos (nobody can open them any more), and a render opens only with its phone's one-time key. Job logs carry counts and times only; photos and renders exist only in the runner's temporary folder. Visible on the public branch: each render's random id, when it was sent and made, and its size (never its content). The app pins the studio key at set-up or first use. With another key in `studio.pub` it sends nothing until the person has compared the new key's 6-digit code and accepted it; a key that nobody made on purpose means that someone else can change the repository. The job installs packages without their install scripts, and its fit and render steps run without `STUDIO_KEY` in their environment.
- MediaPipe (vendor/mediapipe: the vision bundle, its WASM, the face model and the hair segmenter) is vendored and SHA-256 pinned, loaded only for Match my face, and runs in a worker that gets only the photo and returns only the points.
- Tests and demos never use a real person's face: they render one from the avatar.

## Device keys (1.24.0)
- A Face ID approval opens the notes with HKDF(passkey PRF ‖ device secret). The device secret comes from a non-extractable WebCrypto HKDF key in IndexedDB (`bodice-device`); script on the page can use it but never read it, and it is not synced. A copied synced passkey alone, or the device key alone, opens nothing. A device approved by request keeps its ECDH private key and its chosen unlock options (PIN, PIN optional, scope) sealed in localStorage under HKDF(passkey PRF); on its first Face ID unlock, or on Update to this device's ID, the key is re-wrapped bound to the device (`dev` + device secret) and the `epk` wrap dropped (vault change `convert`, which accepts only a Face ID passkey entry without another device's ID). Only the device holding the sealed request key (or, for an older direct entry, the passkey) can do it; elsewhere it is refused (ELSEWHERE / "This can only be done on …'s device.") before any face check. The device ID is public; keys and PINs never leave the device or appear in logs.

## NFC tags

A tag holds a link with a random 32-byte secret in the `#fragment`. Browsers never send the fragment to a server, and
the app removes it from the address bar as soon as it is read. Anyone who can read a tag without a PIN can open the
notes. If a tag is lost, tap **Remove** next to it and publish the file; for a full lock-out, re-seal.

## Scores (1.45.0)
Rerun the scores with `npm run pages && node scripts/lighthouse.mjs`. It serves `_site` on localhost with gzip, as Pages does, and runs Lighthouse in mobile and desktop modes. CI fails when a category is below the floor.
- **Lighthouse:**
  - Best Practices 100, Accessibility 100 and SEO 100 in both modes.
  - Performance 100 on desktop and 98 on mobile.
  - What remains on mobile: the lock screen's message waits for the app's first code (about 380 KB before gzip) and the users file.
- **Dependencies:** `npm audit` finds 0 vulnerabilities.
- **HTTP-header scores (Mozilla Observatory, securityheaders.com):** these are capped by GitHub Pages, which sets no custom headers. HSTS, X-Content-Type-Options, frame-ancestors, Permissions-Policy and COOP/CORP cannot be sent.
  - Everything a page can carry itself is in place: the CSP meta (with Trusted Types, `object-src 'none'`, `base-uri 'self'`, `form-action 'none'`) and `referrer: no-referrer`.
  - Moving to a host that sends headers would change the site's address. That would break every approved passkey and device, so the site stays on Pages until the owner decides otherwise.
- **Changes in 1.45.0, all on the same origin:**
  - the lock screen is drawn by the page itself, before any code runs;
  - the page can be zoomed (WCAG 1.4.4);
  - the geometry kernels load only when the pattern check runs;
  - the vault, users file, lock record and device-key formats are unchanged, so approved devices open as before.

## Hashing and encryption review (1.45.0)
All of it uses the platform's own audited crypto: WebCrypto on the web, CryptoKit and the Secure Enclave natively, plus vendored `@noble/hashes` for Argon2id. Nothing is home-made.

| Use | What | Verdict |
|---|---|---|
| Passphrase and recovery code | Argon2id, m = 64 MiB, t = 3, p = 1, 16-byte random salt | Above OWASP's minimum (19 MiB, t = 2). Settings read from a file are capped (≤ 256 MiB, ≤ 10 passes, ≤ 4 lanes), so a damaged file cannot hang the page. |
| Older files | PBKDF2-SHA-256, opened only | No new file uses it. A downgraded count gains nothing: the wrapped key only opens under the right derived key. |
| PIN | Argon2id (the same settings), mixed with the passkey's PRF secret | A PIN alone never opens anything, so an offline guess also needs the passkey. |
| Face ID and passkeys | WebAuthn PRF (32 bytes), then HKDF-SHA-256 with a fixed label, to an AES-256-GCM key | Sound. The PRF output is uniformly random, so a zero salt is acceptable (RFC 5869 §3.1). |
| Approving a device | ECDH P-256 with an ephemeral key, then HKDF-SHA-256, then AES-256-GCM | Sound. The raw ECDH output is never used as a key. |
| Notes parts (v4) | A per-part key by HKDF from the master key, AES-256-GCM with the part's name as additional data | Sound. A part cannot be swapped for another. |
| App lock and saved data | AES-256-GCM, random 32-byte key K, wrapped per way in | Sound. |
| Nonces | 96-bit random per seal | Safe at this volume: far below the 2³² seals per key limit. |
| Randomness | `crypto.getRandomValues`, CryptoKit, `SecRandomCopyBytes` | Recovery letters are drawn without bias (rejection at 234). |
| Native keys | Secure Enclave P-256 (`.biometryCurrentSet`, `WhenUnlockedThisDeviceOnly`); face data AES-GCM under HKDF, with its name as additional data | Sound. The simulator-only process key is compiled out of device builds. |
| Code server (`worker/notes-2fa.js`) | Token compared in constant time (SHA-256 of both sides, then XOR); each step used once; 5 wrong codes per 15 minutes; it keeps only a share of a key | Sound. |
| Authenticator code | TOTP RFC 6238, HMAC-SHA-1, 160-bit secret, ±1 step | Standard, and what authenticator apps support. |

**Fixed in this review:** the native app's random IDs came from `SecRandomCopyBytes` with its result ignored. A failure would have left the bytes zero. They now come from CryptoKit's generator.

**Accepted, with reasons:**
- The in-app authenticator code is checked on the device, after the notes key is already open. It is a second step against a casual user of an unlocked phone, not a cryptographic barrier: someone who controls the device's code could skip it.
  - So there is no replay memory or lockout. Within its 90-second window a code can be used again on that device.
  - The code server's share (`worker/notes-2fa.js`) is the real second factor, with replay and lockout checks. It releases its share only for a right code, on the server.
- An approval made with "PIN optional" also has a wrap without the PIN (`alt`), by design: Face ID alone opens it.
- The vault (v3) and app-lock wraps carry no additional data. Each wraps the same key, so swapping one for another gains nothing.

## Copy my face live (1.47.0, native 1.7.0)
- **Web:** frames from the front camera go to `js/faceworker.js` (MediaPipe, on the device), about ten a second. Each frame is an ImageBitmap that the worker closes at once; it is never drawn, stored or sent. Only the 52 expression scores reach the page.
- **iPhone:** ARKit's face tracking gives the 52 weights. No camera image is read by the app.
- **Starting and stopping:** the camera starts only when you tap **Copy my face live**. It stops when you tap it again; on the web, also when the 3D view closes.
- **Content Security Policy:** unchanged. The camera needs no new hosts.

## Registration requests v2 (1.46.0, native 1.6.0, story 10.4)
Each of the review's five points is now addressed. One caveat, in the Metadata row: until an approved device publishes once, the name is still readable to anyone holding the request.

| Point | v2 |
|---|---|
| Key validity | P-256 point, checked on import (WebCrypto and CryptoKit refuse points off the curve). |
| Secret exposure | Only public keys. The device's ECDH private key stays sealed under its passkey (web) or in the Secure Enclave (native). |
| Integrity and authenticity | An ECDSA P-256 signature over every field, in a fixed order (`[v, id, dev, x, y, sk.x, sk.y, epk.x, epk.y, iv, box, ts, exp]`). Any change is refused. The signing key is the device's own and is kept to renew the request. Against a whole request swapped in transit, the **safety code** (SHA-256 of the request) is compared on both screens. |
| Replay and expiry | `ts` and `exp` in seconds, 7 days to approve, at most 30 days ahead. An approval is idempotent: the same request only updates the same entry. A renewal keeps the key and ids, with new dates and a new signature. |
| Metadata privacy | Name, owner, place and group are sealed in `box` (AES-256-GCM, with id, dev and ts as additional data). The box is sealed to the approvers' key `apk` (ECDH P-256, then HKDF-SHA-256). Its private half `ask` is in the users file, sealed under the notes' key, so only a device that opens the notes can read who is asking. Until an approved device first publishes with 1.46.0 there is no `apk`, and the box is under a key derived from the request: still signed, but readable. |
| Encoding | base64url throughout (`id`, `dev` and every key and field). They are converted to the users file's standard Base64 on approval, so nothing stored changes. |

Expired requests renew themselves: on the web, "Renew this device's request" (one Face ID check); on native, automatically within a day of expiry. Version 1 requests from older apps are still read, with 7 days from their date.

## Registration requests (1.45.0, story 10.3)
An outside review scored the request token 62/100. It found:
- no integrity check;
- no expiry;
- readable name, owner and place;
- mixed Base64 forms.

| Point | Now |
|---|---|
| Integrity and authenticity | **Safety code.** Both sides work out 6 digits from SHA-256 of the whole request: the new device shows them, and so does the approving device, from the request it received. A changed key or name gives other digits. Approve only when they match. A signature would not help: someone who swaps the request signs it with their own key. The QR code, scanned from the new device's screen, is itself the out-of-band channel. |
| Replay and expiry | `ts` and `exp` (7 days). An expired request is refused, and so is one dated more than 30 days ahead. Older apps' requests expire 7 days after their date. Approving the same request twice only updates the same entry. |
| Metadata | The name, owner and place stay readable: the approver must see whom they are approving, and nothing is shared beforehand to encrypt them with. The request goes by QR code or a private message. The device ID is meant to stay the same, so a device keeps one approval. |
| Base64 forms | Kept for compatibility. `x` and `y` are base64url (JWK). `id` and `dev` are standard Base64, as the users file stores them, and both are read strictly with exact patterns. |
| Key | P-256, checked on import (WebCrypto and CryptoKit reject points off the curve). No private material is in the request. |

## Approve link and QR code (1.45.0)
- A registration shows its request as a QR code and an approve link (`#approve=` followed by the request).
- The request holds only the new device's public key, name and owner: no secret.
- Opening the link on an approved device only fills in Approved devices › Add another device and names who the request is from. Approving it still needs the notes unlocked and a tap on Approve, then Publish.
- The address is cleared at once, so the request does not stay in the browser's history.
- New approvals no longer need the authenticator code by default. Approved devices keep the setting they have.

## Reporting

Report a security problem privately to the repository owner, not in a public issue.
- **Hair, eyes and scan (native 1.5.0):**
  - Kept with the face, sealed under the same key: the hair and eye textures made from the photo, and the scanned face surface (about 1,200 points, no image).
  - Stored in `face/me-extras.bin`, AAD "me:extras", not backed up. Delete face removes the file.

