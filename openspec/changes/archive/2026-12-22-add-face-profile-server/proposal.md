## Why
Story 10.6 (docs/stories/10-6-face-profile-server.md): one photo on the phone cannot give the profile; the user asked for an option to improve the match even with an upload to a free server, with a note.

## What Changes
- Opt-in, confirmed each time: the photo to a free public Hugging Face Space (Pixel3DMM); its 3D head lined up on the eyes gives each face point its depth; the 1:1 shape keeps a depth; constitution VI amended (1.3.0).

## Impact
- `js/facecloud.js` (new), `js/facefit.js`, `js/avatar.js`, `js/app.js`, `index.html` (CSP connect-src), `.specify/memory/constitution.md`, tests, docs.
