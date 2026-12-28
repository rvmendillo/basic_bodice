# Story 10.15: The Studio render finishes, says what is happening, and needs no secret to copy

Status: review

## Story
As someone who sends photos for a Studio render, I want the render to come back while I still care about it, I want the app to say truthfully what is happening to my photos, and I want to set the studio up with one tap.

The user asked: "where do i get the studio key", "also i cant see the render progress", "cant check the progress of uploaded photos in studio render", "also can the studio render work without github secret".

## Cause
The first real render ran on 27 Dec 2026. The job opened the four photos and fitted the face in 5 seconds. Then:
1. **Too much work.** `render.py` asked for 75 pictures at 1080×1350 and 128 samples: the three stills and all 72 frames of the turn. One such picture takes about 100 s on four cores, so the whole takes about two hours. The job may run for 60 minutes and was cut off. The app promised 10 to 20 minutes. Only small test renders had been timed.
2. **A stopped job looked like a finishing one.** The app knew "failure" and took everything else for "Finishing: the render is being saved."
3. **The studio key was replaced without asking.** Each tap on "Set up the studio…" makes a new key pair, publishes it at once and shows a new secret. Nothing shows while it works, so the button was tapped twice before the render and four times after it. The secret already saved then no longer opens anything.
4. **A failed render said only the kind of error** ("InvalidTag"), which tells nobody what to do.
5. A push to the `studio` branch runs that branch's own copy of the workflow file, so the fix must be in the scripts, which the job takes from the default branch.
6. **A render could be lost, or shown to someone else.** It is deleted from GitHub once fetched, and was kept only while the sheet stayed open. On a shared phone the next person's sheet would have fetched it.
7. **The person had no eyes.** The first full-size picture showed them: the body mesh has plain eyeballs of its own, drawn in the skin's colour, and the clear shell over the real ones was drawn black. The app's own 3D view did the same. The hair and the shoulders shone like plastic.

## Acceptance Criteria
1. A render of one person takes under 20 minutes on GitHub's four-core runner. It has a time limit of its own: each picture stops in time (Cycles' own limit, denoised), the stills come first at full size, and the turn uses what time is left. If the turn cannot be made, the stills still arrive.
2. The job always leaves an answer: the render, or a sentence that says what to do. Causes told apart: the secret is not the studio key in use; the photos were sealed to an earlier key; no face could be read in the photos; the time ran out. Never what is in a photo.
3. While the render is made, the app shows how many minutes have passed of how many expected. A job that failed, was cancelled or ran out of time is named as stopped, with **Try again**: the same sealed photos are sent again, without choosing them again.
4. **Set up the studio…** saves the secret in the repository's Actions secrets by itself, with the app's GitHub token, sealed to GitHub's own key for the repository (libsodium's sealed box). Nothing is shown or copied. A token that may not do that: the secret is shown once to paste, as before.
5. A key that exists is replaced only after a question that says what it breaks. A second tap while it works does nothing.
6. The sheet says whether the studio is set up, since when, and a 6-digit code of its key. If the key is newer than the saved secret, it says so, and photos are not sent until it is set up again.
7. A phone that trusted an earlier key shows the new key's code to compare with the phone that made it, and **Use the new key**. It is no longer told to make another key, which would lock the first phone out.
8. Publishing the public half starts no tests and no deploy (`[skip ci]`).
9. The last render stays on the phone, still sealed, for the person who sent the photos, until they delete it or the next one comes. **Forget this render** also takes the photos off GitHub.
10. The 3D view and the render show the eyes: the white, the iris in its colour, the pupil. The render has light on skin and hair that looks like skin and hair, and round outlines. The app calls it what it is: the 3D person with your face, not a photograph.
11. Tests: the job with a slow and a failing stand-in for Blender, a wrong secret, an earlier key and no face; the sealed box against libsodium's own output; the app with a stopped job, Try again, set-up with and without permission, a replaced key. One full-size render of the avatar's test face, timed.

## Tasks
- [x] `scripts/studio/render.py`, `job.py`, `fit.mjs`: time limits, the answers
- [x] `js/studio.js`, `js/studioui.js`, `index.html`: progress, stopped jobs, Try again, the last render kept
- [x] `js/sealedbox.js`, `vendor/noble-ciphers/`: the secret saved by the app; key state, code, Use the new key
- [x] `js/avatar.js`, `js/view3d.js`, `scripts/studio/render.py`: the eyes, skin and hair
- [x] Tests, docs
- [ ] A real render opened on the user's phone. The waiting request (27 December) was run again with 1.54.0 on 28 December: the job answered in 20 seconds that its photos were sealed to an earlier studio key, and deleted them. The saved secret matches the key now in use, so photos sent again can be opened.

## Dev Notes
- The constitution (VI) holds: the private half exists only as the repository's `STUDIO_KEY` secret. Saved by the app, it is not even shown.
- Measured on four cores with the avatar's test face at full size: three stills and a 60-frame turn in 957 s (15 min 57 s). A still has at most 120 s and a frame takes about 9.5 s; the limits keep the whole within 18 minutes.
- Match my face's point map (`assets/face-landmarks.json`) has 38 of its 478 points on hidden pieces of the mesh (the tongue, the eyeballs). A map without them was measured on four made-up faces and was no better (lips 1.3 to 1.7 mm against 1.2 to 1.5 mm; eyes and face 2 to 8% better), so the map is unchanged.
- GitHub never gives a secret's value back, only its dates. That is how the sheet knows a key is newer than its secret.
