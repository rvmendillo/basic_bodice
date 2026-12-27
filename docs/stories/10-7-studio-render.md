# Story 10.7: Studio render

Status: done (web 1.49.0)

## Story
As a dressmaker, I want a photo-real render of myself (stills and a turn), made from photos of my face, so that I can see the person as they would be photographed, beyond what the phone's 3D view shows.

## Acceptance Criteria
1. Opt-in, said plainly: the sheet says it uploads the photos; nothing goes without the user's confirmation, each time.
2. The photos are redrawn as JPEG on the phone (no location or camera details) and sealed (X25519, HKDF-SHA-256, AES-256-GCM, `js/studio.js`, `scripts/studio/seal.py`) to the studio key. Only the repository's own Actions job holds its private half (the `STUDIO_KEY` secret).
3. The render comes back sealed to a one-time key made on the phone and kept there in IndexedDB (not extractable) until the render is fetched.
4. Requests and renders go through the repository's `studio` branch with the app's GitHub token. The job deletes each request once rendered; the app deletes each render once fetched; renders not fetched within a day are deleted by the next job.
5. Set up: the app makes the studio key. It publishes the public half as `studio.pub` and shows the private half once, to paste as the `STUDIO_KEY` secret. The private half is never kept on the phone or seen by anyone else.
6. The job (`.github/workflows/studio.yml`, `scripts/studio/job.py`): the app's own face match (`fit.mjs`, headless Chromium), then Blender Cycles (`render.py`): front, three-quarter and side stills (1080×1350) and a 3-second turn (H.264). Logs say counts and times only.
7. Tests: the seal is the same in JS and Python; the full round trip with a fake GitHub (unit) and in the app (e2e, axe-clean); 100% lines and functions.

## Notes
- The git history of the `studio` branch keeps the sealed requests. They open only with `STUDIO_KEY`: to retire them, make a new studio key (Set up the studio again) and delete the old secret.
