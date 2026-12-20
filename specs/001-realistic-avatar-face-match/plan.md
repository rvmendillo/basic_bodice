# Implementation Plan: A realistic, customizable person, face matched from a photo

**Branch**: `claude/elegant-hypatia-p824w3` | **Date**: 2026-12-20 | **Spec**: [spec.md](spec.md)

## Summary
Extend the offline avatar export to full resolution with UVs, female and male bodies, MakeHuman CC0 attachments (eyes,
brows, lashes, hairstyles) fitted by the `.mhclo` rule, face targets and a MediaPipe landmark map. Add a Customize panel
with an sRGB + alpha colour picker, and Match my face: landmarks on the device, a ridge least-squares fit of face
weights, and a checker.

## Technical Context
**Language/Version**: JavaScript (ES2022 modules, no build step; esbuild only for the published copy); Python 3 for the offline export
**Primary Dependencies**: three.js 0.187 (vendored), Anny (offline), MakeHuman CC0 assets (offline), @mediapipe/tasks-vision Face Landmarker (vendored, on demand)
**Storage**: profiles in localStorage (`prefs.look`), assets cached by the service worker
**Testing**: node --test (unit, integration), Playwright (e2e, perf), c8 + V8 coverage at 100%
**Target Platform**: iPhone Safari (installed PWA), also desktop browsers
**Project Type**: single static web app
**Performance Goals**: 3D view ready within 8 s on a 4x slower CPU; face match within 5 s after the model is stored
**Constraints**: offline-capable, strict CSP with Trusted Types (workers for WASM), no third-party requests
**Scale/Scope**: one person on screen; about 14k body vertices plus attachments

## Constitution Check
- I (class notes private): not touched. PASS
- II (100% tests): new modules come with unit and e2e tests. PASS
- III (class-notes accuracy): drafting unchanged. PASS
- IV (phone, offline, orientations): Customize and the checker are tested in portrait and landscape; assets can be stored offline. PASS
- V (OWASP): new vendored code pinned by SHA-256; the photo is read only through a file picker into a worker. PASS
- VI (face photo stays on the phone): no upload, no storage, dropped after matching; tests use rendered faces only. PASS

## Project Structure

### Documentation (this feature)
```text
specs/001-realistic-avatar-face-match/
├── spec.md
├── plan.md
└── tasks.md
```

### Source Code (repository root)
```text
scripts/avatar.py          # offline export: bodies, UVs, attachments, face targets, landmark map
assets/                    # avatar.bin, hair-*.bin, textures (WebP)
vendor/mediapipe/          # Face Landmarker (WASM + model), pinned
js/avatar.js js/view3d.js  # parse, shape, draw
js/colorpicker.js          # sRGB + alpha picker
js/facefit.js js/faceworker.js  # landmarks, fit, checker
tests/                     # unit, integration, e2e, perf
```

**Structure Decision**: the existing single-app layout; new pure modules are unit-tested in Node, browser parts by e2e.

## Complexity Tracking
| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| A face model (about 4 MB) | landmarks need a trained model | drawing landmarks by hand would not be a match |
