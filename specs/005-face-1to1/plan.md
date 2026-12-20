# Implementation Plan: 1:1 face

## Constitution Check (1.2.0)
- I: not touched. PASS
- II: unit and e2e tests; 100% kept. PASS
- III: drafting unchanged. PASS
- IV: the warp runs on the phone (about 0.3 s); offline. PASS
- V: offsets are biometric: AES-GCM under the non-extractable device key. PASS
- VI: the photo is still dropped; the offsets and texture are kept encrypted on this device only. PASS

## Design
`js/facefit.js` exactFace, applyExact, packExact, unpackExact, faceChecks (prototype in `_bmad-output/exact-face-prototype.js`);
`js/facestore.js` stores texture and offsets; `js/avatar.js` morph({ exact }); drape worker, view and checker use it.
