## Why
User requests: "use real human body with real actual face and hair so its not creepy", "make it customizable like sims, also show color picker with srgba option", "upload a face picture and match it to the available face resources and have a checker if it matches correctly", "allow both male and female". Story 7.1; Spec Kit feature `specs/001-realistic-avatar-face-match`. Constitution: II, IV, V, VI.

## What Changes
- A realistic person (textured skin, eyes, brows, lashes, hair; female and male) from MakeHuman CC0 assets on Anny.
- Customize: body, hairstyle, hair, skin, eye and fabric colours with an sRGB + alpha colour picker; saved per profile.
- Match my face: landmarks on the device, face weights fitted, colours sampled; a checker with a verdict. The photo never leaves the phone.

## Impact
scripts/avatar.py, assets/*, vendor/mediapipe/*, js/avatar.js, js/view3d.js, js/colorpicker.js, js/facefit.js, js/faceworker.js, js/app.js, js/profiles.js, index.html, css, sw.js, js/offline.js, tests, docs.
