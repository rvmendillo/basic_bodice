# Basic Bodice Block Constitution

Rules every change must meet. They come from the decisions recorded in `docs/decisions.md`, CLAUDE.md and the release checklist in `docs/deploy.md`. A plan, spec or task list that breaks one of these is wrong and is changed before any code is written.

## Core Principles

### I. The class notes stay private (NON-NEGOTIABLE)
The notes, the photos of them and any text from them are never published in plain form: not in the repository, GitHub Pages, the Claude artifact, store assets, videos, logs or tests. They live only in `notes/`, encrypted (vault v4: the ways in, `users.enc.json`, and the parts `notes`, `voice` and `comic.enc.json`, each under its own key from the master key). Demos and tests use made-up notes. Base64 alone is never used without encryption. Passphrases, recovery codes, PINs and keys are never written to the repository, CI or chat logs beyond what the owner asked for.

### II. Every line and function of `js/` is tested
`npm run check` (lint, unit and browser tests, `npm audit`) must pass, with 100% of lines and functions covered in every `js/` file. New code comes with its tests in the same change. Vendored code in `vendor/` is pinned by SHA-256 and excluded from coverage.

### III. The measurements follow the class notes exactly
Calculations follow the Size 8 class notes and the book they cite, step by step, to the eighth of an inch. A change to a formula needs a step id in `docs/class-notes.md` and a unit test with the class values.

### IV. Works on a phone, offline, in both orientations
iPhone first. Portrait and landscape, with the compact landscape tab bar. Tap targets 44 px or more, axe-clean. Works offline once loaded (service worker precache). No third-party scripts, a strict CSP with Trusted Types.

### V. Security by OWASP
Every feature is mapped in `docs/security.md` (Top 10 2025, Mobile Top 10, Client-Side Top 10, ASVS L1). Secrets are encrypted with AES-256-GCM; typed secrets go through Argon2id; Face ID through WebAuthn PRF and HKDF. Anything that fails, fails closed.

### VI. A face photo stays on the phone (NON-NEGOTIABLE)
A photo used to match a face is processed on the device only (in a worker), never uploaded, stored, cached or logged,
and is dropped once matched (or when Match my face closes). The one exception is the person's own choice, each time: the
optional higher-quality profile sends that one photo, re-encoded without its metadata, to the named free public server
(Pixel3DMM on Hugging Face) only after a confirmation that says Hugging Face and the server's author receive it and may
keep it; never automatically, never in the background, and with nothing else (no measurements, names or notes). The
server's answer (a 3D head) is used on the device and dropped; only the fitted shape is kept, as below. A second exception, also the
person's own choice each time: the optional Studio render sends 3 to 22 face photos, re-encoded without metadata, with
the look, sealed (X25519, HKDF-SHA-256, AES-256-GCM) to this repository's own studio key, whose private half exists only
as the repository's `STUDIO_KEY` Actions secret; only that job opens them, on a temporary runner, and the render comes back
sealed to a one-time key that never leaves the device. Requests and renders are deleted from GitHub when done; logs carry
counts and times only. Kept: the fitted numbers (face weights, colours, hairstyle) in the profile, and, if the
user chooses, the face texture made from the photo, encrypted (AES-GCM) under this device's non-extractable key in this
device's IndexedDB (in the native app: under a key derived from this iPhone's Secure Enclave, in its own storage, excluded
from backups), never synced, exported, backed up or uploaded, and deleted with "Delete face". Tests, demos and
store assets never use a real person's face: they use faces rendered from the avatar itself.

### VII. Business records are the atelier's own (NON-NEGOTIABLE)
The Studio's business records (clients, measurements, designs, materials, costs, quotations, orders, payments and
accounts) are encrypted on each device (AES-256-GCM) and leave it only sealed: synced between approved devices through
this repository's `studio-data` branch as ciphertext, never in the clear, never to another service. Costs, rates, prices,
payments and accounts are sealed with a separate finance key, given only to devices whose user's role has finance access.
Money is exact (no binary floats): costs keep their fractions, and what is agreed, paid, billed or entered in the books is
whole centavos, so an amount that is shown can be paid. Every action is logged (who, when, what it was before and after) in the
same write as the change: what cannot be logged is not done. A record may be deleted or voided; the log keeps it, and nobody can
change or delete an entry in the app. A month that is closed or over does not change by a later correction, a quotation that was
sent never changes, and every financial or stock event is applied once. A person's own copy of all they have may go to this
repository too (branches `copy-…`): only as ciphertext under a key from their own Face ID, after they were told, and never with
the money key for a role without it. Tests, demos and screenshots use made-up businesses and clients only.

## Process

- **BMAD** owns the product level: PRD, architecture, epics and stories (`docs/`, `_bmad-output/`).
- **OpenSpec** owns each change: `openspec/changes/<id>/` (proposal, delta specs, tasks), archived into the living specs in `openspec/specs/` when it ships.
- **Spec Kit** owns this constitution and, for a larger feature, the spec → plan → tasks flow (`specs/<feature>/`).
- Code review: BMAD only (`bmad-code-review`); the Claude `code-review` skill is not used (CLAUDE.md).

## Release gates

Version in 4 places (`js/version.js`, `sw.js`, `package.json`, `tests/e2e/run.mjs`); CHANGELOG and decisions updated; privacy checks (no images outside `icons/`, `store/` and the CC0 3D textures in `assets/`, no passphrase in the repository); then commit, push, deploy to `gh-pages` and check the live version.

**Version**: 1.7.0 | **Ratified**: 2026-12-19 | **Last Amended**: 2027-01-02 (VII: deleting is allowed and everything is logged; a person's own encrypted copy; 2027-01-01: VII: agreed prices, payments, bills and entries are whole centavos; 2026-12-27: VII: business records, the Studio; VI: the opt-in Studio render, sealed to the repository's own job; 2026-12-23 VI: the native app's face store; 2026-12-22: the opt-in free server for the profile, confirmed each time; I: vault v4)
