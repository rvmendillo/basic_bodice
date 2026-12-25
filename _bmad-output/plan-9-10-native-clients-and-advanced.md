---
title: 'Clients and Advanced in the native app'
type: feature
ticket: '9-10-native-clients-and-advanced'
created: '2026-12-24'
status: in-review
baseline_revision: '7a27f5a'
route: full
route_source: auto
risk: high
review: thorough
review_source: auto
lenses_ran: [adversarial, edge-case-hunter, verification-gap, intent]
review_loop_iteration: 0
context: ['docs/stories/9-10-native-clients-and-advanced.md', 'openspec/changes/add-native-clients/proposal.md', 'openspec/changes/add-native-clients/design.md']
---


<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** Story 9.10 AC1–AC9; OpenSpec add-native-clients.

**Problem:** The native app keeps one profile, and has no curve settings, measurement table or share links.

**Approach:** Port the web's client rules with goldens; one file of clients that takes in the old profile; a matched face per client; an Advanced screen. Success signal: an old profile opens as the first client with its face, and a link made by either app opens in the other.

## Boundaries & Constraints

**Always:**
- Never write over clients that could not be read; never delete a face unless the clients were read.
- A share link holds measurements, options, style and curves only.

**Never:**
- A Clients tab, brand or tour (part 9); step ticks (9.11); backups or app lock (part 8).
- Changing the web's rules to suit the port.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| AC1 | Fittings | past, today, none | today first; a past one by name | an impossible date reads as none |
| AC3 | A taken name of 40 letters | "…" twice | cut to make room for " (2)" | — |
| AC4 | The last client | one | no Delete | — |
| AC6 | An old link, no skirt length | — | opens, with the sample's | — |
| AC6 | A damaged link | bust missing | says "Bust" | nothing added |
| AC7 | A curve out of range | 9 | says the limits | the last value kept |
| AC8 | Locked | file there, unreadable | nothing saved; read when active | — |
| AC8 | Damaged | not JSON | kept aside; a fresh start; faces kept | — |

</frozen-after-approval>

## Code Map

- `js/profiles.js` → `BodiceKit/Clients.swift`; goldens `clientsGolden()` in `scripts/ios-golden.mjs`
- `BodiceBlock/ProfileStore.swift` -- `Profile`, `Library`, `ProfileStore.load() -> (library, kept)?`
- `BodiceBlock/DraftModel.swift` -- `show`, `switchTo`, `add`, `delete`, `readAgain`
- `BodiceBlock/ClientsView.swift`, `AdvancedView.swift`, `MeasureView.swift`
- `BodiceBlock/FaceStore.swift` (an id for each call, `keepOnly`), `PersonModel.load(id)`

## Tasks & Acceptance

**Execution:**
- [x] `Clients.swift`, goldens, `ClientsTests` (BodiceKit)
- [x] `ProfileStore`, `DraftModel`, `ClientsTests` (app)
- [x] The screens; a face per client
- [x] `ScreenshotTests.swift` -- a client added, a fitting set, Advanced opened, in both orientations
- [x] Docs, CHANGELOG, version 1.5.0 (build 7)

## Implementation Notes

- Approval: the user asked for every feature the native app lacks ("implement everything", "i mean all features unimplemented"), with BMAD. No choice in this plan was left open for them; the story lists what was chosen and why.
- Risk is high because this change moves the user's saved measurements and face to a new file: AC8 has a test for each way it could go wrong.
- The code was written before the story, while the user was choosing BMAD for the new features; it was then checked against this plan and the spec. Found and fixed in that check: a damaged file cost every client their face; the old profile file stayed after a client was deleted; the last client's face could show for a moment after a switch.

## Plan Change Log

## Review Triage Log

### 2026-12-24
Two passes, both inline and in turn (no subagents): `bmad-review` (adversarial, edge cases, verification gaps), then `bmad-code-review` (its lenses, and the intent: story 9.10, the OpenSpec change, the constitution). Read by inspection; CI compiles and tests it.

**Code review complete.** 0 `decision-needed`, 9 `patch`, 1 `defer`, 5 rejected.

Found while checking the code against the spec, before the review:
- [x] [Review][Patch] high: a damaged clients file started afresh and then deleted every kept face. Faces are now cleaned up only after the clients were read [ios/BodiceBlock/{ProfileStore,DraftModel}.swift]
- [x] [Review][Patch] medium: the 3D person of the last client could show for a moment after a switch [ios/BodiceBlock/{PersonView,PersonStage}.swift]
- [x] [Review][Patch] low: the old `profile.json` stayed after its client was deleted [ios/BodiceBlock/ProfileStore.swift]
- [x] [Review][Patch] low: a change to `js/profiles.js` alone did not start the iOS workflow that checks its goldens [.github/workflows/ios.yml]

In the review:
- [x] [Review][Patch] medium: the share sheet makes its own preview of a link by opening it, and this link holds the client's name and measurements: they would reach the website before anything was shared. The link now has a preview of its own [ios/BodiceBlock/ClientsView.swift]
- [x] [Review][Patch] medium: a damaged `profile.json` was deleted at the first save; it is now kept aside like a damaged clients file [ios/BodiceBlock/ProfileStore.swift]
- [x] [Review][Patch] low: a name typed while a measurement was wrong was not saved until it was right [ios/BodiceBlock/{DraftModel,MeasureView}.swift]
- [x] [Review][Patch] low: with the name field empty, an export's title ended in " - " [ios/BodiceBlock/DraftModel.swift]
- [x] [Review][Patch] low: no test chose another client while the 3D files were loading; one now does [ios/BodiceBlockTests/ClientsTests.swift]
- [x] [Review][Defer] Two columns of clients in landscape, as on the web — deferred to the web's look (part 9)

Rejected:
- false: a client chosen while the files load keeps the first one's face. `load` opens the last one asked for once the files are there (the new test shows it).
- false: `keepOnly` could delete a face of a client in Undo. It runs only when the app starts.
- low: names with emoji are cut at a whole character, the web's in the middle of one.
- low: "Fitting today" is worked out when the list is drawn, so it can be a day old after midnight until the list is drawn again.
- low: opening Fitting and notes ends the Undo. The story says Undo lasts until the list is left.

## Verification

**Commands:**
- `node scripts/ios-golden.mjs && git diff --exit-code -- '*Golden*'` -- expected: no change
- CI `ios` on the branch -- expected: green
- `npx @fission-ai/openspec@2.4.1 validate --all --strict` -- expected: all pass
