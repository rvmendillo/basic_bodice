# Epics and stories v1.9

Epics 1–3 shipped in v1.1, epic 4 in v1.2–1.7, epic 5 in v1.8, and epic 6 in v1.9. Story files are in [stories/](stories/); progress is in [sprint-status.yaml](sprint-status.yaml).

FR coverage (PRD v1.9):

| FR | Stories |
|---|---|
| FR1 | 4.1 |
| FR2 | 4.1, 4.4 |
| FR3 | 4.1 |
| FR4 | 4.2 |
| FR5 | 4.3 |
| FR6 | 4.6 |
| FR7 | 5.1 |
| FR8 | 1.1, 2.4, 4.5, 5.1 |
| FR9 | 2.1 |
| FR10 | 2.2 |
| FR11 | 2.3 |
| FR12 | 3.3, 4.3 |
| FR13 | 4.7 |
| FR14 | 1.2, 2.5, 3.1, 3.2 |
| FR15 | 6.2 |
| NFR1 | 1.4, 4.4, 4.6 |
| NFR2 | 1.1 |
| NFR3 | 1.3, 6.2 |
| NFR4 | 1.4, 5.1 |
| NFR5 | 1.4, 5.1 |
| NFR6 | 1.4, 6.1 |
| NFR7 | 1.3, 6.2 |

## Epic 1: Production readiness
### 1.1 Resilient, versioned storage
As a user, I want my data kept safely, so a storage problem never loses or breaks it.
- Given storage is blocked, when the app starts, then it works with defaults.
- Given v1 data, when v1.1 starts, then it becomes one profile with the same values and checkmarks.
- Given a corrupt field, when loading, then only that field falls back.
- Given 355 typed for Bust, then it is rejected with a 1–120 in message.
- Paper, Labels, Grid and Guides persist.
### 1.2 Version, update notice and error reporting
- About shows the version; `sw.js` cache and `package.json` use the same version.
- Given a new worker takes over an open page, then a toast offers Reload.
- Given an uncaught error, then a toast says so and data stays saved.
### 1.3 Security hardening
- CSP present and no violations in any flow; shared names render as text.
### 1.4 Quality gates
- `npm run lint`, `npm test`, `npm run e2e` pass; axe finds no violations; CI runs them and deploys only after.

## Epic 2: Nice-to-have features
### 2.1 Measurement profiles
- Create from Size 8, duplicate, rename inline, switch, delete with Undo; each keeps rounding, dart option and checkmarks; the last profile cannot be deleted.
### 2.2 Share by link
- Share uses the share sheet or copies the link; opening it shows a preview; Add creates a profile; invalid links show a message; the query is removed from the URL.
### 2.3 Centimetre and inch-mark input
- "90 cm" = 90/2.54 in; "900 mm" the same; "35.5 in" and `35 4/8"` accepted.
### 2.4 Outline view
- Guides off hides dashed guides and their labels on screen, in PNG/SVG/PDF and in the page count.
### 2.5 Install help
- iPhone Safari (not installed, not framed) shows a dismissible hint; Chromium install prompt shows an Install button.

## Epic 3: Branding
### 3.1 Brand assets
- Vector logo; icons, favicon, iPhone splash screens and social image generated from it by a script.
### 3.2 Brand in the app
- Brand header with About sheet: version, privacy note, credits, links.
### 3.3 Branded exports
- Logo and name on PDF pages and SVG/PNG title band; drafting content unchanged.

## Epic 4: Drafting from the notes and the book
### 4.1 Two patterns, darts below the waist, 3" gap
- Pattern 1 (two front darts) and Pattern 2 (one front dart, the default), saved per profile and in share links.
- Every waist dart continues below the waist. Step 22 draws the front 3" right of the back.
### 4.2 Standard curves with editable settings
- Armhole through a 45° mark (back 1 2/8, front 1), quarter-ellipse neckline, hip curve.
- Settings per profile, range-checked; "Use standard curves" resets them.
### 4.3 Cutting layout
- Seam allowance None/3/8/1/2/5/8, mitred and bevelled corners, none on the CF fold.
- Grainlines, "Cut 2" and "Cut 1 on fold". Step C.
### 4.4 Darts below the waist from the Waist Dart Intake Chart
- Difference = Hip − Waist, rounded and clamped. The chart gives the length below the waist only.
- Same opening at the waist as the dart above, equal legs. Every dart continues, including the 2nd front dart.
### 4.5 Line lengths (written up in the 4.4 story file)
- A switch labels every outline and dart line with its length, on screen and in exports.
### 4.6 Basic Skirt Block and Waist Band
- Bodice | Skirt per profile and in share links. Skirt steps 1–12, waist band WB1–WB3, cutting step. Skirt Length field.
### 4.7 For sale print
- A switch and a Size field. Exports show only the lines and `Size 8, B-35.5 W-26 H-38`.

## Epic 5: Experience
### 5.1 UI/UX polish
- Garment switch on top, Advanced section, bigger canvas with Fit, double-tap and full screen.
- Continue and Done & next, busy states, toasts, 44 px targets, axe clean.

## Epic 7: The 3D person
- 7.1 A realistic, customizable person (female or male), face matched from a photo with a checker (1.25.0).
## Epic 8: Style library
- 8.1 Style picker and the first skirt styles (one dart, A-line ×3, pencil, yoke, panel, godet, wrap) (1.27.0).
- 8.2 Skirts II: ball, trumpet, serpentina, mermaid, culottes, circle skirts, pleats, circle variations (1.28.0).
- 8.3 Bodice styles 2–5, blazer, sleeves, collars.
- 8.4 Comic ebook with an original mentor and student; new pages sealed in the notes.

- 7.2 The face from the photo on the person, pixel likeness, hairstyle matched; the face texture encrypted on the device (1.26.0).

## Epic 6: Documentation, quality, private notes
### 6.1 Complete documentation and 100% coverage
- A public step map (checked by a test), user guide, decision log, changelog, testing and deploy docs.
- `npm run coverage` needs 100% of lines and functions for every `js/` file, from merged unit and browser coverage. It runs in CI.
### 6.2 Class-notes vault
- The typed-out notes and their photos are stored only encrypted (AES-256-GCM, PBKDF2 passphrase key) as base64 text.
- The Class notes sheet unlocks them with the passphrase. A wrong passphrase, a damaged file and being offline each get a clear message.
- Photos are cleared on close. The passphrase is never stored.
