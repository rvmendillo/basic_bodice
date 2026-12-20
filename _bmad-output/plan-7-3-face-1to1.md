---
title: '1:1 face match and face geometry check'
type: feature
ticket: '7-3-face-1to1'
created: '2026-12-20'
status: in-progress
baseline_revision: 'cde60c414d79f16cf6aae13f8b137f5d1eb6b46e'
route: full
route_source: pinned
risk: medium
review: ''
review_source: ''
lenses_ran: []
review_loop_iteration: 0
context: ['docs/stories/7-3-face-1to1.md', 'specs/005-face-1to1/spec.md', 'specs/005-face-1to1/plan.md', 'openspec/changes/add-face-1to1/proposal.md', '_bmad-output/exact-face-prototype.js']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** Story 7.3 AC1–AC7; Spec Kit 005 FR-001..FR-004, SC-001, SC-002; OpenSpec add-face-1to1.

**Problem:** The 30-target fit leaves about 2–3% landmark error, and the face does not match the photo 1:1.

**Approach:**
- After the fit, warp the head so each of the 468 face points lands exactly on the photo's (Gaussian RBF, front view, depth kept).
- Bake the photo on that shape.
- Store the offsets encrypted with the texture.
- Add face geometry checks to the checker.

Success signal: e2e on the rendered test face shows a worst error under 0.1 mm, and every face check passes.

## Boundaries & Constraints

**Always:**
- Constitution VI: the photo is dropped. The offsets and the texture are kept only on this device, AES-GCM under the device key. Delete face and profile deletion remove both.
- 100% lines and functions coverage.
- The warp runs on the phone (target under 1 s).

**Never:**
- No upload.
- Do not change the drafting.
- Do not alter the 30-target fit (the warp comes after it).
- Do not touch `ios/`, `scripts/ios-golden.mjs`, `tests/ios.test.mjs` or `.github/workflows/` (another build is working there).

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| FR-001 | Exact warp | the avatar's face; targets from other face weights | face points on target to 1e-4 m; vertices > 6 sigma away unchanged | none |
| FR-001 | Shared vertex | two face points on one vertex | targets averaged; the system stays solvable | none |
| FR-003 | Store and load | pack, encrypt, decrypt, unpack | offsets equal to 1e-5 m | wrong device: null, the model face shown |
| FR-004 | Checks | an exact warp; a deliberately folded warp | all ✓; the folded warp fails the flipped-triangle and smoothness checks | shown as ✗ with detail |
| FR-003 | Delete face | stored face | texture and offsets removed | none |

</frozen-after-approval>

## Code Map

- `_bmad-output/exact-face-prototype.js` -- working prototype of exactFace, solveMany, applyExact, packExact and unpackExact. On the Size 8 avatar it brought the worst error from 26 mm to 0.07 mm in 0.27 s, moving 4745 vertices. Move it into `js/facefit.js` (exports).
- `js/facefit.js` -- `fitFace`, `frontOf` (front view [x, -z]), `similarity` (photo→model), `REGIONS`, `GOOD`, `FAIR`. The photo points become model targets through the similarity, the same way `fitFace` aligns them.
- `js/app.js` `matchFaceNow`, `faceLayer` (the bake uses `A.morph` → apply exact before baking), `pixelCheck` (morph → apply exact), `useFace`/`savedFace`, `#face-delete`, open3D (it posts `face` to the drape worker → also pass the exact offsets).
- `js/facestore.js` -- `saveFace(id, bytes)`. Add `saveFaceShape`/`loadFaceShape` under the key `${id}:shape` (same AES-GCM, the id as AAD). `deleteFace` removes both.
- `js/avatar.js` `morph(avatar, weights, { sex, face, exact })` -- apply the offsets last.
- `js/drapeworker.js` -- passes `data.exact` into morph.
- `tests/facefit.test.mjs`, `tests/facestore.test.mjs`, `tests/e2e/run.mjs` (the face section) -- extend these.

## Tasks & Acceptance

**Execution:**
- [x] `js/facefit.js` -- add exactFace, solveMany, applyExact, packExact, unpackExact, and faceChecks(pos0, pos1, idx, ids, targets) returning [{id, label, ok, detail}] -- the 1:1 core and the geometry check
- [x] `js/avatar.js` -- morph option `exact` -- one place that applies the offsets
- [x] `js/facestore.js` -- shape store, and delete both -- encrypted storage
- [x] `js/app.js` -- in matchFaceNow, run exactFace after fitFace; bake and pixelCheck on the exact shape; report "1:1" with the worst error in mm and the checks; useFace saves the shape; open3D loads it and passes it to the worker and the view -- wiring
- [x] `js/drapeworker.js` -- pass exact to morph -- the drape on the exact body
- [x] `index.html` -- a checks list in #face-report -- show the checks
- [x] `tests/facefit.test.mjs`, `tests/facestore.test.mjs`, `tests/e2e/run.mjs` -- the matrix rows and the e2e -- prove it
- [x] `docs/user-guide.md`, `docs/security.md`, `CHANGELOG.md` (1.29.0 section), version in 4 places -- docs

**Acceptance Criteria:**
- WHEN a rendered test face is matched, the report shall show a worst error under 0.1 mm and every face check ✓.
- WHEN the face is used, IndexedDB shall hold only ciphertext for both texture and shape, and Delete face shall remove both.

## Implementation Notes

- Warp method changed from Gaussian RBF to a cotangent-harmonic field on the mesh, with fold repair. Evidence from the e2e's real MediaPipe points on the rendered test face: RBF at sigma 0.018 m gave 21 mm swings, 561 flipped triangles and a gradient of 8.7. Sigma 0.004–0.01 m still gave 89–1000 flips. Near-coincident face points (1.3 mm apart, about 1 mm of detection noise) make the RBF system ill-conditioned, so it overshoots. The harmonic field cannot overshoot (maximum principle). A triangle that still turns over has its free corners held with its face points, and the field is solved again. Result on those points: exact, 0 flips, interpolated gradient 0.93, nothing beyond 3 cm moved, about 0.17 s in Node. `exactFace(pos, idx, ids, targets)` now takes the triangles. `solveMany` is not added (CG replaces it).
- Landmark error: face points that share a vertex (7 pairs) are measured to their average target; one vertex cannot sit on two points (up to 1.5 mm apart in the photo). The detail says how many points share a vertex.
- Smoothness: measured on edges where the warp is interpolated (at least one free vertex). The gradient between two pinned face points is the photo's own (1.18 on the test face, nose 166/218 at 1.3 mm) and is shown in the detail.
- Neck check uses the lowest face point's z (landmark 175 sits 1.7 cm under the chin, 152), not the chin's; "back of the head" is every vertex more than 5 cm from every face point (the face points reach the top of the skull, so a depth cut from the nose tip does not work).
- The shape is stored only when "Wear my face from the photo" is on (it is kept with the texture); without it the profile gets the 30-target face weights only.

## Plan Change Log

## Review Triage Log

Review 2026-12-20: adversarial lens, then bmad-code-review lenses (blind-hunter, edge-case-hunter, verification-gap, intent-alignment), plus constitution VI.

- FIXED: facestore AES-GCM additional data was the profile id for both records, so the shape ciphertext opened when swapped onto the texture key. It is now the record key. The texture key equals the id, so faces already stored still open. Test: a swapped record returns null.
- FIXED: unpackExact did not check length. Truncated or corrupt bytes threw a RangeError and broke the 3D view. Now it returns null when the length is not 4 + 8n. Tests: truncated, too short.
- FIXED: useFace could keep a texture without its shape when the shape save failed, so the texture would be worn on the wrong head. A failed shape save now deletes the face and shows the existing toast.
- OK (VI): the photo is not stored. The offsets are only kept when "Wear my face" is on, encrypted under the device key, in IndexedDB, and never exported. Delete face removes both records (unit and e2e tests).
- DEFERRED: offsets are per-vertex deltas fitted for one sex and set of measurements. A later sex change applies them to another base. This is the same as the texture and was there before this change.
- DEFERRED: packExact clamps silently at ±0.327 m. Real offsets are millimetres.
- NOT A BUG: harmonic CG with no free vertices skips (rz = 0). Out-of-range ids in morph write past the typed array, which the engine ignores.

## Design Notes

- Targets: `t = F.similarity(pts, P0)` maps photo to model front. Each face point i gets target `t.apply(pts[i])` in [x, -z]. Use ids 0..467 only (no iris).
- The checks:
  - landmark error = max distance after the warp, divided by the eye distance;
  - flipped triangles = face triangles (from `avatar.indices` touching moved vertices) whose front-view orientation changes sign;
  - smoothness = max |Δoffset| / edge length < 1;
  - neck unchanged = every vertex below the chin's z minus 0.03 m moves less than 0.1 mm.

## Verification

**Commands:**
- `node --test tests/facefit.test.mjs tests/facestore.test.mjs` -- expected: pass
- `npm run check` -- expected: exit 0, 100% lines and functions
