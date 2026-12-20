---
title: 'Comic ebook: Tala and the student'
type: feature
ticket: '8-4-comic-ebook'
created: '2026-12-21'
status: draft
route: full
risk: medium
context: ['docs/stories/8-4-comic-ebook.md', 'specs/007-comic-ebook/spec.md', 'specs/007-comic-ebook/plan.md', 'openspec/changes/add-comic-ebook/specs/comic-ebook/spec.md', '.specify/memory/constitution.md', 'js/ebook.js', 'scripts/notes-book.mjs']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent
**Traces:** Story 8.4 AC1–AC7; Spec Kit 007; OpenSpec add-comic-ebook.
Add a Comic mode to the notes ebook. An original mentor (Tala, a pattern-maker) and a student talk through each page in speech bubbles, beside the page's drafting animation. Each speaks in its own sealed voice.

## Boundaries & Constraints
**Always:**
- 100% lines and functions coverage.
- Bubble text is set as textContent, never as HTML.
- Works offline, in portrait and landscape; VoiceOver labels; axe clean.
- Original art only.
- Tests use made-up notes only.
- The passphrase is read only from `process.env.NOTES_PASSPHRASE`. Never print it, log it or write it.

**Never:**
- Publish note text or photos in plain form.
- Touch the face files, `ios/`, the style drafting or the update check.
- Commit a vault with new content made in tests.

## I/O Matrix
| ID | Scenario | Expected |
|----|----------|----------|
| AC3 | page with no `comic/<id>.json` | student: "<title>?"; then Tala: one bubble per sentence of `speakable(md)` (max ~200 chars each) |
| AC3b | sealed dialogue present | bubbles exactly as sealed, `who` in {tala, student}; unknown `who` ignored |
| AC4 | Play with voice items | `voice/comic/<id>-<n>.m4a` played in bubble order; the current bubble is highlighted |
| AC4b | Play with no voice items | the status says "No voice for this page" |
| AC1 | toggle | Book/Comic choice remembered for the session; landscape shows 2 columns |

</frozen-after-approval>

## Code Map
- `js/ebook.js`: `bookChapters`, `bookPages`, `speakable`, `voiceName`, `VOICE_TYPE`. Add `comicVoiceName(id, n)`, which gives `voice/comic/${id}-${n}.m4a`, and `COMIC_TYPE`, which is 'application/json'.
- New `js/comic.js` (pure):
  - `comicDialogue(page, sealed)`: the sealed dialogue or the fallback.
  - `dialogueFromNotes(page)`: the rule the sealing script uses. The student asks the title; Tala explains the text; for each numbered step, the student asks "Step N?" and Tala gives that step's text. No new wording beyond the questions.
  - `splitSentences`.
- New `js/comic-art.js`: `character(who, pose)` returns an SVG string. Two characters × 3 poses (explain, point, ask), drawn with flat shapes and small, shared parts.
- `js/app.js`, ebook section (~line 1466): the page renderer gets a mode. In Comic mode it renders a `.comic` grid. Panel 1 holds the drafting animation, which already exists in this ebook code. Each bubble panel holds the speaker art and the bubble. Playback reuses the existing audio approach for the sealed voice items, playing the clips in sequence.
- `index.html`: the Book | Comic segmented control in the ebook header. `css/styles.css`: `.comic`, `.bubble`, the tail, and landscape `grid-template-columns: 1fr 1fr`.
- New `scripts/notes-comic.mjs`, modelled on `scripts/notes-book.mjs`:
  - Env: `NOTES_PASSPHRASE`, `PIPER`, `TALA_VOICE`, `STUDENT_VOICE`.
  - It builds the dialogue with `dialogueFromNotes`, speaks each bubble (AAC-LC 32k mono via ffmpeg) and seals the `comic/<id>.json` items plus the clips with `changeVault`. It replaces earlier comic items and keeps everything else.
- New `scripts/notes-add-pages.mjs`: env `NOTES_PASSPHRASE`. It appends a markdown file (path as an argument) as a new `text/markdown` item to the vault. Add a unit-testable pure part if any.
- Tests:
  - New `tests/comic.test.mjs`: fallback, sealed, unknown who, splitting, the dialogue rule, the art for each pose.
  - `tests/e2e/run.mjs`, in the ebook section using the existing made-up test vault: toggle to Comic; bubbles present; the fallback question text; landscape shows 2 columns; Play with no voice gives the status. Build a test vault fixture with one made-up comic item and 2 tiny clips, following how the existing fixture adds voice items, so the playback order is covered.
- Version 1.31.0: `js/version.js`, `package.json`, `sw.js` (precache the new js files), the e2e About check. Update CHANGELOG and the user guide.

## Verification
- `node --test tests/comic.test.mjs`
- `npm run check`: exit 0, 100% lines and functions.

## Implementation Notes
- `js/vault.js`: `NOTE_TYPES` gains `application/json` (`COMIC_TYPE`); without it the vault refuses the comic items. Consequence: app versions before 1.31.0 refuse a vault that holds them, so the sealed file with the comic must be published only after 1.31.0 is live (noted in `scripts/notes-comic.mjs`).
- Bubbles keep `n`, their index in the sealed list, so `voice/comic/<id>-<n>.m4a` stays aligned when an unknown `who` is skipped. Fallback bubbles have no voice.
- Pure helpers added for the scripts: `replaceComic`/`isComicItem` (js/comic.js), `withPages` (js/ebook.js), `comicName` (js/ebook.js), `readComic`, `fallbackDialogue`, `poseFor`.
- `scripts/notes-book.mjs`: its "replace earlier voiceover" filter now keeps `voice/comic/…` items, so re-running it no longer deletes the comic voices.
- Bubble text is the spoken form (`speakable`), as the I/O matrix specifies, so fractions read as words ("2 and four eighths") in the bubbles.
- Comic status lives in its own `#comic-status` (role=status), not in the page counter. During playback it shows "Bubble i of n".
- The drawing figure (`#book-art`) is moved into the comic as its first panel and back above the text in Book mode.
- Not done here (needs the real passphrase): running `scripts/notes-add-pages.mjs` with the new class pages (AC6) and `scripts/notes-comic.mjs` against `notes/notes.enc.json`.

## Review Triage Log

### bmad-code-review (thorough: blind-hunter, edge-case-hunter, verification-gap, intent-alignment; constitution I, V)
- FIXED (edge case): fallback bubbles (no sealed dialogue) looked up `voice/comic/<id>-<n>.m4a` by their fallback index, so stray clips could play against unrelated bubbles. `showComic` now queues clips only for sealed dialogue.
- FIXED (V, defence in depth): `character()` used `who in LOOK`, true for inherited names (`constructor`, `toString`), giving `undefined` colours in the SVG. Now `Object.hasOwn`; test added.
- OK (V, XSS): bubble text and speaker go through `txt()`/`elem()`; only the constant SVG from `character()` uses `innerHTML`, and its `who`/pose inputs are filtered to known values.
- OK (V, vault allow-list): `application/json` added to `NOTE_TYPES`; items still validated (name, caption, base64). JSON is only parsed by `readComic` (try/catch, array check) and never rendered as HTML. Old apps refuse such vaults: publish-after-1.31.0 note kept in the script.
- OK (I, V, scripts): passphrase read only from `NOTES_PASSPHRASE`, never printed; plain audio only in a temp folder removed in `finally`; atomic `.tmp` + rename. Comic items are sealed in the same vault under the same key as the typed notes (same authentication).
- OK (intent): `notes-book.mjs` keeps `voice/comic/…`; dialogue rule adds no new wording beyond the questions.
- DEFERRED: running the scripts on `notes/notes.enc.json` needs the real passphrase (not opened in review).
