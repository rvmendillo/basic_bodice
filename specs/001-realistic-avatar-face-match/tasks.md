# Tasks: A realistic, customizable person, face matched from a photo

**Input**: [spec.md](spec.md), [plan.md](plan.md)

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup (Shared Infrastructure)
- [x] T001 Vendor the MakeHuman CC0 attachments and textures used (WebP), with licences, in `assets/`
- [x] T002 [P] Vendor `@mediapipe/tasks-vision` Face Landmarker (WASM, model) in `vendor/mediapipe/`, pinned

## Phase 2: Foundational (Blocking Prerequisites)
- [x] T003 `scripts/avatar.py`: full resolution with UVs; female and male bodies; measurement targets for each
- [x] T004 `scripts/avatar.py`: attachments by the `.mhclo` rule on bodies and targets; hairstyle files
- [x] T005 `scripts/avatar.py`: face targets and the MediaPipe landmark map
- [x] T006 `js/avatar.js`: parse the new format (UVs, attachments, face targets, landmark map)

## Phase 3: User Story 1 - See the garment on a real-looking person (Priority: P1) 🎯 MVP
- [x] T007 [US1] `js/view3d.js`: textured skin, eyes, brows, lashes, hair; female and male
- [x] T008 [US1] Unit tests: attachments follow the targets; both bodies are shaped to the measurements
- [x] T009 [US1] e2e: skin texture, hair and eyes drawn (pixels); the male body

## Phase 4: User Story 2 - Customize like Sims (Priority: P2)
- [x] T010 [US2] `js/colorpicker.js` with unit tests (sRGB, HSV, hex RGBA, rgba())
- [x] T011 [US2] Customize panel; `prefs.look` validated in `js/profiles.js`
- [x] T012 [US2] e2e: hairstyle, hex with alpha, keyboard, persistence, axe

## Phase 5: User Story 3 - Match my face, with a checker (Priority: P3)
- [x] T013 [US3] `js/facefit.js`: Procrustes alignment, ridge least squares, colour sampling, `matchReport`; unit tests with rendered faces
- [x] T014 [US3] `js/faceworker.js` and the Match my face sheet with the checker
- [x] T015 [US3] e2e: a rendered face gives Good; no face is refused; the photo is not in storage afterwards

## Phase N: Polish & Cross-Cutting Concerns
- [x] T016 Offline list, precache, build list; performance budgets
- [x] T017 Docs: user guide, architecture, security and privacy, decisions, changelog; version 1.25.0
- [x] T018 `npm run check`, `e2e:pages`, `perf`, low review; deploy and check live

## Dependencies & Execution Order

### Phase Dependencies
Phase 2 before the stories; US1 before US2 and US3 (both build on the textured person).
