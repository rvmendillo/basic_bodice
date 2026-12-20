# Basic Bodice Block: PRD v1.9

## Goals
- Draft the blocks exactly as the class notes give them: every formula, every handwritten value, step by step. See [class notes](class-notes.md).
- Exports at exact scale, for printing at home or selling.
- Useful for people who draft for more than one person.
- Production grade: resilient storage, safe updates, security, accessibility, and automated quality gates with 100% line and function coverage.
- Keep the user's note photos private, while letting them see the photos in the app.

## Users
- A student following the class notes on an iPhone (primary).
- A dressmaker drafting blocks for several clients, and selling printed patterns.
- A teacher or classmate receiving shared measurements.

## Functional requirements

### Drafting
- FR1 Bodice: steps 1–20 and "How to remove the second front dart"; Pattern 1 (two front darts) and Pattern 2 (one front dart, the default).
- FR2 Darts below the waist from the Waist Dart Intake Chart:
  - same opening at the waist as the dart above, equal legs;
  - every dart continues below the waist;
  - the chart gives only the length.
- FR3 3" gap between front and back (step 22).
- FR4 Standard curves (45° armhole guide, quarter-ellipse neckline, hip), editable per profile.
- FR5 Cutting layout: seam allowance None/3/8/1/2/5/8, grainlines, cut counts.
- FR6 Skirt: steps 1–12 and waist band WB1–WB3 from the notes; Bodice | Skirt per profile.

### Views
- FR7 Every step lists its formula, inputs and result. Ticks, Continue, Done & next.
- FR8 Pattern view:
  - step-by-step drawing, zoom, Fit, full screen;
  - Labels, Grid, Guides and Line lengths switches; Guides off and Line lengths on also apply to every pattern export;
  - paper size and every switch persist;
  - in landscape, full width with auto height.

### Data
- FR9 Profiles: new from Size 8, duplicate, rename, switch, delete with Undo. Each keeps its own rounding, pattern, garment, curves, ticks and For sale size.
- FR10 Share a profile as a link: preview first, then add.
- FR11 Input: inches as fractions, decimals or with a comma; cm, mm and inch marks.

### Output
- FR12 Exports: PNG (150 dpi), SVG (inches), PDF fit, full-size 1:1 tiled PDF with a test square and alignment marks, steps PDF, complete PDF, copy calculations.
- FR13 For sale print: lines plus one size line (`Size 8, B-35.5 W-26 H-38`; the skirt line has no B), and nothing else.

### App
- FR14 Install help, update notice, branding (logo, icons, splash screens, About).
- FR15 Class notes vault: the typed-out class notes and their photos stored only encrypted (AES-256-GCM, key from a passphrase), opened in the app with the passphrase. The passphrase is never stored.

- FR16 3D view: the pattern sewn and draped on a body shaped to the measurements; a realistic, customizable person (female or male; hair, skin, eye and fabric colours with an sRGB + alpha picker).
- FR17 Match my face: a photo processed on the phone only, face shape fitted to it, a match checker with a verdict.
- FR19 The face from the photo on the 3D person (pixel likeness in the checker) and the hairstyle matched, the face texture kept encrypted on the device only.
- FR20 A style library: every style in the class notes drafted from its block, chosen in a picker with families and search; pieces with the notes' allowances, exported and checked.
- FR18 One approval per device for Face ID (device key, iCloud Keychain on). The page never zooms (device scale).

## Non-functional requirements
- NFR1 Correctness: unit tests check every handwritten value on the sheets.
- NFR2 Resilience: start never fails on missing, full or corrupt storage. Measurements outside 1–120 in are refused with a message.
- NFR3 Security:
  - strict Content-Security-Policy;
  - all user and shared text escaped;
  - shared links validated;
  - the class notes, text and photos, never published unencrypted.
- NFR4 Accessibility: axe reports no violations on any view or sheet; usable with keyboard and VoiceOver; tap targets at least 44 px.
- NFR5 Offline after the first visit; portrait and landscape.
- NFR6 Quality gates:
  - lint, unit and browser tests on every push;
  - 100% line and function coverage of `js/`;
  - deploy only after they pass.
- NFR7 Privacy: no analytics, and no network calls except loading the app and, on request, the encrypted notes and the 3D, CAD and face engines. A face photo is processed on the phone only and never stored or sent.

## Out of scope
- Other sizes' sample values.
- Measuring instructions.
- Sleeves, collars, pants.
- Grading.
