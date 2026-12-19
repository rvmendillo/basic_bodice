## Why
User requests: "make the notes an ebook app with table of contents, animated illustrations, and voiceovers" (answers: encrypted audio, drafting animations) and "optimize lowest file size for everything while retaining highest quality". Constitution: I (class notes private), II, IV.

## What Changes
- Read as a book: chapters and pages from the typed notes, contents, Previous and Next, arrow keys; a step page shows the app's drawing of that step with its new lines drawn in.
- A male voice reads every page; the audio is sealed in the notes file under the same data key, so every way in still opens it.
- Size budget: speech in AAC-LC, the deployed site minified and without repository-only files, vendor bundles trimmed to what the app uses.

## Impact
js/ebook.js (new), js/vault.js (audio items, items change), js/app.js, index.html, css, scripts/notes-book.mjs, scripts/build-pages.mjs, CI deploy, notes/notes.enc.json, tests, docs.
