---
title: 'The native app opens the class notes with its own Face ID key'
type: feature
ticket: '9-2-native-passkeys'
created: '2026-12-22'
status: built
baseline_revision: 'e248a48b4c8426922887d5ad8bde799e4564c7c4'
route: full
route_source: auto
risk: high
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context: ['docs/stories/9-2-native-passkeys.md', 'openspec/changes/add-native-notes/proposal.md', '.specify/memory/constitution.md', 'docs/security.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** Story 9.2 AC1–AC7; OpenSpec add-native-notes (native-ios: The native app joins as its own device; Native notes stay private).

**Problem:** The native app cannot share the web passkeys without an Apple Team ID, and the user has none. The user chose "Own Face ID key (Recommended)".

**Approach:**
- A Secure Enclave P-256 key under Face ID makes a `BBREQ1.` request in the web app's format (place "iOS app"), approved on the web like any device.
- NotesKit opens the entry (ECDH, HKDF, AES-GCM) and the notes part.
- Shared vectors prove that the web and Swift agree.

Success signal: the same vectors open in `npm test` and `swift test`; the IPA builds.

## Boundaries & Constraints

**Always:**
- Ciphertext only on the iPhone (complete protection).
- The key in the Secure Enclave, used only with Face ID; Keychain items this-device-only.
- The master key in memory only, dropped in the background.
- Made-up vectors.
- The web change at 100% coverage.

**Never:**
- Passkeys or Associated Domains (no Team ID).
- A passphrase path in the app (Argon2id has no CryptoKit equivalent; approval is the way in).
- The voice and comic parts (later).
- Logging any plaintext.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| AC2 | Request | name, owner | `BBREQ1.` with x, y, id, dev, place "iOS app"; the web reads it | — |
| AC3 | Open | an approved entry | master key, check, notes items | a wrong key: damaged |
| AC4 | Revoked | no entry for id and dev | "not approved" | items cleared |
| AC6 | Tampered | a flipped byte, a renamed part | refused | NotesError.damaged |
| AC5 | Web | the native entry | listed "the iOS app"; not used for WebAuthn | — |
| AC2 | Asking again | the same id and dev | the entry is updated in place | — |

</frozen-after-approval>

## Code Map

- `js/faceid.js` -- `NATIVE_PLACE`; `readRequest` accepts it. `js/app.js` -- the list label.
- `scripts/ios-vault-golden.mjs` -- the vectors in `ios/BodiceKit/Tests/NotesKitTests/Vault/`; `tests/nativenotes.test.mjs` opens them.
- `ios/BodiceKit/Package.swift` -- the NotesKit target and tests; `Sources/NotesKit/Vault.swift`; `Tests/NotesKitTests/VaultTests.swift`.
- `ios/BodiceBlock/DeviceKey.swift` (Secure Enclave, Keychain), `NotesStore.swift`, `NotesView.swift`, `BodiceBlockApp.swift` (Notes tab); `ios/project.yml`.
- `.github/workflows/ios.yml` -- the path filters.

## Tasks & Acceptance

**Execution:**
- [x] web place, tests, e2e
- [x] vectors and their web test
- [x] NotesKit and its tests
- [x] app screens and project
- [x] docs, 1.42.0, native 1.1.0

**Acceptance Criteria:**
- WHEN the vectors change, the system shall keep the web and Swift tests opening the same files.

## Implementation Notes

The subagents are unavailable until Dec 25, so the work is implemented directly. There is no Swift toolchain in the container, so the CI `ios` workflow (macos-26) compiles and tests the Swift code.

## Review Triage Log

### Pass 1 (quick, in-session): high 1, medium 0, low 1
| Verdict | Route | Finding | Evidence / action |
|---|---|---|---|
| high | patch | `cond ? try a : try b` would not compile in DeviceKey.swift. | Swift refuses `try` to the right of `?:`. Rewritten as if/else before the first CI run; the IPA builds. |
| low | defer | After Face ID is re-enrolled, the key no longer opens, and the message ("Face ID did not unlock…") does not say to register again. | `.biometryCurrentSet` invalidates the key on re-enrolment. The message changes with native 1.2.0 (deferred-work). |

CI: the `ios` workflow passed on macos-26-intel (the arm64 runners were out of capacity). Swift tests: BodiceKit goldens and NotesKit VaultTests (4) pass; the archive and the unsigned IPA (218 KB) are built.

## Verification

**Commands:**
- `node --test tests/nativenotes.test.mjs` -- expected: pass
- `npm run check` -- expected: exit 0, 100%
- CI `ios` workflow -- expected: `swift test` (NotesKitTests included), archive, IPA
