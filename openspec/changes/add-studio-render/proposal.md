## Why
The phone's 3D view cannot show a person photo-real. The user asked for a render that matches the face closely and approved an off-phone render made by the repository's own GitHub Actions job, sealed both ways (story 10.7, constitution VI amended 1.4.0).

## What Changes
- A Studio render sheet (3D › Customize › Studio render…): set up the studio key, send 3 to 22 face photos, get back three stills and a turning clip.
- Transport through the repository's `studio` branch with the app's GitHub token; requests sealed to the studio key, renders sealed to a one-time key kept on the phone.
- The job: `.github/workflows/studio.yml`, `scripts/studio/job.py` (open, fit with the app's own face match, render with Blender Cycles, seal back, delete the request).

- After the first real render (27 Dec 2026, story 10.15): the render has a time limit and finishes in under 20 minutes; the job always answers in words; the app shows the minutes, names a stopped job and can try again; the studio key is set up in one tap, with nothing to copy, and is not replaced without asking.

- The last render stays on the phone, sealed, for the person who sent the photos. The 3D view and the render show the person's eyes.

## Capabilities
### New Capabilities
- `studio-render`: the opt-in sealed off-phone render.
### Modified Capabilities
- `fitting-3d`: the person's eyes are seen.

## Impact
- `js/studio.js`, `js/studioui.js`, `js/sealedbox.js`, `vendor/noble-ciphers/` (`@noble/ciphers` 2.5.0, MIT, on demand), `index.html`, `css/styles.css`, `js/app.js`, `js/offline.js`, `js/avatar.js`, `js/view3d.js`; `scripts/studio/*`; `.github/workflows/studio.yml`; docs and tests. No change to the vault, users-file, lock formats or device keys.
